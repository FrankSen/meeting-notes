import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeAccelerator } from '../../src/utils/shortcuts';

export type SttProviderType =
  | 'apple-speech'
  | 'custom-http'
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

export interface OverlayPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  // General & Appearance
  uiLanguage: UiLanguage;
  theme: ThemePreference;
  closeBehavior: CloseBehavior;

  // Floating Overlay
  overlayStyle: OverlayStyle;
  overlayOpacity: number;
  overlayAlwaysOnTop: boolean;
  overlayAutoShowOnRecord: boolean;
  overlayAutoExpandOnRecord: boolean;
  overlayMinimizeMainOnRecord: boolean;
  overlayPosition: OverlayPosition | null;

  // Global Shortcuts
  shortcuts: ShortcutConfig;

  // Audio devices
  inputDeviceId: string | null;
  outputDeviceId: string | null;
  captureSystemAudio: boolean;
  captureMicrophone: boolean;
  echoGuardEnabled: boolean;
  saveMeetingAudio: boolean;

  // Speech-to-Text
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

  // LLM for meeting summarization
  llmProvider: LlmProviderType;
  ollamaBaseUrl: string;
  ollamaModel: string;
  openaiModel: string;
  openaiCompatBaseUrl: string;
  openaiCompatModel: string;
  anthropicModel: string;
  geminiModel: string;
  summaryLanguage: string; // 'zh-CN' | 'auto' | 'en' | ...
  defaultTemplateId: string;
}

export const DEFAULT_SHORTCUTS: ShortcutConfig = {
  toggleOverlay: 'CommandOrControl+\\',
  toggleOverlayExpand: 'CommandOrControl+Shift+O',
  toggleRecording: 'Alt+Space',
  toggleMainWindow: 'CommandOrControl+Shift+M',
};

export const DEFAULT_SETTINGS: AppSettings = {
  uiLanguage: 'zh',
  theme: 'light',
  closeBehavior: 'tray',

  overlayStyle: 'default',
  overlayOpacity: 0.88,
  overlayAlwaysOnTop: true,
  overlayAutoShowOnRecord: true,
  overlayAutoExpandOnRecord: true,
  overlayMinimizeMainOnRecord: false,
  overlayPosition: null,

  shortcuts: { ...DEFAULT_SHORTCUTS },

  inputDeviceId: null,
  outputDeviceId: null,
  captureSystemAudio: true,
  captureMicrophone: true,
  echoGuardEnabled: true,
  saveMeetingAudio: true,

  sttProvider: process.platform === 'darwin' ? 'apple-speech' : 'openai-whisper',
  sttLanguage: 'auto',
  sttCustomUrls: {},
  customSttUrl: '',
  customSttModel: 'funasr-offline',
  openaiSttBaseUrl: '',
  openaiSttModel: 'whisper-1',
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
  summaryLanguage: 'zh-CN',
  defaultTemplateId: 'auto',
};

/**
 * Non-secret settings store persisted as JSON in `userData/settings.json`.
 * API keys are NEVER stored here — they belong exclusively in CredentialsStore.
 */
export class SettingsStore {
  private static instance: SettingsStore | null = null;
  private data: AppSettings = {
    ...DEFAULT_SETTINGS,
    shortcuts: { ...DEFAULT_SHORTCUTS },
  };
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
          const rawShortcuts =
            parsed.shortcuts && typeof parsed.shortcuts === 'object'
              ? (parsed.shortcuts as Partial<ShortcutConfig>)
              : {};
          const mergedShortcuts: ShortcutConfig = { ...DEFAULT_SHORTCUTS };
          for (const key of Object.keys(DEFAULT_SHORTCUTS) as (keyof ShortcutConfig)[]) {
            if (key in rawShortcuts) {
              mergedShortcuts[key] = sanitizeAccelerator(rawShortcuts[key]);
            }
          }
          this.data = {
            ...DEFAULT_SETTINGS,
            ...parsed,
            shortcuts: mergedShortcuts,
            sttCustomUrls: {
              ...(parsed.sttCustomUrls && typeof parsed.sttCustomUrls === 'object' ? parsed.sttCustomUrls : {}),
            },
            userDictionary: Array.isArray(parsed.userDictionary) ? parsed.userDictionary : [],
          };
          if (typeof this.data.overlayOpacity !== 'number' || Number.isNaN(this.data.overlayOpacity)) {
            this.data.overlayOpacity = DEFAULT_SETTINGS.overlayOpacity;
          } else {
            this.data.overlayOpacity = Math.min(1, Math.max(0.35, this.data.overlayOpacity));
          }
        }
      }
    } catch (err) {
      console.warn('[SettingsStore] Could not read settings.json, using defaults:', (err as Error)?.message);
    }
  }

  public getAll(): AppSettings {
    this.init();
    return {
      ...this.data,
      shortcuts: { ...this.data.shortcuts },
      sttCustomUrls: { ...(this.data.sttCustomUrls || {}) },
      userDictionary: [...this.data.userDictionary],
      overlayPosition: this.data.overlayPosition ? { ...this.data.overlayPosition } : null,
    };
  }

  public update(patch: Partial<AppSettings>): AppSettings {
    this.init();
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (/(apikey|secret|token|password)/i.test(k)) continue;
      if (k === 'shortcuts' && v && typeof v === 'object') {
        const nextShortcuts: ShortcutConfig = { ...this.data.shortcuts };
        const incoming = v as Partial<ShortcutConfig>;
        for (const key of Object.keys(DEFAULT_SHORTCUTS) as (keyof ShortcutConfig)[]) {
          if (key in incoming) {
            nextShortcuts[key] = sanitizeAccelerator(incoming[key]);
          }
        }
        clean.shortcuts = nextShortcuts;
        continue;
      }
      if (k === 'sttCustomUrls' && v && typeof v === 'object') {
        clean.sttCustomUrls = {
          ...(this.data.sttCustomUrls || {}),
          ...(v as Partial<Record<SttProviderType, string>>),
        };
        continue;
      }
      if (k === 'overlayOpacity' && typeof v === 'number' && !Number.isNaN(v)) {
        clean.overlayOpacity = Math.min(1, Math.max(0.35, v));
        continue;
      }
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
