import type { SummaryLLM as LLMHelper } from '../llm/LLMClient';
import type { ChunkMeetingAtoms, MeetingModeSectionInput, TranscriptChunk } from './types';
import { MeetingSummarySchemaValidator, dropAssistantSourcedAtoms } from './MeetingSummarySchemaValidator';
import { generateStructured } from './generateStructured';
import { sectionGuidance as guidanceForSection } from './sectionInstructions';
import { anchorAtomTimes, chunkElapsedRange } from './evidenceTimes';
import { chunkDensityTarget, headingBudgetForTranscript, renderNotesPromptContext, userNoteHeadings, type NotesPromptContext } from './meetingNotesContext';

const MISSING_TRANSCRIPT_REFUSAL_RE =
  /(未提供.{0,12}(会议)?(原文|转录|转写|内容|记录)|没有提供.{0,12}(会议)?(原文|转录|转写|内容|记录)|缺少.{0,12}(会议)?(原文|转录|转写)|无法确认讨论内容|no\s+(meeting\s+)?transcript\s+(was\s+)?provided|transcript\s+(is|was)\s+(missing|empty|not\s+provided))/i;

export function isMissingTranscriptRefusal(text: string | undefined | null): boolean {
  const s = (text || '').trim();
  return Boolean(s && MISSING_TRANSCRIPT_REFUSAL_RE.test(s));
}

export class ChunkSummaryGenerator {
  private readonly validator = new MeetingSummarySchemaValidator();
  private lastError: string | null = null;

  constructor(private readonly llmHelper: LLMHelper) {}

  public getLastError(): string | null {
    return this.lastError;
  }

  async generateAtoms(params: {
    chunk: TranscriptChunk;
    totalChunks: number;
    modeTemplateType?: string | null;
    modeNoteSections?: MeetingModeSectionInput[];
    modeContextBlock?: string;
    notesContext?: NotesPromptContext | null;
    meetingTotalChars?: number;
  }): Promise<ChunkMeetingAtoms | null> {
    this.lastError = null;
    const { systemPrompt, jsonShapeHint } = buildChunkPrompt(params);

    // Route through the bulletproof structured-generation ladder: extract → validate →
    // retry/repair-once → (no fallback — a null chunk is dropped and others still reduce).
    const result = await generateStructured<ChunkMeetingAtoms>({
      schemaName: 'ChunkMeetingAtoms',
      systemPrompt,
      jsonShapeHint,
      userContent: params.chunk.text,
      llmHelper: this.llmHelper,
      // Give dense structured extraction and reasoning/gateway models sufficient time budget.
      callOpts: { purpose: 'extraction', timeoutMs: 120000 },
      validate: (raw) => {
        const atoms = this.validator.validateAndRepairAtoms(raw, params.chunk.chunkIndex, {
          allowedSectionTitles: (params.modeNoteSections || []).map(s => s.title),
          chunkText: params.chunk.text,
        });
        if (!atoms) return { ok: false, errors: ['atoms failed validation'], repaired: false };
        return { ok: true, data: atoms, errors: [], repaired: true };
      },
    });

    if (!result.ok || !result.data) {
      this.lastError = result.errors[0] || 'atoms failed validation';
      return null;
    }
    // Only a chunk that actually contains chat lines can cite the assistant.
    // The model cites times as seconds-into-the-meeting labels; everything
    // downstream works in clock time (see evidenceTimes.ts).
    const anchored = anchorAtomTimes(result.data, params.chunk);
    const atoms = chunkHasChatLines(params.chunk) ? dropAssistantSourcedAtoms(anchored) : anchored;
    // Treat a content-less atoms object (parseable but empty, or only a "no transcript provided"
    // refusal message with no extracted findings) as a failed/dropped chunk instead of saving a
    // bogus summary to the UI.
    const hasStructuredSubstance =
      atoms.decisions.length > 0
      || atoms.actionItems.length > 0
      || (atoms.deadlines?.length ?? 0) > 0
      || atoms.openQuestions.length > 0
      || atoms.risks.length > 0
      || atoms.topics.length > 0
      || Object.keys(atoms.modeSpecificFindings || {}).length > 0
      || Boolean(atoms.overview && atoms.overview.length >= 20 && !isMissingTranscriptRefusal(atoms.overview));

    if (!hasStructuredSubstance && (!atoms.brief || isMissingTranscriptRefusal(atoms.brief))) {
      if (isMissingTranscriptRefusal(atoms.brief) || isMissingTranscriptRefusal(atoms.overview)) {
        this.lastError = '模型返回了“未提供会议原文”的无效空响应，请点击重新生成或切换模型。';
      }
      return null;
    }
    return {
      ...atoms,
      chunkIndex: params.chunk.chunkIndex,
      // The chunk's own span, measured from its lines. The model's echo of the
      // prompt's range is on the elapsed scale and is only a last resort for a
      // chunk with no stamped line.
      timeRange: params.chunk.timeRange?.startMs || params.chunk.timeRange?.endMs ? params.chunk.timeRange : atoms.timeRange,
    };
  }
}

