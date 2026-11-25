import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeDetections, redact, rehydrate, residualHighRisk, spanKey } from '../src/core/redactor.ts';
import type { Detection } from '../src/core/types.ts';
import { SAMPLE_LETTERS } from '../src/samples/letters.ts';

const d = (start: number, end: number, kind: Detection['kind'], text = ''): Detection => ({ start, end, kind, text, source: 'rule' });

describe('mergeDetections', () => {
  it('merges overlapping spans and keeps the higher-risk kind', () => {
    const text = '0123456789abcdef';
    const merged = mergeDetections(text, [d(0, 6, 'REFERENCE'), d(4, 10, 'IBAN'), d(12, 14, 'PERSON')]);
    assert.deepEqual(merged.map((m) => [m.start, m.end, m.kind]), [[0, 10, 'IBAN'], [12, 14, 'PERSON']]);
  });

  it('drops a span fully contained in another', () => {
    const merged = mergeDetections('Arjun Menon', [d(0, 11, 'PERSON'), d(6, 11, 'PERSON')]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.text, 'Arjun Menon');
  });

  it('ignores invalid spans', () => {
    assert.deepEqual(mergeDetections('abc', [d(2, 1, 'PERSON'), d(0, 99, 'PERSON')]), []);
  });
});

describe('redact', () => {
  it('uses the same placeholder for the same value', () => {
    const text = 'Sehr geehrter Herr Menon, Herr Menon wird gebeten …';
    const { redactedText, mapping } = redact(text);
    assert.equal(redactedText, 'Sehr geehrter Herr [PERSON_1], Herr [PERSON_1] wird gebeten …');
    assert.deepEqual(mapping, { '[PERSON_1]': 'Menon' });
  });

  it('propagates a detected name to its other occurrences', () => {
    const text = 'Frau\nOlena Kovalenko\n\nDer Antrag von Kovalenko ist unvollständig.';
    const { redactedText } = redact(text);
    assert.ok(!redactedText.includes('Kovalenko'));
    assert.ok(!redactedText.includes('Olena'));
  });

  it('applies user-added terms and model detections', () => {
    const text = 'Ihr Sohn Lukas besucht die Volksschule Lindengasse.';
    const model: Detection = { start: 9, end: 14, kind: 'PERSON', text: 'Lukas', source: 'on-device-model' };
    const { redactedText } = redact(text, { modelDetections: [model], customTerms: ['Volksschule Lindengasse'] });
    assert.equal(redactedText, 'Ihr Sohn [PERSON_1] besucht die [CUSTOM_1].');
  });

  it('lets the user keep low-risk spans but never high-risk ones', () => {
    const text = 'Kundennummer: 4711 0815, IBAN AT61 1904 3002 3457 3201';
    const first = redact(text);
    const keep = new Set(first.detections.map(spanKey));
    const second = redact(text, { keep });
    assert.ok(second.redactedText.includes('4711 0815'), 'reference may be kept');
    assert.ok(second.redactedText.includes('[IBAN_1]'), 'IBAN can never be kept');
  });

  for (const sample of SAMPLE_LETTERS) {
    it(`leaves no high-risk data in sample "${sample.id}"`, () => {
      const { redactedText, mapping } = redact(sample.text);
      assert.deepEqual(residualHighRisk(redactedText), []);
      for (const original of Object.values(mapping)) {
        assert.ok(!redactedText.includes(original), `"${original}" leaked`);
      }
    });
  }
});

describe('rehydrate', () => {
  it('restores originals and leaves unknown placeholders untouched', () => {
    const mapping = { '[PERSON_1]': 'Ayşe Yılmaz', '[IBAN_1]': 'AT61 1904 3002 3457 3201' };
    assert.equal(
      rehydrate('Pay to [IBAN_1] for [PERSON_1]; see [REFERENCE_9].', mapping),
      'Pay to AT61 1904 3002 3457 3201 for Ayşe Yılmaz; see [REFERENCE_9].',
    );
  });

  it('is safe with "$" in original values', () => {
    assert.equal(rehydrate('[CUSTOM_1]', { '[CUSTOM_1]': '$& $1' }), '$& $1');
  });
});
