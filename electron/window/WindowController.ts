import {
  app,
  BrowserWindow,
  globalShortcut,
  Menu,
  nativeImage,
  nativeTheme,
  screen,
  Tray,
} from 'electron';
import path from 'node:path';
import { RecordingSessionManager } from '../audio/RecordingSessionManager';
import { MeetingSummaryService } from '../meeting/MeetingSummaryService';
import { SettingsStore, type AppSettings } from '../security/SettingsStore';
import { inputToAccelerator, isModifierKey } from '../../src/utils/shortcuts';

export interface OverlayStatePayload {
  visible: boolean;
  expanded: boolean;
}

export interface ShortcutStatus {
  toggleOverlay: boolean;
  toggleOverlayExpand: boolean;
  toggleRecording: boolean;
  toggleMainWindow: boolean;
}

const PILL_WIDTH = 340;
const PILL_HEIGHT = 60;
const PANEL_WIDTH = 620;
const PANEL_HEIGHT = 440;

/**
 * Generates a crisp 32x32 (2x Retina = 16pt) monochrome/accent tray icon directly
 * as raw BGRA pixels — zero external asset files required on macOS or Windows.
 */
function buildTrayIcon(recording: boolean): Electron.NativeImage {
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      // Outer circular badge
      if (dist <= 13.5 && dist >= 10.2) {
        if (recording) {
          // Rose-red ring when recording (BGRA)
          buf[idx] = 85;
          buf[idx + 1] = 63;
          buf[idx + 2] = 244;
          buf[idx + 3] = 255;
        } else {
          // Lavender ring (#6D4AE8 -> B=232, G=74, R=109)
          buf[idx] = 232;
          buf[idx + 1] = 74;
          buf[idx + 2] = 109;
          buf[idx + 3] = 255;
        }
        continue;
      }

      // Inner vertical soundwave / mic capsule bars
      const inCenterBar = Math.abs(dx) <= 2.1 && Math.abs(dy) <= 6.2;
      const inLeftBar = Math.abs(dx + 5.2) <= 1.5 && Math.abs(dy) <= 3.6;
      const inRightBar = Math.abs(dx - 5.2) <= 1.5 && Math.abs(dy) <= 3.6;

      if (inCenterBar || inLeftBar || inRightBar) {
        if (recording) {
          buf[idx] = 85;
          buf[idx + 1] = 63;
          buf[idx + 2] = 244;
          buf[idx + 3] = 255;
        } else {
          buf[idx] = 232;
          buf[idx + 1] = 74;
          buf[idx + 2] = 109;
          buf[idx + 3] = 255;
        }
      }
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size, scaleFactor: 2 });
}

export class WindowController {
  private static instance: WindowController | null = null;

  private mainWindow: BrowserWindow | null = null;
  private overlayWindow: BrowserWindow | null = null;
  private tray: Tray | null = null;

  private overlayVisible = false;
  private overlayExpanded = false;
  private isQuitting = false;
  private isRecording = false;
  private shortcutCaptureActive = false;
  private posSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private shortcutStatus: ShortcutStatus = {
    toggleOverlay: false,
    toggleOverlayExpand: false,
    toggleRecording: false,
    toggleMainWindow: false,
  };

  public static getInstance(): WindowController {
    if (!WindowController.instance) {
      WindowController.instance = new WindowController();
    }
    return WindowController.instance;
  }

