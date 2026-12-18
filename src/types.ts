export interface AudioDeviceInfo {
  id: string;
  name: string;
}

export interface AudioDeviceList {
  inputs: AudioDeviceInfo[];
  outputs: AudioDeviceInfo[];
  defaultInput: string;
  defaultOutput: string;
}

export interface AppleSpeechLocales {
  available: boolean;
  supported: string[];
  installed: string[];
  reserved: string[];
  maxReserved: number;
}

export interface RecordingState {
  status: 'idle' | 'recording' | 'paused' | 'stopping';
  meetingId: string | null;
  startedAt: number | null;
  elapsedMs: number;
  micActive: boolean;
  systemActive: boolean;
  sttProvider: string;
  warning?: string;
}

export interface MeetingRecord {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  status: 'recording' | 'completed';
  userNotes: string;
  templateId: string;
  audioPath?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MeetingListItem extends MeetingRecord {
  segmentCount: number;
  hasSummary: boolean;
  previewText: string;
}

export interface TranscriptSegment {
  id: number;
  meetingId: string;
  speaker: 'me' | 'other';
  speakerLabel: string;
  text: string;
  timestampMs: number;
  confidence: number;
}

export interface LiveInterim {
  meetingId: string;
  speaker: 'me' | 'other';
  speakerLabel: string;
  text: string;
  timestampMs: number;
}

export interface MeetingSummaryRecord {
  id: string;
  meetingId: string;
  templateId: string;
  title: string;
  overview: string;
  markdown: string;
  summaryJson: string;
  model: string;
  provider: string;
  createdAt: number;
}

export interface TemplateInfo {
  id: string;
  name: string;
  nameEn?: string;
  group: string;
  groupEn?: string;
  description: string;
  sections?: string[];
}

export interface SummaryProgress {
  meetingId: string;
  status: string;
  detail: string;
  progress: number;
}

export type QaActionType = 'chat' | 'mindmap' | 'insights' | 'followup';

export interface MeetingChatMessage {
  id: string;
  meetingId: string;
  role: 'user' | 'assistant';
  content: string;
  actionType: QaActionType;
  model: string;
  provider: string;
  createdAt: number;
}

export interface QaStreamEvent {
  requestId: string;
  meetingId: string;
  actionType: QaActionType;
  status: 'streaming' | 'completed' | 'error' | 'aborted';
  delta?: string;
  fullContent?: string;
  message?: MeetingChatMessage;
  relatedMeetings?: Array<{ id: string; title: string; startedAt: number }>;
  error?: string;
}

export type SttProviderType =
  | 'apple-speech'
  | 'custom-http'
  | 'openai-whisper'
  | 'openai-realtime'
  | 'groq-whisper'
  | 'deepgram'
  | 'qwen-realtime';

export type LlmProviderType = 'ollama' | 'openai' | 'openai-compat' | 'anthropic' | 'gemini';
export type UiLanguage = 'zh' | 'en';
export type ThemePreference = 'light' | 'dark' | 'system';
export type CloseBehavior = 'tray' | 'quit';
export type OverlayStyle = 'default' | 'liquid-glass' | 'modern';

export interface ShortcutConfig {
  toggleOverlay: string;
  toggleOverlayExpand: string;
  toggleRecording: string;
  toggleMainWindow: string;
}

export interface ShortcutStatus {
  toggleOverlay: boolean;
  toggleOverlayExpand: boolean;
  toggleRecording: boolean;
  toggleMainWindow: boolean;
}

export type ShortcutCaptureEvent =
  | { type: 'captured'; accelerator: string }
  | { type: 'modifiers'; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean }
  | { type: 'invalid' }
  | { type: 'cancel' };

export interface OverlayState {
  visible: boolean;
  expanded: boolean;
}

export interface AppSettings {
  uiLanguage: UiLanguage;
  theme: ThemePreference;
  closeBehavior: CloseBehavior;
  overlayStyle: OverlayStyle;
  overlayOpacity: number;
  overlayAlwaysOnTop: boolean;
  overlayAutoShowOnRecord: boolean;
  overlayAutoExpandOnRecord: boolean;
  overlayMinimizeMainOnRecord: boolean;
  overlayPosition: { x: number; y: number } | null;
  shortcuts: ShortcutConfig;

