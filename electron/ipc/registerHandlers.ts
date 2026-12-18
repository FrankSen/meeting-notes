import { app, BrowserWindow, clipboard, ipcMain, nativeTheme, shell, systemPreferences } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { listAudioDevices } from '../audio/AudioDeviceService';
import { readAppleSpeechLocales } from '../audio/AppleSpeechSTT';
import { pcm16kToWav } from '../audio/CloudSttProviders';
import { resolveSttEndpoint } from '../audio/sttEndpoints';
import { RecordingSessionManager } from '../audio/RecordingSessionManager';
import { MeetingDatabase } from '../db/MeetingDatabase';
import { LLMClient } from '../llm/LLMClient';
import { listNoteTemplates, renderSummaryMarkdown } from '../meeting/MeetingSummaryPipeline';
import { MeetingSummaryService } from '../meeting/MeetingSummaryService';
import { MeetingQaService } from '../meeting/MeetingQaService';
import { MeetingTranslateService, type TranslateTargetLang } from '../meeting/MeetingTranslateService';
import type { QaActionType } from '../db/MeetingDatabase';
import { buildExportText, exportMeetingToFile, type ExportFormat } from '../meeting/exporter';
import { CredentialsStore, type CredentialKey } from '../security/CredentialsStore';
import { SettingsStore, type AppSettings } from '../security/SettingsStore';
import { redactSecrets } from '../security/redact';
import { WindowController } from '../window/WindowController';

function broadcast(channel: string, payload: unknown): void {
  WindowController.getInstance().broadcast(channel, payload);
}

