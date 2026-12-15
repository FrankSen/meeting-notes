import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sparkles,
  Copy,
  Download,
  Pause,
  Play,
  Square,
  Check,
  Mic,
  Volume2,
  FileText,
  NotebookPen,
  ListChecks,
  AlertTriangle,
  HelpCircle,
  CheckCircle2,
  PictureInPicture2,
} from 'lucide-react';
import type {
  LiveInterim,
  MeetingRecord,
  MeetingSummaryRecord,
  RecordingState,
  SummaryProgress,
  TemplateInfo,
  TranscriptSegment,
} from '../types';
import { useI18n } from '../i18n';

interface Props {
  meeting: MeetingRecord;
  segments: TranscriptSegment[];
  summaries: MeetingSummaryRecord[];
  templates: TemplateInfo[];
  recordingState: RecordingState;
  audioLevels: { mic: number; system: number };
  interims: { me?: LiveInterim; other?: LiveInterim };
  summaryProgress: SummaryProgress | null;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onUpdateMeeting: (patch: { title?: string; userNotes?: string; templateId?: string }) => Promise<void>;
  onGenerateSummary: (templateId: string) => Promise<void>;
  generating: boolean;
  summaryError: string | null;
}

type DetailTab = 'summary' | 'transcript' | 'notes';

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const MeetingDetailView: React.FC<Props> = ({
  meeting,
  segments,
  summaries,
  templates,
  recordingState,
  audioLevels,
  interims,
  summaryProgress,
  onPause,
  onResume,
  onStop,
  onUpdateMeeting,
  onGenerateSummary,
  generating,
  summaryError,
}) => {
  const { lang, t } = useI18n();
  const isThisRecording =
    recordingState.status !== 'idle' && recordingState.meetingId === meeting.id;

  const [tab, setTab] = useState<DetailTab>(isThisRecording ? 'transcript' : summaries.length ? 'summary' : 'transcript');
  const [titleDraft, setTitleDraft] = useState(meeting.title);
  const [notesDraft, setNotesDraft] = useState(meeting.userNotes);
  const [notesSavedHint, setNotesSavedHint] = useState(false);
  const [templateId, setTemplateId] = useState(meeting.templateId || 'auto');
  const [speakerFilter, setSpeakerFilter] = useState<'all' | 'me' | 'other'>('all');
  const [viewRawMd, setViewRawMd] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [elapsedTick, setElapsedTick] = useState(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTitleDraft(meeting.title);
    setNotesDraft(meeting.userNotes);
    setTemplateId(meeting.templateId || 'auto');
  }, [meeting.id, meeting.title, meeting.userNotes, meeting.templateId]);

  useEffect(() => {
    if (isThisRecording) {
      setTab('transcript');
    } else if (summaries.length > 0) {
      setTab('summary');
    }
  }, [meeting.id]);

  // Automatically switch to the Summary tab when post-recording auto-summary kicks off
  useEffect(() => {
    if (!isThisRecording && generating) {
      setTab('summary');
    }
  }, [isThisRecording, generating]);

  useEffect(() => {
    if (!isThisRecording || recordingState.status !== 'recording') return;
    const timer = setInterval(() => setElapsedTick((v) => v + 1), 1000);
    return () => clearInterval(timer);
  }, [isThisRecording, recordingState.status]);

  useEffect(() => {
    if (isThisRecording && tab === 'transcript') {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [segments.length, interims.me?.text, interims.other?.text, isThisRecording, tab]);

  const activeSummary = summaries[0] ?? null;
  const parsedSummary = useMemo(() => {
    if (!activeSummary?.summaryJson) return null;
    try {
      return JSON.parse(activeSummary.summaryJson);
    } catch {
      return null;
    }
  }, [activeSummary]);

  const groupedTemplates = useMemo(() => {
    const groups = new Map<string, TemplateInfo[]>();
    for (const item of templates) {
      const groupName = lang === 'en' && item.groupEn ? item.groupEn : item.group;
      const list = groups.get(groupName) ?? [];
      list.push(item);
      groups.set(groupName, list);
    }
    return Array.from(groups.entries());
  }, [templates, lang]);

  const filteredSegments = useMemo(() => {
    if (speakerFilter === 'all') return segments;
    return segments.filter((s) => s.speaker === speakerFilter);
  }, [segments, speakerFilter]);

  const liveElapsedMs = useMemo(() => {
    void elapsedTick;
    if (!isThisRecording) return meeting.durationMs;
    if (!recordingState.startedAt) return recordingState.elapsedMs;
    if (recordingState.status === 'paused') return recordingState.elapsedMs;
    return Math.max(recordingState.elapsedMs, Date.now() - recordingState.startedAt);
  }, [isThisRecording, meeting.durationMs, recordingState, elapsedTick]);

  const handleCopy = async () => {
    await window.meetingApi.copyMarkdown({ meetingId: meeting.id, includeTranscript: false });
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleExport = async (format: 'markdown' | 'txt' | 'json' | 'pdf') => {
    setExportOpen(false);
    const res = await window.meetingApi.exportMeeting({
      meetingId: meeting.id,
      format,
      includeTranscript: true,
    });
    if (res.ok && res.filePath) {
      setExportToast(`${t('detail.exportedTo')}: ${res.filePath}`);
      setTimeout(() => setExportToast(null), 3200);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--bg-main)]">
      {/* Top Meeting Header */}
      <div className="px-7 pt-5 pb-4 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                if (titleDraft.trim() && titleDraft.trim() !== meeting.title) {
                  void onUpdateMeeting({ title: titleDraft.trim() });
                }
              }}
              className="w-full bg-transparent text-[20px] font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-border)] rounded-lg px-1.5 -ml-1.5 truncate"
            />
            <div className="mt-1 flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <span>{new Date(meeting.startedAt).toLocaleString()}</span>
              <span>·</span>
              <span>{formatClock(liveElapsedMs)}</span>
              <span>·</span>
              <span>
                {segments.length} {t('sidebar.segmentsCount')}
              </span>
            </div>
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {!isThisRecording && (
              <>
                <select
                  value={templateId}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    void onUpdateMeeting({ templateId: e.target.value });
                  }}
                  className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] max-w-[185px] focus:outline-none focus:border-[var(--accent-primary)]"
                  title={t('detail.template')}
                >
                  {groupedTemplates.map(([group, list]) => (
                    <optgroup key={group} label={group}>
                      {list.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {lang === 'en' && tpl.nameEn ? `${tpl.nameEn} (${tpl.name})` : tpl.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <button
                  disabled={generating || (segments.length === 0 && !notesDraft.trim())}
                  onClick={() => {
                    setTab('summary');
                    void onGenerateSummary(templateId);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-xs font-medium text-[var(--on-accent)] shadow-sm transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generating ? t('detail.generating') : activeSummary ? t('detail.regenerate') : t('detail.generate')}
                </button>

                <button
                  onClick={() => void handleCopy()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-primary)] transition-colors"
                  title={t('detail.copyMd')}
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? t('detail.copied') : t('detail.copyMd')}
                </button>

                <div className="relative">
                  <button
                    onClick={() => setExportOpen((v) => !v)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-primary)] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {exportOpen && (
                    <div
                      className="absolute right-0 mt-1.5 w-40 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] py-1 z-30 text-xs"
                      style={{ boxShadow: 'var(--shadow-modal)' }}
                    >
                      <button
                        onClick={() => void handleExport('markdown')}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]"
                      >
                        {t('detail.exportMd')} (.md)
                      </button>
                      <button
                        onClick={() => void handleExport('pdf')}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]"
                      >
                        {t('detail.exportPdf')} (.pdf)
                      </button>
                      <button
                        onClick={() => void handleExport('txt')}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]"
                      >
                        {t('detail.exportTxt')} (.txt)
                      </button>
                      <button
                        onClick={() => void handleExport('json')}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]"
                      >
                        {t('detail.exportJson')} (.json)
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Active Recording Control Strip */}
        {isThisRecording && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
            <div className="flex items-center gap-3">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  recordingState.status === 'recording' ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {recordingState.status === 'recording' ? t('detail.recording') : t('detail.paused')}
              </span>
              <span className="font-mono text-xs font-medium text-[var(--accent-primary)]">
                {formatClock(liveElapsedMs)}
              </span>

              {/* Dual-channel live meters */}
              <div className="hidden md:flex items-center gap-3 ml-2 text-[11px] text-[var(--text-secondary)]">
                <span className="flex items-center gap-1.5">
                  <Mic className="w-3 h-3 text-[var(--accent-primary)]" />
                  {t('detail.mic')}
                  <span className="w-14 h-1.5 rounded-full bg-[var(--bg-item-surface)] overflow-hidden">
                    <span
                      className="block h-full bg-[var(--accent-primary)] transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.round(audioLevels.mic * 160))}%` }}
                    />
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Volume2 className="w-3 h-3 text-sky-500" />
                  {t('detail.systemAudio')}
                  <span className="w-14 h-1.5 rounded-full bg-[var(--bg-item-surface)] overflow-hidden">
                    <span
                      className="block h-full bg-sky-500 transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.round(audioLevels.system * 160))}%` }}
                    />
                  </span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => void window.meetingApi.minimizeToOverlay()}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                title={t('topbar.minimizeToOverlay')}
              >
                <PictureInPicture2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                {t('detail.floatBtn')}
              </button>

              {recordingState.status === 'recording' ? (
                <button
                  onClick={onPause}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                >
                  <Pause className="w-3.5 h-3.5" /> {t('detail.pause')}
                </button>
              ) : (
                <button
                  onClick={onResume}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-xs font-medium text-[var(--on-accent)] transition-colors"
                >
                  <Play className="w-3.5 h-3.5" /> {t('detail.resume')}
                </button>
              )}

              <button
                onClick={onStop}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-xs font-medium text-white transition-colors"
              >
                <Square className="w-3 h-3 fill-current" /> {t('detail.stop')}
              </button>
            </div>
          </div>
        )}

        {recordingState.warning && isThisRecording && (
          <div className="mt-2.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
            {recordingState.warning}
          </div>
        )}

        {exportToast && (
          <div className="mt-2.5 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
            {exportToast}
          </div>
        )}

        {/* Sub-Navigation Pills */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            {(
              [
                ['summary', t('detail.tab.summary'), Sparkles],
                ['transcript', `${t('detail.tab.transcript')} (${segments.length})`, FileText],
                ['notes', t('detail.tab.notes'), NotebookPen],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {tab === 'transcript' && (
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px]">
              {(
                [
                  ['all', lang === 'en' ? 'All' : '全部'],
                  ['me', t('detail.speakerMe')],
                  ['other', t('detail.speakerOther')],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setSpeakerFilter(key)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                    speakerFilter === key
                      ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {tab === 'summary' && activeSummary && (
            <button
              onClick={() => setViewRawMd((v) => !v)}
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors"
            >
              {viewRawMd ? (lang === 'en' ? 'Structured View' : '结构化视图') : 'Markdown'}
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto px-7 py-6">
        <div className="max-w-4xl mx-auto">
          {/* SUMMARY TAB */}
          {tab === 'summary' && (
            <div className="space-y-4">
              {generating && summaryProgress && summaryProgress.meetingId === meeting.id && (
                <div className="settings-card p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-pulse" />
                      {summaryProgress.detail}
                    </span>
                    <span className="text-[var(--accent-primary)]">{summaryProgress.progress}%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-input)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent-primary)] transition-all duration-300"
                      style={{ width: `${summaryProgress.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {summaryError && (
                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
                  {summaryError}
                </div>
              )}

              {!activeSummary ? (
                <div className="settings-card p-10 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--accent-soft)] flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-[var(--accent-primary)]" />
                  </div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">{t('detail.noSummaryTitle')}</h3>
                  <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                    {t('detail.noSummaryDesc')}
                  </p>
                </div>
              ) : viewRawMd || !parsedSummary ? (
                <div className="settings-card p-6 mn-markdown">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeSummary.markdown}</ReactMarkdown>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Overview Card */}
                  <div className="settings-card p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {lang === 'en' ? 'Meeting Overview' : '会议总览'}
                      </h3>
                      <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] font-medium">
                        {activeSummary.provider} / {activeSummary.model}
                      </span>
                    </div>
                    <p className="text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                      {parsedSummary.overview || activeSummary.overview || parsedSummary.tldr?.join(' ')}
                    </p>
                  </div>

                  {/* Sections */}
                  {Array.isArray(parsedSummary.sections) && parsedSummary.sections.length > 0 && (
                    <div className="settings-card p-6 space-y-5">
                      {parsedSummary.sections.map((sec: any, idx: number) =>
                        sec.bullets?.length ? (
                          <div key={idx} className="space-y-2">
                            <h4 className="text-[14px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                              <span className="w-1.5 h-4 rounded-full bg-[var(--accent-primary)]" />
                              {sec.title}
                            </h4>
                            <ul className="space-y-1.5 pl-4 list-disc text-[13px] text-[var(--text-primary)] leading-relaxed">
                              {sec.bullets.map((b: any, bi: number) => (
                                <li key={bi}>{b.text}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null,
                      )}
                    </div>
                  )}

                  {/* Decisions & Action Items Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Array.isArray(parsedSummary.decisions) && parsedSummary.decisions.length > 0 && (
                      <div className="settings-card p-5 space-y-3">
                        <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          {lang === 'en' ? 'Key Decisions' : '关键决策'}
                        </h4>
                        <ul className="space-y-2 text-xs text-[var(--text-primary)] leading-relaxed">
                          {parsedSummary.decisions.map((d: any, i: number) => (
                            <li key={i} className="flex gap-2">
                              <span className="text-emerald-500 shrink-0">•</span>
                              <span>
                                {d.text}
                                {d.owner && (
                                  <span className="ml-1.5 text-[var(--text-secondary)]">({d.owner})</span>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {Array.isArray(parsedSummary.actionItems) && parsedSummary.actionItems.length > 0 && (
                      <div className="settings-card p-5 space-y-3">
                        <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                          <ListChecks className="w-4 h-4 text-[var(--accent-primary)]" />
                          {lang === 'en' ? 'Action Items' : '待办事项'}
                        </h4>
                        <ul className="space-y-2 text-xs text-[var(--text-primary)] leading-relaxed">
                          {parsedSummary.actionItems.map((a: any, i: number) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="mt-0.5 w-3.5 h-3.5 rounded border border-[var(--border-muted)] shrink-0" />
                              <div>
                                <div>{a.text}</div>
                                {(a.owner || a.deadline) && (
                                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                    {[a.owner, a.deadline].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Open Questions & Risks */}
                  {((parsedSummary.openQuestions?.length ?? 0) > 0 || (parsedSummary.risks?.length ?? 0) > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {parsedSummary.openQuestions?.length > 0 && (
                        <div className="settings-card p-5 space-y-2.5">
                          <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            <HelpCircle className="w-4 h-4 text-sky-500" />
                            {lang === 'en' ? 'Open Questions' : '待确认问题'}
                          </h4>
                          <ul className="space-y-1.5 text-xs text-[var(--text-primary)] leading-relaxed">
                            {parsedSummary.openQuestions.map((q: any, i: number) => (
                              <li key={i}>• {q.text}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {parsedSummary.risks?.length > 0 && (
                        <div className="settings-card p-5 space-y-2.5">
                          <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-500" />
                            {lang === 'en' ? 'Risks & Blockers' : '风险与阻塞'}
                          </h4>
                          <ul className="space-y-1.5 text-xs text-[var(--text-primary)] leading-relaxed">
                            {parsedSummary.risks.map((r: any, i: number) => (
                              <li key={i}>• {r.text}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TRANSCRIPT TAB */}
          {tab === 'transcript' && (
            <div className="space-y-2.5">
              {filteredSegments.length === 0 && !interims.me && !interims.other ? (
                <div className="settings-card p-10 text-center text-xs text-[var(--text-secondary)]">
                  {t('detail.noTranscript')}
                </div>
              ) : (
                <>
                  {filteredSegments.map((seg) => {
                    const isMe = seg.speaker === 'me';
                    return (
                      <div key={seg.id} className="settings-card px-4 py-3 flex items-start gap-3">
                        <span
                          className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold"
                          style={{
                            backgroundColor: isMe ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                            color: isMe ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
                          }}
                        >
                          {seg.speakerLabel || (isMe ? t('detail.speakerMe') : t('detail.speakerOther'))}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
                            {seg.text}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] font-mono text-[var(--text-tertiary)] mt-0.5">
                          {formatClock(Math.max(0, seg.timestampMs - meeting.startedAt))}
                        </span>
                      </div>
                    );
                  })}

                  {[interims.me, interims.other].filter(Boolean).map((iv) => {
                    if (!iv || iv.meetingId !== meeting.id) return null;
                    const isMe = iv.speaker === 'me';
                    return (
                      <div
                        key={`interim-${iv.speaker}`}
                        className="settings-card px-4 py-3 flex items-start gap-3 opacity-80 border-dashed"
                      >
                        <span
                          className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold"
                          style={{
                            backgroundColor: isMe ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                            color: isMe ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
                          }}
                        >
                          {iv.speakerLabel} · {t('detail.interim')}
                        </span>
                        <p className="flex-1 text-[13px] italic text-[var(--text-secondary)] leading-relaxed">
                          {iv.text}
                        </p>
                      </div>
                    );
                  })}
                  <div ref={transcriptEndRef} />
                </>
              )}
            </div>
          )}

          {/* NOTES TAB */}
          {tab === 'notes' && (
            <div className="settings-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>{t('detail.notesHint')}</span>
                {notesSavedHint && (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> {t('detail.notesSaved')}
                  </span>
                )}
              </div>
              <textarea
                rows={16}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={async () => {
                  if (notesDraft !== meeting.userNotes) {
                    await onUpdateMeeting({ userNotes: notesDraft });
                    setNotesSavedHint(true);
                    setTimeout(() => setNotesSavedHint(false), 1800);
                  }
                }}
                placeholder={t('detail.notesPlaceholder')}
                className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-4 text-[13.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)] resize-y"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
