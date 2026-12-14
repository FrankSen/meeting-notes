import { BrowserWindow, desktopCapturer, session } from 'electron';
import path from 'node:path';

const PARTITION = 'meeting-notes-audio-capture';
const CMD_CH = 'mn-audio-capture:cmd';
const EVT_CH = 'mn-audio-capture:evt';
const START_TIMEOUT_MS = 15_000;
const IDLE_CLOSE_MS = 15_000;

export interface ChromiumCaptureHandlers {
  onPcm(pcm16k: Buffer): void;
  onError(err: Error): void;
  onEnded(): void;
}

export interface ChromiumDeviceList {
  inputs: Array<{ id: string; name: string }>;
  outputs: Array<{ id: string; name: string }>;
}

function toBuffer(raw: unknown): Buffer | null {
  if (raw instanceof ArrayBuffer) return Buffer.from(raw);
  if (ArrayBuffer.isView(raw)) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength - (raw.byteLength % 2));
  }
  return null;
}

/**
 * Hidden sandboxed Chromium audio capture window for Windows (and Linux).
 * Uses Chromium's built-in WASAPI loopback (`audio: 'loopback'`) for system audio
 * and `getUserMedia` for microphone, resampled to 16kHz 16-bit LE mono PCM.
 */
class ChromiumAudioHost {
  private win: BrowserWindow | null = null;
  private ready: Promise<BrowserWindow> | null = null;
  private markReady: (() => void) | null = null;
  private sessionConfigured = false;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private nextId = 1;

  private pendingStart = new Map<
    string,
    { resolve: () => void; reject: (e: Error) => void; handlers: ChromiumCaptureHandlers; timer: ReturnType<typeof setTimeout> }
  >();
  private live = new Map<string, ChromiumCaptureHandlers>();
  private pendingDevices = new Map<
    string,
    { resolve: (d: ChromiumDeviceList) => void; timer: ReturnType<typeof setTimeout> }
  >();