async function testSttConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const started = Date.now();
  const settings = SettingsStore.getInstance().getAll();
  const creds = CredentialsStore.getInstance();
  const provider = settings.sttProvider;

  try {
    if (provider === 'apple-speech') {
      if (process.platform !== 'darwin') {
        return { ok: false, message: 'Apple Speech 仅支持 macOS 26 及以上系统。', latencyMs: Date.now() - started };
      }
      const info = await readAppleSpeechLocales();
      return info.available
        ? {
            ok: true,
            message: `Apple Speech 本地引擎就绪（已安装 ${info.installed.length} 个离线语言包）`,
            latencyMs: Date.now() - started,
          }
        : {
            ok: false,
            message: '当前 macOS 版本或环境不可用 Apple Speech，请切换其他 STT 引擎。',
            latencyMs: Date.now() - started,
          };
    }

    if (provider === 'custom-http') {
      const endpoint = resolveSttEndpoint(settings, 'custom-http');
      if (!endpoint) {
        return { ok: false, message: '请先填写自定义语音识别请求地址。', latencyMs: Date.now() - started };
      }
      const apiKey = creds.get('customSttApiKey');
      const model = settings.customSttModel?.trim() || 'funasr-offline';
      const silentWav = pcm16kToWav(Buffer.alloc(16000 * 2 * 0.4));
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(silentWav)], { type: 'audio/wav' }), 'probe.wav');
      form.append('model', model);
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 160)}`);
      }
      return {
        ok: true,
        message: `连接成功 (${endpoint} · model=${model})`,
        latencyMs: Date.now() - started,
      };
    }

    if (provider === 'openai-whisper' || provider === 'openai-realtime') {
      const apiKey = creds.get('openaiSttApiKey') || creds.get('openaiApiKey');
      const endpoint = resolveSttEndpoint(settings, provider);
      const isCustom = Boolean(
        settings.sttCustomUrls?.[provider]?.trim() ||
          (provider === 'openai-whisper' && settings.openaiSttBaseUrl?.trim()),
      );
      if (!apiKey && !isCustom) {
        return { ok: false, message: '请先填写并保存 OpenAI API Key。', latencyMs: Date.now() - started };
      }
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      if (provider === 'openai-whisper') {
        const modelsUrl = endpoint.replace(/\/audio\/transcriptions$/i, '/models');
        const res = await fetch(modelsUrl, { headers, signal: AbortSignal.timeout(10_000) });
        if (res.ok) {
          return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
        }
        // Fallback: probe transcription endpoint directly (for whisper.cpp / custom servers without /models)
        const silentWav = pcm16kToWav(Buffer.alloc(16000 * 2 * 0.4));
        const form = new FormData();
        form.append('file', new Blob([new Uint8Array(silentWav)], { type: 'audio/wav' }), 'probe.wav');
        form.append('model', settings.openaiSttModel?.trim() || 'whisper-1');
        const probeRes = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: form,
          signal: AbortSignal.timeout(15_000),
        });
        if (!probeRes.ok) {
          const body = await probeRes.text().catch(() => '');
          throw new Error(`HTTP ${probeRes.status}: ${body.slice(0, 140)}`);
        }
        return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
      }
      const httpProbe = endpoint.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/realtime.*$/i, '/models');
      const res = await fetch(httpProbe, { headers, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 140)}`);
      }
      return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
    }

    if (provider === 'groq-whisper') {
      const apiKey = creds.get('groqSttApiKey');
      if (!apiKey) return { ok: false, message: '请先填写并保存 Groq API Key。', latencyMs: Date.now() - started };
      const endpoint = resolveSttEndpoint(settings, 'groq-whisper');
      const modelsUrl = endpoint.replace(/\/audio\/transcriptions$/i, '/models');
      const res = await fetch(modelsUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
    }

    if (provider === 'deepgram') {
      const apiKey = creds.get('deepgramApiKey');
      if (!apiKey) return { ok: false, message: '请先填写并保存 Deepgram API Key。', latencyMs: Date.now() - started };
      const endpoint = resolveSttEndpoint(settings, 'deepgram');
      const probeUrl = endpoint.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/listen.*$/i, '/projects');
      const res = await fetch(probeUrl, {
        headers: { Authorization: `Token ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
    }

    if (provider === 'qwen-realtime') {
      const apiKey = creds.get('qwenAsrApiKey');
      if (!apiKey) {
        return { ok: false, message: '请先填写并保存阿里云 DashScope API Key。', latencyMs: Date.now() - started };
      }
      const endpoint = resolveSttEndpoint(settings, 'qwen-realtime');
      const res = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { ok: true, message: `连接成功 (${endpoint})`, latencyMs: Date.now() - started };
    }

    return { ok: false, message: `未知 STT 引擎: ${provider}`, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      message: redactSecrets(err instanceof Error ? err.message : String(err)),
      latencyMs: Date.now() - started,
    };
  }
}

export function registerIpcHandlers(): void {
  const recorder = RecordingSessionManager.getInstance();
  const db = MeetingDatabase.getInstance();
  const llm = new LLMClient();
  const winCtrl = WindowController.getInstance();
  const summaryService = MeetingSummaryService.getInstance();
  summaryService.setBroadcaster(broadcast);
  const qaService = MeetingQaService.getInstance();
  qaService.setBroadcaster(broadcast);
  const translateService = MeetingTranslateService.getInstance();

  recorder.on('state', (state) => broadcast('recording:state', state));
  recorder.on('level', (level) => broadcast('recording:level', level));
  recorder.on('segment', (seg) => broadcast('recording:segment', seg));
  recorder.on('interim', (ev) => broadcast('recording:interim', ev));
  recorder.on('stt-status', (ev) => broadcast('recording:stt-status', ev));

  // ── Window & Overlay Controls ──────────────────────────────────────────
  ipcMain.handle('window:minimize', () => winCtrl.minimizeMainWindow());
  ipcMain.handle('window:maximize', () => winCtrl.toggleMaximizeMainWindow());
  ipcMain.handle('window:close', () => winCtrl.closeMainWindow());
  ipcMain.handle('window:is-maximized', () => winCtrl.isMainMaximized());
  ipcMain.handle('window:show-main', (_e, openSettings?: boolean) => winCtrl.showMainWindow(!!openSettings));
  ipcMain.handle('window:minimize-to-overlay', () => winCtrl.minimizeToOverlay());

  ipcMain.handle('overlay:get-state', () => winCtrl.getOverlayState());
  ipcMain.handle('overlay:show', (_e, expanded?: boolean) => winCtrl.showOverlay(expanded));
  ipcMain.handle('overlay:hide', () => winCtrl.hideOverlay());
  ipcMain.handle('overlay:toggle', () => winCtrl.toggleOverlay());
  ipcMain.handle('overlay:set-expanded', (_e, expanded: boolean) => winCtrl.setOverlayExpanded(expanded));
  ipcMain.handle('overlay:toggle-expand', () => winCtrl.toggleOverlayExpand());

  ipcMain.handle('theme:system', () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light'));
  ipcMain.handle('shortcuts:status', () => winCtrl.getShortcutStatus());
  ipcMain.handle('shortcuts:set-capture-mode', (_e, active: boolean) => {
    winCtrl.setShortcutCaptureMode(!!active);
  });

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    userDataPath: app.getPath('userData'),
  }));
  ipcMain.handle('app:open-data-dir', async () => {
    await shell.openPath(app.getPath('userData'));
    return true;
  });
  ipcMain.handle('app:open-external', async (_e, url: string) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });

  // ── Audio & Permissions ────────────────────────────────────────────────
  ipcMain.handle('audio:list-devices', async () => listAudioDevices());
  ipcMain.handle('audio:apple-speech-locales', async () => readAppleSpeechLocales());

  ipcMain.handle('audio:permissions', async () => {
    if (process.platform !== 'darwin') {
      return { microphone: 'granted', screen: 'granted' };
    }
    const mic = systemPreferences.getMediaAccessStatus('microphone');
    const screen = systemPreferences.getMediaAccessStatus('screen');
    return { microphone: mic, screen };
  });

  ipcMain.handle('audio:request-mic-permission', async () => {
    if (process.platform !== 'darwin') return true;
    return systemPreferences.askForMediaAccess('microphone');
  });

  // ── Recording Session ──────────────────────────────────────────────────
  ipcMain.handle('recording:get-state', () => recorder.getState());

  ipcMain.handle('recording:start', async (_e, opts?: { title?: string; templateId?: string }) => {
    try {
      const meeting = await recorder.start(opts);
      broadcast('meetings:updated', meeting.id);
      return { ok: true, meeting };
    } catch (err) {
      return { ok: false, error: redactSecrets(err instanceof Error ? err.message : String(err)) };
    }
  });

  ipcMain.handle('recording:pause', () => recorder.pause());
  ipcMain.handle('recording:resume', () => recorder.resume());

  ipcMain.handle('recording:stop', async () => {
    const meeting = await recorder.stop();
    broadcast('meetings:updated', meeting?.id ?? null);
    if (meeting?.id) {
      summaryService.triggerAutoSummary(meeting.id);
    }
    return { ok: true, meeting };
  });

  // ── Meetings & Transcripts ─────────────────────────────────────────────
  ipcMain.handle('meetings:list', (_e, query?: string) => db.listMeetings(query));

  ipcMain.handle('meetings:get', (_e, id: string) => {
    const meeting = db.getMeeting(id);
    if (!meeting) return null;
    return {
      meeting,
      segments: db.getSegments(id),
      summaries: db.getSummaries(id),
    };
  });

  ipcMain.handle('meetings:create-manual', (_e, input: { title?: string; rawTranscript: string; userNotes?: string }) => {
    const meeting = db.createMeeting(input.title || '导入的会议记录');
    const now = meeting.startedAt;
    const lines = String(input.rawTranscript || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    lines.forEach((line, idx) => {
      const m = line.match(/^(?:\[[^\]]+\]\s*)?([^:：]{1,24})[:：]\s*(.+)$/);
      const rawSpeaker = m?.[1]?.trim() || '';
      const text = m?.[2]?.trim() || line;
      const isMe = /^(我|me|you|user)$/i.test(rawSpeaker);
      db.appendSegment({
        meetingId: meeting.id,
        speaker: isMe ? 'me' : 'other',
        speakerLabel: rawSpeaker || (isMe ? '我' : '对方'),
        text,
        timestampMs: now + idx * 5000,
      });
    });
    if (input.userNotes?.trim()) {
      db.updateMeeting(meeting.id, { userNotes: input.userNotes.trim() });
    }
    const finished = db.finishMeeting(meeting.id, lines.length * 5000);
    broadcast('meetings:updated', meeting.id);
    return finished;
  });

  ipcMain.handle(
    'meetings:update',
    (_e, id: string, patch: { title?: string; userNotes?: string; templateId?: string }) => {
      const updated = db.updateMeeting(id, patch);
      if (updated) broadcast('meetings:updated', id);
      return updated;
    },
  );

  ipcMain.handle('meetings:append-note', (_e, params: { meetingId: string; note: string }) => {
    const meeting = db.getMeeting(params.meetingId);
    const trimmed = String(params.note || '').trim();
    if (!meeting || !trimmed) return null;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - meeting.startedAt) / 1000));
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(elapsedSec % 60).padStart(2, '0');
    const line = `[${mm}:${ss}] ${trimmed}`;
    const combined = meeting.userNotes?.trim() ? `${meeting.userNotes.trim()}\n${line}` : line;
    const updated = db.updateMeeting(meeting.id, { userNotes: combined });
    if (updated) broadcast('meetings:updated', meeting.id);
    return updated;
  });

  ipcMain.handle('meetings:delete', (_e, id: string) => {
    const existing = db.getMeeting(id);
    const ok = db.deleteMeeting(id);
    if (ok && existing?.audioPath && /^[a-zA-Z0-9_-]+\.wav$/.test(existing.audioPath)) {
      const fullPath = path.join(app.getPath('userData'), 'recordings', existing.audioPath);
      try {
        fs.rmSync(fullPath, { force: true });
      } catch {
        // ignore cleanup errors
      }
    }
    if (ok) broadcast('meetings:updated', null);
    return ok;
  });

  ipcMain.handle(
    'meetings:rename-speaker',
    (_e, params: { meetingId: string; oldLabel: string; newLabel: string }) => {
      const updatedCount = db.renameSpeakerLabel(params.meetingId, params.oldLabel, params.newLabel);
      if (updatedCount > 0) broadcast('meetings:updated', params.meetingId);
      return { ok: true, updatedCount };
    },
  );

  ipcMain.handle(
    'meetings:update-segment',
    (_e, params: { meetingId: string; segmentIds: number[]; text: string }) => {
      const updated = db.updateTranscriptSegments(params.meetingId, params.segmentIds, params.text);
      if (updated) broadcast('meetings:updated', params.meetingId);
      return { ok: Boolean(updated), segment: updated };
    },
  );

  ipcMain.handle(
    'meetings:delete-segments',
    (_e, params: { meetingId: string; segmentIds: number[] }) => {
      const deletedCount = db.deleteTranscriptSegments(params.meetingId, params.segmentIds);
      if (deletedCount > 0) broadcast('meetings:updated', params.meetingId);
      return { ok: deletedCount > 0, deletedCount };
    },
  );

  // ── Summarization & Templates ──────────────────────────────────────────
  ipcMain.handle('summary:templates', () => listNoteTemplates());

  ipcMain.handle('summary:generate', async (_e, params: { meetingId: string; templateId?: string }) => {
    return summaryService.generate({
      meetingId: params.meetingId,
      templateId: params.templateId,
      autoTrigger: false,
    });
  });

  ipcMain.handle(
    'summary:toggle-action',
    (_e, params: { meetingId: string; summaryId: string; index: number; status: 'open' | 'done' }) => {
      const meeting = db.getMeeting(params.meetingId);
      const summaries = db.getSummaries(params.meetingId);
      const target = summaries.find((s) => s.id === params.summaryId) ?? summaries[0];
      if (!meeting || !target) return null;
      try {
        const parsed = JSON.parse(target.summaryJson);
        if (!Array.isArray(parsed?.actionItems) || !parsed.actionItems[params.index]) return null;
        parsed.actionItems[params.index].status = params.status;
        const settings = SettingsStore.getInstance().getAll();
        const markdown = renderSummaryMarkdown(parsed, meeting, settings.summaryLanguage);
        const updated = db.updateSummaryJson(target.id, JSON.stringify(parsed), markdown);
        if (updated) broadcast('meetings:updated', meeting.id);
        return updated;
      } catch {
        return null;
      }
    },
  );

  ipcMain.handle(
    'summary:update',
    (_e, params: { meetingId: string; summaryId: string; summaryJson: string }) => {
      const meeting = db.getMeeting(params.meetingId);
      const summaries = db.getSummaries(params.meetingId);
      const target = summaries.find((s) => s.id === params.summaryId) ?? summaries[0];
      if (!meeting || !target) return null;
      try {
        const parsed = JSON.parse(params.summaryJson);
        const settings = SettingsStore.getInstance().getAll();
        const overview = typeof parsed?.overview === 'string' ? parsed.overview.trim() : target.overview;
        const markdown = renderSummaryMarkdown(parsed, meeting, settings.summaryLanguage);
        const updated = db.updateSummaryJson(target.id, JSON.stringify(parsed), markdown, overview);
        if (updated) broadcast('meetings:updated', meeting.id);
        return updated;
      } catch {
        return null;
      }
    },
  );

  // ── Meeting Q&A Copilot & Translation ──────────────────────────────────
  ipcMain.handle('qa:list', (_e, meetingId: string) => qaService.getMessages(meetingId));

  ipcMain.handle(
    'qa:ask',
    async (_e, params: { meetingId: string; question: string; actionType?: QaActionType; includeHistory?: boolean }) => {
      return qaService.ask(params);
    },
  );

  ipcMain.handle('qa:abort', (_e, meetingId: string) => qaService.abort(meetingId));

  ipcMain.handle('qa:clear', (_e, meetingId: string) => qaService.clearMessages(meetingId));

  ipcMain.handle(
    'summary:translate',
    async (_e, params: { meetingId: string; targetLang: TranslateTargetLang }) => {
      return translateService.translateMeeting(params);
    },
  );

  // ── Export & Clipboard ─────────────────────────────────────────────────
  ipcMain.handle(
    'meetings:export',
    async (_e, params: { meetingId: string; format: ExportFormat; includeTranscript?: boolean }) => {
      const meeting = db.getMeeting(params.meetingId);
      if (!meeting) return { ok: false, error: '未找到会议记录。' };
      const segments = db.getSegments(meeting.id);
      const summaries = db.getSummaries(meeting.id);
      return exportMeetingToFile({
        parentWindow: winCtrl.getMainWindow() ?? BrowserWindow.getFocusedWindow() ?? null,
        meeting,
        segments,
        summary: summaries[0] ?? null,
        format: params.format,
        includeTranscript: params.includeTranscript,
      });
    },
  );

  ipcMain.handle('meetings:copy-markdown', (_e, params: { meetingId: string; includeTranscript?: boolean }) => {
    const meeting = db.getMeeting(params.meetingId);
    if (!meeting) return false;
    const text = buildExportText({
      meeting,
      segments: db.getSegments(meeting.id),
      summary: db.getSummaries(meeting.id)[0] ?? null,
      includeTranscript: params.includeTranscript ?? false,
    });
    clipboard.writeText(text);
    return true;
  });

  // ── Settings, STT/LLM Probe & Encrypted Credentials ────────────────────
  ipcMain.handle('settings:get', () => SettingsStore.getInstance().getAll());
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const updated = SettingsStore.getInstance().update(patch);
    winCtrl.onSettingsUpdated(updated);
    return updated;
  });

  ipcMain.handle('credentials:status', () => ({
    keyringAvailable: CredentialsStore.getInstance().isOsKeyringAvailable(),
    userDataPath: app.getPath('userData'),
    keys: CredentialsStore.getInstance().getStatus(),
  }));

  ipcMain.handle('credentials:set', (_e, key: CredentialKey, value: string) => {
    const ok = CredentialsStore.getInstance().set(key, value);
    return { ok, keys: CredentialsStore.getInstance().getStatus() };
  });

  ipcMain.handle('credentials:clear-all', () => {
    CredentialsStore.getInstance().clearAll();
    return { ok: true, keys: CredentialsStore.getInstance().getStatus() };
  });

  ipcMain.handle('llm:test', () => llm.testConnection());
  ipcMain.handle('llm:ollama-models', (_e, baseUrl?: string) => llm.listOllamaModels(baseUrl));
  ipcMain.handle('stt:test', () => testSttConnection());
}
