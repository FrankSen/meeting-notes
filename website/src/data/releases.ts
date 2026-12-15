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
  tag: 'v1.1.2',
  publishedAt: '2026-12-15',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.1.2`,
  macArm64: {
    name: 'MeetingNotes-1.1.2-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.2/MeetingNotes-1.1.2-arm64.dmg`,
    sizeBytes: 136222648,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.1.2-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.2/MeetingNotes-Setup-1.1.2-win-x64.exe`,
    sizeBytes: 113810763,
  },
  winPortable: {
    name: 'MeetingNotes-1.1.2-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.2/MeetingNotes-1.1.2-win-x64.zip`,
    sizeBytes: 147002416,
  },
  highlightsEn: [
    {
      title: 'Auto-Summarize on Recording Stop & Auto Meeting Title Naming',
      detail: 'Stopping a recording from any entry point (main window, overlay, global shortcut, or tray) automatically generates a summary with your default template and updates the sidebar title.',
    },
    {
      title: 'Inline Meeting Title Editing in Left Sidebar',
      detail: 'Edit any meeting title directly from the left history list via the hover edit button or double-click, with IME-safe Enter confirmation and instant sync with the detail view.',
    },
    {
      title: 'Hardened Summary Pipeline & OpenAI-Compatible Gateway Fixes',
      detail: 'Fixed missing-transcript retry bugs, added automatic retry without temperature for reasoning models, supported array content blocks, raised extraction timeout to 120s, and surfaced clear failure diagnostics.',
    },
  ],
  highlightsZh: [
    {
      title: '录音结束自动按默认模板总结，并自动更新会议主题',
      detail: '无论通过主窗口、悬浮窗、全局快捷键还是系统托盘结束录音，均会自动按默认模板生成结构化纪要，并自动将左侧默认时间戳标题更新为会议主题。',
    },
    {
      title: '左侧会议列表支持直接编辑会议主题',
      detail: '左侧历史记录悬停新增编辑按钮（同时支持双击标题），兼容中文输入法回车选词，修改后实时同步至详情页且不会被后续重跑覆盖。',
    },
    {
      title: '修复会议总结失效与 OpenAI 兼容模型适配加固',
      detail: '彻底修复首轮请求失败后重试漏传原文导致输出「未提供原文」的缺陷；自动兼容拒绝 temperature 参数的推理模型与数组格式响应，延长提炼超时至 120s 并清晰展示真实报错。',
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
