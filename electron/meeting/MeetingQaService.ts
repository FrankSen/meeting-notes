import { v4 as uuidv4 } from 'uuid';
import {
  MeetingDatabase,
  type MeetingChatMessageRecord,
  type MeetingRecord,
  type MeetingSummaryRecord,
  type QaActionType,
  type TranscriptSegmentRecord,
} from '../db/MeetingDatabase';
import { LLMClient, type ChatMessage } from '../llm/LLMClient';
import { SettingsStore } from '../security/SettingsStore';
import { redactSecrets } from '../security/redact';

export interface QaStreamEvent {
  requestId: string;
  meetingId: string;
  actionType: QaActionType;
  status: 'streaming' | 'completed' | 'error' | 'aborted';
  delta?: string;
  fullContent?: string;
  message?: MeetingChatMessageRecord;
  relatedMeetings?: Array<{ id: string; title: string; startedAt: number }>;
  error?: string;
}

export interface AskMeetingResult {
  ok: boolean;
  requestId?: string;
  userMessage?: MeetingChatMessageRecord;
  assistantMessage?: MeetingChatMessageRecord;
  relatedMeetings?: Array<{ id: string; title: string; startedAt: number }>;
  aborted?: boolean;
  error?: string;
}

type BroadcastFn = (channel: string, payload: unknown) => void;

