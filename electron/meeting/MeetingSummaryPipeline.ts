import { TranscriptNormalizer, type RawTranscriptSegment } from './TranscriptNormalizer';
import { TranscriptChunker } from './TranscriptChunker';
import { MeetingSummaryStrategySelector } from './MeetingSummaryStrategySelector';
import { ChunkSummaryGenerator } from './ChunkSummaryGenerator';
import { MeetingSummaryReducer } from './MeetingSummaryReducer';
import { SummaryPolisher } from './SummaryPolisher';
import { noteTemplateById, NOTE_TEMPLATES, type NoteTemplate } from './noteTemplates';
import type { MeetingSummaryV3, SummaryStatus } from './MeetingSummaryV3';
import type { ChunkMeetingAtoms, MeetingModeSectionInput } from './types';
import type { NotesPromptContext } from './meetingNotesContext';
import type { LLMClient } from '../llm/LLMClient';
import type { MeetingRecord, TranscriptSegmentRecord } from '../db/MeetingDatabase';

export interface SummaryProgressEvent {
  meetingId: string;
  status: SummaryStatus;
  detail: string;
  progress: number; // 0..100
}

export interface GeneratedSummaryOutput {
  summary: MeetingSummaryV3;
  markdown: string;
  title: string;
  overview: string;
  templateId: string;
  provider: string;
  model: string;
}

export interface TemplateSummaryInfo {
  id: string;
  name: string;
  nameEn: string;
  group: string;
  groupEn: string;
  description: string;
  sections: string[];
}

export function listNoteTemplates(): TemplateSummaryInfo[] {
  return [
    {
      id: 'auto',
      name: '自动结构（推荐）',
      nameEn: 'Auto Structure (Recommended)',
      group: '常用',
      groupEn: 'Popular',
      description: '根据会议内容自动提炼中文主题分段、关键决策、待办事项与风险提示',
      sections: ['会议总览', '核心议题分段', '关键决策', '待办事项', '待确认问题', '风险与阻塞'],
    },
    ...NOTE_TEMPLATES.map((t: NoteTemplate) => ({
      id: t.id,
      name: t.name,
      nameEn: t.nameEn,
      group: t.group,
      groupEn: t.groupEn,
      description: t.context,
      sections: t.sections.map((s) => s.title),
    })),
  ];
}

function buildLanguageInstruction(summaryLanguage?: string): string {
  const lang = (summaryLanguage || 'zh-CN').trim();
  if (lang === 'en') {
    return 'OUTPUT LANGUAGE REQUIREMENT: Write all generated titles, overview, section headings, bullet points, decisions, action items, open questions, and risks in clear, natural English.';
  }
  if (lang === 'auto') {
    return '输出语言要求：默认跟随会议转录的主要语言输出；若会议以中文为主或包含中英夹杂，请统一使用简洁、专业、自然的简体中文表述（专有名词、产品名、技术术语可保留原文）。';
  }
  if (lang === 'ja') {
    return '出力言語の指定：タイトル、概要、各セクションの要点、決定事項、アクションアイテムはすべて自然な日本語で記述してください。';
  }
  return '输出语言要求：请将所有输出的会议标题、会议总览、各章节标题与要点、关键决策、待办事项、待确认问题及风险提示统一使用简洁、专业、自然的简体中文表述（专有名词、人名、技术术语可保留原文）。';
}

function isGenericDefaultTitle(title?: string | null): boolean {
  const t = (title || '').trim();
  if (!t) return true;
  return (
    /^会议记录\s+\d{4}-\d{2}-\d{2}/.test(t) ||
    /^Meeting\s+\d{4}-\d{2}-\d{2}/.test(t) ||
    t === '导入的会议记录' ||
    t === 'Meeting Notes'
  );
}

