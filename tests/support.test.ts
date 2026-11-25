import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCloudPrompt,
  chunkText,
  entitiesToDetections,
  MAX_CLOUD_CHARS,
  normaliseExplanation,
} from '../src/core/explanation.ts';
import { buildIcs, escapeIcsText, foldLine } from '../src/core/ics.ts';
import { extractJson } from '../src/core/json.ts';
import { PrivacyLedger, sha256Hex } from '../src/core/ledger.ts';

describe('extractJson', () => {
  it('parses plain, fenced and prefixed JSON', () => {
    assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
    assert.deepEqual(extractJson('```json\n{"a":[1,2]}\n```'), { a: [1, 2] });
    assert.deepEqual(extractJson('Here you go: {"t":"a } b"} thanks'), { t: 'a } b' });
  });

  it('throws when there is no JSON', () => {
    assert.throws(() => extractJson('no json here'), SyntaxError);
  });
});

describe('model output handling', () => {
  it('keeps only entities that literally occur in the text', () => {
    const text = 'Herr Menon und Herr Menon';
    const parsed = { entities: [{ text: 'Menon', type: 'PERSON' }, { text: 'Invented', type: 'PERSON' }, { text: 'x', type: 'BOGUS' }] };
    const found = entitiesToDetections(text, parsed);
    assert.deepEqual(found.map((d) => [d.start, d.kind]), [[5, 'PERSON'], [20, 'PERSON']]);
    assert.ok(found.every((d) => d.source === 'on-device-model'));
  });

  it('normalises explanations and drops malformed items', () => {
    const result = normaliseExplanation({
      summary: ' You must send documents. ',
      urgency: 'HIGH',
      actions: [{ title: 'Send receipts', detail: 'Via FinanzOnline', dueDate: '2026-12-10' }, { title: '' }],
      deadlines: [{ date: '10.12.2026', description: 'bad format' }, { date: '2026-12-10', description: 'Upload' }],
      glossary: [{ term: 'Ergänzungsersuchen', explanation: 'Request for more information' }],
    });
    assert.equal(result.summary, 'You must send documents.');
    assert.equal(result.urgency, 'high');
    assert.equal(result.actions.length, 1);
    assert.deepEqual(result.deadlines.map((d) => d.date), ['2026-12-10']);
    assert.equal(result.sender, 'Unknown sender');
  });

  it('rejects output without a summary', () => {
    assert.throws(() => normaliseExplanation({ actions: [] }));
  });

  it('caps the cloud prompt and states the placeholder contract', () => {
    const prompt = buildCloudPrompt('x'.repeat(MAX_CLOUD_CHARS + 500), 'en', '2026-11-25');
    assert.ok(prompt.includes('Never guess or invent what a placeholder stands for.'));
    assert.ok(prompt.length < MAX_CLOUD_CHARS + 3_000);
  });

  it('chunks on paragraph boundaries', () => {
    const chunks = chunkText('a'.repeat(1_000) + '\n\n' + 'b'.repeat(1_000) + '\n\n' + 'c'.repeat(1_000), 2_100);
    assert.deepEqual(chunks.map((c) => c.length), [2_002, 1_000]);
  });
});

describe('calendar export', () => {
  it('escapes text and builds all-day events with a reminder', () => {
    assert.equal(escapeIcsText('a;b,c\\d\ne'), 'a\\;b\\,c\\\\d\\ne');
    const ics = buildIcs([{ date: '2026-12-10', title: 'Send documents', description: 'Finanzamt' }], new Date('2026-11-25T10:00:00Z'));
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
    assert.ok(ics.includes('DTSTART;VALUE=DATE:20261210'));
    assert.ok(ics.includes('DTEND;VALUE=DATE:20261211'));
    assert.ok(ics.includes('TRIGGER:-P3D'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  });

  it('folds long lines at 75 octets without splitting characters', () => {
    const folded = foldLine('DESCRIPTION:' + 'ä'.repeat(80));
    for (const line of folded.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
    assert.equal(folded.replace(/\r\n /g, ''), 'DESCRIPTION:' + 'ä'.repeat(80));
  });
});

describe('PrivacyLedger', () => {
  it('counts only cloud payloads and hashes them', async () => {
    const ledger = new PrivacyLedger();
    await ledger.record({ step: 'OCR', route: 'local' });
    await ledger.record({ step: 'Names', route: 'on-device' });
    const cloud = await ledger.record({ step: 'Explain', route: 'cloud', payload: 'redacted text' });
    assert.equal(ledger.totalCharsSent, 'redacted text'.length);
    assert.equal(cloud.payloadSha256, await sha256Hex('redacted text'));
    assert.equal(ledger.entries[0]?.charsSentOffDevice, 0);
  });

  it('refuses cloud entries without a payload', async () => {
    await assert.rejects(new PrivacyLedger().record({ step: 'Explain', route: 'cloud' }));
  });

  it('notifies subscribers', async () => {
    const ledger = new PrivacyLedger();
    let calls = 0;
    const unsubscribe = ledger.subscribe(() => calls++);
    await ledger.record({ step: 'a', route: 'local' });
    unsubscribe();
    await ledger.record({ step: 'b', route: 'local' });
    assert.equal(calls, 1);
  });
});
