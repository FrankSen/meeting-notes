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
  audioPath: string;
  createdAt: number;
  updatedAt: number;
}

export interface RelatedMeetingContext {
  id: string;
  title: string;
  startedAt: number;
  summaryExcerpt: string;
  matchedSnippets: string[];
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

export type QaActionType = 'chat' | 'mindmap' | 'insights' | 'followup';

export interface MeetingChatMessageRecord {
  id: string;
  meetingId: string;
  role: 'user' | 'assistant';
  content: string;
  actionType: QaActionType;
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
        audio_path TEXT NOT NULL DEFAULT '',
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

      CREATE TABLE IF NOT EXISTS meeting_chat_messages (
        id TEXT PRIMARY KEY,
        meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        action_type TEXT NOT NULL DEFAULT 'chat',
        model TEXT NOT NULL DEFAULT '',
        provider TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_chat_meeting_created
        ON meeting_chat_messages(meeting_id, created_at ASC);

      CREATE VIRTUAL TABLE IF NOT EXISTS transcript_fts USING fts5(
        meeting_id UNINDEXED,
        text
      );
    `);

    // Safe additive column migration for existing databases
    const cols = this.conn.prepare(`PRAGMA table_info(meetings)`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'audio_path')) {
      this.conn.exec(`ALTER TABLE meetings ADD COLUMN audio_path TEXT NOT NULL DEFAULT '';`);
    }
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

  public setMeetingAudioPath(id: string, audioFileName: string): void {
    const clean = path.basename(audioFileName.trim());
    this.conn
      .prepare(`UPDATE meetings SET audio_path = ?, updated_at = ? WHERE id = ?`)
      .run(clean, Date.now(), id);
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

  public updateSummaryJson(
    summaryId: string,
    summaryJson: string,
    markdown?: string,
    overview?: string,
  ): MeetingSummaryRecord | null {
    if (markdown !== undefined && overview !== undefined) {
      this.conn
        .prepare(`UPDATE meeting_summaries SET summary_json = ?, markdown = ?, overview = ? WHERE id = ?`)
        .run(summaryJson, markdown, overview, summaryId);
    } else if (markdown !== undefined) {
      this.conn
        .prepare(`UPDATE meeting_summaries SET summary_json = ?, markdown = ? WHERE id = ?`)
        .run(summaryJson, markdown, summaryId);
    } else {
      this.conn
        .prepare(`UPDATE meeting_summaries SET summary_json = ? WHERE id = ?`)
        .run(summaryJson, summaryId);
    }
    const row = this.conn.prepare(`SELECT * FROM meeting_summaries WHERE id = ?`).get(summaryId) as any;
    return row ? mapSummary(row) : null;
  }

  public renameSpeakerLabel(meetingId: string, oldLabel: string, newLabel: string): number {
    const cleanNew = newLabel.trim().slice(0, 32);
    const cleanOld = oldLabel.trim();
    if (!cleanNew || !cleanOld || cleanNew === cleanOld) return 0;
    const info = this.conn
      .prepare(`UPDATE transcript_segments SET speaker_label = ? WHERE meeting_id = ? AND speaker_label = ?`)
      .run(cleanNew, meetingId, cleanOld);
    if (info.changes > 0) {
      this.conn.prepare(`UPDATE meetings SET updated_at = ? WHERE id = ?`).run(Date.now(), meetingId);
    }
    return Number(info.changes);
  }

  private rebuildTranscriptFts(meetingId: string): void {
    this.conn.prepare(`DELETE FROM transcript_fts WHERE meeting_id = ?`).run(meetingId);
    const rows = this.conn
      .prepare(`SELECT text FROM transcript_segments WHERE meeting_id = ? ORDER BY timestamp_ms ASC, id ASC`)
      .all(meetingId) as Array<{ text: string }>;
    const insertStmt = this.conn.prepare(`INSERT INTO transcript_fts (meeting_id, text) VALUES (?, ?)`);
    for (const r of rows) {
      insertStmt.run(meetingId, r.text);
    }
  }

  /**
   * Updates one transcript segment (or collapses a merged group of consecutive segments
   * into the first segment with the corrected text), keeping FTS5 search index in sync.
   */
  public updateTranscriptSegments(
    meetingId: string,
    segmentIds: number[],
    newText: string,
  ): TranscriptSegmentRecord | null {
    const clean = newText.trim();
    const ids = segmentIds.filter((id) => Number.isInteger(id) && id > 0);
    if (!clean || ids.length === 0) return null;

    const primaryId = ids[0];
    const info = this.conn
      .prepare(`UPDATE transcript_segments SET text = ? WHERE id = ? AND meeting_id = ?`)
      .run(clean, primaryId, meetingId);
    if (info.changes === 0) return null;

    if (ids.length > 1) {
      const rest = ids.slice(1);
      const placeholders = rest.map(() => '?').join(',');
      this.conn
        .prepare(`DELETE FROM transcript_segments WHERE meeting_id = ? AND id IN (${placeholders})`)
        .run(meetingId, ...rest);
    }

    this.rebuildTranscriptFts(meetingId);
    this.conn.prepare(`UPDATE meetings SET updated_at = ? WHERE id = ?`).run(Date.now(), meetingId);

    const row = this.conn
      .prepare(
        `SELECT id, meeting_id, speaker, speaker_label, text, timestamp_ms, confidence
         FROM transcript_segments WHERE id = ?`,
      )
      .get(primaryId) as any;
    if (!row) return null;
    return {
      id: row.id,
      meetingId: row.meeting_id,
      speaker: row.speaker === 'me' ? 'me' : 'other',
      speakerLabel: row.speaker_label,
      text: row.text,
      timestampMs: row.timestamp_ms,
      confidence: row.confidence,
    };
  }

  public deleteTranscriptSegments(meetingId: string, segmentIds: number[]): number {
    const ids = segmentIds.filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return 0;
    const placeholders = ids.map(() => '?').join(',');
    const info = this.conn
      .prepare(`DELETE FROM transcript_segments WHERE meeting_id = ? AND id IN (${placeholders})`)
      .run(meetingId, ...ids);
    if (info.changes > 0) {
      this.rebuildTranscriptFts(meetingId);
      this.conn.prepare(`UPDATE meetings SET updated_at = ? WHERE id = ?`).run(Date.now(), meetingId);
    }
    return Number(info.changes);
  }

  public getChatMessages(meetingId: string): MeetingChatMessageRecord[] {
    const rows = this.conn
      .prepare(
        `SELECT id, meeting_id, role, content, action_type, model, provider, created_at
         FROM meeting_chat_messages WHERE meeting_id = ? ORDER BY created_at ASC, rowid ASC`,
      )
      .all(meetingId) as any[];
    return rows.map(mapChatMessage);
  }

  public appendChatMessage(input: {
    meetingId: string;
    role: 'user' | 'assistant';
    content: string;
    actionType?: QaActionType;
    model?: string;
    provider?: string;
  }): MeetingChatMessageRecord {
    const id = uuidv4();
    const createdAt = Date.now();
    const actionType: QaActionType = input.actionType ?? 'chat';
    const model = input.model ?? '';
    const provider = input.provider ?? '';
    this.conn
      .prepare(
        `INSERT INTO meeting_chat_messages
         (id, meeting_id, role, content, action_type, model, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.meetingId, input.role, input.content, actionType, model, provider, createdAt);
    return {
      id,
      meetingId: input.meetingId,
      role: input.role,
      content: input.content,
      actionType,
      model,
      provider,
      createdAt,
    };
  }

