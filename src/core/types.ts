/**
 * Shared domain types. Kept free of runtime code so every layer
 * (core, ai, ui, tests) can import them without side effects.
 */

export type EntityKind =
  | 'PERSON'
  | 'ADDRESS'
  | 'POSTCODE_CITY'
  | 'IBAN'
  | 'BIC'
  | 'EMAIL'
  | 'PHONE'
  | 'TAX_ID'
  | 'SOCIAL_SECURITY'
  | 'REFERENCE'
  | 'DATE_OF_BIRTH'
  | 'CUSTOM';

/** Where a detection came from. Shown to the user in the review step. */
export type DetectionSource = 'rule' | 'on-device-model' | 'user';

export interface Detection {
  start: number;
  end: number;
  kind: EntityKind;
  text: string;
  source: DetectionSource;
}

export interface RedactionResult {
  /** Text that is allowed to leave the device. */
  redactedText: string;
  /** Placeholder -> original value. Never leaves the device. */
  mapping: Record<string, string>;
  /** Final, non-overlapping spans that were replaced, in document order. */
  applied: Array<Detection & { placeholder: string }>;
}

export type Route = 'local' | 'on-device' | 'cloud';

export interface LedgerEntry {
  id: number;
  at: string;
  step: string;
  route: Route;
  model?: string;
  /** Characters that left this browser tab. Always 0 for local and on-device steps. */
  charsSentOffDevice: number;
  /** SHA-256 of the exact payload, so the user can verify what was sent. */
  payloadSha256?: string;
  /** Redacted payload that went to the cloud, kept for inspection. */
  payloadPreview?: string;
  note?: string;
}

export type Urgency = 'low' | 'medium' | 'high';

export interface ExplainedAction {
  title: string;
  detail: string;
  dueDate: string | null;
}

export interface ExplainedDeadline {
  date: string;
  description: string;
  consequence: string;
}

export interface ExplainedAmount {
  amount: string;
  purpose: string;
}

export interface GlossaryItem {
  term: string;
  explanation: string;
}

export interface LetterExplanation {
  sender: string;
  documentType: string;
  summary: string;
  urgency: Urgency;
  actions: ExplainedAction[];
  deadlines: ExplainedDeadline[];
  amounts: ExplainedAmount[];
  glossary: GlossaryItem[];
  caveats: string[];
}

export interface DeadlineCandidate {
  /** ISO date, YYYY-MM-DD. */
  date: string;
  kind: 'absolute' | 'relative';
  /** Text snippet the date was derived from. */
  evidence: string;
  /** For relative deadlines: what the period was counted from. */
  basis?: string;
}
