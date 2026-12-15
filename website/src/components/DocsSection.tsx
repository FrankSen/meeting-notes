import React, { useState } from 'react';
import { BookOpen, Check, Copy, Info } from 'lucide-react';
import { DOC_SECTIONS, type Lang } from '../data/docs';

export const DocsSection: React.FC<{ lang: Lang }> = ({ lang }) => {
  const zh = lang === 'zh';
  const [activeId, setActiveId] = useState(DOC_SECTIONS[0].id);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const activeSection = DOC_SECTIONS.find((s) => s.id === activeId) ?? DOC_SECTIONS[0];
  const blocks = zh ? activeSection.blocksZh : activeSection.blocksEn;

  const handleCopy = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1600);
  };

  return (
    <section id="docs" className="py-24 px-6 bg-gradient-to-b from-transparent via-[#F3EFFC]/55 to-transparent">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#EFEAFE] text-[#5B3FD0] text-xs font-semibold">
            <BookOpen className="w-3.5 h-3.5" />
            <span>{zh ? '配置与使用文档' : 'Documentation & Configuration'}</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#1D1D1F]">
            {zh ? '开箱即用的' : 'Everything You Need to '}
            <span className="font-serif italic font-normal text-[#7C5CFF]">
              {zh ? '配置指南' : 'Configure & Run'}
            </span>
          </h2>
          <p className="text-sm sm:text-base text-[#5B5B66]">
            {zh
              ? '涵盖安装授权、自建 FunASR / Whisper 语音接入、Ollama 本地大模型、中文模板与全局快捷键配置。'
              : 'Step-by-step guides for installation, self-hosted FunASR / Whisper STT, Ollama local models, templates, and shortcuts.'}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
          {/* Left Sticky Docs Sidebar (matching Settings Lavender style) */}
          <nav className="surface-card rounded-3xl p-3 space-y-1 lg:sticky lg:top-24">
            {DOC_SECTIONS.map((sec, idx) => {
              const active = sec.id === activeSection.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveId(sec.id)}
                  className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all flex items-start gap-2.5 ${
                    active
                      ? 'bg-[#EFEAFE] text-[#3F2593] font-semibold'
                      : 'text-[#5B5B66] hover:text-[#1D1D1F] hover:bg-[#F7F5FC] font-medium'
                  }`}
                >
                  <span
                    className={`mt-0.5 text-[11px] font-mono w-5 h-5 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#6D4AE8] text-white' : 'bg-[#F0EEF7] text-[#7A778C]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-[13px] leading-snug">{zh ? sec.titleZh : sec.titleEn}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Documentation Reader Card */}
          <article className="surface-card rounded-3xl p-6 sm:p-8 space-y-8">
            <div className="border-b border-black/5 pb-5">
              <h3 className="text-2xl font-bold text-[#1D1D1F]">
                {zh ? activeSection.titleZh : activeSection.titleEn}
              </h3>
              <p className="mt-1.5 text-sm text-[#5B5B66]">
                {zh ? activeSection.summaryZh : activeSection.summaryEn}
              </p>
            </div>

            <div className="space-y-8">
              {blocks.map((block, bIdx) => (
                <div key={bIdx} className="space-y-3.5">
                  <h4 className="text-base font-semibold text-[#1D1D1F] flex items-center gap-2">
                    <span className="w-1.5 h-4 rounded-full bg-[#7C5CFF]" />
                    {block.heading}
                  </h4>

                  {block.paragraphs?.map((p, i) => (
                    <p key={i} className="text-[13.5px] leading-7 text-[#45454F]">
                      {p}
                    </p>
                  ))}

                  {block.bullets && (
                    <ul className="space-y-2 pl-1">
                      {block.bullets.map((item, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-[#3D3D47]">
                          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#7C5CFF] shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {block.table && (
                    <div className="overflow-x-auto rounded-2xl border border-black/8">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F6F4FD] text-[#3F2593]">
                            {block.table.headers.map((h, i) => (
                              <th key={i} className="py-2.5 px-3.5 font-semibold whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5 bg-white">
                          {block.table.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-[#FAF9FE]">
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`py-2.5 px-3.5 leading-relaxed ${
                                    cIdx === 0
                                      ? 'font-semibold text-[#1D1D1F] whitespace-nowrap'
                                      : cIdx === 2 && cell.includes('://')
                                        ? 'font-mono text-[11px] text-[#5B3FD0] break-all'
                                        : 'text-[#4B4B57]'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {block.codeBlocks?.map((cb, cIdx) => (
                    <div key={cIdx} className="rounded-2xl overflow-hidden border border-[#2C2840]/15 bg-[#1B1829]">
                      <div className="flex items-center justify-between px-4 py-2 bg-white/5 border-b border-white/10">
                        <span className="text-[11px] font-medium text-[#C4B3FB]">
                          {cb.label || 'Shell'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(cb.code)}
                          className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white transition-colors"
                        >
                          {copiedCode === cb.code ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              {zh ? '已复制' : 'Copied'}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              {zh ? '复制' : 'Copy'}
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-4 overflow-x-auto text-[12px] leading-relaxed font-mono text-[#F4F2FF]">
                        <code>{cb.code}</code>
                      </pre>
                    </div>
                  ))}

                  {block.tip && (
                    <div className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-[#F6F3FF] border border-[#7C5CFF]/20 text-xs text-[#3F2593] leading-relaxed">
                      <Info className="w-4 h-4 text-[#6D4AE8] shrink-0 mt-0.5" />
                      <span>{block.tip}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
