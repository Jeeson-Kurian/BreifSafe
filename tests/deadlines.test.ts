import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addPeriod,
  daysUntil,
  extractDeadlines,
  findDates,
  findLetterDate,
  isGroundedDate,
  toIsoDate,
} from '../src/core/deadlines.ts';

describe('date parsing', () => {
  it('parses numeric, named-month and ISO dates', () => {
    const text = 'am 15.12.2026, am 3.1.27, am 15. Dezember 2026, am 1. Jänner 2027, am 2. Dez. 2026, 2026-12-24';
    assert.deepEqual(
      findDates(text).map((d) => d.date),
      ['2026-12-15', '2027-01-03', '2026-12-15', '2027-01-01', '2026-12-02', '2026-12-24'],
    );
  });

  it('rejects impossible dates', () => {
    assert.equal(toIsoDate(2026, 2, 30), null);
    assert.deepEqual(findDates('31.02.2026 und 1.240,00'), []);
  });
});

describe('letter date', () => {
  it('prefers "City, date" and "Datum:" over other dates', () => {
    assert.equal(findLetterDate('Geburtsdatum 01.02.1990\nKlagenfurt, 12.11.2026\nBetreff'), '2026-11-12');
    assert.equal(findLetterDate('Datum: 20.11.2026'), '2026-11-20');
    assert.equal(findLetterDate('Wien, am 18. November 2026'), '2026-11-18');
  });
});

describe('periods', () => {
  it('adds days, weeks and months, clamping to month end', () => {
    assert.equal(addPeriod('2026-11-18', 2, 'week'), '2026-12-02');
    assert.equal(addPeriod('2026-11-20', 14, 'day'), '2026-12-04');
    assert.equal(addPeriod('2026-01-31', 1, 'month'), '2026-02-28');
    assert.equal(addPeriod('2026-12-15', 1, 'month'), '2027-01-15');
  });
});

describe('extractDeadlines', () => {
  it('finds cued absolute dates and relative periods', () => {
    const text = 'Klagenfurt, 12.11.2026\nBitte zahlen Sie bis spätestens 10.12.2026. Einspruch ist binnen vier Wochen möglich. Termin am 01.12.2026.';
    assert.deepEqual(
      extractDeadlines(text).map((c) => [c.date, c.kind]),
      [['2026-12-10', 'absolute'], ['2026-12-10', 'relative']],
    );
  });

  it('records the basis of relative deadlines', () => {
    const [c] = extractDeadlines('Datum: 20.11.2026\ninnerhalb von 14 Tagen');
    assert.equal(c?.basis, '2026-11-20');
    assert.equal(c?.date, '2026-12-04');
  });

  it('returns nothing relative when the letter date is unknown', () => {
    assert.deepEqual(extractDeadlines('innerhalb von 14 Tagen'), []);
  });
});

describe('grounding and countdown', () => {
  it('checks model dates against the letter', () => {
    const text = 'Zahlung bis 04.12.2026';
    const candidates = extractDeadlines(text);
    assert.equal(isGroundedDate('2026-12-04', text, candidates), true);
    assert.equal(isGroundedDate('2026-12-05', text, candidates), false);
  });

  it('counts whole days', () => {
    assert.equal(daysUntil('2026-12-10', new Date(2026, 10, 25, 23, 59)), 15);
    assert.equal(daysUntil('2026-11-24', new Date(2026, 10, 25)), -1);
  });
});