  inputDeviceId: string | null;
  outputDeviceId: string | null;
  captureSystemAudio: boolean;
  captureMicrophone: boolean;
  echoGuardEnabled: boolean;
  saveMeetingAudio: boolean;
  sttProvider: SttProviderType;
  sttLanguage: string;
  sttCustomUrls: Partial<Record<SttProviderType, string>>;
  customSttUrl: string;
  customSttModel: string;
  openaiSttBaseUrl: string;
  openaiSttModel: string;
  groqSttModel: string;
  deepgramModel: string;
  userDictionary: string[];
  llmProvider: LlmProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openaiModel: string;
  openaiCompatBaseUrl: string;
  openaiCompatModel: string;
  anthropicModel: string;
  geminiModel: string;
  summaryLanguage: string;
  defaultTemplateId: string;
}

export interface CredentialStatusResponse {
  keyringAvailable: boolean;
  userDataPath: string;
  keys: Record<string, { configured: boolean; masked: string }>;
}

export interface AppInfo {
  version: string;
  platform: string;
  arch: string;
  userDataPath: string;
}

export interface MeetingApi {
  platform: string;

  // Window & Overlay
  windowMinimize(): Promise<void>;
  windowMaximize(): Promise<void>;
  windowClose(): Promise<void>;
  windowIsMaximized(): Promise<boolean>;
  showMainWindow(openSettings?: boolean): Promise<void>;
  minimizeToOverlay(): Promise<OverlayState>;
  onWindowMaximizedChanged(cb: (maximized: boolean) => void): () => void;
  onOpenSettingsRequest(cb: () => void): () => void;

  getOverlayState(): Promise<OverlayState>;
  showOverlay(expanded?: boolean): Promise<OverlayState>;
  hideOverlay(): Promise<OverlayState>;
  toggleOverlay(): Promise<OverlayState>;
  setOverlayExpanded(expanded: boolean): Promise<OverlayState>;
  toggleOverlayExpand(): Promise<OverlayState>;
  onOverlayState(cb: (state: OverlayState) => void): () => void;

  getSystemTheme(): Promise<'light' | 'dark'>;
  onSystemThemeChanged(cb: (theme: 'light' | 'dark') => void): () => void;
  getShortcutStatus(): Promise<ShortcutStatus>;
  setShortcutCaptureMode(active: boolean): Promise<void>;
  onShortcutCaptureEvent(cb: (ev: ShortcutCaptureEvent) => void): () => void;

  getAppInfo(): Promise<AppInfo>;
  openDataDir(): Promise<boolean>;
  openExternal(url: string): Promise<boolean>;

  // Audio & Permissions
  listAudioDevices(): Promise<AudioDeviceList>;
  getAppleSpeechLocales(): Promise<AppleSpeechLocales>;
  getPermissions(): Promise<{ microphone: string; screen: string }>;
  requestMicPermission(): Promise<boolean>;

  // Recording
  getRecordingState(): Promise<RecordingState>;
  startRecording(opts?: { title?: string; templateId?: string }): Promise<{ ok: boolean; meeting?: MeetingRecord; error?: string }>;
  pauseRecording(): Promise<RecordingState>;
  resumeRecording(): Promise<RecordingState>;
  stopRecording(): Promise<{ ok: boolean; meeting?: MeetingRecord | null }>;

  onRecordingState(cb: (state: RecordingState) => void): () => void;
  onRecordingLevel(cb: (level: { mic: number; system: number }) => void): () => void;
  onRecordingSegment(cb: (seg: TranscriptSegment) => void): () => void;
  onRecordingInterim(cb: (ev: LiveInterim) => void): () => void;
  onSttStatus(cb: (ev: { channel: string; message: string }) => void): () => void;

