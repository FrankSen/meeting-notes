import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
const appDir = path.join(root, 'release', `mac-${arch}`);
const appBundle = path.join(appDir, 'MeetingNotes.app');
const dmgOut = path.join(root, 'release', `MeetingNotes-${pkg.version}-${arch}.dmg`);

// 1. Pack .app directory with electron-builder (runs scripts/after-pack.cjs for ad-hoc codesign)
console.log('[package-mac] Packing MeetingNotes.app with electron-builder --dir...');
execFileSync(
  path.join(root, 'node_modules', '.bin', 'electron-builder'),
  ['--mac', `--${arch}`, '--dir'],
  { cwd: root, stdio: 'inherit' },
);

if (!fs.existsSync(appBundle)) {
  throw new Error(`[package-mac] Expected app bundle not found: ${appBundle}`);
}

// 2. Verify bundled native assets inside MeetingNotes.app
const requiredAssets = [
  'Contents/Resources/apple-speech/meeting-notes-asr',
  'Contents/Resources/macos-audio/meeting-notes-audio',
  'Contents/Resources/app.asar',
];
for (const rel of requiredAssets) {
  const full = path.join(appBundle, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`[package-mac] Missing packaged asset: ${rel}`);
  }
}
console.log('[package-mac] Verified all packaged native assets inside MeetingNotes.app');

// 3. Create drag-to-Applications DMG using macOS native hdiutil
const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeting-notes-dmg-'));
try {
  // Use ditto so symlinks, xattrs, and code signatures are preserved verbatim
  execFileSync('ditto', [appBundle, path.join(stageDir, 'MeetingNotes.app')], { stdio: 'inherit' });
  fs.symlinkSync('/Applications', path.join(stageDir, 'Applications'));

  if (fs.existsSync(dmgOut)) fs.unlinkSync(dmgOut);
  console.log(`[package-mac] Creating DMG -> ${dmgOut}`);
  execFileSync(
    'hdiutil',
    ['create', '-volname', 'MeetingNotes', '-srcfolder', stageDir, '-ov', '-format', 'UDZO', dmgOut],
    { stdio: 'inherit' },
  );
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}

const sizeMb = (fs.statSync(dmgOut).size / (1024 * 1024)).toFixed(1);
console.log(`[package-mac] Done! DMG ready: ${dmgOut} (${sizeMb} MB)`);