function formatElapsed(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function buildMeetingQaContext(params: {
  meeting: MeetingRecord;
  segments: TranscriptSegmentRecord[];
  summary: MeetingSummaryRecord | null;
  maxTranscriptChars: number;
}): string {
  const parts: string[] = [];
  const mins = Math.max(1, Math.round((params.meeting.durationMs || 0) / 60_000));
  parts.push(
    `会议标题：${params.meeting.title}\n会议时间：${new Date(params.meeting.startedAt).toLocaleString()}\n会议时长：约 ${mins} 分钟`,
  );

  if (params.summary?.markdown?.trim()) {
    parts.push(`【已生成的会议纪要】\n${params.summary.markdown.trim().slice(0, 12_000)}`);
  }

  if (params.meeting.userNotes?.trim()) {
    parts.push(`【用户个人笔记与会中批注】\n${params.meeting.userNotes.trim().slice(0, 4_000)}`);
  }

  if (params.segments.length > 0) {
    const startBase = params.meeting.startedAt || params.segments[0].timestampMs || 0;
    const lines: string[] = [];
    let total = 0;
    let truncated = false;
    for (const seg of params.segments) {
      const ts = formatElapsed(Math.max(0, seg.timestampMs - startBase));
      const who = seg.speakerLabel || (seg.speaker === 'me' ? '我' : '对方');
      const line = `[${ts}] ${who}: ${seg.text}`;
      if (total + line.length + 1 > params.maxTranscriptChars) {
        truncated = true;
        break;
      }
      lines.push(line);
      total += line.length + 1;
    }
    const header = truncated
      ? `【会议原始转写（已按上下文预算截取前 ${lines.length}/${params.segments.length} 条）】`
      : `【会议原始转写（共 ${lines.length} 条）】`;
    parts.push(`${header}\n${lines.join('\n')}`);
  }

  return parts.join('\n\n');
}

function buildActionPrompt(
  actionType: QaActionType,
  question: string,
  lang: string,
): { displayQuestion: string; promptText: string } {
  const isEn = lang === 'en';
  if (actionType === 'mindmap') {
    const display = question.trim() || (isEn ? 'Generate a structured mind map of this meeting' : '为本次会议生成结构化思维导图');
    const promptText = isEn
      ? `Generate a clean, multi-level Markdown mind map outline for this meeting.
Structure:
- Top heading (#) = Meeting Core Theme
- Level 2 (##) = 3-6 Major Branches (Goals/Background, Key Topics, Decisions, Action Items, Risks & Open Questions)
- Nested bullets (- /   -) = Specific concrete points, data, owners, and timestamps like [04:15] where relevant.
Keep every branch crisp, scannable, and grounded strictly in the meeting.`
      : `请基于本次会议内容，生成一份清晰、层级分明的 Markdown 结构化思维导图大纲：
- 使用一级标题（#）作为会议核心主题；
- 使用二级标题（##）拆解 3～6 个核心分支（如会议目标、核心议题、关键决策、待办与分工、风险与待确认等）；
- 使用多级列表（- 与缩进子项）列出具体论点、数字、负责人，并在关键事实后标注时间戳如 [04:15]；
- 语言简洁干练，方便一键复制导入思维导图工具或快速复盘。`;
    return { displayQuestion: display, promptText };
  }

  if (actionType === 'insights') {
    const display = question.trim() || (isEn ? 'Extract key insights, hidden risks, and recommendations' : '提炼本次会议的关键洞察、潜在分歧与推进建议');
    const promptText = isEn
      ? `Provide deep post-meeting Key Insights in concise Markdown:
1. **Core Consensus & Strategic Takeaways** (what truly mattered beyond surface chatter)
2. **Tensions, Trade-offs & Unresolved Gaps** (what was left ambiguous, debated, or risky)
3. **Recommended Next Moves** (concrete suggestions for the user to follow up effectively)
Cite timestamps like [05:12] for key statements. Stay strictly grounded in the meeting.`
      : `请作为资深会议复盘专家，基于会议内容输出高价值的「关键洞察」：
1. **核心共识与底层目标**：拨开零散讨论，这次会真正达成了什么本质共识？
2. **潜在分歧、盲区与隐性风险**：有哪些没说透的前提、存在拉扯的取舍或可能卡住进度的隐患？
3. **会后推进建议**：给参会者 2～4 条最直接、可落地的下一步动作建议。
请用简洁的 Markdown 分点呈现，关键依据附带时间戳（如 [05:12]），严禁编造会议中未提及的事实。`;
    return { displayQuestion: display, promptText };
  }

  if (actionType === 'followup') {
    const display = question.trim() || (isEn ? 'Draft a post-meeting follow-up message ready to share' : '生成可直接发送的会后群同步简报');
    const promptText = isEn
      ? `Draft a crisp, ready-to-send post-meeting follow-up update (suitable for Slack/Teams/Email):
- Opening 1-sentence meeting recap
- Bullet list of Key Decisions
- Bullet list of Action Items (Owner + Deadline)
- Open items needing confirmation
Keep it polite, concise, scannable, and strictly grounded in the meeting.`
      : `请帮我起草一份「可直接复制到工作群/邮件发送」的会后同步简报：
- 一句话概括会议主题与核心结论；
- **关键决策**（分点精炼）；
- **待办分工**（明确负责人与时间节点，未提及则不编造）；
- **待确认事项**（如有）。
语气专业、干练、零废话，直接输出成品文案即可。`;
    return { displayQuestion: display, promptText };
  }

  return { displayQuestion: question.trim(), promptText: question.trim() };
}

/**
 * Coordinates post-meeting interactive streaming Q&A in the main process,
 * persisting conversation turns to local SQLite and streaming token deltas to windows.
 */
export class MeetingQaService {
  private static instance: MeetingQaService | null = null;
  private readonly llm = new LLMClient();
  private readonly activeControllers = new Map<string, AbortController>();
  private broadcaster: BroadcastFn | null = null;

  public static getInstance(): MeetingQaService {
    if (!MeetingQaService.instance) {
      MeetingQaService.instance = new MeetingQaService();
    }
    return MeetingQaService.instance;
  }

  public setBroadcaster(fn: BroadcastFn): void {
    this.broadcaster = fn;
  }

  private broadcast(channel: string, payload: unknown): void {
    this.broadcaster?.(channel, payload);
  }

  public getMessages(meetingId: string): MeetingChatMessageRecord[] {
    return MeetingDatabase.getInstance().getChatMessages(meetingId);
  }

  public clearMessages(meetingId: string): boolean {
    this.abort(meetingId);
    return MeetingDatabase.getInstance().clearChatMessages(meetingId);
  }

  public abort(meetingId: string): boolean {
    const ctrl = this.activeControllers.get(meetingId);
    if (!ctrl) return false;
    ctrl.abort();
    this.activeControllers.delete(meetingId);
    return true;
  }

  public async ask(params: {
    meetingId: string;
    question: string;
    actionType?: QaActionType;
    includeHistory?: boolean;
  }): Promise<AskMeetingResult> {
    const db = MeetingDatabase.getInstance();
    const meeting = db.getMeeting(params.meetingId);
    if (!meeting) {
      return { ok: false, error: '未找到该会议记录。' };
    }

    const segments = db.getSegments(meeting.id);
    const summaries = db.getSummaries(meeting.id);
    const latestSummary = summaries[0] ?? null;
    if (segments.length === 0 && !latestSummary && !meeting.userNotes.trim()) {
      return { ok: false, error: '当前会议暂无转录内容或纪要，无法进行问答。' };
    }

    const actionType: QaActionType = params.actionType ?? 'chat';
    const settings = SettingsStore.getInstance().getAll();
    const effectiveLang = settings.summaryLanguage === 'en' || settings.uiLanguage === 'en' ? 'en' : 'zh-CN';
    const { displayQuestion, promptText } = buildActionPrompt(actionType, params.question || '', effectiveLang);
    if (!displayQuestion) {
      return { ok: false, error: '请输入你想了解的问题。' };
    }

    // Cancel any existing stream on the same meeting
    this.abort(meeting.id);
    const controller = new AbortController();
    this.activeControllers.set(meeting.id, controller);

    const requestId = uuidv4();
    const llmInfo = this.llm.getActiveInfo(settings);

    const history = db.getChatMessages(meeting.id).slice(-8);
    const userMessage = db.appendChatMessage({
      meetingId: meeting.id,
      role: 'user',
      content: displayQuestion,
      actionType,
      model: llmInfo.model,
      provider: llmInfo.provider,
    });

    const maxTranscriptChars = llmInfo.provider === 'ollama' ? 12_000 : 38_000;
    const contextText = buildMeetingQaContext({
      meeting,
      segments,
      summary: latestSummary,
      maxTranscriptChars,
    });

    let relatedMeetingsMeta: Array<{ id: string; title: string; startedAt: number }> = [];
    let historyContextBlock = '';
    if (params.includeHistory) {
      const searchSeed = `${displayQuestion} ${meeting.title}`;
      const related = db.findRelatedMeetings(meeting.id, searchSeed, 3);
      if (related.length > 0) {
        relatedMeetingsMeta = related.map((r) => ({
          id: r.id,
          title: r.title,
          startedAt: r.startedAt,
        }));
        const blocks = related.map((r, idx) => {
          const dateLabel = new Date(r.startedAt).toLocaleDateString();
          const excerpt = r.summaryExcerpt || r.matchedSnippets.join('\n');
          return `### 历史会议 ${idx + 1}：${r.title}（${dateLabel}）\n${excerpt}`;
        });
        historyContextBlock = `\n\n【关联的历史会议记忆（共 ${related.length} 场，用于对比进展与延续背景）】\n${blocks.join('\n\n')}`;
      }
    }

    const langGuide =
      effectiveLang === 'en'
        ? 'Respond in clear, concise English using well-structured Markdown.'
        : '请使用自然、专业、简洁的简体中文回答（专有名词可保留原文），善用 Markdown 列表与加粗提升可读性。';

    const historyRule = historyContextBlock
      ? '\n4. 你已获得关联的历史会议记录：当回答涉及过往决策、变化趋势或跨会对比时，请明确区分「本次会议」与「历史会议（注明会议标题与日期）」，绝不混淆时间线。'
      : '';

    const systemPrompt = `你是 MeetingNotes 的本地 AI 会议助手，专门帮助用户复盘、追问和深挖下面这场会议的细节。

严格规则：
1. 只能依据下方提供的「会议纪要」「个人笔记」「会议原始转写」${historyContextBlock ? '及「关联历史会议记忆」' : ''}作答；若会议中未提及某项信息，请直接坦诚说明“会议中未明确提及”，绝不编造人名、数字、日期或承诺。
2. 回答时尽量精准引用会议中的具体数据、结论或发言人，并在关键依据旁附上原始转写里的相对时间戳（格式严格为 [MM:SS]，例如 [03:18]），方便用户一键点击定位原文。
3. 直接切入重点，拒绝空话套话。${langGuide}${historyRule}

以下是本场会议的完整上下文：
${contextText}${historyContextBlock}`;

    const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt }];
    if (actionType === 'chat') {
      for (const h of history) {
        messages.push({ role: h.role, content: h.content.slice(0, 3000) });
      }
    }
    messages.push({ role: 'user', content: promptText });

    let accumulated = '';
    try {
      this.broadcast('qa:stream', {
        requestId,
        meetingId: meeting.id,
        actionType,
        status: 'streaming',
        delta: '',
        fullContent: '',
        relatedMeetings: relatedMeetingsMeta,
      } satisfies QaStreamEvent);

      const full = await this.llm.streamChat(
        messages,
        {
          signal: controller.signal,
          timeoutMs: 90_000,
          temperature: actionType === 'chat' ? 0.25 : 0.35,
          onDelta: (delta) => {
            accumulated += delta;
            this.broadcast('qa:stream', {
              requestId,
              meetingId: meeting.id,
              actionType,
              status: 'streaming',
              delta,
              fullContent: accumulated,
            } satisfies QaStreamEvent);
          },
        },
        settings,
      );

      const finalText = (full || accumulated).trim();
      const assistantMessage = db.appendChatMessage({
        meetingId: meeting.id,
        role: 'assistant',
        content: finalText || (effectiveLang === 'en' ? '(Empty response)' : '（模型未返回内容）'),
        actionType,
        model: llmInfo.model,
        provider: llmInfo.provider,
      });

      this.broadcast('qa:stream', {
        requestId,
        meetingId: meeting.id,
        actionType,
        status: 'completed',
        fullContent: assistantMessage.content,
        message: assistantMessage,
        relatedMeetings: relatedMeetingsMeta,
      } satisfies QaStreamEvent);

      return { ok: true, requestId, userMessage, assistantMessage, relatedMeetings: relatedMeetingsMeta };
    } catch (err) {
      const isAborted = controller.signal.aborted;
      if (isAborted) {
        let partialMsg: MeetingChatMessageRecord | undefined;
        if (accumulated.trim()) {
          partialMsg = db.appendChatMessage({
            meetingId: meeting.id,
            role: 'assistant',
            content: `${accumulated.trim()}\n\n*(已停止生成)*`,
            actionType,
            model: llmInfo.model,
            provider: llmInfo.provider,
          });
        }
        this.broadcast('qa:stream', {
          requestId,
          meetingId: meeting.id,
          actionType,
          status: 'aborted',
          fullContent: partialMsg?.content ?? accumulated,
          message: partialMsg,
        } satisfies QaStreamEvent);
        return { ok: true, requestId, userMessage, assistantMessage: partialMsg, aborted: true };
      }

      const message = redactSecrets(err instanceof Error ? err.message : String(err));
      this.broadcast('qa:stream', {
        requestId,
        meetingId: meeting.id,
        actionType,
        status: 'error',
        error: message,
      } satisfies QaStreamEvent);
      return { ok: false, requestId, userMessage, error: message };
    } finally {
      if (this.activeControllers.get(meeting.id) === controller) {
        this.activeControllers.delete(meeting.id);
      }
    }
  }
}
