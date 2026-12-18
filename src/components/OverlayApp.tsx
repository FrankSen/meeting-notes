import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  EyeOff,
  ExternalLink,
  Mic,
  Pause,
  Play,
  Radio,
  Square,
  Check,
  ArrowUpDown,
  Copy,
} from 'lucide-react';
import type { LiveInterim, RecordingState, TranscriptSegment } from '../types';
import { useAppSettings } from '../context/AppSettingsContext';
import { useI18n } from '../i18n';
import { BrandIcon } from './BrandIcon';
import { formatShortcutLabel } from '../utils/shortcuts';
import { groupTranscriptSegments } from '../utils/transcriptGrouping';

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const OverlayApp: React.FC = () => {
  const { settings, resolvedTheme, overlayState } = useAppSettings();
  const { t } = useI18n();

  const [recordingState, setRecordingState] = useState<RecordingState>({
    status: 'idle',
    meetingId: null,
    startedAt: null,
    elapsedMs: 0,
    micActive: false,
    systemActive: false,
    sttProvider: 'apple-speech',
  });
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interims, setInterims] = useState<{ me?: LiveInterim; other?: LiveInterim }>({});
  const [noteInput, setNoteInput] = useState('');
  const [noteToast, setNoteToast] = useState(false);
  const [tick, setTick] = useState(0);
  const [order, setOrder] = useState<'asc' | 'desc'>(() => {
    try {
      return localStorage.getItem('mn.transcript.order') === 'desc' ? 'desc' : 'asc';
    } catch {
      return 'asc';
    }
  });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.body.classList.add('overlay-body');
    return () => document.body.classList.remove('overlay-body');
  }, []);

  useEffect(() => {
    let active = true;
    void window.meetingApi.getRecordingState().then(async (st) => {
      if (!active) return;
      setRecordingState(st);
      if (st.meetingId) {
        const detail = await window.meetingApi.getMeeting(st.meetingId);
        if (active && detail) setSegments(detail.segments);
      }
    });

    const unsubs = [
      window.meetingApi.onRecordingState(async (st) => {
        setRecordingState(st);
        if (st.meetingId && st.status === 'recording') {
          const detail = await window.meetingApi.getMeeting(st.meetingId);
          if (detail) setSegments(detail.segments);
        } else if (st.status === 'idle') {
          setInterims({});
        }
      }),
      window.meetingApi.onRecordingSegment((seg) => {
        setInterims((prev) => ({ ...prev, [seg.speaker]: undefined }));
        setSegments((prev) => {
          if (prev.some((s) => s.id === seg.id)) return prev;
          return [...prev.slice(-80), seg];
        });
      }),
      window.meetingApi.onRecordingInterim((ev) => {
        setInterims((prev) => ({ ...prev, [ev.speaker]: ev }));
      }),
    ];

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, []);

  useEffect(() => {
    if (recordingState.status !== 'recording') return;
    const id = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, [recordingState.status]);

  useEffect(() => {
    if (overlayState.expanded) {
      if (order === 'desc') {
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [segments.length, interims.me?.text, interims.other?.text, overlayState.expanded, order]);

  const displayGroups = useMemo(() => {
    const merged = groupTranscriptSegments(segments, { mode: 'merged', maxGapMs: 25_000, maxChars: 280 });
    return order === 'desc' ? [...merged].reverse() : merged;
  }, [segments, order]);

  const toggleOrder = () => {
    setOrder((prev) => {
      const next = prev === 'asc' ? 'desc' : 'asc';
      try {
        localStorage.setItem('mn.transcript.order', next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCopyGroup = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
    } catch {
      // ignore
    }
  };

  const elapsedMs = useMemo(() => {
    void tick;
    if (recordingState.status === 'idle') return 0;
    if (recordingState.status === 'paused' || !recordingState.startedAt) return recordingState.elapsedMs;
    return Math.max(recordingState.elapsedMs, Date.now() - recordingState.startedAt);
  }, [recordingState, tick]);

  const isRecording = recordingState.status === 'recording';
  const isPaused = recordingState.status === 'paused';
  const isActive = isRecording || isPaused;

  const isDarkSurface = settings?.overlayStyle === 'modern' || resolvedTheme === 'dark';
  const opacity = settings?.overlayOpacity ?? 0.88;

  const surfaceStyle = useMemo<React.CSSProperties>(() => {
    const style = settings?.overlayStyle ?? 'default';
    if (style === 'modern') {
      return {
        backgroundColor: `rgba(22, 22, 30, ${Math.min(0.96, 0.35 + opacity * 0.6)})`,
        borderColor: 'rgba(196, 179, 251, 0.24)',
        color: '#F5F5F7',
        boxShadow: '0 10px 32px rgba(0, 0, 0, 0.35)',
      };
    }
    if (style === 'liquid-glass') {
      return {
        backgroundColor: isDarkSurface
          ? `rgba(34, 34, 42, ${Math.min(0.9, 0.22 + opacity * 0.58)})`
          : `rgba(255, 255, 255, ${Math.min(0.94, 0.32 + opacity * 0.58)})`,
        borderColor: isDarkSurface ? 'rgba(255, 255, 255, 0.2)' : 'rgba(109, 74, 232, 0.2)',
        color: isDarkSurface ? '#F5F5F7' : '#1D1D1F',
        boxShadow: '0 10px 32px rgba(31, 27, 68, 0.14)',
      };
    }
    // Default Lavender Glass (matching Screenshot 3)
    return {
      backgroundColor: isDarkSurface
        ? `rgba(30, 27, 46, ${Math.min(0.95, 0.32 + opacity * 0.6)})`
        : `rgba(248, 246, 255, ${Math.min(0.97, 0.4 + opacity * 0.56)})`,
      borderColor: isDarkSurface ? 'rgba(196, 179, 251, 0.25)' : 'rgba(109, 74, 232, 0.24)',
      color: isDarkSurface ? '#F5F5F7' : '#1D1D1F',
      boxShadow: '0 10px 32px rgba(63, 37, 147, 0.14)',
    };
  }, [settings?.overlayStyle, opacity, isDarkSurface]);

  const chipBg = isDarkSurface
    ? 'bg-white/10 hover:bg-white/15 border-white/15 text-white/90'
    : 'bg-white/75 hover:bg-white border-[#6D4AE8]/18 text-[#1D1D1F]';

  const handleToggleRecord = async () => {
    if (isActive) {
      await window.meetingApi.stopRecording();
    } else {
      setSegments([]);
      setInterims({});
      await window.meetingApi.startRecording();
    }
  };

  const handleSubmitNote = async (customText?: string) => {
    const text = (customText ?? noteInput).trim();
    if (!text || !recordingState.meetingId) return;
    await window.meetingApi.appendMeetingNote(recordingState.meetingId, text);
    if (!customText) setNoteInput('');
    setNoteToast(true);
    setTimeout(() => setNoteToast(false), 1800);
  };

  const handleMarkHighlight = async () => {
    const latest = segments[segments.length - 1];
    const snippet = latest ? `★ 重点标记：${latest.text.slice(0, 60)}` : '★ 重点标记';
    await handleSubmitNote(snippet);
  };

  return (
    <div className="w-screen h-screen flex flex-col items-center p-1.5 gap-2 select-none overflow-hidden bg-transparent">
      {/* Top Floating Pill (matching Screenshot 3) */}
      <div
        className="h-[46px] px-2 rounded-full border backdrop-blur-xl flex items-center gap-1.5 titlebar-drag shrink-0"
        style={surfaceStyle}
      >
        {/* App Icon -> Open Main Window */}
        <button
          onClick={() => void window.meetingApi.showMainWindow()}
          title={t('overlay.pill.openMain')}
          className="titlebar-no-drag w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--accent-soft)] transition-colors"
        >
          <BrandIcon size={22} className="text-[var(--accent-primary)]" />
        </button>

        {/* Live status / timer + Expand toggle */}
        <button
          onClick={() => void window.meetingApi.toggleOverlayExpand()}
          title={overlayState.expanded ? t('overlay.pill.collapse') : t('overlay.pill.expand')}
          className={`titlebar-no-drag h-8 px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 transition-colors ${chipBg}`}
        >
          {isActive ? (
            <>
              <span
                className={`w-2 h-2 rounded-full ${
                  isRecording ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span className="font-mono text-[11.5px]">{formatClock(elapsedMs)}</span>
            </>
          ) : (
            <span>{t('overlay.pill.ready')}</span>
          )}
          {overlayState.expanded ? <ChevronUp className="w-3.5 h-3.5 opacity-75" /> : <ChevronDown className="w-3.5 h-3.5 opacity-75" />}
        </button>

        {/* Hide Pill Button (matching Screenshot 3 `^ Hide`) */}
        <button
          onClick={() => void window.meetingApi.hideOverlay()}
          title={t('overlay.pill.hide')}
          className={`titlebar-no-drag h-8 px-3 rounded-full border text-xs font-medium flex items-center gap-1 transition-colors ${chipBg}`}
        >
          <EyeOff className="w-3.5 h-3.5 opacity-80" />
          <span>{t('overlay.pill.hide')}</span>
        </button>

        {/* Start / Stop Recording Circular Button */}
        <button
          onClick={() => void handleToggleRecord()}
          title={isActive ? t('overlay.pill.stop') : t('overlay.pill.start')}
          className={`titlebar-no-drag w-8 h-8 rounded-full flex items-center justify-center border transition-all ${
            isActive
              ? 'bg-rose-500/15 border-rose-500/35 text-rose-500 hover:bg-rose-500 hover:text-white'
              : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white'
          }`}
        >
          {isActive ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Floating Panel (matching Screenshot 3 card below pill) */}
      {overlayState.expanded && (
        <div
          className="w-full flex-1 min-h-0 rounded-[22px] border backdrop-blur-xl flex flex-col p-3.5 gap-3 overflow-hidden"
          style={surfaceStyle}
        >
          {/* Quick Action Chips Row */}
          <div className="flex items-center justify-center gap-2 flex-wrap shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-medium ${chipBg}`}
            >
              <Radio className={`w-3.5 h-3.5 ${isRecording ? 'text-rose-500 animate-pulse' : 'opacity-60'}`} />
              {t('overlay.chip.live')} ({segments.length})
            </span>

            <button
              disabled={!recordingState.meetingId}
              onClick={() => void handleMarkHighlight()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-medium transition-colors disabled:opacity-40 ${chipBg}`}
            >
              <Bookmark className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              {t('overlay.chip.mark')}
            </button>

            {isActive && (
              <button
                onClick={() =>
                  void (isRecording ? window.meetingApi.pauseRecording() : window.meetingApi.resumeRecording())
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-medium transition-colors ${chipBg}`}
              >
                {isRecording ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isRecording ? t('overlay.chip.pause') : t('overlay.chip.resume')}
              </button>
            )}

            <button
              onClick={toggleOrder}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors ${chipBg}`}
              title={t('transcript.sortToggleHint')}
            >
              <ArrowUpDown className="w-3 h-3 text-[var(--accent-primary)]" />
              {order === 'desc' ? t('transcript.newestFirst') : t('transcript.oldestFirst')}
            </button>

            <button
              onClick={() => void window.meetingApi.showMainWindow()}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-medium transition-colors ${chipBg}`}
            >
              <ExternalLink className="w-3.5 h-3.5 opacity-75" />
              {t('overlay.chip.main')}
            </button>
          </div>

          {/* Live Dual-Channel Transcript Stream */}
          <div
            className={`flex-1 min-h-0 overflow-y-auto rounded-2xl border p-3 space-y-2 select-text ${
              isDarkSurface ? 'bg-black/20 border-white/10' : 'bg-white/55 border-[#6D4AE8]/12'
            }`}
          >
            <div ref={topRef} />
            {displayGroups.length === 0 && !interims.me && !interims.other ? (
              <div className="h-full flex items-center justify-center text-xs opacity-60 text-center px-4">
                {t('overlay.emptyTranscript')}
              </div>
            ) : (
              <>
                {order === 'desc' &&
                  [interims.me, interims.other].filter(Boolean).map((iv) => (
                    <div key={`iv-top-${iv!.speaker}`} className="flex items-start gap-2 text-xs opacity-75 italic">
                      <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                        {iv!.speakerLabel}
                      </span>
                      <span className="flex-1 break-words">{iv!.text}</span>
                    </div>
                  ))}
                {displayGroups.map((grp) => {
                  const isMe = grp.speaker === 'me';
                  return (
                    <div key={grp.key} className="group/ov flex items-start gap-2 text-xs leading-relaxed">
                      <span
                        className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold"
                        style={{
                          backgroundColor: isMe ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                          color: isMe ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
                        }}
                      >
                        {grp.speakerLabel}
                      </span>
                      <span className="flex-1 break-words">{grp.text}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyGroup(grp.key, grp.text)}
                        className="opacity-0 group-hover/ov:opacity-100 p-0.5 rounded hover:bg-[var(--accent-soft)] transition-opacity shrink-0"
                        title={t('qa.copy')}
                      >
                        {copiedKey === grp.key ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    </div>
                  );
                })}
                {order === 'asc' &&
                  [interims.me, interims.other].filter(Boolean).map((iv) => (
                    <div key={`iv-${iv!.speaker}`} className="flex items-start gap-2 text-xs opacity-70 italic">
                      <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                        {iv!.speakerLabel}
                      </span>
                      <span className="flex-1 break-words">{iv!.text}</span>
                    </div>
                  ))}
                <div ref={endRef} />
              </>
            )}
          </div>

          {/* Quick Annotation Input Box (confirmed by user!) */}
          <div className="space-y-2 shrink-0">
            <div
              className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2 transition-colors ${
                isDarkSurface
                  ? 'bg-white/8 border-white/15 focus-within:border-[var(--lavender-300)]'
                  : 'bg-white/80 border-[#6D4AE8]/22 focus-within:border-[var(--lavender-600)]'
              }`}
            >
              <input
                type="text"
                value={noteInput}
                disabled={!recordingState.meetingId}
                onChange={(e) => setNoteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitNote();
                  }
                }}
                placeholder={
                  recordingState.meetingId ? t('overlay.inputPlaceholder') : t('overlay.noActiveMeeting')
                }
                className="flex-1 bg-transparent text-xs focus:outline-none placeholder:opacity-55 disabled:opacity-50"
              />
              <button
                disabled={!recordingState.meetingId || !noteInput.trim()}
                onClick={() => void handleSubmitNote()}
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-35 text-white transition-colors shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] opacity-70">
              <span>STT: {recordingState.sttProvider}</span>
              {noteToast ? (
                <span className="text-emerald-500 font-medium inline-flex items-center gap-1 opacity-100">
                  <Check className="w-3 h-3" /> {t('overlay.noteSavedToast')}
                </span>
              ) : (
                <span>{formatShortcutLabel(settings?.shortcuts.toggleOverlay, window.meetingApi.platform === 'darwin')}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
