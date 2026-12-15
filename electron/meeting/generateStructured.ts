// generateStructured.ts (Phase 7)
// A reusable, provider-agnostic "generate a validated JSON object" helper for the meeting
// notes pipeline. It never depends on provider JSON guarantees — it ALWAYS runs the ladder:
//
//   build prompt (system + JSON shape hint)
//     → LLM call (LLMHelper.generateMeetingSummary: scope-gated, provider fallback chain)
//     → extract JSON (fence-strip / first-{..last-})
//     → validate (caller-supplied schema validator with repair/coercion)
//     → if invalid: ONE repair retry (send the raw output + errors back, ask for fixed JSON)
//     → if still invalid: caller fallback() or { ok:false }
//
// This is the single choke point every meeting-note LLM call should use (chunk atoms,
// optional direct/long-context summary, follow-up draft).
//
// Privacy: this module sends only what the caller passes in `userContent`/`systemPrompt`.
// The meeting pipeline always passes summary-safe content (no raw reference-file bodies),
// and the underlying generateMeetingSummary honors providerDataScopes.post_call_summary.

import type { SummaryLLM as LLMHelper } from '../llm/LLMClient';

// Shared timeout budget for the meeting-notes writing calls (prose polish, follow-up
// drafts, title naming) — everything on this pipeline that is NOT the chunk-extraction
// call. Those calls inherited the 8s default forever; on a real production run the
// sibling extraction call (ChunkSummaryGenerator, raised to 60s/'extraction') finished a
// 3.5k-char meeting in 7,996ms against the OLD 8,000ms cap — 4ms to spare. The
// non-extraction calls observed 1.8-4.2s that same run, so 30s is >7x the slowest
// observed call while still failing a stuck request well before it would stall the
// meeting save for a full minute. Deliberately lower than the 60s extraction budget:
// these are writing tasks (prose polish, drafting, naming), not the benchmarked
// structured-extraction route, and should fail back to a cheaper provider sooner than
// extraction does if something is actually wrong.
export const NOTE_CALL_TIMEOUT_MS = 60000;

function formatCallError(err: unknown): string {
  if (err instanceof Error) return err.message || err.name || 'unknown error';
  return String(err || 'unknown error');
}

function isNonRetryableError(message: string): boolean {
  return (
    /HTTP\s+(401|403|404)\b/i.test(message) ||
    /未配置.*(API Key|Base URL|接口地址)/i.test(message)
  );
}

export interface StructuredValidation<T> {
  ok: boolean;
  data?: T;
  errors: string[];
  repaired: boolean;
}

export interface GenerateStructuredOptions<T> {
  /** Human/schema name, used in the repair prompt. */
  schemaName: string;
  /** Example JSON appended to the prompt to anchor the shape. */
  jsonShapeHint: string;
  /** System prompt (rules). */
  systemPrompt: string;
  /** User content (the transcript chunk / summary inputs). */
  userContent: string;
  /** Validate + repair the parsed value. Must never throw. */
  validate: (raw: unknown) => StructuredValidation<T>;
  /** The LLM helper to route through. */
  llmHelper: LLMHelper;
  /** Optional deterministic fallback when the LLM cannot produce valid output. */
  fallback?: () => T;
  /** Disable the one repair retry (default: enabled). */
  disableRepairRetry?: boolean;
  /** Per-call routing/budget overrides passed straight to LLMHelper.generateMeetingSummary. */
  callOpts?: { purpose?: 'extraction'; timeoutMs?: number };
}

export interface GenerateStructuredResult<T> {
  ok: boolean;
  data?: T;
  raw: string;
  errors: string[];
  repaired: boolean;
  usedFallback: boolean;
}

/** Extract the most likely JSON object substring from a raw LLM response. */
export function extractJsonObject(raw: string): unknown | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = (fenced?.[1] || text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const first = candidate.indexOf('{');
    const last = candidate.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try { return JSON.parse(candidate.slice(first, last + 1)); } catch { /* fall through */ }
    }
    return null;
  }
}

function buildPrompt(systemPrompt: string, jsonShapeHint: string): string {
  return `${systemPrompt}

Output ONLY a single valid JSON object. No markdown fences, no comments, no prose before or after.
Return exactly this JSON shape:
${jsonShapeHint}`;
}

