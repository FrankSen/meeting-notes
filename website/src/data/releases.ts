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
  tag: 'v1.1.0',
  publishedAt: '2026-12-15',
  releaseUrl: `${GITHUB_RELEASES_URL}/tag/v1.1.0`,
  macArm64: {
    name: 'MeetingNotes-1.1.0-arm64.dmg',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-1.1.0-arm64.dmg`,
    sizeBytes: 136365716,
  },
  winInstaller: {
    name: 'MeetingNotes-Setup-1.1.0-win-x64.exe',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-Setup-1.1.0-win-x64.exe`,
    sizeBytes: 113474758,
  },
  winPortable: {
    name: 'MeetingNotes-1.1.0-win-x64.zip',
    url: `${GITHUB_RELEASES_URL}/download/v1.1.0/MeetingNotes-1.1.0-win-x64.zip`,
    sizeBytes: 146885164,
  },
  highlightsEn: [
    {
      title: 'Refined Lavender UI, Light/Dark Themes & Bilingual Interface',
      detail: 'Default light Lavender palette with Light / Dark / System switching and instant English & Simplified Chinese UI toggle.',
    },
    {
      title: 'Unified 6-Tab Settings & Live Diagnostics',
      detail: 'General, AI Providers, Audio, Overlay, Keybinds, and About — featuring a live microphone meter and real STT/LLM connection tests.',
    },
    {
      title: 'Floating Overlay Pill, Live Notes & Instant Hide',
      detail: 'Draggable glass pill with expandable live dual-channel transcript, timestamped quick-note input, global Hide shortcut, and system tray.',
    },
    {
      title: 'Custom / FunASR (HTTP) & Transparent STT Request URLs',
      detail: 'Displays effective request URLs for every STT provider with custom URL overrides and dedicated OpenAI-compatible FunASR (/v1/audio/transcriptions) support.',
    },
    {
      title: '27 Localized Chinese Meeting Templates & Official Website',
      detail: 'Full Chinese meeting templates and structured V3 summary output, plus an official download & configuration docs website.',
    },
  ],
  highlightsZh: [
    {
      title: '全新 Lavender 视觉风格、浅/深色外观与中英双语界面',
      detail: '默认浅色薰衣草主题，支持浅色 / 深色 / 跟随系统切换与简体中文 / English 实时切换。',
    },
    {
      title: '6 栏统一设置结构与实时连通性检测',
      detail: '通用、AI 提供商、音频与语音、悬浮窗、快捷键、关于，内置实时麦克风音量条与 STT / LLM 真实连接测试。',
    },
    {
      title: '悬浮胶囊、实时字幕/批注输入与一键隐藏',
      detail: '顶部可拖拽毛玻璃悬浮条，展开查看双路实时字幕并回车添加时间戳批注，支持全局快捷键一键隐藏与系统托盘常驻。',
    },
    {
      title: '自定义 / FunASR (HTTP) 与透明请求地址展示',
      detail: '展示每个语音引擎的实际请求地址并支持自定义覆盖，新增 OpenAI 兼容 FunASR（/v1/audio/transcriptions）独立接入。',
    },
    {
      title: '27 套全中文会议模板与官方网站上线',
      detail: '内置 27 套全中文结构化会议纪要模板，并同步上线支持自动平台检测下载与配置文档的官方网站。',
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
