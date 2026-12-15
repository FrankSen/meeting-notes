import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';

export interface MeetingRecord {
  id: string;
  title: string;
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  status: 'recording' | 'completed';
  userNotes: string;
  templateId: string;
  createdAt: number;
  updatedAt: number;
}

export interface TranscriptSegmentRecord {
  id: number;
  meetingId: string;
  speaker: 'me' | 'other';
  speakerLabel: string;
  text: string;
  timestampMs: number;
  confidence: number;
}

export interface MeetingSummaryRecord {
  id: string;
  meetingId: string;
  templateId: string;
  title: string;
  overview: string;
  markdown: string;
  summaryJson: string; // Serialized MeetingSummaryV3
  model: string;
  provider: string;
  createdAt: number;
}

export interface MeetingListItem extends MeetingRecord {
  segmentCount: number;
  hasSummary: boolean;
  previewText: string;
}

export class MeetingDatabase {
  private static instance: MeetingDatabase | null = null;
  private db: DatabaseSync | null = null;

  public static getInstance(): MeetingDatabase {
    if (!MeetingDatabase.instance) {
      MeetingDatabase.instance = new MeetingDatabase();
    }
    return MeetingDatabase.instance;
  }

  public init(userDataDir: string): void {
    if (this.db) return;
    fs.mkdirSync(userDataDir, { recursive: true });
    const dbPath = path.join(userDataDir, 'meeting-notes.db');
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.migrate();
  }

  public close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  private get conn(): DatabaseSync {
    if (!this.db) throw new Error('[MeetingDatabase] Database not initialized');
    return this.db;
  }

  private migrate(): void {
    this.conn.exec(`
      CREATE TABLE IF NOT EXISTS meetings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'recording',
        user_notes TEXT NOT NULL DEFAULT '',
        template_id TEXT NOT NULL DEFAULT 'auto',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS transcript_segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
        speaker TEXT NOT NULL,
        speaker_label TEXT NOT NULL,
        text TEXT NOT NULL,
        timestamp_ms INTEGER NOT NULL,
        confidence REAL NOT NULL DEFAULT 1.0
      );

      CREATE INDEX IF NOT EXISTS idx_segments_meeting_time
        ON transcript_segments(meeting_id, timestamp_ms);

      CREATE TABLE IF NOT EXISTS meeting_summaries (
        id TEXT PRIMARY KEY,
        meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
        template_id TEXT NOT NULL DEFAULT 'auto',
        title TEXT NOT NULL DEFAULT '',
        overview TEXT NOT NULL DEFAULT '',
        markdown TEXT NOT NULL DEFAULT '',
        summary_json TEXT NOT NULL,
        model TEXT NOT NULL DEFAULT '',
        provider TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_summaries_meeting_created
        ON meeting_summaries(meeting_id, created_at DESC);

      CREATE VIRTUAL TABLE IF NOT EXISTS transcript_fts USING fts5(
        meeting_id UNINDEXED,
        text
      );
    `);
  }

  public createMeeting(title?: string, templateId = 'auto'): MeetingRecord {
    const now = Date.now();
    const id = uuidv4();
    const defaultTitle = title?.trim() || formatDefaultTitle(now);
    this.conn
      .prepare(
        `INSERT INTO meetings (id, title, started_at, ended_at, duration_ms, status, user_notes, template_id, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 0, 'recording', '', ?, ?, ?)`,
      )
      .run(id, defaultTitle, now, templateId, now, now);
    return this.getMeeting(id)!;
  }

  public getMeeting(id: string): MeetingRecord | null {
    const row = this.conn.prepare(`SELECT * FROM meetings WHERE id = ?`).get(id) as any;
    return row ? mapMeeting(row) : null;
  }

