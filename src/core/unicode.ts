/**
 * Letter classes for the rule engine, portable across JavaScript engines.
 *
 * Browsers and Node support Unicode property escapes (`\p{Lu}`), so they get
 * the exact classes. Some mobile engines (older Hermes builds in React
 * Native) do not, and a regex using them would fail to compile there. Those
 * engines get explicit ranges that cover the Latin, Greek and Cyrillic
 * letters found in names on German and Austrian letters.
 *
 * The `*_CHARS` strings go *inside* a character class (`[${UPPER_CHARS}.-]`);
 * they cannot stand alone, because the fallback is a list of ranges. Every
 * regex that uses them must carry the `u` flag.
 */

function supportsPropertyEscapes(): boolean {
  // Lets the test suite exercise the fallback path on an engine that has `\p{…}`.
  if ((globalThis as { BRIEFSAFE_FORCE_UNICODE_FALLBACK?: unknown }).BRIEFSAFE_FORCE_UNICODE_FALLBACK === true) return false;
  try {
    const upper = new RegExp('^\\p{Lu}$', 'u');
    // An engine that treats `\p` as a plain "p" would fail both checks.
    return upper.test('Ä') && !upper.test('ä') && new RegExp('^\\p{L}$', 'u').test('ß');
  } catch {
    return false;
  }
}

/** Latin (incl. Extended-A/B), Greek and Cyrillic. */
const FALLBACK_BLOCKS: ReadonlyArray<readonly [number, number]> = [
  [0x0041, 0x024f],
  [0x0370, 0x03ff],
  [0x0400, 0x052f],
  [0x1e00, 0x1eff],
];

function hex(code: number): string {
  return `\\u${code.toString(16).padStart(4, '0')}`;
}

/** Turns a sorted list of code points into `ꪪ-뮻` ranges. */
export function toClassRanges(codes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < codes.length; ) {
    const first = codes[i] as number;
    let last = first;
    while (i + 1 < codes.length && codes[i + 1] === last + 1) {
      i++;
      last = codes[i] as number;
    }
    out += first === last ? hex(first) : `${hex(first)}-${hex(last)}`;
    i++;
  }
  return out;
}

/** Case-based approximation of Lu / Ll, used only when `\p{…}` is missing. */
export function fallbackClasses(): { upper: string; lower: string } {
  const upper: number[] = [];
  const lower: number[] = [];
  for (const [from, to] of FALLBACK_BLOCKS) {
    for (let code = from; code <= to; code++) {
      const ch = String.fromCharCode(code);
      const lowerCased = ch.toLowerCase();
      const upperCased = ch.toUpperCase();
      if (ch !== lowerCased && ch === upperCased) upper.push(code);
      else if (ch === lowerCased && ch !== upperCased) lower.push(code);
    }
  }
  return { upper: toClassRanges(upper), lower: toClassRanges(lower) };
}

const NATIVE = supportsPropertyEscapes();
const FALLBACK = NATIVE ? null : fallbackClasses();

/** True when the running engine supports `\p{…}`. Exposed for diagnostics. */
export const HAS_PROPERTY_ESCAPES = NATIVE;

/** Upper-case letters (`\p{Lu}`), for use inside `[…]`. */
export const UPPER_CHARS: string = FALLBACK ? FALLBACK.upper : String.raw`\p{Lu}`;
/** Lower-case letters (`\p{Ll}`), for use inside `[…]`. */
export const LOWER_CHARS: string = FALLBACK ? FALLBACK.lower : String.raw`\p{Ll}`;
/** Any letter (`\p{L}`), for use inside `[…]`. The fallback covers cased scripts only. */
export const LETTER_CHARS: string = FALLBACK ? `${FALLBACK.upper}${FALLBACK.lower}` : String.raw`\p{L}`;
/** Letters and digits (`\p{L}\p{N}`), for use inside `[…]`. */
export const LETTER_OR_DIGIT_CHARS: string = FALLBACK ? `${LETTER_CHARS}0-9` : String.raw`\p{L}\p{N}`;
