import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deadlineGrounding, extractDeadlines } from '../src/core/deadlines.ts';
import { buildCloudPrompt } from '../src/core/explanation.ts';
import { redact } from '../src/core/redactor.ts';
import { formatReply, guessRecipientName, SIGNATURE_PLACEHOLDER } from '../src/core/reply.ts';
import { SAMPLE_LETTERS } from '../src/samples/letters.ts';
import { triageLetter } from '../src/core/triage.ts';

describe('deadline grounding', () => {
  const text = 'Musterstadt, am 18. November 2026\n\nBitte zahlen Sie binnen zwei Wochen. Einspruch bis 30.12.2026.';
  const candidates = extractDeadlines(text);

  it('marks a date written in the letter as found in the letter', () => {
    assert.equal(deadlineGrounding('2026-12-30', text, candidates), 'letter');
  });

  it('marks a date counted from a period as calculated, not found', () => {
    assert.equal(deadlineGrounding('2026-12-02', text, candidates), 'calculated');
  });

  it('marks anything else as inferred', () => {
    assert.equal(deadlineGrounding('2026-12-10', text, candidates), 'inferred');
  });
});

describe('cloud prompt states the letter date', () => {
  it('includes the parsed letter date so periods are not counted from today', () => {
    const prompt = buildCloudPrompt('Musterstadt, am 18. November 2026\nbinnen zwei Wochen', 'en', '2026-11-26');
    assert.match(prompt, /The letter is dated 2026-11-18\./);
  });

  it('says so when the letter date is unknown', () => {
    assert.match(buildCloudPrompt('binnen zwei Wochen', 'en', '2026-11-26'), /letter date could not be determined/);
  });
});

describe('reply signature', () => {
  for (const [title, expected] of [
    ['Tax office', 'Arjun Menon'],
    ['Municipality', 'Ayşe Yılmaz'],
    ['Utility company', 'Olena Kovalenko'],
  ] as const) {
    it(`guesses the recipient of the ${title} sample`, () => {
      const sample = SAMPLE_LETTERS.find((s) => s.title.startsWith(title));
      assert.ok(sample);
      const { detections } = redact(sample.text, {});
      assert.equal(guessRecipientName(sample.text, detections), expected);
    });
  }

  it('returns an empty guess without a salutation', () => {
    assert.equal(guessRecipientName('Max Muster', [{ kind: 'PERSON', start: 0, end: 10, text: 'Max Muster' }]), '');
  });

  it('fills the signature on the device and keeps the placeholder when no name is given', () => {
    const draft = { subject: 'Ratenzahlung', german: `Mit freundlichen Grüßen\n${SIGNATURE_PLACEHOLDER}`, translation: '' };
    assert.match(formatReply(draft, 'Olena Kovalenko'), /Grüßen\nOlena Kovalenko\n$/);
    assert.ok(formatReply(draft).includes(SIGNATURE_PLACEHOLDER));
  });
});

describe('deadline evidence', () => {
  it('starts and ends on word boundaries', () => {
    const text = 'Sehr geehrter Herr Menon, im Rahmen der Arbeitnehmerveranlagung bitte übermitteln Sie die Unterlagen bis spätestens 10.12.2026 über FinanzOnline oder per Post an die Adresse.';
    const [c] = extractDeadlines(text);
    assert.ok(c);
    const inner = c.evidence.replace(/^…/, '').replace(/…$/, '');
    for (const word of inner.split(' ')) assert.ok(text.includes(word), `"${word}" is not a whole word of the letter`);
    assert.ok(text.split(/\s+/).includes(inner.split(' ')[0] ?? ''), 'evidence starts mid-word');
    assert.ok(text.split(/\s+/).includes(inner.split(' ').at(-1) ?? ''), 'evidence ends mid-word');
  });
});

describe('photo-style letters (OCR output)', () => {
  // Fictional letter; the blank line after "Frau" is how OCR returns address blocks.
  const ocr = [
    'Österreichische Gesundheitskasse - Landesstelle Kärnten',
    'Kempfstraße 8 9021 Klagenfurt am Wörthersee',
    '',
    'Frau',
    '',
    'Priya Raghunathan',
    'Lakeside-Park B11/3',
    '',
    '9020 Klagenfurt am Wörthersee',
    '',
    'Klagenfurt, 19.11.2026',
    '',
    'Sehr geehrte Frau Raghunathan,',
    'wir benötigen die Rechnung der Wahlärztin Dr. Martina Steiner.',
    'Bitte reichen Sie die Unterlagen binnen 14 Tagen nach Erhalt ein.',
    'Ihr Sohn Emil ist mitversichert.',
    'Sachbearbeiter: Markus Pichler',
  ].join('\n');
  const { redactedText } = redact(ocr, {});

  for (const leaked of ['Priya', 'Raghunathan', 'Lakeside-Park', 'Martina Steiner', 'Markus Pichler']) {
    it(`removes "${leaked}"`, () => assert.ok(!redactedText.includes(leaked), redactedText));
  }

  it('redacts the child but not the capitalised noun before it', () => {
    assert.match(redactedText, /Ihr Sohn \[PERSON_\d+\] ist mitversichert/);
  });

  it('pre-fills the recipient despite the blank line', () => {
    assert.equal(guessRecipientName(ocr, redact(ocr, {}).detections), 'Priya Raghunathan');
  });

  it('does not read "Klagenfurt" as a court letter', () => {
    assert.equal(triageLetter(ocr).category, 'documents');
  });
});
