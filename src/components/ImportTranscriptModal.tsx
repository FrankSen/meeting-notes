import React, { useState } from 'react';
import { X, FileText } from 'lucide-react';
import type { MeetingRecord } from '../types';
import { useI18n } from '../i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (meeting: MeetingRecord) => void;
}

export const ImportTranscriptModal: React.FC<Props> = ({ open, onClose, onCreated }) => {
  const { t } = useI18n();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden"
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold text-sm">
            <FileText className="w-4 h-4 text-[var(--accent-primary)]" />
            {t('import.title')}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">{t('import.desc')}</p>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t('import.meetingTitle')}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('import.meetingTitlePlaceholder')}
              className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t('import.transcriptLabel')}
            </label>
            <textarea
              rows={8}
              value={rawTranscript}
              onChange={(e) => setRawTranscript(e.target.value)}
              placeholder={t('import.transcriptPlaceholder')}
              className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] font-mono focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t('import.notesLabel')}
            </label>
            <textarea
              rows={2}
              value={userNotes}
              onChange={(e) => setUserNotes(e.target.value)}
              placeholder={t('import.notesPlaceholder')}
              className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-row-hover)] transition-colors"
            >
              {t('import.cancel')}
            </button>
            <button
              disabled={saving || !rawTranscript.trim()}
              onClick={() => void handleSubmit()}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-xs font-medium text-[var(--on-accent)] transition-colors"
            >
              {saving ? t('import.creating') : t('import.confirm')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
