/**
 * Echo guard: suppresses speaker bleed picked up by the user's microphone.
 * Supports both Latin word-pair overlap and CJK character bigram overlap.
 */

const WINDOW_MS = 8_000;
const OVERLAP_THRESHOLD = 0.7;

function extractTokens(text: string): string[] {
  const normalized = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  if (!normalized) return [];
  const tokens: string[] = [];
  for (const part of normalized.split(/\s+/)) {
    if (!part) continue;
    if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(part)) {
      for (const ch of part) tokens.push(ch);
    } else {
      tokens.push(part);
    }
  }
  return tokens;
}

function makeBigrams(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    out.push(`${tokens[i]}\u0000${tokens[i + 1]}`);
  }
  return out;
}

export class MicEchoGuard {
  private finals: Array<{ text: string; at: number }> = [];
  private interim: { text: string; at: number } | null = null;

  public noteRemote(text: string, isFinal: boolean, nowMs = Date.now()): void {
    const t = (text ?? '').trim();
    if (!t) return;
    if (isFinal) {
      this.finals.push({ text: t, at: nowMs });
      this.interim = null;
      this.prune(nowMs);
    } else {
      this.interim = { text: t, at: nowMs };
    }
  }

  public isEcho(micText: string, nowMs = Date.now()): boolean {
    const tokens = extractTokens(micText);
    if (tokens.length < 3) return false;
    this.prune(nowMs);

    const refTexts = this.finals.map((f) => f.text);
    if (this.interim && nowMs - this.interim.at <= WINDOW_MS) {
      refTexts.push(this.interim.text);
    }
    if (refTexts.length === 0) return false;

    const refBigrams = new Set<string>();
    for (const ref of refTexts) {
      for (const bg of makeBigrams(extractTokens(ref))) {
        refBigrams.add(bg);
      }
    }
    if (refBigrams.size === 0) return false;

    const micBigrams = makeBigrams(tokens);
    if (micBigrams.length === 0) return false;
    let hits = 0;
    for (const bg of micBigrams) {
      if (refBigrams.has(bg)) hits++;
    }
    return hits / micBigrams.length >= OVERLAP_THRESHOLD;
  }

  public reset(): void {
    this.finals = [];
    this.interim = null;
  }

  private prune(nowMs: number): void {
    const cutoff = nowMs - WINDOW_MS;
    if (this.finals.length && this.finals[0].at < cutoff) {
      this.finals = this.finals.filter((f) => f.at >= cutoff);
    }
  }
}
