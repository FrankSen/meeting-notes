import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { RECOGNITION_LANGUAGES } from '../config/languages';
import { computePcmRms } from './AudioDeviceService';

export interface SttTranscriptEvent {
  text: string;
  isFinal: boolean;
  confidence?: number;
}

export interface SttProvider extends EventEmitter {
  start(): void;
  write(pcm16k: Buffer): void;
  stop(): Promise<void>;
}

/** Build a standard 44-byte WAV header for 16kHz 16-bit LE mono PCM. */
export function pcm16kToWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 16000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function isoLanguageFor(key: string): string | undefined {
  if (!key || key === 'auto') return undefined;
  const found = RECOGNITION_LANGUAGES[key]?.iso639;
  if (found && found !== 'auto') return found;
  if (/^[a-z]{2}$/i.test(key)) return key.toLowerCase();
  return undefined;
}

/**
 * Direct HTTP Whisper STT — works with OpenAI Whisper, Groq Whisper, or any
 * self-hosted OpenAI-compatible server (e.g. whisper.cpp / Speaches).
 * Uses energy-based utterance segmentation (flush after ~900ms silence or 12s max).
 */
export class WhisperRestSTT extends EventEmitter implements SttProvider {
  private active = false;
  private chunks: Buffer[] = [];
  private totalBytes = 0;
  private hasSpeech = false;
  private lastSpeechAt = 0;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private inflight: Promise<void> = Promise.resolve();

  constructor(
    private readonly opts: {
      endpoint: string;
      apiKey?: string;
      model: string;
      language: string;
      prompt?: string;
      omitOptionalFields?: boolean;
    },
  ) {
    super();
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.chunks = [];
    this.totalBytes = 0;
    this.hasSpeech = false;
    this.flushTimer = setInterval(() => this.checkFlush(false), 350);
    this.flushTimer.unref?.();
    this.emit('ready');
  }

  public write(pcm16k: Buffer): void {
    if (!this.active || !pcm16k.length) return;
    const rms = computePcmRms(pcm16k);
    const now = Date.now();
    if (rms >= 0.012) {
      this.hasSpeech = true;
      this.lastSpeechAt = now;
    }
    if (this.hasSpeech) {
      this.chunks.push(Buffer.from(pcm16k));
      this.totalBytes += pcm16k.length;
    }
    // Hard ceiling 18 seconds (~576 KB at 16kHz 16-bit mono); soft-cut prefers a brief pause after 12s
    if (this.totalBytes >= 16000 * 2 * 18) {
      this.checkFlush(true);
    }
  }

  public async stop(): Promise<void> {
    this.active = false;
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    this.checkFlush(true);
    await this.inflight;
  }

  private checkFlush(force: boolean): void {
    if (!this.hasSpeech || this.totalBytes < 16000 * 2 * 0.4) {
      if (force) {
        this.chunks = [];
        this.totalBytes = 0;
        this.hasSpeech = false;
      }
      return;
    }
    const silentMs = Date.now() - this.lastSpeechAt;
    const pastSoftLimit = this.totalBytes >= 16000 * 2 * 12;
    const silenceThreshold = pastSoftLimit ? 320 : 1100;
    if (!force && silentMs < silenceThreshold) return;

    const pcm = Buffer.concat(this.chunks);
    this.chunks = [];
    this.totalBytes = 0;
    this.hasSpeech = false;

    this.inflight = this.inflight.then(() => this.transcribeBuffer(pcm));
  }

