/**
 * Prompts and output validation for the explanation step.
 *
 * Pure functions only: the Firebase calls live in src/ai, so everything here
 * is unit-tested without a browser or network.
 */
import { findLetterDate } from './deadlines.ts';
import { asArray, asRecord, asString } from './json.ts';
import { rehydrate } from './redactor.ts';
import type { Detection, EntityKind, LetterExplanation, Urgency } from './types.ts';

export const OUTPUT_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'de-simple', label: 'Deutsch (Einfache Sprache)' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'ar', label: 'العربية' },
  { code: 'uk', label: 'Українська' },
  { code: 'ro', label: 'Română' },
  { code: 'bs', label: 'Bosanski / Hrvatski / Srpski' },
  { code: 'fa', label: 'فارسی' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
] as const;

export type OutputLanguageCode = (typeof OUTPUT_LANGUAGES)[number]['code'];

export function languageLabel(code: string): string {
  return OUTPUT_LANGUAGES.find((l) => l.code === code)?.label ?? 'English';
}

/** Hard cap on what we send. Long letters are rare; this keeps cost and latency predictable. */
export const MAX_CLOUD_CHARS = 24_000;
/** Gemini Nano's context is limited (about 9k tokens incl. output). */
export const MAX_ON_DEVICE_CHARS = 6_000;

export function buildCloudPrompt(redactedText: string, languageCode: string, today: string): string {
  const language = languageCode === 'de-simple' ? 'German in "Einfache Sprache" (short sentences, common words)' : languageLabel(languageCode);
  // Parsed on the device and stated explicitly: models otherwise tend to count
  // relative periods from "today" instead of from the letter date.
  const letterDate = findLetterDate(redactedText);
  return [
    'You help people who live in Austria or Germany understand official letters written in German',
    '(tax office, municipality, social insurance, health insurance, landlord, utilities, courts, schools).',
    '',
    'Rules:',
    '- Personal data has been removed on the user\'s device and replaced with placeholders such as',
    '  [PERSON_1], [IBAN_1], [REFERENCE_2]. Copy placeholders exactly when you need to refer to them.',
    '  Never guess or invent what a placeholder stands for.',
    `- Write every human-readable field in ${language}. Keep official German terms in the glossary.`,
    '- Dates must be ISO format YYYY-MM-DD. Only output a date if it is in the letter or follows directly',
    '  from a period stated in the letter; otherwise use null and explain the uncertainty in "caveats".',
    '- If a period runs from delivery ("ab Zustellung", "nach Bekanntgabe") and the delivery date is unknown,',
    '  say so in "caveats" and give the earliest plausible date counted from the letter date.',
    '- "urgency" is "high" if there is a deadline within 14 days of today, a payment demand, a court or',
    '  enforcement matter, or a loss of benefits; "medium" if action is needed later; otherwise "low".',
    '- This is general information, not legal advice. Recommend official counselling when stakes are high.',
    `- Today is ${today}.`,
    letterDate
      ? `- The letter is dated ${letterDate}. Count periods such as "binnen zwei Wochen" from this date, never from today.`
      : '- The letter date could not be determined; say so in "caveats" if a deadline depends on it.',
    '',
    'Letter (German, redacted):',
    '"""',
    redactedText.slice(0, MAX_CLOUD_CHARS),
    '"""',
  ].join('\n');
}

export function buildOnDeviceExplainPrompt(redactedText: string): string {
  return [
    'Summarise this German official letter in simple English for someone new to Austria or Germany.',
    'Return only JSON: {"summary": string, "actions": [{"title": string, "detail": string, "dueDate": string|null}],',
    '"deadlines": [{"date": "YYYY-MM-DD", "description": string, "consequence": string}], "urgency": "low"|"medium"|"high"}.',
    'Placeholders like [PERSON_1] replace personal data; keep them as they are.',
    '',
    redactedText.slice(0, MAX_ON_DEVICE_CHARS),
  ].join('\n');
}

export function buildEntityPrompt(chunk: string): string {
  return [
    'Find personal data of private individuals in this German letter excerpt.',
    'Return only JSON: {"entities": [{"text": string, "type": "PERSON" | "ADDRESS" | "OTHER_ID"}]}.',
    '- PERSON: names of private people (not authorities, companies or officials\' job titles).',
    '- ADDRESS: private postal addresses.',
    '- OTHER_ID: personal numbers such as customer, contract, case or licence plate numbers.',
    'Skip IBANs, BICs, tax and social security numbers, phone numbers and e-mail addresses (other checks',
    'remove them) and dates (needed for deadlines). Focus on names, which are the hardest to find.',
    'Copy each "text" exactly as it appears. Return {"entities": []} if there is nothing.',
    '',
    chunk,
  ].join('\n');
}

