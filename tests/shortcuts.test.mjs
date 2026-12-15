import test from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadTsModule(relPath) {
  const outFile = path.join(os.tmpdir(), `mn-test-${path.basename(relPath, '.ts')}-${process.pid}.cjs`);
  await esbuild.build({
    entryPoints: [path.join(root, relPath)],
    outfile: outFile,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['electron'],
  });
  const mod = (await import(`file://${outFile}`)).default;
  fs.rmSync(outFile, { force: true });
  return mod;
}

test('DEFAULT_SHORTCUTS uses Alt+Space for toggleRecording and inputToAccelerator parses Alt+Space cleanly', async () => {
  const { DEFAULT_SHORTCUTS, inputToAccelerator, formatShortcutLabel } = await loadTsModule('src/utils/shortcuts.ts');

  assert.equal(DEFAULT_SHORTCUTS.toggleRecording, 'Alt+Space');
  assert.equal(formatShortcutLabel(DEFAULT_SHORTCUTS.toggleRecording, true), '⌥ + Space');
  assert.equal(formatShortcutLabel(DEFAULT_SHORTCUTS.toggleRecording, false), 'Alt + Space');
  assert.equal(
    inputToAccelerator(
      { code: 'Space', key: '\u00A0', ctrlKey: false, shiftKey: false, altKey: true, metaKey: false },
      true,
    ),
    'Alt+Space',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'Space', key: ' ', ctrlKey: false, shiftKey: false, altKey: true, metaKey: false },
      false,
    ),
    'Alt+Space',
  );
});

test('inputToAccelerator maps Ctrl+Shift+Alt+Space accurately on macOS even when key is NBSP', async () => {
  const { inputToAccelerator, formatShortcutLabel } = await loadTsModule('src/utils/shortcuts.ts');

  const accel = inputToAccelerator(
    {
      code: 'Space',
      key: '\u00A0', // macOS Option+Space produces NBSP
      ctrlKey: true,
      shiftKey: true,
      altKey: true,
      metaKey: false,
    },
    true,
  );

  assert.equal(accel, 'Control+Shift+Alt+Space');
  assert.equal(formatShortcutLabel(accel, true), '⌃ + ⇧ + ⌥ + Space');
  assert.equal(formatShortcutLabel(accel, false), 'Ctrl + Shift + Alt + Space');
});

test('inputToAccelerator distinguishes Control vs Command on macOS and Control vs Super on Windows', async () => {
  const { inputToAccelerator } = await loadTsModule('src/utils/shortcuts.ts');

  assert.equal(
    inputToAccelerator(
      { code: 'KeyR', key: 'R', ctrlKey: false, shiftKey: true, altKey: false, metaKey: true },
      true,
    ),
    'Command+Shift+R',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'KeyR', key: 'r', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false },
      true,
    ),
    'Control+Shift+R',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'KeyR', key: '®', ctrlKey: false, shiftKey: false, altKey: true, metaKey: false },
      true,
    ),
    'Alt+R',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'Space', key: 'Process', ctrlKey: true, shiftKey: true, altKey: true, metaKey: false },
      false,
    ),
    'Control+Shift+Alt+Space',
  );
});

test('inputToAccelerator supports Shift+Digit, punctuation, and F1-F24 while rejecting bare typing keys', async () => {
  const { inputToAccelerator } = await loadTsModule('src/utils/shortcuts.ts');

  assert.equal(
    inputToAccelerator(
      { code: 'Digit1', key: '!', ctrlKey: true, shiftKey: true, altKey: false, metaKey: false },
      false,
    ),
    'Control+Shift+1',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'Backslash', key: '\\', ctrlKey: false, shiftKey: false, altKey: false, metaKey: true },
      true,
    ),
    'Command+\\',
  );
  assert.equal(
    inputToAccelerator(
      { code: 'F9', key: 'F9', ctrlKey: false, shiftKey: false, altKey: false, metaKey: false },
      true,
    ),
    'F9',
  );
  // Bare keys and Shift-only typing keys must be rejected
  assert.equal(
    inputToAccelerator(
      { code: 'Space', key: ' ', ctrlKey: false, shiftKey: false, altKey: false, metaKey: false },
      true,
    ),
    null,
  );
  assert.equal(
    inputToAccelerator(
      { code: 'KeyA', key: 'A', ctrlKey: false, shiftKey: true, altKey: false, metaKey: false },
      true,
    ),
    null,
  );
  // Modifier-only press returns null
  assert.equal(
    inputToAccelerator(
      { code: 'ControlLeft', key: 'Control', ctrlKey: true, shiftKey: false, altKey: false, metaKey: false },
      true,
    ),
    null,
  );
});

test('normalizeAcceleratorForCompare detects CommandOrControl equivalence per platform', async () => {
  const { normalizeAcceleratorForCompare } = await loadTsModule('src/utils/shortcuts.ts');

  assert.equal(
    normalizeAcceleratorForCompare('CommandOrControl+Shift+R', true),
    normalizeAcceleratorForCompare('Command+Shift+R', true),
  );
  assert.notEqual(
    normalizeAcceleratorForCompare('CommandOrControl+Shift+R', true),
    normalizeAcceleratorForCompare('Control+Shift+R', true),
  );
  assert.equal(
    normalizeAcceleratorForCompare('CommandOrControl+Shift+R', false),
    normalizeAcceleratorForCompare('Control+Shift+R', false),
  );
});

test('sanitizeAccelerator heals legacy macOS Option+Space NBSP and rejects invalid non-ASCII', async () => {
  const { sanitizeAccelerator } = await loadTsModule('src/utils/shortcuts.ts');

  assert.equal(sanitizeAccelerator('CommandOrControl+Shift+Alt+\u00A0'), 'CommandOrControl+Shift+Alt+Space');
  assert.equal(sanitizeAccelerator('Control+Shift+Alt+ '), 'Control+Shift+Alt+Space');
  assert.equal(sanitizeAccelerator('Alt+®'), '');
  assert.equal(sanitizeAccelerator(''), '');
  assert.equal(sanitizeAccelerator('Control+Shift+Alt+Space'), 'Control+Shift+Alt+Space');
});
