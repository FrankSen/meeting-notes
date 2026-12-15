import { app, nativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { CredentialsStore } from './security/CredentialsStore';
import { SettingsStore } from './security/SettingsStore';
import { MeetingDatabase } from './db/MeetingDatabase';
import { RecordingSessionManager } from './audio/RecordingSessionManager';
import { disposeChromiumAudioHost } from './audio/ChromiumAudioHost';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { WindowController } from './window/WindowController';

app.setName('MeetingNotes');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.local.meetingnotes');
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    const dockIconPath = path.join(__dirname, 'app-icon.png');
    if (fs.existsSync(dockIconPath)) {
      const icon = nativeImage.createFromPath(dockIconPath);
      if (!icon.isEmpty()) app.dock?.setIcon(icon);
    }
  }

  CredentialsStore.getInstance().init();
  SettingsStore.getInstance().init();
  MeetingDatabase.getInstance().init(app.getPath('userData'));
  registerIpcHandlers();
  WindowController.getInstance().init();

  app.on('activate', () => {
    WindowController.getInstance().showMainWindow();
  });
});

app.on('before-quit', async () => {
  WindowController.getInstance().markQuitting();
  try {
    await RecordingSessionManager.getInstance().stop();
  } catch { /* ignore */ }
  disposeChromiumAudioHost();
  MeetingDatabase.getInstance().close();
});

app.on('window-all-closed', () => {
  // Keep alive in system tray unless user explicitly quits
  if (process.platform !== 'darwin' && SettingsStore.getInstance().getAll().closeBehavior === 'quit') {
    app.quit();
  }
});
