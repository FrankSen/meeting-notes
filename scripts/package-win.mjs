import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// Use a clean Windows-only config (no macOS electronDist, no macOS Swift helpers)
const winConfigPath = path.join(root, 'release', 'electron-builder.win.json');
fs.mkdirSync(path.dirname(winConfigPath), { recursive: true });

const winConfig = {
  appId: 'com.local.meetingnotes',
  productName: 'MeetingNotes',
  npmRebuild: false,
  directories: { output: 'release' },
  files: [
    'dist',
    'dist-electron',
    'package.json',
    'node_modules',
    '!**/*.map',
    '!**/node_modules/electron/**',
    '!**/node_modules/better-sqlite3/**',
  ],
  extraResources: [],
  electronDownload: {
    mirror: process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/',
  },
  win: {
    icon: 'build/icon.ico',
    signExecutable: false,
    executableName: 'MeetingNotes',
    target: [
      { target: 'nsis', arch: ['x64'] },
      { target: 'zip', arch: ['x64'] },
    ],
    artifactName: '${productName}-${version}-win-${arch}.${ext}',
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: false,
    installerIcon: 'build/icon.ico',
    uninstallerIcon: 'build/icon.ico',
    installerHeaderIcon: 'build/icon.ico',
    artifactName: '${productName}-Setup-${version}-win-${arch}.${ext}',
  },
};

fs.writeFileSync(winConfigPath, JSON.stringify(winConfig, null, 2), 'utf8');

console.log('[package-win] Building Windows x64 installer (.exe) and portable (.zip)...');
execFileSync(
  path.join(root, 'node_modules', '.bin', 'electron-builder'),
  ['--win', '--x64', '--config', winConfigPath],
  {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_MIRROR: process.env.ELECTRON_MIRROR || 'https://npmmirror.com/mirrors/electron/',
      ELECTRON_BUILDER_BINARIES_MIRROR:
        process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||
        'https://npmmirror.com/mirrors/electron-builder-binaries/',
    },
  },
);

const setupExe = path.join(root, 'release', `MeetingNotes-Setup-${pkg.version}-win-x64.exe`);
const zipPkg = path.join(root, 'release', `MeetingNotes-${pkg.version}-win-x64.zip`);

for (const f of [setupExe, zipPkg]) {
  if (fs.existsSync(f)) {
    const mb = (fs.statSync(f).size / (1024 * 1024)).toFixed(1);
    console.log(`[package-win] Ready: ${f} (${mb} MB)`);
  }
}