/** True when the chunk holds a line typed to the assistant or its reply. */
export function chunkHasChatLines(chunk: TranscriptChunk): boolean {
  return (chunk.segments || []).some(segment => segment.chat === 'typed' || segment.chat === 'assistant_reply');
}

// Added to the prompt ONLY for a chunk that has such lines, so the prompt for
// an ordinary meeting is byte-for-byte what it was.
const CHAT_LINES_RULE = `- Lines from "Me (typed)" were typed by the user to their AI assistant during the meeting; they were NOT said aloud. "Assistant" lines are the assistant's replies to them. Note this exchange only as what the user asked the assistant and what it answered. Never describe a typed question as said in the meeting, and never call it unanswered when an Assistant line follows it.
- Never take a decision, action item, deadline, owner, risk, person or quote from an "Assistant" line: the assistant is not a participant and nothing it wrote happened in the meeting.
`;

export function buildChunkPrompt(params: {
  chunk: TranscriptChunk;
  totalChunks: number;
  modeTemplateType?: string | null;
  modeNoteSections?: MeetingModeSectionInput[];
  modeContextBlock?: string;
  /** Meeting context, last time, the user's notes, spelling list (meetingNotesContext.ts). */
  notesContext?: NotesPromptContext | null;
  /** Characters in the WHOLE meeting's transcript; sets the density target. */
  meetingTotalChars?: number;
}): { systemPrompt: string; jsonShapeHint: string } {
  // The mode's note sections are the SOURCE OF TRUTH for output. Each section carries a
  // per-section extraction instruction (sectionInstructions.ts: shipped for built-in text,
  // AI-compiled for the user's own, else its description).
  const sectionList = params.modeNoteSections || [];
  const sectionGuidance = sectionList.length > 0
    ? sectionList.map((section, i) => {
        // Shipped instruction for built-in text, else the user's compiled one, else the description.
        const guidance = guidanceForSection(section);
        return `${i + 1}. SECTION "${section.title}"\n   ${guidance}`;
      }).join('\n')
    : '';

  // Each section value is an array of finding OBJECTS so section bullets carry the same
  // evidence (speaker + timestamp + quote) as decisions/actions. Omit a section's key when
  // this chunk has nothing for it.
  // fromUserNotes is asked for only when the user typed notes: an ordinary
  // meeting's prompt stays byte-for-byte what it was.
  const hasUserNotes = !!params.notesContext?.userNotes;
  const userNotesField = hasUserNotes ? ', "fromUserNotes": false' : '';
  const isSinglePass = params.totalChunks <= 1;
  // Compact finding shape: timestampMs enables click-to-jump without bloating output tokens with long verbatim quotes.
  const findingShape = `{ "text": "concise grounded finding", "evidence": [{ "speakerName": "speaker", "timestampMs": 0 }], "confidence": "high"${userNotesField} }`;
  const sectionKeysHint = sectionList.length > 0
    ? `{\n${sectionList.map(s => `    "${s.title.replace(/"/g, "'")}": [${findingShape}]`).join(',\n')}\n  }`
    : `{ "Topic heading": [${findingShape}] }`;

  const autoHeadingsBlock = sectionList.length > 0 ? '' : autoHeadingsTask(params.meetingTotalChars, params.notesContext?.userNotes);

  const elapsed = chunkElapsedRange(params.chunk);
  const rangeStartMs = elapsed ? elapsed.startMs : params.chunk.timeRange.startMs;
  const rangeEndMs = elapsed ? elapsed.endMs : params.chunk.timeRange.endMs;

  const density = chunkDensityTarget(params.meetingTotalChars);
  const densityBlock = density.short
    ? `DENSITY (short meeting): aim for ${density.range} grounded bullets per relevant section; omit empty sections.`
    : `DENSITY: aim for ${density.range} specific grounded bullets per relevant section; keep concrete names, numbers, dates, and conclusions.`;

  const contextText = renderNotesPromptContext(params.notesContext);
  const hasLastTime = !!params.notesContext?.lastTimeBlock;
  const singlePassFieldsPrompt = isSinglePass
    ? `- title: concise meeting title (<=28 chars, specific noun phrase, no quotes or dates).
- meetingOverview: 2-4 crisp outcome-first sentences summarizing the meeting's goal, key conclusions, and next steps (no filler).
- suggestedQuestions: 3-4 short, specific follow-up questions (8-22 chars each) that a reader would want to ask an AI assistant about THIS meeting's details, trade-offs, or unresolved points.`
    : '';
  const singlePassJsonFields = isSinglePass
    ? `  "title": "concise meeting title",
  "meetingOverview": "2-4 sentence outcome-first summary of the whole meeting",
  "suggestedQuestions": ["specific follow-up question 1?", "specific follow-up question 2?", "specific follow-up question 3?"],
`
    : '';

  const systemPrompt = `You are a fast, precise meeting note-taker extracting structured JSON notes from the transcript in the user message.
${params.modeContextBlock || ''}${contextText ? `\n${contextText}\n` : ''}
MODE: ${params.modeTemplateType || 'general'} | CHUNK: ${params.chunk.chunkIndex + 1}/${params.totalChunks} | RANGE: ${formatMs(rangeStartMs, !!elapsed)}-${formatMs(rangeEndMs, !!elapsed)}

${autoHeadingsBlock}${sectionGuidance ? `SECTIONS — fill under "modeSpecificFindings" using these exact titles; omit empty sections:
${sectionGuidance}
` : ''}${densityBlock}

RULES:
- Ground strictly in the transcript. Never invent owners, deadlines, numbers, or facts. Drop filler ("discussed...", "mentioned...").
${chunkHasChatLines(params.chunk) ? CHAT_LINES_RULE : ''}- Lead each bullet with the subject + concrete specifics (names, metrics, reasons, conclusions).
- Transcript timestamps are seconds into the meeting (e.g. [125s]); convert to milliseconds (125000) in timestampMs/sourceTimestampMs. Keep evidence compact (speakerName + timestampMs; short quote only for key decisions/actions).
- decisions: actual agreements/decisions. actionItems: tasks/commitments (owner/deadline only if stated; explicitness "explicit"|"inferred"; party "ours"|"theirs" if clear). openQuestions: unresolved questions. risks: blockers/risks with severity "low"|"medium"|"high".${hasLastTime ? ' Mark carriedOver:true when continuing from LAST TIME.' : ''}${hasUserNotes ? ' Mark fromUserNotes:true when echoing user notes.' : ''}
${singlePassFieldsPrompt}
Output ONLY one valid JSON object. No markdown fences or prose.`;

  const jsonShapeHint = `{
${singlePassJsonFields}  "chunkIndex": ${params.chunk.chunkIndex},
  "timeRange": { "startMs": ${Math.max(0, rangeStartMs || 0)}, "endMs": ${Math.max(0, rangeEndMs || 0)} },
  "brief": "one concrete sentence summarizing this segment",
  "topics": ["topic"],
  "decisions": [{ "text": "decision", "owner": "optional", "timestampMs": 0, "evidence": [{ "speakerName": "speaker", "timestampMs": 0, "quote": "short quote" }], "confidence": "high"${userNotesField} }],
  "actionItems": [{ "text": "task", "owner": "optional", "deadline": "optional", "party": "ours", "sourceTimestampMs": 0, "explicitness": "explicit", "evidence": [{ "speakerName": "speaker", "timestampMs": 0 }], "confidence": "high"${hasLastTime ? ', "carriedOver": false' : ''}${userNotesField} }],
  "openQuestions": [{ "text": "question", "owner": "optional", "status": "open", "evidence": [{ "speakerName": "speaker", "timestampMs": 0 }]${hasLastTime ? ', "carriedOver": false' : ''}${userNotesField} }],
  "risks": [{ "text": "risk or blocker", "severity": "medium", "evidence": [{ "speakerName": "speaker", "timestampMs": 0 }] }],
  "people": [{ "name": "person", "role": "optional" }],
  "modeSpecificFindings": ${sectionKeysHint}
}`;

  return { systemPrompt, jsonShapeHint };
}

