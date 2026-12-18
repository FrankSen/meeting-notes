import { contextBridge, ipcRenderer } from 'electron';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('meetingApi', {
  platform: process.platform,

  // Window & Overlay Controls
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  showMainWindow: (openSettings?: boolean) => ipcRenderer.invoke('window:show-main', openSettings),
  minimizeToOverlay: () => ipcRenderer.invoke('window:minimize-to-overlay'),
  onWindowMaximizedChanged: (cb: (maximized: boolean) => void) => subscribe('window:maximized-changed', cb),
  onOpenSettingsRequest: (cb: () => void) => subscribe('ui:open-settings', cb),

  getOverlayState: () => ipcRenderer.invoke('overlay:get-state'),
  showOverlay: (expanded?: boolean) => ipcRenderer.invoke('overlay:show', expanded),
  hideOverlay: () => ipcRenderer.invoke('overlay:hide'),
  toggleOverlay: () => ipcRenderer.invoke('overlay:toggle'),
  setOverlayExpanded: (expanded: boolean) => ipcRenderer.invoke('overlay:set-expanded', expanded),
  toggleOverlayExpand: () => ipcRenderer.invoke('overlay:toggle-expand'),
  onOverlayState: (cb: (state: { visible: boolean; expanded: boolean }) => void) => subscribe('overlay:state', cb),

  getSystemTheme: () => ipcRenderer.invoke('theme:system'),
  onSystemThemeChanged: (cb: (theme: 'light' | 'dark') => void) => subscribe('theme:system-changed', cb),
  getShortcutStatus: () => ipcRenderer.invoke('shortcuts:status'),
  setShortcutCaptureMode: (active: boolean) => ipcRenderer.invoke('shortcuts:set-capture-mode', active),
  onShortcutCaptureEvent: (cb: (ev: any) => void) => subscribe('shortcuts:capture-event', cb),

  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openDataDir: () => ipcRenderer.invoke('app:open-data-dir'),
  openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),

  // Audio & Permissions
  listAudioDevices: () => ipcRenderer.invoke('audio:list-devices'),
  getAppleSpeechLocales: () => ipcRenderer.invoke('audio:apple-speech-locales'),
  getPermissions: () => ipcRenderer.invoke('audio:permissions'),
  requestMicPermission: () => ipcRenderer.invoke('audio:request-mic-permission'),

  // Recording
  getRecordingState: () => ipcRenderer.invoke('recording:get-state'),
  startRecording: (opts?: { title?: string; templateId?: string }) => ipcRenderer.invoke('recording:start', opts),
  pauseRecording: () => ipcRenderer.invoke('recording:pause'),
  resumeRecording: () => ipcRenderer.invoke('recording:resume'),
  stopRecording: () => ipcRenderer.invoke('recording:stop'),

  // Recording events
  onRecordingState: (cb: (state: any) => void) => subscribe('recording:state', cb),
  onRecordingLevel: (cb: (level: { mic: number; system: number }) => void) => subscribe('recording:level', cb),
  onRecordingSegment: (cb: (seg: any) => void) => subscribe('recording:segment', cb),
  onRecordingInterim: (cb: (ev: any) => void) => subscribe('recording:interim', cb),
  onSttStatus: (cb: (ev: { channel: string; message: string }) => void) => subscribe('recording:stt-status', cb),

  // Meetings
  listMeetings: (query?: string) => ipcRenderer.invoke('meetings:list', query),
  getMeeting: (id: string) => ipcRenderer.invoke('meetings:get', id),
  createManualMeeting: (input: { title?: string; rawTranscript: string; userNotes?: string }) =>
    ipcRenderer.invoke('meetings:create-manual', input),
  updateMeeting: (id: string, patch: { title?: string; userNotes?: string; templateId?: string }) =>
    ipcRenderer.invoke('meetings:update', id, patch),
  appendMeetingNote: (meetingId: string, note: string) =>
    ipcRenderer.invoke('meetings:append-note', { meetingId, note }),
  deleteMeeting: (id: string) => ipcRenderer.invoke('meetings:delete', id),
  renameSpeakerLabel: (params: { meetingId: string; oldLabel: string; newLabel: string }) =>
    ipcRenderer.invoke('meetings:rename-speaker', params),
  updateTranscriptSegment: (params: { meetingId: string; segmentIds: number[]; text: string }) =>
    ipcRenderer.invoke('meetings:update-segment', params),
  deleteTranscriptSegments: (params: { meetingId: string; segmentIds: number[] }) =>
    ipcRenderer.invoke('meetings:delete-segments', params),
  onMeetingsUpdated: (cb: (meetingId: string | null) => void) => subscribe('meetings:updated', cb),

  // Summaries
  listTemplates: () => ipcRenderer.invoke('summary:templates'),
  generateSummary: (params: { meetingId: string; templateId?: string }) =>
    ipcRenderer.invoke('summary:generate', params),
  toggleActionItem: (params: { meetingId: string; summaryId: string; index: number; status: 'open' | 'done' }) =>
    ipcRenderer.invoke('summary:toggle-action', params),
  updateSummary: (params: { meetingId: string; summaryId: string; summaryJson: string }) =>
    ipcRenderer.invoke('summary:update', params),
  onSummaryProgress: (cb: (ev: any) => void) => subscribe('summary:progress', cb),

  // Meeting Q&A Copilot & Translation
  listQaMessages: (meetingId: string) => ipcRenderer.invoke('qa:list', meetingId),
  askMeetingQa: (params: {
    meetingId: string;
    question: string;
    actionType?: 'chat' | 'mindmap' | 'insights' | 'followup';
    includeHistory?: boolean;
  }) => ipcRenderer.invoke('qa:ask', params),
  abortMeetingQa: (meetingId: string) => ipcRenderer.invoke('qa:abort', meetingId),
  clearQaMessages: (meetingId: string) => ipcRenderer.invoke('qa:clear', meetingId),
  onQaStream: (cb: (ev: any) => void) => subscribe('qa:stream', cb),
  translateMeeting: (params: { meetingId: string; targetLang: 'en' | 'zh-CN' }) =>
    ipcRenderer.invoke('summary:translate', params),

  // Export
  exportMeeting: (params: { meetingId: string; format: 'markdown' | 'txt' | 'json' | 'pdf'; includeTranscript?: boolean }) =>
    ipcRenderer.invoke('meetings:export', params),
  copyMarkdown: (params: { meetingId: string; includeTranscript?: boolean }) =>
    ipcRenderer.invoke('meetings:copy-markdown', params),

  // Settings & Credentials
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('settings:update', patch),
  onSettingsChanged: (cb: (settings: any) => void) => subscribe('settings:changed', cb),
  getCredentialStatus: () => ipcRenderer.invoke('credentials:status'),
  setCredential: (key: string, value: string) => ipcRenderer.invoke('credentials:set', key, value),
  clearAllCredentials: () => ipcRenderer.invoke('credentials:clear-all'),
  testLlmConnection: () => ipcRenderer.invoke('llm:test'),
  listOllamaModels: (baseUrl?: string) => ipcRenderer.invoke('llm:ollama-models', baseUrl),
  testSttConnection: () => ipcRenderer.invoke('stt:test'),
});
