/**
 * The privacy receipt a counsellor can hand over or file with the case notes.
 * Built only from ledger entries, so it never contains the letter, the photo
 * or the placeholder mapping: just what ran where, and fingerprints of
 * exactly what was sent.
 */
import type { LedgerEntry, Route } from '../../../src/core/types.ts';

const ROUTE_LABEL: Readonly<Record<Route, string>> = {
  local: 'on this phone',
  'on-device': 'on this phone (AI model)',
  cloud: 'sent to the cloud',
};

export function routeLabel(route: Route): string {
  return ROUTE_LABEL[route];
}

export function buildReceipt(entries: readonly LedgerEntry[], now: Date = new Date()): string {
  const sent = entries.filter((e) => e.route === 'cloud');
  const chars = sent.reduce((sum, e) => sum + e.charsSentOffDevice, 0);
  const lines = [
    'BriefSafe privacy receipt',
    `Created: ${now.toISOString()}`,
    '',
    'The photo, the original letter and the list of removed personal data stayed on this phone.',
    sent.length === 0
      ? 'Nothing was sent to the cloud in this session.'
      : `${sent.length} request(s), ${chars} characters in total, were sent to the cloud after personal data was replaced by placeholders such as [PERSON_1].`,
    '',
    'Steps:',
  ];
  for (const e of entries) {
    const time = e.at.slice(11, 19);
    const model = e.model ? `, ${e.model}` : '';
    lines.push(`${e.id}. ${time}  ${e.step}: ${routeLabel(e.route)}${model}`);
    if (e.route === 'cloud') {
      lines.push(`   ${e.charsSentOffDevice} characters, SHA-256 ${e.payloadSha256 ?? 'n/a'}`);
    }
    if (e.note) lines.push(`   ${e.note}`);
  }
  lines.push('', 'A SHA-256 fingerprint identifies the exact text that was sent without revealing it.');
  return lines.join('\n');
}
