import type { TranscriptSegment } from '../types';

export interface TranscriptDisplayGroup {
  key: string;
  segmentIds: number[];
  speaker: 'me' | 'other';
  speakerLabel: string;
  text: string;
  startTimestampMs: number;
  endTimestampMs: number;
}

const LATIN_END_RE = /[A-Za-z0-9]$/;
const LATIN_START_RE = /^[A-Za-z0-9]/;
const LATIN_PUNCT_END_RE = /[.,!?;:]$/;

/**
 * Joins two consecutive transcript fragments smoothly across both CJK and Latin scripts
 * without inserting awkward spaces between Chinese characters or gluing English words together.
 */
export function joinTranscriptFragments(prev: string, next: string): string {
  const a = prev.trim();
  const b = next.trim();
  if (!a) return b;
  if (!b) return a;
  if (LATIN_END_RE.test(a) && LATIN_START_RE.test(b)) {
    return `${a} ${b}`;
  }
  if (LATIN_PUNCT_END_RE.test(a)) {
    return `${a} ${b}`;
  }
  return `${a}${b}`;
}

export interface GroupTranscriptOptions {
  /** 'merged' combines consecutive same-speaker fragments into readable paragraphs; 'raw' keeps 1:1 lines. */
  mode: 'merged' | 'raw';
  /** Maximum silence gap (ms) between consecutive fragments to still merge them. Default: 25s. */
  maxGapMs?: number;
  /** Maximum character length per merged paragraph to keep scanning comfortable. Default: 380 chars. */
  maxChars?: number;
}

export function groupTranscriptSegments(
  segments: TranscriptSegment[],
  opts: GroupTranscriptOptions,
): TranscriptDisplayGroup[] {
  if (!segments.length) return [];

  if (opts.mode === 'raw') {
    return segments.map((seg) => ({
      key: `seg-${seg.id}`,
      segmentIds: [seg.id],
      speaker: seg.speaker,
      speakerLabel: seg.speakerLabel,
      text: seg.text,
      startTimestampMs: seg.timestampMs,
      endTimestampMs: seg.timestampMs,
    }));
  }

  const maxGapMs = opts.maxGapMs ?? 25_000;
  const maxChars = opts.maxChars ?? 380;
  const groups: TranscriptDisplayGroup[] = [];

  for (const seg of segments) {
    const last = groups[groups.length - 1];
    const sameSpeaker =
      last &&
      last.speaker === seg.speaker &&
      last.speakerLabel === seg.speakerLabel;
    const withinGap = last && Math.abs(seg.timestampMs - last.endTimestampMs) <= maxGapMs;
    const withinLength = last && last.text.length + seg.text.length <= maxChars;

    if (sameSpeaker && withinGap && withinLength) {
      last.segmentIds.push(seg.id);
      last.text = joinTranscriptFragments(last.text, seg.text);
      last.endTimestampMs = Math.max(last.endTimestampMs, seg.timestampMs);
    } else {
      groups.push({
        key: `grp-${seg.id}`,
        segmentIds: [seg.id],
        speaker: seg.speaker,
        speakerLabel: seg.speakerLabel,
        text: seg.text,
        startTimestampMs: seg.timestampMs,
        endTimestampMs: seg.timestampMs,
      });
    }
  }

  return groups;
}
