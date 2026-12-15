export function wrapFetchError(err: unknown, timeoutMs: number): Error {
  if (
    err instanceof Error &&
    (err.name === 'TimeoutError' || err.name === 'AbortError' || /aborted due to timeout/i.test(err.message))
  ) {
    return new Error(`模型请求超时 (${Math.round(timeoutMs / 1000)}s)，请检查网络/网关响应速度或尝试切换更快的模型。`);
  }
  return err instanceof Error ? err : new Error(String(err));
}

/**
 * Extracts assistant text from OpenAI-compatible chat/completions payloads,
 * supporting both plain string `message.content` and structured content-part arrays.
 */
export function extractOpenAICompatContent(data: unknown): { content: string; finishReason?: string } {
  const first = (data as { choices?: Array<Record<string, any>> } | null)?.choices?.[0];
  const finishReason = typeof first?.finish_reason === 'string' ? first.finish_reason : undefined;
  const rawContent = first?.message?.content ?? first?.text;

  if (typeof rawContent === 'string') {
    return { content: rawContent.trim(), finishReason };
  }
  if (Array.isArray(rawContent)) {
    const joined = rawContent
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object') {
          if (typeof part.text === 'string') return part.text;
          if (typeof part.content === 'string') return part.content;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n')
      .trim();
    return { content: joined, finishReason };
  }
  return { content: '', finishReason };
}
