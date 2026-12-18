import { MeetingDatabase } from '../db/MeetingDatabase';
import { LLMClient } from '../llm/LLMClient';
import { SettingsStore } from '../security/SettingsStore';
import { redactSecrets } from '../security/redact';

export type TranslateTargetLang = 'en' | 'zh-CN';

export interface TranslateSummaryResult {
  ok: boolean;
  targetLang: TranslateTargetLang;
  translatedMarkdown?: string;
  model?: string;
  provider?: string;
  error?: string;
}

/**
 * Translates a meeting's summary (or transcript excerpt) into natural English or Simplified Chinese
 * while preserving Markdown structure, section headings, bullet points, and technical terms.
 */
export class MeetingTranslateService {
  private static instance: MeetingTranslateService | null = null;
  private readonly llm = new LLMClient();

  public static getInstance(): MeetingTranslateService {
    if (!MeetingTranslateService.instance) {
      MeetingTranslateService.instance = new MeetingTranslateService();
    }
    return MeetingTranslateService.instance;
  }

  public async translateMeeting(params: {
    meetingId: string;
    targetLang: TranslateTargetLang;
  }): Promise<TranslateSummaryResult> {
    const db = MeetingDatabase.getInstance();
    const meeting = db.getMeeting(params.meetingId);
    if (!meeting) {
      return { ok: false, targetLang: params.targetLang, error: '未找到该会议记录。' };
    }

    const latestSummary = db.getSummaries(meeting.id)[0] ?? null;
    let sourceText = latestSummary?.markdown?.trim() || '';
    if (!sourceText) {
      const segments = db.getSegments(meeting.id);
      if (segments.length === 0) {
        return { ok: false, targetLang: params.targetLang, error: '暂无可翻译的会议纪要或转写内容。' };
      }
      sourceText = segments
        .slice(0, 120)
        .map((s) => `- **${s.speakerLabel}**: ${s.text}`)
        .join('\n');
    }

    const settings = SettingsStore.getInstance().getAll();
    const llmInfo = this.llm.getActiveInfo(settings);

    const systemPrompt =
      params.targetLang === 'en'
        ? `You are a professional technical & business translator. Translate the meeting document into crisp, natural, idiomatic English.
Rules:
- Preserve the exact Markdown structure (headings, blockquotes, bullet lists, checkboxes, bolding).
- Keep proper nouns, product names, and technical terms accurate.
- Output ONLY the translated Markdown directly, with no preamble or commentary.`
        : `你是一名专业的中英会议翻译专家。请将下方会议内容翻译为自然、专业、流畅的简体中文。
规则：
- 严格保留原有 Markdown 结构（标题层级、引用块、列表、复选框、加粗格式）。
- 专有名词、产品名与常见技术缩写可保留原文或补充中文。
- 仅直接输出翻译后的 Markdown 正文，不要附加任何解释性开场白或结束语。`;

    try {
      const translated = await this.llm.complete(systemPrompt, sourceText.slice(0, 18_000), settings, 90_000, {
        jsonMode: false,
      });
      return {
        ok: true,
        targetLang: params.targetLang,
        translatedMarkdown: translated.trim(),
        model: llmInfo.model,
        provider: llmInfo.provider,
      };
    } catch (err) {
      return {
        ok: false,
        targetLang: params.targetLang,
        error: redactSecrets(err instanceof Error ? err.message : String(err)),
      };
    }
  }
}