  public finishMeeting(id: string, durationMs: number): MeetingRecord | null {
    const now = Date.now();
    this.conn
      .prepare(
        `UPDATE meetings SET status = 'completed', ended_at = ?, duration_ms = ?, updated_at = ? WHERE id = ?`,
      )
      .run(now, Math.max(0, Math.round(durationMs)), now, id);
    return this.getMeeting(id);
  }

  public updateMeeting(
    id: string,
    patch: { title?: string; userNotes?: string; templateId?: string },
  ): MeetingRecord | null {
    const existing = this.getMeeting(id);
    if (!existing) return null;
    const now = Date.now();
    this.conn
      .prepare(
        `UPDATE meetings SET title = ?, user_notes = ?, template_id = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
        patch.userNotes !== undefined ? patch.userNotes : existing.userNotes,
        patch.templateId !== undefined ? patch.templateId : existing.templateId,
        now,
        id,
      );
    return this.getMeeting(id);
  }

  public deleteMeeting(id: string): boolean {
    this.conn.prepare(`DELETE FROM transcript_fts WHERE meeting_id = ?`).run(id);
    const info = this.conn.prepare(`DELETE FROM meetings WHERE id = ?`).run(id);
    return info.changes > 0;
  }

  public appendSegment(input: {
    meetingId: string;
    speaker: 'me' | 'other';
    speakerLabel: string;
    text: string;
    timestampMs: number;
    confidence?: number;
  }): TranscriptSegmentRecord {
    const cleaned = input.text.trim();
    const info = this.conn
      .prepare(
        `INSERT INTO transcript_segments (meeting_id, speaker, speaker_label, text, timestamp_ms, confidence)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.meetingId,
        input.speaker,
        input.speakerLabel,
        cleaned,
        Math.round(input.timestampMs),
        input.confidence ?? 1.0,
      );
    this.conn
      .prepare(`INSERT INTO transcript_fts (meeting_id, text) VALUES (?, ?)`)
      .run(input.meetingId, cleaned);
    this.conn
      .prepare(`UPDATE meetings SET updated_at = ? WHERE id = ?`)
      .run(Date.now(), input.meetingId);
    return {
      id: Number(info.lastInsertRowid),
      meetingId: input.meetingId,
      speaker: input.speaker,
      speakerLabel: input.speakerLabel,
      text: cleaned,
      timestampMs: Math.round(input.timestampMs),
      confidence: input.confidence ?? 1.0,
    };
  }

  public getSegments(meetingId: string): TranscriptSegmentRecord[] {
    const rows = this.conn
      .prepare(
        `SELECT id, meeting_id, speaker, speaker_label, text, timestamp_ms, confidence
         FROM transcript_segments WHERE meeting_id = ? ORDER BY timestamp_ms ASC, id ASC`,
      )
      .all(meetingId) as any[];
    return rows.map((r) => ({
      id: r.id,
      meetingId: r.meeting_id,
      speaker: r.speaker === 'me' ? 'me' : 'other',
      speakerLabel: r.speaker_label,
      text: r.text,
      timestampMs: r.timestamp_ms,
      confidence: r.confidence,
    }));
  }

