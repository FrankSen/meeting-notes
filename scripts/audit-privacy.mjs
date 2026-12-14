import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const FORBIDDEN_PATTERNS = [
  /natively\.software/i,
  /heynatively\.com/i,
  /workers\.dev/i,
  /googletagmanager/i,
  /posthog/i,
  /api\.axiom\.co/i,
  /dodopayments/i,
  /gumroad/i,
  /fluxionai/i,
  /agentrouter/i,
  /CGEventTap/i,
  /WH_KEYBOARD_LL/i,
  /com\.apple\.corespeechd/i,
];

const SCAN_DIRS = ['electron', 'src', 'native-audio/src', 'native', 'scripts'];
const SKIP_FILES = new Set(['audit-privacy.mjs']);
const violations = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'target' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (!SKIP_FILES.has(entry.name) && /\.(ts|tsx|js|mjs|cjs|rs|swift|json|html|toml)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      const lines = text.split('\n');
      lines.forEach((line, idx) => {
        for (const re of FORBIDDEN_PATTERNS) {
          if (re.test(line)) {
            violations.push(`${path.relative(root, full)}:${idx + 1} matches ${re}`);
          }
        }
      });
    }
  }
}

for (const d of SCAN_DIRS) walk(path.join(root, d));

if (violations.length > 0) {
  console.error('[audit-privacy] FAILED — forbidden references found:');
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}

console.log('[audit-privacy] PASSED — zero telemetry, zero stealth/keylogger, zero third-party SaaS references.');