export function deriveFallbackMeetingTitle(
  reduced: Pick<MeetingSummaryV3, 'topics' | 'sections' | 'overview' | 'tldr'>,
  atoms: ChunkMeetingAtoms[],
  summaryLanguage = 'zh-CN',
): string | null {
  const isEn = summaryLanguage === 'en';
  const clean = (s: string) =>
    s
      .replace(/^["'“”‘’《》【】\[\]]+|["'“”‘’《》【】\[\]]+$/g, '')
      .replace(/[。！？.!?；;:：，,、]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const topics = (reduced.topics || [])
    .map(clean)
    .filter((t) => t.length >= 2 && t.length <= 28);
  if (topics.length >= 2) {
    const joined = isEn ? `${topics[0]} & ${topics[1]}` : `${topics[0]}与${topics[1]}`;
    if (joined.length <= 34) return joined;
  }
  if (topics.length >= 1) {
    return topics[0];
  }

  const firstBrief = clean(reduced.overview || reduced.tldr?.[0] || atoms[0]?.brief || '');
  if (firstBrief) {
    const firstClause = clean(firstBrief.split(/[。！？.!?\n；;]/)[0] || firstBrief);
    if (firstClause.length >= 4) {
      return firstClause.length > 28 ? `${firstClause.slice(0, 28).trim()}…` : firstClause;
    }
  }
  return null;
}

export async function runMeetingSummaryPipeline(params: {
  meeting: MeetingRecord;
  segments: TranscriptSegmentRecord[];
  templateId?: string;
  summaryLanguage?: string;
  llmClient: LLMClient;
  userDictionary?: string[];
  onProgress?: (ev: SummaryProgressEvent) => void;
}): Promise<GeneratedSummaryOutput> {
  const startedAt = Date.now();
  const templateId = params.templateId || params.meeting.templateId || 'auto';
  const summaryLanguage = params.summaryLanguage || 'zh-CN';
  const emit = (status: SummaryStatus, detail: string, progress: number) => {
    params.onProgress?.({ meetingId: params.meeting.id, status, detail, progress });
  };

  emit('chunking', '正在清洗与整理会议转录...', 10);

  const rawSegments: RawTranscriptSegment[] = params.segments.map((s) => ({
    speaker: s.speaker === 'me' ? 'You' : s.speakerLabel || 'Interviewer',
    text: s.text,
    timestamp: s.timestampMs,
    confidence: s.confidence,
  }));

  if (rawSegments.length === 0 && !params.meeting.userNotes.trim()) {
    throw new Error('该会议暂无转录内容或笔记，无法生成总结。');
  }

  const normalizer = new TranscriptNormalizer();
  const normalized = normalizer.normalize(rawSegments);

  const chunker = new TranscriptChunker({
    chunkTargetTokens: 3200,
    overlapTargetTokens: 300,
  });
  const chunks = chunker.chunk(normalized);

  const selector = new MeetingSummaryStrategySelector();
  const strategyDecision = selector.select(normalized);

  const tpl = templateId !== 'auto' ? noteTemplateById(templateId) : null;
  const modeNoteSections: MeetingModeSectionInput[] = tpl
    ? tpl.sections.map((s) => ({ title: s.title, instructions: s.description }))
    : [];

  const langRule = buildLanguageInstruction(summaryLanguage);
  const modeContextBlock = tpl
    ? `会议纪要模板：${tpl.name}\n会议背景：${tpl.context}\n请优先使用模板定义的中文小节标题输出，未提及的章节直接省略。\n\n${langRule}`
    : langRule;

  const notesContext: NotesPromptContext | null =
    params.meeting.userNotes.trim() || (params.userDictionary && params.userDictionary.length > 0)
      ? {
          userNotes: params.meeting.userNotes.trim() || undefined,
          vocabulary: params.userDictionary?.length ? params.userDictionary : undefined,
        }
      : null;

  const llmInfo = params.llmClient.getActiveInfo();
  const generator = new ChunkSummaryGenerator(params.llmClient);
  const atoms: ChunkMeetingAtoms[] = [];
  let lastChunkError: string | null = null;

  for (let i = 0; i < chunks.length; i++) {
    const pct = 15 + Math.round(((i + 0.5) / Math.max(chunks.length, 1)) * 55);
    emit(
      'summarizing_chunks',
      chunks.length > 1 ? `正在提炼第 ${i + 1}/${chunks.length} 段会议要点...` : '正在提炼会议核心要点与待办...',
      pct,
    );
    const atom = await generator.generateAtoms({
      chunk: chunks[i],
      totalChunks: chunks.length,
      modeTemplateType: tpl?.id ?? 'general',
      modeNoteSections: modeNoteSections.length ? modeNoteSections : undefined,
      modeContextBlock,
      notesContext,
      meetingTotalChars: normalized.totalChars,
    });
    if (atom) {
      atoms.push(atom);
    } else {
      const err = generator.getLastError();
      if (err) lastChunkError = err;
    }
  }

  if (atoms.length === 0) {
    const detail = lastChunkError ? `（原因：${lastChunkError}）` : '';
    throw new Error(
      `模型 (${llmInfo.provider}/${llmInfo.model}) 未返回有效的结构化总结${detail}。请检查模型连接、接口参数或尝试切换模型。`,
    );
  }

  emit('reducing', '正在合并去重与整理结构化纪要...', 78);

  const reducer = new MeetingSummaryReducer();
  const reduced = reducer.reduce({
    title: params.meeting.title,
    atoms,
    normalizedTranscript: normalized,
    modeTemplateType: tpl?.id ?? 'general',
    modeNoteSections: modeNoteSections.length ? modeNoteSections : undefined,
    transcriptCoverage: chunks.length > 0 ? atoms.length / chunks.length : 1,
    generation: {
      strategy: strategyDecision.strategy,
      provider: llmInfo.provider,
      model: llmInfo.model,
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      chunkCount: chunks.length,
    },
  });

  emit('validating', '正在润色会议总览与标题...', 90);
  const polisher = new SummaryPolisher(params.llmClient);
  try {
    const polishedOverview = await polisher.polishOverview({
      deterministicSummary: reduced.tldr,
      decisions: reduced.decisions,
      actionItems: reduced.actionItems,
      risks: reduced.risks,
      sections: reduced.sections,
      mode: tpl?.id ?? 'general',
      briefs: atoms.map((a) => a.brief).filter(Boolean),
      topics: reduced.topics,
      totalTokensEstimate: normalized.totalTokensEstimate,
      notesContext,
      outputLanguageRule: langRule,
    });
    if (polishedOverview.overview) {
      reduced.overview = polishedOverview.overview;
    }
    if (polishedOverview.title) {
      reduced.title = polishedOverview.title;
    }
  } catch (err) {
    console.warn('[MeetingSummaryPipeline] Polish skipped (using deterministic overview):', (err as Error)?.message);
  }

  if (isGenericDefaultTitle(reduced.title)) {
    const fallbackTitle = deriveFallbackMeetingTitle(reduced, atoms, summaryLanguage);
    if (fallbackTitle) {
      reduced.title = fallbackTitle;
    }
  }

  reduced.generation.completedAt = new Date().toISOString();
  reduced.generation.durationMs = Date.now() - startedAt;

  const markdown = renderSummaryMarkdown(reduced, params.meeting, summaryLanguage);
  emit('completed', '会议总结已生成', 100);

  return {
    summary: reduced,
    markdown,
    title: reduced.title || params.meeting.title,
    overview: reduced.overview || reduced.tldr.join(' '),
    templateId,
    provider: llmInfo.provider,
    model: llmInfo.model,
  };
}

function severityLabel(severity: string, isEn: boolean): string {
  const s = severity.toLowerCase();
  if (isEn) return s.toUpperCase();
  if (s === 'high') return '高风险';
  if (s === 'low') return '低风险';
  return '中风险';
}

export function renderSummaryMarkdown(
  summary: MeetingSummaryV3,
  meeting: MeetingRecord,
  summaryLanguage = 'zh-CN',
): string {
  const isEn = summaryLanguage === 'en';
  const lines: string[] = [];
  const title = summary.title?.trim() || meeting.title;
  const dateStr = new Date(meeting.startedAt).toLocaleString();
  const mins = Math.max(1, Math.round((meeting.durationMs || 0) / 60_000));

  lines.push(`# ${title}`);
  lines.push('');
  lines.push(isEn ? `> Time: ${dateStr} · Duration: ~${mins} min` : `> 会议时间：${dateStr} · 时长：约 ${mins} 分钟`);
  lines.push('');

  if (summary.overview?.trim()) {
    lines.push(isEn ? '## Overview' : '## 会议总览');
    lines.push('');
    lines.push(summary.overview.trim());
    lines.push('');
  } else if (summary.tldr?.length) {
    lines.push(isEn ? '## Key Takeaways' : '## 核心摘要');
    lines.push('');
    for (const s of summary.tldr) lines.push(`- ${s}`);
    lines.push('');
  }

  if (summary.sections?.length) {
    for (const sec of summary.sections) {
      if (!sec.bullets?.length) continue;
      lines.push(`## ${sec.title}`);
      lines.push('');
      for (const b of sec.bullets) {
        lines.push(`- ${b.text}`);
      }
      lines.push('');
    }
  }

  if (summary.decisions?.length) {
    lines.push(isEn ? '## Key Decisions' : '## 关键决策');
    lines.push('');
    for (const d of summary.decisions) {
      const owner = d.owner ? (isEn ? ` (Owner: ${d.owner})` : `（负责人：${d.owner}）`) : '';
      lines.push(`- ${d.text}${owner}`);
    }
    lines.push('');
  }

  if (summary.actionItems?.length) {
    lines.push(isEn ? '## Action Items' : '## 待办事项');
    lines.push('');
    for (const a of summary.actionItems) {
      const meta: string[] = [];
      if (a.owner) meta.push(isEn ? `Owner: ${a.owner}` : `负责人：${a.owner}`);
      if (a.deadline) meta.push(isEn ? `Due: ${a.deadline}` : `截止：${a.deadline}`);
      const suffix = meta.length ? ` *(${meta.join(' · ')})*` : '';
      const box = a.status === 'done' ? '[x]' : '[ ]';
      lines.push(`- ${box} ${a.text}${suffix}`);
    }
    lines.push('');
  }

  if (summary.openQuestions?.length) {
    lines.push(isEn ? '## Open Questions' : '## 待确认问题');
    lines.push('');
    for (const q of summary.openQuestions) {
      const owner = q.owner ? (isEn ? ` (${q.owner})` : `（${q.owner}）`) : '';
      lines.push(`- ${q.text}${owner}`);
    }
    lines.push('');
  }

  if (summary.risks?.length) {
    lines.push(isEn ? '## Risks & Blockers' : '## 风险与阻塞');
    lines.push('');
    for (const r of summary.risks) {
      lines.push(`- **[${severityLabel(r.severity, isEn)}]** ${r.text}`);
    }
    lines.push('');
  }

  if (meeting.userNotes?.trim()) {
    lines.push(isEn ? '## Personal Notes' : '## 个人笔记与批注');
    lines.push('');
    lines.push(meeting.userNotes.trim());
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
