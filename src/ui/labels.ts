import type { DetectionSource, EntityKind, Route } from '../core/types.ts';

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
  rule: 'rule',
  'on-device-model': 'Gemini Nano',
  user: 'you',
};

export const ROUTE_LABEL: Readonly<Record<Route, string>> = {
  local: 'In this tab',
  'on-device': 'On-device AI',
  cloud: 'Cloud AI',
};
