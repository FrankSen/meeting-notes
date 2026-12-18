import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Monitor,
  FlaskConical,
  Mic,
  AppWindow,
  Keyboard,
  Info,
  KeyRound,
  Trash2,
  ExternalLink,
  ChevronDown,
  Check,
  Volume2,
  Sun,
  Moon,
  Laptop,
  RefreshCw,
  FolderOpen,
  ShieldCheck,
  RotateCcw,
  Eye,
  EyeOff,
  Loader2,
} from 'lucide-react';
import type {
  AppInfo,
  AppleSpeechLocales,
  AppSettings,
  AudioDeviceList,
  CredentialStatusResponse,
  LlmProviderType,
  OverlayStyle,
  ShortcutConfig,
  ShortcutStatus,
  SttProviderType,
  TemplateInfo,
  ThemePreference,
} from '../types';
import { useAppSettings } from '../context/AppSettingsContext';
import { useI18n } from '../i18n';
import { SettingsToggle } from './SettingsToggle';
import { BrandIcon } from './BrandIcon';
import {
  DEFAULT_SHORTCUTS,
  formatLiveModifiers,
  formatShortcutLabel,
  normalizeAcceleratorForCompare,
  type ShortcutModifiers,
} from '../utils/shortcuts';

interface Props {
  open: boolean;
  onClose: () => void;
}

type SettingsTab = 'general' | 'ai' | 'audio' | 'overlay' | 'keybinds' | 'about';

interface ProviderMeta<T extends string> {
  id: T;
  name: string;
  badge: string;
  badgeBg: string;
  descZh: string;
  descEn: string;
  credKey?: string;
  keyUrl?: string;
  macOnly?: boolean;
  protocol?: 'LOCAL' | 'POST' | 'WSS';
  defaultEndpoint?: string;
}

const STT_PROVIDERS: ProviderMeta<SttProviderType>[] = [
  {
    id: 'apple-speech',
    name: 'Apple Speech',
    badge: 'AP',
    badgeBg: '#1D1D1F',
    descZh: 'macOS 26+ 系统级离线本地识别，免费且零网络外传',
    descEn: 'macOS 26+ on-device offline transcription',
    macOnly: true,
    protocol: 'LOCAL',
    defaultEndpoint: 'local://macos-speech-analyzer',
  },
  {
    id: 'custom-http',
    name: '自定义 / FunASR (HTTP)',
    badge: 'FN',
    badgeBg: '#7C3AED',
    descZh: '支持自建 FunASR (funasr-offline)、whisper.cpp、Speaches 等 /v1/audio/transcriptions 接口',
    descEn: 'Self-hosted FunASR (funasr-offline), whisper.cpp, or OpenAI-compatible HTTP transcription API',
    credKey: 'customSttApiKey',
    protocol: 'POST',
    defaultEndpoint: '',
  },
  {
    id: 'qwen-realtime',
    name: 'Qwen ASR',
    badge: 'QW',
    badgeBg: '#4F46E5',
    descZh: '阿里云通义千问实时语音识别（北京节点，中文识别极佳）',
    descEn: 'Real-time transcription via Alibaba Cloud (Beijing)',
    credKey: 'qwenAsrApiKey',
    keyUrl: 'https://bailian.console.aliyun.com/',
    protocol: 'WSS',
    defaultEndpoint: 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime',
  },
  {
    id: 'openai-whisper',
    name: 'OpenAI Whisper / 兼容 HTTP',
    badge: 'OA',
    badgeBg: '#10A37F',
    descZh: 'OpenAI Whisper API 或兼容 /v1/audio/transcriptions 服务',
    descEn: 'OpenAI Whisper API or compatible HTTP server',
    credKey: 'openaiSttApiKey',
    keyUrl: 'https://platform.openai.com/api-keys',
    protocol: 'POST',
    defaultEndpoint: 'https://api.openai.com/v1/audio/transcriptions',
  },
  {
    id: 'openai-realtime',
    name: 'OpenAI Realtime',
    badge: 'RT',
    badgeBg: '#0D9488',
    descZh: '低延迟流式语音转录（gpt-4o-mini-transcribe）',
    descEn: 'Low-latency WebSocket streaming transcription',
    credKey: 'openaiSttApiKey',
    keyUrl: 'https://platform.openai.com/api-keys',
    protocol: 'WSS',
    defaultEndpoint: 'wss://api.openai.com/v1/realtime?intent=transcription',
  },
  {
    id: 'groq-whisper',
    name: 'Groq Whisper',
    badge: 'GQ',
    badgeBg: '#EA580C',
    descZh: '超高速 Whisper Large v3 Turbo 识别引擎',
    descEn: 'Ultra-fast Whisper Large v3 Turbo inference',
    credKey: 'groqSttApiKey',
    keyUrl: 'https://console.groq.com/keys',
    protocol: 'POST',
    defaultEndpoint: 'https://api.groq.com/openai/v1/audio/transcriptions',
  },
  {
    id: 'deepgram',
    name: 'Deepgram Nova-3',
    badge: 'DG',
    badgeBg: '#0284C7',
    descZh: '专业实时会议流式转写，多语种高准确率',
    descEn: 'Real-time streaming Nova-3 speech recognition',
    credKey: 'deepgramApiKey',
    keyUrl: 'https://console.deepgram.com/',
    protocol: 'WSS',
    defaultEndpoint: 'wss://api.deepgram.com/v1/listen',
  },
];

function normalizeHttpEndpointPreview(raw: string, fallback: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  if (/\/audio\/transcriptions$/i.test(trimmed) || /\/transcriptions$/i.test(trimmed)) return trimmed;
  if (/\/v\d+$/i.test(trimmed)) return `${trimmed}/audio/transcriptions`;
  return `${trimmed}/v1/audio/transcriptions`;
}

function getEffectiveSttEndpoint(settings: AppSettings, meta: ProviderMeta<SttProviderType>): string {
  if (meta.id === 'apple-speech') return '';
  const override = (settings.sttCustomUrls?.[meta.id] || '').trim();
  if (meta.id === 'custom-http') {
    return normalizeHttpEndpointPreview(override || settings.customSttUrl || '', '');
  }
  if (meta.id === 'openai-whisper') {
    const raw = override || settings.openaiSttBaseUrl || '';
    return raw ? normalizeHttpEndpointPreview(raw, meta.defaultEndpoint || '') : meta.defaultEndpoint || '';
  }
  if (meta.id === 'groq-whisper') {
    return override ? normalizeHttpEndpointPreview(override, meta.defaultEndpoint || '') : meta.defaultEndpoint || '';
  }
  return override || meta.defaultEndpoint || '';
}