export async function generateStructured<T>(opts: GenerateStructuredOptions<T>): Promise<GenerateStructuredResult<T>> {
  const system = buildPrompt(opts.systemPrompt, opts.jsonShapeHint);

  // Attempt 1: primary generation.
  let raw = '';
  let callError: string | null = null;
  try {
    raw = await opts.llmHelper.generateMeetingSummary(system, opts.userContent, system, opts.callOpts) || '';
  } catch (e) {
    callError = formatCallError(e);
    console.warn(`[generateStructured:${opts.schemaName}] Attempt 1 failed: ${callError}`);
    raw = '';
  }

  let parsed = raw.trim() ? extractJsonObject(raw) : null;
  let result = opts.validate(parsed);
  if (result.ok && result.data !== undefined) {
    return { ok: true, data: result.data, raw, errors: result.errors, repaired: result.repaired, usedFallback: false };
  }

  // Attempt 2:
  // - If Attempt 1 returned NO usable text (error/timeout/empty response), NEVER send a
  //   transcript-less "Previous output to correct: (empty)" repair prompt — doing so strips
  //   the meeting transcript and tricks the model into replying "no transcript provided".
  //   Instead, fail fast on non-retryable auth/config errors, or retry with the FULL original
  //   system prompt + userContent.
  // - Only run the JSON-repair prompt when Attempt 1 actually returned non-empty text that
  //   failed JSON parsing or schema validation.
  if (!opts.disableRepairRetry) {
    if (!raw.trim()) {
      if (!callError || !isNonRetryableError(callError)) {
        let retryRaw = '';
        try {
          retryRaw = await opts.llmHelper.generateMeetingSummary(system, opts.userContent, system, opts.callOpts) || '';
        } catch (e) {
          callError = formatCallError(e);
          console.warn(`[generateStructured:${opts.schemaName}] Attempt 2 (full retry) failed: ${callError}`);
          retryRaw = '';
        }
        if (retryRaw.trim()) {
          const retryParsed = extractJsonObject(retryRaw);
          const retryResult = opts.validate(retryParsed);
          if (retryResult.ok && retryResult.data !== undefined) {
            return {
              ok: true,
              data: retryResult.data,
              raw: retryRaw,
              errors: retryResult.errors,
              repaired: retryResult.repaired,
              usedFallback: false,
            };
          }
          raw = retryRaw;
          result = retryResult;
        }
      }
    } else {
      const repairSystem = `You returned JSON that failed validation for "${opts.schemaName}".
Fix it and return ONLY corrected JSON matching the required shape. No prose, no fences.

Validation errors:
${(result.errors.length ? result.errors : ['invalid or missing JSON']).map(e => `- ${e}`).join('\n')}

Required JSON shape:
${opts.jsonShapeHint}`;
      const repairUser = `Previous output to correct:\n${raw}`;
      let repairRaw = '';
      try {
        repairRaw = await opts.llmHelper.generateMeetingSummary(repairSystem, repairUser, repairSystem, opts.callOpts) || '';
      } catch (e) {
        callError = formatCallError(e);
        console.warn(`[generateStructured:${opts.schemaName}] Attempt 2 (JSON repair) failed: ${callError}`);
        repairRaw = '';
      }
      if (repairRaw.trim()) {
        const repairedParsed = extractJsonObject(repairRaw);
        const repairedResult = opts.validate(repairedParsed);
        if (repairedResult.ok && repairedResult.data !== undefined) {
          return {
            ok: true,
            data: repairedResult.data,
            raw: repairRaw,
            errors: repairedResult.errors,
            repaired: true,
            usedFallback: false,
          };
        }
        raw = repairRaw;
        result = repairedResult;
      }
    }
  }

  // Attempt 3: deterministic fallback.
  if (opts.fallback) {
    return { ok: true, data: opts.fallback(), raw, errors: callError ? [callError, ...result.errors] : result.errors, repaired: true, usedFallback: true };
  }

  const finalErrors = callError
    ? [callError, ...result.errors.filter((e) => e !== callError)]
    : (result.errors.length ? result.errors : ['failed to produce valid JSON']);

  return { ok: false, raw, errors: finalErrors, repaired: result.repaired, usedFallback: false };
}
