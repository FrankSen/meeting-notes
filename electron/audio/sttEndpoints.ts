import type { AppSettings, SttProviderType } from '../security/SettingsStore';

export const DEFAULT_STT_ENDPOINTS: Record<SttProviderType, string> = {
  'apple-speech': 'local://macos-speech-analyzer',
  'custom-http': '',
  'qwen-realtime': 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime',
  'openai-whisper': 'https://api.openai.com/v1/audio/transcriptions',
  'openai-realtime': 'wss://api.openai.com/v1/realtime?intent=transcription',
  'groq-whisper': 'https://api.groq.com/openai/v1/audio/transcriptions',
  deepgram: 'wss://api.deepgram.com/v1/listen',
};

/**
 * Normalize an OpenAI-compatible HTTP transcription URL.
 * - Keeps full URLs ending in `/transcriptions` or `/audio/transcriptions` verbatim.
 * - Appends `/audio/transcriptions` when given a `/v1` base URL.
 * - Appends `/v1/audio/transcriptions` when given a bare host/prefix URL.
 */
export function normalizeTranscriptionHttpEndpoint(raw: string, fallback = ''): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  if (/\/audio\/transcriptions$/i.test(trimmed) || /\/transcriptions$/i.test(trimmed)) {
    return trimmed;
  }
  if (/\/v\d+$/i.test(trimmed)) {
    return `${trimmed}/audio/transcriptions`;
  }
  return `${trimmed}/v1/audio/transcriptions`;
}

/**
 * Resolve the effective request endpoint for any configured STT provider.
 */
export function resolveSttEndpoint(settings: AppSettings, provider: SttProviderType = settings.sttProvider): string {
  const customMap = settings.sttCustomUrls || {};
  const override = (customMap[provider] || '').trim();

  switch (provider) {
    case 'apple-speech':
      return DEFAULT_STT_ENDPOINTS['apple-speech'];
    case 'custom-http': {
      const raw = override || settings.customSttUrl || '';
      return normalizeTranscriptionHttpEndpoint(raw, '');
    }
    case 'openai-whisper': {
      const raw = override || settings.openaiSttBaseUrl || '';
      return raw
        ? normalizeTranscriptionHttpEndpoint(raw, DEFAULT_STT_ENDPOINTS['openai-whisper'])
        : DEFAULT_STT_ENDPOINTS['openai-whisper'];
    }
    case 'groq-whisper': {
      return override
        ? normalizeTranscriptionHttpEndpoint(override, DEFAULT_STT_ENDPOINTS['groq-whisper'])
        : DEFAULT_STT_ENDPOINTS['groq-whisper'];
    }
    case 'openai-realtime':
      return override || DEFAULT_STT_ENDPOINTS['openai-realtime'];
    case 'qwen-realtime':
      return override || DEFAULT_STT_ENDPOINTS['qwen-realtime'];
    case 'deepgram':
      return override || DEFAULT_STT_ENDPOINTS.deepgram;
  }
}
