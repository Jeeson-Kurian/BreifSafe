import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkPlaceholders, collectStrings, mapStrings, neutraliseUnknown } from '../src/core/integrity.ts';
import { buildReplyPrompt, formatReply, normaliseReply, REPLY_KINDS } from '../src/core/reply.ts';
import { buildGistPrompt, cleanGist, triageLetter } from '../src/core/triage.ts';
import { SAMPLE_LETTERS } from '../src/samples/letters.ts';

const mapping = { '[PERSON_1]': 'Ayşe Yılmaz', '[REFERENCE_1]': 'STR-2026/118420', '[POSTCODE_CITY_1]': '9020 Musterstadt' };

describe('placeholder integrity', () => {
  it('leaves exact placeholders alone', () => {
    const r = checkPlaceholders('Dear [PERSON_1], see [REFERENCE_1].', mapping);
    assert.equal(r.repairs, 0);
    assert.deepEqual(r.unknown, []);
  });

  it('repairs case, spacing and missing brackets', () => {
    const r = checkPlaceholders('[Person_1], [ PERSON 1 ], REFERENCE_1 and [postcode city 1]', mapping);
    assert.equal(r.repaired, '[PERSON_1], [PERSON_1], [REFERENCE_1] and [POSTCODE_CITY_1]');
    assert.equal(r.repairs, 4);
  });

  it('does not turn ordinary words into placeholders', () => {
    const r = checkPlaceholders('Contact person 1 at the desk.', mapping);
    assert.equal(r.repaired, 'Contact person 1 at the desk.');
  });

  it('reports invented or translated placeholders', () => {
    const r = checkPlaceholders('Estimada [PERSONA_1], ver [REFERENCE_7].', mapping);
    assert.deepEqual(r.unknown.sort(), ['[PERSONA_1]', '[REFERENCE_7]']);
    assert.equal(neutraliseUnknown(r.repaired, r.unknown), 'Estimada […], ver […].');
  });

  it('walks nested values', () => {
    const value = { a: 'x', b: [{ c: 'y' }, 'z'], n: 3 };
    assert.deepEqual(collectStrings(value), ['x', 'y', 'z']);
    assert.deepEqual(mapStrings(value, (s) => s.toUpperCase()), { a: 'X', b: [{ c: 'Y' }, 'Z'], n: 3 });
  });
});

describe('triage', () => {
  const today = new Date(2026, 10, 25);
  const byId = (id: string) => SAMPLE_LETTERS.find((s) => s.id === id)?.text ?? '';

  it('classifies the sample letters', () => {
    assert.equal(triageLetter(byId('fine-at'), today).category, 'fine');
    assert.equal(triageLetter(byId('utility-de'), today).category, 'payment');
    assert.equal(triageLetter(byId('tax-at'), today).category, 'documents');
  });

  it('marks deadlines within 14 days as high urgency', () => {
    const t = triageLetter(byId('utility-de'), today);
    assert.equal(t.nextDeadline, '2026-12-04');
    assert.equal(t.daysLeft, 9);
    assert.equal(t.urgency, 'high');
  });

  it('ignores past deadlines and defaults to information', () => {
    const t = triageLetter('Datum: 01.01.2020\nWir informieren Sie über neue Öffnungszeiten.', today);
    assert.equal(t.category, 'information');
    assert.equal(t.nextDeadline, null);
    assert.equal(t.urgency, 'low');
  });

  it('treats court matters as high urgency even without a date', () => {
    assert.equal(triageLetter('Exekutionsbewilligung des Bezirksgerichts', today).urgency, 'high');
  });

  it('builds a short gist prompt and cleans model output', () => {
    assert.ok(buildGistPrompt('x'.repeat(10_000)).length < 4_300);
    assert.equal(cleanGist('  "Pay the fine\nwithin two weeks." '), 'Pay the fine within two weeks.');
    assert.ok(cleanGist('word '.repeat(50)).endsWith('…'));
  });
});

describe('reply drafting', () => {
  it('has a prompt for every reply kind and never asks for a sender block', () => {
    for (const kind of REPLY_KINDS) {
      const prompt = buildReplyPrompt('Brief [REFERENCE_1]', kind.id, '', 'English');
      assert.ok(prompt.includes(kind.instruction));
      assert.ok(prompt.includes('[IHR NAME]'));
      assert.ok(prompt.includes('(none)'));
    }
  });

  it('normalises and formats the draft', () => {
    const draft = normaliseReply({ subject: 'Fristverlängerung', german: 'Sehr geehrte Damen und Herren,\n…', translation: 'Dear Sir or Madam' });
    assert.equal(formatReply(draft), 'Betreff: Fristverlängerung\n\nSehr geehrte Damen und Herren,\n…\n');
    assert.throws(() => normaliseReply({ subject: 'x' }));
  });
});

describe('enforceIntegrity', () => {
  it('repairs across a structured answer and collects unknowns', async () => {
    const { enforceIntegrity, integrityRetryNote } = await import('../src/core/integrity.ts');
    const result = enforceIntegrity({ summary: '[Person_1] must pay', actions: [{ title: 'Quote [REFERENCE_9]' }] }, mapping);
    assert.equal(result.value.summary, '[PERSON_1] must pay');
    assert.deepEqual(result.unknown, ['[REFERENCE_9]']);
    assert.equal(result.repairs, 1);
    assert.ok(integrityRetryNote(result.unknown, mapping).includes('[PERSON_1], [REFERENCE_1], [POSTCODE_CITY_1]'));
  });
});
