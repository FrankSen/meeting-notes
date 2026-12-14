import { EventEmitter } from 'node:events';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { getChromiumAudioHost } from './ChromiumAudioHost';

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

export function macOsAudioHelperPath(): string {
  const base = app.isPackaged
    ? path.join(process.resourcesPath, 'macos-audio')
    : path.join(app.getAppPath(), 'resources', 'macos-audio');
  return path.join(base, 'meeting-notes-audio');
}

export async function listAudioDevices(): Promise<AudioDeviceList> {
  if (process.platform !== 'darwin') {
    const dev = await getChromiumAudioHost().listDevices();
    return {
      inputs: dev.inputs,
      outputs: dev.outputs,
      defaultInput: dev.inputs[0]?.id ?? '',
      defaultOutput: dev.outputs[0]?.id ?? '',
    };
  }
  const bin = macOsAudioHelperPath();
  if (!fs.existsSync(bin)) {
    return Promise.resolve({ inputs: [], outputs: [], defaultInput: '', defaultOutput: '' });
  }
  return new Promise((resolve) => {
    execFile(bin, ['--list-devices'], { timeout: 5000, encoding: 'utf8' }, (err, stdout) => {
      if (err || !stdout) {
        resolve({ inputs: [], outputs: [], defaultInput: '', defaultOutput: '' });
        return;
      }
      try {
        const parsed = JSON.parse(stdout.trim());
        resolve({
          inputs: Array.isArray(parsed.inputs) ? parsed.inputs : [],
          outputs: Array.isArray(parsed.outputs) ? parsed.outputs : [],
          defaultInput: typeof parsed.defaultInput === 'string' ? parsed.defaultInput : '',
          defaultOutput: typeof parsed.defaultOutput === 'string' ? parsed.defaultOutput : '',
        });
      } catch {
        resolve({ inputs: [], outputs: [], defaultInput: '', defaultOutput: '' });
      }
    });
  });
}

/** Compute normalized RMS (0..1) of a 16-bit signed LE PCM buffer. */
export function computePcmRms(buf: Buffer): number {
  const samples = Math.floor(buf.length / 2);
  if (samples === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples; i++) {
    const s = buf.readInt16LE(i * 2) / 32768;
    sumSq += s * s;
  }
  return Math.min(1, Math.sqrt(sumSq / samples));
}

/**
 * Captures 16kHz 16-bit LE mono PCM from either microphone or system audio
 * via our compiled Swift CoreAudio / Process Tap helper.
 */
export class NativeAudioCaptureStream extends EventEmitter {
  private child: ChildProcess | null = null;
  private chromiumSessionId: string | null = null;
  private running = false;
  private residual: Buffer = Buffer.alloc(0);

  constructor(
    private readonly channel: 'mic' | 'system',
    private readonly deviceId?: string | null,
  ) {
    super();
  }

  public start(): void {
    if (this.running) return;
    if (process.platform !== 'darwin') {
      this.running = true;
      getChromiumAudioHost()
        .open(this.channel, this.deviceId || null, {
          onPcm: (pcm) => {
            if (!this.running || !pcm.length) return;
            const level = computePcmRms(pcm);
            this.emit('data', pcm, level);
          },
          onError: (err) => {
            if (this.running) {
              this.running = false;
              this.chromiumSessionId = null;
              this.emit('error', err);
            }
          },
          onEnded: () => {
            this.running = false;
            this.chromiumSessionId = null;
            this.emit('stopped');
          },
        })
        .then((id) => {
          if (!this.running) {
            getChromiumAudioHost().close(id);
            return;
          }
          this.chromiumSessionId = id;
          this.emit('ready', { channel: this.channel, sampleRate: 16000, backend: 'chromium-loopback' });
        })
        .catch((err) => {
          if (this.running) {
            this.running = false;
            this.emit('error', err instanceof Error ? err : new Error(String(err)));
          }
        });
      return;
    }
    const bin = macOsAudioHelperPath();
    if (!fs.existsSync(bin)) {
      this.emit('error', new Error('Audio helper binary not built. Run `npm run build:macos-audio`.'));
      return;
    }

    this.running = true;
    const args = [this.channel === 'mic' ? '--capture-mic' : '--capture-system'];
    if (this.deviceId && this.deviceId.trim()) {
      args.push('--device', this.deviceId.trim());
    }

    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.child = child;

    child.stdout?.on('data', (chunk: Buffer) => {
      if (!this.running || !chunk.length) return;
      // Ensure Int16 sample alignment (even byte count)
      const combined = this.residual.length ? Buffer.concat([this.residual, chunk]) : chunk;
      const evenLen = combined.length - (combined.length % 2);
      this.residual = evenLen < combined.length ? combined.subarray(evenLen) : Buffer.alloc(0);
      if (evenLen <= 0) return;

      const pcm = combined.subarray(0, evenLen);
      const level = computePcmRms(pcm);
      this.emit('data', pcm, level);
    });

    let errBuf = '';
    child.stderr?.setEncoding('utf8');
    child.stderr?.on('data', (chunk: string) => {
      errBuf += chunk;
      let idx: number;
      while ((idx = errBuf.indexOf('\n')) >= 0) {
        const line = errBuf.slice(0, idx).trim();
        errBuf = errBuf.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.type === 'ready') {
            this.emit('ready', msg);
          } else if (msg.type === 'error') {
            this.emit('error', new Error(String(msg.message || 'Audio capture error')));
          }
        } catch {
          // Non-JSON diagnostic line
        }
      }
    });

    child.on('error', (err) => {
      if (this.running) {
        this.running = false;
        this.emit('error', err);
      }
    });

    child.on('exit', (code, signal) => {
      const wasRunning = this.running;
      this.running = false;
      this.child = null;
      if (wasRunning && code !== 0 && signal !== 'SIGTERM' && signal !== 'SIGINT') {
        this.emit('error', new Error(`Audio capture (${this.channel}) exited unexpectedly (${signal ?? code})`));
      }
      this.emit('stopped');
    });
  }

  public stop(): Promise<void> {
    this.running = false;
    this.residual = Buffer.alloc(0);
    if (this.chromiumSessionId) {
      getChromiumAudioHost().close(this.chromiumSessionId);
      this.chromiumSessionId = null;
      return Promise.resolve();
    }
    const child = this.child;
    if (!child || child.exitCode !== null) {
      this.child = null;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch { /* ignore */ }
        resolve();
      }, 2000);
      timer.unref?.();
      child.once('exit', () => {
        clearTimeout(timer);
        this.child = null;
        resolve();
      });
      try { child.kill('SIGTERM'); } catch { clearTimeout(timer); resolve(); }
    });
  }
}
