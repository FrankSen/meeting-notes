import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (process.platform !== 'darwin') {
  console.log('[build-macos-audio] Skipping on non-macOS platform.');
  process.exit(0);
}

const source = path.join(root, 'native', 'macos-audio', 'main.swift');
const outDir = path.join(root, 'resources', 'macos-audio');
const output = path.join(outDir, 'meeting-notes-audio');
fs.mkdirSync(outDir, { recursive: true });

const sdkPath = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-path'], { encoding: 'utf8' }).trim();
const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
const target = `${arch}-apple-macosx14.2`;

console.log(`[build-macos-audio] Compiling ${source} (${target})...`);
execFileSync(
  'xcrun',
  [
    '--sdk', 'macosx',
    'swiftc', '-O', '-parse-as-library',
    '-sdk', sdkPath,
    '-target', target,
    '-framework', 'AVFoundation',
    '-framework', 'CoreAudio',
    '-framework', 'AudioToolbox',
    source,
    '-o', output,
  ],
  { stdio: 'inherit' },
);
fs.chmodSync(output, 0o755);
execFileSync('codesign', ['--force', '--sign', '-', output], { stdio: 'inherit' });
console.log(`[build-macos-audio] Built ${output}`);
