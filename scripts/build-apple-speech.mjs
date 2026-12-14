import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELPER_NAME = 'meeting-notes-asr';

if (process.platform !== 'darwin') {
  console.log('[build-apple-speech] Skipping: Apple Speech is macOS-only.');
  process.exit(0);
}

const source = path.join(root, 'native', 'apple-speech', 'main.swift');
const outDir = path.join(root, 'resources', 'apple-speech');
const output = path.join(outDir, HELPER_NAME);
fs.mkdirSync(outDir, { recursive: true });

const sdkPath = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-path'], { encoding: 'utf8' }).trim();
const sdkVersion = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-version'], { encoding: 'utf8' }).trim();
const sdkMajor = Number.parseInt(sdkVersion, 10);

if (!Number.isFinite(sdkMajor) || sdkMajor < 26) {
  console.warn(`[build-apple-speech] macOS SDK ${sdkVersion} < 26; skipping Apple Speech helper build.`);
  process.exit(0);
}

const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
const target = `${arch}-apple-macosx26.0`;
console.log(`[build-apple-speech] Compiling ${source} (${target}, SDK ${sdkVersion})...`);

execFileSync(
  'xcrun',
  ['--sdk', 'macosx', 'swiftc', '-O', '-parse-as-library', '-sdk', sdkPath, '-target', target, source, '-o', output],
  { stdio: 'inherit' },
);
fs.chmodSync(output, 0o755);
execFileSync('codesign', ['--force', '--sign', '-', output], { stdio: 'inherit' });
console.log(`[build-apple-speech] Built ${output}`);
