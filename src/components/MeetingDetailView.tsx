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
  PanelLeftClose,
  PanelLeftOpen,
  MessageCircleQuestion,
  RefreshCw,
  Clock,
  Search,
  Zap,
  Quote,
  Network,
  BookOpen,
  Pencil,
  Save,
  X,
  Plus,
  Trash2,
  Users,
  ArrowUpDown,
  AlignJustify,
  List,
  Keyboard,
  Languages,
} from 'lucide-react';
import type {
  LiveInterim,
  MeetingRecord,
  MeetingSummaryRecord,
  QaActionType,
  RecordingState,
  SummaryProgress,
  TemplateInfo,
  TranscriptSegment,
} from '../types';
import { useI18n } from '../i18n';
import { MeetingMindMapView } from './MeetingMindMapView';
import { MeetingChaptersView } from './MeetingChaptersView';
import { MeetingAudioPlayer } from './MeetingAudioPlayer';
import { groupTranscriptSegments, type TranscriptDisplayGroup } from '../utils/transcriptGrouping';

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
  onToggleActionItem: (summaryId: string, index: number, status: 'open' | 'done') => Promise<void>;
  onUpdateSummary: (summaryId: string, summaryJson: string) => Promise<void>;
  onRenameSpeaker: (oldLabel: string, newLabel: string) => Promise<void>;
  onUpdateTranscriptSegment: (segmentIds: number[], text: string) => Promise<void>;
  onDeleteTranscriptSegments: (segmentIds: number[]) => Promise<void>;
  generating: boolean;
  summaryError: string | null;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  qaOpen: boolean;
  onToggleQa: () => void;
  onAskAi?: (question: string, actionType?: QaActionType) => void;
  jumpToTimestamp?: { ms: number; seq: number } | null;
}

