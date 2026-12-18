import { EventEmitter } from 'node:events';
import path from 'node:path';
import { app } from 'electron';
import { NativeAudioCaptureStream } from './AudioDeviceService';
import { MeetingAudioRecorder } from './MeetingAudioRecorder';
import { AppleSpeechSTT } from './AppleSpeechSTT';
import {
  DeepgramStreamingSTT,
  OpenAIRealtimeSTT,
  QwenRealtimeSTT,
  WhisperRestSTT,
  type SttProvider,
  type SttTranscriptEvent,
} from './CloudSttProviders';
import { resolveSttEndpoint } from './sttEndpoints';
import { MicEchoGuard } from './echoGuard';
import { CredentialsStore } from '../security/CredentialsStore';
import { SettingsStore, type AppSettings } from '../security/SettingsStore';
import { MeetingDatabase, type MeetingRecord, type TranscriptSegmentRecord } from '../db/MeetingDatabase';

export interface RecordingStateSnapshot {
  status: 'idle' | 'recording' | 'paused' | 'stopping';
  meetingId: string | null;
  startedAt: number | null;
  elapsedMs: number;
  micActive: boolean;
  systemActive: boolean;
  sttProvider: string;
  warning?: string;
}

export interface LiveInterimEvent {
  meetingId: string;
  speaker: 'me' | 'other';
  speakerLabel: string;
  text: string;
  timestampMs: number;
}

export class RecordingSessionManager extends EventEmitter {
  private static instance: RecordingSessionManager | null = null;
  private status: RecordingStateSnapshot['status'] = 'idle';
  private meetingId: string | null = null;
  private startedAt: number | null = null;
  private pausedAccumMs = 0;
  private pausedSince: number | null = null;

  private micCapture: NativeAudioCaptureStream | null = null;
  private sysCapture: NativeAudioCaptureStream | null = null;
  private micStt: SttProvider | null = null;
  private sysStt: SttProvider | null = null;
  private audioRecorder: MeetingAudioRecorder | null = null;
  private audioFileName = '';
  private echoGuard = new MicEchoGuard();
  private lastLevelEmit = 0;
  private micLevel = 0;
  private sysLevel = 0;
  private warning: string | undefined;

  public static getInstance(): RecordingSessionManager {
    if (!RecordingSessionManager.instance) {
      RecordingSessionManager.instance = new RecordingSessionManager();
    }
    return RecordingSessionManager.instance;
  }

  public getState(): RecordingStateSnapshot {
    const settings = SettingsStore.getInstance().getAll();
    return {
      status: this.status,
      meetingId: this.meetingId,
      startedAt: this.startedAt,
      elapsedMs: this.computeElapsedMs(),
      micActive: Boolean(this.micCapture),
      systemActive: Boolean(this.sysCapture),
      sttProvider: settings.sttProvider,
      warning: this.warning,
    };
  }

  public async start(options?: { title?: string; templateId?: string }): Promise<MeetingRecord> {
    if (this.status !== 'idle') {
      throw new Error('已有正在进行的录音会话，请先结束当前录音。');
    }

    const settings = SettingsStore.getInstance().getAll();
    if (!settings.captureMicrophone && !settings.captureSystemAudio) {
      throw new Error('请至少启用「麦克风」或「系统音频」其中之一。');
    }

    // Validate STT config up-front before creating a meeting record
    this.validateSttConfig(settings);

    const db = MeetingDatabase.getInstance();
    const meeting = db.createMeeting(options?.title, options?.templateId || settings.defaultTemplateId);

    this.meetingId = meeting.id;
    this.startedAt = Date.now();
    this.pausedAccumMs = 0;
    this.pausedSince = null;
    this.status = 'recording';
    this.warning = undefined;
    this.echoGuard.reset();
    this.audioRecorder = null;
    this.audioFileName = '';

    if (settings.saveMeetingAudio) {
      try {
        const fileName = `${meeting.id}.wav`;
        const audioPath = path.join(app.getPath('userData'), 'recordings', fileName);
        const recorder = new MeetingAudioRecorder();
        recorder.start(audioPath);
        this.audioRecorder = recorder;
        this.audioFileName = fileName;
      } catch (err) {
        console.warn('[RecordingSessionManager] Could not start local WAV recorder:', (err as Error)?.message);
      }
    }

    if (settings.captureMicrophone) {
      this.startChannel('mic', settings);
    }
    if (settings.captureSystemAudio) {
      this.startChannel('system', settings);
    }

    this.emitState();
    return meeting;
  }

