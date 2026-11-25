/**
 * Reply drafting: understand -> act.
 *
 * The cloud model writes a formal German reply from the *redacted* letter and
 * the user's (also redacted) note. Reference numbers stay as placeholders and
 * are filled in on the device. The sender block is left for the user, so the
 * model never needs to know who they are.
 *
 * Only low-risk, procedural replies are offered. Legal objections are not
 * drafted: they can have consequences that need real advice.
 */
import { asRecord, asString } from './json.ts';

export const REPLY_KINDS = [
  {
    id: 'extension',
    label: 'Ask for more time',
    instruction: 'Politely request an extension of the deadline stated in the letter by a reasonable period (for example two to four weeks), giving the user\'s reason if provided.',
  },
  {
    id: 'instalments',
    label: 'Ask to pay in instalments',
    instruction: 'Politely request permission to pay the amount owed in monthly instalments, giving the user\'s reason if provided, and ask for confirmation of the instalment plan.',
  },
  {
    id: 'question',
    label: 'Ask a question',
    instruction: 'Politely ask the authority to clarify the point the user is unsure about, and ask how and by when to respond.',
  },
  {
    id: 'documents-sent',
    label: 'Send the requested documents',
    instruction: 'Write a short cover letter that lists the enclosed documents requested in the letter and asks for confirmation of receipt.',
  },
] as const;

export type ReplyKind = (typeof REPLY_KINDS)[number]['id'];

export interface ReplyDraft {
  subject: string;
  /** Formal German letter body, with placeholders still in place before rehydration. */
  german: string;
  /** Translation of the body into the user's language, for understanding only. */
  translation: string;
}

export function buildReplyPrompt(redactedLetter: string, kind: ReplyKind, redactedNote: string, language: string): string {
  const spec = REPLY_KINDS.find((k) => k.id === kind) ?? REPLY_KINDS[0];
  return [
    'Write a short, formal reply in German to the official letter below.',
    `Task: ${spec.instruction}`,
    '',
    'Rules:',
    '- Use standard German business-letter style ("Sehr geehrte Damen und Herren," … "Mit freundlichen Grüßen").',
    '- Refer to the letter by its reference number placeholder if one exists (e.g. [REFERENCE_1]); copy placeholders exactly.',
    '- Do NOT invent names, addresses, dates, amounts or reference numbers. Do not include a sender address block or signature name;',
    '  end with "Mit freundlichen Grüßen" followed by a line containing only "[IHR NAME]".',
    '- Do not admit fault, waive rights, or make legal arguments.',
    `- Also provide a faithful translation of the German body into ${language}.`,
    '- Output JSON: {"subject": string (German), "german": string, "translation": string}.',
    '',
    `User's note (may be empty): ${redactedNote.slice(0, 600) || '(none)'}`,
    '',
    'Letter (German, redacted):',
    '"""',
    redactedLetter.slice(0, 12_000),
    '"""',
  ].join('\n');
}

export function normaliseReply(parsed: unknown): ReplyDraft {
  const r = asRecord(parsed);
  const german = asString(r.german);
  if (!german) throw new Error('The model returned no reply text.');
  return { subject: asString(r.subject, 'Ihr Schreiben'), german, translation: asString(r.translation) };
}

/** Plain-text letter ready to paste into an e-mail or print. */
export function formatReply(draft: ReplyDraft): string {
  return `Betreff: ${draft.subject}\n\n${draft.german.trim()}\n`;
}
