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
  tag: 'v1.2.1',
  publishedAt: '2026-12-18',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.2.1`,
  macArm64: {
    name: 'MeetingNotes-1.2.1-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.1/MeetingNotes-1.2.1-arm64.dmg`,
    sizeBytes: 136263959,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.2.1-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.1/MeetingNotes-Setup-1.2.1-win-x64.exe`,
    sizeBytes: 113838420,
  },
  winPortable: {
    name: 'MeetingNotes-1.2.1-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.1/MeetingNotes-1.2.1-win-x64.zip`,
    sizeBytes: 147035955,
  },
  highlightsEn: [
    {
      title: 'Auto-Expand Live Transcript Panel When Recording Starts',
      detail: 'Starting a recording via global shortcut (Alt+Space), main window, overlay, or tray now opens the floating live subtitles & quick-note box directly (no extra click on the pill needed; toggleable in Settings → Overlay). Regular overlay toggles stay compact.',
    },
    {
      title: 'Blazing-Fast Single-Pass Summary Pipeline & Streaming AI Copilot',
      detail: 'Includes all v1.2.0 upgrades: 24K long-context single-pass extraction, 3-column workspace with streaming AI Q&A & Cross-Meeting Memory, interactive Mind Map / Viewpoint Tree, Chapters, inline editing, and EN/ZH bilingual translation.',
    },
    {
      title: 'Smart Transcript Paragraphs, Inline Correction & Local Audio Playback',
      detail: 'Auto-merges chopped fragments into readable paragraphs, adds Newest-First sorting, E-key inline correction, C / ⌘⇧C copy shortcuts, batch speaker renaming, and a local WAV speed/seek audio player.',
    },
  ],
  highlightsZh: [
    {
      title: '开始录音时自动展开悬浮语音字幕框（免去手动点胶囊）',
      detail: '按下录音快捷键（Alt+Space）或从任意入口开始录音后，悬浮窗直接展开实时字幕与批注面板，无需再手动点击「待命」胶囊；平常唤出仍保持迷你胶囊，可在「设置 → 悬浮窗」随时关闭。',
    },
    {
      title: '极速单次直出总结 + 三栏流式 AI 会议助手（支持跨会记忆）',
      detail: '完整包含 v1.2.0 核心升级：云端 24K 单次直出与并发分片提速、右侧流式 AI 问答与「跨会记忆」、交互式思维导图 / 观点树、章节时间线、纪要在线编辑与一键中英对照翻译。',
    },
    {
      title: '转写智能分段、最新置顶、原地纠错快捷键与本地音频倍速回放',
      detail: '默认将同一发言人碎片断句智能合并为自然段落，支持「最新在顶 / 从早到晚」、双击或按 E 修改错字、C / ⌘⇧C 快捷复制、发言人一键批量改名与纯本地 WAV 录音跳播播放器。',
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
