import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Radio,
  Sparkles,
  Square,
} from 'lucide-react';
import type { Lang } from '../data/docs';

export const BrandLogoMark: React.FC<{ size?: number; className?: string }> = ({
  size = 24,
  className = '',
}) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className}>
    <circle cx="16" cy="16" r="14.2" stroke="currentColor" strokeWidth="2.4" />
    <rect x="9.5" y="12" width="2.8" height="8" rx="1.4" fill="currentColor" />
    <rect x="14.6" y="8" width="2.8" height="16" rx="1.4" fill="currentColor" />
    <rect x="19.7" y="12" width="2.8" height="8" rx="1.4" fill="currentColor" />
  </svg>
);

export const HeroOverlayDemo: React.FC<{ lang: Lang }> = ({ lang }) => {
  const zh = lang === 'zh';
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'live' | 'summary'>('live');
  const [noteInput, setNoteInput] = useState('');
  const [notes, setNotes] = useState<string[]>([
    zh ? '[08:42] ★ 重点：周三前冻结数据库表结构并完成 FunASR 压测' : '[08:42] ★ Highlight: Freeze DB schema before Wed & benchmark FunASR',
  ]);
  const [savedPulse, setSavedPulse] = useState(false);

  const handleAddNote = () => {
    const val = noteInput.trim();
    if (!val) return;
    setNotes((prev) => [...prev.slice(-2), `[09:15] ${val}`]);
    setNoteInput('');
    setSavedPulse(true);
    setTimeout(() => setSavedPulse(false), 1800);
  };

  return (
    <div className="w-full max-w-[580px] mx-auto lg:ml-auto lg:mr-0 flex flex-col items-center gap-3.5">
      {/* Top Floating Pill (mirroring MeetingNotes OverlayApp + reference aesthetic) */}
      <div className="overlay-mockup-card h-[48px] px-2.5 rounded-full flex items-center gap-2">
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-[#352E58]">
          <BrandLogoMark size={22} />
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="h-8 px-3.5 rounded-full bg-[#EFEAFE]/90 hover:bg-[#E5DCFE] border border-[#6D4AE8]/15 text-xs font-medium text-[#2A2349] flex items-center gap-1.5 transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="font-mono text-[11.5px]">08:42</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5 opacity-70" /> : <ChevronDown className="w-3.5 h-3.5 opacity-70" />}
        </button>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="h-8 px-3.5 rounded-full bg-white/80 hover:bg-white border border-[#6D4AE8]/15 text-xs font-medium text-[#2A2349] flex items-center gap-1.5 transition-colors"
        >
          <EyeOff className="w-3.5 h-3.5 opacity-70" />
          <span>{expanded ? (zh ? '隐藏' : 'Hide') : zh ? '展开' : 'Show'}</span>
        </button>

        <div className="w-8 h-8 rounded-full bg-[#EFEAFE]/80 border border-[#6D4AE8]/15 flex items-center justify-center text-[#3F3666]">
          <Square className="w-3 h-3 fill-current" />
        </div>
      </div>

      {/* Expanded Glass Floating Panel */}
      {expanded && (
        <div className="overlay-mockup-card w-full rounded-[24px] p-4 sm:p-5 space-y-3.5 text-left transition-all">
          {/* Interactive Action Chips Row */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                activeTab === 'live'
                  ? 'bg-[#EFEAFE] border-[#6D4AE8]/30 text-[#5B3FD0] shadow-sm'
                  : 'bg-white/75 border-[#6D4AE8]/12 text-[#3F3E4A] hover:bg-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-rose-500" />
              {zh ? '实时双路转写' : 'Live Transcript'}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                activeTab === 'summary'
                  ? 'bg-[#EFEAFE] border-[#6D4AE8]/30 text-[#5B3FD0] shadow-sm'
                  : 'bg-white/75 border-[#6D4AE8]/12 text-[#3F3E4A] hover:bg-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#6D4AE8]" />
              {zh ? '中文结构化纪要' : 'Structured Notes'}
            </button>

            <button
              type="button"
              onClick={() => {
                setNotes((prev) => [
                  ...prev.slice(-2),
                  zh ? '[08:45] ★ 已标记当前发言为重点结论' : '[08:45] ★ Bookmarked key decision',
                ]);
                setSavedPulse(true);
                setTimeout(() => setSavedPulse(false), 1600);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/75 hover:bg-white border border-[#6D4AE8]/12 text-[#3F3E4A] transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#6D4AE8]" />
              {zh ? '标记重点' : 'Highlight'}
            </button>
          </div>

          {/* Content Preview Area */}
          {activeTab === 'live' ? (
            <div className="rounded-2xl bg-white/70 border border-[#6D4AE8]/12 p-3.5 space-y-2.5 text-[12.5px] leading-relaxed">
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#EFEAFE] text-[#5B3FD0]">
                  {zh ? '我' : 'Me'}
                </span>
                <p className="text-[#1D1D1F]">
                  {zh
                    ? '今天我们对齐一下 Q4 版本上线节奏，重点确认语音转写服务切换至内网 FunASR 后的延迟表现。'
                    : 'Let us align on the Q4 release timeline and confirm latency after switching STT to self-hosted FunASR.'}
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#E0F2FE] text-[#0369A1]">
                  {zh ? '对方' : 'Other'}
                </span>
                <p className="text-[#1D1D1F]">
                  {zh
                    ? '没问题，funasr-offline 接口实测平均响应在 380ms 以内，周三前我们冻结表结构后即可灰度发布。'
                    : 'Benchmarks look great — funasr-offline averages under 380ms. Once we freeze the schema on Wednesday, we can roll out.'}
                </p>
              </div>
              {notes.length > 0 && (
                <div className="pt-2 border-t border-[#6D4AE8]/10 text-[11.5px] text-[#5B3FD0] font-medium truncate">
                  {notes[notes.length - 1]}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-white/75 border border-[#6D4AE8]/12 p-3.5 space-y-2 text-[12px] leading-relaxed text-[#1D1D1F]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#5B3FD0]">
                  {zh ? '模板：需求评审与对齐' : 'Template: Requirements Review'}
                </span>
                <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] font-medium">
                  Ollama · qwen2.5:7b
                </span>
              </div>
              <ul className="space-y-1 text-[#3A3A44]">
                <li>• {zh ? '关键决策：周三前冻结数据库表结构并启动灰度发布' : 'Decision: Freeze DB schema before Wednesday'}</li>
                <li>• {zh ? '待办事项：确认内网 FunASR 压测报告（负责人：研发组）' : 'Action Item: Complete FunASR load test (Owner: Eng)'}</li>
                <li>• {zh ? '数据留存：全文转写与纪要均存储于本机 SQLite' : 'Privacy: Stored strictly in local SQLite FTS5'}</li>
              </ul>
            </div>
          )}

          {/* Interactive Quick Annotation Input Box */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-2xl bg-white/85 border border-[#6D4AE8]/22 focus-within:border-[#6D4AE8] px-3.5 py-2 transition-colors">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddNote();
                }}
                placeholder={
                  zh
                    ? '试着输入一条会议批注，按回车体验时间戳记录...'
                    : 'Try typing a meeting note and press Enter...'
                }
                className="flex-1 bg-transparent text-xs text-[#1D1D1F] placeholder:text-[#868694] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddNote}
                className="w-7 h-7 rounded-full bg-[#EFEAFE] hover:bg-[#7C5CFF] text-[#5B3FD0] hover:text-white flex items-center justify-center transition-colors shrink-0"
                aria-label="Send note"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] text-[#6E6E7A]">
              <span className="inline-flex items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#EFEAFE] text-[#5B3FD0] font-medium">
                  FunASR / Apple Speech
                </span>
                <span>·</span>
                <span>{zh ? '零遥测本地版' : 'Zero Telemetry'}</span>
              </span>
              {savedPulse ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <Check className="w-3 h-3" /> {zh ? '已记录到会议笔记' : 'Saved to notes'}
                </span>
              ) : (
                <span className="font-mono text-[10.5px] opacity-75">⌘ + \ {zh ? '一键隐藏' : 'Hide'}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
