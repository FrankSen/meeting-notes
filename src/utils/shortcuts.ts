import type { ShortcutConfig } from '../types';

export const DEFAULT_SHORTCUTS: ShortcutConfig = {
  toggleOverlay: 'CommandOrControl+\\',
  toggleOverlayExpand: 'CommandOrControl+Shift+O',
  toggleRecording: 'Alt+Space',
  toggleMainWindow: 'CommandOrControl+Shift+M',
};

export interface ShortcutModifiers {
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

export interface ShortcutKeyInput extends ShortcutModifiers {
  key: string;
  code: string;
}

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'CapsLock',
  'Fn',
  'FnLock',
  'NumLock',
  'ScrollLock',
]);

const MODIFIER_KEYS = new Set([
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'OS',
  'AltGraph',
  'CapsLock',
  'Fn',
  'FnLock',
  'NumLock',
  'ScrollLock',
]);

const CODE_KEY_MAP: Record<string, string> = {
  Space: 'Space',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '\\',
  Semicolon: ';',
  Quote: '\'',
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Tab: 'Tab',
  Enter: 'Return',
  NumpadEnter: 'Return',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  PrintScreen: 'PrintScreen',
  NumpadDecimal: 'numdec',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
};

const SAFE_PUNCTUATION = new Set(['-', '=', '[', ']', '\\', ';', '\'', '`', ',', '.', '/']);

const FUNCTION_KEY_RE = /^F([1-9]|1[0-9]|2[0-4])$/;

export function isModifierKey(code: string, key: string): boolean {
  return MODIFIER_CODES.has(code) || MODIFIER_KEYS.has(key);
}

/**
 * Resolves a physical keyboard event (preferring `code` over `key`) into an
 * ASCII-safe Electron Accelerator key token.
 *
 * Preferring `code` avoids macOS Option/Alt dead-keys & NBSP (`\u00A0` for
 * Option+Space), Shift-transformed symbols, and IME `Process` keys.
 */
export function resolveAcceleratorKey(code: string, key: string): string | null {
  if (code) {
    if (CODE_KEY_MAP[code]) return CODE_KEY_MAP[code];

    const letterMatch = /^Key([A-Z])$/.exec(code);
    if (letterMatch) return letterMatch[1];

    const digitMatch = /^Digit([0-9])$/.exec(code);
    if (digitMatch) return digitMatch[1];

    const numpadMatch = /^Numpad([0-9])$/.exec(code);
    if (numpadMatch) return `num${numpadMatch[1]}`;

    if (FUNCTION_KEY_RE.test(code)) return code;
  }

  // Fallback for synthetic / virtual keyboard events that omit `code`
  if (key === ' ' || key === '\u00A0') return 'Space';
  if (key === 'Enter') return 'Return';
  if (key === 'ArrowUp') return 'Up';
  if (key === 'ArrowDown') return 'Down';
  if (key === 'ArrowLeft') return 'Left';
  if (key === 'ArrowRight') return 'Right';
  if (['Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) {
    return key;
  }
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(key)) return key.toUpperCase();
  if (/^[a-zA-Z0-9]$/.test(key)) return key.toUpperCase();
  if (SAFE_PUNCTUATION.has(key)) return key;

  return null;
}

/**
 * Converts a keyboard input snapshot into an Electron `globalShortcut` accelerator string.
 *
 * Distinctly preserves `Control` vs `Command`/`Super` so users on macOS can bind
 * `Control+Shift+Alt+Space` without it being rewritten to `Command+...`.
 */
export function inputToAccelerator(input: ShortcutKeyInput, isMac: boolean): string | null {
  if (isModifierKey(input.code, input.key)) return null;

  const mainKey = resolveAcceleratorKey(input.code, input.key);
  if (!mainKey) return null;

  const mods: string[] = [];
  if (input.metaKey) mods.push(isMac ? 'Command' : 'Super');
  if (input.ctrlKey) mods.push('Control');
  if (input.shiftKey) mods.push('Shift');
  if (input.altKey) mods.push('Alt');

  const isFunctionKey = FUNCTION_KEY_RE.test(mainKey);
  const hasPrimaryModifier = input.ctrlKey || input.altKey || input.metaKey;

  // Function keys (F1-F24) may be bound alone or with Shift; all other keys
  // require at least one non-Shift modifier so global shortcuts never hijack normal typing.
  if (!isFunctionKey && !hasPrimaryModifier) {
    return null;
  }

  return [...mods, mainKey].join('+');
}