  public saveSummary(input: Omit<MeetingSummaryRecord, 'id' | 'createdAt'>): MeetingSummaryRecord {
    const id = uuidv4();
    const createdAt = Date.now();
    this.conn
      .prepare(
        `INSERT INTO meeting_summaries
         (id, meeting_id, template_id, title, overview, markdown, summary_json, model, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.meetingId,
        input.templateId,
        input.title,
        input.overview,
        input.markdown,
        input.summaryJson,
        input.model,
        input.provider,
        createdAt,
      );
    // Auto-update meeting title if still default
    if (input.title && input.title.trim()) {
      const m = this.getMeeting(input.meetingId);
      if (m && isDefaultTitle(m.title)) {
        this.updateMeeting(input.meetingId, { title: input.title.trim() });
      }
    }
    return { id, ...input, createdAt };
  }

  public getSummaries(meetingId: string): MeetingSummaryRecord[] {
    const rows = this.conn
      .prepare(`SELECT * FROM meeting_summaries WHERE meeting_id = ? ORDER BY created_at DESC`)
      .all(meetingId) as any[];
    return rows.map(mapSummary);
  }

  public listMeetings(query?: string, limit = 100): MeetingListItem[] {
    const q = (query ?? '').trim();
    let meetingRows: any[];
    if (q) {
      const ftsQuery = q
        .replace(/["'*^]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`)
        .join(' ');
      const matchedIds = new Set<string>();
      if (ftsQuery) {
        try {
          const hits = this.conn
            .prepare(`SELECT DISTINCT meeting_id FROM transcript_fts WHERE transcript_fts MATCH ? LIMIT ?`)
            .all(ftsQuery, limit) as any[];
          for (const h of hits) matchedIds.add(h.meeting_id);
        } catch {
          /* fallback to LIKE below */
        }
      }
      const like = `%${q}%`;
      const direct = this.conn
        .prepare(
          `SELECT id FROM meetings WHERE title LIKE ? OR user_notes LIKE ? ORDER BY started_at DESC LIMIT ?`,
        )
        .all(like, like, limit) as any[];
      for (const d of direct) matchedIds.add(d.id);

      if (matchedIds.size === 0) return [];
      const placeholders = [...matchedIds].map(() => '?').join(',');
      meetingRows = this.conn
        .prepare(`SELECT * FROM meetings WHERE id IN (${placeholders}) ORDER BY started_at DESC LIMIT ?`)
        .all(...matchedIds, limit) as any[];
    } else {
      meetingRows = this.conn
        .prepare(`SELECT * FROM meetings ORDER BY started_at DESC LIMIT ?`)
        .all(limit) as any[];
    }

    const segCountStmt = this.conn.prepare(`SELECT COUNT(*) AS c FROM transcript_segments WHERE meeting_id = ?`);
    const summaryStmt = this.conn.prepare(
      `SELECT overview FROM meeting_summaries WHERE meeting_id = ? ORDER BY created_at DESC LIMIT 1`,
    );
    const firstSegStmt = this.conn.prepare(
      `SELECT text FROM transcript_segments WHERE meeting_id = ? ORDER BY timestamp_ms ASC LIMIT 1`,
    );

    return meetingRows.map((r) => {
      const m = mapMeeting(r);
      const segCount = (segCountStmt.get(m.id) as any)?.c ?? 0;
      const sum = summaryStmt.get(m.id) as any;
      const firstSeg = !sum ? (firstSegStmt.get(m.id) as any) : null;
      return {
        ...m,
        segmentCount: segCount,
        hasSummary: Boolean(sum),
        previewText: (sum?.overview || firstSeg?.text || '').slice(0, 140),
      };
    });
  }
}

function mapMeeting(r: any): MeetingRecord {
  return {
    id: r.id,
    title: r.title,
    startedAt: r.started_at,
    endedAt: r.ended_at ?? null,
    durationMs: r.duration_ms ?? 0,
    status: r.status === 'recording' ? 'recording' : 'completed',
    userNotes: r.user_notes ?? '',
    templateId: r.template_id ?? 'auto',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapSummary(r: any): MeetingSummaryRecord {
  return {
    id: r.id,
    meetingId: r.meeting_id,
    templateId: r.template_id,
    title: r.title,
    overview: r.overview,
    markdown: r.markdown,
    summaryJson: r.summary_json,
    model: r.model,
    provider: r.provider,
    createdAt: r.created_at,
  };
}

function formatDefaultTitle(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `会议记录 ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isDefaultTitle(title: string): boolean {
  const t = title.trim();
  return (
    /^会议记录\s+\d{4}-\d{2}-\d{2}/.test(t) ||
    /^Meeting\s+\d{4}-\d{2}-\d{2}/.test(t) ||
    t === '导入的会议记录'
  );
}
