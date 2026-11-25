/**
 * Placeholder integrity for model output.
 *
 * The cloud model is told to copy placeholders verbatim, but language models
 * sometimes translate, re-space or re-number them ("[PERSONA_1]", "PERSON 1",
 * "[Person_1]"). If that slips through, rehydration silently fails and the
 * user sees a broken answer. This module:
 *
 *   1. repairs harmless variants back to the exact placeholder,
 *   2. reports placeholders the model invented (unknown numbers or kinds),
 *   3. lets the caller retry once and finally neutralise anything left.
 */
import type { EntityKind } from './types.ts';

const KINDS: readonly EntityKind[] = [
  'PERSON', 'ADDRESS', 'POSTCODE_CITY', 'IBAN', 'BIC', 'EMAIL', 'PHONE',
  'TAX_ID', 'SOCIAL_SECURITY', 'REFERENCE', 'DATE_OF_BIRTH', 'CUSTOM',
];

const KIND_ALT = KINDS.join('|').replace(/_/g, '[_ ]');
/** Bracketed variants in any case: "[Person_1]", "[ PERSON 1 ]". */
const BRACKETED_VARIANT = new RegExp(`\\[\\s*(${KIND_ALT})[_ ](\\d{1,3})\\s*\\]`, 'gi');
/** Unbracketed upper-case variants only ("PERSON_1"), so ordinary words like "person 1" are left alone. */
const BARE_VARIANT = new RegExp(`(?<![\\[\\w])(${KIND_ALT})[_ ](\\d{1,3})(?![\\]\\w])`, 'g');

/** Any bracketed ALL-CAPS token with a number, e.g. "[PERSONA_1]" or "[NAME_2]". */
const BRACKETED = /\[([A-Z][A-Z_ ]{1,30})[_ ](\d{1,3})\]/g;

export interface IntegrityReport {
  /** Text with harmless variants normalised to exact placeholders. */
  repaired: string;
  /** Placeholder-like tokens that do not exist in the mapping. */
  unknown: string[];
  /** Number of variants that were repaired. */
  repairs: number;
}

export function checkPlaceholders(text: string, mapping: Readonly<Record<string, string>>): IntegrityReport {
  let repairs = 0;
  const normalise = (whole: string, kind: string, n: string): string => {
    const exact = `[${kind.toUpperCase().replace(/ /g, '_')}_${Number(n)}]`;
    if (!(exact in mapping)) return whole;
    if (whole !== exact) repairs++;
    return exact;
  };
  const repaired = text.replace(BRACKETED_VARIANT, normalise).replace(BARE_VARIANT, normalise);

  const unknown = new Set<string>();
  for (const m of repaired.matchAll(BRACKETED)) {
    if (!(m[0] in mapping)) unknown.add(m[0]);
  }
  return { repaired, unknown: [...unknown], repairs };
}

/** Last resort after a failed retry: unknown placeholders are replaced by a neutral marker. */
export function neutraliseUnknown(text: string, unknown: readonly string[]): string {
  let out = text;
  for (const token of unknown) out = out.split(token).join('[…]');
  return out;
}

/** Collects every string field of a JSON-like value, for integrity checks across the whole answer. */
export function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value !== null && typeof value === 'object') for (const v of Object.values(value)) collectStrings(v, out);
  return out;
}

/** Applies `fn` to every string in a JSON-like value, preserving structure. */
export function mapStrings<T>(value: T, fn: (s: string) => string): T {
  if (typeof value === 'string') return fn(value) as T;
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn)) as T;
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, fn)])) as T;
  }
  return value;
}

/** Runs the integrity check over every string in a structured answer. */
export function enforceIntegrity<T>(value: T, mapping: Readonly<Record<string, string>>): { value: T; unknown: string[]; repairs: number } {
  const unknown = new Set<string>();
  let repairs = 0;
  const repaired = mapStrings(value, (s) => {
    const report = checkPlaceholders(s, mapping);
    repairs += report.repairs;
    for (const u of report.unknown) unknown.add(u);
    return report.repaired;
  });
  return { value: repaired, unknown: [...unknown], repairs };
}

/** Extra instruction appended to a retry after the model broke the placeholder contract. */
export function integrityRetryNote(unknown: readonly string[], mapping: Readonly<Record<string, string>>): string {
  return [
    '',
    `IMPORTANT: your previous answer contained placeholders that do not exist: ${unknown.join(', ')}.`,
    `The only valid placeholders are: ${Object.keys(mapping).join(', ') || '(none)'}. Copy them exactly, untranslated.`,
  ].join('\n');
}
