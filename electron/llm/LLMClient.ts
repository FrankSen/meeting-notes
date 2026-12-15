import { CredentialsStore } from '../security/CredentialsStore';
import { SettingsStore, type AppSettings, type LlmProviderType } from '../security/SettingsStore';
import { extractOpenAICompatContent, wrapFetchError } from './responseUtils';
export { extractOpenAICompatContent } from './responseUtils';

export interface SummaryLLM {
  hasAnyConfiguredProvider?(): boolean;
  generateMeetingSummary(
    systemPrompt: string,
    userContent: string,
    _legacySystem?: string,
    opts?: { purpose?: 'extraction'; timeoutMs?: number },
  ): Promise<string>;
}

export interface LlmConfigSummary {
  provider: LlmProviderType;
  model: string;
}

/**
 * Clean, zero-telemetry LLM client supporting:
 *   - Ollama (local offline)
 *   - OpenAI official API
 *   - OpenAI-compatible APIs (DeepSeek, LiteLLM, vLLM, LM Studio, Qwen, etc.)
 *   - Anthropic Claude
 *   - Google Gemini
 *
 * Every request goes strictly to the endpoint configured by the user.
 */
export class LLMClient implements SummaryLLM {
  public getActiveInfo(settings = SettingsStore.getInstance().getAll()): LlmConfigSummary {
    switch (settings.llmProvider) {
      case 'ollama':
        return { provider: 'ollama', model: settings.ollamaModel || 'qwen2.5:7b' };
      case 'openai':
        return { provider: 'openai', model: settings.openaiModel || 'gpt-4.1-mini' };
      case 'openai-compat':
        return { provider: 'openai-compat', model: settings.openaiCompatModel || 'deepseek-chat' };
      case 'anthropic':
        return { provider: 'anthropic', model: settings.anthropicModel || 'claude-sonnet-4-20250514' };
      case 'gemini':
        return { provider: 'gemini', model: settings.geminiModel || 'gemini-2.5-flash' };
    }
  }

  public async generateMeetingSummary(
    systemPrompt: string,
    userContent: string,
    _legacySystem?: string,
    opts?: { purpose?: 'extraction'; timeoutMs?: number },
  ): Promise<string> {
    const settings = SettingsStore.getInstance().getAll();
    const timeoutMs = opts?.timeoutMs ?? 60_000;
    const langInstruction = buildLanguageInstruction(settings.summaryLanguage);
    const fullSystem = langInstruction ? `${systemPrompt}\n\n${langInstruction}` : systemPrompt;

    return this.complete(fullSystem, userContent, settings, timeoutMs);
  }

  public async complete(
    systemPrompt: string,
    userContent: string,
    settings: AppSettings = SettingsStore.getInstance().getAll(),
    timeoutMs = 60_000,
  ): Promise<string> {
    const creds = CredentialsStore.getInstance();
    switch (settings.llmProvider) {
      case 'ollama':
        return this.callOllama(settings, systemPrompt, userContent, timeoutMs);
      case 'openai': {
        const apiKey = creds.get('openaiApiKey');
        if (!apiKey) throw new Error('未配置 OpenAI API Key，请前往设置填写。');
        return this.callOpenAICompat(
          'https://api.openai.com/v1',
          apiKey,
          settings.openaiModel || 'gpt-4.1-mini',
          systemPrompt,
          userContent,
          timeoutMs,
        );
      }
      case 'openai-compat': {
        const base = (settings.openaiCompatBaseUrl || '').trim();
        if (!base) throw new Error('未配置 OpenAI 兼容接口地址（Base URL）。');
        const apiKey = creds.get('openaiCompatApiKey') || '';
        return this.callOpenAICompat(
          base,
          apiKey,
          settings.openaiCompatModel || 'deepseek-chat',
          systemPrompt,
          userContent,
          timeoutMs,
        );
      }
      case 'anthropic': {
        const apiKey = creds.get('anthropicApiKey');
        if (!apiKey) throw new Error('未配置 Anthropic Claude API Key，请前往设置填写。');
        return this.callAnthropic(
          apiKey,
          settings.anthropicModel || 'claude-sonnet-4-20250514',
          systemPrompt,
          userContent,
          timeoutMs,
        );
      }
      case 'gemini': {
        const apiKey = creds.get('geminiApiKey');
        if (!apiKey) throw new Error('未配置 Google Gemini API Key，请前往设置填写。');
        return this.callGemini(
          apiKey,
          settings.geminiModel || 'gemini-2.5-flash',
          systemPrompt,
          userContent,
          timeoutMs,
        );
      }
    }
  }

