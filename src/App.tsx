import React, { useCallback, useEffect, useState } from 'react';
import {
  Mic,
  Settings,
  Search,
  Trash2,
  FileUp,
  ShieldCheck,
  Sparkles,
  Clock,
} from 'lucide-react';
import type {
  LiveInterim,
  MeetingListItem,
  MeetingRecord,
  MeetingSummaryRecord,
  RecordingState,
  SummaryProgress,
  TemplateInfo,
  TranscriptSegment,
} from './types';
import { SettingsModal } from './components/SettingsModal';
import { ImportTranscriptModal } from './components/ImportTranscriptModal';
import { MeetingDetailView } from './components/MeetingDetailView';

function formatDurationBadge(ms: number): string {
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return `${Math.max(0, Math.floor(ms / 1000))}秒`;
  return `${mins}分钟`;
}

export default function App() {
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
  const [generating, setGenerating] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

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
      window.meetingApi.onRecordingState((s) => setRecordingState(s)),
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
      window.meetingApi.onSummaryProgress((ev) => setSummaryProgress(ev)),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  const handleSelectMeeting = async (id: string) => {
    setSelectedId(id);
    setSummaryError(null);
    await loadDetail(id);
  };

  const handleStartRecording = async () => {
    setStartError(null);
    const res = await window.meetingApi.startRecording();
    if (!res.ok || !res.meeting) {
      setStartError(res.error || '无法启动录音');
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
    setGenerating(true);
    setSummaryError(null);
    try {
      const res = await window.meetingApi.generateSummary({
        meetingId: detail.meeting.id,
        templateId,
      });
      if (!res.ok) {
        setSummaryError(res.error || '生成会议总结失败');
      } else {
        await loadDetail(detail.meeting.id);
        await loadMeetings(searchQuery);
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 select-none">
      {/* Left Sidebar */}
      <aside className="w-72 shrink-0 border-r border-slate-800/80 bg-slate-900/50 flex flex-col">
        {/* macOS traffic light drag space */}
        <div className="h-11 px-4 flex items-center justify-end titlebar-drag">
          <span className="text-[11px] font-medium text-emerald-400/90 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> 零遥测本地版
          </span>
        </div>

        {/* Action Buttons */}
        <div className="px-3 pb-3 space-y-2">
          <button
            disabled={recordingState.status !== 'idle'}
            onClick={() => void handleStartRecording()}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-sm font-medium text-white shadow-lg shadow-indigo-950/50 transition"
          >
            <Mic className="w-4 h-4" />
            {recordingState.status === 'idle' ? '开始会议录音' : '录音进行中...'}
          </button>

          {startError && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 leading-snug">
              {startError}
            </div>
          )}

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="全文检索会议..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-950/80 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              onClick={() => setImportOpen(true)}
              title="导入已有转录文本"
              className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300"
            >
              <FileUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Meeting History List */}
        <div className="flex-1 overflow-y-auto px-2 space-y-1">
          {meetings.length === 0 ? (
            <div className="px-3 py-8 text-center text-xs text-slate-500">
              {searchQuery ? '未找到匹配的会议' : '暂无会议记录'}
            </div>
          ) : (
            meetings.map((m) => {
              const active = m.id === selectedId;
              const isRec = recordingState.status !== 'idle' && recordingState.meetingId === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => void handleSelectMeeting(m.id)}
                  className={`group px-3 py-2.5 rounded-xl cursor-pointer transition border ${
                    active
                      ? 'bg-slate-800/90 border-slate-700 text-white'
                      : 'border-transparent hover:bg-slate-800/40 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isRec && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />}
                      <span className="text-xs font-medium truncate">{m.title}</span>
                    </div>
                    {!isRec && (
                      <button
                        onClick={(e) => void handleDeleteMeeting(m.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-rose-300 transition"
                        title="删除会议"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {formatDurationBadge(m.durationMs)}
                    </span>
                    <span>·</span>
                    <span>{m.segmentCount} 条</span>
                    {m.hasSummary && (
                      <span className="text-indigo-400 flex items-center gap-0.5">
                        · <Sparkles className="w-2.5 h-2.5" /> 已总结
                      </span>
                    )}
                  </div>
                  {m.previewText && (
                    <p className="mt-1 text-[11px] text-slate-400 line-clamp-1">{m.previewText}</p>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Settings */}
        <div className="p-3 border-t border-slate-800/80">
          <button
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-xs font-medium text-slate-200 transition"
          >
            <Settings className="w-3.5 h-3.5" /> 音频 / 语音识别 / 模型设置
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col min-w-0 select-text">
        {detail ? (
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
            generating={generating}
            summaryError={summaryError}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
              <Mic className="w-7 h-7 text-indigo-400" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h1 className="text-lg font-semibold text-white">MeetingNotes — 纯本地会议转写与总结</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                双路采集本机麦克风与系统音频，支持 macOS Apple Speech 本地离线转写与 Ollama 本地总结；零遥测、零云端强制依赖、API Key 全程系统密钥链加密。
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => void handleStartRecording()}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white"
              >
                开始新会议录音
              </button>
              <button
                onClick={() => setImportOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                导入已有转录测试总结
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs text-slate-300"
              >
                配置模型与设备
              </button>
            </div>
          </div>
        )}
      </main>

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
