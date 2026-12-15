import React from 'react';
import { Apple, Archive, CheckCircle2, Download, ExternalLink, Laptop, Terminal } from 'lucide-react';
import { formatBytes, GITHUB_RELEASES_URL, type ReleaseInfo } from '../data/releases';
import type { Lang } from '../data/docs';

interface Props {
  lang: Lang;
  release: ReleaseInfo;
}

export const DownloadHub: React.FC<Props> = ({ lang, release }) => {
  const zh = lang === 'zh';

  const cards = [
    {
      id: 'mac',
      badge: zh ? 'Apple Silicon (M1–M4)' : 'Apple Silicon (M1–M4)',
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
      badge: zh ? 'Windows 10 / 11 (x64)' : 'Windows 10 / 11 (x64)',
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

        {/* All releases & source link strip */}
        <div className="surface-card rounded-2xl px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5B5B66]">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-4 h-4 text-[#6D4AE8] shrink-0" />
            <span>
              {zh
                ? `当前展示版本 ${release.tag}（发布于 ${release.publishedAt}），安装包均内置 node:sqlite 零原生 C++ 崩溃风险。`
                : `Showing ${release.tag} (published ${release.publishedAt}). Zero native C++ SQLite ABI dependencies.`}
            </span>
          </div>
          <a
            href={GITHUB_RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 inline-flex items-center gap-1.5 font-semibold text-[#6D4AE8] hover:text-[#5B3FD0]"
          >
            {zh ? '查看全部历史版本' : 'All GitHub Releases'}
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </section>
  );
};
