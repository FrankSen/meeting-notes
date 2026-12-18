import React, { useEffect, useState } from 'react';
import {
  Apple,
  ArrowDownToLine,
  BookOpen,
  Cpu,
  Github,
  Globe,
  Laptop,
  Layers,
  Lock,
  Mic,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AlpineBackdrop } from './components/AlpineBackdrop';
import { BrandLogoMark, HeroOverlayDemo } from './components/HeroOverlayDemo';
import { DownloadHub } from './components/DownloadHub';
import { DocsSection } from './components/DocsSection';
import { SideProgressNav } from './components/SideProgressNav';
import {
  detectUserOS,
  FALLBACK_RELEASE,
  fetchLatestRelease,
  GITHUB_REPO_URL,
  type ReleaseInfo,
} from './data/releases';
import type { Lang } from './data/docs';

export default function App() {
  const [lang, setLang] = useState<Lang>('zh');
  const [release, setRelease] = useState<ReleaseInfo>(FALLBACK_RELEASE);
  const userOS = detectUserOS();
  const zh = lang === 'zh';

  useEffect(() => {
    void fetchLatestRelease().then(setRelease);
  }, []);

  const primaryDownload =
    userOS === 'windows'
      ? {
          label: zh ? '下载 Windows 版' : 'Get for Windows',
          url: release.winInstaller.url,
          Icon: Laptop,
        }
      : {
          label: zh ? '下载 macOS 版' : 'Get for Mac',
          url: release.macArm64.url,
          Icon: Apple,
        };

  const features = [
    {
      icon: Mic,
      title: zh ? '无驱动双路采集 + 本地倍速回放' : 'Driverless Dual-Channel Audio & Local Playback',
      desc: zh
        ? 'macOS 原生 CoreAudio Process Tap，Windows 内置 WASAPI Loopback，自动分离「我 / 对方」、支持智能合并自然段落与纯本地 WAV 录音点击跳播。'
        : 'Native CoreAudio Process Tap on macOS and WASAPI Loopback on Windows with smart paragraph merging, echo suppression, and seekable local WAV playback.',
    },
    {
      icon: Sparkles,
      title: zh ? '极速单次直出纪要 + 思维导图 / 章节' : 'Fast Single-Pass Notes, Mind Map & Chapters',
      desc: zh
        ? '24K 单次长上下文直出与并发分片大幅提速；27 套中文模板，内置可缩放思维导图 / 观点树、章节时间线、纪要在线编辑与一键中英对照翻译。'
        : 'Long-context single-pass extraction and parallel chunking with 27 templates, interactive Mind Map / Viewpoint Tree, Chapters timeline, inline editing, and bilingual translation.',
    },
    {
      icon: Cpu,
      title: zh ? '流式 AI 会议助手 & 跨会记忆问答' : 'Streaming AI Copilot & Cross-Meeting Memory',
      desc: zh
        ? '三栏可折叠工作台内置右侧 AI 问答栏：自动生成「猜你想问」、一键思维导图 / 关键洞察 / 会后简报，并可联动本机历史会议跨会对比追问。'
        : 'Right-hand streaming AI sidebar with Suggested Questions, Mind Map, Key Insights, Follow-up Brief, clickable timestamp citations, and cross-meeting local memory.',
    },
    {
      icon: Layers,
      title: zh ? '悬浮胶囊 + 转写纠错与最新置顶' : 'Floating Pill, Newest-First & Inline Editing',
      desc: zh
        ? '毛玻璃悬浮胶囊支持实时字幕与时间戳批注；主界面与悬浮窗均支持「最新在顶 / 从早到晚」、双击或按 E 原地改错字、C / ⌘⇧C 快捷复制与发言人批量改名。'
        : 'Draggable translucent pill with live subtitles and quick notes; main window & overlay support Newest-First order, E-key inline transcript correction, and batch speaker renaming.',
    },
    {
      icon: ShieldCheck,
      title: zh ? '多语音引擎 + 纯本地零遥测' : 'Flexible STT & Zero-Telemetry Local Privacy',
      desc: zh
        ? '支持 Apple Speech 离线、自建 FunASR (HTTP)、Qwen / Whisper / Deepgram；数据全存本机 node:sqlite + FTS5，密钥系统钥匙串加密，零埋点。'
        : 'Supports Apple Speech, self-hosted FunASR, Qwen, Whisper, Groq, and Deepgram. Local node:sqlite FTS5 storage, OS-encrypted keys, and zero telemetry.',
    },
    {
      icon: Lock,
      title: zh ? '中英双语 & 浅/深色薰衣草外观' : 'Bilingual & Light/Dark Lavender Themes',
      desc: zh
        ? '精致薰衣草浅色 / 深色 / 跟随系统三态切换，完整简体中文与 English 实时切换，支持 Markdown / PDF / TXT / JSON 一键导出。'
        : 'Refined Lavender Light, Dark, and System themes with instant English / Chinese switching and one-click Markdown, PDF, TXT, and JSON export.',
    },
  ];

  const PrimaryIcon = primaryDownload.Icon;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7FC] text-[#1D1D1F]">
      {/* Translucent Floating Navigation Bar (matching reference top bar) */}
      <SideProgressNav lang={lang} />
      <header className="fixed top-0 inset-x-0 z-40 h-16 backdrop-blur-md bg-[#F8F7FC]/65 border-b border-white/50">
        <div className="max-w-[1320px] mx-auto h-full px-6 sm:px-10 flex items-center justify-between">
          <a href="#" className="flex items-center gap-2.5 text-[#1D1D1F] font-semibold tracking-tight text-[17px]">
            <BrandLogoMark size={22} className="text-[#6D4AE8]" />
            <span>MeetingNotes</span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-[13.5px] font-medium text-[#3F3E4A]">
            <a href="#features" className="hover:text-[#6D4AE8] transition-colors">
              {zh ? '功能特性' : 'Features'}
            </a>
            <a href="#download" className="hover:text-[#6D4AE8] transition-colors">
              {zh ? '下载中心' : 'Download'}
            </a>
            <a href="#docs" className="hover:text-[#6D4AE8] transition-colors">
              {zh ? '配置文档' : 'Docs'}
            </a>
            <a href="#privacy" className="hover:text-[#6D4AE8] transition-colors">
              {zh ? '隐私安全' : 'Privacy'}
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'zh' ? 'en' : 'zh'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/75 hover:bg-white border border-black/8 text-xs font-medium text-[#2E2D38] transition-colors"
              title="Switch Language"
            >
              <Globe className="w-3.5 h-3.5 text-[#6D4AE8]" />
              <span>{zh ? '中文 / EN' : 'EN / 中文'}</span>
            </button>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1D1D1F] hover:bg-[#323236] text-white text-xs font-medium transition-colors"
            >
              <Github className="w-3.5 h-3.5" />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section with Ethereal Lavender Alpine Backdrop */}
      <section id="hero" className="relative pt-36 pb-40 sm:pt-44 sm:pb-48 lg:min-h-[88vh] min-h-[780px] px-6 sm:px-10 flex items-center">
        <AlpineBackdrop />

        <div className="relative z-10 max-w-[1320px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-12 items-center">
          {/* Left Editorial Headline + Glass Pill CTAs */}
          <div className="lg:col-span-6 space-y-7 text-center lg:text-left max-w-[640px] mx-auto lg:mx-0">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/75 border border-white/95 shadow-sm text-xs font-medium text-[#4D36A8] backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6D4AE8]" />
              <span>
                {zh ? `开源免费 · 零遥测纯本地 · ${release.tag}` : `Open-Source · Zero Telemetry · ${release.tag}`}
              </span>
            </div>

            <h1 className="text-[46px] sm:text-[62px] leading-[1.12] tracking-tight font-bold text-[#1D1D1F]">
              {zh ? (
                <>
                  纯净本地的
                  <span className="block font-serif italic font-normal text-[#8060F2] mt-2.5">
                    AI 会议转写与纪要
                  </span>
                </>
              ) : (
                <>
                  The Local-First
                  <span className="block font-serif italic font-normal text-[#8060F2] mt-2">
                    AI for Meetings
                  </span>
                </>
              )}
            </h1>

            <p className="text-[16px] sm:text-[18px] leading-[1.78] text-[#454354] max-w-[580px] mx-auto lg:mx-0">
              {zh ? (
                <>
                  双路无驱动实时采集麦克风与系统音频，支持自建 FunASR、Apple Speech 与 Ollama 本地总结，
                  <span className="text-[#5B3FD0] font-semibold">数据与密钥 100% 留在你的设备上</span>。
                </>
              ) : (
                <>
                  Capture dual-channel meeting audio with zero virtual drivers, transcribe via Apple Speech, FunASR, or Whisper, and summarize locally —{' '}
                  <span className="text-[#5B3FD0] font-semibold">100% private and auditable</span>.
                </>
              )}
            </p>

            {/* Primary & Secondary Glass Pill Buttons (matching reference screenshot) */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-2">
              <a
                href={primaryDownload.url}
                target="_blank"
                rel="noreferrer"
                className="glass-pill-primary inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-[14.5px] font-semibold text-[#1D153B] transition-all"
              >
                <PrimaryIcon className="w-4 h-4" />
                <span>{primaryDownload.label}</span>
              </a>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="glass-pill-secondary inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-[14.5px] font-semibold text-[#1D1D1F] transition-all"
              >
                <Github className="w-4 h-4" />
                <span>{zh ? '查看 GitHub 源码' : 'View on GitHub'}</span>
              </a>
            </div>

            <div className="flex items-center justify-center lg:justify-start gap-6 text-[13px] text-[#524F66] pt-1">
              <a href="#download" className="inline-flex items-center gap-1.5 hover:text-[#6D4AE8] font-medium">
                <ArrowDownToLine className="w-3.5 h-3.5" />
                {zh ? `全部平台安装包 (${release.tag})` : `All Platforms (${release.tag})`}
              </a>
              <a href="#docs" className="inline-flex items-center gap-1.5 hover:text-[#6D4AE8] font-medium">
                <BookOpen className="w-3.5 h-3.5" />
                {zh ? 'FunASR & Ollama 配置教程' : 'FunASR & Ollama Docs'}
              </a>
            </div>
          </div>

          {/* Right Interactive Floating Overlay Mockup */}
          <div className="lg:col-span-6">
            <HeroOverlayDemo lang={lang} />
          </div>
        </div>
      </section>

      {/* Features Bento Grid */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1D1D1F]">
              {zh ? '为专注会议而生的' : 'Built for Private, '}
              <span className="font-serif italic font-normal text-[#7C5CFF]">
                {zh ? '核心能力' : 'Focused Meetings'}
              </span>
            </h2>
            <p className="text-sm sm:text-base text-[#5B5B66]">
              {zh
                ? '剥离一切冗余功能与隐蔽追踪，只把「录音转文字」与「中文会议总结」做到极致可靠。'
                : 'Stripped of bloat and tracking — laser-focused on accurate dual-channel transcription and structured summaries.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f, idx) => {
              const Icon = f.icon;
              return (
                <div key={idx} className="surface-card rounded-3xl p-6 space-y-3.5 hover:-translate-y-0.5 transition-transform">
                  <div className="w-11 h-11 rounded-2xl bg-[#EFEAFE] text-[#5B3FD0] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-[#1D1D1F]">{f.title}</h3>
                  <p className="text-[13px] leading-relaxed text-[#5B5B66]">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Download Hub */}
      <DownloadHub lang={lang} release={release} />

      {/* Interactive Documentation & Configuration Center */}
      <DocsSection lang={lang} />

      {/* Privacy & Architecture Guarantee Strip */}
      <section id="privacy" className="py-16 px-6">
        <div className="max-w-5xl mx-auto rounded-[28px] p-8 sm:p-10 text-center space-y-4 border border-[#7C5CFF]/20 bg-gradient-to-br from-[#F4EFFF] via-white to-[#EFEAFE]">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#6D4AE8] text-white flex items-center justify-center shadow-lg shadow-[#6D4AE8]/25">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="text-2xl font-bold text-[#1D1D1F]">
            {zh ? '你的会议内容与 API 密钥，只属于你自己' : 'Your Transcripts & API Keys Stay Yours'}
          </h3>
          <p className="text-sm text-[#5B5B66] max-w-2xl mx-auto leading-relaxed">
            {zh
              ? 'MeetingNotes 无官方中转服务器、无分析埋点、无闭源模块。你可以直接使用全本地的 Apple Speech + Ollama，也可以接入你自己的内网 FunASR 与企业大模型网关，所有凭据均通过操作系统钥匙串加密保护。'
              : 'No telemetry, no analytics, no proprietary proxy servers. Run 100% offline with Apple Speech + Ollama, or point directly to your self-hosted FunASR and corporate LLM gateway.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <a
              href="#download"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#6D4AE8] hover:bg-[#5B3FD0] text-white text-xs font-semibold transition-colors"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              {zh ? '立即免费下载' : 'Download Free'}
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#F7F4FF] border border-[#6D4AE8]/20 text-[#3F2593] text-xs font-semibold transition-colors"
            >
              <Github className="w-3.5 h-3.5" />
              {zh ? '审查完整开源代码' : 'Audit the Source Code'}
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto py-10 px-6 border-t border-black/5 text-xs text-[#6E6E7A]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-[#1D1D1F] font-semibold">
            <BrandLogoMark size={18} className="text-[#6D4AE8]" />
            <span>MeetingNotes</span>
            <span className="font-normal text-[#868694]">· Local-First Meeting Transcription & Notes</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#features" className="hover:text-[#6D4AE8]">
              {zh ? '功能' : 'Features'}
            </a>
            <a href="#download" className="hover:text-[#6D4AE8]">
              {zh ? '下载' : 'Download'}
            </a>
            <a href="#docs" className="hover:text-[#6D4AE8]">
              {zh ? '文档' : 'Docs'}
            </a>
            <a href={GITHUB_REPO_URL} target="_blank" rel="noreferrer" className="hover:text-[#6D4AE8]">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
