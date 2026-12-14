const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

/**
 * Ad-hoc sign the packaged macOS .app bundle so Apple Silicon macOS launches
 * cleanly after electron-builder renames the executable and updates Info.plist.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  if (!fs.existsSync(appPath)) return;

  // Ensure helper binaries retain executable bits
  for (const rel of [
    'Contents/Resources/apple-speech/meeting-notes-asr',
    'Contents/Resources/macos-audio/meeting-notes-audio',
  ]) {
    const full = path.join(appPath, rel);
    if (fs.existsSync(full)) {
      fs.chmodSync(full, 0o755);
    }
  }

  console.log(`[after-pack] Ad-hoc signing ${appPath}...`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], { stdio: 'inherit' });
  console.log('[after-pack] Ad-hoc signature verified OK');
};
