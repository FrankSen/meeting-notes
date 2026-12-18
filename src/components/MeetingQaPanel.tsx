import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sparkles,
  Network,
  Lightbulb,
  Send,
  Square,
  ArrowRight,
  Copy,
  Check,
  PanelRightClose,
  SquarePen,
  Clock,
  FileText,
  MessageSquareText,
  History,
} from 'lucide-react';
import type { MeetingChatMessage, QaActionType, QaStreamEvent } from '../types';
import { useI18n } from '../i18n';

interface Props {
  meetingId: string;
  hasContent: boolean;
  suggestedQuestions: string[];
  pendingPrompt?: { id: number; text: string; actionType?: QaActionType } | null;
  onJumpToTimestamp?: (elapsedMs: number) => void;
  onClose: () => void;
}

const TIMESTAMP_RE = /\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]/g;

function extractTimestampChips(content: string): Array<{ label: string; ms: number }> {
  const seen = new Set<string>();
  const chips: Array<{ label: string; ms: number }> = [];
  for (const match of content.matchAll(TIMESTAMP_RE)) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const c = match[3] !== undefined ? Number(match[3]) : undefined;
    const totalSec = c !== undefined ? a * 3600 + b * 60 + c : a * 60 + b;
    const label = match[0].slice(1, -1);
    if (!seen.has(label)) {
      seen.add(label);
      chips.push({ label, ms: totalSec * 1000 });
    }
    if (chips.length >= 6) break;
  }
  return chips;
}

const QUESTION_ACCENT_STYLES = [
  'text-amber-500 bg-amber-500/10',
  'text-sky-500 bg-sky-500/10',
  'text-violet-500 bg-violet-500/10',
  'text-rose-500 bg-rose-500/10',
];

