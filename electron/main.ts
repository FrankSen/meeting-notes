import { app, nativeImage, protocol } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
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

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mn-audio',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

function registerLocalAudioProtocol(): void {
  const recordingsDir = path.join(app.getPath('userData'), 'recordings');
  protocol.handle('mn-audio', (request) => {
    try {
      const url = new URL(request.url);
      const rawName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
      if (!/^[a-zA-Z0-9_-]+\.wav$/.test(rawName)) {
        return new Response('Forbidden', { status: 403 });
      }
      const fullPath = path.join(recordingsDir, rawName);
      if (!fs.existsSync(fullPath)) {
        return new Response('Not Found', { status: 404 });
      }
      const stat = fs.statSync(fullPath);
      const total = stat.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
          if (start >= total || start > end) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${total}` },
            });
          }
          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(fullPath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': 'audio/wav',
              'Content-Length': String(chunkSize),
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
            },
          });
        }
      }

      const nodeStream = fs.createReadStream(fullPath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(total),
          'Accept-Ranges': 'bytes',
        },
      });
    } catch {
      return new Response('Internal Error', { status: 500 });
    }
  });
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
  registerLocalAudioProtocol();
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