  private async transcribeBuffer(pcm: Buffer): Promise<void> {
    try {
      const wav = pcm16kToWav(pcm);
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'audio.wav');
      form.append('model', this.opts.model);
      if (!this.opts.omitOptionalFields) {
        const lang = isoLanguageFor(this.opts.language);
        if (lang) form.append('language', lang);
        if (this.opts.prompt) form.append('prompt', this.opts.prompt);
      }

      const headers: Record<string, string> = {};
      if (this.opts.apiKey) headers.Authorization = `Bearer ${this.opts.apiKey}`;

      const res = await fetch(this.opts.endpoint, {
        method: 'POST',
        headers,
        body: form,
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`STT HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      const contentType = res.headers.get('content-type') || '';
      let text = '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          text?: string;
          transcript?: string;
          result?: string;
          data?: { text?: string };
        };
        text = String(data?.text || data?.transcript || data?.result || data?.data?.text || '').trim();
      } else {
        const rawText = (await res.text()).trim();
        try {
          const parsed = JSON.parse(rawText) as { text?: string; transcript?: string; result?: string };
          text = String(parsed?.text || parsed?.transcript || parsed?.result || '').trim();
        } catch {
          text = rawText;
        }
      }
      if (text && /[\p{L}\p{N}]/u.test(text)) {
        this.emit('transcript', { text, isFinal: true, confidence: 0.9 } satisfies SttTranscriptEvent);
      }
    } catch (err) {
      this.emit('error', err instanceof Error ? err : new Error(String(err)));
    }
  }
}

/**
 * Direct Deepgram WebSocket Streaming STT (`wss://api.deepgram.com/v1/listen`).
 */
export class DeepgramStreamingSTT extends EventEmitter implements SttProvider {
  private ws: WebSocket | null = null;
  private active = false;
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly opts: {
      apiKey: string;
      model?: string;
      language: string;
      endpoint?: string;
    },
  ) {
    super();
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    const params = new URLSearchParams({
      model: this.opts.model || 'nova-3',
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
      punctuate: 'true',
      interim_results: 'true',
      smart_format: 'true',
      endpointing: '400',
    });
    const lang = isoLanguageFor(this.opts.language);
    params.set('language', lang || 'multi');

    const base = (this.opts.endpoint || 'wss://api.deepgram.com/v1/listen').trim();
    const sep = base.includes('?') ? '&' : '?';
    const ws = new WebSocket(`${base}${sep}${params.toString()}`, {
      headers: { Authorization: `Token ${this.opts.apiKey}` },
    });
    this.ws = ws;

    ws.on('open', () => {
      this.emit('ready');
      this.keepAliveTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'KeepAlive' }));
        }
      }, 8000);
      this.keepAliveTimer.unref?.();
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        const alt = msg?.channel?.alternatives?.[0];
        const text = (alt?.transcript || '').trim();
        if (text) {
          this.emit('transcript', {
            text,
            isFinal: Boolean(msg.is_final),
            confidence: typeof alt?.confidence === 'number' ? alt.confidence : 0.9,
          } satisfies SttTranscriptEvent);
        }
      } catch { /* ignore */ }
    });

    ws.on('error', (err) => {
      if (this.active) this.emit('error', err);
    });

    ws.on('close', () => {
      if (this.keepAliveTimer) { clearInterval(this.keepAliveTimer); this.keepAliveTimer = null; }
      this.ws = null;
    });
  }

  public write(pcm16k: Buffer): void {
    if (!this.active || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(pcm16k);
  }

  public async stop(): Promise<void> {
    this.active = false;
    if (this.keepAliveTimer) { clearInterval(this.keepAliveTimer); this.keepAliveTimer = null; }
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'CloseStream' }));
      }
      ws.close();
    } catch { /* ignore */ }
  }
}

/** Linear upsample 16kHz Int16 mono PCM -> 24kHz Int16 mono PCM (for OpenAI Realtime). */
function upsample16kTo24k(pcm16k: Buffer): Buffer {
  const inSamples = Math.floor(pcm16k.length / 2);
  if (inSamples === 0) return Buffer.alloc(0);
  const outSamples = Math.floor((inSamples * 3) / 2);
  const out = Buffer.alloc(outSamples * 2);
  for (let i = 0; i < outSamples; i++) {
    const srcPos = (i * 2) / 3;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = pcm16k.readInt16LE(Math.min(idx, inSamples - 1) * 2);
    const s1 = pcm16k.readInt16LE(Math.min(idx + 1, inSamples - 1) * 2);
    const val = Math.max(-32768, Math.min(32767, Math.round(s0 + (s1 - s0) * frac)));
    out.writeInt16LE(val, i * 2);
  }
  return out;
}

/**
 * Direct OpenAI Realtime Transcription WebSocket (`wss://api.openai.com/v1/realtime?intent=transcription`).
 */
