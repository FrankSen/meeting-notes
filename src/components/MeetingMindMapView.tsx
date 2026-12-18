import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Network,
  ListTree,
  Sparkles,
  CheckCircle2,
  ListChecks,
  HelpCircle,
  AlertTriangle,
  Clock,
  FolderKanban,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface MindMapLeaf {
  id: string;
  text: string;
  meta?: string;
  done?: boolean;
  elapsedMs?: number;
}

interface MindMapBranch {
  id: string;
  title: string;
  kind: 'section' | 'decisions' | 'actions' | 'questions' | 'risks';
  items: MindMapLeaf[];
}

interface Props {
  title: string;
  meetingStartedAt: number;
  parsedSummary: any;
  onJumpToTimestamp?: (elapsedMs: number) => void;
  onAskAiMindmap?: () => void;
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function resolveElapsedMs(
  evidence: Array<{ timestampMs?: number }> | undefined,
  fallbackTs: number | undefined,
  meetingStartedAt: number,
): number | undefined {
  const first = Array.isArray(evidence) ? evidence.find((e) => typeof e?.timestampMs === 'number' && e.timestampMs > 0) : null;
  const ts = first?.timestampMs ?? (typeof fallbackTs === 'number' && fallbackTs > 0 ? fallbackTs : undefined);
  if (ts === undefined) return undefined;
  return ts > 1_000_000_000_000 ? Math.max(0, ts - meetingStartedAt) : Math.max(0, ts);
}

const BRANCH_STYLES: Record<
  MindMapBranch['kind'],
  { border: string; bg: string; badge: string; dot: string }
> = {
  section: {
    border: 'border-[var(--accent-border)]',
    bg: 'bg-[var(--accent-soft)]',
    badge: 'text-[var(--accent-primary)]',
    dot: 'bg-[var(--accent-primary)]',
  },
  decisions: {
    border: 'border-emerald-500/30',
    bg: 'bg-emerald-500/[0.08]',
    badge: 'text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  },
  actions: {
    border: 'border-violet-500/30',
    bg: 'bg-violet-500/[0.08]',
    badge: 'text-violet-600 dark:text-violet-400',
    dot: 'bg-violet-500',
  },
  questions: {
    border: 'border-sky-500/30',
    bg: 'bg-sky-500/[0.08]',
    badge: 'text-sky-600 dark:text-sky-400',
    dot: 'bg-sky-500',
  },
  risks: {
    border: 'border-amber-500/30',
    bg: 'bg-amber-500/[0.08]',
    badge: 'text-amber-600 dark:text-amber-400',
    dot: 'bg-amber-500',
  },
};

export const MeetingMindMapView: React.FC<Props> = ({
  title,
  meetingStartedAt,
  parsedSummary,
  onJumpToTimestamp,
  onAskAiMindmap,
}) => {
  const { lang, t } = useI18n();
  const [layout, setLayout] = useState<'mindmap' | 'tree'>('mindmap');
  const [zoom, setZoom] = useState(100);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const branches = useMemo<MindMapBranch[]>(() => {
    if (!parsedSummary) return [];
    const list: MindMapBranch[] = [];

    if (Array.isArray(parsedSummary.sections)) {
      parsedSummary.sections.forEach((sec: any, idx: number) => {
        if (!Array.isArray(sec?.bullets) || sec.bullets.length === 0) return;
        list.push({
          id: `sec-${idx}`,
          title: sec.title || `${lang === 'en' ? 'Topic' : '议题'} ${idx + 1}`,
          kind: 'section',
          items: sec.bullets.map((b: any, bi: number) => ({
            id: `sec-${idx}-${bi}`,
            text: String(b?.text || ''),
            elapsedMs: resolveElapsedMs(b?.evidence, undefined, meetingStartedAt),
          })),
        });
      });
    }

    if (Array.isArray(parsedSummary.decisions) && parsedSummary.decisions.length > 0) {
      list.push({
        id: 'decisions',
        title: lang === 'en' ? 'Key Decisions' : '关键决策',
        kind: 'decisions',
        items: parsedSummary.decisions.map((d: any, i: number) => ({
          id: `dec-${i}`,
          text: String(d?.text || ''),
          meta: d?.owner ? String(d.owner) : undefined,
          elapsedMs: resolveElapsedMs(d?.evidence, d?.timestampMs, meetingStartedAt),
        })),
      });
    }

    if (Array.isArray(parsedSummary.actionItems) && parsedSummary.actionItems.length > 0) {
      list.push({
        id: 'actions',
        title: lang === 'en' ? 'Action Items' : '待办事项',
        kind: 'actions',
        items: parsedSummary.actionItems.map((a: any, i: number) => ({
          id: `act-${i}`,
          text: String(a?.text || ''),
          meta: [a?.owner, a?.deadline].filter(Boolean).join(' · ') || undefined,
          done: a?.status === 'done',
          elapsedMs: resolveElapsedMs(a?.evidence, a?.sourceTimestampMs, meetingStartedAt),
        })),
      });
    }

    if (Array.isArray(parsedSummary.openQuestions) && parsedSummary.openQuestions.length > 0) {
      list.push({
        id: 'questions',
        title: lang === 'en' ? 'Open Questions' : '待确认问题',
        kind: 'questions',
        items: parsedSummary.openQuestions.map((q: any, i: number) => ({
          id: `q-${i}`,
          text: String(q?.text || ''),
          meta: q?.owner ? String(q.owner) : undefined,
          elapsedMs: resolveElapsedMs(q?.evidence, undefined, meetingStartedAt),
        })),
      });
    }

    if (Array.isArray(parsedSummary.risks) && parsedSummary.risks.length > 0) {
      list.push({
        id: 'risks',
        title: lang === 'en' ? 'Risks & Blockers' : '风险与阻塞',
        kind: 'risks',
        items: parsedSummary.risks.map((r: any, i: number) => ({
          id: `risk-${i}`,
          text: String(r?.text || ''),
          elapsedMs: resolveElapsedMs(r?.evidence, undefined, meetingStartedAt),
        })),
      });
    }

    return list;
  }, [parsedSummary, lang, meetingStartedAt]);

  const allCollapsed = branches.length > 0 && branches.every((b) => collapsedIds[b.id]);

  const toggleBranch = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleAll = () => {
    if (allCollapsed) {
      setCollapsedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const b of branches) next[b.id] = true;
      setCollapsedIds(next);
    }
  };

  const handleCopyMarkdown = async () => {
    const lines: string[] = [`# ${parsedSummary?.title || title}`, ''];
    for (const branch of branches) {
      lines.push(`## ${branch.title}`);
      for (const item of branch.items) {
        const prefix = branch.kind === 'actions' ? (item.done ? '[x] ' : '[ ] ') : '';
        const meta = item.meta ? ` (${item.meta})` : '';
        const ts = item.elapsedMs !== undefined ? ` [${formatClock(item.elapsedMs)}]` : '';
        lines.push(`- ${prefix}${item.text}${meta}${ts}`);
      }
      lines.push('');
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n').trim() + '\n');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const renderBranchIcon = (kind: MindMapBranch['kind']) => {
    if (kind === 'decisions') return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
    if (kind === 'actions') return <ListChecks className="w-3.5 h-3.5 text-violet-500 shrink-0" />;
    if (kind === 'questions') return <HelpCircle className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
    if (kind === 'risks') return <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    return <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />;
  };

  if (!parsedSummary || branches.length === 0) {
    return (
      <div className="settings-card p-10 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center">
          <Network className="w-6 h-6 text-[var(--accent-primary)]" />
        </div>
        <h3 className="text-base font-semibold text-[var(--text-primary)]">{t('mindmap.emptyTitle')}</h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
          {t('mindmap.emptyDesc')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              onClick={() => setLayout('mindmap')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                layout === 'mindmap'
                  ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              {t('mindmap.modeHorizontal')}
            </button>
            <button
              type="button"
              onClick={() => setLayout('tree')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                layout === 'tree'
                  ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ListTree className="w-3.5 h-3.5" />
              {t('mindmap.modeTree')}
            </button>
          </div>

          <button
            type="button"
            onClick={toggleAll}
            className="px-2.5 py-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {allCollapsed ? t('mindmap.expandAll') : t('mindmap.collapseAll')}
          </button>

          {layout === 'mindmap' && (
            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(70, z - 10))}
                className="p-1 hover:text-[var(--text-primary)]"
                title={t('mindmap.zoomOut')}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono w-9 text-center">{zoom}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(130, z + 10))}
                className="p-1 hover:text-[var(--text-primary)]"
                title={t('mindmap.zoomIn')}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom !== 100 && (
                <button
                  type="button"
                  onClick={() => setZoom(100)}
                  className="p-1 hover:text-[var(--text-primary)]"
                  title={t('mindmap.resetZoom')}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-primary)] transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? t('detail.copied') : t('mindmap.copyOutline')}
          </button>
          {onAskAiMindmap && (
            <button
              type="button"
              onClick={onAskAiMindmap}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] hover:bg-[var(--bg-item-active)] text-xs font-medium text-[var(--accent-primary)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t('mindmap.aiExpand')}
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Visual Mind Map Canvas */}
      {layout === 'mindmap' ? (
        <div className="settings-card p-6 overflow-x-auto bg-[var(--bg-card)]">
          <div
            className="inline-flex items-center gap-0 min-w-full origin-top-left transition-transform duration-150"
            style={{ transform: `scale(${zoom / 100})` }}
          >
            {/* Root Node */}
            <div className="w-56 shrink-0 rounded-2xl bg-[var(--accent-primary)] text-[var(--on-accent)] p-4 shadow-md">
              <div className="text-[10.5px] uppercase tracking-wider opacity-80 font-medium">
                {t('mindmap.rootLabel')}
              </div>
              <div className="mt-1 text-[14px] font-semibold leading-snug">
                {parsedSummary.title || title}
              </div>
              <div className="mt-2 text-[11px] opacity-85">
                {branches.length} {t('mindmap.branchCount')} ·{' '}
                {branches.reduce((acc, b) => acc + b.items.length, 0)} {t('mindmap.nodeCount')}
              </div>
            </div>

            {/* Root horizontal connector stem */}
            <div className="w-7 h-0.5 bg-[var(--accent-border)] shrink-0" />

            {/* Branches Column */}
            <div className="flex flex-col gap-3.5 border-l-2 border-[var(--accent-border)] pl-5 py-1">
              {branches.map((branch) => {
                const style = BRANCH_STYLES[branch.kind];
                const isCollapsed = Boolean(collapsedIds[branch.id]);
                return (
                  <div key={branch.id} className="relative flex items-center">
                    {/* Horizontal tick from main spine */}
                    <span className="absolute -left-5 top-1/2 -translate-y-1/2 w-5 h-0.5 bg-[var(--accent-border)]" />

                    {/* Branch Card */}
                    <button
                      type="button"
                      onClick={() => toggleBranch(branch.id)}
                      className={`w-48 shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${style.border} ${style.bg} hover:brightness-95 dark:hover:brightness-110 text-left transition-all`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {renderBranchIcon(branch.kind)}
                        <span className="text-[12.5px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                          {branch.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`text-[10.5px] font-mono ${style.badge}`}>{branch.items.length}</span>
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                        )}
                      </div>
                    </button>

                    {/* Leaf Nodes */}
                    {!isCollapsed && (
                      <>
                        <div className="w-5 h-0.5 bg-[var(--border-muted)] shrink-0" />
                        <div className="flex flex-col gap-2 border-l border-[var(--border-muted)] pl-4 py-0.5">
                          {branch.items.map((leaf) => (
                            <div
                              key={leaf.id}
                              className="relative max-w-md rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2 text-[12px] text-[var(--text-primary)] leading-relaxed"
                            >
                              <span className="absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-px bg-[var(--border-muted)]" />
                              <div className="flex items-start gap-2">
                                <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
                                <div className="min-w-0 flex-1">
                                  <span className={leaf.done ? 'line-through text-[var(--text-tertiary)]' : ''}>
                                    {leaf.text}
                                  </span>
                                  {(leaf.meta || leaf.elapsedMs !== undefined) && (
                                    <div className="mt-1 flex items-center flex-wrap gap-1.5">
                                      {leaf.meta && (
                                        <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                                          {leaf.meta}
                                        </span>
                                      )}
                                      {leaf.elapsedMs !== undefined && onJumpToTimestamp && (
                                        <button
                                          type="button"
                                          onClick={() => onJumpToTimestamp(leaf.elapsedMs!)}
                                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-card)] hover:bg-[var(--accent-soft)] text-[10.5px] font-mono text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                                          title={t('qa.jumpToTranscript')}
                                        >
                                          <Clock className="w-2.5 h-2.5" />
                                          {formatClock(leaf.elapsedMs)}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Vertical Viewpoint Tree ("观点树") */
        <div className="settings-card p-5 space-y-3">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--border-subtle)]">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-primary)]" />
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              {parsedSummary.title || title}
            </h3>
          </div>

          <div className="space-y-2.5">
            {branches.map((branch) => {
              const style = BRANCH_STYLES[branch.kind];
              const isCollapsed = Boolean(collapsedIds[branch.id]);
              return (
                <div
                  key={branch.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)]/50 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleBranch(branch.id)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-[var(--bg-row-hover)] text-left transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                      )}
                      {renderBranchIcon(branch.kind)}
                      <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                        {branch.title}
                      </span>
                    </div>
                    <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${style.bg} ${style.badge}`}>
                      {branch.items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="px-4 pb-3 pt-1 space-y-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]">
                      {branch.items.map((leaf) => (
                        <div
                          key={leaf.id}
                          className="flex items-start justify-between gap-2 py-1 pl-5 border-l-2 border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] leading-relaxed"
                        >
                          <div className="min-w-0">
                            <span className={leaf.done ? 'line-through text-[var(--text-tertiary)]' : ''}>
                              {leaf.text}
                            </span>
                            {leaf.meta && (
                              <span className="ml-2 text-[11px] text-[var(--text-secondary)]">({leaf.meta})</span>
                            )}
                          </div>
                          {leaf.elapsedMs !== undefined && onJumpToTimestamp && (
                            <button
                              type="button"
                              onClick={() => onJumpToTimestamp(leaf.elapsedMs!)}
                              className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] text-[10.5px] font-mono text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                              title={t('qa.jumpToTranscript')}
                            >
                              <Clock className="w-2.5 h-2.5" />
                              {formatClock(leaf.elapsedMs)}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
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