  public init(): void {
    this.createMainWindow();
    this.createOverlayWindow();
    this.createTray();
    this.registerShortcuts();

    const recorder = RecordingSessionManager.getInstance();
    recorder.on('state', (state) => {
      const nowRecording = state.status === 'recording' || state.status === 'paused';
      const justStarted = !this.isRecording && state.status === 'recording';
      this.isRecording = nowRecording;
      this.refreshTray();

      if (justStarted) {
        const settings = SettingsStore.getInstance().getAll();
        if (settings.overlayAutoShowOnRecord) {
          this.showOverlay(settings.overlayAutoExpandOnRecord ?? true);
        } else if (this.overlayVisible && (settings.overlayAutoExpandOnRecord ?? true)) {
          this.setOverlayExpanded(true);
        }
        if (settings.overlayMinimizeMainOnRecord && this.mainWindow && !this.mainWindow.isDestroyed()) {
          this.mainWindow.minimize();
        }
      }
    });

    nativeTheme.on('updated', () => {
      this.broadcast('theme:system-changed', nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
      this.syncMainBackground();
    });
  }

  public markQuitting(): void {
    this.isQuitting = true;
    globalShortcut.unregisterAll();
  }

  public getMainWindow(): BrowserWindow | null {
    return this.mainWindow && !this.mainWindow.isDestroyed() ? this.mainWindow : null;
  }

  public getOverlayState(): OverlayStatePayload {
    return { visible: this.overlayVisible, expanded: this.overlayExpanded };
  }

  public getShortcutStatus(): ShortcutStatus {
    return { ...this.shortcutStatus };
  }

  public setShortcutCaptureMode(active: boolean): void {
    const next = Boolean(active);
    if (this.shortcutCaptureActive === next) return;
    this.shortcutCaptureActive = next;
    if (next) {
      globalShortcut.unregisterAll();
    } else {
      this.registerShortcuts();
    }
  }

  public broadcast(channel: string, payload: unknown): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(channel, payload);
      }
    }
  }

  private resolveIsDark(settings: AppSettings): boolean {
    if (settings.theme === 'dark') return true;
    if (settings.theme === 'light') return false;
    return nativeTheme.shouldUseDarkColors;
  }

  private syncMainBackground(): void {
    const win = this.getMainWindow();
    if (!win) return;
    const isDark = this.resolveIsDark(SettingsStore.getInstance().getAll());
    win.setBackgroundColor(isDark ? '#1E1E21' : '#F2F2F7');
  }

  public createMainWindow(): BrowserWindow {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      return this.mainWindow;
    }

    const settings = SettingsStore.getInstance().getAll();
    const isDark = this.resolveIsDark(settings);
    const isMac = process.platform === 'darwin';

    const win = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 920,
      minHeight: 620,
      title: 'MeetingNotes',
      icon: path.join(__dirname, 'app-icon.png'),
      backgroundColor: isDark ? '#1E1E21' : '#F2F2F7',
      frame: isMac,
      titleBarStyle: isMac ? 'hiddenInset' : undefined,
      trafficLightPosition: isMac ? { x: 16, y: 15 } : undefined,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        sandbox: false,
      },
    });

    if (process.env.NODE_ENV === 'development' && !app.isPackaged) {
      void win.loadURL('http://127.0.0.1:5188');
    } else {
      void win.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    win.on('maximize', () => {
      if (!win.isDestroyed()) win.webContents.send('window:maximized-changed', true);
    });
    win.on('unmaximize', () => {
      if (!win.isDestroyed()) win.webContents.send('window:maximized-changed', false);
    });

    win.webContents.on('before-input-event', (event, input) => {
      if (!this.shortcutCaptureActive) return;
      event.preventDefault();

      if (input.type === 'keyUp') {
        if (!win.isDestroyed()) {
          win.webContents.send('shortcuts:capture-event', {
            type: 'modifiers',
            ctrlKey: input.control,
            shiftKey: input.shift,
            altKey: input.alt,
            metaKey: input.meta,
          });
        }
        return;
      }

      if (input.type !== 'keyDown' || input.isAutoRepeat) return;

      if (input.code === 'Escape' && !input.control && !input.shift && !input.alt && !input.meta) {
        this.setShortcutCaptureMode(false);
        if (!win.isDestroyed()) {
          win.webContents.send('shortcuts:capture-event', { type: 'cancel' });
        }
        return;
      }

      if (isModifierKey(input.code, input.key)) {
        if (!win.isDestroyed()) {
          win.webContents.send('shortcuts:capture-event', {
            type: 'modifiers',
            ctrlKey: input.control,
            shiftKey: input.shift,
            altKey: input.alt,
            metaKey: input.meta,
          });
        }
        return;
      }

      const accel = inputToAccelerator(
        {
          key: input.key,
          code: input.code,
          ctrlKey: input.control,
          shiftKey: input.shift,
          altKey: input.alt,
          metaKey: input.meta,
        },
        process.platform === 'darwin',
      );

      if (!accel) {
        if (!win.isDestroyed()) {
          win.webContents.send('shortcuts:capture-event', { type: 'invalid' });
        }
        return;
      }

      if (!win.isDestroyed()) {
        win.webContents.send('shortcuts:capture-event', { type: 'captured', accelerator: accel });
      }
    });

    win.on('blur', () => {
      if (this.shortcutCaptureActive) {
        this.setShortcutCaptureMode(false);
        if (!win.isDestroyed()) {
          win.webContents.send('shortcuts:capture-event', { type: 'cancel' });
        }
      }
    });

    win.on('close', (e) => {
      if (this.shortcutCaptureActive) {
        this.setShortcutCaptureMode(false);
      }
      if (this.isQuitting) return;
      const cur = SettingsStore.getInstance().getAll();
      if (cur.closeBehavior === 'tray' || this.isRecording) {
        e.preventDefault();
        win.hide();
      }
    });

    win.on('closed', () => {
      if (this.mainWindow === win) this.mainWindow = null;
    });

    this.mainWindow = win;
    return win;
  }

  private getInitialOverlayBounds(expanded: boolean): { x: number; y: number; width: number; height: number } {
    const width = expanded ? PANEL_WIDTH : PILL_WIDTH;
    const height = expanded ? PANEL_HEIGHT : PILL_HEIGHT;
    const primary = screen.getPrimaryDisplay().workArea;
    const saved = SettingsStore.getInstance().getAll().overlayPosition;

    let centerX = saved ? saved.x + PILL_WIDTH / 2 : primary.x + primary.width / 2;
    let y = saved ? saved.y : primary.y + 18;

    const targetDisplay = screen.getDisplayNearestPoint({ x: Math.round(centerX), y: Math.round(y) });
    const area = targetDisplay.workArea;

    let x = Math.round(centerX - width / 2);
    x = Math.max(area.x + 8, Math.min(x, area.x + area.width - width - 8));
    y = Math.max(area.y + 8, Math.min(y, area.y + area.height - height - 8));

    return { x, y, width, height };
  }

  private createOverlayWindow(): BrowserWindow {
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      return this.overlayWindow;
    }

    const settings = SettingsStore.getInstance().getAll();
    const bounds = this.getInitialOverlayBounds(false);

    const win = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: settings.overlayAlwaysOnTop,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        sandbox: false,
      },
    });

    if (process.platform === 'darwin') {
      win.setAlwaysOnTop(settings.overlayAlwaysOnTop, 'floating');
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }

    if (process.env.NODE_ENV === 'development' && !app.isPackaged) {
      void win.loadURL('http://127.0.0.1:5188/?window=overlay');
    } else {
      void win.loadFile(path.join(__dirname, '../dist/index.html'), {
        query: { window: 'overlay' },
      });
    }

    win.on('moved', () => {
      if (win.isDestroyed()) return;
      const b = win.getBounds();
      // Always persist the pill's top-left equivalent so expanding/collapsing stays centered
      const pillX = Math.round(b.x + (b.width - PILL_WIDTH) / 2);
      const pillY = b.y;
      if (this.posSaveTimer) clearTimeout(this.posSaveTimer);
      this.posSaveTimer = setTimeout(() => {
        SettingsStore.getInstance().update({ overlayPosition: { x: pillX, y: pillY } });
      }, 250);
    });

    win.on('close', (e) => {
      if (this.isQuitting) return;
      e.preventDefault();
      this.hideOverlay();
    });

    win.on('closed', () => {
      if (this.overlayWindow === win) this.overlayWindow = null;
    });

    this.overlayWindow = win;
    return win;
  }

  public showMainWindow(openSettings = false): void {
    const win = this.getMainWindow() ?? this.createMainWindow();
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    if (openSettings) {
      win.webContents.send('ui:open-settings');
    }
  }

  public hideMainWindow(): void {
    const win = this.getMainWindow();
    if (win) win.hide();
  }

  public toggleMainWindow(): void {
    const win = this.getMainWindow();
    if (win && win.isVisible() && !win.isMinimized()) {
      win.hide();
    } else {
      this.showMainWindow();
    }
  }

  public minimizeMainWindow(): void {
    const win = this.getMainWindow();
    if (win) win.minimize();
  }

  public toggleMaximizeMainWindow(): void {
    const win = this.getMainWindow();
    if (!win) return;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  }

  public closeMainWindow(): void {
    const win = this.getMainWindow();
    if (win) win.close();
  }

  public isMainMaximized(): boolean {
    return this.getMainWindow()?.isMaximized() ?? false;
  }

  public showOverlay(expanded?: boolean): OverlayStatePayload {
    const win = this.overlayWindow && !this.overlayWindow.isDestroyed()
      ? this.overlayWindow
      : this.createOverlayWindow();

    if (typeof expanded === 'boolean') {
      this.overlayExpanded = expanded;
    }

    this.applyOverlayBounds(win, this.overlayExpanded);
    this.overlayVisible = true;

    if (process.platform === 'darwin') {
      win.showInactive();
    } else {
      win.show();
    }

    this.emitOverlayState();
    this.refreshTray();
    return this.getOverlayState();
  }

  public hideOverlay(): OverlayStatePayload {
    this.overlayVisible = false;
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      this.overlayWindow.hide();
    }
    this.emitOverlayState();
    this.refreshTray();
    return this.getOverlayState();
  }

  public toggleOverlay(): OverlayStatePayload {
    return this.overlayVisible ? this.hideOverlay() : this.showOverlay();
  }

  public setOverlayExpanded(expanded: boolean): OverlayStatePayload {
    this.overlayExpanded = expanded;
    const win = this.overlayWindow && !this.overlayWindow.isDestroyed()
      ? this.overlayWindow
      : this.createOverlayWindow();

    this.applyOverlayBounds(win, expanded);
    if (!this.overlayVisible) {
      this.overlayVisible = true;
      win.show();
    }
    if (expanded) {
      win.focus();
    }

    this.emitOverlayState();
    this.refreshTray();
    return this.getOverlayState();
  }

  public toggleOverlayExpand(): OverlayStatePayload {
    if (!this.overlayVisible) {
      return this.showOverlay(true);
    }
    return this.setOverlayExpanded(!this.overlayExpanded);
  }

  public minimizeToOverlay(): OverlayStatePayload {
    this.hideMainWindow();
    return this.showOverlay(false);
  }

  private applyOverlayBounds(win: BrowserWindow, expanded: boolean): void {
    const current = win.getBounds();
    const targetW = expanded ? PANEL_WIDTH : PILL_WIDTH;
    const targetH = expanded ? PANEL_HEIGHT : PILL_HEIGHT;

    const centerX = current.x + current.width / 2;
    const display = screen.getDisplayNearestPoint({ x: Math.round(centerX), y: Math.round(current.y) });
    const area = display.workArea;

    let x = Math.round(centerX - targetW / 2);
    let y = current.y;
    x = Math.max(area.x + 8, Math.min(x, area.x + area.width - targetW - 8));
    y = Math.max(area.y + 8, Math.min(y, area.y + area.height - targetH - 8));

    win.setBounds({ x, y, width: targetW, height: targetH }, process.platform === 'darwin');
  }

  private emitOverlayState(): void {
    this.broadcast('overlay:state', this.getOverlayState());
  }

  public onSettingsUpdated(next: AppSettings): void {
    this.syncMainBackground();
    if (this.overlayWindow && !this.overlayWindow.isDestroyed()) {
      if (process.platform === 'darwin') {
        this.overlayWindow.setAlwaysOnTop(next.overlayAlwaysOnTop, 'floating');
      } else {
        this.overlayWindow.setAlwaysOnTop(next.overlayAlwaysOnTop);
      }
    }
    this.shortcutCaptureActive = false;
    this.registerShortcuts();
    this.refreshTray();
    this.broadcast('settings:changed', next);
  }

  public registerShortcuts(): ShortcutStatus {
    globalShortcut.unregisterAll();
    const s = SettingsStore.getInstance().getAll().shortcuts;

    const bind = (accelerator: string | undefined, handler: () => void): boolean => {
      if (!accelerator || !accelerator.trim()) return false;
      try {
        return globalShortcut.register(accelerator.trim(), handler);
      } catch {
        return false;
      }
    };

    this.shortcutStatus = {
      toggleOverlay: bind(s.toggleOverlay, () => {
        this.toggleOverlay();
      }),
      toggleOverlayExpand: bind(s.toggleOverlayExpand, () => {
        this.toggleOverlayExpand();
      }),
      toggleRecording: bind(s.toggleRecording, () => {
        void this.toggleRecordingFromSystem();
      }),
      toggleMainWindow: bind(s.toggleMainWindow, () => {
        this.toggleMainWindow();
      }),
    };

    return this.getShortcutStatus();
  }

  private async toggleRecordingFromSystem(): Promise<void> {
    const recorder = RecordingSessionManager.getInstance();
    const cur = recorder.getState();
    try {
      if (cur.status === 'idle') {
        const started = await recorder.start();
        this.broadcast('meetings:updated', started.id);
      } else {
        const finished = await recorder.stop();
        this.broadcast('meetings:updated', finished?.id ?? null);
        if (finished?.id) {
          MeetingSummaryService.getInstance().triggerAutoSummary(finished.id);
        }
      }
    } catch (err) {
      console.warn('[WindowController] Toggle recording failed:', (err as Error)?.message);
    }
  }

  private createTray(): void {
    if (this.tray) return;
    try {
      this.tray = new Tray(buildTrayIcon(false));
      this.tray.setToolTip('MeetingNotes');
      if (process.platform !== 'darwin') {
        this.tray.on('click', () => this.toggleMainWindow());
      }
      this.refreshTray();
    } catch (err) {
      console.warn('[WindowController] Failed to create system tray:', (err as Error)?.message);
    }
  }

  public refreshTray(): void {
    if (!this.tray || this.tray.isDestroyed()) return;
    const settings = SettingsStore.getInstance().getAll();
    const zh = settings.uiLanguage === 'zh';

    this.tray.setImage(buildTrayIcon(this.isRecording));
    this.tray.setToolTip(
      this.isRecording
        ? zh
          ? 'MeetingNotes — 正在录音'
          : 'MeetingNotes — Recording'
        : 'MeetingNotes',
    );

    const menu = Menu.buildFromTemplate([
      {
        label: this.isRecording
          ? zh
            ? '● 正在录音中...'
            : '● Recording...'
          : zh
            ? 'MeetingNotes（本地会议纪要）'
            : 'MeetingNotes (Local)',
        enabled: false,
      },
      { type: 'separator' },
      {
        label: zh ? '显示主窗口' : 'Show Main Window',
        click: () => this.showMainWindow(),
      },
      {
        label: this.overlayVisible
          ? zh
            ? '隐藏悬浮窗'
            : 'Hide Floating Overlay'
          : zh
            ? '显示悬浮窗'
            : 'Show Floating Overlay',
        click: () => this.toggleOverlay(),
      },
      {
        label: this.isRecording
          ? zh
            ? '停止录音'
            : 'Stop Recording'
          : zh
            ? '开始录音'
            : 'Start Recording',
        click: () => {
          void this.toggleRecordingFromSystem();
        },
      },
      { type: 'separator' },
      {
        label: zh ? '设置...' : 'Settings...',
        click: () => this.showMainWindow(true),
      },
      {
        label: zh ? '退出 MeetingNotes' : 'Quit MeetingNotes',
        click: () => {
          this.markQuitting();
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(menu);
  }
}