export function formatLiveModifiers(mods: ShortcutModifiers, isMac: boolean): string | null {
  const parts: string[] = [];
  if (mods.metaKey) parts.push(isMac ? '⌘' : 'Win');
  if (mods.ctrlKey) parts.push(isMac ? '⌃' : 'Ctrl');
  if (mods.shiftKey) parts.push(isMac ? '⇧' : 'Shift');
  if (mods.altKey) parts.push(isMac ? '⌥' : 'Alt');
  if (parts.length === 0) return null;
  return `${parts.join(' + ')} + ...`;
}

export function formatShortcutLabel(accel: string | undefined | null, isMac: boolean): string {
  const cleaned = sanitizeAccelerator(accel);
  if (!cleaned) return '—';

  const tokens = cleaned.split('+').filter(Boolean);
  return tokens
    .map((tok) => {
      switch (tok.toLowerCase()) {
        case 'commandorcontrol':
        case 'cmdorctrl':
          return isMac ? '⌘' : 'Ctrl';
        case 'command':
        case 'cmd':
          return isMac ? '⌘' : 'Win';
        case 'control':
        case 'ctrl':
          return isMac ? '⌃' : 'Ctrl';
        case 'shift':
          return isMac ? '⇧' : 'Shift';
        case 'alt':
        case 'option':
        case 'altgr':
          return isMac ? '⌥' : 'Alt';
        case 'super':
        case 'meta':
          return isMac ? '⌘' : 'Win';
        case 'space':
          return 'Space';
        case 'return':
          return 'Enter';
        case 'up':
          return '↑';
        case 'down':
          return '↓';
        case 'left':
          return '←';
        case 'right':
          return '→';
        case 'escape':
        case 'esc':
          return 'Esc';
        default:
          return tok;
      }
    })
    .join(' + ');
}

/**
 * Normalizes an accelerator into a platform-canonical key for conflict detection
 * (e.g. `CommandOrControl+Shift+R` and `Command+Shift+R` collide on macOS).
 */
export function normalizeAcceleratorForCompare(accel: string | undefined | null, isMac: boolean): string {
  const cleaned = sanitizeAccelerator(accel);
  if (!cleaned) return '';

  const modOrder = ['super', 'command', 'control', 'shift', 'alt'];
  const mods = new Set<string>();
  let key = '';

  for (const raw of cleaned.split('+').filter(Boolean)) {
    const lower = raw.toLowerCase();
    if (lower === 'commandorcontrol' || lower === 'cmdorctrl') {
      mods.add(isMac ? 'command' : 'control');
    } else if (lower === 'command' || lower === 'cmd') {
      mods.add('command');
    } else if (lower === 'control' || lower === 'ctrl') {
      mods.add('control');
    } else if (lower === 'shift') {
      mods.add('shift');
    } else if (lower === 'alt' || lower === 'option' || lower === 'altgr') {
      mods.add('alt');
    } else if (lower === 'super' || lower === 'meta') {
      mods.add(isMac ? 'command' : 'super');
    } else {
      key = lower;
    }
  }

  const sortedMods = modOrder.filter((m) => mods.has(m));
  return [...sortedMods, key].filter(Boolean).join('+');
}

/**
 * Sanitizes stored or incoming accelerator strings so Electron never receives
 * non-ASCII characters (such as macOS Option+Space `\u00A0`).
 */
export function sanitizeAccelerator(accel: unknown): string {
  if (typeof accel !== 'string') return '';
  // Heal legacy macOS Option+Space NBSP (`\u00A0`) or trailing literal space into `Space`
  const healed = accel
    .replace(/\+[\u00A0 ]$/, '+Space')
    .replace(/\u00A0/g, 'Space')
    .trim();
  if (!healed) return '';
  // Electron accelerators must be printable ASCII only
  if (!/^[\x21-\x7E]+$/.test(healed)) return '';
  return healed;
}
