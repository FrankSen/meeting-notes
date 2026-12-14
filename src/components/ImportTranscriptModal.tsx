import React, { useState } from 'react';
import { X, FileText } from 'lucide-react';
import type { MeetingRecord } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (meeting: MeetingRecord) => void;
}

export const ImportTranscriptModal: React.FC<Props> = ({ open, onClose, onCreated }) => {
  const [title, setTitle] = useState('');
  const [rawTranscript, setRawTranscript] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleSubmit = async () => {
    if (!rawTranscript.trim()) return;
    setSaving(true);
    try {
      const meeting = await window.meetingApi.createManualMeeting({
        title: title.trim() || undefined,
        rawTranscript,
        userNotes,
      });
      setTitle('');
      setRawTranscript('');
      setUserNotes('');
      onCreated(meeting);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2 text-white font-semibold text-sm">
            <FileText className="w-4 h-4 text-indigo-400" /> 导入已有会议转录并生成总结
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">会议标题（可选）</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：Q4 产品架构评审"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              转录文本（每行一条，支持「我: ...」「对方: ...」或纯文本）
            </label>
            <textarea
              rows={9}
              value={rawTranscript}
              onChange={(e) => setRawTranscript(e.target.value)}
              placeholder="我: 今天主要确认下周发布计划和数据库迁移风险。&#10;对方: 好的，接口联调周三前可以完成，但需要后端先提供测试环境。"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">个人笔记（可选）</label>
            <textarea
              rows={2}
              value={userNotes}
              onChange={(e) => setUserNotes(e.target.value)}
              placeholder="重点关注上线时间与负责人"
              className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button onClick={onClose} className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800">
              取消
            </button>
            <button
              disabled={saving || !rawTranscript.trim()}
              onClick={() => void handleSubmit()}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-medium text-white"
            >
              {saving ? '保存中...' : '创建会议'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