  public async listDevices(): Promise<ChromiumDeviceList> {
    try {
      this.cancelIdle();
      const win = await this.ensureWindow();
      const id = `dev-${this.nextId++}`;
      const result = await new Promise<ChromiumDeviceList>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingDevices.delete(id);
          resolve({ inputs: [], outputs: [] });
        }, 5000);
        this.pendingDevices.set(id, { resolve, timer });
        win.webContents.send(CMD_CH, { type: 'list-devices', id });
      });
      this.scheduleIdle();
      return result;
    } catch {
      return { inputs: [], outputs: [] };
    }
  }

  public async open(
    kind: 'mic' | 'system',
    deviceId: string | null,
    handlers: ChromiumCaptureHandlers,
  ): Promise<string> {
    this.cancelIdle();
    const win = await this.ensureWindow();
    const id = `${kind}-${this.nextId++}`;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pendingStart.delete(id)) return;
        this.send({ type: 'stop', id });
        reject(new Error(`${kind} 音频捕获启动超时`));
        this.scheduleIdle();
      }, START_TIMEOUT_MS);
      this.pendingStart.set(id, { resolve, reject, handlers, timer });
      win.webContents.send(CMD_CH, { type: 'start', id, kind, deviceId });
    });
    return id;
  }

  public close(id: string): void {
    const wasLive = this.live.delete(id);
    const pending = this.pendingStart.get(id);
    if (pending) {
      clearTimeout(pending.timer);
      this.pendingStart.delete(id);
    }
    if (wasLive || pending) {
      this.send({ type: 'stop', id });
    }
    this.scheduleIdle();
  }

  public dispose(): void {
    this.cancelIdle();
    this.dropWindow();
  }

  private send(cmd: unknown): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send(CMD_CH, cmd);
    }
  }

  private onEvent(ev: any): void {
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'ready') {
      this.markReady?.();
      return;
    }
    const id = String(ev.id ?? '');
    if (ev.type === 'devices') {
      const p = this.pendingDevices.get(id);
      if (p) {
        clearTimeout(p.timer);
        this.pendingDevices.delete(id);
        p.resolve({
          inputs: Array.isArray(ev.inputs) ? ev.inputs : [],
          outputs: Array.isArray(ev.outputs) ? ev.outputs : [],
        });
      }
      return;
    }
    if (ev.type === 'data') {
      const buf = toBuffer(ev.pcm);
      if (buf && buf.length) this.live.get(id)?.onPcm(buf);
      return;
    }
    const pending = this.pendingStart.get(id);
    if (ev.type === 'started' && pending) {
      clearTimeout(pending.timer);
      this.pendingStart.delete(id);
      this.live.set(id, pending.handlers);
      pending.resolve();
      return;
    }
    if (ev.type === 'error') {
      const err = new Error(String(ev.message || '音频捕获失败'));
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingStart.delete(id);
        pending.reject(err);
      } else {
        const h = this.live.get(id);
        this.live.delete(id);
        h?.onError(err);
      }
      this.scheduleIdle();
      return;
    }
    if (ev.type === 'ended') {
      const h = this.live.get(id);
      this.live.delete(id);
      h?.onEnded();
      this.scheduleIdle();
    }
  }

  private configureSession(): void {
    if (this.sessionConfigured) return;
    this.sessionConfigured = true;
    const ses = session.fromPartition(PARTITION);
    const isOurs = (wc: Electron.WebContents | null) =>
      Boolean(wc && this.win && !this.win.isDestroyed() && wc.id === this.win.webContents.id);

    ses.setPermissionRequestHandler((wc, permission, cb) => {
      cb(isOurs(wc) && (permission === 'media' || permission === 'display-capture'));
    });
    ses.setPermissionCheckHandler((wc, permission) => isOurs(wc) && permission === 'media');
    ses.setDisplayMediaRequestHandler((_req, cb) => {
      desktopCapturer
        .getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })
        .then(
          (sources) => {
            const source = sources.find((s) => s.id.startsWith('screen:')) ?? sources[0];
            if (!source) {
              (cb as (s: Electron.Streams | null) => void)(null);
              return;
            }
            cb({ video: source, audio: 'loopback' });
          },
          () => {
            (cb as (s: Electron.Streams | null) => void)(null);
          },
        );
    });
  }

  private ensureWindow(): Promise<BrowserWindow> {
    if (this.win && !this.win.isDestroyed() && this.ready) return this.ready;
    this.configureSession();

    const win = new BrowserWindow({
      show: false,
      width: 200,
      height: 120,
      skipTaskbar: true,
      focusable: false,
      title: 'MeetingNotes Audio',
      webPreferences: {
        preload: path.join(__dirname, 'capturePreload.js'),
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    this.win = win;
    win.webContents.ipc.on(EVT_CH, (_ev, payload) => this.onEvent(payload));
    win.on('closed', () => {
      if (this.win === win) this.dropWindow();
    });

    this.ready = new Promise<BrowserWindow>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('音频捕获窗口加载超时')), START_TIMEOUT_MS);
      this.markReady = () => {
        clearTimeout(timer);
        this.markReady = null;
        resolve(win);
      };
      win.loadFile(path.join(__dirname, 'capture.html')).catch((err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    return this.ready;
  }

  private dropWindow(): void {
    const win = this.win;
    this.win = null;
    this.ready = null;
    this.markReady = null;
    for (const [id, p] of this.pendingStart) {
      clearTimeout(p.timer);
      p.reject(new Error('音频捕获已停止'));
      this.pendingStart.delete(id);
    }
    this.live.clear();
    if (win && !win.isDestroyed()) win.destroy();
  }

  private scheduleIdle(): void {
    if (this.live.size || this.pendingStart.size || this.idleTimer || !this.win) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.live.size && !this.pendingStart.size) this.dropWindow();
    }, IDLE_CLOSE_MS);
    this.idleTimer.unref?.();
  }

  private cancelIdle(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}

let singleton: ChromiumAudioHost | null = null;
export function getChromiumAudioHost(): ChromiumAudioHost {
  return (singleton ??= new ChromiumAudioHost());
}
export function disposeChromiumAudioHost(): void {
  singleton?.dispose();
  singleton = null;
}
