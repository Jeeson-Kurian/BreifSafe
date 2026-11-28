/**
 * Instant triage: what kind of letter is this, and how urgent is it?
 *
 * Runs before anything is sent. The rule-based result is deterministic and
 * available in every browser; Gemini Nano (on-device) can add a one-line
 * plain-English gist on top. The cloud explanation later refines both.
 */
import { daysUntil, extractDeadlines } from './deadlines.ts';
import type { Urgency } from './types.ts';

export type LetterCategory =
  | 'fine'
  | 'payment'
  | 'documents'
  | 'decision'
  | 'court'
  | 'appointment'
  | 'information';

interface CategoryRule {
  category: LetterCategory;
  label: string;
  /** Lower-case German cues. */
  cues: readonly string[];
}

/** Ordered by severity: the first matching category wins. */
const RULES: readonly CategoryRule[] = [
  { category: 'court', label: 'Court or enforcement', cues: ['exekution', 'zwangsvollstreckung', 'vollstreckungsbescheid', 'mahnbescheid', 'gerichtsvollzieher', 'pfändung', 'klage', 'ladung zur verhandlung', 'bezirksgericht', 'amtsgericht', 'landesgericht'] },
  { category: 'fine', label: 'Fine or penalty', cues: ['strafverfügung', 'anonymverfügung', 'bußgeldbescheid', 'organmandat', 'verwaltungsübertretung', 'verwarnungsgeld', 'geldstrafe'] },
  { category: 'payment', label: 'Payment request', cues: ['mahnung', 'zahlungserinnerung', 'zahlungsaufforderung', 'offener betrag', 'offenen betrag', 'rückstand', 'nachzahlung', 'säumniszuschlag', 'mahngebühr', 'inkasso'] },
  { category: 'documents', label: 'Request for documents or information', cues: ['ergänzungsersuchen', 'vorhalt', 'nachreichen', 'unterlagen', 'mitwirkung', 'auskunftsersuchen', 'fehlende nachweise', 'bitte übermitteln'] },
  { category: 'decision', label: 'Official decision', cues: ['bescheid', 'rechtsmittelbelehrung', 'beschwerde', 'einspruch', 'widerspruch', 'bewilligt', 'abgelehnt'] },
  { category: 'appointment', label: 'Appointment or summons', cues: ['termin', 'vorladung', 'einladung', 'persönlich vorzusprechen', 'zu erscheinen'] },
];

export interface Triage {
  category: LetterCategory;
  label: string;
  urgency: Urgency;
  /** Nearest deadline from the letter, if any. */
  nextDeadline: string | null;
  daysLeft: number | null;
  /** German words that triggered the category, shown as evidence. */
  evidence: string[];
}

export function triageLetter(text: string, today: Date = new Date()): Triage {
  // Place names that contain a cue: "Klagenfurt" contains "klage" and would
  // turn every letter from Carinthia's capital into a court letter.
  const lower = text.toLowerCase().replace(/klagenfurt/g, ' ');
  let match: CategoryRule | undefined;
  let evidence: string[] = [];
  for (const rule of RULES) {
    const hits = rule.cues.filter((cue) => lower.includes(cue));
    if (hits.length > 0) {
      match = rule;
      evidence = hits.slice(0, 3);
      break;
    }
  }

  const upcoming = extractDeadlines(text)
    .map((c) => ({ date: c.date, days: daysUntil(c.date, today) }))
    .filter((d) => d.days >= 0)
    .sort((a, b) => a.days - b.days)[0];

  const category = match?.category ?? 'information';
  const daysLeft = upcoming?.days ?? null;

  let urgency: Urgency = 'low';
  if (category === 'court' || (daysLeft !== null && daysLeft <= 14)) urgency = 'high';
  else if (daysLeft !== null || category === 'fine' || category === 'payment' || category === 'documents') urgency = 'medium';

  return {
    category,
    label: match?.label ?? 'General information',
    urgency,
    nextDeadline: upcoming?.date ?? null,
    daysLeft,
    evidence,
  };
}

/** Prompt for Gemini Nano: a single plain-English sentence, nothing else. */
export function buildGistPrompt(text: string): string {
  return [
    'In one short, plain English sentence (max 25 words), say what this German letter wants the reader to do.',
    'Do not include names, addresses or numbers. Output only the sentence.',
    '',
    text.slice(0, 4_000),
  ].join('\n');
}

/** Keeps the gist short and single-line, whatever the model returned. */
export function cleanGist(raw: string): string {
  const firstLine = raw.replace(/\s+/g, ' ').trim().replace(/^["'“]|["'”]$/g, '');
  const words = firstLine.split(' ');
  return words.length > 30 ? `${words.slice(0, 30).join(' ')}…` : firstLine;
}