  public clearChatMessages(meetingId: string): boolean {
    const info = this.conn.prepare(`DELETE FROM meeting_chat_messages WHERE meeting_id = ?`).run(meetingId);
    return info.changes >= 0;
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
      // FTS5 unicode61 tokenizes continuous CJK strings as single tokens; LIKE ensures Chinese substring matches work reliably.
      const segHits = this.conn
        .prepare(`SELECT DISTINCT meeting_id FROM transcript_segments WHERE text LIKE ? LIMIT ?`)
        .all(like, limit) as any[];
      for (const s of segHits) matchedIds.add(s.meeting_id);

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

  /**
   * Finds related historical meetings (excluding currentMeetingId) by matching keywords
   * across titles, summaries, personal notes, and transcript segments for cross-meeting AI Q&A.
   */
  public findRelatedMeetings(
    currentMeetingId: string,
    queryText: string,
    limit = 3,
  ): RelatedMeetingContext[] {
    const rawTokens = extractSearchKeywords(queryText);
    const scoreMap = new Map<string, { score: number; snippets: string[] }>();

    const bump = (meetingId: string, weight: number, snippet?: string) => {
      if (!meetingId || meetingId === currentMeetingId) return;
      const entry = scoreMap.get(meetingId) ?? { score: 0, snippets: [] };
      entry.score += weight;
      if (snippet && entry.snippets.length < 3 && !entry.snippets.includes(snippet)) {
        entry.snippets.push(snippet.slice(0, 220));
      }
      scoreMap.set(meetingId, entry);
    };

    for (const kw of rawTokens.slice(0, 8)) {
      const like = `%${kw}%`;
      const titleHits = this.conn
        .prepare(`SELECT id, title FROM meetings WHERE id != ? AND (title LIKE ? OR user_notes LIKE ?) LIMIT 10`)
        .all(currentMeetingId, like, like) as Array<{ id: string; title: string }>;
      for (const h of titleHits) bump(h.id, 3);

      const sumHits = this.conn
        .prepare(`SELECT meeting_id, overview FROM meeting_summaries WHERE meeting_id != ? AND (overview LIKE ? OR markdown LIKE ?) LIMIT 10`)
        .all(currentMeetingId, like, like) as Array<{ meeting_id: string; overview: string }>;
      for (const h of sumHits) bump(h.meeting_id, 2.5, h.overview);

      const segHits = this.conn
        .prepare(`SELECT meeting_id, text FROM transcript_segments WHERE meeting_id != ? AND text LIKE ? LIMIT 12`)
        .all(currentMeetingId, like) as Array<{ meeting_id: string; text: string }>;
      for (const h of segHits) bump(h.meeting_id, 1.5, h.text);
    }

    // Fallback to recent completed meetings if keyword search had few matches
    if (scoreMap.size < limit) {
      const recent = this.conn
        .prepare(`SELECT id FROM meetings WHERE id != ? ORDER BY started_at DESC LIMIT ?`)
        .all(currentMeetingId, limit) as Array<{ id: string }>;
      for (const r of recent) bump(r.id, 0.5);
    }

    const rankedIds = [...scoreMap.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, limit);

    const out: RelatedMeetingContext[] = [];
    for (const [id, meta] of rankedIds) {
      const m = this.getMeeting(id);
      if (!m) continue;
      const sum = this.getSummaries(id)[0];
      const summaryExcerpt = (sum?.markdown || sum?.overview || m.userNotes || '').slice(0, 1800);
      if (!summaryExcerpt && meta.snippets.length === 0) continue;
      out.push({
        id: m.id,
        title: m.title,
        startedAt: m.startedAt,
        summaryExcerpt,
        matchedSnippets: meta.snippets,
      });
    }
    return out;
  }
}

const SEARCH_STOPWORDS = new Set([
  '什么', '怎么', '如何', '哪些', '一下', '这个', '那个', '我们', '你们', '他们', '会议', '上次', '今天', '之前', '最近', '有没有', '是不是', '可以', '帮我',
  'what', 'how', 'when', 'where', 'which', 'with', 'about', 'from', 'that', 'this', 'have', 'were', 'last', 'meeting', 'previous', 'compare', 'difference',
]);

function extractSearchKeywords(text: string): string[] {
  const cleaned = String(text || '')
    .replace(/[？?！!。，,、；;：:""''()（）【】\[\]]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens: string[] = [];
  const seen = new Set<string>();
  const add = (tok: string) => {
    const t = tok.trim();
    if (t.length < 2 || SEARCH_STOPWORDS.has(t.toLowerCase()) || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    tokens.push(t);
  };

  // Extract Latin/numeric words and CJK chunks
  for (const part of cleaned.split(/\s+/)) {
    if (/^[A-Za-z0-9_-]{2,}$/.test(part)) {
      add(part);
    } else {
      const cjkRuns = part.match(/[\u4E00-\u9FFF]{2,}/g) || [];
      for (const run of cjkRuns) {
        if (run.length <= 4) {
          add(run);
        } else {
          // Sliding 2-char and 3-char windows for Chinese compound terms (e.g. 数据标准 / 信贷风控)
          for (let i = 0; i <= run.length - 2; i += 2) {
            add(run.slice(i, i + 2));
            if (i + 3 <= run.length) add(run.slice(i, i + 3));
          }
        }
      }
      const latinParts = part.match(/[A-Za-z0-9]{2,}/g) || [];
      for (const lp of latinParts) add(lp);
    }
  }
  return tokens;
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
    audioPath: r.audio_path ?? '',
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

function mapChatMessage(r: any): MeetingChatMessageRecord {
  const rawAction = String(r.action_type || 'chat');
  const actionType: QaActionType =
    rawAction === 'mindmap' || rawAction === 'insights' || rawAction === 'followup' ? rawAction : 'chat';
  return {
    id: r.id,
    meetingId: r.meeting_id,
    role: r.role === 'user' ? 'user' : 'assistant',
    content: r.content,
    actionType,
    model: r.model ?? '',
    provider: r.provider ?? '',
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