  public pause(): RecordingStateSnapshot {
    if (this.status !== 'recording') return this.getState();
    this.status = 'paused';
    this.pausedSince = Date.now();
    this.audioRecorder?.setPaused(true);
    this.emitState();
    return this.getState();
  }

  public resume(): RecordingStateSnapshot {
    if (this.status !== 'paused') return this.getState();
    if (this.pausedSince) {
      this.pausedAccumMs += Date.now() - this.pausedSince;
      this.pausedSince = null;
    }
    this.status = 'recording';
    this.audioRecorder?.setPaused(false);
    this.emitState();
    return this.getState();
  }

  public async stop(): Promise<MeetingRecord | null> {
    if (this.status === 'idle') return null;
    this.status = 'stopping';
    this.emitState();

    const activeId = this.meetingId;
    const durationMs = this.computeElapsedMs();

    const captures = [this.micCapture, this.sysCapture].filter(Boolean) as NativeAudioCaptureStream[];
    this.micCapture = null;
    this.sysCapture = null;
    await Promise.allSettled(captures.map((c) => c.stop()));

    const stts = [this.micStt, this.sysStt].filter(Boolean) as SttProvider[];
    this.micStt = null;
    this.sysStt = null;
    await Promise.allSettled(stts.map((s) => s.stop()));

    let savedAudioFileName = '';
    if (this.audioRecorder) {
      const recRes = this.audioRecorder.stop();
      if (recRes.saved && this.audioFileName) {
        savedAudioFileName = this.audioFileName;
      }
      this.audioRecorder = null;
      this.audioFileName = '';
    }

    this.status = 'idle';
    this.meetingId = null;
    this.startedAt = null;
    this.pausedAccumMs = 0;
    this.pausedSince = null;
    this.micLevel = 0;
    this.sysLevel = 0;
    this.echoGuard.reset();

    const db = MeetingDatabase.getInstance();
    if (activeId && savedAudioFileName) {
      db.setMeetingAudioPath(activeId, savedAudioFileName);
    }
    const finished = activeId ? db.finishMeeting(activeId, durationMs) : null;
    this.emitState();
    return finished;
  }

  private computeElapsedMs(): number {
    if (!this.startedAt) return 0;
    const now = this.pausedSince ?? Date.now();
    return Math.max(0, now - this.startedAt - this.pausedAccumMs);
  }

  private validateSttConfig(settings: AppSettings): void {
    const creds = CredentialsStore.getInstance();
    switch (settings.sttProvider) {
      case 'apple-speech':
        return;
      case 'custom-http': {
        const endpoint = resolveSttEndpoint(settings, 'custom-http');
        if (!endpoint) {
          throw new Error('请先在设置中填写自定义语音识别（FunASR / Whisper 兼容）请求地址。');
        }
        return;
      }
      case 'openai-whisper': {
        const hasCustomBase = Boolean(
          settings.sttCustomUrls?.['openai-whisper']?.trim() || settings.openaiSttBaseUrl?.trim(),
        );
        const key = creds.get('openaiSttApiKey') || creds.get('openaiApiKey');
        if (!hasCustomBase && !key) {
          throw new Error('请先在设置中配置 OpenAI API Key（或填入自托管 Whisper 地址）。');
        }
        return;
      }
      case 'openai-realtime': {
        const key = creds.get('openaiSttApiKey') || creds.get('openaiApiKey');
        if (!key) throw new Error('请先在设置中配置 OpenAI API Key。');
        return;
      }
      case 'groq-whisper': {
        if (!creds.get('groqSttApiKey')) throw new Error('请先在设置中配置 Groq API Key。');
        return;
      }
      case 'deepgram': {
        if (!creds.get('deepgramApiKey')) throw new Error('请先在设置中配置 Deepgram API Key。');
        return;
      }
      case 'qwen-realtime': {
        if (!creds.get('qwenAsrApiKey')) throw new Error('请先在设置中配置阿里云 DashScope API Key。');
        return;
      }
    }
  }

