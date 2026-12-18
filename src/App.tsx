import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Settings,
  Search,
  Trash2,
  Pencil,
  Check,
  X,
  FileUp,
  Sparkles,
  Clock,
} from 'lucide-react';
import type {
  LiveInterim,
  MeetingListItem,
  MeetingRecord,
  MeetingSummaryRecord,
  QaActionType,
  RecordingState,
  SummaryProgress,
  TemplateInfo,
  TranscriptSegment,
} from './types';
import { TitleBar } from './components/TitleBar';
import { SettingsModal } from './components/SettingsModal';
import { ImportTranscriptModal } from './components/ImportTranscriptModal';
import { MeetingDetailView } from './components/MeetingDetailView';
import { MeetingQaPanel } from './components/MeetingQaPanel';
import { useI18n } from './i18n';

export default function App() {
  const { t } = useI18n();
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    meeting: MeetingRecord;
    segments: TranscriptSegment[];
    summaries: MeetingSummaryRecord[];
  } | null>(null);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);
  const [recordingState, setRecordingState] = useState<RecordingState>({
    status: 'idle',
    meetingId: null,
    startedAt: null,
    elapsedMs: 0,
    micActive: false,
    systemActive: false,
    sttProvider: 'apple-speech',
  });
  const [audioLevels, setAudioLevels] = useState({ mic: 0, system: 0 });
  const [interims, setInterims] = useState<{ me?: LiveInterim; other?: LiveInterim }>({});
  const [summaryProgress, setSummaryProgress] = useState<SummaryProgress | null>(null);
  const [generatingIds, setGeneratingIds] = useState<Record<string, boolean>>({});
  const [summaryErrors, setSummaryErrors] = useState<Record<string, string>>({});
  const [startError, setStartError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [qaOpen, setQaOpen] = useState(true);
  const [qaUserToggled, setQaUserToggled] = useState(false);
  const [pendingQaPrompt, setPendingQaPrompt] = useState<{ id: number; text: string; actionType?: QaActionType } | null>(null);
  const [jumpToTimestamp, setJumpToTimestamp] = useState<{ ms: number; seq: number } | null>(null);

  // Inline title editing in left sidebar
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [editingTitleDraft, setEditingTitleDraft] = useState('');
  const editInputRef = useRef<HTMLInputElement | null>(null);

  const formatDurationBadge = (ms: number): string => {
    const mins = Math.floor(ms / 60_000);
    if (mins < 1) return `${Math.max(0, Math.floor(ms / 1000))}${t('sidebar.sec')}`;
    return `${mins}${t('sidebar.min')}`;
  };

  const loadMeetings = useCallback(async (q?: string) => {
    const list = await window.meetingApi.listMeetings(q);
    setMeetings(list);
    return list;
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const res = await window.meetingApi.getMeeting(id);
    setDetail(res);
  }, []);

  useEffect(() => {
    void (async () => {
      const [list, tpls, recState] = await Promise.all([
        loadMeetings(),
        window.meetingApi.listTemplates(),
        window.meetingApi.getRecordingState(),
      ]);
      setTemplates(tpls);
      setRecordingState(recState);
      const initialId = recState.meetingId || list[0]?.id || null;
      if (initialId) {
        setSelectedId(initialId);
        await loadDetail(initialId);
      }
    })();
  }, [loadMeetings, loadDetail]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadMeetings(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, loadMeetings]);

  useEffect(() => {
    const unsubs = [
      window.meetingApi.onRecordingState((s) => {
        setRecordingState(s);
        if (s.meetingId && s.status === 'recording') {
          setSelectedId(s.meetingId);
          void loadDetail(s.meetingId);
        }
      }),
      window.meetingApi.onRecordingLevel((lvl) => setAudioLevels(lvl)),
      window.meetingApi.onRecordingSegment((seg) => {
        setInterims((prev) => ({ ...prev, [seg.speaker]: undefined }));
        setDetail((prev) => {
          if (!prev || prev.meeting.id !== seg.meetingId) return prev;
          return { ...prev, segments: [...prev.segments, seg] };
        });
      }),
      window.meetingApi.onRecordingInterim((ev) => {
        setInterims((prev) => ({ ...prev, [ev.speaker]: ev }));
      }),
      window.meetingApi.onSummaryProgress((ev) => {
        setSummaryProgress(ev);
        if (
          ev.status === 'chunking' ||
          ev.status === 'summarizing_chunks' ||
          ev.status === 'reducing' ||
          ev.status === 'validating'
        ) {
          setGeneratingIds((prev) => (prev[ev.meetingId] ? prev : { ...prev, [ev.meetingId]: true }));
          setSummaryErrors((prev) => {
            if (!prev[ev.meetingId]) return prev;
            const next = { ...prev };
            delete next[ev.meetingId];
            return next;
          });
        } else if (ev.status === 'completed') {
          setGeneratingIds((prev) => {
            if (!prev[ev.meetingId]) return prev;
            const next = { ...prev };
            delete next[ev.meetingId];
            return next;
          });
          setSummaryErrors((prev) => {
            if (!prev[ev.meetingId]) return prev;
            const next = { ...prev };
            delete next[ev.meetingId];
            return next;
          });
          void loadMeetings(searchQuery);
          if (ev.meetingId === selectedId) {
            void loadDetail(ev.meetingId);
          }
        } else if (ev.status === 'failed') {
          setGeneratingIds((prev) => {
            if (!prev[ev.meetingId]) return prev;
            const next = { ...prev };
            delete next[ev.meetingId];
            return next;
          });
          if (ev.detail) {
            setSummaryErrors((prev) => ({ ...prev, [ev.meetingId]: ev.detail }));
          }
        }
      }),
      window.meetingApi.onMeetingsUpdated((updatedId) => {
        void loadMeetings(searchQuery);
        if (updatedId && updatedId === selectedId) {
          void loadDetail(updatedId);
        }
      }),
      window.meetingApi.onOpenSettingsRequest(() => setSettingsOpen(true)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [loadMeetings, loadDetail, searchQuery, selectedId]);

  useEffect(() => {
    if (editingMeetingId && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingMeetingId]);

  const handleSelectMeeting = async (id: string) => {
    setSelectedId(id);
    await loadDetail(id);
  };

  const handleStartEditTitle = (m: MeetingListItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingMeetingId(m.id);
    setEditingTitleDraft(m.title);
  };

  const handleCancelEditTitle = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingMeetingId(null);
    setEditingTitleDraft('');
  };

  const handleCommitEditTitle = async (meetingId: string, originalTitle: string) => {
    const trimmed = editingTitleDraft.trim();
    setEditingMeetingId(null);
    setEditingTitleDraft('');
    if (!trimmed || trimmed === originalTitle) return;
    const updated = await window.meetingApi.updateMeeting(meetingId, { title: trimmed });
    if (updated) {
      setMeetings((prev) => prev.map((item) => (item.id === meetingId ? { ...item, title: updated.title } : item)));
      setDetail((prev) => (prev && prev.meeting.id === meetingId ? { ...prev, meeting: updated } : prev));
    }
  };

  const handleStartRecording = async () => {
    setStartError(null);
    const res = await window.meetingApi.startRecording();
    if (!res.ok || !res.meeting) {
      setStartError(res.error || 'Failed to start recording');
      return;
    }
    setInterims({});
    setSelectedId(res.meeting.id);
    await loadMeetings(searchQuery);
    await loadDetail(res.meeting.id);
  };

  const handleStopRecording = async () => {
    const res = await window.meetingApi.stopRecording();
    setInterims({});
    await loadMeetings(searchQuery);
    if (res.meeting) {
      await loadDetail(res.meeting.id);
    }
  };

  const handleDeleteMeeting = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (recordingState.meetingId === id) return;
    await window.meetingApi.deleteMeeting(id);
    const list = await loadMeetings(searchQuery);
    if (selectedId === id) {
      const next = list[0]?.id ?? null;
      setSelectedId(next);
      if (next) await loadDetail(next);
      else setDetail(null);
    }
  };

  const handleUpdateMeeting = async (patch: { title?: string; userNotes?: string; templateId?: string }) => {
    if (!detail) return;
    const updated = await window.meetingApi.updateMeeting(detail.meeting.id, patch);
    if (updated) {
      setDetail((prev) => (prev ? { ...prev, meeting: updated } : prev));
      await loadMeetings(searchQuery);
    }
  };

  const handleGenerateSummary = async (templateId: string) => {
    if (!detail) return;
    const targetId = detail.meeting.id;
    setGeneratingIds((prev) => ({ ...prev, [targetId]: true }));
    setSummaryErrors((prev) => {
      if (!prev[targetId]) return prev;
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    try {
      const res = await window.meetingApi.generateSummary({
        meetingId: targetId,
        templateId,
      });
      if (!res.ok) {
        setSummaryErrors((prev) => ({ ...prev, [targetId]: res.error || 'Summary failed' }));
      } else {
        await loadDetail(targetId);
        await loadMeetings(searchQuery);
      }
    } finally {
      setGeneratingIds((prev) => {
        if (!prev[targetId]) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }
  };

  const handleToggleActionItem = async (summaryId: string, index: number, status: 'open' | 'done') => {
    if (!detail) return;
    const updated = await window.meetingApi.toggleActionItem({
      meetingId: detail.meeting.id,
      summaryId,
      index,
      status,
    });
    if (updated) {
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              summaries: prev.summaries.map((s) => (s.id === updated.id ? updated : s)),
            }
          : prev,
      );
    }
  };

  const handleUpdateSummary = async (summaryId: string, summaryJson: string) => {
    if (!detail) return;
    const updated = await window.meetingApi.updateSummary({
      meetingId: detail.meeting.id,
      summaryId,
      summaryJson,
    });
    if (updated) {
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              summaries: prev.summaries.map((s) => (s.id === updated.id ? updated : s)),
            }
          : prev,
      );
    }
  };

  const handleRenameSpeaker = async (oldLabel: string, newLabel: string) => {
    if (!detail) return;
    const res = await window.meetingApi.renameSpeakerLabel({
      meetingId: detail.meeting.id,
      oldLabel,
      newLabel,
    });
    if (res.ok && res.updatedCount > 0) {
      await loadDetail(detail.meeting.id);
    }
  };

  const handleUpdateTranscriptSegment = async (segmentIds: number[], text: string) => {
    if (!detail) return;
    const res = await window.meetingApi.updateTranscriptSegment({
      meetingId: detail.meeting.id,
      segmentIds,
      text,
    });
    if (res.ok) {
      await loadDetail(detail.meeting.id);
    }
  };

  const handleDeleteTranscriptSegments = async (segmentIds: number[]) => {
    if (!detail) return;
    const res = await window.meetingApi.deleteTranscriptSegments({
      meetingId: detail.meeting.id,
      segmentIds,
    });
    if (res.ok) {
      await loadDetail(detail.meeting.id);
    }
  };

  const isSelectedRecording = Boolean(
    detail && recordingState.status !== 'idle' && recordingState.meetingId === detail.meeting.id,
  );

  const activeSuggestedQuestions = useMemo(() => {
    const rawJson = detail?.summaries?.[0]?.summaryJson;
    if (!rawJson) return [];
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed?.suggestedQuestions)) {
        return parsed.suggestedQuestions
          .filter((q: unknown) => typeof q === 'string' && q.trim())
          .slice(0, 4);
      }
      return [];
    } catch {
      return [];
    }
  }, [detail?.summaries]);

  const effectiveQaVisible = Boolean(
    detail && !isSelectedRecording && (qaUserToggled ? qaOpen : detail.summaries.length > 0 || detail.segments.length > 0),
  );

  const handleToggleQa = () => {
    setQaUserToggled(true);
    setQaOpen((prev) => (qaUserToggled ? !prev : !effectiveQaVisible));
  };

  const handleAskAiFromDetail = (question: string, actionType?: QaActionType) => {
    setQaUserToggled(true);
    setQaOpen(true);
    setPendingQaPrompt({ id: Date.now(), text: question, actionType });
  };

  const handleJumpToTimestamp = (elapsedMs: number) => {
    setJumpToTimestamp((prev) => ({ ms: elapsedMs, seq: (prev?.seq ?? 0) + 1 }));
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)] select-none">
      {/* Unified Title Bar (macOS traffic lights / Windows custom controls) */}
      <TitleBar onOpenSettings={() => setSettingsOpen(true)} />

      {/* Workspace Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Sidebar (collapsible for wider reading + Q&A canvas) */}
        {!sidebarCollapsed && (
        <aside className="w-64 xl:w-72 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex flex-col">
          {/* Action Buttons */}
          <div className="p-3.5 space-y-2.5">
            <button
              disabled={recordingState.status !== 'idle'}
              onClick={() => void handleStartRecording()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[13px] font-medium text-[var(--on-accent)] shadow-sm transition-colors"
            >
              <Mic className="w-4 h-4" />
              {recordingState.status === 'idle' ? t('sidebar.startRecording') : t('sidebar.recordingActive')}
            </button>

            {startError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-600 dark:text-rose-300 leading-snug">
                {startError}
              </div>
            )}

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[var(--text-tertiary)] absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('sidebar.searchPlaceholder')}
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <button
                onClick={() => setImportOpen(true)}
                title={t('sidebar.import')}
                className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <FileUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Meeting History List */}
          <div className="flex-1 overflow-y-auto px-2.5 pb-2 space-y-1">
            {meetings.length === 0 ? (
              <div className="px-3 py-10 text-center text-xs text-[var(--text-tertiary)]">
                {searchQuery ? t('sidebar.emptySearch') : t('sidebar.emptyList')}
              </div>
            ) : (
              meetings.map((m) => {
                const active = m.id === selectedId;
                const isRec = recordingState.status !== 'idle' && recordingState.meetingId === m.id;
                const isSummarizing = Boolean(generatingIds[m.id]);
                const isEditing = editingMeetingId === m.id;
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      if (!isEditing) void handleSelectMeeting(m.id);
                    }}
                    className={`group px-3 py-2.5 rounded-xl cursor-pointer transition-all border ${
                      active
                        ? 'bg-[var(--bg-item-active)] border-[var(--accent-border)] text-[var(--text-primary)]'
                        : 'border-transparent hover:bg-[var(--bg-row-hover)] text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1 flex-1 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            ref={editInputRef}
                            type="text"
                            value={editingTitleDraft}
                            onChange={(e) => setEditingTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleCommitEditTitle(m.id, m.title);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                handleCancelEditTitle();
                              }
                            }}
                            onBlur={() => void handleCommitEditTitle(m.id, m.title)}
                            placeholder={t('sidebar.titlePlaceholder')}
                            className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--accent-primary)] text-[12.5px] font-medium text-[var(--text-primary)] focus:outline-none select-text"
                          />
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCommitEditTitle(m.id, m.title);
                            }}
                            className="p-1 rounded-lg hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 transition-colors"
                            title={t('sidebar.saveTitle')}
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => handleCancelEditTitle(e)}
                            className="p-1 rounded-lg hover:bg-[var(--bg-row-hover)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
                            title={t('sidebar.cancelEdit')}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            {isRec && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />}
                            <span
                              onDoubleClick={(e) => handleStartEditTitle(m, e)}
                              className="text-[12.5px] font-medium truncate"
                              title={m.title}
                            >
                              {m.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleStartEditTitle(m, e)}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-[var(--accent-soft)] text-[var(--text-tertiary)] hover:text-[var(--accent-primary)] transition-all"
                              title={t('sidebar.editTitle')}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            {!isRec && (
                              <button
                                type="button"
                                onClick={(e) => void handleDeleteMeeting(m.id, e)}
                                className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-rose-500/10 text-[var(--text-tertiary)] hover:text-rose-500 transition-all"
                                title={t('sidebar.deleteMeeting')}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {formatDurationBadge(m.durationMs)}
                      </span>
                      <span>·</span>
                      <span>
                        {m.segmentCount} {t('sidebar.segmentsCount')}
                      </span>
                      {isSummarizing ? (
                        <span className="text-[var(--accent-primary)] flex items-center gap-0.5 font-medium animate-pulse">
                          · <Sparkles className="w-2.5 h-2.5" /> {t('sidebar.summarizing')}
                        </span>
                      ) : m.hasSummary ? (
                        <span className="text-[var(--accent-primary)] flex items-center gap-0.5 font-medium">
                          · <Sparkles className="w-2.5 h-2.5" /> {t('sidebar.summarized')}
                        </span>
                      ) : null}
                    </div>
                    {m.previewText && (
                      <p className="mt-1 text-[11px] text-[var(--text-tertiary)] line-clamp-1">{m.previewText}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Settings Entry */}
          <div className="p-3 border-t border-[var(--border-subtle)]">
            <button
              onClick={() => setSettingsOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              {t('sidebar.settingsBtn')}
            </button>
          </div>
        </aside>
        )}

        {/* Main Workspace (Center Detail + Right AI Q&A Copilot) */}
        <main className="flex-1 flex min-w-0 select-text overflow-hidden">
          {detail ? (
            <>
              <MeetingDetailView
                meeting={detail.meeting}
                segments={detail.segments}
                summaries={detail.summaries}
                templates={templates}
                recordingState={recordingState}
                audioLevels={audioLevels}
                interims={interims}
                summaryProgress={summaryProgress}
                onPause={() => void window.meetingApi.pauseRecording()}
                onResume={() => void window.meetingApi.resumeRecording()}
                onStop={() => void handleStopRecording()}
                onUpdateMeeting={handleUpdateMeeting}
                onGenerateSummary={handleGenerateSummary}
                onToggleActionItem={handleToggleActionItem}
                onUpdateSummary={handleUpdateSummary}
                onRenameSpeaker={handleRenameSpeaker}
                onUpdateTranscriptSegment={handleUpdateTranscriptSegment}
                onDeleteTranscriptSegments={handleDeleteTranscriptSegments}
                generating={Boolean(generatingIds[detail.meeting.id])}
                summaryError={summaryErrors[detail.meeting.id] ?? null}
                sidebarCollapsed={sidebarCollapsed}
                onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
                qaOpen={effectiveQaVisible}
                onToggleQa={handleToggleQa}
                onAskAi={handleAskAiFromDetail}
                jumpToTimestamp={jumpToTimestamp}
              />

              {effectiveQaVisible && (
                <MeetingQaPanel
                  meetingId={detail.meeting.id}
                  hasContent={
                    detail.segments.length > 0 ||
                    detail.summaries.length > 0 ||
                    Boolean(detail.meeting.userNotes?.trim())
                  }
                  suggestedQuestions={activeSuggestedQuestions}
                  pendingPrompt={pendingQaPrompt}
                  onJumpToTimestamp={handleJumpToTimestamp}
                  onClose={handleToggleQa}
                />
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="settings-card p-10 max-w-lg w-full space-y-5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center">
                  <Mic className="w-7 h-7 text-[var(--accent-primary)]" />
                </div>
                <div className="space-y-2">
                  <h1 className="text-lg font-semibold text-[var(--text-primary)]">{t('home.welcomeTitle')}</h1>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t('home.welcomeDesc')}</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                  <button
                    onClick={() => void handleStartRecording()}
                    className="px-5 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-xs font-medium text-[var(--on-accent)] shadow-sm transition-colors"
                  >
                    {t('home.startNew')}
                  </button>
                  <button
                    onClick={() => setImportOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                  >
                    {t('home.importTest')}
                  </button>
                  <button
                    onClick={() => setSettingsOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:bg-[var(--bg-row-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    {t('home.openSettings')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ImportTranscriptModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onCreated={async (m) => {
          await loadMeetings(searchQuery);
          await handleSelectMeeting(m.id);
        }}
      />
    </div>
  );
}
