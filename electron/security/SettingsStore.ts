import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export type SttProviderType =
  | 'apple-speech'
  | 'openai-whisper'
  | 'openai-realtime'
  | 'groq-whisper'
  | 'deepgram'
  | 'qwen-realtime';

export type LlmProviderType =
  | 'ollama'
  | 'openai'
  | 'openai-compat'
  | 'anthropic'
  | 'gemini';

export interface AppSettings {
  // Audio devices
  inputDeviceId: string | null;
  outputDeviceId: string | null;
  captureSystemAudio: boolean;
  captureMicrophone: boolean;
  echoGuardEnabled: boolean;

  // Speech-to-Text
  sttProvider: SttProviderType;
  sttLanguage: string;
  openaiSttBaseUrl: string;
  groqSttModel: string;
  deepgramModel: string;
  userDictionary: string[];

  // LLM for meeting summarization
  llmProvider: LlmProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openaiModel: string;
  openaiCompatBaseUrl: string;
  openaiCompatModel: string;
  anthropicModel: string;
  geminiModel: string;
  summaryLanguage: string; // 'auto' | 'zh-CN' | 'en' | ...
  defaultTemplateId: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  inputDeviceId: null,
  outputDeviceId: null,
  captureSystemAudio: true,
  captureMicrophone: true,
  echoGuardEnabled: true,

  sttProvider: process.platform === 'darwin' ? 'apple-speech' : 'openai-whisper',
  sttLanguage: 'auto',
  openaiSttBaseUrl: '',
  groqSttModel: 'whisper-large-v3-turbo',
  deepgramModel: 'nova-3',
  userDictionary: [],

  llmProvider: 'ollama',
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  ollamaModel: 'qwen2.5:7b',
  openaiModel: 'gpt-4.1-mini',
  openaiCompatBaseUrl: 'https://api.deepseek.com/v1',
  openaiCompatModel: 'deepseek-chat',
  anthropicModel: 'claude-sonnet-4-20250514',
  geminiModel: 'gemini-2.5-flash',
  summaryLanguage: 'auto',
  defaultTemplateId: 'auto',
};

/**
 * Non-secret settings store persisted as JSON in `userData/settings.json`.
 * API keys are NEVER stored here — they belong exclusively in CredentialsStore.
 */
export class SettingsStore {
  private static instance: SettingsStore | null = null;
  private data: AppSettings = { ...DEFAULT_SETTINGS };
  private loaded = false;

  public static getInstance(): SettingsStore {
    if (!SettingsStore.instance) {
      SettingsStore.instance = new SettingsStore();
    }
    return SettingsStore.instance;
  }

  private get filePath(): string {
    return path.join(app.getPath('userData'), 'settings.json');
  }

  public init(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data = { ...DEFAULT_SETTINGS, ...parsed };
        }
      }
    } catch (err) {
      console.warn('[SettingsStore] Could not read settings.json, using defaults:', (err as Error)?.message);
    }
  }

  public getAll(): AppSettings {
    this.init();
    return { ...this.data, userDictionary: [...this.data.userDictionary] };
  }

  public update(patch: Partial<AppSettings>): AppSettings {
    this.init();
    // Strip any accidental key-like properties so secrets never land in settings.json
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (/(apikey|secret|token|password)/i.test(k)) continue;
      if (k in DEFAULT_SETTINGS) clean[k] = v;
    }
    this.data = { ...this.data, ...(clean as Partial<AppSettings>) };
    this.save();
    return this.getAll();
  }

  private save(): void {
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.error('[SettingsStore] Failed to save settings:', (err as Error)?.message);
    }
  }
}
