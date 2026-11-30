/**
 * Maps spans from the on-device PII model to BriefSafe detections.
 *
 * The model can only *add* redactions, never remove one, and the rules in
 * src/core stay the source of truth for identifiers with checksums. So only
 * the kinds where a model beats rules are taken over:
 *
 *   private_person  -> PERSON    names in running text ("Ihre Betreuerin Frau …")
 *   private_address -> ADDRESS   street lines without a recognisable suffix
 *   private_email   -> EMAIL     belt and braces; rules also catch these
 *   private_phone   -> PHONE     belt and braces; rules also catch these
 *   account_number  -> REFERENCE customer / contract numbers without a label
 *
 * Ignored on purpose:
 *   private_date    dates are what the explanation is about (deadlines);
 *                   dates of birth are caught by the rules
 *   private_url     official letters link to public authority sites
 *   secret          not expected in letters; rules and review cover it
 *
 * Every span must occur literally in the letter; anything the model returns
 * that is not in the text is dropped.
 */
import type { Detection, EntityKind } from '../../../src/core/types.ts';
import type { PiiSpan } from './ports.ts';

export const PRIVACY_FILTER_KIND: Readonly<Record<string, EntityKind>> = {
  private_person: 'PERSON',
  private_address: 'ADDRESS',
  private_email: 'EMAIL',
  private_phone: 'PHONE',
  account_number: 'REFERENCE',
};

/** Accepts "private_person" as well as a BIOES tag such as "S-private_person". */
export function normaliseLabel(label: string): string {
  return label.trim().toLowerCase().replace(/^[bies]-/, '');
}

const MIN_SPAN = 2;
const MAX_SPAN = 160;

export function privacyFilterToDetections(text: string, spans: readonly PiiSpan[]): Detection[] {
  const out: Detection[] = [];
  const seen = new Set<string>();
  for (const span of spans) {
    const kind = PRIVACY_FILTER_KIND[normaliseLabel(span.label)];
    const value = span.text.trim();
    if (!kind || value.length < MIN_SPAN || value.length > MAX_SPAN) continue;
    // A person hint must contain a letter; "12" tagged as a name is noise.
    if (kind === 'PERSON' && !/[A-Za-zÀ-ɏ]/.test(value)) continue;
    let from = 0;
    while (true) {
      const index = text.indexOf(value, from);
      if (index === -1) break;
      const key = `${index}:${index + value.length}:${kind}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ start: index, end: index + value.length, kind, text: value, source: 'on-device-model' });
      }
      from = index + value.length;
    }
  }
  return out;
}
