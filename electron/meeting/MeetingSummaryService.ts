import { MeetingDatabase, type MeetingRecord, type MeetingSummaryRecord } from '../db/MeetingDatabase';
import { SettingsStore } from '../security/SettingsStore';
import { redactSecrets } from '../security/redact';
import { LLMClient } from '../llm/LLMClient';
import { runMeetingSummaryPipeline, type SummaryProgressEvent } from './MeetingSummaryPipeline';

export interface GenerateSummaryResult {
  ok: boolean;
  skipped?: boolean;
  summary?: MeetingSummaryRecord;
  meeting?: MeetingRecord | null;
  error?: string;
}

type BroadcastFn = (channel: string, payload: unknown) => void;

/**
 * Coordinates manual and post-recording automatic meeting summarization in the main process,
 * preventing duplicate concurrent runs for the same meeting and broadcasting live progress
 * and updated meeting metadata (including refreshed meeting titles) to all windows.
 */
export class MeetingSummaryService {
  private static instance: MeetingSummaryService | null = null;
  private readonly llm = new LLMClient();
  private readonly inFlight = new Map<string, Promise<GenerateSummaryResult>>();
  private broadcaster: BroadcastFn | null = null;

  public static getInstance(): MeetingSummaryService {
    if (!MeetingSummaryService.instance) {
      MeetingSummaryService.instance = new MeetingSummaryService();
    }
    return MeetingSummaryService.instance;
  }

  public setBroadcaster(fn: BroadcastFn): void {
    this.broadcaster = fn;
  }

  private broadcast(channel: string, payload: unknown): void {
    this.broadcaster?.(channel, payload);
  }

  public isGenerating(meetingId: string): boolean {
    return this.inFlight.has(meetingId);
  }

  public triggerAutoSummary(meetingId: string): void {
    if (!meetingId || this.inFlight.has(meetingId)) return;
    void this.generate({ meetingId, autoTrigger: true }).catch((err) => {
      console.warn('[MeetingSummaryService] Auto-summary failed:', err instanceof Error ? err.message : String(err));
    });
  }

  public async generate(params: {
    meetingId: string;
    templateId?: string;
    autoTrigger?: boolean;
  }): Promise<GenerateSummaryResult> {
    const existing = this.inFlight.get(params.meetingId);
    if (existing) return existing;

    const task = this.runGenerate(params).finally(() => {
      this.inFlight.delete(params.meetingId);
    });
    this.inFlight.set(params.meetingId, task);
    return task;
  }

  private async runGenerate(params: {
    meetingId: string;
    templateId?: string;
    autoTrigger?: boolean;
  }): Promise<GenerateSummaryResult> {
    const db = MeetingDatabase.getInstance();
    const meeting = db.getMeeting(params.meetingId);
    if (!meeting) {
      return { ok: false, error: '未找到该会议记录。' };
    }

    const segments = db.getSegments(meeting.id);
    if (segments.length === 0 && !meeting.userNotes.trim()) {
      if (params.autoTrigger) {
        return { ok: false, skipped: true };
      }
      return { ok: false, error: '该会议暂无转录内容或笔记，无法生成总结。' };
    }

    const settings = SettingsStore.getInstance().getAll();
    const effectiveTemplateId =
      params.templateId ||
      (params.autoTrigger
        ? settings.defaultTemplateId || meeting.templateId || 'auto'
        : meeting.templateId || settings.defaultTemplateId || 'auto');

    if (meeting.templateId !== effectiveTemplateId) {
      db.updateMeeting(meeting.id, { templateId: effectiveTemplateId });
    }

    try {
      const output = await runMeetingSummaryPipeline({
        meeting,
        segments,
        templateId: effectiveTemplateId,
        summaryLanguage: settings.summaryLanguage,
        llmClient: this.llm,
        userDictionary: settings.userDictionary,
        onProgress: (ev: SummaryProgressEvent) => this.broadcast('summary:progress', ev),
      });

      const saved = db.saveSummary({
        meetingId: meeting.id,
        templateId: output.templateId,
        title: output.title,
        overview: output.overview,
        markdown: output.markdown,
        summaryJson: JSON.stringify(output.summary),
        model: output.model,
        provider: output.provider,
      });

      this.broadcast('meetings:updated', meeting.id);
      return { ok: true, summary: saved, meeting: db.getMeeting(meeting.id) };
    } catch (err) {
      const message = redactSecrets(err instanceof Error ? err.message : String(err));
      this.broadcast('summary:progress', {
        meetingId: meeting.id,
        status: 'failed',
        detail: message,
        progress: 0,
      });
      return { ok: false, error: message };
    }
  }
}
