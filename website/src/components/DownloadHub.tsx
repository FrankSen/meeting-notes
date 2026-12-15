import React, { useState } from 'react';
import { Apple, Archive, CheckCircle2, Download, ExternalLink, Laptop, Sparkles, Terminal } from 'lucide-react';
import { formatBytes, GITHUB_RELEASES_URL, type ReleaseInfo } from '../data/releases';
import type { Lang } from '../data/docs';

interface Props {
  lang: Lang;
  release: ReleaseInfo;
}

export const DownloadHub: React.FC<Props> = ({ lang, release }) => {
  const zh = lang === 'zh';
  // Release notes language switcher defaults to English as requested
  const [releaseLang, setReleaseLang] = useState<'en' | 'zh'>('en');

  const cards = [
    {
      id: 'mac',
      badge: 'Apple Silicon (M1–M4)',
      title: 'macOS (.dmg)',
      desc: zh
        ? '原生 CoreAudio Process Tap 双路采集 + macOS 26+ Apple Speech 本地离线识别，无需虚拟声卡。'
        : 'Native CoreAudio Process Tap dual-channel audio + on-device Apple Speech on macOS 26+.',
      asset: release.macArm64,
      icon: Apple,
      highlight: true,
      tip: zh ? '首次打开如提示未签名，右键「打开」或运行 xattr -cr' : 'First launch: Right-click → Open or run xattr -cr',
    },
    {
      id: 'win-exe',
      badge: 'Windows 10 / 11 (x64)',
      title: zh ? 'Windows 标准安装包 (.exe)' : 'Windows Installer (.exe)',
      desc: zh
        ? 'NSIS 向导安装，内置 Chromium WASAPI Loopback 系统声音回采，支持自定义目录与桌面快捷方式。'
        : 'NSIS installer with built-in WASAPI loopback system audio capture — no virtual cable needed.',
      asset: release.winInstaller,
      icon: Laptop,
      highlight: false,
      tip: zh ? 'SmartScreen 提示时点击「更多信息」→「仍要运行」' : 'SmartScreen: Click "More info" → "Run anyway"',
    },
    {
      id: 'win-zip',
      badge: zh ? 'Windows 绿色版 (x64)' : 'Windows Portable (x64)',
      title: zh ? 'Windows 绿色便携版 (.zip)' : 'Windows Portable (.zip)',
      desc: zh
        ? '免安装解压即运行 MeetingNotes.exe，适合公司受限权限电脑或 U 盘随身携带。'
        : 'Extract and run MeetingNotes.exe directly — ideal for restricted environments.',
      asset: release.winPortable,
      icon: Archive,
      highlight: false,
      tip: zh ? '解压后双击目录内 MeetingNotes.exe 启动' : 'Extract and launch MeetingNotes.exe',
    },
  ];

  const notesList = releaseLang === 'en' ? release.highlightsEn : release.highlightsZh;

  return (
    <section id="download" className="py-24 px-6">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EFEAFE] text-[#5B3FD0] text-xs font-semibold">
            <span>{zh ? '免费开源桌面端' : 'Free & Open-Source Desktop'}</span>
            <span>·</span>
            <span className="font-mono">{release.tag}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1D1D1F]">
            {zh ? '立即下载 ' : 'Download '}
            <span className="font-serif italic font-normal text-[#7C5CFF]">MeetingNotes</span>
          </h2>
          <p className="text-sm sm:text-base text-[#5B5B66]">
            {zh
              ? '同步支持 macOS 与 Windows，直接从 GitHub Releases 高速获取最新稳定安装包，零账号强制登录。'
              : 'Available for macOS and Windows directly from GitHub Releases. No account or subscription required.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className={`surface-card rounded-3xl p-6 flex flex-col justify-between gap-6 transition-transform hover:-translate-y-1 ${
                  card.highlight ? 'ring-2 ring-[#7C5CFF]/30' : ''
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-2xl bg-[#EFEAFE] text-[#5B3FD0] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F5F5FA] text-[#5B5B66]">
                      {card.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-lg font-semibold text-[#1D1D1F]">{card.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5B5B66]">{card.desc}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  <a
                    href={card.asset.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-xs font-semibold transition-all ${
                      card.highlight
                        ? 'bg-[#6D4AE8] hover:bg-[#5B3FD0] text-white shadow-md shadow-[#6D4AE8]/20'
                        : 'bg-[#F3F1FC] hover:bg-[#E7E0FB] text-[#4C34B5]'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {zh ? '立即下载' : 'Download'} ({formatBytes(card.asset.sizeBytes)})
                    </span>
                  </a>

                  <div className="text-[11px] text-[#868694] flex items-start gap-1.5 leading-snug">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{card.tip}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bilingual Release Notes Card (Default: English, toggleable to Chinese) */}
        <div className="surface-card rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/5 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#EFEAFE] text-[#5B3FD0] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-semibold text-[#1D1D1F]">
                  {releaseLang === 'en'
                    ? `Release Notes — MeetingNotes ${release.tag}`
                    : `更新日志 — MeetingNotes ${release.tag}`}
                </h3>
                <p className="text-[11.5px] text-[#868694]">
                  {releaseLang === 'en'
                    ? `Published ${release.publishedAt} · Built-in node:sqlite (zero C++ ABI issues)`
                    : `发布日期 ${release.publishedAt} · 内置 node:sqlite（零 C++ 原生模块兼容风险）`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              <div className="inline-flex p-0.5 rounded-full bg-[#F3F1FC] border border-[#6D4AE8]/15 text-[11.5px] font-medium">
                <button
                  type="button"
                  onClick={() => setReleaseLang('en')}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    releaseLang === 'en'
                      ? 'bg-[#6D4AE8] text-white shadow-sm'
                      : 'text-[#5B5B66] hover:text-[#1D1D1F]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setReleaseLang('zh')}
                  className={`px-3 py-1 rounded-full transition-colors ${
                    releaseLang === 'zh'
                      ? 'bg-[#6D4AE8] text-white shadow-sm'
                      : 'text-[#5B5B66] hover:text-[#1D1D1F]'
                  }`}
                >
                  中文
                </button>
              </div>

              <a
                href={release.releaseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D4AE8] hover:text-[#5B3FD0]"
              >
                <span>GitHub</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {notesList.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-[#FAF9FE] border border-[#6D4AE8]/10 px-4 py-3 space-y-1"
              >
                <div className="text-xs font-semibold text-[#1D1D1F]">{item.title}</div>
                <div className="text-[12px] leading-relaxed text-[#5B5B66]">{item.detail}</div>
              </div>
            ))}
          </div>

          <div className="pt-1 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#6E6E7A]">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-[#6D4AE8] shrink-0" />
              <span>
                {releaseLang === 'en'
                  ? `Latest version: ${release.tag} · Direct downloads from GitHub Releases`
                  : `当前最新版本：${release.tag} · 直连 GitHub Releases 高速下载`}
              </span>
            </div>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[#6D4AE8] hover:text-[#5B3FD0]"
            >
              {releaseLang === 'en' ? 'View all releases' : '查看全部历史版本'}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