const LLM_PROVIDERS: ProviderMeta<LlmProviderType>[] = [
  {
    id: 'ollama',
    name: 'Ollama（本地模型）',
    badge: 'OL',
    badgeBg: '#18181B',
    descZh: '完全离线在本地运行 Qwen / Llama / DeepSeek，零费用零外传',
    descEn: '100% local offline LLM inference via Ollama',
  },
  {
    id: 'openai-compat',
    name: 'OpenAI 兼容接口（DeepSeek / 通义 / 自建网关）',
    badge: 'CP',
    badgeBg: '#6D4AE8',
    descZh: '兼容任意 OpenAI Chat Completions 接口与企业私有网关',
    descEn: 'DeepSeek, DashScope, OneAPI, or any OpenAI-compatible endpoint',
    credKey: 'openaiCompatApiKey',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    badge: 'OA',
    badgeBg: '#10A37F',
    descZh: 'GPT-4.1 / GPT-4o 系列模型',
    descEn: 'GPT-4.1 / GPT-4o models',
    credKey: 'openaiApiKey',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    badge: 'CL',
    badgeBg: '#C2410C',
    descZh: 'Claude Sonnet / Opus 长文会议总结',
    descEn: 'Claude Sonnet / Opus long-context summarization',
    credKey: 'anthropicApiKey',
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'GM',
    badgeBg: '#2563EB',
    descZh: 'Gemini 2.5 Flash / Pro 超长上下文总结',
    descEn: 'Gemini 2.5 Flash / Pro long-context models',
    credKey: 'geminiApiKey',
    keyUrl: 'https://aistudio.google.com/app/apikey',
  },
];

const STT_LANGUAGES = [
  { value: 'auto', label: '自动检测（中英混合推荐） / Auto-detect' },
  { value: 'chinese', label: '中文 (Chinese)' },
  { value: 'english', label: 'English' },
  { value: 'japanese', label: '日本語 (Japanese)' },
  { value: 'korean', label: '한국어 (Korean)' },
  { value: 'spanish', label: 'Español (Spanish)' },
  { value: 'french', label: 'Français (French)' },
  { value: 'german', label: 'Deutsch (German)' },
];

