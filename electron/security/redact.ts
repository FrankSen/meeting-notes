const PATTERNS: Array<{ re: RegExp; repl: string }> = [
  { re: /\b(Bearer|Token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, repl: '$1 [REDACTED]' },
  { re: /(sk-(?:or-|ant-|proj-)?|gsk_|dg_|AIza|nvapi-)[A-Za-z0-9_-]{8,}/g, repl: '$1[REDACTED]' },
  { re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, repl: '[JWT_REDACTED]' },
];

export function redactSecrets(input: string): string {
  let out = String(input ?? '');
  for (const { re, repl } of PATTERNS) {
    out = out.replace(re, repl);
  }
  return out;
}
