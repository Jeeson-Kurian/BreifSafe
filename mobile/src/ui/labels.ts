import type { DeadlineGrounding } from '../../../src/core/deadlines.ts';
import type { DetectionSource, EntityKind, Route, Urgency } from '../../../src/core/types.ts';
import type { Tone } from './components/basics';

export const KIND_LABEL: Readonly<Record<EntityKind, string>> = {
  PERSON: 'Name',
  ADDRESS: 'Street address',
  POSTCODE_CITY: 'Postcode & city',
  IBAN: 'IBAN',
  BIC: 'BIC',
  EMAIL: 'E-mail',
  PHONE: 'Phone',
  TAX_ID: 'Tax number',
  SOCIAL_SECURITY: 'Social security no.',
  REFERENCE: 'Reference / customer no.',
  DATE_OF_BIRTH: 'Date of birth',
  CUSTOM: 'Added by you',
};

export const SOURCE_LABEL: Readonly<Record<DetectionSource, string>> = {
  rule: 'Rule',
  'on-device-model': 'On-device AI',
  user: 'You',
};

export const ROUTE_BADGE: Readonly<Record<Route, { label: string; tone: Tone }>> = {
  local: { label: 'On this phone', tone: 'device' },
  'on-device': { label: 'On-device AI', tone: 'device' },
  cloud: { label: 'Cloud', tone: 'cloud' },
};

export const URGENCY_BADGE: Readonly<Record<Urgency, { label: string; tone: Tone }>> = {
  high: { label: 'Urgent', tone: 'danger' },
  medium: { label: 'Action needed', tone: 'warn' },
  low: { label: 'For information', tone: 'ok' },
};

export const GROUNDING_BADGE: Readonly<Record<DeadlineGrounding, { label: string; tone: Tone }>> = {
  letter: { label: 'Found in letter', tone: 'ok' },
  calculated: { label: 'Calculated from the letter', tone: 'warn' },
  inferred: { label: 'Inferred by AI, check it', tone: 'danger' },
};

/** 2026-12-02 -> 02.12.2026, the format on Austrian and German letters. */
export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

export function daysLabel(days: number): string {
  if (days < 0) return `${-days} day${days === -1 ? '' : 's'} overdue`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}