export const MeetingQaPanel: React.FC<Props> = ({
  meetingId,
  hasContent,
  suggestedQuestions,
  pendingPrompt,
  onJumpToTimestamp,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const [messages, setMessages] = useState<MeetingChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState('');
  const [streamActionType, setStreamActionType] = useState<QaActionType>('chat');
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [includeHistory, setIncludeHistory] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mn.qa.includeHistory') === '1';
    } catch {
      return false;
    }
  });
  const [referencedHistory, setReferencedHistory] = useState<Array<{ id: string; title: string; startedAt: number }>>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastHandledPromptId = useRef<number>(0);

  const toggleIncludeHistory = () => {
    setIncludeHistory((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mn.qa.includeHistory', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const loadMessages = useCallback(async (id: string) => {
    const list = await window.meetingApi.listQaMessages(id);
    setMessages(list);
  }, []);

  useEffect(() => {
    setError(null);
    setStreaming(false);
    setStreamContent('');
    setInput('');
    setReferencedHistory([]);
    void loadMessages(meetingId);
  }, [meetingId, loadMessages]);

  useEffect(() => {
    const unsub = window.meetingApi.onQaStream((ev: QaStreamEvent) => {
      if (ev.meetingId !== meetingId) return;
      if (ev.relatedMeetings && ev.relatedMeetings.length > 0) {
        setReferencedHistory(ev.relatedMeetings);
      }
      if (ev.status === 'streaming') {
        setStreaming(true);
        setStreamActionType(ev.actionType);
        setStreamContent(ev.fullContent ?? '');
        setError(null);
      } else if (ev.status === 'completed' || ev.status === 'aborted') {
        setStreaming(false);
        setStreamContent('');
        if (ev.message) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === ev.message!.id)) return prev;
            return [...prev, ev.message!];
          });
        } else {
          void loadMessages(meetingId);
        }
      } else if (ev.status === 'error') {
        setStreaming(false);
        setStreamContent('');
        setError(ev.error || t('qa.errorFallback'));
      }
    });
    return () => unsub();
  }, [meetingId, loadMessages, t]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamContent]);

  const sendQuestion = useCallback(
    async (question: string, actionType: QaActionType = 'chat') => {
      if (!hasContent || streaming) return;
      const trimmed = question.trim();
      if (actionType === 'chat' && !trimmed) return;

      setError(null);
      setStreaming(true);
      setStreamActionType(actionType);
      setStreamContent('');
      setReferencedHistory([]);

      const optimisticId = `temp-user-${Date.now()}`;
      const displayQuestion =
        trimmed ||
        (actionType === 'mindmap'
          ? t('qa.quick.mindmapPrompt')
          : actionType === 'insights'
            ? t('qa.quick.insightsPrompt')
            : t('qa.quick.followupPrompt'));

      setMessages((prev) => [
        ...prev,
        {
          id: optimisticId,
          meetingId,
          role: 'user',
          content: displayQuestion,
          actionType,
          model: '',
          provider: '',
          createdAt: Date.now(),
        },
      ]);

      const res = await window.meetingApi.askMeetingQa({
        meetingId,
        question: trimmed,
        actionType,
        includeHistory,
      });

      if (!res.ok) {
        setStreaming(false);
        setStreamContent('');
        setError(res.error || t('qa.errorFallback'));
        // Sync persisted history (replace optimistic item with actual DB state)
        await loadMessages(meetingId);
        return;
      }

      if (res.userMessage || res.assistantMessage) {
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== optimisticId);
          const next = [...withoutTemp];
          if (res.userMessage && !next.some((m) => m.id === res.userMessage!.id)) {
            next.push(res.userMessage);
          }
          if (res.assistantMessage && !next.some((m) => m.id === res.assistantMessage!.id)) {
            next.push(res.assistantMessage);
          }
          return next;
        });
      }
      setStreaming(false);
      setStreamContent('');
    },
    [hasContent, streaming, meetingId, includeHistory, loadMessages, t],
  );

  // Allow center panel buttons ("Ask AI about this section/risk" or "AI Mindmap") to trigger directly
  useEffect(() => {
    if (!pendingPrompt || pendingPrompt.id === lastHandledPromptId.current) return;
    if (!hasContent || streaming) return;
    lastHandledPromptId.current = pendingPrompt.id;
    void sendQuestion(pendingPrompt.text, pendingPrompt.actionType ?? 'chat');
  }, [pendingPrompt, hasContent, streaming, sendQuestion]);

  const handleSubmit = () => {
    const q = input.trim();
    if (!q || streaming || !hasContent) return;
    setInput('');
    void sendQuestion(q, 'chat');
  };

  const handleStop = () => {
    void window.meetingApi.abortMeetingQa(meetingId);
  };

  const handleClear = async () => {
    await window.meetingApi.clearQaMessages(meetingId);
    setMessages([]);
    setStreamContent('');
    setStreaming(false);
    setError(null);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const effectiveSuggestions = useMemo(() => {
    if (suggestedQuestions.length > 0) return suggestedQuestions.slice(0, 4);
    return lang === 'en'
      ? [
          'Summarize the key takeaways and decisions',
          'List action items by owner and deadline',
          'What risks or open questions remain?',
        ]
      : [
          '帮我提炼一下本次会议最核心的重点',
          '按负责人梳理本次会议的所有待办事项',
          '会上有哪些分歧、风险或待确认的问题？',
        ];
  }, [suggestedQuestions, lang]);

  const actionLabel = (type: QaActionType) => {
    if (type === 'mindmap') return t('qa.quick.mindmap');
    if (type === 'insights') return t('qa.quick.insights');
    if (type === 'followup') return t('qa.quick.followup');
    return null;
  };

  return (
    <aside className="w-[340px] xl:w-[390px] shrink-0 h-full border-l border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-col">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
              {t('qa.title')}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClear()}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
              title={t('qa.newChat')}
            >
              <SquarePen className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
            title={t('qa.collapse')}
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Quick Action Cards (inspired by DingTalk Tingji top cards + follow-up brief) */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!hasContent || streaming}
            onClick={() => void sendQuestion('', 'mindmap')}
            className="flex flex-col items-start gap-1.5 p-2.5 rounded-xl bg-sky-500/[0.08] hover:bg-sky-500/[0.14] border border-sky-500/20 disabled:opacity-40 text-left transition-colors"
          >
            <Network className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span className="text-[12px] font-medium text-[var(--text-primary)] leading-tight">
              {t('qa.quick.mindmap')}
            </span>
          </button>

          <button
            type="button"
            disabled={!hasContent || streaming}
            onClick={() => void sendQuestion('', 'insights')}
            className="flex flex-col items-start gap-1.5 p-2.5 rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--bg-item-active)] border border-[var(--accent-border)] disabled:opacity-40 text-left transition-colors"
          >
            <Lightbulb className="w-4 h-4 text-[var(--accent-primary)]" />
            <span className="text-[12px] font-medium text-[var(--text-primary)] leading-tight">
              {t('qa.quick.insights')}
            </span>
          </button>

          <button
            type="button"
            disabled={!hasContent || streaming}
            onClick={() => void sendQuestion('', 'followup')}
            className="flex flex-col items-start gap-1.5 p-2.5 rounded-xl bg-emerald-500/[0.08] hover:bg-emerald-500/[0.14] border border-emerald-500/20 disabled:opacity-40 text-left transition-colors"
          >
            <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-[12px] font-medium text-[var(--text-primary)] leading-tight">
              {t('qa.quick.followup')}
            </span>
          </button>
        </div>

        {/* Suggested Questions ("猜你想问") when conversation is empty */}
        {messages.length === 0 && !streaming && (
          <div className="space-y-2.5 pt-1">
            <div className="text-[11.5px] font-medium text-[var(--text-secondary)]">
              {t('qa.suggestedTitle')}
            </div>
            {!hasContent ? (
              <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
                {t('qa.emptyNoContent')}
              </div>
            ) : (
              <div className="space-y-2">
                {effectiveSuggestions.map((q, idx) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendQuestion(q, 'chat')}
                    className="group w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-card)] hover:bg-[var(--bg-row-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-left transition-all shadow-sm"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                          QUESTION_ACCENT_STYLES[idx % QUESTION_ACCENT_STYLES.length]
                        }`}
                      >
                        <MessageSquareText className="w-3 h-3" />
                      </span>
                      <span className="text-[12.5px] text-[var(--text-primary)] leading-snug line-clamp-2">
                        {q}
                      </span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-tertiary)] group-hover:text-[var(--accent-primary)] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Conversation History */}
        {messages.length > 0 && (
          <div className="space-y-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const badge = actionLabel(msg.actionType);
              const tsChips = !isUser ? extractTimestampChips(msg.content) : [];

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-md px-3.5 py-2.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[12.5px] text-[var(--text-primary)] leading-relaxed">
                      {badge && (
                        <div className="text-[10.5px] font-semibold text-[var(--accent-primary)] mb-0.5">
                          {badge}
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3.5 space-y-2.5 shadow-sm"
                >
                  {badge && (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[10.5px] font-medium">
                      <Sparkles className="w-2.5 h-2.5" />
                      {badge}
                    </div>
                  )}
                  <div className="mn-markdown mn-markdown-compact">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  </div>

                  {tsChips.length > 0 && onJumpToTimestamp && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                      <span className="text-[10.5px] text-[var(--text-tertiary)]">{t('qa.sources')}</span>
                      {tsChips.map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => onJumpToTimestamp(chip.ms)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] text-[10.5px] font-mono text-[var(--text-secondary)] hover:text-[var(--accent-primary)] border border-[var(--border-subtle)] transition-colors"
                          title={t('qa.jumpToTranscript')}
                        >
                          <Clock className="w-2.5 h-2.5" />
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 text-[10.5px] text-[var(--text-tertiary)]">
                    <span className="truncate">
                      {msg.model ? `${msg.provider} / ${msg.model}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.content)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          {t('detail.copied')}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          {t('qa.copy')}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Active Streaming Assistant Bubble */}
        {streaming && (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--accent-border)] p-3.5 space-y-2 shadow-sm">
            <div className="flex items-center justify-between text-[11px] text-[var(--accent-primary)] font-medium">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 animate-pulse" />
                {actionLabel(streamActionType)
                  ? `${actionLabel(streamActionType)} · ${t('qa.thinking')}`
                  : t('qa.thinking')}
              </span>
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 text-[10.5px] transition-colors"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                {t('qa.stop')}
              </button>
            </div>
            {streamContent ? (
              <div className="mn-markdown mn-markdown-compact">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{streamContent}</ReactMarkdown>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 py-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce [animation-delay:120ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)] animate-bounce [animation-delay:240ms]" />
              </div>
            )}
          </div>
        )}

        {/* Compact follow-up suggestions after messages */}
        {messages.length > 0 && !streaming && hasContent && effectiveSuggestions.length > 0 && (
          <div className="pt-1 space-y-1.5">
            <div className="text-[10.5px] font-medium text-[var(--text-tertiary)]">
              {t('qa.continueAsk')}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {effectiveSuggestions.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendQuestion(q, 'chat')}
                  className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent-primary)] transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {referencedHistory.length > 0 && (
          <div className="px-3 py-2 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] text-[var(--text-secondary)] space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-[var(--accent-primary)]">
              <History className="w-3 h-3" />
              {t('qa.historyUsed')} ({referencedHistory.length})
            </div>
            <div className="flex flex-wrap gap-1">
              {referencedHistory.map((m) => (
                <span
                  key={m.id}
                  className="px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10.5px] text-[var(--text-primary)] truncate max-w-[200px]"
                  title={m.title}
                >
                  {m.title}
                </span>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300 leading-relaxed">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Bottom Input Composer */}
      <div className="p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] p-2.5 transition-colors shadow-sm">
          <textarea
            rows={2}
            value={input}
            disabled={!hasContent || streaming}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={hasContent ? t('qa.inputPlaceholder') : t('qa.inputDisabledPlaceholder')}
            className="w-full resize-none bg-transparent text-[12.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none disabled:opacity-50"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={toggleIncludeHistory}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors shrink-0 ${
                  includeHistory
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={t('qa.historyToggleHint')}
              >
                <History className="w-3 h-3" />
                {t('qa.historyToggle')}
              </button>
              <span className="text-[10.5px] text-[var(--text-tertiary)] truncate">{t('qa.inputHint')}</span>
            </div>
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="w-7 h-7 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shrink-0"
                title={t('qa.stop')}
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!hasContent || !input.trim()}
                onClick={handleSubmit}
                className="w-7 h-7 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-35 text-[var(--on-accent)] flex items-center justify-center transition-colors shrink-0"
                title={t('qa.send')}
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};
