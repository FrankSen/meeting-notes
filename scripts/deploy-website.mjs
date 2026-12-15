import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const skipBuild = args.includes('--skip-build');

function run(cmd, cmdArgs, cwd = root) {
  return execFileSync(cmd, cmdArgs, { cwd, stdio: 'inherit' });
}

function capture(cmd, cmdArgs, cwd = root) {
  return execFileSync(cmd, cmdArgs, { cwd, encoding: 'utf8' }).trim();
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// 1. Build website unless --skip-build
if (!skipBuild) {
  console.log('[website:deploy] Building website...');
  run('npm', ['--prefix', 'website', 'run', 'build'], root);
}

const distDir = path.join(root, 'website', 'dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  throw new Error(`[website:deploy] Missing built website at ${distDir}. Run npm run website:build first.`);
}

// 2. Resolve origin remote URL (prefer SSH remote configured on origin)
const remoteUrl = capture('git', ['remote', 'get-url', 'origin'], root);
const authorName = capture('git', ['config', 'user.name'], root) || 'FrankSen';
const authorEmail = capture('git', ['config', 'user.email'], root);

if (!authorEmail) {
  throw new Error(
    '[website:deploy] Git user.email is not configured in this repository. Configure your personal GitHub identity first.',
  );
}

if (!remoteUrl.startsWith('git@') && !remoteUrl.startsWith('ssh://')) {
  console.warn(
    `[website:deploy] Note: origin is not SSH (${remoteUrl}). Recommended standard: git@github.com:FrankSen/meeting-notes.git`,
  );
}

if (dryRun) {
  console.log(`[website:deploy] (DRY RUN) Would deploy ${distDir} -> ${remoteUrl} (branch: gh-pages)`);
  console.log(`[website:deploy] (DRY RUN) Author: ${authorName} <${authorEmail}>, version: v${pkg.version}`);
  process.exit(0);
}

// 3. Stage website/dist into an isolated temp repo and force-push orphan gh-pages branch
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meeting-notes-pages-'));
try {
  fs.cpSync(distDir, tmpDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, '.nojekyll'), '', 'utf8');

  run('git', ['init', '-b', 'gh-pages'], tmpDir);
  run('git', ['config', 'user.name', authorName], tmpDir);
  if (authorEmail) run('git', ['config', 'user.email', authorEmail], tmpDir);
  run('git', ['add', '-A'], tmpDir);
  run('git', ['commit', '-m', `deploy: official website (v${pkg.version})`], tmpDir);
  run('git', ['remote', 'add', 'origin', remoteUrl], tmpDir);
  run('git', ['push', '--force', 'origin', 'gh-pages'], tmpDir);

  console.log(`[website:deploy] Deployed v${pkg.version} to gh-pages via ${remoteUrl}`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
