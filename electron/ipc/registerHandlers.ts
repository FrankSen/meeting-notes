import { app, BrowserWindow, clipboard, ipcMain, systemPreferences } from 'electron';
import { listAudioDevices } from '../audio/AudioDeviceService';
import { readAppleSpeechLocales } from '../audio/AppleSpeechSTT';
import { RecordingSessionManager } from '../audio/RecordingSessionManager';
import { MeetingDatabase } from '../db/MeetingDatabase';
import { LLMClient } from '../llm/LLMClient';
import { listNoteTemplates, runMeetingSummaryPipeline } from '../meeting/MeetingSummaryPipeline';
import { buildExportText, exportMeetingToFile, type ExportFormat } from '../meeting/exporter';
import { CredentialsStore, type CredentialKey } from '../security/CredentialsStore';
import { SettingsStore, type AppSettings } from '../security/SettingsStore';
import { redactSecrets } from '../security/redact';

function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

export function registerIpcHandlers(): void {
  const recorder = RecordingSessionManager.getInstance();
  const db = MeetingDatabase.getInstance();
  const llm = new LLMClient();

  recorder.on('state', (state) => broadcast('recording:state', state));
  recorder.on('level', (level) => broadcast('recording:level', level));
  recorder.on('segment', (seg) => broadcast('recording:segment', seg));
  recorder.on('interim', (ev) => broadcast('recording:interim', ev));
  recorder.on('stt-status', (ev) => broadcast('recording:stt-status', ev));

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
      return { ok: true, meeting };
    } catch (err) {
      return { ok: false, error: redactSecrets(err instanceof Error ? err.message : String(err)) };
    }
  });

  ipcMain.handle('recording:pause', () => recorder.pause());
  ipcMain.handle('recording:resume', () => recorder.resume());

  ipcMain.handle('recording:stop', async () => {
    const meeting = await recorder.stop();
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
    return db.finishMeeting(meeting.id, lines.length * 5000);
  });

  ipcMain.handle(
    'meetings:update',
    (_e, id: string, patch: { title?: string; userNotes?: string; templateId?: string }) =>
      db.updateMeeting(id, patch),
  );

  ipcMain.handle('meetings:delete', (_e, id: string) => db.deleteMeeting(id));

  // ── Summarization & Templates ──────────────────────────────────────────
  ipcMain.handle('summary:templates', () => listNoteTemplates());

  ipcMain.handle('summary:generate', async (_e, params: { meetingId: string; templateId?: string }) => {
    const meeting = db.getMeeting(params.meetingId);
    if (!meeting) return { ok: false, error: '未找到该会议记录。' };
    const segments = db.getSegments(meeting.id);
    const settings = SettingsStore.getInstance().getAll();
    try {
      const output = await runMeetingSummaryPipeline({
        meeting,
        segments,
        templateId: params.templateId,
        llmClient: llm,
        userDictionary: settings.userDictionary,
        onProgress: (ev) => broadcast('summary:progress', ev),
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
      return { ok: true, summary: saved, meeting: db.getMeeting(meeting.id) };
    } catch (err) {
      const message = redactSecrets(err instanceof Error ? err.message : String(err));
      broadcast('summary:progress', {
        meetingId: meeting.id,
        status: 'failed',
        detail: message,
        progress: 0,
      });
      return { ok: false, error: message };
    }
  });

  // ── Export & Clipboard ─────────────────────────────────────────────────
  ipcMain.handle(
    'meetings:export',
    async (_e, params: { meetingId: string; format: ExportFormat; includeTranscript?: boolean }) => {
      const meeting = db.getMeeting(params.meetingId);
      if (!meeting) return { ok: false, error: '未找到会议记录。' };
      const segments = db.getSegments(meeting.id);
      const summaries = db.getSummaries(meeting.id);
      return exportMeetingToFile({
        parentWindow: BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0] ?? null,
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

  // ── Settings, LLM Probe & Encrypted Credentials ────────────────────────
  ipcMain.handle('settings:get', () => SettingsStore.getInstance().getAll());
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) =>
    SettingsStore.getInstance().update(patch),
  );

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
}