/** JSON Schema used to constrain Gemini Nano's output (Prompt API `responseConstraint`). */
export const ENTITY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          type: { type: 'string', enum: ['PERSON', 'ADDRESS', 'OTHER_ID'] },
        },
        required: ['text', 'type'],
      },
    },
  },
  required: ['entities'],
} as const;

/** Splits on paragraph boundaries so names are not cut in half. */
export function chunkText(text: string, size: number = 2_500): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';
  for (const p of paragraphs) {
    if (current && current.length + p.length + 2 > size) {
      chunks.push(current);
      current = '';
    }
    if (p.length > size) {
      for (let i = 0; i < p.length; i += size) chunks.push(p.slice(i, i + size));
      continue;
    }
    current = current ? `${current}\n\n${p}` : p;
  }
  if (current) chunks.push(current);
  return chunks;
}

const MODEL_KIND: Readonly<Record<string, EntityKind>> = { PERSON: 'PERSON', ADDRESS: 'ADDRESS', OTHER_ID: 'REFERENCE' };

/**
 * Converts the model's entity list into detections. Anything the model
 * returns that is not literally in the text is dropped: the model may add
 * redactions, never invent them.
 */
export function entitiesToDetections(text: string, parsed: unknown): Detection[] {
  const out: Detection[] = [];
  for (const item of asArray(asRecord(parsed).entities)) {
    const record = asRecord(item);
    const value = asString(record.text);
    const kind = MODEL_KIND[asString(record.type)];
    if (!kind || value.length < 2 || value.length > 120) continue;
    let from = 0;
    while (true) {
      const index = text.indexOf(value, from);
      if (index === -1) break;
      out.push({ start: index, end: index + value.length, kind, text: value, source: 'on-device-model' });
      from = index + value.length;
    }
  }
  return out;
}

const URGENCIES: readonly Urgency[] = ['low', 'medium', 'high'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isoOrNull(value: unknown): string | null {
  const s = asString(value);
  return ISO_DATE.test(s) ? s : null;
}

/** Validates and normalises model output into a LetterExplanation. */
export function normaliseExplanation(parsed: unknown): LetterExplanation {
  const r = asRecord(parsed);
  const urgency = asString(r.urgency).toLowerCase() as Urgency;
  const summary = asString(r.summary);
  if (!summary) throw new Error('The model returned no summary.');

  return {
    sender: asString(r.sender, 'Unknown sender'),
    documentType: asString(r.documentType, 'Letter'),
    summary,
    urgency: URGENCIES.includes(urgency) ? urgency : 'medium',
    actions: asArray(r.actions)
      .map(asRecord)
      .map((a) => ({ title: asString(a.title), detail: asString(a.detail), dueDate: isoOrNull(a.dueDate) }))
      .filter((a) => a.title.length > 0),
    deadlines: asArray(r.deadlines)
      .map(asRecord)
      .flatMap((d) => {
        const date = isoOrNull(d.date);
        return date ? [{ date, description: asString(d.description), consequence: asString(d.consequence) }] : [];
      }),
    amounts: asArray(r.amounts)
      .map(asRecord)
      .map((a) => ({ amount: asString(a.amount), purpose: asString(a.purpose) }))
      .filter((a) => a.amount.length > 0),
    glossary: asArray(r.glossary)
      .map(asRecord)
      .map((g) => ({ term: asString(g.term), explanation: asString(g.explanation) }))
      .filter((g) => g.term.length > 0),
    caveats: asArray(r.caveats).map((c) => asString(c)).filter((c) => c.length > 0),
  };
}

/** Puts the user's own data back into every text field, locally. */
export function rehydrateExplanation(e: LetterExplanation, mapping: Readonly<Record<string, string>>): LetterExplanation {
  const r = (s: string): string => rehydrate(s, mapping);
  return {
    ...e,
    sender: r(e.sender),
    documentType: r(e.documentType),
    summary: r(e.summary),
    actions: e.actions.map((a) => ({ ...a, title: r(a.title), detail: r(a.detail) })),
    deadlines: e.deadlines.map((d) => ({ ...d, description: r(d.description), consequence: r(d.consequence) })),
    amounts: e.amounts.map((a) => ({ amount: r(a.amount), purpose: r(a.purpose) })),
    glossary: e.glossary.map((g) => ({ term: r(g.term), explanation: r(g.explanation) })),
    caveats: e.caveats.map(r),
  };
}
