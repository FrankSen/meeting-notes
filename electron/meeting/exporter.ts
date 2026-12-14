import { BrowserWindow, dialog } from 'electron';
import fs from 'node:fs';
import type { MeetingRecord, MeetingSummaryRecord, TranscriptSegmentRecord } from '../db/MeetingDatabase';

export type ExportFormat = 'markdown' | 'txt' | 'json' | 'pdf';

function formatTimestamp(ms: number, startMs: number): string {
  const sec = Math.max(0, Math.floor((ms - startMs) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function sanitizeFilename(title: string): string {
  return (title || 'meeting-notes')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function buildExportText(params: {
  meeting: MeetingRecord;
  segments: TranscriptSegmentRecord[];
  summary: MeetingSummaryRecord | null;
  includeTranscript: boolean;
}): string {
  const { meeting, segments, summary, includeTranscript } = params;
  const parts: string[] = [];

  if (summary?.markdown) {
    parts.push(summary.markdown.trim());
  } else {
    parts.push(`# ${meeting.title}`);
    if (meeting.userNotes.trim()) {
      parts.push(`\n## 个人笔记\n\n${meeting.userNotes.trim()}`);
    }
  }

  if (includeTranscript && segments.length > 0) {
    const lines = segments.map(
      (s) => `[${formatTimestamp(s.timestampMs, meeting.startedAt)}] **${s.speakerLabel}**: ${s.text}`,
    );
    parts.push(`\n---\n\n## 完整会议转录\n\n${lines.join('\n\n')}`);
  }

  return parts.join('\n\n').trim() + '\n';
}

export async function exportMeetingToFile(params: {
  parentWindow: BrowserWindow | null;
  meeting: MeetingRecord;
  segments: TranscriptSegmentRecord[];
  summary: MeetingSummaryRecord | null;
  format: ExportFormat;
  includeTranscript?: boolean;
}): Promise<{ ok: boolean; filePath?: string; canceled?: boolean }> {
  const extMap: Record<ExportFormat, { name: string; ext: string }> = {
    markdown: { name: 'Markdown', ext: 'md' },
    txt: { name: 'Plain Text', ext: 'txt' },
    json: { name: 'JSON', ext: 'json' },
    pdf: { name: 'PDF Document', ext: 'pdf' },
  };
  const info = extMap[params.format];
  const defaultName = `${sanitizeFilename(params.meeting.title)}.${info.ext}`;

  const res = await dialog.showSaveDialog(params.parentWindow ?? undefined as any, {
    defaultPath: defaultName,
    filters: [{ name: info.name, extensions: [info.ext] }],
  });

  if (res.canceled || !res.filePath) {
    return { ok: false, canceled: true };
  }

  const includeTranscript = params.includeTranscript !== false;
  if (params.format === 'json') {
    const payload = {
      meeting: params.meeting,
      summary: params.summary ? JSON.parse(params.summary.summaryJson) : null,
      transcript: includeTranscript ? params.segments : [],
    };
    fs.writeFileSync(res.filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { ok: true, filePath: res.filePath };
  }

  const md = buildExportText({
    meeting: params.meeting,
    segments: params.segments,
    summary: params.summary,
    includeTranscript,
  });

  if (params.format === 'markdown' || params.format === 'txt') {
    const out = params.format === 'txt' ? md.replace(/[#*_`>]/g, '') : md;
    fs.writeFileSync(res.filePath, out, 'utf8');
    return { ok: true, filePath: res.filePath };
  }

  // PDF via isolated offscreen BrowserWindow (zero network, local HTML only)
  const pdfBuf = await renderHtmlToPdf(md, params.meeting.title);
  fs.writeFileSync(res.filePath, pdfBuf);
  return { ok: true, filePath: res.filePath };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function markdownToSimpleHtml(md: string): string {
  return md
    .split('\n')
    .map((line) => {
      if (line.startsWith('# ')) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith('## ')) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith('> ')) return `<blockquote>${escapeHtml(line.slice(2))}</blockquote>`;
      if (line.startsWith('- [x] ')) return `<p class="li">☑ ${escapeHtml(line.slice(6))}</p>`;
      if (line.startsWith('- [ ] ')) return `<p class="li">☐ ${escapeHtml(line.slice(6))}</p>`;
      if (line.startsWith('- ')) return `<p class="li">• ${escapeHtml(line.slice(2))}</p>`;
      if (line.trim() === '---') return '<hr/>';
      if (!line.trim()) return '<div class="sp"></div>';
      return `<p>${escapeHtml(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`;
    })
    .join('\n');
}

async function renderHtmlToPdf(md: string, title: string): Promise<Buffer> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      javascript: false,
    },
  });
  try {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>
        body { font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; color: #1e293b; line-height: 1.6; padding: 32px; font-size: 13px; }
        h1 { font-size: 22px; margin: 0 0 8px; }
        h2 { font-size: 16px; margin: 20px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
        blockquote { margin: 8px 0; padding: 6px 12px; background: #f8fafc; border-left: 3px solid #6366f1; color: #475569; }
        p { margin: 4px 0; }
        .li { padding-left: 12px; }
        .sp { height: 6px; }
        hr { border: none; border-top: 1px solid #cbd5e1; margin: 20px 0; }
      </style></head><body>${markdownToSimpleHtml(md)}</body></html>`;
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    return await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' });
  } finally {
    win.destroy();
  }
}