  // Meetings
  listMeetings(query?: string): Promise<MeetingListItem[]>;
  getMeeting(id: string): Promise<{
    meeting: MeetingRecord;
    segments: TranscriptSegment[];
    summaries: MeetingSummaryRecord[];
  } | null>;
  createManualMeeting(input: { title?: string; rawTranscript: string; userNotes?: string }): Promise<MeetingRecord>;
  updateMeeting(id: string, patch: { title?: string; userNotes?: string; templateId?: string }): Promise<MeetingRecord | null>;
  appendMeetingNote(meetingId: string, note: string): Promise<MeetingRecord | null>;
  deleteMeeting(id: string): Promise<boolean>;
  renameSpeakerLabel(params: {
    meetingId: string;
    oldLabel: string;
    newLabel: string;
  }): Promise<{ ok: boolean; updatedCount: number }>;
  updateTranscriptSegment(params: {
    meetingId: string;
    segmentIds: number[];
    text: string;
  }): Promise<{ ok: boolean; segment: TranscriptSegment | null }>;
  deleteTranscriptSegments(params: {
    meetingId: string;
    segmentIds: number[];
  }): Promise<{ ok: boolean; deletedCount: number }>;
  onMeetingsUpdated(cb: (meetingId: string | null) => void): () => void;

  // Summaries
  listTemplates(): Promise<TemplateInfo[]>;
  generateSummary(params: { meetingId: string; templateId?: string }): Promise<{
    ok: boolean;
    summary?: MeetingSummaryRecord;
    meeting?: MeetingRecord;
    error?: string;
  }>;
  toggleActionItem(params: {
    meetingId: string;
    summaryId: string;
    index: number;
    status: 'open' | 'done';
  }): Promise<MeetingSummaryRecord | null>;
  updateSummary(params: {
    meetingId: string;
    summaryId: string;
    summaryJson: string;
  }): Promise<MeetingSummaryRecord | null>;
  onSummaryProgress(cb: (ev: SummaryProgress) => void): () => void;

  // Meeting Q&A Copilot & Translation
  listQaMessages(meetingId: string): Promise<MeetingChatMessage[]>;
  askMeetingQa(params: {
    meetingId: string;
    question: string;
    actionType?: QaActionType;
    includeHistory?: boolean;
  }): Promise<{
    ok: boolean;
    requestId?: string;
    userMessage?: MeetingChatMessage;
    assistantMessage?: MeetingChatMessage;
    relatedMeetings?: Array<{ id: string; title: string; startedAt: number }>;
    aborted?: boolean;
    error?: string;
  }>;
  abortMeetingQa(meetingId: string): Promise<boolean>;
  clearQaMessages(meetingId: string): Promise<boolean>;
  onQaStream(cb: (ev: QaStreamEvent) => void): () => void;
  translateMeeting(params: {
    meetingId: string;
    targetLang: 'en' | 'zh-CN';
  }): Promise<{
    ok: boolean;
    targetLang: 'en' | 'zh-CN';
    translatedMarkdown?: string;
    model?: string;
    provider?: string;
    error?: string;
  }>;

  // Export
  exportMeeting(params: {
    meetingId: string;
    format: 'markdown' | 'txt' | 'json' | 'pdf';
    includeTranscript?: boolean;
  }): Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  copyMarkdown(params: { meetingId: string; includeTranscript?: boolean }): Promise<boolean>;

  // Settings & Credentials
  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  onSettingsChanged(cb: (settings: AppSettings) => void): () => void;
  getCredentialStatus(): Promise<CredentialStatusResponse>;
  setCredential(key: string, value: string): Promise<{ ok: boolean; keys: CredentialStatusResponse['keys'] }>;
  clearAllCredentials(): Promise<{ ok: boolean; keys: CredentialStatusResponse['keys'] }>;
  testLlmConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }>;
  listOllamaModels(baseUrl?: string): Promise<string[]>;
  testSttConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }>;
}

declare global {
  interface Window {
    meetingApi: MeetingApi;
  }
}
