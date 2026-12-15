export const GITHUB_OWNER = 'FrankSen';
export const GITHUB_REPO = 'meeting-notes';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;

export interface ReleaseAssetInfo {
  name: string;
  url: string;
  sizeBytes: number;
}

export interface ReleaseInfo {
  tag: string;
  publishedAt: string;
  releaseUrl: string;
  macArm64: ReleaseAssetInfo;
  winInstaller: ReleaseAssetInfo;
  winPortable: ReleaseAssetInfo;
}

export const FALLBACK_RELEASE: ReleaseInfo = {
  tag: 'v1.1.0',
  publishedAt: '2026-12-15',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.1.0`,
  macArm64: {
    name: 'MeetingNotes-1.1.0-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-1.1.0-arm64.dmg`,
    sizeBytes: 135771027,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.1.0-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-Setup-1.1.0-win-x64.exe`,
    sizeBytes: 113449269,
  },
  winPortable: {
    name: 'MeetingNotes-1.1.0-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-1.1.0-win-x64.zip`,
    sizeBytes: 146857239,
  },
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type DetectedOS = 'mac' | 'windows' | 'other';

export function detectUserOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'mac';
  const ua = `${navigator.userAgent} ${navigator.platform || ''}`.toLowerCase();
  if (ua.includes('mac') || ua.includes('darwin')) return 'mac';
  if (ua.includes('win')) return 'windows';
  return 'other';
}

export async function fetchLatestRelease(): Promise<ReleaseInfo> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return FALLBACK_RELEASE;
    const data = (await res.json()) as {
      tag_name?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{ name: string; browser_download_url: string; size: number }>;
    };
    const assets = data.assets || [];
    const findAsset = (re: RegExp, fallback: ReleaseAssetInfo): ReleaseAssetInfo => {
      const hit = assets.find((a) => re.test(a.name));
      return hit
        ? { name: hit.name, url: hit.browser_download_url, sizeBytes: hit.size }
        : fallback;
    };

    return {
      tag: data.tag_name || FALLBACK_RELEASE.tag,
      publishedAt: (data.published_at || FALLBACK_RELEASE.publishedAt).slice(0, 10),
      releaseUrl: data.html_url || FALLBACK_RELEASE.releaseUrl,
      macArm64: findAsset(/\.dmg$/i, FALLBACK_RELEASE.macArm64),
      winInstaller: findAsset(/setup.*\.exe$/i, FALLBACK_RELEASE.winInstaller),
      winPortable: findAsset(/win.*\.zip$/i, FALLBACK_RELEASE.winPortable),
    };
  } catch {
    return FALLBACK_RELEASE;
  }
}
