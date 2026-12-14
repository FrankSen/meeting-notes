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
  const isThisRecording =
    recordingState.status !== 'idle' && recordingState.meetingId === meeting.id;

  const [tab, setTab] = useState<DetailTab>(isThisRecording ? 'transcript' : summaries.length ? 'summary' : 'transcript');
  const [titleDraft, setTitleDraft] = useState(meeting.title);
  const [notesDraft, setNotesDraft] = useState(meeting.userNotes);
  const [templateId, setTemplateId] = useState(meeting.templateId || 'auto');
  const [speakerFilter, setSpeakerFilter] = useState<'all' | 'me' | 'other'>('all');
  const [viewRawMd, setViewRawMd] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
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
    } else if (summaries.length > 0 && tab === 'transcript' && segments.length > 0) {
      // Keep user's current tab
    }
  }, [isThisRecording, meeting.id]);

  useEffect(() => {
    if (!isThisRecording || recordingState.status !== 'recording') return;
    const t = setInterval(() => setElapsedTick((v) => v + 1), 1000);
    return () => clearInterval(t);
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
    await window.meetingApi.exportMeeting({
      meetingId: meeting.id,
      format,
      includeTranscript: true,
    });
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-950">
      {/* Top header */}
      <div className="px-6 pt-10 pb-4 border-b border-slate-800/80 bg-slate-950/80 titlebar-drag">
        <div className="flex items-start justify-between gap-4 titlebar-no-drag">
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
              className="w-full bg-transparent text-xl font-semibold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500/60 rounded px-1 -ml-1 truncate"
            />
            <div className="mt-1 flex items-center gap-3 text-xs text-slate-400">
              <span>{new Date(meeting.startedAt).toLocaleString()}</span>
              <span>·</span>
              <span>时长 {formatClock(liveElapsedMs)}</span>
              <span>·</span>
              <span>{segments.length} 条转写</span>
            </div>
          </div>

          {/* Right action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {!isThisRecording && (
              <>
                <select
                  value={templateId}
                  onChange={(e) => {
                    setTemplateId(e.target.value);
                    void onUpdateMeeting({ templateId: e.target.value });
                  }}
                  className="rounded-lg bg-slate-900 border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-200 max-w-[160px]"
                  title="选择会议总结模板"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>

                <button
                  disabled={generating || (segments.length === 0 && !notesDraft.trim())}
                  onClick={() => {
                    setTab('summary');
                    void onGenerateSummary(templateId);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {generating ? '生成中...' : activeSummary ? '重新总结' : '生成会议总结'}
                </button>

                <button
                  onClick={() => void handleCopy()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  title="复制 Markdown 纪要"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '已复制' : '复制'}
                </button>

                <div className="relative">
                  <button
                    onClick={() => setExportOpen((v) => !v)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" /> 导出
                  </button>
                  {exportOpen && (
                    <div className="absolute right-0 mt-1.5 w-36 rounded-xl bg-slate-900 border border-slate-700 shadow-xl py-1 z-30 text-xs">
                      <button
                        onClick={() => void handleExport('markdown')}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-800 text-slate-200"
                      >
                        Markdown (.md)
                      </button>
                      <button
                        onClick={() => void handleExport('pdf')}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-800 text-slate-200"
                      >
                        PDF 文档 (.pdf)
                      </button>
                      <button
                        onClick={() => void handleExport('txt')}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-800 text-slate-200"
                      >
                        纯文本 (.txt)
                      </button>
                      <button
                        onClick={() => void handleExport('json')}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-800 text-slate-200"
                      >
                        结构化 JSON (.json)
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Live Recording Control Bar */}
        {isThisRecording && (
          <div className="mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-4 titlebar-no-drag">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    recordingState.status === 'recording' ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span className="text-xs font-medium text-rose-200">
                  {recordingState.status === 'recording' ? '正在实时录音转写' : '录音已暂停'}
                </span>
                <span className="font-mono text-xs text-slate-300">{formatClock(liveElapsedMs)}</span>
              </div>

              {/* Dual level meters */}
              <div className="flex items-center gap-3 text-xs text-slate-300">
                {recordingState.micActive && (
                  <div className="flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-indigo-400" />
                    <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-400 transition-all duration-75"
                        style={{ width: `${Math.min(100, Math.round(audioLevels.mic * 300))}%` }}
                      />
                    </div>
                  </div>
                )}
                {recordingState.systemActive && (
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    <div className="w-16 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-75"
                        style={{ width: `${Math.min(100, Math.round(audioLevels.system * 300))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {recordingState.status === 'recording' ? (
                <button
                  onClick={onPause}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                >
                  <Pause className="w-3.5 h-3.5" /> 暂停
                </button>
              ) : (
                <button
                  onClick={onResume}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs text-white"
                >
                  <Play className="w-3.5 h-3.5" /> 继续
                </button>
              )}
              <button
                onClick={onStop}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white"
              >
                <Square className="w-3 h-3 fill-current" /> 结束会议
              </button>
            </div>
          </div>
        )}

        {isThisRecording && recordingState.warning && (
          <div className="mt-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 titlebar-no-drag">
            {recordingState.warning}
          </div>
        )}

        {/* Sub-navigation Tabs */}
        <div className="mt-4 flex items-center gap-1 titlebar-no-drag">
          {(
            [
              { id: 'summary', label: '会议总结', icon: Sparkles },
              { id: 'transcript', label: `实时转录 (${segments.length})`, icon: FileText },
              { id: 'notes', label: '个人笔记', icon: NotebookPen },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                tab === id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {tab === 'summary' && (
          <div className="max-w-3xl space-y-5">
            {generating && summaryProgress && (
              <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-2">
                <div className="flex items-center justify-between text-xs text-indigo-200">
                  <span>{summaryProgress.detail}</span>
                  <span>{summaryProgress.progress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-300"
                    style={{ width: `${summaryProgress.progress}%` }}
                  />
                </div>
              </div>
            )}

            {summaryError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                总结生成失败：{summaryError}
              </div>
            )}

            {!activeSummary && !generating && (
              <div className="p-10 rounded-2xl border border-dashed border-slate-800 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-indigo-400 mx-auto" />
                <div className="text-sm font-medium text-slate-200">尚未生成会议总结</div>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  录音结束后点击右上角「生成会议总结」，系统将自动对长会议分块提炼、合并去重，生成结构化的主题要点、决策与待办事项。
                </p>
              </div>
            )}

            {activeSummary && (
              <>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    模型：{activeSummary.provider} / {activeSummary.model} · 生成于{' '}
                    {new Date(activeSummary.createdAt).toLocaleString()}
                  </span>
                  <button
                    onClick={() => setViewRawMd((v) => !v)}
                    className="text-indigo-400 hover:text-indigo-300"
                  >
                    {viewRawMd ? '切换结构化视图' : '查看 Markdown 原文'}
                  </button>
                </div>

                {viewRawMd || !parsedSummary ? (
                  <div className="prose prose-invert prose-sm max-w-none p-5 rounded-2xl bg-slate-900/70 border border-slate-800">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeSummary.markdown}</ReactMarkdown>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Overview */}
                    {(parsedSummary.overview || parsedSummary.tldr?.length > 0) && (
                      <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                          会议总览
                        </h3>
                        {parsedSummary.overview ? (
                          <p className="text-sm leading-7 text-slate-200 whitespace-pre-line">
                            {parsedSummary.overview}
                          </p>
                        ) : (
                          <ul className="space-y-1.5 text-sm text-slate-200 list-disc pl-5">
                            {parsedSummary.tldr.map((line: string, i: number) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        )}
                      </section>
                    )}

                    {/* Decisions */}
                    {parsedSummary.decisions?.length > 0 && (
                      <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" /> 关键决策
                        </h3>
                        <ul className="space-y-2 text-sm text-slate-200">
                          {parsedSummary.decisions.map((d: any, i: number) => (
                            <li key={d.id || i} className="flex items-start gap-2">
                              <span className="text-emerald-400 mt-1">•</span>
                              <span>
                                {d.text}
                                {d.owner && (
                                  <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                    {d.owner}
                                  </span>
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Action Items */}
                    {parsedSummary.actionItems?.length > 0 && (
                      <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2.5">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
                          <ListChecks className="w-3.5 h-3.5" /> 待办事项
                        </h3>
                        <ul className="space-y-2 text-sm text-slate-200">
                          {parsedSummary.actionItems.map((a: any, i: number) => (
                            <li key={a.id || i} className="flex items-start gap-2.5">
                              <span className="mt-1 w-3.5 h-3.5 rounded border border-slate-600 shrink-0" />
                              <div>
                                <span>{a.text}</span>
                                <div className="flex gap-2 mt-1 text-xs text-slate-400">
                                  {a.owner && <span>负责人：{a.owner}</span>}
                                  {a.deadline && <span>截止：{a.deadline}</span>}
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Topic Sections */}
                    {parsedSummary.sections?.map((sec: any) =>
                      sec.bullets?.length > 0 ? (
                        <section
                          key={sec.id || sec.title}
                          className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2"
                        >
                          <h3 className="text-sm font-semibold text-white">{sec.title}</h3>
                          <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-5">
                            {sec.bullets.map((b: any, i: number) => (
                              <li key={b.id || i}>{b.text}</li>
                            ))}
                          </ul>
                        </section>
                      ) : null,
                    )}

                    {/* Open Questions */}
                    {parsedSummary.openQuestions?.length > 0 && (
                      <section className="p-5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
                          <HelpCircle className="w-3.5 h-3.5" /> 待确认问题
                        </h3>
                        <ul className="space-y-1.5 text-sm text-slate-300 list-disc pl-5">
                          {parsedSummary.openQuestions.map((q: any, i: number) => (
                            <li key={q.id || i}>{q.text}</li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {/* Risks */}
                    {parsedSummary.risks?.length > 0 && (
                      <section className="p-5 rounded-2xl bg-rose-950/20 border border-rose-500/20 space-y-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                          <AlertTriangle className="w-3.5 h-3.5" /> 风险与阻塞
                        </h3>
                        <ul className="space-y-1.5 text-sm text-slate-200 list-disc pl-5">
                          {parsedSummary.risks.map((r: any, i: number) => (
                            <li key={r.id || i}>{r.text}</li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'transcript' && (
          <div className="max-w-3xl space-y-4">
            <div className="flex items-center gap-2 text-xs">
              {(
                [
                  { id: 'all', label: '全部说话人' },
                  { id: 'me', label: '仅看「我」' },
                  { id: 'other', label: '仅看「对方」' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSpeakerFilter(f.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    speakerFilter === f.id
                      ? 'bg-indigo-600/25 text-indigo-300 border border-indigo-500/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredSegments.length === 0 && !interims.me && !interims.other && (
              <div className="p-10 rounded-2xl border border-dashed border-slate-800 text-center text-xs text-slate-400">
                {isThisRecording ? '正在监听音频，开始说话后将实时显示转写字幕...' : '暂无转写记录。'}
              </div>
            )}

            <div className="space-y-3">
              {filteredSegments.map((seg) => (
                <div
                  key={seg.id}
                  className={`p-3.5 rounded-xl border ${
                    seg.speaker === 'me'
                      ? 'bg-indigo-500/10 border-indigo-500/20'
                      : 'bg-slate-900/70 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span
                      className={`font-medium ${
                        seg.speaker === 'me' ? 'text-indigo-300' : 'text-emerald-300'
                      }`}
                    >
                      {seg.speakerLabel}
                    </span>
                    <span className="font-mono text-slate-500">
                      {formatClock(seg.timestampMs - meeting.startedAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{seg.text}</p>
                </div>
              ))}

              {/* Live interim bubbles */}
              {isThisRecording &&
                [interims.me, interims.other]
                  .filter((x): x is LiveInterim => Boolean(x && x.meetingId === meeting.id && x.text))
                  .map((it) => (
                    <div
                      key={it.speaker}
                      className="p-3.5 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 opacity-80"
                    >
                      <div className="text-xs text-slate-400 mb-1">{it.speakerLabel}（识别中…）</div>
                      <p className="text-sm text-slate-300 italic">{it.text}</p>
                    </div>
                  ))}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        )}

        {tab === 'notes' && (
          <div className="max-w-3xl h-full flex flex-col space-y-2">
            <div className="text-xs text-slate-400">
              你在会议中记下的要点会自动保存，并在生成会议总结时作为重点参考上下文。
            </div>
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => {
                if (notesDraft !== meeting.userNotes) {
                  void onUpdateMeeting({ userNotes: notesDraft });
                }
              }}
              placeholder="在此随手记录关键结论、问题或待办..."
              className="flex-1 min-h-[380px] w-full rounded-xl bg-slate-900/70 border border-slate-800 p-4 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}
      </div>
    </div>
  );
};
