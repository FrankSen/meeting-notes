import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const targetArg = args.find((a) => !a.startsWith('-'));

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(root, relPath), 'utf8'));
}

function writeJson(relPath, data) {
  if (dryRun) return;
  fs.writeFileSync(path.join(root, relPath), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function computeNextVersion(current, spec) {
  const m = current.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) throw new Error(`Invalid current version in package.json: ${current}`);
  let [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];

  if (spec === 'sync-sizes') return current;
  if (spec === 'patch') return `${major}.${minor}.${patch + 1}`;
  if (spec === 'minor') return `${major}.${minor + 1}.0`;
  if (spec === 'major') return `${major + 1}.0.0`;
  if (/^\d+\.\d+\.\d+$/.test(spec)) return spec;
  throw new Error(
    `Invalid version argument "${spec}". Use patch | minor | major | sync-sizes | X.Y.Z`,
  );
}

function formatToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function statIfExists(filePath) {
  try {
    return fs.existsSync(filePath) ? fs.statSync(filePath).size : null;
  } catch {
    return null;
  }
}

function updatePackageLock(relPath, nextVersion) {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) return false;
  const lock = JSON.parse(fs.readFileSync(full, 'utf8'));
  lock.version = nextVersion;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = nextVersion;
  }
  writeJson(relPath, lock);
  return true;
}

function updateWebsiteReleasesTs(nextVersion, syncSizesOnly) {
  const relPath = 'website/src/data/releases.ts';
  const full = path.join(root, relPath);
  let text = fs.readFileSync(full, 'utf8');

  if (!syncSizesOnly) {
    const today = formatToday();
    text = text
      .replace(/tag:\s*'v\d+\.\d+\.\d+'/, `tag: 'v${nextVersion}'`)
      .replace(/publishedAt:\s*'\d{4}-\d{2}-\d{2}'/, `publishedAt: '${today}'`)
      .replace(
        /releaseUrl:\s*`\$\{GITHUB_RELEASES_URL\}\/tag\/v\d+\.\d+\.\d+`/,
        `releaseUrl: \`\${GITHUB_RELEASES_URL}/tag/v${nextVersion}\``,
      )
      .replace(
        /name:\s*'MeetingNotes-\d+\.\d+\.\d+-arm64\.dmg'/,
        `name: 'MeetingNotes-${nextVersion}-arm64.dmg'`,
      )
      .replace(
        /url:\s*`\$\{GITHUB_RELEASES_URL\}\/download\/v\d+\.\d+\.\d+\/MeetingNotes-\d+\.\d+\.\d+-arm64\.dmg`/,
        `url: \`\${GITHUB_RELEASES_URL}/download/v${nextVersion}/MeetingNotes-${nextVersion}-arm64.dmg\``,
      )
      .replace(
        /name:\s*'MeetingNotes-Setup-\d+\.\d+\.\d+-win-x64\.exe'/,
        `name: 'MeetingNotes-Setup-${nextVersion}-win-x64.exe'`,
      )
      .replace(
        /url:\s*`\$\{GITHUB_RELEASES_URL\}\/download\/v\d+\.\d+\.\d+\/MeetingNotes-Setup-\d+\.\d+\.\d+-win-x64\.exe`/,
        `url: \`\${GITHUB_RELEASES_URL}/download/v${nextVersion}/MeetingNotes-Setup-${nextVersion}-win-x64.exe\``,
      )
      .replace(
        /name:\s*'MeetingNotes-\d+\.\d+\.\d+-win-x64\.zip'/,
        `name: 'MeetingNotes-${nextVersion}-win-x64.zip'`,
      )
      .replace(
        /url:\s*`\$\{GITHUB_RELEASES_URL\}\/download\/v\d+\.\d+\.\d+\/MeetingNotes-\d+\.\d+\.\d+-win-x64\.zip`/,
        `url: \`\${GITHUB_RELEASES_URL}/download/v${nextVersion}/MeetingNotes-${nextVersion}-win-x64.zip\``,
      );
  }

  // Sync real file sizes from release/ if packaged installers exist on disk
  const sizeChecks = [
    ['macArm64', path.join(root, 'release', `MeetingNotes-${nextVersion}-arm64.dmg`)],
    ['winInstaller', path.join(root, 'release', `MeetingNotes-Setup-${nextVersion}-win-x64.exe`)],
    ['winPortable', path.join(root, 'release', `MeetingNotes-${nextVersion}-win-x64.zip`)],
  ];

  const syncedSizes = {};
  for (const [key, file] of sizeChecks) {
    const bytes = statIfExists(file);
    if (bytes) {
      const re = new RegExp(`(${key}:\\s*\\{[\\s\\S]*?sizeBytes:\\s*)\\d+`, 'm');
      text = text.replace(re, `$1${bytes}`);
      syncedSizes[key] = bytes;
    }
  }

  if (!dryRun) {
    fs.writeFileSync(full, text, 'utf8');
  }
  return syncedSizes;
}

if (!targetArg) {
  console.error(
    'Usage: npm run version:bump -- <patch|minor|major|sync-sizes|X.Y.Z> [--dry-run]',
  );
  process.exit(1);
}

const rootPkg = readJson('package.json');
const currentVersion = rootPkg.version;
const nextVersion = computeNextVersion(currentVersion, targetArg);
const syncSizesOnly = targetArg === 'sync-sizes';

const touched = [];

if (!syncSizesOnly) {
  rootPkg.version = nextVersion;
  writeJson('package.json', rootPkg);
  touched.push('package.json');

  if (updatePackageLock('package-lock.json', nextVersion)) {
    touched.push('package-lock.json');
  }

  const webPkg = readJson('website/package.json');
  webPkg.version = nextVersion;
  writeJson('website/package.json', webPkg);
  touched.push('website/package.json');

  if (updatePackageLock('website/package-lock.json', nextVersion)) {
    touched.push('website/package-lock.json');
  }
}

const syncedSizes = updateWebsiteReleasesTs(nextVersion, syncSizesOnly);
touched.push('website/src/data/releases.ts');

console.log(
  `[version:bump]${dryRun ? ' (DRY RUN)' : ''} ${currentVersion} -> ${nextVersion}`,
);
console.log('[version:bump] Files:', touched.join(', '));
if (Object.keys(syncedSizes).length > 0) {
  console.log('[version:bump] Synced release asset sizes (bytes):', syncedSizes);
}
if (!syncSizesOnly) {
  console.log(
    '[version:bump] Reminder: update highlightsEn/highlightsZh in website/src/data/releases.ts for the new version before releasing.',
  );
}