export class OpenAIRealtimeSTT extends EventEmitter implements SttProvider {
  private ws: WebSocket | null = null;
  private active = false;

  constructor(
    private readonly opts: {
      apiKey: string;
      language: string;
      model?: string;
      endpoint?: string;
    },
  ) {
    super();
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    const url = (this.opts.endpoint || 'wss://api.openai.com/v1/realtime?intent=transcription').trim();
    const ws = new WebSocket(url, {
      headers: {
        Authorization: `Bearer ${this.opts.apiKey}`,
        'OpenAI-Beta': 'realtime=v1',
      },
    });
    this.ws = ws;

    ws.on('open', () => {
      const lang = isoLanguageFor(this.opts.language);
      ws.send(
        JSON.stringify({
          type: 'transcription_session.update',
          session: {
            input_audio_format: 'pcm16',
            input_audio_transcription: {
              model: this.opts.model || 'gpt-4o-mini-transcribe',
              ...(lang ? { language: lang } : {}),
            },
            turn_detection: {
              type: 'server_vad',
              silence_duration_ms: 500,
            },
          },
        }),
      );
      this.emit('ready');
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'conversation.item.input_audio_transcription.delta' && msg.delta) {
          this.emit('transcript', { text: String(msg.delta), isFinal: false, confidence: 0.85 });
        } else if (msg.type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
          const text = String(msg.transcript).trim();
          if (text) this.emit('transcript', { text, isFinal: true, confidence: 0.95 });
        } else if (msg.type === 'error') {
          this.emit('error', new Error(msg.error?.message || 'OpenAI Realtime STT error'));
        }
      } catch { /* ignore */ }
    });

    ws.on('error', (err) => { if (this.active) this.emit('error', err); });
    ws.on('close', () => { this.ws = null; });
  }

  public write(pcm16k: Buffer): void {
    if (!this.active || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pcm24k = upsample16kTo24k(pcm16k);
    if (!pcm24k.length) return;
    this.ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: pcm24k.toString('base64') }));
  }

  public async stop(): Promise<void> {
    this.active = false;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
    }
  }
}

/**
 * Direct Alibaba DashScope Qwen Realtime ASR (`wss://dashscope.aliyuncs.com/api-ws/v1/realtime`).
 */
export class QwenRealtimeSTT extends EventEmitter implements SttProvider {
  private ws: WebSocket | null = null;
  private active = false;

  constructor(private readonly opts: { apiKey: string; language: string; endpoint?: string }) {
    super();
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    const url = (
      this.opts.endpoint || 'wss://dashscope.aliyuncs.com/api-ws/v1/realtime?model=qwen3-asr-flash-realtime'
    ).trim();
    const ws = new WebSocket(url, {
      headers: { Authorization: `Bearer ${this.opts.apiKey}` },
    });
    this.ws = ws;

    ws.on('open', () => {
      const lang = isoLanguageFor(this.opts.language);
      ws.send(
        JSON.stringify({
          type: 'session.update',
          session: {
            input_audio_format: 'pcm',
            sample_rate: 16000,
            input_audio_transcription: {
              ...(lang ? { language: lang } : {}),
            },
            turn_detection: { type: 'server_vad', silence_duration_ms: 500 },
          },
        }),
      );
      this.emit('ready');
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8'));
        if (msg.type === 'conversation.item.input_audio_transcription.text' && msg.text) {
          this.emit('transcript', { text: String(msg.text), isFinal: false, confidence: 0.85 });
        } else if (msg.type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
          const text = String(msg.transcript).trim();
          if (text) this.emit('transcript', { text, isFinal: true, confidence: 0.95 });
        } else if (msg.type === 'error') {
          this.emit('error', new Error(msg.error?.message || 'Qwen Realtime ASR error'));
        }
      } catch { /* ignore */ }
    });

    ws.on('error', (err) => { if (this.active) this.emit('error', err); });
    ws.on('close', () => { this.ws = null; });
  }

  public write(pcm16k: Buffer): void {
    if (!this.active || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: pcm16k.toString('base64') }));
  }

  public async stop(): Promise<void> {
    this.active = false;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try { ws.close(); } catch { /* ignore */ }
    }
  }
}
