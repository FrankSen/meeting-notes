import { contextBridge, ipcRenderer } from 'electron';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('meetingApi', {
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
  deleteMeeting: (id: string) => ipcRenderer.invoke('meetings:delete', id),

  // Summaries
  listTemplates: () => ipcRenderer.invoke('summary:templates'),
  generateSummary: (params: { meetingId: string; templateId?: string }) =>
    ipcRenderer.invoke('summary:generate', params),
  onSummaryProgress: (cb: (ev: any) => void) => subscribe('summary:progress', cb),

  // Export
  exportMeeting: (params: { meetingId: string; format: 'markdown' | 'txt' | 'json' | 'pdf'; includeTranscript?: boolean }) =>
    ipcRenderer.invoke('meetings:export', params),
  copyMarkdown: (params: { meetingId: string; includeTranscript?: boolean }) =>
    ipcRenderer.invoke('meetings:copy-markdown', params),

  // Settings & Credentials (masked status only; raw keys never cross IPC back to renderer)
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Record<string, unknown>) => ipcRenderer.invoke('settings:update', patch),
  getCredentialStatus: () => ipcRenderer.invoke('credentials:status'),
  setCredential: (key: string, value: string) => ipcRenderer.invoke('credentials:set', key, value),
  clearAllCredentials: () => ipcRenderer.invoke('credentials:clear-all'),
  testLlmConnection: () => ipcRenderer.invoke('llm:test'),
  listOllamaModels: (baseUrl?: string) => ipcRenderer.invoke('llm:ollama-models', baseUrl),
});
