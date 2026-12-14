import { EventEmitter } from 'node:events';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { app } from 'electron';
import { RECOGNITION_LANGUAGES } from '../config/languages';

const HELPER_NAME = 'meeting-notes-asr';
const HAS_SPEECH_CONTENT = /[\p{L}\p{N}]/u;
const MODEL_START_TIMEOUT_MS = 120_000;
const ASSET_INSTALL_TIMEOUT_MS = 15 * 60_000;

export interface AppleSpeechLocales {
  available: boolean;
  supported: string[];
  installed: string[];
  reserved: string[];
  maxReserved: number;
}

export function appleSpeechExecutablePath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'apple-speech', HELPER_NAME)
    : path.join(app.getAppPath(), 'resources', 'apple-speech', HELPER_NAME);
}

const UNAVAILABLE: AppleSpeechLocales = {
  available: false,
  supported: [],
  installed: [],
  reserved: [],
  maxReserved: 0,
};

export function readAppleSpeechLocales(executable = appleSpeechExecutablePath()): Promise<AppleSpeechLocales> {
  if (process.platform !== 'darwin') return Promise.resolve(UNAVAILABLE);
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(executable, ['--locales'], { stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      resolve(UNAVAILABLE);
      return;
    }
    let out = '';
    let settled = false;
    const finish = (v: AppleSpeechLocales) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { if (child.exitCode === null) child.kill(); } catch { /* ignore */ }
      resolve(v);
    };
    const timer = setTimeout(() => finish(UNAVAILABLE), 10_000);
    timer.unref?.();
    child.stdout?.setEncoding('utf8');
    child.stdout?.on('data', (c: string) => { out += c; });
    child.on('error', () => finish(UNAVAILABLE));
    child.on('close', () => {
      for (const line of out.split('\n')) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg?.type === 'locales') {
            finish({
              available: !!msg.available,
              supported: Array.isArray(msg.supported) ? msg.supported.map(String) : [],
              installed: Array.isArray(msg.installed) ? msg.installed.map(String) : [],
              reserved: Array.isArray(msg.reserved) ? msg.reserved.map(String) : [],
              maxReserved: Number.isFinite(msg.maxReserved) ? Number(msg.maxReserved) : 0,
            });
            return;
          }
        } catch { /* ignore */ }
      }
      finish(UNAVAILABLE);
    });
  });
}

export class AppleSpeechSTT extends EventEmitter {
  private child: ChildProcessWithoutNullStreams | null = null;
  private language = 'auto';
  private sampleRate = 16000;
  private active = false;
  private ready = false;
  private generation = 0;
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private startupTimer: ReturnType<typeof setTimeout> | null = null;
  private blocked = false;
  private finalizePending = false;
  private installingAsset = false;

  constructor(private readonly executable = appleSpeechExecutablePath()) {
    super();
  }

  public setLanguage(language: string): void {
    this.language = language || 'auto';
  }

  public start(): void {
    if (this.active) return;
    this.active = true;
    this.ready = false;
    this.blocked = false;
    this.finalizePending = false;
    this.installingAsset = false;

    if (process.platform !== 'darwin' || Number(os.release().split('.')[0]) < 25) {
      this.fail('Apple Speech 需要 macOS 26 及以上版本。请在设置中切换其他语音识别引擎。');
      return;
    }

    const generation = ++this.generation;
    const child = spawn(this.executable, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.child = child;
    let output = '';
    const isCurrent = () => this.child === child && generation === this.generation;

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      if (!isCurrent()) return;
      output += chunk;
      let idx: number;
      while ((idx = output.indexOf('\n')) >= 0) {
        const line = output.slice(0, idx);
        output = output.slice(idx + 1);
        if (!line) continue;
        let message: any;
        try { message = JSON.parse(line); } catch { continue; }

        if (message.type === 'ready') {
          this.ready = true;
          this.installingAsset = false;
          if (this.startupTimer) { clearTimeout(this.startupTimer); this.startupTimer = null; }
          this.emit('ready');
          this.drain();
        } else if (message.type === 'transcript' && typeof message.text === 'string' && message.text.trim()) {
          if (message.isFinal && !HAS_SPEECH_CONTENT.test(message.text)) continue;
          this.emit('transcript', { text: message.text.trim(), isFinal: !!message.isFinal, confidence: 0.9 });
        } else if (message.type === 'error') {
          this.fail(String(message.message));
          return;
        } else if (message.type === 'status') {
          if (message.phase === 'asset-download') {
            this.installingAsset = true;
            this.armStartupTimer(ASSET_INSTALL_TIMEOUT_MS, 'Apple Speech 语言模型下载超时，请检查网络后重试。');
          }
          this.emit('status', String(message.message || ''));
        }
      }
    });

