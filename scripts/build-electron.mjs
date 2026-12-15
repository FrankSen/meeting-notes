import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: false,
  external: [
    'electron',
    'node:sqlite',
    'ws',
    'bufferutil',
    'utf-8-validate',
  ],
};

async function build() {
  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'electron/main.ts')],
    outfile: path.join(root, 'dist-electron/main.js'),
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'electron/preload.ts')],
    outfile: path.join(root, 'dist-electron/preload.js'),
  });

  await esbuild.build({
    ...common,
    entryPoints: [path.join(root, 'electron/audio/capturePreload.ts')],
    outfile: path.join(root, 'dist-electron/capturePreload.js'),
  });

  fs.copyFileSync(
    path.join(root, 'electron/audio/capture.html'),
    path.join(root, 'dist-electron/capture.html'),
  );

  const appIconSrc = path.join(root, 'build/app-icon-256.png');
  if (fs.existsSync(appIconSrc)) {
    fs.copyFileSync(appIconSrc, path.join(root, 'dist-electron/app-icon.png'));
  }

  console.log('[build-electron] Built main.js, preload.js, capturePreload.js, capture.html, app-icon.png');
}

build().catch((err) => {
  console.error('[build-electron] Failed:', err);
  process.exit(1);
});