type DetailTab = 'summary' | 'mindmap' | 'chapters' | 'transcript' | 'notes';

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function getEvidenceElapsedMs(
  evidence: Array<{ timestampMs?: number; quote?: string }> | undefined,
  fallbackTs: number | undefined,
  meetingStartedAt: number,
): { elapsedMs: number; quote?: string } | null {
  const first = Array.isArray(evidence) ? evidence.find((e) => typeof e?.timestampMs === 'number' && e.timestampMs > 0) : null;
  const ts = first?.timestampMs ?? (typeof fallbackTs === 'number' && fallbackTs > 0 ? fallbackTs : undefined);
  if (ts === undefined) return null;
  // Clock-time timestamps (> 1e12) convert to elapsed; elapsed timestamps stay as-is
  const elapsedMs = ts > 1_000_000_000_000 ? Math.max(0, ts - meetingStartedAt) : Math.max(0, ts);
  return { elapsedMs, quote: first?.quote };
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  if (parts.length <= 1) return text;
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={i}
        className="px-0.5 rounded bg-amber-300/60 dark:bg-amber-400/30 text-[var(--text-primary)] font-medium"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    ),
  );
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
  onToggleActionItem,
  onUpdateSummary,
  onRenameSpeaker,
  onUpdateTranscriptSegment,
  onDeleteTranscriptSegments,
  generating,
  summaryError,
  sidebarCollapsed,
  onToggleSidebar,
  qaOpen,
  onToggleQa,
  onAskAi,
  jumpToTimestamp,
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
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [highlightSegId, setHighlightSegId] = useState<number | null>(null);
  const [viewRawMd, setViewRawMd] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [elapsedTick, setElapsedTick] = useState(0);
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState<any>(null);
  const [savingSummary, setSavingSummary] = useState(false);
  const [renamingSpeaker, setRenamingSpeaker] = useState<string | null>(null);
  const [speakerNameDraft, setSpeakerNameDraft] = useState('');
  const [transcriptMode, setTranscriptMode] = useState<'merged' | 'raw'>(() => {
    try {
      return localStorage.getItem('mn.transcript.mode') === 'raw' ? 'raw' : 'merged';
    } catch {
      return 'merged';
    }
  });
  const [transcriptOrder, setTranscriptOrder] = useState<'asc' | 'desc'>(() => {
    try {
      return localStorage.getItem('mn.transcript.order') === 'desc' ? 'desc' : 'asc';
    } catch {
      return 'asc';
    }
  });
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [editingGroupKey, setEditingGroupKey] = useState<string | null>(null);
  const [editingGroupText, setEditingGroupText] = useState('');
  const [copiedGroupKey, setCopiedGroupKey] = useState<string | null>(null);
  const [copiedAllTranscript, setCopiedAllTranscript] = useState(false);
  const [audioSeekRequest, setAudioSeekRequest] = useState<{ ms: number; seq: number } | null>(null);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [translateTarget, setTranslateTarget] = useState<'en' | 'zh-CN'>('en');
  const [translateMode, setTranslateMode] = useState<'side-by-side' | 'only'>('side-by-side');
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [translationCache, setTranslationCache] = useState<Record<string, string>>({});
  const [copiedTranslation, setCopiedTranslation] = useState(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptTopRef = useRef<HTMLDivElement | null>(null);
  const groupRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const isMac = typeof window !== 'undefined' && window.meetingApi?.platform === 'darwin';

  useEffect(() => {
    setTitleDraft(meeting.title);
    setNotesDraft(meeting.userNotes);
    setTemplateId(meeting.templateId || 'auto');
    setTranscriptQuery('');
    setHighlightSegId(null);
    setEditingSummary(false);
    setSummaryDraft(null);
    setRenamingSpeaker(null);
    setSelectedGroupKey(null);
    setEditingGroupKey(null);
    setEditingGroupText('');
    setAudioSeekRequest(null);
    setTranslateOpen(false);
    setTranslateError(null);
  }, [meeting.id, meeting.title, meeting.userNotes, meeting.templateId]);

  const toggleTranscriptMode = (mode: 'merged' | 'raw') => {
    setTranscriptMode(mode);
    setEditingGroupKey(null);
    try {
      localStorage.setItem('mn.transcript.mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const toggleTranscriptOrder = () => {
    setTranscriptOrder((prev) => {
      const next = prev === 'asc' ? 'desc' : 'asc';
      try {
        localStorage.setItem('mn.transcript.order', next);
      } catch {
        // ignore
      }
      return next;
    });
  };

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
      if (transcriptOrder === 'desc') {
        transcriptTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [segments.length, interims.me?.text, interims.other?.text, isThisRecording, tab, transcriptOrder]);

  const groupedTranscripts = useMemo<TranscriptDisplayGroup[]>(() => {
    const grouped = groupTranscriptSegments(segments, { mode: transcriptMode });
    const q = transcriptQuery.trim().toLowerCase();
    const filtered = grouped.filter((g) => {
      if (speakerFilter !== 'all' && g.speaker !== speakerFilter) return false;
      if (q && !g.text.toLowerCase().includes(q) && !g.speakerLabel.toLowerCase().includes(q)) return false;
      return true;
    });
    return transcriptOrder === 'desc' ? [...filtered].reverse() : filtered;
  }, [segments, transcriptMode, speakerFilter, transcriptQuery, transcriptOrder]);

  const requestAudioSeek = (elapsedMs: number) => {
    if (!meeting.audioPath || isThisRecording) return;
    setAudioSeekRequest((prev) => ({ ms: elapsedMs, seq: (prev?.seq ?? 0) + 1 }));
  };

  const jumpToElapsed = (elapsedMs: number) => {
    requestAudioSeek(elapsedMs);
    if (segments.length === 0) return;
    setSpeakerFilter('all');
    setTranscriptQuery('');
    setTab('transcript');

    const startBase = meeting.startedAt || segments[0].timestampMs || 0;
    const targetClock = startBase + elapsedMs;
    let best = segments[0];
    let bestDiff = Math.abs(best.timestampMs - targetClock);
    for (const seg of segments) {
      const diff = Math.abs(seg.timestampMs - targetClock);
      if (diff < bestDiff) {
        best = seg;
        bestDiff = diff;
      }
    }
    setHighlightSegId(best.id);
    setTimeout(() => {
      // Find whichever display group currently contains best.id
      const allGroups = groupTranscriptSegments(segments, { mode: transcriptMode });
      const targetGroup = allGroups.find((g) => g.segmentIds.includes(best.id));
      const el = targetGroup ? groupRefs.current.get(targetGroup.key) : undefined;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    setTimeout(() => {
      setHighlightSegId((prev) => (prev === best.id ? null : prev));
    }, 2800);
  };

  useEffect(() => {
    if (!jumpToTimestamp) return;
    jumpToElapsed(jumpToTimestamp.ms);
  }, [jumpToTimestamp?.seq]);

  const activeSummary = summaries[0] ?? null;
  const parsedSummary = useMemo(() => {
    if (!activeSummary?.summaryJson) return null;
    try {
      return JSON.parse(activeSummary.summaryJson);
    } catch {
      return null;
    }
  }, [activeSummary]);

  const generationDurationSec = useMemo(() => {
    const ms = parsedSummary?.generation?.durationMs;
    if (typeof ms !== 'number' || ms <= 0) return null;
    return (ms / 1000).toFixed(1);
  }, [parsedSummary]);

  const suggestedQuestions: string[] = useMemo(() => {
    if (Array.isArray(parsedSummary?.suggestedQuestions)) {
      return parsedSummary.suggestedQuestions.filter((q: unknown) => typeof q === 'string' && q.trim()).slice(0, 4);
    }
    return [];
  }, [parsedSummary]);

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

  const distinctSpeakers = useMemo(() => {
    const map = new Map<string, { label: string; speaker: 'me' | 'other'; count: number }>();
    for (const seg of segments) {
      const label = seg.speakerLabel || (seg.speaker === 'me' ? t('detail.speakerMe') : t('detail.speakerOther'));
      const existing = map.get(label);
      if (existing) existing.count++;
      else map.set(label, { label, speaker: seg.speaker, count: 1 });
    }
    return Array.from(map.values());
  }, [segments, t]);

  const startEditingSummary = () => {
    if (!parsedSummary) return;
    setSummaryDraft(JSON.parse(JSON.stringify(parsedSummary)));
    setViewRawMd(false);
    setEditingSummary(true);
  };

  const handleSaveSummaryDraft = async () => {
    if (!activeSummary || !summaryDraft) return;
    setSavingSummary(true);
    try {
      await onUpdateSummary(activeSummary.id, JSON.stringify(summaryDraft));
      setEditingSummary(false);
      setSummaryDraft(null);
    } finally {
      setSavingSummary(false);
    }
  };

  const commitRenameSpeaker = async (oldLabel: string) => {
    const clean = speakerNameDraft.trim();
    setRenamingSpeaker(null);
    setSpeakerNameDraft('');
    if (!clean || clean === oldLabel) return;
    await onRenameSpeaker(oldLabel, clean);
  };

  const handleCopyGroup = async (grp: TranscriptDisplayGroup) => {
    try {
      await navigator.clipboard.writeText(grp.text);
      setCopiedGroupKey(grp.key);
      setTimeout(() => setCopiedGroupKey((prev) => (prev === grp.key ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAllTranscript = async () => {
    if (groupedTranscripts.length === 0) return;
    const lines = groupedTranscripts.map((grp) => {
      const ts = formatClock(Math.max(0, grp.startTimestampMs - meeting.startedAt));
      const who = grp.speakerLabel || (grp.speaker === 'me' ? t('detail.speakerMe') : t('detail.speakerOther'));
      return `[${ts}] ${who}：${grp.text}`;
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setCopiedAllTranscript(true);
      setTimeout(() => setCopiedAllTranscript(false), 1800);
    } catch {
      // ignore
    }
  };

  const startEditGroup = (grp: TranscriptDisplayGroup) => {
    setSelectedGroupKey(grp.key);
    setEditingGroupKey(grp.key);
    setEditingGroupText(grp.text);
  };

  const saveEditGroup = async (grp: TranscriptDisplayGroup) => {
    const clean = editingGroupText.trim();
    setEditingGroupKey(null);
    setEditingGroupText('');
    if (!clean || clean === grp.text) return;
    await onUpdateTranscriptSegment(grp.segmentIds, clean);
  };

  // Keyboard shortcuts on Transcript tab:
  //   E = edit selected paragraph/segment
  //   C = copy selected paragraph/segment (when no text selection)
  //   Cmd/Ctrl + Shift + C = copy full transcript
  useEffect(() => {
    if (tab !== 'transcript') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handleCopyAllTranscript();
        return;
      }

      if (!selectedGroupKey || editingGroupKey) return;
      const selected = groupedTranscripts.find((g) => g.key === selectedGroupKey);
      if (!selected) return;

      if (!mod && !e.altKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        startEditGroup(selected);
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'c') {
        const activeSelection = window.getSelection()?.toString();
        if (!activeSelection) {
          e.preventDefault();
          void handleCopyGroup(selected);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, selectedGroupKey, editingGroupKey, groupedTranscripts, isMac]);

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

  const detectDefaultTranslateTarget = (): 'en' | 'zh-CN' => {
    const sample = activeSummary?.markdown || segments.slice(0, 10).map((s) => s.text).join(' ');
    const cjkCount = (sample.match(/[\u4E00-\u9FFF]/g) || []).length;
    return cjkCount >= Math.max(8, sample.length * 0.15) ? 'en' : 'zh-CN';
  };

  const runTranslate = async (target: 'en' | 'zh-CN') => {
    const cacheKey = `${meeting.id}:${activeSummary?.id || 'transcript'}:${target}`;
    setTranslateTarget(target);
    setTranslateOpen(true);
    setTranslateError(null);
    if (translationCache[cacheKey]) return;

    setTranslating(true);
    try {
      const res = await window.meetingApi.translateMeeting({ meetingId: meeting.id, targetLang: target });
      if (res.ok && res.translatedMarkdown) {
        setTranslationCache((prev) => ({ ...prev, [cacheKey]: res.translatedMarkdown! }));
      } else {
        setTranslateError(res.error || t('translate.error'));
      }
    } finally {
      setTranslating(false);
    }
  };

  const handleToggleTranslate = () => {
    if (translateOpen) {
      setTranslateOpen(false);
      return;
    }
    const target = detectDefaultTranslateTarget();
    setTab('summary');
    void runTranslate(target);
  };

  const activeTranslationKey = `${meeting.id}:${activeSummary?.id || 'transcript'}:${translateTarget}`;
  const activeTranslatedText = translationCache[activeTranslationKey] || '';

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

  const renderEvidenceChip = (
    evidence: Array<{ timestampMs?: number; quote?: string }> | undefined,
    fallbackTs?: number,
  ) => {
    const ref = getEvidenceElapsedMs(evidence, fallbackTs, meeting.startedAt);
    if (!ref || segments.length === 0) return null;
    return (
      <button
        type="button"
        onClick={() => jumpToElapsed(ref.elapsedMs)}
        title={ref.quote ? `“${ref.quote}” — ${t('qa.jumpToTranscript')}` : t('qa.jumpToTranscript')}
        className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] text-[10.5px] font-mono text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors align-baseline"
      >
        <Quote className="w-2.5 h-2.5" />
        {formatClock(ref.elapsedMs)}
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[var(--bg-main)]">
      {/* Top Meeting Header */}
      <div className="px-6 pt-4 pb-3.5 bg-[var(--bg-elevated)] border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={onToggleSidebar}
              className="mt-0.5 p-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
              title={sidebarCollapsed ? t('layout.expandSidebar') : t('layout.collapseSidebar')}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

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
                className="w-full bg-transparent text-[19px] font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-border)] rounded-lg px-1.5 -ml-1.5 truncate"
              />
              <div className="mt-0.5 flex items-center flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                <span>{new Date(meeting.startedAt).toLocaleString()}</span>
                <span>·</span>
                <span>{formatClock(liveElapsedMs)}</span>
                <span>·</span>
                <span>
                  {segments.length} {t('sidebar.segmentsCount')}
                </span>
                {generationDurationSec && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] font-medium">
                      <Zap className="w-3 h-3" />
                      {generationDurationSec}s
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right compact controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!isThisRecording && (
              <>
                <button
                  type="button"
                  disabled={!activeSummary && segments.length === 0}
                  onClick={handleToggleTranslate}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium disabled:opacity-40 transition-colors ${
                    translateOpen
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]'
                  }`}
                  title={t('translate.btnHint')}
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{t('translate.btn')}</span>
                </button>

                <button
                  onClick={() => void handleCopy()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-primary)] transition-colors"
                  title={t('detail.copyMd')}
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden xl:inline">{copied ? t('detail.copied') : t('detail.copyMd')}</span>
                </button>

                <div className="relative">
                  <button
                    onClick={() => setExportOpen((v) => !v)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-primary)] transition-colors"
                    title={t('detail.exportMd')}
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

                <button
                  type="button"
                  onClick={onToggleQa}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                    qaOpen
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]'
                  }`}
                  title={qaOpen ? t('qa.collapse') : t('qa.open')}
                >
                  <MessageCircleQuestion className="w-3.5 h-3.5" />
                  <span>{t('qa.toggleBtn')}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Recording Control Strip */}
        {isThisRecording && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)]">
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

        {/* Sub-Navigation Pills (5 views: Summary | Mind Map | Chapters | Transcript | Notes) */}
        <div className="mt-3.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex p-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
            {(
              [
                ['summary', t('detail.tab.summary'), Sparkles],
                ['mindmap', t('detail.tab.mindmap'), Network],
                ['chapters', t('detail.tab.chapters'), BookOpen],
                ['transcript', `${t('detail.tab.transcript')} (${segments.length})`, FileText],
                ['notes', t('detail.tab.notes'), NotebookPen],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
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
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="relative">
                <Search className="w-3 h-3 text-[var(--text-tertiary)] absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={transcriptQuery}
                  onChange={(e) => setTranscriptQuery(e.target.value)}
                  placeholder={t('detail.searchTranscript')}
                  className="w-36 pl-7 pr-2.5 py-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              {/* Smart Paragraph Merge vs Raw Sentence Toggle */}
              <div className="inline-flex p-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px]">
                <button
                  type="button"
                  onClick={() => toggleTranscriptMode('merged')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg font-medium transition-colors ${
                    transcriptMode === 'merged'
                      ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  title={t('transcript.modeMergedHint')}
                >
                  <AlignJustify className="w-3 h-3" />
                  {t('transcript.modeMerged')}
                </button>
                <button
                  type="button"
                  onClick={() => toggleTranscriptMode('raw')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg font-medium transition-colors ${
                    transcriptMode === 'raw'
                      ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  title={t('transcript.modeRawHint')}
                >
                  <List className="w-3 h-3" />
                  {t('transcript.modeRaw')}
                </button>
              </div>

              {/* Sort Order Toggle: Newest First vs Oldest First */}
              <button
                type="button"
                onClick={toggleTranscriptOrder}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-medium transition-colors ${
                  transcriptOrder === 'desc'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={t('transcript.sortToggleHint')}
              >
                <ArrowUpDown className="w-3 h-3" />
                {transcriptOrder === 'desc' ? t('transcript.newestFirst') : t('transcript.oldestFirst')}
              </button>

              {/* Copy Full Transcript */}
              <button
                type="button"
                disabled={groupedTranscripts.length === 0}
                onClick={() => void handleCopyAllTranscript()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] disabled:opacity-40 text-[11px] font-medium text-[var(--text-primary)] transition-colors"
                title={`${t('transcript.copyAll')} (${isMac ? '⌘⇧C' : 'Ctrl+Shift+C'})`}
              >
                {copiedAllTranscript ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copiedAllTranscript ? t('detail.copied') : t('transcript.copyAll')}
              </button>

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
                    className={`px-2 py-1 rounded-lg font-medium transition-colors ${
                      speakerFilter === key
                        ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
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
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="max-w-4xl mx-auto space-y-4">
          {/* Local Audio Playback Card (when local WAV recording exists) */}
          {!isThisRecording && meeting.audioPath && (
            <MeetingAudioPlayer
              audioPath={meeting.audioPath}
              fallbackDurationMs={meeting.durationMs}
              speakers={distinctSpeakers}
              seekRequest={audioSeekRequest}
            />
          )}

          {/* Bilingual Translation Panel */}
          {translateOpen && !isThisRecording && (
            <div className="settings-card p-5 space-y-3 border-[var(--accent-border)]">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
                    <Languages className="w-4 h-4" />
                    {t('translate.panelTitle')}
                  </span>

                  <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px]">
                    <button
                      type="button"
                      onClick={() => void runTranslate('en')}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                        translateTarget === 'en'
                          ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {t('translate.toEn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void runTranslate('zh-CN')}
                      className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                        translateTarget === 'zh-CN'
                          ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {t('translate.toZh')}
                    </button>
                  </div>

                  {activeSummary && (
                    <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setTranslateMode('side-by-side')}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                          translateMode === 'side-by-side'
                            ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {t('translate.bilingual')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTranslateMode('only')}
                        className={`px-2 py-0.5 rounded-md font-medium transition-colors ${
                          translateMode === 'only'
                            ? 'bg-[var(--bg-card)] text-[var(--accent-primary)] shadow-sm'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {t('translate.translatedOnly')}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {activeTranslatedText && (
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(activeTranslatedText);
                        setCopiedTranslation(true);
                        setTimeout(() => setCopiedTranslation(false), 1600);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--bg-row-hover)] text-[11px] text-[var(--text-primary)]"
                    >
                      {copiedTranslation ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      {copiedTranslation ? t('detail.copied') : t('qa.copy')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTranslateOpen(false)}
                    className="p-1 rounded-lg hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {translating ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--accent-primary)]">
                  <Sparkles className="w-4 h-4 animate-pulse" />
                  {t('translate.loading')}
                </div>
              ) : translateError ? (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
                  {translateError}
                </div>
              ) : activeTranslatedText ? (
                translateMode === 'side-by-side' && activeSummary ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                    <div className="p-4 rounded-xl bg-[var(--bg-input)]/70 border border-[var(--border-subtle)] mn-markdown mn-markdown-compact max-h-[420px] overflow-y-auto">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)] mb-2">
                        {t('translate.originalLabel')}
                      </div>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeSummary.markdown}</ReactMarkdown>
                    </div>
                    <div className="p-4 rounded-xl bg-[var(--accent-soft)]/50 border border-[var(--accent-border)] mn-markdown mn-markdown-compact max-h-[420px] overflow-y-auto">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-primary)] mb-2">
                        {translateTarget === 'en' ? 'English' : '简体中文'}
                      </div>
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeTranslatedText}</ReactMarkdown>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[var(--bg-input)]/60 border border-[var(--border-subtle)] mn-markdown mn-markdown-compact max-h-[440px] overflow-y-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeTranslatedText}</ReactMarkdown>
                  </div>
                )
              ) : null}
            </div>
          )}
          {/* SUMMARY TAB */}
          {tab === 'summary' && (
            <div className="space-y-4">
              {/* Inline Summary Toolbar (Template Selector + Generate/Regenerate — inspired by DingTalk Tingji) */}
              {!isThisRecording && (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span className="text-[var(--text-secondary)]">{t('detail.templatePrefix')}</span>
                      <select
                        value={templateId}
                        onChange={(e) => {
                          setTemplateId(e.target.value);
                          void onUpdateMeeting({ templateId: e.target.value });
                        }}
                        className="bg-transparent font-medium text-[var(--text-primary)] max-w-[180px] focus:outline-none cursor-pointer"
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
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeSummary && parsedSummary && !editingSummary && (
                      <button
                        type="button"
                        onClick={startEditingSummary}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        {t('detail.editSummary')}
                      </button>
                    )}
                    {editingSummary && (
                      <>
                        <button
                          type="button"
                          disabled={savingSummary}
                          onClick={() => void handleSaveSummaryDraft()}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-medium text-white shadow-sm transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingSummary ? t('detail.savingSummary') : t('sidebar.saveTitle')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSummary(false);
                            setSummaryDraft(null);
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs text-[var(--text-secondary)] transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                          {t('sidebar.cancelEdit')}
                        </button>
                      </>
                    )}
                    {!editingSummary && (
                      <button
                        disabled={generating || (segments.length === 0 && !notesDraft.trim())}
                        onClick={() => void onGenerateSummary(templateId)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-xs font-medium text-[var(--on-accent)] shadow-sm transition-colors"
                      >
                        {activeSummary ? (
                          <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {generating ? t('detail.generating') : activeSummary ? t('detail.regenerate') : t('detail.generate')}
                      </button>
                    )}
                  </div>
                </div>
              )}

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
              ) : editingSummary && summaryDraft ? (
                /* Inline Structured Summary Editor */
                <div className="space-y-4">
                  {/* Editable Overview */}
                  <div className="settings-card p-5 space-y-2.5">
                    <label className="block text-sm font-semibold text-[var(--text-primary)]">
                      {lang === 'en' ? 'Meeting Overview' : '会议总览'}
                    </label>
                    <textarea
                      rows={4}
                      value={summaryDraft.overview || ''}
                      onChange={(e) => setSummaryDraft({ ...summaryDraft, overview: e.target.value })}
                      className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3 text-[13px] leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>

                  {/* Editable Sections */}
                  <div className="settings-card p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {lang === 'en' ? 'Sections & Key Points' : '分章节要点'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSummaryDraft({
                            ...summaryDraft,
                            sections: [
                              ...(summaryDraft.sections || []),
                              {
                                id: `sec_${Date.now()}`,
                                title: lang === 'en' ? 'New Section' : '新增章节',
                                bullets: [{ text: '' }],
                                order: (summaryDraft.sections || []).length,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] text-xs font-medium"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('detail.addSection')}
                      </button>
                    </div>

                    {(summaryDraft.sections || []).map((sec: any, si: number) => (
                      <div key={si} className="p-3.5 rounded-xl bg-[var(--bg-input)]/70 border border-[var(--border-subtle)] space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={sec.title || ''}
                            onChange={(e) => {
                              const next = [...summaryDraft.sections];
                              next[si] = { ...next[si], title: e.target.value };
                              setSummaryDraft({ ...summaryDraft, sections: next });
                            }}
                            className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[13px] font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = summaryDraft.sections.filter((_: any, i: number) => i !== si);
                              setSummaryDraft({ ...summaryDraft, sections: next });
                            }}
                            className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {(sec.bullets || []).map((b: any, bi: number) => (
                            <div key={bi} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={b.text || ''}
                                onChange={(e) => {
                                  const next = [...summaryDraft.sections];
                                  const bullets = [...(next[si].bullets || [])];
                                  bullets[bi] = { ...bullets[bi], text: e.target.value };
                                  next[si] = { ...next[si], bullets };
                                  setSummaryDraft({ ...summaryDraft, sections: next });
                                }}
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...summaryDraft.sections];
                                  next[si] = {
                                    ...next[si],
                                    bullets: next[si].bullets.filter((_: any, i: number) => i !== bi),
                                  };
                                  setSummaryDraft({ ...summaryDraft, sections: next });
                                }}
                                className="p-1 rounded-lg text-[var(--text-tertiary)] hover:text-rose-500"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...summaryDraft.sections];
                              next[si] = { ...next[si], bullets: [...(next[si].bullets || []), { text: '' }] };
                              setSummaryDraft({ ...summaryDraft, sections: next });
                            }}
                            className="inline-flex items-center gap-1 text-[11.5px] text-[var(--accent-primary)] hover:underline pt-1"
                          >
                            <Plus className="w-3 h-3" /> {t('detail.addBullet')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Editable Decisions & Action Items */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="settings-card p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {lang === 'en' ? 'Key Decisions' : '关键决策'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSummaryDraft({
                              ...summaryDraft,
                              decisions: [...(summaryDraft.decisions || []), { text: '', confidence: 'high' }],
                            })
                          }
                          className="text-xs text-[var(--accent-primary)] inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Plus className="w-3 h-3" /> {t('detail.addItem')}
                        </button>
                      </div>
                      {(summaryDraft.decisions || []).map((d: any, i: number) => (
                        <div key={i} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={d.text || ''}
                            onChange={(e) => {
                              const next = [...summaryDraft.decisions];
                              next[i] = { ...next[i], text: e.target.value };
                              setSummaryDraft({ ...summaryDraft, decisions: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setSummaryDraft({
                                ...summaryDraft,
                                decisions: summaryDraft.decisions.filter((_: any, idx: number) => idx !== i),
                              })
                            }
                            className="p-1 text-[var(--text-tertiary)] hover:text-rose-500"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="settings-card p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {lang === 'en' ? 'Action Items' : '待办事项'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSummaryDraft({
                              ...summaryDraft,
                              actionItems: [
                                ...(summaryDraft.actionItems || []),
                                { text: '', owner: '', deadline: '', explicitness: 'explicit', confidence: 'high', status: 'open' },
                              ],
                            })
                          }
                          className="text-xs text-[var(--accent-primary)] inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Plus className="w-3 h-3" /> {t('detail.addItem')}
                        </button>
                      </div>
                      {(summaryDraft.actionItems || []).map((a: any, i: number) => (
                        <div key={i} className="p-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={a.text || ''}
                              onChange={(e) => {
                                const next = [...summaryDraft.actionItems];
                                next[i] = { ...next[i], text: e.target.value };
                                setSummaryDraft({ ...summaryDraft, actionItems: next });
                              }}
                              placeholder={lang === 'en' ? 'Task description' : '待办内容'}
                              className="flex-1 px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSummaryDraft({
                                  ...summaryDraft,
                                  actionItems: summaryDraft.actionItems.filter((_: any, idx: number) => idx !== i),
                                })
                              }
                              className="p-1 text-[var(--text-tertiary)] hover:text-rose-500"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={a.owner || ''}
                              onChange={(e) => {
                                const next = [...summaryDraft.actionItems];
                                next[i] = { ...next[i], owner: e.target.value };
                                setSummaryDraft({ ...summaryDraft, actionItems: next });
                              }}
                              placeholder={lang === 'en' ? 'Owner' : '负责人'}
                              className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                            />
                            <input
                              type="text"
                              value={a.deadline || ''}
                              onChange={(e) => {
                                const next = [...summaryDraft.actionItems];
                                next[i] = { ...next[i], deadline: e.target.value };
                                setSummaryDraft({ ...summaryDraft, actionItems: next });
                              }}
                              placeholder={lang === 'en' ? 'Deadline' : '截止时间'}
                              className="px-2 py-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : viewRawMd || !parsedSummary ? (
                <div className="settings-card p-6 mn-markdown">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeSummary.markdown}</ReactMarkdown>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Overview Card */}
                  <div className="settings-card p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {lang === 'en' ? 'Meeting Overview' : '会议总览'}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] font-medium">
                          {activeSummary.provider} / {activeSummary.model}
                        </span>
                      </div>
                    </div>
                    <p className="text-[13.5px] leading-relaxed text-[var(--text-primary)] whitespace-pre-line">
                      {parsedSummary.overview || activeSummary.overview || parsedSummary.tldr?.join(' ')}
                    </p>
                  </div>

                  {/* Sections */}
                  {Array.isArray(parsedSummary.sections) && parsedSummary.sections.length > 0 && (
                    <div className="settings-card p-5 space-y-5">
                      {parsedSummary.sections.map((sec: any, idx: number) =>
                        sec.bullets?.length ? (
                          <div key={idx} className="space-y-2 group/sec">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="text-[14px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                                <span className="w-1.5 h-4 rounded-full bg-[var(--accent-primary)]" />
                                {sec.title}
                              </h4>
                              {onAskAi && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAskAi(
                                      lang === 'en'
                                        ? `Deep-dive into "${sec.title}" with specific details and quotes from the transcript`
                                        : `帮我展开分析「${sec.title}」这部分讨论的具体细节、理由与原话`,
                                    )
                                  }
                                  className="opacity-0 group-hover/sec:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[11px] font-medium transition-opacity"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  {t('qa.askAboutSection')}
                                </button>
                              )}
                            </div>
                            <ul className="space-y-1.5 pl-4 list-disc text-[13px] text-[var(--text-primary)] leading-relaxed">
                              {sec.bullets.map((b: any, bi: number) => (
                                <li key={bi}>
                                  <span>{b.text}</span>
                                  {renderEvidenceChip(b.evidence)}
                                </li>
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
                                {renderEvidenceChip(d.evidence, d.timestampMs)}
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
                          {parsedSummary.actionItems.map((a: any, i: number) => {
                            const isDone = a.status === 'done';
                            return (
                              <li key={i} className="flex items-start gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onToggleActionItem(activeSummary.id, i, isDone ? 'open' : 'done')
                                  }
                                  className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    isDone
                                      ? 'bg-emerald-500 border-emerald-500 text-white'
                                      : 'border-[var(--border-muted)] hover:border-[var(--accent-primary)] bg-[var(--bg-input)]'
                                  }`}
                                  title={isDone ? t('detail.markOpen') : t('detail.markDone')}
                                >
                                  {isDone && <Check className="w-3 h-3 stroke-[2.5]" />}
                                </button>
                                <div className="min-w-0">
                                  <div className={isDone ? 'line-through text-[var(--text-tertiary)]' : ''}>
                                    {a.text}
                                    {renderEvidenceChip(a.evidence, a.sourceTimestampMs)}
                                  </div>
                                  {(a.owner || a.deadline) && (
                                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                      {[a.owner, a.deadline].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </li>
                            );
                          })}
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
                              <li key={i} className="group/item flex items-start justify-between gap-2">
                                <span>
                                  • {q.text}
                                  {renderEvidenceChip(q.evidence)}
                                </span>
                                {onAskAi && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAskAi(
                                        lang === 'en'
                                          ? `What context was discussed regarding: ${q.text}`
                                          : `关于「${q.text}」，会上具体讨论了哪些背景与信息？`,
                                      )
                                    }
                                    className="opacity-0 group-hover/item:opacity-100 shrink-0 text-[10.5px] text-[var(--accent-primary)] hover:underline"
                                  >
                                    {t('qa.askQuick')}
                                  </button>
                                )}
                              </li>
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
                              <li key={i} className="group/item flex items-start justify-between gap-2">
                                <span>
                                  • {r.text}
                                  {renderEvidenceChip(r.evidence)}
                                </span>
                                {onAskAi && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAskAi(
                                        lang === 'en'
                                          ? `Analyze the risk "${r.text}" and suggest mitigation steps based on the meeting`
                                          : `分析一下「${r.text}」这个风险的成因，并结合会议内容给出应对建议`,
                                      )
                                    }
                                    className="opacity-0 group-hover/item:opacity-100 shrink-0 text-[10.5px] text-[var(--accent-primary)] hover:underline"
                                  >
                                    {t('qa.askQuick')}
                                  </button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Q&A Banner when Right AI Panel is Collapsed */}
                  {!qaOpen && onAskAi && (
                    <div className="settings-card p-4 bg-[var(--accent-soft)] border-[var(--accent-border)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                          <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                          {t('qa.inlineBannerTitle')}
                        </div>
                        <button
                          type="button"
                          onClick={onToggleQa}
                          className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          {t('qa.open')} →
                        </button>
                      </div>
                      {suggestedQuestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {suggestedQuestions.slice(0, 3).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => onAskAi(q)}
                              className="px-3 py-1.5 rounded-full bg-[var(--bg-card)] hover:bg-[var(--bg-row-hover)] border border-[var(--border-subtle)] text-[11.5px] text-[var(--text-primary)] transition-colors"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MIND MAP / VIEWPOINT TREE TAB */}
          {tab === 'mindmap' && (
            <MeetingMindMapView
              title={meeting.title}
              meetingStartedAt={meeting.startedAt}
              parsedSummary={parsedSummary}
              onJumpToTimestamp={jumpToElapsed}
              onAskAiMindmap={onAskAi ? () => onAskAi('', 'mindmap') : undefined}
            />
          )}

          {/* CHAPTERS & TIMELINE TAB */}
          {tab === 'chapters' && (
            <MeetingChaptersView
              meetingStartedAt={meeting.startedAt}
              parsedSummary={parsedSummary}
              onJumpToTimestamp={jumpToElapsed}
              onAskAi={onAskAi ? (q) => onAskAi(q, 'chat') : undefined}
            />
          )}

          {/* TRANSCRIPT TAB */}
          {tab === 'transcript' && (
            <div className="space-y-3">
              <div ref={transcriptTopRef} />

              {/* Speaker Chips Bar + Keyboard Shortcut Legend */}
              {(distinctSpeakers.length > 0 || groupedTranscripts.length > 0) && (
                <div className="flex items-center flex-wrap justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs">
                  <div className="flex items-center flex-wrap gap-2">
                    {distinctSpeakers.length > 0 && !isThisRecording && (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] font-medium mr-0.5">
                          <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          {t('detail.speakersLabel')}
                        </span>
                        {distinctSpeakers.map((sp) => {
                          const isMe = sp.speaker === 'me';
                          const isRenaming = renamingSpeaker === sp.label;
                          if (isRenaming) {
                            return (
                              <div key={sp.label} className="inline-flex items-center gap-1">
                                <input
                                  autoFocus
                                  type="text"
                                  value={speakerNameDraft}
                                  onChange={(e) => setSpeakerNameDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.nativeEvent.isComposing) return;
                                    if (e.key === 'Enter') void commitRenameSpeaker(sp.label);
                                    else if (e.key === 'Escape') setRenamingSpeaker(null);
                                  }}
                                  onBlur={() => void commitRenameSpeaker(sp.label)}
                                  placeholder={t('detail.renameSpeakerPlaceholder')}
                                  className="w-28 px-2 py-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--accent-primary)] text-xs text-[var(--text-primary)] focus:outline-none"
                                />
                              </div>
                            );
                          }
                          return (
                            <button
                              key={sp.label}
                              type="button"
                              onClick={() => {
                                setRenamingSpeaker(sp.label);
                                setSpeakerNameDraft(sp.label);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-transparent hover:border-[var(--accent-border)] transition-all"
                              style={{
                                backgroundColor: isMe ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                                color: isMe ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
                              }}
                              title={t('detail.renameSpeakerHint')}
                            >
                              <span className="font-semibold">{sp.label}</span>
                              <span className="opacity-70 text-[10.5px]">({sp.count})</span>
                              <Pencil className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          );
                        })}
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-[var(--text-tertiary)]">
                    {transcriptQuery.trim() ? (
                      <span className="text-[var(--accent-primary)] font-medium">
                        {groupedTranscripts.length} {t('detail.matchesFound')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Keyboard className="w-3 h-3" />
                        {t('transcript.shortcutHint').replace('{mod}', isMac ? '⌘' : 'Ctrl+')}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Live Interim Cards at TOP when Newest-First is active */}
              {transcriptOrder === 'desc' &&
                [interims.me, interims.other].filter(Boolean).map((iv) => {
                  if (!iv || iv.meetingId !== meeting.id) return null;
                  const isMe = iv.speaker === 'me';
                  return (
                    <div
                      key={`interim-top-${iv.speaker}`}
                      className="settings-card px-4 py-3 flex items-start gap-3 opacity-85 border-dashed border-[var(--accent-border)]"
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

              {groupedTranscripts.length === 0 && !interims.me && !interims.other ? (
                <div className="settings-card p-10 text-center text-xs text-[var(--text-secondary)]">
                  {transcriptQuery ? t('sidebar.emptySearch') : t('detail.noTranscript')}
                </div>
              ) : (
                <>
                  {groupedTranscripts.map((grp) => {
                    const isMe = grp.speaker === 'me';
                    const isHighlighted = highlightSegId !== null && grp.segmentIds.includes(highlightSegId);
                    const isSelected = selectedGroupKey === grp.key;
                    const isEditing = editingGroupKey === grp.key;
                    const startLabel = formatClock(Math.max(0, grp.startTimestampMs - meeting.startedAt));
                    const endLabel = formatClock(Math.max(0, grp.endTimestampMs - meeting.startedAt));
                    const timeRange =
                      grp.segmentIds.length > 1 && endLabel !== startLabel
                        ? `${startLabel} – ${endLabel}`
                        : startLabel;

                    return (
                      <div
                        key={grp.key}
                        ref={(el) => {
                          if (el) groupRefs.current.set(grp.key, el);
                          else groupRefs.current.delete(grp.key);
                        }}
                        onClick={() => setSelectedGroupKey(grp.key)}
                        className={`group/seg settings-card px-4 py-3 flex items-start gap-3 transition-all cursor-pointer ${
                          isHighlighted
                            ? 'ring-2 ring-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : isSelected
                              ? 'ring-1 ring-[var(--accent-border)] bg-[var(--bg-card)]'
                              : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isThisRecording) return;
                            const label =
                              grp.speakerLabel || (isMe ? t('detail.speakerMe') : t('detail.speakerOther'));
                            setRenamingSpeaker(label);
                            setSpeakerNameDraft(label);
                          }}
                          className="shrink-0 mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-semibold hover:opacity-85 transition-opacity"
                          style={{
                            backgroundColor: isMe ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                            color: isMe ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
                          }}
                          title={!isThisRecording ? t('detail.renameSpeakerHint') : undefined}
                        >
                          {grp.speakerLabel || (isMe ? t('detail.speakerMe') : t('detail.speakerOther'))}
                        </button>

                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                              <textarea
                                autoFocus
                                rows={Math.max(2, Math.min(8, Math.ceil(editingGroupText.length / 48)))}
                                value={editingGroupText}
                                onChange={(e) => setEditingGroupText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.nativeEvent.isComposing) return;
                                  const mod = isMac ? e.metaKey : e.ctrlKey;
                                  if (mod && e.key === 'Enter') {
                                    e.preventDefault();
                                    void saveEditGroup(grp);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingGroupKey(null);
                                    setEditingGroupText('');
                                  }
                                }}
                                className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--accent-primary)] p-2.5 text-[13px] leading-relaxed text-[var(--text-primary)] focus:outline-none resize-y"
                              />
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-[var(--text-tertiary)]">
                                  {isMac ? '⌘↵' : 'Ctrl+Enter'} {t('sidebar.saveTitle')} · Esc {t('sidebar.cancelEdit')}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingGroupKey(null);
                                      setEditingGroupText('');
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)]"
                                  >
                                    {t('sidebar.cancelEdit')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void saveEditGroup(grp)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-medium"
                                  >
                                    <Check className="w-3 h-3" />
                                    {t('sidebar.saveTitle')}
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <p
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                startEditGroup(grp);
                              }}
                              title={t('transcript.doubleClickEdit')}
                              className="text-[13px] text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap"
                            >
                              {renderHighlightedText(grp.text, transcriptQuery)}
                            </p>
                          )}
                        </div>

                        <div className="shrink-0 flex flex-col items-end gap-1.5 mt-0.5">
                          <div className="flex items-center gap-1">
                            {meeting.audioPath && !isThisRecording && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  requestAudioSeek(Math.max(0, grp.startTimestampMs - meeting.startedAt));
                                }}
                                className="p-1 rounded-md hover:bg-[var(--accent-soft)] text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] transition-colors"
                                title={t('audioPlayer.playFromHere')}
                              >
                                <Play className="w-3 h-3 fill-current" />
                              </button>
                            )}
                            <span className="text-[11px] font-mono text-[var(--text-tertiary)] flex items-center gap-1">
                              <Clock className="w-3 h-3 opacity-60" />
                              {timeRange}
                            </span>
                          </div>
                          {!isEditing && (
                            <div
                              className={`flex items-center gap-1 transition-opacity ${
                                isSelected ? 'opacity-100' : 'opacity-0 group-hover/seg:opacity-100'
                              }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => startEditGroup(grp)}
                                className="p-1 rounded-lg hover:bg-[var(--accent-soft)] text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] transition-colors"
                                title={`${t('transcript.editSegment')} (E)`}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyGroup(grp)}
                                className="p-1 rounded-lg hover:bg-[var(--accent-soft)] text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] transition-colors"
                                title={`${t('qa.copy')} (C)`}
                              >
                                {copiedGroupKey === grp.key ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                              {!isThisRecording && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteTranscriptSegments(grp.segmentIds)}
                                  className="p-1 rounded-lg hover:bg-rose-500/10 text-[var(--text-tertiary)] hover:text-rose-500 transition-colors"
                                  title={t('transcript.deleteSegment')}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Live Interim Cards at BOTTOM when Chronological is active */}
                  {transcriptOrder === 'asc' &&
                    [interims.me, interims.other].filter(Boolean).map((iv) => {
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