  private createSttProvider(settings: AppSettings): SttProvider {
    const creds = CredentialsStore.getInstance();
    const prompt = settings.userDictionary.length
      ? settings.userDictionary.join(', ')
      : undefined;

    switch (settings.sttProvider) {
      case 'apple-speech': {
        const stt = new AppleSpeechSTT();
        stt.setLanguage(settings.sttLanguage);
        return stt;
      }
      case 'custom-http': {
        const endpoint = resolveSttEndpoint(settings, 'custom-http');
        return new WhisperRestSTT({
          endpoint,
          apiKey: creds.get('customSttApiKey') || undefined,
          model: settings.customSttModel?.trim() || 'funasr-offline',
          language: settings.sttLanguage,
          omitOptionalFields: true,
        });
      }
      case 'openai-whisper': {
        const endpoint = resolveSttEndpoint(settings, 'openai-whisper');
        return new WhisperRestSTT({
          endpoint,
          apiKey: creds.get('openaiSttApiKey') || creds.get('openaiApiKey'),
          model: settings.openaiSttModel?.trim() || 'whisper-1',
          language: settings.sttLanguage,
          prompt,
        });
      }
      case 'groq-whisper':
        return new WhisperRestSTT({
          endpoint: resolveSttEndpoint(settings, 'groq-whisper'),
          apiKey: creds.get('groqSttApiKey')!,
          model: settings.groqSttModel || 'whisper-large-v3-turbo',
          language: settings.sttLanguage,
          prompt,
        });
      case 'deepgram':
        return new DeepgramStreamingSTT({
          apiKey: creds.get('deepgramApiKey')!,
          model: settings.deepgramModel || 'nova-3',
          language: settings.sttLanguage,
          endpoint: resolveSttEndpoint(settings, 'deepgram'),
        });
      case 'openai-realtime':
        return new OpenAIRealtimeSTT({
          apiKey: (creds.get('openaiSttApiKey') || creds.get('openaiApiKey'))!,
          language: settings.sttLanguage,
          endpoint: resolveSttEndpoint(settings, 'openai-realtime'),
        });
      case 'qwen-realtime':
        return new QwenRealtimeSTT({
          apiKey: creds.get('qwenAsrApiKey')!,
          language: settings.sttLanguage,
          endpoint: resolveSttEndpoint(settings, 'qwen-realtime'),
        });
    }
  }

  private startChannel(channel: 'mic' | 'system', settings: AppSettings): void {
    const speaker: 'me' | 'other' = channel === 'mic' ? 'me' : 'other';
    const speakerLabel = channel === 'mic' ? '我' : '对方';
    const deviceId = channel === 'mic' ? settings.inputDeviceId : settings.outputDeviceId;

    const stt = this.createSttProvider(settings);
    const capture = new NativeAudioCaptureStream(channel, deviceId);

    if (channel === 'mic') {
      this.micStt = stt;
      this.micCapture = capture;
    } else {
      this.sysStt = stt;
      this.sysCapture = capture;
    }

    stt.on('transcript', (ev: SttTranscriptEvent) => {
      if (!this.meetingId || this.status === 'idle') return;
      const now = Date.now();
      const text = (ev.text || '').trim();
      if (!text) return;

      if (speaker === 'other') {
        this.echoGuard.noteRemote(text, ev.isFinal, now);
      } else if (ev.isFinal && settings.echoGuardEnabled && this.echoGuard.isEcho(text, now)) {
        // Drop speaker bleed picked up by microphone
        return;
      }

      if (ev.isFinal) {
        const seg: TranscriptSegmentRecord = MeetingDatabase.getInstance().appendSegment({
          meetingId: this.meetingId,
          speaker,
          speakerLabel,
          text,
          timestampMs: now,
          confidence: ev.confidence ?? 0.9,
        });
        this.emit('segment', seg);
      } else {
        this.emit('interim', {
          meetingId: this.meetingId,
          speaker,
          speakerLabel,
          text,
          timestampMs: now,
        } satisfies LiveInterimEvent);
      }
    });

    stt.on('status', (msg: string) => {
      this.emit('stt-status', { channel, message: msg });
    });

    stt.on('error', (err: Error) => {
      this.warning = `[${speakerLabel}识别] ${err.message}`;
      this.emitState();
    });

    capture.on('data', (pcm: Buffer, level: number) => {
      if (channel === 'mic') this.micLevel = level;
      else this.sysLevel = level;

      const now = Date.now();
      if (now - this.lastLevelEmit >= 80) {
        this.lastLevelEmit = now;
        this.emit('level', { mic: this.micLevel, system: this.sysLevel });
      }

      if (this.status === 'recording') {
        stt.write(pcm);
        this.audioRecorder?.push(channel, pcm);
      }
    });

    capture.on('error', (err: Error) => {
      this.warning = `[${speakerLabel}音频] ${err.message}`;
      this.emitState();
    });

    stt.start();
    capture.start();
  }

  private emitState(): void {
    this.emit('state', this.getState());
  }
}