export const SettingsModal: React.FC<Props> = ({ open, onClose }) => {
  const { settings, resolvedTheme, overlayState, updateSettings } = useAppSettings();
  const { lang, t } = useI18n();
  const isMac = window.meetingApi.platform === 'darwin';

  const [tab, setTab] = useState<SettingsTab>('audio');
  const [credStatus, setCredStatus] = useState<CredentialStatusResponse | null>(null);
  const [devices, setDevices] = useState<AudioDeviceList | null>(null);
  const [appleLocales, setAppleLocales] = useState<AppleSpeechLocales | null>(null);
  const [permissions, setPermissions] = useState<{ microphone: string; screen: string } | null>(null);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus | null>(null);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  const [sttMenuOpen, setSttMenuOpen] = useState(false);
  const [llmMenuOpen, setLlmMenuOpen] = useState(false);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [keySavedFlash, setKeySavedFlash] = useState<string | null>(null);
  const [dictDraft, setDictDraft] = useState('');

  const [sttTest, setSttTest] = useState<{ loading: boolean; ok?: boolean; message?: string }>({ loading: false });
  const [llmTest, setLlmTest] = useState<{ loading: boolean; ok?: boolean; message?: string }>({ loading: false });

  // Live microphone audio test
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestErr, setMicTestErr] = useState<string | null>(null);
  const micCleanupRef = useRef<(() => void) | null>(null);

  // Keybind recorder
  const [recordingKey, setRecordingKey] = useState<keyof ShortcutConfig | null>(null);
  const [liveModifiers, setLiveModifiers] = useState<ShortcutModifiers | null>(null);
  const [shortcutHint, setShortcutHint] = useState<{ type: 'error' | 'warning'; text: string } | null>(null);

  useEffect(() => {
    if (!open) {
      stopMicTest();
      setSttMenuOpen(false);
      setLlmMenuOpen(false);
      setRecordingKey(null);
      setLiveModifiers(null);
      setShortcutHint(null);
      return;
    }

    void (async () => {
      const [creds, devs, perms, tpls, scStatus, info] = await Promise.all([
        window.meetingApi.getCredentialStatus(),
        window.meetingApi.listAudioDevices(),
        window.meetingApi.getPermissions(),
        window.meetingApi.listTemplates(),
        window.meetingApi.getShortcutStatus(),
        window.meetingApi.getAppInfo(),
      ]);
      setCredStatus(creds);
      setDevices(devs);
      setPermissions(perms);
      setTemplates(tpls);
      setShortcutStatus(scStatus);
      setAppInfo(info);

      if (isMac) {
        window.meetingApi.getAppleSpeechLocales().then(setAppleLocales).catch(() => {});
      }
      if (settings?.ollamaBaseUrl) {
        window.meetingApi.listOllamaModels(settings.ollamaBaseUrl).then(setOllamaModels).catch(() => {});
      }
    })();
  }, [open, isMac]);

  useEffect(() => {
    if (settings) {
      setDictDraft((settings.userDictionary || []).join('\n'));
    }
  }, [settings?.userDictionary?.join('|')]);

  const stopMicTest = () => {
    micCleanupRef.current?.();
    micCleanupRef.current = null;
    setMicTesting(false);
    setMicLevel(0);
  };

  const toggleMicTest = async () => {
    if (micTesting) {
      stopMicTest();
      return;
    }
    setMicTestErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let rafId = 0;

      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        setMicLevel(Math.min(100, Math.round(rms * 360)));
        rafId = requestAnimationFrame(tick);
      };
      tick();

      micCleanupRef.current = () => {
        cancelAnimationFrame(rafId);
        stream.getTracks().forEach((tr) => tr.stop());
        void ctx.close();
      };
      setMicTesting(true);
    } catch (err) {
      setMicTestErr(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveKey = async (credKey: string) => {
    const val = (keyDrafts[credKey] ?? '').trim();
    const res = await window.meetingApi.setCredential(credKey, val);
    setCredStatus((prev) => (prev ? { ...prev, keys: res.keys } : prev));
    setKeyDrafts((prev) => ({ ...prev, [credKey]: '' }));
    setKeySavedFlash(credKey);
    setTimeout(() => setKeySavedFlash(null), 1800);
  };

  const handleDeleteKey = async (credKey: string) => {
    const res = await window.meetingApi.setCredential(credKey, '');
    setCredStatus((prev) => (prev ? { ...prev, keys: res.keys } : prev));
  };

  const handleTestStt = async () => {
    setSttTest({ loading: true });
    const res = await window.meetingApi.testSttConnection();
    setSttTest({ loading: false, ok: res.ok, message: `${res.message} (${res.latencyMs}ms)` });
  };

  const handleTestLlm = async () => {
    setLlmTest({ loading: true });
    const res = await window.meetingApi.testLlmConnection();
    setLlmTest({ loading: false, ok: res.ok, message: `${res.message} (${res.latencyMs}ms)` });
  };

  const shortcutFieldLabels: Record<keyof ShortcutConfig, string> = useMemo(
    () => ({
      toggleOverlay: t('keybinds.toggleOverlay'),
      toggleOverlayExpand: t('keybinds.toggleExpand'),
      toggleRecording: t('keybinds.toggleRecording'),
      toggleMainWindow: t('keybinds.toggleMain'),
    }),
    [t],
  );

  const isCapturingShortcut = open && tab === 'keybinds' && recordingKey !== null;

  useEffect(() => {
    if (tab !== 'keybinds') {
      setRecordingKey(null);
      setLiveModifiers(null);
      setShortcutHint(null);
    }
  }, [tab]);

  useEffect(() => {
    if (!isCapturingShortcut) {
      setLiveModifiers(null);
      void window.meetingApi.setShortcutCaptureMode(false);
      return;
    }
    void window.meetingApi.setShortcutCaptureMode(true);
    return () => {
      void window.meetingApi.setShortcutCaptureMode(false);
    };
  }, [isCapturingShortcut]);

  const handleUpdateShortcut = async (field: keyof ShortcutConfig, accel: string) => {
    if (!settings) return;
    if (accel) {
      const normalized = normalizeAcceleratorForCompare(accel, isMac);
      const conflictField = (Object.keys(settings.shortcuts) as (keyof ShortcutConfig)[]).find(
        (other) =>
          other !== field &&
          normalized !== '' &&
          normalizeAcceleratorForCompare(settings.shortcuts[other], isMac) === normalized,
      );
      if (conflictField) {
        setShortcutHint({
          type: 'error',
          text: t('keybinds.duplicate').replace('{name}', shortcutFieldLabels[conflictField]),
        });
        return;
      }
    }

    setShortcutHint(null);
    await updateSettings({ shortcuts: { ...settings.shortcuts, [field]: accel } });
    const st = await window.meetingApi.getShortcutStatus();
    setShortcutStatus(st);
    setRecordingKey(null);
    setLiveModifiers(null);

    if (accel && !st[field]) {
      setShortcutHint({ type: 'warning', text: t('keybinds.registerFailed') });
    }
  };

  useEffect(() => {
    if (!isCapturingShortcut || !recordingKey) return;
    const unsub = window.meetingApi.onShortcutCaptureEvent((ev) => {
      if (ev.type === 'cancel') {
        setRecordingKey(null);
        setLiveModifiers(null);
        setShortcutHint(null);
        return;
      }
      if (ev.type === 'modifiers') {
        setLiveModifiers({
          ctrlKey: ev.ctrlKey,
          shiftKey: ev.shiftKey,
          altKey: ev.altKey,
          metaKey: ev.metaKey,
        });
        return;
      }
      if (ev.type === 'invalid') {
        setLiveModifiers(null);
        setShortcutHint({ type: 'warning', text: t('keybinds.invalid') });
        return;
      }
      if (ev.type === 'captured') {
        setLiveModifiers(null);
        void handleUpdateShortcut(recordingKey, ev.accelerator);
      }
    });
    return unsub;
  }, [isCapturingShortcut, recordingKey, settings, isMac, t, shortcutFieldLabels]);

  const handleResetShortcuts = async () => {
    setRecordingKey(null);
    setLiveModifiers(null);
    setShortcutHint(null);
    await updateSettings({ shortcuts: { ...DEFAULT_SHORTCUTS } });
    const st = await window.meetingApi.getShortcutStatus();
    setShortcutStatus(st);
  };

  const availableSttProviders = useMemo(
    () => STT_PROVIDERS.filter((p) => !p.macOnly || isMac),
    [isMac],
  );

  if (!open || !settings) return null;

  const activeSttMeta =
    availableSttProviders.find((p) => p.id === settings.sttProvider) ?? availableSttProviders[0];
  const activeLlmMeta =
    LLM_PROVIDERS.find((p) => p.id === settings.llmProvider) ?? LLM_PROVIDERS[0];

  const isCredConfigured = (credKey?: string): boolean => {
    if (!credKey) return true;
    return !!credStatus?.keys?.[credKey]?.configured;
  };

  const navItems: { id: SettingsTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'general', label: t('settings.tab.general'), icon: Monitor },
    { id: 'ai', label: t('settings.tab.ai'), icon: FlaskConical },
    { id: 'audio', label: t('settings.tab.audio'), icon: Mic },
    { id: 'overlay', label: t('settings.tab.overlay'), icon: AppWindow },
    { id: 'keybinds', label: t('settings.tab.keybinds'), icon: Keyboard },
    { id: 'about', label: t('settings.tab.about'), icon: Info },
  ];

  // Preview style helper for Overlay mockup
  const previewSurfaceStyle = (): React.CSSProperties => {
    const op = settings.overlayOpacity;
    if (settings.overlayStyle === 'modern') {
      return {
        backgroundColor: `rgba(24, 24, 32, ${Math.min(0.95, 0.35 + op * 0.6)})`,
        color: '#F5F5F7',
        borderColor: 'rgba(196, 179, 251, 0.28)',
      };
    }
    if (settings.overlayStyle === 'liquid-glass') {
      return {
        backgroundColor:
          resolvedTheme === 'dark'
            ? `rgba(38, 38, 46, ${Math.min(0.88, 0.2 + op * 0.55)})`
            : `rgba(255, 255, 255, ${Math.min(0.92, 0.25 + op * 0.58)})`,
        color: resolvedTheme === 'dark' ? '#F5F5F7' : '#1D1D1F',
        borderColor: resolvedTheme === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(109, 74, 232, 0.22)',
      };
    }
    // default Lavender glass
    return {
      backgroundColor:
        resolvedTheme === 'dark'
          ? `rgba(32, 28, 48, ${Math.min(0.94, 0.28 + op * 0.62)})`
          : `rgba(247, 244, 255, ${Math.min(0.96, 0.32 + op * 0.62)})`,
      color: resolvedTheme === 'dark' ? '#F5F5F7' : '#1D1D1F',
      borderColor: resolvedTheme === 'dark' ? 'rgba(196, 179, 251, 0.26)' : 'rgba(109, 74, 232, 0.24)',
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[3px] p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[920px] h-[86vh] max-h-[720px] rounded-[20px] bg-[var(--bg-main)] border border-[var(--border-subtle)] flex overflow-hidden"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Sidebar (matching Screenshot 2) */}
        <aside className="w-[224px] shrink-0 bg-[var(--bg-settings-sidebar)] border-r border-[var(--border-subtle)] flex flex-col p-3.5">
          <div className="flex items-center justify-between px-1 pb-3">
            <button
              onClick={onClose}
              title={t('settings.close')}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex-1 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] transition-colors ${
                    active
                      ? 'bg-[var(--bg-item-active)] text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] font-medium'
                  }`}
                >
                  <Icon
                    className={`w-[17px] h-[17px] shrink-0 ${
                      active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-tertiary)] flex items-center justify-between">
            <span>MeetingNotes</span>
            <span>v{appInfo?.version ?? '1.0.0'}</span>
          </div>
        </aside>

        {/* Right Scrollable Settings Content */}
        <section className="flex-1 overflow-y-auto px-8 py-7 select-text">
          {/* ── 1. GENERAL TAB ────────────────────────────────────────────── */}
          {tab === 'general' && (
            <div className="space-y-5 max-w-[600px]">
              <div>
                <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('general.heading')}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('general.subtitle')}</p>
              </div>

              {/* Interface Language */}
              <div className="settings-card p-5 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">{t('general.languageTitle')}</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">{t('general.languageDesc')}</div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['zh', '简体中文', '界面与会议模板使用中文'],
                      ['en', 'English', 'English interface'],
                    ] as const
                  ).map(([code, title, sub]) => {
                    const active = settings.uiLanguage === code;
                    return (
                      <button
                        key={code}
                        onClick={() => void updateSettings({ uiLanguage: code })}
                        className={`text-left px-4 py-3 rounded-xl border transition-all ${
                          active
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-muted)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">{title}</span>
                          {active && <Check className="w-4 h-4 text-[var(--accent-primary)]" />}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{sub}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Appearance Theme */}
              <div className="settings-card p-5 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">{t('general.appearanceTitle')}</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">{t('general.appearanceDesc')}</div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      ['light', t('general.theme.light'), Sun],
                      ['dark', t('general.theme.dark'), Moon],
                      ['system', t('general.theme.system'), Laptop],
                    ] as [ThemePreference, string, React.FC<{ className?: string }>][]
                  ).map(([mode, label, Icon]) => {
                    const active = settings.theme === mode;
                    return (
                      <button
                        key={mode}
                        onClick={() => void updateSettings({ theme: mode })}
                        className={`flex flex-col items-center justify-center gap-2 py-3.5 px-3 rounded-xl border transition-all ${
                          active
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-xs font-semibold">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Default Summary Preferences */}
              <div className="settings-card p-5 space-y-4">
                <div className="text-sm font-semibold text-[var(--text-primary)]">{t('general.summaryTitle')}</div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-primary)]">
                    {t('general.summaryLanguage')}
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)]">{t('general.summaryLanguageDesc')}</p>
                  <select
                    value={settings.summaryLanguage}
                    onChange={(e) => void updateSettings({ summaryLanguage: e.target.value })}
                    className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  >
                    <option value="zh-CN">简体中文（推荐）</option>
                    <option value="auto">自动跟随会议语言 (Auto)</option>
                    <option value="en">English</option>
                    <option value="ja">日本語</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-primary)]">
                    {t('general.defaultTemplate')}
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)]">{t('general.defaultTemplateDesc')}</p>
                  <select
                    value={settings.defaultTemplateId}
                    onChange={(e) => void updateSettings({ defaultTemplateId: e.target.value })}
                    className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  >
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        [{tpl.group}] {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Close Window Behavior */}
              <div className="settings-card p-5 space-y-2.5">
                <div className="text-sm font-semibold text-[var(--text-primary)]">{t('general.windowBehavior')}</div>
                <select
                  value={settings.closeBehavior}
                  onChange={(e) => void updateSettings({ closeBehavior: e.target.value as 'tray' | 'quit' })}
                  className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  <option value="tray">{t('general.closeToTray')}</option>
                  <option value="quit">{t('general.closeQuit')}</option>
                </select>
              </div>
            </div>
          )}

          {/* ── 2. AI PROVIDERS TAB ───────────────────────────────────────── */}
          {tab === 'ai' && (
            <div className="space-y-5 max-w-[600px]">
              <div>
                <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('ai.heading')}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('ai.subtitle')}</p>
              </div>

              {/* Provider Selector Dropdown Card */}
              <div className="settings-card p-5 space-y-2.5 relative">
                <div className="text-xs font-medium text-[var(--text-secondary)]">{t('ai.activeProvider')}</div>
                <button
                  type="button"
                  onClick={() => setLlmMenuOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-muted)] transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: activeLlmMeta.badgeBg }}
                    >
                      {activeLlmMeta.badge}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {activeLlmMeta.name}
                        </span>
                        {isCredConfigured(activeLlmMeta.credKey) && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
                            style={{
                              backgroundColor: 'var(--badge-saved-bg)',
                              color: 'var(--badge-saved-text)',
                            }}
                          >
                            {t('settings.saved')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                        {lang === 'en' ? activeLlmMeta.descEn : activeLlmMeta.descZh}
                      </div>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                </button>

                {llmMenuOpen && (
                  <div
                    className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-1.5 space-y-1"
                    style={{ boxShadow: 'var(--shadow-modal)' }}
                  >
                    {LLM_PROVIDERS.map((p) => {
                      const active = p.id === settings.llmProvider;
                      return (
                        <button
                          key={p.id}
                          onClick={() => {
                            void updateSettings({ llmProvider: p.id });
                            setLlmMenuOpen(false);
                            setLlmTest({ loading: false });
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                            active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-row-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                              style={{ backgroundColor: p.badgeBg }}
                            >
                              {p.badge}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">{p.name}</div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {lang === 'en' ? p.descEn : p.descZh}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Active LLM Provider Details Card */}
              <div className="settings-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[11px] font-bold"
                      style={{ backgroundColor: activeLlmMeta.badgeBg }}
                    >
                      {activeLlmMeta.badge}
                    </span>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{activeLlmMeta.name}</span>
                  </div>
                  {activeLlmMeta.keyUrl && (
                    <button
                      onClick={() => void window.meetingApi.openExternal(activeLlmMeta.keyUrl!)}
                      className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                    >
                      {t('settings.getKey')} <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* API Key Input if applicable */}
                {activeLlmMeta.credKey ? (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 flex items-center rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] overflow-hidden">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--text-tertiary)] ml-3 shrink-0" />
                      <input
                        type="password"
                        value={keyDrafts[activeLlmMeta.credKey] ?? ''}
                        onChange={(e) =>
                          setKeyDrafts((prev) => ({ ...prev, [activeLlmMeta.credKey!]: e.target.value }))
                        }
                        placeholder={
                          credStatus?.keys?.[activeLlmMeta.credKey]?.configured
                            ? credStatus.keys[activeLlmMeta.credKey].masked
                            : t('ai.apiKeyPlaceholder')
                        }
                        className="flex-1 bg-transparent px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
                      />
                      <button
                        onClick={() => void handleSaveKey(activeLlmMeta.credKey!)}
                        className="px-4 py-2 text-xs font-medium bg-[var(--bg-card)] border-l border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
                      >
                        {keySavedFlash === activeLlmMeta.credKey ? t('settings.saved') : t('settings.save')}
                      </button>
                    </div>
                    {credStatus?.keys?.[activeLlmMeta.credKey]?.configured && (
                      <button
                        onClick={() => void handleDeleteKey(activeLlmMeta.credKey!)}
                        title={t('settings.delete')}
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">{t('ai.ollamaHint')}</p>
                )}

                {/* Provider-specific fields */}
                {settings.llmProvider === 'ollama' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('ai.baseUrl')}
                      </label>
                      <input
                        type="text"
                        value={settings.ollamaBaseUrl}
                        onChange={(e) => void updateSettings({ ollamaBaseUrl: e.target.value })}
                        className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-[var(--text-secondary)]">{t('ai.model')}</label>
                        <button
                          onClick={async () => {
                            const list = await window.meetingApi.listOllamaModels(settings.ollamaBaseUrl);
                            setOllamaModels(list);
                          }}
                          className="text-[11px] text-[var(--accent-primary)] hover:underline flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" /> {t('ai.refreshOllama')}
                        </button>
                      </div>
                      {ollamaModels.length > 0 ? (
                        <select
                          value={settings.ollamaModel}
                          onChange={(e) => void updateSettings({ ollamaModel: e.target.value })}
                          className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                        >
                          {!ollamaModels.includes(settings.ollamaModel) && (
                            <option value={settings.ollamaModel}>{settings.ollamaModel}</option>
                          )}
                          {ollamaModels.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={settings.ollamaModel}
                          onChange={(e) => void updateSettings({ ollamaModel: e.target.value })}
                          className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                        />
                      )}
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'openai-compat' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {t('ai.baseUrl')}
                      </label>
                      <input
                        type="text"
                        value={settings.openaiCompatBaseUrl}
                        onChange={(e) => void updateSettings({ openaiCompatBaseUrl: e.target.value })}
                        placeholder="https://api.deepseek.com/v1"
                        className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">{t('ai.model')}</label>
                      <input
                        type="text"
                        value={settings.openaiCompatModel}
                        onChange={(e) => void updateSettings({ openaiCompatModel: e.target.value })}
                        placeholder="deepseek-chat"
                        className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                )}

                {settings.llmProvider === 'openai' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">{t('ai.model')}</label>
                    <input
                      type="text"
                      value={settings.openaiModel}
                      onChange={(e) => void updateSettings({ openaiModel: e.target.value })}
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}

                {settings.llmProvider === 'anthropic' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">{t('ai.model')}</label>
                    <input
                      type="text"
                      value={settings.anthropicModel}
                      onChange={(e) => void updateSettings({ anthropicModel: e.target.value })}
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}

                {settings.llmProvider === 'gemini' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">{t('ai.model')}</label>
                    <input
                      type="text"
                      value={settings.geminiModel}
                      onChange={(e) => void updateSettings({ geminiModel: e.target.value })}
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    disabled={llmTest.loading}
                    onClick={() => void handleTestLlm()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                  >
                    {llmTest.loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {llmTest.loading ? t('settings.testing') : t('settings.testConnection')}
                  </button>
                  {llmTest.message && (
                    <span
                      className={`text-xs ${
                        llmTest.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {llmTest.message}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── 3. AUDIO & SPEECH TAB (Aligned to Screenshot 2) ──────────── */}
          {tab === 'audio' && (
            <div className="space-y-5 max-w-[600px]">
              <div>
                <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('audio.heading')}</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('audio.subtitle')}</p>
              </div>

              {/* Card 1: Speech Recognition Provider Dropdown */}
              <div className="settings-card p-5 space-y-2.5">
                <div className="text-xs font-medium text-[var(--text-secondary)]">{t('audio.providerLabel')}</div>
                <button
                  type="button"
                  onClick={() => setSttMenuOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-muted)] transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: activeSttMeta.badgeBg }}
                    >
                      {activeSttMeta.badge}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {activeSttMeta.name}
                        </span>
                        {isCredConfigured(activeSttMeta.credKey) && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
                            style={{
                              backgroundColor: 'var(--badge-saved-bg)',
                              color: 'var(--badge-saved-text)',
                            }}
                          >
                            {t('settings.saved')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                        {lang === 'en' ? activeSttMeta.descEn : activeSttMeta.descZh}
                      </div>
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                </button>

                {sttMenuOpen && (
                  <div
                    className="rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-1.5 space-y-1"
                    style={{ boxShadow: 'var(--shadow-modal)' }}
                  >
                    {availableSttProviders.map((p) => {
                      const active = p.id === settings.sttProvider;
                      return (
                        <button
                          key={p.id}
                          onClick={() => {
                            void updateSettings({ sttProvider: p.id });
                            setSttMenuOpen(false);
                            setSttTest({ loading: false });
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                            active ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-row-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold shrink-0"
                              style={{ backgroundColor: p.badgeBg }}
                            >
                              {p.badge}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--text-primary)]">{p.name}</div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {lang === 'en' ? p.descEn : p.descZh}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Card 2: Selected Provider Endpoint, Model, API Key & Connection Test */}
              <div className="settings-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[11px] font-bold"
                      style={{ backgroundColor: activeSttMeta.badgeBg }}
                    >
                      {activeSttMeta.badge}
                    </span>
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{activeSttMeta.name}</span>
                  </div>
                  {activeSttMeta.keyUrl && (
                    <button
                      onClick={() => void window.meetingApi.openExternal(activeSttMeta.keyUrl!)}
                      className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                    >
                      {t('settings.getKey')} <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Visible Effective Request URL Box for EVERY provider */}
                <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {t('audio.effectiveEndpoint')}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                      {activeSttMeta.protocol || 'POST'}
                    </span>
                  </div>
                  <div className="font-mono text-[11.5px] text-[var(--text-primary)] break-all select-all">
                    {activeSttMeta.id === 'apple-speech'
                      ? t('audio.localOnlyEndpoint')
                      : getEffectiveSttEndpoint(settings, activeSttMeta) || '（尚未填写，请在下方输入请求地址）'}
                  </div>
                </div>

                {/* Custom Endpoint URL input (for all non-local providers) */}
                {activeSttMeta.id !== 'apple-speech' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        {activeSttMeta.id === 'custom-http'
                          ? t('audio.customEndpointRequired')
                          : t('audio.customEndpointLabel')}
                      </label>
                      {activeSttMeta.id !== 'custom-http' &&
                        Boolean(
                          settings.sttCustomUrls?.[activeSttMeta.id]?.trim() ||
                            (activeSttMeta.id === 'openai-whisper' && settings.openaiSttBaseUrl?.trim()),
                        ) && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextUrls = { ...(settings.sttCustomUrls || {}) };
                              delete nextUrls[activeSttMeta.id];
                              void updateSettings({
                                sttCustomUrls: nextUrls,
                                ...(activeSttMeta.id === 'openai-whisper' ? { openaiSttBaseUrl: '' } : {}),
                              });
                            }}
                            className="text-[11px] text-[var(--accent-primary)] hover:underline"
                          >
                            {t('audio.resetDefaultUrl')}
                          </button>
                        )}
                    </div>
                    <input
                      type="text"
                      value={
                        activeSttMeta.id === 'custom-http'
                          ? settings.customSttUrl || settings.sttCustomUrls?.['custom-http'] || ''
                          : settings.sttCustomUrls?.[activeSttMeta.id] ??
                            (activeSttMeta.id === 'openai-whisper' ? settings.openaiSttBaseUrl : '')
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (activeSttMeta.id === 'custom-http') {
                          void updateSettings({
                            customSttUrl: val,
                            sttCustomUrls: { ...(settings.sttCustomUrls || {}), 'custom-http': val },
                          });
                        } else if (activeSttMeta.id === 'openai-whisper') {
                          void updateSettings({
                            openaiSttBaseUrl: val,
                            sttCustomUrls: { ...(settings.sttCustomUrls || {}), 'openai-whisper': val },
                          });
                        } else {
                          void updateSettings({
                            sttCustomUrls: { ...(settings.sttCustomUrls || {}), [activeSttMeta.id]: val },
                          });
                        }
                      }}
                      placeholder={
                        activeSttMeta.id === 'custom-http'
                          ? 'https://your-host/v1/audio/transcriptions'
                          : activeSttMeta.defaultEndpoint || ''
                      }
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    {(activeSttMeta.id === 'custom-http' ||
                      activeSttMeta.id === 'openai-whisper' ||
                      activeSttMeta.id === 'groq-whisper') && (
                      <p className="text-[11px] text-[var(--text-tertiary)]">{t('audio.customEndpointHint')}</p>
                    )}
                  </div>
                )}

                {/* Model Name input for HTTP / configurable providers */}
                {activeSttMeta.id === 'custom-http' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {t('audio.modelName')}
                    </label>
                    <input
                      type="text"
                      value={settings.customSttModel}
                      onChange={(e) => void updateSettings({ customSttModel: e.target.value })}
                      placeholder="funasr-offline"
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                )}

                {activeSttMeta.id === 'openai-whisper' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {t('audio.modelName')}
                    </label>
                    <input
                      type="text"
                      value={settings.openaiSttModel}
                      onChange={(e) => void updateSettings({ openaiSttModel: e.target.value })}
                      placeholder="whisper-1"
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                )}

                {activeSttMeta.id === 'groq-whisper' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {t('audio.modelName')}
                    </label>
                    <input
                      type="text"
                      value={settings.groqSttModel}
                      onChange={(e) => void updateSettings({ groqSttModel: e.target.value })}
                      placeholder="whisper-large-v3-turbo"
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                )}

                {activeSttMeta.id === 'deepgram' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {t('audio.modelName')}
                    </label>
                    <input
                      type="text"
                      value={settings.deepgramModel}
                      onChange={(e) => void updateSettings({ deepgramModel: e.target.value })}
                      placeholder="nova-3"
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                )}

                {/* API Key Input */}
                {activeSttMeta.credKey ? (
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 flex items-center rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] overflow-hidden">
                      <KeyRound className="w-3.5 h-3.5 text-[var(--text-tertiary)] ml-3 shrink-0" />
                      <input
                        type="password"
                        value={keyDrafts[activeSttMeta.credKey] ?? ''}
                        onChange={(e) =>
                          setKeyDrafts((prev) => ({ ...prev, [activeSttMeta.credKey!]: e.target.value }))
                        }
                        placeholder={
                          credStatus?.keys?.[activeSttMeta.credKey]?.configured
                            ? credStatus.keys[activeSttMeta.credKey].masked
                            : activeSttMeta.id === 'custom-http'
                              ? t('audio.apiKeyOptionalPlaceholder')
                              : t('ai.apiKeyPlaceholder')
                        }
                        className="flex-1 bg-transparent px-2.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
                      />
                      <button
                        onClick={() => void handleSaveKey(activeSttMeta.credKey!)}
                        className="px-4 py-2 text-xs font-medium bg-[var(--bg-card)] border-l border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
                      >
                        {keySavedFlash === activeSttMeta.credKey ? t('settings.saved') : t('settings.save')}
                      </button>
                    </div>
                    {credStatus?.keys?.[activeSttMeta.credKey]?.configured && (
                      <button
                        onClick={() => void handleDeleteKey(activeSttMeta.credKey!)}
                        title={t('settings.delete')}
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-[var(--text-secondary)]">
                    {appleLocales?.available
                      ? `Apple Speech 本地引擎就绪，已安装 ${appleLocales.installed.length} 个离线语言包。`
                      : 'Apple Speech 需 macOS 26+ 系统支持；若不可用请切换上方其他提供商。'}
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <button
                    disabled={sttTest.loading}
                    onClick={() => void handleTestStt()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                  >
                    {sttTest.loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {sttTest.loading ? t('settings.testing') : t('settings.testConnection')}
                  </button>
                  {sttTest.message && (
                    <span
                      className={`text-xs break-all ${
                        sttTest.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {sttTest.message}
                    </span>
                  )}
                </div>
              </div>

              {/* Card 3: Recognition Language */}
              <div className="settings-card p-5 space-y-2">
                <div className="text-xs font-medium text-[var(--text-secondary)]">{t('audio.languageLabel')}</div>
                <select
                  value={settings.sttLanguage}
                  onChange={(e) => void updateSettings({ sttLanguage: e.target.value })}
                  className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                >
                  {STT_LANGUAGES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--text-tertiary)]">{t('audio.languageDesc')}</p>
              </div>

              {/* Section 2: Audio Configuration (matching Screenshot 2 bottom) */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[var(--text-primary)]">{t('audio.configHeading')}</h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t('audio.configSubtitle')}</p>
                  </div>
                  <button
                    onClick={() => void toggleMicTest()}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      micTesting
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)]'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {micTesting ? t('audio.stopTest') : t('audio.testSound')}
                  </button>
                </div>

                {micTesting && (
                  <div className="settings-card px-4 py-3 flex items-center gap-3">
                    <Mic className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                    <div className="flex-1 h-2 rounded-full bg-[var(--bg-input)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-primary)] transition-all duration-75"
                        style={{ width: `${micLevel}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-secondary)] w-9 text-right">
                      {micLevel}%
                    </span>
                  </div>
                )}

                {micTestErr && (
                  <div className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500">
                    {micTestErr}
                  </div>
                )}

                <div className="settings-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[var(--text-primary)]">{t('audio.captureMic')}</span>
                    <SettingsToggle
                      checked={settings.captureMicrophone}
                      onChange={(v) => void updateSettings({ captureMicrophone: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <span className="text-xs font-medium text-[var(--text-primary)]">{t('audio.captureSystem')}</span>
                    <SettingsToggle
                      checked={settings.captureSystemAudio}
                      onChange={(v) => void updateSettings({ captureSystemAudio: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <span className="text-xs font-medium text-[var(--text-primary)]">{t('audio.echoGuard')}</span>
                    <SettingsToggle
                      checked={settings.echoGuardEnabled}
                      onChange={(v) => void updateSettings({ echoGuardEnabled: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                    <div className="space-y-0.5">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{t('audio.saveLocalAudio')}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">{t('audio.saveLocalAudioDesc')}</div>
                    </div>
                    <SettingsToggle
                      checked={settings.saveMeetingAudio ?? true}
                      onChange={(v) => void updateSettings({ saveMeetingAudio: v })}
                    />
                  </div>

                  {devices && devices.inputs.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">{t('audio.micDevice')}</label>
                      <select
                        value={settings.inputDeviceId ?? ''}
                        onChange={(e) => void updateSettings({ inputDeviceId: e.target.value || null })}
                        className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="">{t('audio.defaultDevice')}</option>
                        {devices.inputs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {isMac && permissions && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {t('audio.permissions')}: Mic ({permissions.microphone}) · Screen ({permissions.screen})
                      </span>
                      {permissions.microphone !== 'granted' && (
                        <button
                          onClick={async () => {
                            await window.meetingApi.requestMicPermission();
                            setPermissions(await window.meetingApi.getPermissions());
                          }}
                          className="text-[var(--accent-primary)] font-medium hover:underline"
                        >
                          {t('audio.requestMic')}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Custom Vocabulary */}
                <div className="settings-card p-5 space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{t('audio.dictionary')}</div>
                  <p className="text-[11px] text-[var(--text-secondary)]">{t('audio.dictionaryDesc')}</p>
                  <textarea
                    rows={3}
                    value={dictDraft}
                    onChange={(e) => setDictDraft(e.target.value)}
                    onBlur={() => {
                      const terms = dictDraft
                        .split(/[\n,，]+/)
                        .map((s) => s.trim())
                        .filter(Boolean);
                      void updateSettings({ userDictionary: terms });
                    }}
                    placeholder="MeetingNotes, Qwen, DeepSeek, K8s..."
                    className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── 4. OVERLAY TAB ────────────────────────────────────────────── */}
          {tab === 'overlay' && (
            <div className="space-y-5 max-w-[600px]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('overlay.heading')}</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('overlay.subtitle')}</p>
                </div>
                <button
                  onClick={() => void window.meetingApi.toggleOverlay()}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-xs font-medium text-[var(--on-accent)] transition-colors"
                >
                  {overlayState.visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {overlayState.visible ? t('overlay.hideNow') : t('overlay.showNow')}
                </button>
              </div>

              {/* Live Overlay Mockup Preview Card */}
              <div className="settings-card p-5 space-y-3">
                <div className="text-xs font-medium text-[var(--text-secondary)]">{t('overlay.previewTitle')}</div>
                <div
                  className="rounded-2xl p-6 flex flex-col items-center gap-2.5 border border-[var(--border-subtle)]"
                  style={{
                    background:
                      resolvedTheme === 'dark'
                        ? 'radial-gradient(circle at top, #2D2645, #18181D)'
                        : 'radial-gradient(circle at top, #ECE7FF, #E6E8F0)',
                  }}
                >
                  {/* Mini Pill */}
                  <div
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-md shadow-sm"
                    style={previewSurfaceStyle()}
                  >
                    <BrandIcon size={18} className="text-[var(--accent-primary)]" />
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent-soft)]">
                      ^ {t('overlay.pill.hide')}
                    </span>
                    <span className="w-6 h-6 rounded-full bg-[var(--accent-soft)] flex items-center justify-center">
                      <span className="w-2.5 h-2.5 rounded-[2px] bg-current opacity-80" />
                    </span>
                  </div>

                  {/* Mini Expanded Panel */}
                  <div
                    className="w-full max-w-[440px] rounded-2xl p-3.5 border backdrop-blur-md shadow-md space-y-2.5"
                    style={previewSurfaceStyle()}
                  >
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                      {[t('overlay.chip.live'), t('overlay.chip.mark'), t('overlay.chip.main')].map((chip) => (
                        <span
                          key={chip}
                          className="px-2.5 py-1 rounded-full text-[10.5px] font-medium border border-current/15 bg-white/10"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                    <div className="px-3 py-2 rounded-xl border border-current/15 text-[11px] opacity-75">
                      {t('overlay.inputPlaceholder')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Overlay Style */}
              <div className="settings-card p-5 space-y-3">
                <div className="text-sm font-semibold text-[var(--text-primary)]">{t('overlay.styleTitle')}</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['default', t('overlay.style.default'), t('overlay.style.defaultDesc')],
                      ['liquid-glass', t('overlay.style.liquid'), t('overlay.style.liquidDesc')],
                      ['modern', t('overlay.style.modern'), t('overlay.style.modernDesc')],
                    ] as [OverlayStyle, string, string][]
                  ).map(([id, title, desc]) => {
                    const active = settings.overlayStyle === id;
                    return (
                      <button
                        key={id}
                        onClick={() => void updateSettings({ overlayStyle: id })}
                        className={`text-left p-3 rounded-xl border transition-all ${
                          active
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)]'
                            : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-muted)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--text-primary)]">{title}</div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">{desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opacity Slider */}
              <div className="settings-card p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{t('overlay.opacityTitle')}</span>
                  <span className="text-xs font-mono font-semibold text-[var(--accent-primary)]">
                    {Math.round(settings.overlayOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={100}
                  value={Math.round(settings.overlayOpacity * 100)}
                  onChange={(e) => void updateSettings({ overlayOpacity: Number(e.target.value) / 100 })}
                  className="w-full accent-[var(--accent-primary)]"
                />
              </div>

              {/* Behavior Switches */}
              <div className="settings-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{t('overlay.alwaysOnTop')}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {t('overlay.alwaysOnTopDesc')}
                    </div>
                  </div>
                  <SettingsToggle
                    checked={settings.overlayAlwaysOnTop}
                    onChange={(v) => void updateSettings({ overlayAlwaysOnTop: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {t('overlay.autoShowOnRecord')}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {t('overlay.autoShowOnRecordDesc')}
                    </div>
                  </div>
                  <SettingsToggle
                    checked={settings.overlayAutoShowOnRecord}
                    onChange={(v) => void updateSettings({ overlayAutoShowOnRecord: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {t('overlay.autoExpandOnRecord')}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {t('overlay.autoExpandOnRecordDesc')}
                    </div>
                  </div>
                  <SettingsToggle
                    checked={settings.overlayAutoExpandOnRecord ?? true}
                    onChange={(v) => void updateSettings({ overlayAutoExpandOnRecord: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-4 pt-3 border-t border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {t('overlay.minimizeMainOnRecord')}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {t('overlay.minimizeMainOnRecordDesc')}
                    </div>
                  </div>
                  <SettingsToggle
                    checked={settings.overlayMinimizeMainOnRecord}
                    onChange={(v) => void updateSettings({ overlayMinimizeMainOnRecord: v })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ── 5. KEYBINDS TAB ───────────────────────────────────────────── */}
          {tab === 'keybinds' && (
            <div className="space-y-5 max-w-[600px]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('keybinds.heading')}</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{t('keybinds.subtitle')}</p>
                </div>
                <button
                  onClick={() => void handleResetShortcuts()}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('keybinds.resetDefaults')}
                </button>
              </div>

              <div className="settings-card divide-y divide-[var(--border-subtle)]">
                {(
                  [
                    ['toggleOverlay', t('keybinds.toggleOverlay'), t('keybinds.toggleOverlayDesc')],
                    ['toggleOverlayExpand', t('keybinds.toggleExpand'), t('keybinds.toggleExpandDesc')],
                    ['toggleRecording', t('keybinds.toggleRecording'), t('keybinds.toggleRecordingDesc')],
                    ['toggleMainWindow', t('keybinds.toggleMain'), t('keybinds.toggleMainDesc')],
                  ] as [keyof ShortcutConfig, string, string][]
                ).map(([field, title, desc]) => {
                  const isRec = recordingKey === field;
                  const currentAccel = settings.shortcuts[field]?.trim() ?? '';
                  const registered = shortcutStatus ? shortcutStatus[field] : true;
                  const livePreview = isRec && liveModifiers ? formatLiveModifiers(liveModifiers, isMac) : null;
                  return (
                    <div key={field} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">{title}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              !currentAccel
                                ? 'bg-[var(--bg-input)] text-[var(--text-tertiary)]'
                                : registered
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {!currentAccel
                              ? t('keybinds.unset')
                              : registered
                                ? t('keybinds.active')
                                : t('keybinds.conflict')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{desc}</div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            setShortcutHint(null);
                            setLiveModifiers(null);
                            setRecordingKey(isRec ? null : field);
                          }}
                          className={`min-w-[152px] px-3 py-1.5 rounded-xl border text-xs font-mono font-medium transition-all ${
                            isRec
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20'
                              : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          {isRec
                            ? livePreview ?? t('keybinds.pressKeys')
                            : formatShortcutLabel(currentAccel, isMac)}
                        </button>
                        {currentAccel && !isRec && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateShortcut(field, '')}
                            title={t('keybinds.clear')}
                            className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {shortcutHint && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs ${
                    shortcutHint.type === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {shortcutHint.text}
                </div>
              )}

              <p className="text-[11px] text-[var(--text-tertiary)] leading-relaxed px-1">
                {t('keybinds.hint')}
              </p>
            </div>
          )}

          {/* ── 6. ABOUT TAB ──────────────────────────────────────────────── */}
          {tab === 'about' && (
            <div className="space-y-5 max-w-[600px]">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center">
                  <BrandIcon size={28} className="text-[var(--accent-primary)]" />
                </div>
                <div>
                  <h2 className="text-[20px] font-semibold text-[var(--text-primary)]">{t('about.heading')}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">{t('about.subtitle')}</p>
                </div>
              </div>

              <div className="settings-card divide-y divide-[var(--border-subtle)] text-xs">
                <div className="p-4 flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">{t('about.version')}</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    v{appInfo?.version ?? '1.0.0'}
                  </span>
                </div>
                <div className="p-4 flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">{t('about.platform')}</span>
                  <span className="font-mono text-[var(--text-primary)]">
                    {appInfo ? `${appInfo.platform} (${appInfo.arch})` : window.meetingApi.platform}
                  </span>
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[var(--text-secondary)]">{t('about.dataDir')}</div>
                    <div className="font-mono text-[11px] text-[var(--text-tertiary)] truncate mt-0.5">
                      {appInfo?.userDataPath ?? credStatus?.userDataPath}
                    </div>
                  </div>
                  <button
                    onClick={() => void window.meetingApi.openDataDir()}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)]"
                  >
                    <FolderOpen className="w-3.5 h-3.5" /> {t('about.openFolder')}
                  </button>
                </div>
              </div>

              <div className="settings-card p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  {t('about.privacyTitle')}
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t('about.privacyItems')}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={() => void window.meetingApi.openExternal('https://github.com/FrankSen/meeting-notes')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)]"
                >
                  {t('about.repo')} <ExternalLink className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={async () => {
                    if (!window.confirm(t('about.clearKeysConfirm'))) return;
                    const res = await window.meetingApi.clearAllCredentials();
                    setCredStatus((prev) => (prev ? { ...prev, keys: res.keys } : prev));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/20 text-xs font-medium text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t('about.clearKeys')}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
