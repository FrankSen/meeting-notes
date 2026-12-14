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
  group: string;
  description: string;
}

export interface SummaryProgress {
  meetingId: string;
  status: string;
  detail: string;
  progress: number;
}

export type SttProviderType =
  | 'apple-speech'
  | 'openai-whisper'
  | 'openai-realtime'
  | 'groq-whisper'
  | 'deepgram'
  | 'qwen-realtime';

export type LlmProviderType = 'ollama' | 'openai' | 'openai-compat' | 'anthropic' | 'gemini';

export interface AppSettings {
  inputDeviceId: string | null;
  outputDeviceId: string | null;
  captureSystemAudio: boolean;
  captureMicrophone: boolean;
  echoGuardEnabled: boolean;
  sttProvider: SttProviderType;
  sttLanguage: string;
  openaiSttBaseUrl: string;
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

export interface MeetingApi {
  listAudioDevices(): Promise<AudioDeviceList>;
  getAppleSpeechLocales(): Promise<AppleSpeechLocales>;
  getPermissions(): Promise<{ microphone: string; screen: string }>;
  requestMicPermission(): Promise<boolean>;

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

  listMeetings(query?: string): Promise<MeetingListItem[]>;
  getMeeting(id: string): Promise<{
    meeting: MeetingRecord;
    segments: TranscriptSegment[];
    summaries: MeetingSummaryRecord[];
  } | null>;
  createManualMeeting(input: { title?: string; rawTranscript: string; userNotes?: string }): Promise<MeetingRecord>;
  updateMeeting(id: string, patch: { title?: string; userNotes?: string; templateId?: string }): Promise<MeetingRecord | null>;
  deleteMeeting(id: string): Promise<boolean>;

  listTemplates(): Promise<TemplateInfo[]>;
  generateSummary(params: { meetingId: string; templateId?: string }): Promise<{
    ok: boolean;
    summary?: MeetingSummaryRecord;
    meeting?: MeetingRecord;
    error?: string;
  }>;
  onSummaryProgress(cb: (ev: SummaryProgress) => void): () => void;

  exportMeeting(params: {
    meetingId: string;
    format: 'markdown' | 'txt' | 'json' | 'pdf';
    includeTranscript?: boolean;
  }): Promise<{ ok: boolean; filePath?: string; canceled?: boolean; error?: string }>;
  copyMarkdown(params: { meetingId: string; includeTranscript?: boolean }): Promise<boolean>;

  getSettings(): Promise<AppSettings>;
  updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
  getCredentialStatus(): Promise<CredentialStatusResponse>;
  setCredential(key: string, value: string): Promise<{ ok: boolean; keys: CredentialStatusResponse['keys'] }>;
  clearAllCredentials(): Promise<{ ok: boolean; keys: CredentialStatusResponse['keys'] }>;
  testLlmConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }>;
  listOllamaModels(baseUrl?: string): Promise<string[]>;
}

declare global {
  interface Window {
    meetingApi: MeetingApi;
  }
}
