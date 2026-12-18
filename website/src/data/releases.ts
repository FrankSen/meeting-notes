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
  tag: 'v1.2.0',
  publishedAt: '2026-12-18',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.2.0`,
  macArm64: {
    name: 'MeetingNotes-1.2.0-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.0/MeetingNotes-1.2.0-arm64.dmg`,
    sizeBytes: 136263731,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.2.0-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.0/MeetingNotes-Setup-1.2.0-win-x64.exe`,
    sizeBytes: 113838259,
  },
  winPortable: {
    name: 'MeetingNotes-1.2.0-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.2.0/MeetingNotes-1.2.0-win-x64.zip`,
    sizeBytes: 147035689,
  },
  highlightsEn: [
    {
      title: 'Blazing-Fast Single-Pass Summary Pipeline & Parallel Chunking',
      detail: 'Enabled true 24K long-context single-pass extraction (eliminating redundant serial polish round-trips), bounded parallel chunking for marathon meetings, CJK-aware token estimation, native JSON mode, and Gemini 2.5 fast extraction.',
    },
    {
      title: '3-Column Workspace & Streaming AI Meeting Copilot with Cross-Meeting Memory',
      detail: 'Collapsible meeting list + center workspace + right streaming AI Q&A sidebar with Suggested Questions, one-click Mind Map, Key Insights, Follow-up Brief, SQLite-persisted chat, and Cross-Meeting Memory across past meetings.',
    },
    {
      title: 'Interactive Mind Map / Viewpoint Tree, Chapters Timeline, Inline Editing & Bilingual Translation',
      detail: 'Upgraded to 5 views (Summary, Mind Map / Viewpoint Tree, Chapters, Transcript, Notes), added inline summary editing, clickable action checkboxes, timestamp evidence jumps, and one-click side-by-side EN/ZH translation.',
    },
    {
      title: 'Smart Transcript Paragraphs, Newest-First Sorting, Inline Correction & Local Audio Playback',
      detail: 'Auto-merges chopped same-speaker fragments into readable paragraphs, adds Newest-First sorting (main window + overlay), double-click / E-key inline transcript correction, C / ⌘⇧C copy shortcuts, batch speaker renaming, and a local WAV speed/seek audio player.',
    },
  ],
  highlightsZh: [
    {
      title: '会后推理全链路提速：单次长上下文直出 + 超长会议并发分片',
      detail: '启用云端 24K 单次直出策略并消除冗余二次串行润色，超长会议改用有界并发提炼；修正中文 Token 估算、开启原生 JSON 模式与 Gemini 2.5 极速提取，显著缩短会后等待时间。',
    },
    {
      title: '三栏可折叠布局 + 右侧流式 AI 会议助手（支持跨会记忆）',
      detail: '新增可折叠右侧 AI 问答栏，集成「思维导图 / 关键洞察 / 会后简报」快捷卡、随纪要自动生成的「猜你想问」、流式打字机作答与 SQLite 持久化，并支持开启「跨会记忆」联动检索本机历史会议对比进展。',
    },
    {
      title: '交互式思维导图 / 观点树、章节时间线、纪要在线编辑与一键双语翻译',
      detail: '升级 5 视图导航（纪要 / 思维导图 / 章节 / 转写 / 笔记），支持纪要所见即所得在线编辑、真实可勾选待办、点击时间戳直达原文，以及顶部一键中英双语对照翻译。',
    },
    {
      title: '转写智能合并段落、最新置顶排序、原地纠错快捷键与本地音频倍速回放',
      detail: '默认将同一发言人碎片断句智能合并为自然段落，主界面与悬浮窗同步支持「最新在顶 / 从早到晚」切换、双击或按 E 修改错字、C / ⌘⇧C 快捷复制、发言人一键批量改名，以及纯本地双路 WAV 录音倍速/跳播播放器。',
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
