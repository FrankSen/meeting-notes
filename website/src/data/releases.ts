export const GITHUB_OWNER = 'FrankSen';
export const GITHUB_REPO = 'meeting-notes';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;

export interface ReleaseAssetInfo {
  name: string;
  url: string;
  sizeBytes: number;
}

export interface ReleaseHighlight {
  title: string;
  detail: string;
}

export interface ReleaseInfo {
  tag: string;
  publishedAt: string;
  releaseUrl: string;
  macArm64: ReleaseAssetInfo;
  winInstaller: ReleaseAssetInfo;
  winPortable: ReleaseAssetInfo;
  highlightsEn: ReleaseHighlight[];
  highlightsZh: ReleaseHighlight[];
}

export const FALLBACK_RELEASE: ReleaseInfo = {
  tag: 'v1.1.1',
  publishedAt: '2026-12-15',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.1.1`,
  macArm64: {
    name: 'MeetingNotes-1.1.1-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.1/MeetingNotes-1.1.1-arm64.dmg`,
    sizeBytes: 136218213,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.1.1-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.1/MeetingNotes-Setup-1.1.1-win-x64.exe`,
    sizeBytes: 113808017,
  },
  winPortable: {
    name: 'MeetingNotes-1.1.1-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.1/MeetingNotes-1.1.1-win-x64.zip`,
    sizeBytes: 146998689,
  },
  highlightsEn: [
    {
      title: 'Reliable Custom Global Shortcut Capture (macOS & Windows)',
      detail: 'Captures physical key codes via main-process input interception while temporarily pausing active shortcuts, fixing Option/Alt+Space non-breaking space (\\u00A0), IME, and Control vs Command key issues.',
    },
    {
      title: 'New Default Start / Stop Recording Shortcut: Alt + Space',
      detail: 'Updated the default recording toggle shortcut to Option + Space (macOS) / Alt + Space (Windows), with live modifier preview, conflict detection, and one-click clear/reset in Settings → Keybinds.',
    },
    {
      title: 'Floating Overlay Shortcut Display & Automated Unit Tests',
      detail: 'Unified shortcut formatting across Settings and the floating overlay footer, backed by automated shortcut parsing and legacy-config self-healing tests.',
    },
  ],
  highlightsZh: [
    {
      title: '修复全局快捷键自定义录制（macOS & Windows 全兼容）',
      detail: '改用主进程物理键码（code）捕获并自动暂停已有全局热键，彻底修复 Option/Alt + 空格产生非 ASCII 字符、中文输入法干扰及 Control / Command 混淆问题。',
    },
    {
      title: '默认开始/停止录音快捷键更新为 Alt + 空格',
      detail: '录音启停默认快捷键调整为 ⌥ + Space（macOS）/ Alt + Space（Windows），并新增修饰键实时预览、冲突提示与单条清除功能。',
    },
    {
      title: '悬浮窗快捷键展示同步与自动化单元测试',
      detail: '统一设置页与悬浮窗底部快捷键格式化展示，并补充快捷键解析与旧配置自愈自动化测试。',
    },
  ],
};

function compareSemverTag(a: string, b: string): number {
  const parse = (s: string) =>
    s
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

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
      cache: 'no-cache',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return FALLBACK_RELEASE;
    const data = (await res.json()) as {
      tag_name?: string;
      published_at?: string;
      html_url?: string;
      assets?: Array<{ name: string; browser_download_url: string; size: number }>;
    };
    const fetchedTag = data.tag_name || FALLBACK_RELEASE.tag;
    // Never downgrade below the bundled release version if an upstream CDN returns a stale release
    if (compareSemverTag(fetchedTag, FALLBACK_RELEASE.tag) < 0) {
      return FALLBACK_RELEASE;
    }

    const assets = data.assets || [];
    const findAsset = (re: RegExp, fallback: ReleaseAssetInfo): ReleaseAssetInfo => {
      const hit = assets.find((a) => re.test(a.name));
      return hit
        ? { name: hit.name, url: hit.browser_download_url, sizeBytes: hit.size }
        : fallback;
    };

    return {
      ...FALLBACK_RELEASE,
      tag: fetchedTag,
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
