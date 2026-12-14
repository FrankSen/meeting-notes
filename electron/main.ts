import { app, BrowserWindow } from 'electron';
import path from 'node:path';
import { CredentialsStore } from './security/CredentialsStore';
import { SettingsStore } from './security/SettingsStore';
import { MeetingDatabase } from './db/MeetingDatabase';
import { RecordingSessionManager } from './audio/RecordingSessionManager';
import { disposeChromiumAudioHost } from './audio/ChromiumAudioHost';
import { registerIpcHandlers } from './ipc/registerHandlers';

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    title: 'MeetingNotes',
    backgroundColor: '#020617',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 16, y: 16 } : undefined,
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

  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  return win;
}

app.whenReady().then(() => {
  CredentialsStore.getInstance().init();
  SettingsStore.getInstance().init();
  MeetingDatabase.getInstance().init(app.getPath('userData'));
  registerIpcHandlers();

  mainWindow = createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('before-quit', async () => {
  try {
    await RecordingSessionManager.getInstance().stop();
  } catch { /* ignore */ }
  disposeChromiumAudioHost();
  MeetingDatabase.getInstance().close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