/**
 * The task for notes with no template: name the topics, at most the heading
 * budget for this meeting's length (headingBudgetForTranscript, Granola's rule),
 * the user's own "#" headings first. The headings are the notes' layout; the
 * action items get their own section after them (MeetingSummaryReducer).
 */
export function autoHeadingsTask(meetingTotalChars: number | undefined, userNotes: string | undefined): string {
  const budget = headingBudgetForTranscript(meetingTotalChars ?? 0);
  const own = userNoteHeadings(userNotes);
  const ownRule = own.length > 0
    ? `\n- The user headed their own notes ${own.map(h => `"${h}"`).join(', ')}. Use those headings, in that order, for what falls under them.`
    : '';
  return `YOUR PRIMARY TASK — write the notes under topic headings you name yourself. Put findings under "modeSpecificFindings", keyed by heading:
- At most ${Math.max(budget, own.length)} headings for the whole meeting, one per distinct topic actually covered, in the order the topics came up. A short meeting with one topic gets one heading.
- A heading is a short, specific title for the topic: "Resolution rate drop", "Pricing and competitive context", "Deal agreed", "Android 15 crash fix". Never generic ("Discussion", "Notes", "Summary", "Key points", "Decisions", "Action items", "Next steps").
- Under each heading, everything said on that topic as short findings, usually 4-8 of them, each about 6-15 words: the figures, reasons, comparisons, objections, what was agreed and what is still open. The headings are all the reader sees, so a decision, risk or open question on the topic goes in its own field AND as a finding under its heading.
- Commitments go in "actionItems", not under a heading; they are shown after the topics.${ownRule}

`;
}

// `zeroIsATime`: on the elapsed scale 0 is the meeting's first line, not "unknown".
function formatMs(ms?: number, zeroIsATime = false): string {
  if (ms === undefined || ms === null || ms < 0 || (ms === 0 && !zeroIsATime)) return 'unknown';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
