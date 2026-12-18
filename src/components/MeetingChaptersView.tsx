import React, { useMemo } from 'react';
import {
  Clock,
  CheckCircle2,
  ListChecks,
  AlertTriangle,
  HelpCircle,
  Compass,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface Props {
  meetingStartedAt: number;
  parsedSummary: any;
  onJumpToTimestamp?: (elapsedMs: number) => void;
  onAskAi?: (question: string) => void;
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toElapsedMs(ts: number | undefined, meetingStartedAt: number): number | undefined {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return undefined;
  return ts > 1_000_000_000_000 ? Math.max(0, ts - meetingStartedAt) : Math.max(0, ts);
}

interface ChapterBullet {
  text: string;
  evidence?: Array<{ timestampMs?: number }>;
}

interface ChapterItem {
  index: number;
  title: string;
  bullets: ChapterBullet[];
  startMs?: number;
  endMs?: number;
}

interface TimelineEntry {
  id: string;
  type: string;
  title: string;
  description?: string;
  elapsedMs?: number;
}

export const MeetingChaptersView: React.FC<Props> = ({
  meetingStartedAt,
  parsedSummary,
  onJumpToTimestamp,
  onAskAi,
}) => {
  const { lang, t } = useI18n();

  const chapters = useMemo<ChapterItem[]>(() => {
    if (!Array.isArray(parsedSummary?.sections)) return [];
    return parsedSummary.sections
      .filter((sec: any) => Array.isArray(sec?.bullets) && sec.bullets.length > 0)
      .map((sec: any, idx: number): ChapterItem => {
        const times: number[] = [];
        for (const b of sec.bullets) {
          if (Array.isArray(b?.evidence)) {
            for (const ev of b.evidence) {
              const el = toElapsedMs(ev?.timestampMs, meetingStartedAt);
              if (el !== undefined) times.push(el);
            }
          }
        }
        const startMs = times.length ? Math.min(...times) : undefined;
        const endMs = times.length > 1 ? Math.max(...times) : undefined;
        return {
          index: idx + 1,
          title: String(sec.title || `${lang === 'en' ? 'Chapter' : '章节'} ${idx + 1}`),
          bullets: sec.bullets as ChapterBullet[],
          startMs,
          endMs,
        };
      });
  }, [parsedSummary, meetingStartedAt, lang]);

  const timelineItems = useMemo<TimelineEntry[]>(() => {
    if (!Array.isArray(parsedSummary?.timeline)) return [];
    return parsedSummary.timeline.map((item: any, idx: number): TimelineEntry => ({
      id: item?.id || `tl-${idx}`,
      type: String(item?.type || 'topic_shift'),
      title: String(item?.title || ''),
      description: item?.description ? String(item.description) : undefined,
      elapsedMs:
        toElapsedMs(item?.timestampMs, meetingStartedAt) ??
        toElapsedMs(item?.evidence?.[0]?.timestampMs, meetingStartedAt),
    }));
  }, [parsedSummary, meetingStartedAt]);

  if (!parsedSummary || (chapters.length === 0 && timelineItems.length === 0)) {
    return (
      <div className="settings-card p-10 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center">
          <BookOpen className="w-6 h-6 text-[var(--accent-primary)]" />
        </div>
        <h3 className="text-base font-semibold text-[var(--text-primary)]">{t('chapters.emptyTitle')}</h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
          {t('chapters.emptyDesc')}
        </p>
      </div>
    );
  }

  const timelineBadge = (type: string) => {
    switch (type) {
      case 'decision':
        return {
          label: lang === 'en' ? 'Decision' : '关键决策',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />,
          pill: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
        };
      case 'action_item':
        return {
          label: lang === 'en' ? 'Action' : '待办事项',
          icon: <ListChecks className="w-3.5 h-3.5 text-violet-500" />,
          pill: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
        };
      case 'risk':
        return {
          label: lang === 'en' ? 'Risk' : '风险提醒',
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />,
          pill: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
        };
      case 'question':
        return {
          label: lang === 'en' ? 'Question' : '待确认',
          icon: <HelpCircle className="w-3.5 h-3.5 text-sky-500" />,
          pill: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
        };
      default:
        return {
          label: lang === 'en' ? 'Segment' : '议题阶段',
          icon: <Compass className="w-3.5 h-3.5 text-[var(--accent-primary)]" />,
          pill: 'bg-[var(--accent-soft)] text-[var(--accent-primary)]',
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* Structured Topic Chapters */}
      {chapters.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {t('chapters.sectionHeading')} ({chapters.length})
            </h3>
          </div>

          <div className="space-y-3">
            {chapters.map((ch) => (
              <div key={ch.index} className="settings-card p-5 space-y-3 group">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11.5px] font-mono font-semibold text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                      {String(ch.index).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug">
                        {ch.title}
                      </h4>
                      {ch.startMs !== undefined && (
                        <button
                          type="button"
                          onClick={() => onJumpToTimestamp?.(ch.startMs!)}
                          className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
                          title={t('qa.jumpToTranscript')}
                        >
                          <Clock className="w-3 h-3" />
                          {formatClock(ch.startMs)}
                          {ch.endMs !== undefined && ch.endMs > ch.startMs ? ` – ${formatClock(ch.endMs)}` : ''}
                        </button>
                      )}
                    </div>
                  </div>

                  {onAskAi && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(
                          lang === 'en'
                            ? `Summarize chapter "${ch.title}" with key arguments and exact quotes`
                            : `帮我复盘「${ch.title}」这一章节的讨论脉络、核心观点与依据`,
                        )
                      }
                      className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[11px] font-medium transition-opacity shrink-0"
                    >
                      <Sparkles className="w-3 h-3" />
                      {t('qa.askAboutSection')}
                    </button>
                  )}
                </div>

                <ul className="space-y-1.5 pl-9 text-[12.5px] text-[var(--text-primary)] leading-relaxed list-disc">
                  {ch.bullets.map((b, bi) => {
                    const bMs = toElapsedMs(b.evidence?.[0]?.timestampMs, meetingStartedAt);
                    return (
                      <li key={bi}>
                        <span>{b.text}</span>
                        {bMs !== undefined && onJumpToTimestamp && (
                          <button
                            type="button"
                            onClick={() => onJumpToTimestamp(bMs)}
                            className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] text-[10.5px] font-mono text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                          >
                            {formatClock(bMs)}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Chronological Milestones Timeline */}
      {timelineItems.length > 0 && (
        <div className="settings-card p-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {t('chapters.timelineHeading')} ({timelineItems.length})
          </h3>

          <div className="relative pl-5 space-y-3.5 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-muted)]">
            {timelineItems.map((item) => {
              const badge = timelineBadge(item.type);
              return (
                <div key={item.id} className="relative flex items-start justify-between gap-3">
                  <span className="absolute -left-5 top-1 w-3.5 h-3.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center">
                    {badge.icon}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium ${badge.pill}`}>
                        {badge.label}
                      </span>
                      <span className="text-[12.5px] font-medium text-[var(--text-primary)] leading-snug">
                        {item.title}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.description}</p>
                    )}
                  </div>
                  {item.elapsedMs !== undefined && onJumpToTimestamp && (
                    <button
                      type="button"
                      onClick={() => onJumpToTimestamp(item.elapsedMs!)}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                      title={t('qa.jumpToTranscript')}
                    >
                      <Clock className="w-3 h-3" />
                      {formatClock(item.elapsedMs)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