    child.stderr.on('data', () => {});
    child.stdin.on('error', (err) => { if (isCurrent() && this.active) this.fail(err.message); });
    child.on('error', (err) => { if (isCurrent()) this.fail(`无法启动 Apple Speech: ${err.message}`); });
    child.on('exit', (code, signal) => {
      if (isCurrent() && this.active) {
        this.fail(`Apple Speech 意外退出 (${signal ?? code})`);
      }
    });
    child.stdin.on('drain', () => {
      if (isCurrent()) {
        this.blocked = false;
        this.drain();
      }
    });

    const locale = this.resolveLocale();
    child.stdin.write(JSON.stringify({ type: 'init', locale }) + '\n');
    this.armStartupTimer(MODEL_START_TIMEOUT_MS, 'Apple Speech 模型初始化超时。');
  }

  public write(chunk: Buffer): void {
    if (!this.active || !chunk.length) return;
    if (chunk.length % 2 !== 0) return;
    this.pending.push(Buffer.from(chunk));
    this.pendingBytes += chunk.length;
    const maxPendingBytes = this.sampleRate * 2 * 10;
    if (this.pendingBytes > maxPendingBytes) {
      while (this.pendingBytes > maxPendingBytes && this.pending.length) {
        this.pendingBytes -= this.pending.shift()!.length;
      }
    }
    this.drain();
  }

  public finalize(): void {
    if (!this.active || !this.ready || !this.child) return;
    this.finalizePending = true;
    this.drain();
  }

  public stop(): Promise<void> {
    this.active = false;
    this.ready = false;
    this.blocked = false;
    this.finalizePending = false;
    this.installingAsset = false;
    if (this.startupTimer) { clearTimeout(this.startupTimer); this.startupTimer = null; }
    this.pending = [];
    this.pendingBytes = 0;

    const child = this.child;
    if (!child || child.killed || child.exitCode !== null) {
      this.child = null;
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        try { if (child.exitCode === null) child.kill('SIGKILL'); } catch { /* ignore */ }
        this.child = null;
        resolve();
      }, 2500);
      timer.unref?.();
      child.once('exit', () => {
        clearTimeout(timer);
        this.child = null;
        resolve();
      });
      try { child.stdin.end('{"type":"stop"}\n'); } catch { /* ignore */ }
    });
  }

  private drain(): void {
    while (this.ready && !this.blocked && this.child && this.pending.length) {
      const pcm = this.pending.shift()!;
      this.pendingBytes -= pcm.length;
      this.blocked = !this.child.stdin.write(
        JSON.stringify({ type: 'audio', sampleRate: this.sampleRate, pcm: pcm.toString('base64') }) + '\n',
      );
    }
    if (this.ready && !this.blocked && this.child && !this.pending.length && this.finalizePending) {
      this.finalizePending = false;
      this.blocked = !this.child.stdin.write('{"type":"flush"}\n');
    }
  }

  private resolveLocale(): string {
    const appLocale = app.getLocale() || 'zh-CN';
    const key = this.language;
    if (key === 'auto') return appLocale;
    const direct = RECOGNITION_LANGUAGES[key]?.bcp47;
    if (direct && direct !== 'auto') return direct;
    if (/^[a-z]{2,3}-[A-Z]{2}$/.test(key)) return key;
    return appLocale;
  }

  private armStartupTimer(delayMs: number, message: string): void {
    if (this.startupTimer) clearTimeout(this.startupTimer);
    this.startupTimer = setTimeout(() => this.fail(message), delayMs);
    this.startupTimer.unref?.();
  }

  private fail(message: string): void {
    if (!this.active) return;
    const child = this.child;
    void this.stop();
    try { child?.kill(); } catch { /* ignore */ }
    this.emit('error', new Error(message));
  }
}