  public async testConnection(): Promise<{ ok: boolean; message: string; latencyMs: number }> {
    const start = Date.now();
    try {
      const reply = await this.complete(
        'You are a connectivity probe. Reply with exactly: OK',
        'ping',
        SettingsStore.getInstance().getAll(),
        15_000,
      );
      const latencyMs = Date.now() - start;
      return {
        ok: true,
        message: `连接成功 (${latencyMs}ms)：${reply.trim().slice(0, 60)}`,
        latencyMs,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - start,
      };
    }
  }

  public async listOllamaModels(baseUrl?: string): Promise<string[]> {
    const root = (baseUrl || SettingsStore.getInstance().getAll().ollamaBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    try {
      const res = await fetch(`${root}/api/tags`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return [];
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      return (data.models || []).map((m) => String(m.name || '')).filter(Boolean);
    } catch {
      return [];
    }
  }

  private async callOllama(
    settings: AppSettings,
    systemPrompt: string,
    userContent: string,
    timeoutMs: number,
  ): Promise<string> {
    const root = (settings.ollamaBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    const model = settings.ollamaModel || 'qwen2.5:7b';
    let res: Response;
    try {
      res = await fetch(`${root}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          options: { temperature: 0.2 },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userContent },
          ],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw wrapFetchError(err, timeoutMs);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Ollama 请求失败 (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return (data?.message?.content || '').trim();
  }

  private async callOpenAICompat(
    baseUrl: string,
    apiKey: string,
    model: string,
    systemPrompt: string,
    userContent: string,
    timeoutMs: number,
  ): Promise<string> {
    const root = baseUrl.replace(/\/+$/, '');
    const url = root.endsWith('/chat/completions') ? root : `${root}/chat/completions`;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const send = async (includeTemperature: boolean): Promise<string> => {
      const payload: Record<string, unknown> = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      };
      if (includeTemperature) {
        payload.temperature = 0.2;
      }

      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        throw wrapFetchError(err, timeoutMs);
      }

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        // Some reasoning / newer OpenAI-compatible models reject custom `temperature` with HTTP 400.
        if (includeTemperature && res.status === 400 && /temperature/i.test(text)) {
          console.warn(`[LLMClient] Model "${model}" rejected temperature=0.2; retrying without temperature.`);
          return send(false);
        }
        throw new Error(`OpenAI 兼容接口失败 (HTTP ${res.status}): ${text.slice(0, 220)}`);
      }

      const data = await res.json();
      const { content, finishReason } = extractOpenAICompatContent(data);
      if (!content) {
        if (finishReason === 'length') {
          throw new Error('模型输出被截断且正文为空 (finish_reason=length)，可能是推理 token 耗尽或接口 max_tokens 限制过小。');
        }
        throw new Error(`OpenAI 兼容接口返回了空内容 (finish_reason=${finishReason || 'unknown'})。`);
      }
      return content;
    };

    return send(true);
  }

  private async callAnthropic(
    apiKey: string,
    model: string,
    systemPrompt: string,
    userContent: string,
    timeoutMs: number,
  ): Promise<string> {
    let res: Response;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          temperature: 0.2,
          system: systemPrompt,
          messages: [{ role: 'user', content: userContent }],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw wrapFetchError(err, timeoutMs);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Anthropic API 失败 (HTTP ${res.status}): ${text.slice(0, 220)}`);
    }
    const data = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
    return (data.content || [])
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n')
      .trim();
  }

  private async callGemini(
    apiKey: string,
    model: string,
    systemPrompt: string,
    userContent: string,
    timeoutMs: number,
  ): Promise<string> {
    const cleanModel = model.replace(/^models\//, '');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          generationConfig: { temperature: 0.2 },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw wrapFetchError(err, timeoutMs);
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Gemini API 失败 (HTTP ${res.status}): ${text.slice(0, 220)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return (data.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('\n')
      .trim();
  }
}

function buildLanguageInstruction(lang: string): string {
  if (!lang || lang === 'auto') {
    return 'Write all summary fields (title, overview, bullets, decisions, action items) in the primary language used in the meeting transcript.';
  }
  if (lang === 'zh-CN') {
    return '请使用简体中文撰写所有会议总结字段（标题、概览、分段要点、决策、待办事项、未决问题和风险），保留原有的专有名词和英文术语。';
  }
  if (lang === 'en') {
    return 'Write all summary fields strictly in clear, concise English.';
  }
  return `Write all summary fields in ${lang}.`;
}
