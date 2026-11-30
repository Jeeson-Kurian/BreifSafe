/**
 * Deterministic deadline extraction for German letters.
 *
 * The cloud model is good at explaining *what* a deadline means, but dates are
 * exactly where a hallucination costs the user money. Every deadline the model
 * returns is cross-checked against the dates found here; the UI marks each one
 * as "found in the letter" or "inferred by AI - check it".
 */
import type { DeadlineCandidate } from './types.ts';
import { LETTER_CHARS } from './unicode.ts';

const MONTHS: Readonly<Record<string, number>> = {
  januar: 1, jänner: 1, jän: 1, jan: 1, februar: 2, feber: 2, feb: 2, märz: 3, mär: 3, mrz: 3,
  april: 4, apr: 4, mai: 5, juni: 6, jun: 6, juli: 7, jul: 7, august: 8, aug: 8,
  september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12,
};

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  ein: 1, einer: 1, einem: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7,
  acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, vierzehn: 14, fünfzehn: 15, zwanzig: 20, dreißig: 30,
};

export interface ParsedDate {
  date: string;
  start: number;
  end: number;
}

export function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

function normaliseYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

/** Finds absolute dates: 15.12.2026, 15.12.26, 15. Dezember 2026, 15. Dez. 2026, 2026-12-15. */
export function findDates(text: string): ParsedDate[] {
  const out: ParsedDate[] = [];
  const numeric = /(?<![\d.])(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?![\d])/g;
  for (const m of text.matchAll(numeric)) {
    const iso = toIsoDate(normaliseYear(Number(m[3])), Number(m[2]), Number(m[1]));
    if (iso) out.push({ date: iso, start: m.index, end: m.index + m[0].length });
  }
  const named = /(?<!\d)(\d{1,2})\.\s*(Jänner|Januar|Feber|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jän|Jan|Feb|Mär|Mrz|Apr|Jun|Jul|Aug|Sept|Sep|Okt|Nov|Dez)\.?\s+(\d{4})/giu;
  for (const m of text.matchAll(named)) {
    const month = MONTHS[(m[2] ?? '').toLowerCase()];
    if (month === undefined) continue;
    const iso = toIsoDate(Number(m[3]), month, Number(m[1]));
    if (iso) out.push({ date: iso, start: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const iso = toIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (iso) out.push({ date: iso, start: m.index, end: m.index + m[0].length });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * The letter's own date: "Klagenfurt, 12.11.2026", "Datum: 12.11.2026",
 * "Wien, am 12. November 2026". Falls back to the first date in the first
 * third of the letter, where the header sits.
 */
/** "Datum: …" or "Klagenfurt, am …" right before a date marks the letter date. */
const LETTER_DATE_CUE = new RegExp(`(?:Datum\\s*:?\\s*|[${LETTER_CHARS}],\\s*(?:am\\s+)?)$`, 'u');

export function findLetterDate(text: string): string | null {
  const dates = findDates(text);
  for (const d of dates) {
    const before = text.slice(Math.max(0, d.start - 40), d.start);
    if (LETTER_DATE_CUE.test(before)) {
      return d.date;
    }
  }
  const header = dates.find((d) => d.start < text.length / 3);
  return header?.date ?? null;
}

export function addPeriod(isoDate: string, amount: number, unit: 'day' | 'week' | 'month'): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (unit === 'day') date.setUTCDate(date.getUTCDate() + amount);
  if (unit === 'week') date.setUTCDate(date.getUTCDate() + amount * 7);
  if (unit === 'month') {
    // German/Austrian month periods end on the same day number; clamp to month end.
    const target = new Date(Date.UTC(y, m - 1 + amount, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(d, lastDay));
    return target.toISOString().slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
}

const DEADLINE_CUE = /(?:bis\s+(?:spätestens\s+)?(?:zum\s+)?|spätestens\s+(?:am\s+|bis\s+)?|Frist[^\n.]{0,40}?|fällig\s+(?:am\s+)?|Zahlungsziel:?\s*|einzuzahlen\s+bis\s+|innerhalb\s+(?:der\s+Frist\s+)?bis\s+|Einspruchsfrist[^\n.]{0,30}?|Beschwerdefrist[^\n.]{0,30}?)$/iu;

/** Absolute dates preceded by a deadline cue ("bis zum", "spätestens", "fällig am"). */
export function findAbsoluteDeadlines(text: string): DeadlineCandidate[] {
  return findDates(text)
    .filter((d) => DEADLINE_CUE.test(text.slice(Math.max(0, d.start - 60), d.start)))
    .map((d) => ({ date: d.date, kind: 'absolute' as const, evidence: snippet(text, d.start, d.end) }));
}

/** Relative periods: "binnen zwei Wochen", "innerhalb von 14 Tagen", "innerhalb eines Monats". */
export function findRelativeDeadlines(text: string, letterDate: string | null): DeadlineCandidate[] {
  if (!letterDate) return [];
  const out: DeadlineCandidate[] = [];
  const re = /(?:binnen|innerhalb(?:\s+von)?)\s+(\d{1,3}|[a-zäöüß]+)\s+(Tag(?:e|en)?|Woche(?:n)?|Monat(?:e|en|s)?)/giu;
  for (const m of text.matchAll(re)) {
    const raw = (m[1] ?? '').toLowerCase();
    const amount = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
    if (amount === undefined || amount <= 0) continue;
    const unitWord = (m[2] ?? '').toLowerCase();
    const unit = unitWord.startsWith('tag') ? 'day' : unitWord.startsWith('woche') ? 'week' : 'month';
    out.push({
      date: addPeriod(letterDate, amount, unit),
      kind: 'relative',
      evidence: snippet(text, m.index, m.index + m[0].length),
      basis: letterDate,
    });
  }
  return out;
}

export function extractDeadlines(text: string): DeadlineCandidate[] {
  const letterDate = findLetterDate(text);
  const all = [...findAbsoluteDeadlines(text), ...findRelativeDeadlines(text, letterDate)];
  const seen = new Set<string>();
  return all
    .filter((c) => {
      const key = `${c.date}|${c.kind}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** True when a model-reported date matches a date that is actually in the letter. */
export function isGroundedDate(isoDate: string, text: string, candidates: readonly DeadlineCandidate[]): boolean {
  return deadlineGrounding(isoDate, text, candidates) !== 'inferred';
}

/**
 * Where a date comes from, so the UI never overstates certainty:
 *   - 'letter'     the date is written in the letter
 *   - 'calculated' it follows from a period in the letter ("binnen zwei Wochen")
 *                  counted from the letter date; the legal start may be delivery
 *   - 'inferred'   neither: the model produced it, the user must check it
 */
export type DeadlineGrounding = 'letter' | 'calculated' | 'inferred';

export function deadlineGrounding(isoDate: string, text: string, candidates: readonly DeadlineCandidate[]): DeadlineGrounding {
  if (findDates(text).some((d) => d.date === isoDate)) return 'letter';
  if (candidates.some((c) => c.date === isoDate)) return 'calculated';
  return 'inferred';
}

/** Whole days from `today` to `isoDate` (negative when overdue). */
export function daysUntil(isoDate: string, today: Date = new Date()): number {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const target = Date.UTC(y, m - 1, d);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / 86_400_000);
}

function snippet(text: string, start: number, end: number): string {
  // Widen to whole words so the evidence never starts or ends mid-word.
  let from = Math.max(0, start - 50);
  let to = Math.min(text.length, end + 30);
  while (from > 0 && /\S/.test(text[from - 1] ?? '')) from--;
  while (to < text.length && /\S/.test(text[to] ?? '')) to++;
  return `${from > 0 ? '…' : ''}${text.slice(from, to).replace(/\s+/g, ' ').trim()}${to < text.length ? '…' : ''}`;
}
