import React, { useEffect, useState } from 'react';
import type { Lang } from '../data/docs';

interface NavSection {
  id: string;
  num: string;
  labelZh: string;
  labelEn: string;
}

const SECTIONS: NavSection[] = [
  { id: 'hero', num: '01', labelZh: '产品概览', labelEn: 'Overview' },
  { id: 'features', num: '02', labelZh: '核心能力', labelEn: 'Features' },
  { id: 'download', num: '03', labelZh: '下载中心', labelEn: 'Download' },
  { id: 'docs', num: '04', labelZh: '配置文档', labelEn: 'Docs' },
  { id: 'privacy', num: '05', labelZh: '隐私安全', labelEn: 'Privacy' },
];

export const SideProgressNav: React.FC<{ lang: Lang }> = ({ lang }) => {
  const [activeId, setActiveId] = useState<string>('hero');
  const [expanded, setExpanded] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollPct(docHeight > 0 ? Math.min(100, Math.max(0, (scrollY / docHeight) * 100)) : 0);

      // Anchor trigger point ~36% down the viewport for natural section transitions
      const triggerY = scrollY + window.innerHeight * 0.36;
      let current = SECTIONS[0].id;
      for (const sec of SECTIONS) {
        const el = document.getElementById(sec.id);
        if (el && el.offsetTop <= triggerY) {
          current = sec.id;
        }
      }
      // If near the very bottom of the page, highlight the last section
      if (docHeight > 0 && scrollY >= docHeight - 60) {
        current = SECTIONS[SECTIONS.length - 1].id;
      }
      setActiveId(current);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const handleNavigate = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveId(id);
  };

  const zh = lang === 'zh';

  return (
    <nav
      aria-label={zh ? '页面阅读进度导航' : 'Page progress navigation'}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onFocus={() => setExpanded(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setExpanded(false);
        }
      }}
      className="fixed left-4 xl:left-6 top-1/2 -translate-y-1/2 z-40 hidden lg:block select-none"
    >
      {/* Collapsed Dot Rail (default when mouse is NOT hovering) */}
      <div
        className={`transition-all duration-200 ${
          expanded
            ? 'opacity-0 scale-95 pointer-events-none absolute inset-0'
            : 'opacity-100 scale-100 relative'
        }`}
      >
        <div className="flex flex-col items-center gap-3.5 py-3 px-2 rounded-full bg-white/65 backdrop-blur-md border border-black/[0.06] shadow-[0_6px_22px_rgba(31,27,68,0.08)]">
          {SECTIONS.map((sec) => {
            const active = activeId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleNavigate(sec.id)}
                title={`${sec.num} ${zh ? sec.labelZh : sec.labelEn}`}
                aria-label={`${sec.num} ${zh ? sec.labelZh : sec.labelEn}`}
                className="group relative flex items-center justify-center w-4 h-4 focus:outline-none"
              >
                <span
                  className={`block rounded-full transition-all duration-200 ${
                    active
                      ? 'w-2 h-5 bg-[#6D4AE8] shadow-[0_0_0_3px_rgba(109,74,232,0.16)]'
                      : 'w-2 h-2 bg-[#B8B6C8] group-hover:bg-[#7C5CFF] group-hover:scale-125'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Expanded Outline Card (shown on hover, matching reference vertical rail + 01..05 labels) */}
      <div
        className={`transition-all duration-200 origin-left ${
          expanded
            ? 'opacity-100 translate-x-0 pointer-events-auto relative'
            : 'opacity-0 -translate-x-2 pointer-events-none absolute top-1/2 -translate-y-1/2 left-0'
        }`}
      >
        <div className="rounded-2xl bg-white/88 backdrop-blur-xl border border-black/[0.07] shadow-[0_14px_38px_rgba(31,27,68,0.12)] py-4 pl-4 pr-5">
          <div className="relative pl-5 space-y-3.5">
            {/* Subtle vertical guide rail */}
            <div className="absolute left-0 top-0.5 bottom-0.5 w-[1.5px] rounded-full bg-black/[0.10] overflow-hidden">
              {/* Live scroll progress fill */}
              <div
                className="w-full bg-[#6D4AE8] rounded-full transition-[height] duration-150"
                style={{ height: `${Math.max(12, scrollPct)}%` }}
              />
            </div>

            {SECTIONS.map((sec) => {
              const active = activeId === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleNavigate(sec.id)}
                  className="group flex items-center gap-3 text-left w-full whitespace-nowrap focus:outline-none"
                >
                  <span
                    className={`font-mono text-[12px] tracking-tight transition-colors ${
                      active
                        ? 'text-[#5B3FD0] font-semibold'
                        : 'text-[#7C5CFF]/80 group-hover:text-[#5B3FD0]'
                    }`}
                  >
                    {sec.num}
                  </span>
                  <span
                    className={`text-[13.5px] transition-colors ${
                      active
                        ? 'text-[#1D1D1F] font-semibold'
                        : 'text-[#868694] font-normal group-hover:text-[#1D1D1F]'
                    }`}
                  >
                    {zh ? sec.labelZh : sec.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};
