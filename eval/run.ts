/**
 * Redaction evaluation.
 *
 *   npm run eval            print the report and write eval/REPORT.md
 *   npm run eval -- --check exit 1 if a quality gate fails (used in CI)
 *
 * Measures the rule engine only, without Gemini Nano, so the numbers are a
 * lower bound for what users get in Chrome with on-device AI enabled.
 *
 * An entity counts as
 *   - protected: every character is inside a redacted span
 *   - partial:   some characters are redacted, some leak
 *   - missed:    nothing is redacted
 * Over-redaction is the share of non-personal characters that were redacted.
 *
 * The synthetic set is built by the same team that writes the detectors, so
 * it is a regression test, not an independent accuracy claim. Independent
 * letters can be added in the same JSON format:
 *   eval/external/*.json  fictional letters, e.g. written by Gemini (committed)
 *   eval/private/*.json   real letters, labelled by hand (git-ignored, never committed)
 *   { "id": "...", "text": "...", "entities": [{ "text": "...", "kind": "PERSON" }] }
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HIGH_RISK_KINDS } from '../src/core/detectors.ts';
import { redact } from '../src/core/redactor.ts';
import type { EntityKind } from '../src/core/types.ts';
import { generateLetters, type LabelledEntity, type LabelledLetter } from './generate.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const LETTER_COUNT = 400;

/** Quality gates. High-risk identifiers must never leak, even partially. */
const GATES = { highRiskProtected: 1.0, overallProtected: 0.9, overRedaction: 0.1 } as const;

interface KindStats {
  total: number;
  protected: number;
  partial: number;
  missed: number;
}

function loadExternal(): LabelledLetter[] {
  const out: LabelledLetter[] = [];
  for (const sub of ['external', 'private']) {
    const dir = join(HERE, sub);
    if (existsSync(dir)) out.push(...loadDir(dir));
  }
  return out;
}

function loadDir(dir: string): LabelledLetter[] {
  const out: LabelledLetter[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    type Raw = { id?: string; text: string; entities: Array<{ text: string; kind: EntityKind }> };
    const parsed = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Raw | Raw[];
    const items = Array.isArray(parsed) ? parsed : [parsed];
    items.forEach((raw, i) => {
      const entities: LabelledEntity[] = [];
      for (const e of raw.entities) {
        let from = 0;
        for (;;) {
          const index = raw.text.indexOf(e.text, from);
          if (index === -1) break;
          entities.push({ start: index, end: index + e.text.length, kind: e.kind, text: e.text });
          from = index + e.text.length;
        }
      }
      out.push({ id: raw.id ?? `${file}#${i}`, template: 'external', text: raw.text, entities });
    });
  }
  return out;
}

export function evaluate(letters: readonly LabelledLetter[]) {
  const byKind = new Map<EntityKind, KindStats>();
  const leaks: Array<{ letter: string; kind: EntityKind; text: string; status: 'partial' | 'missed' }> = [];
  let piiChars = 0;
  let otherChars = 0;
  let otherRedacted = 0;

  for (const letter of letters) {
    const redacted = new Uint8Array(letter.text.length);
    for (const span of redact(letter.text).applied) redacted.fill(1, span.start, span.end);

    const isPii = new Uint8Array(letter.text.length);
    for (const e of letter.entities) {
      isPii.fill(1, e.start, e.end);
      const covered = redacted.subarray(e.start, e.end).reduce((a, b) => a + b, 0);
      const length = e.end - e.start;
      const stats = byKind.get(e.kind) ?? { total: 0, protected: 0, partial: 0, missed: 0 };
      stats.total++;
      if (covered === length) stats.protected++;
      else if (covered > 0) {
        stats.partial++;
        leaks.push({ letter: letter.id, kind: e.kind, text: e.text, status: 'partial' });
      } else {
        stats.missed++;
        leaks.push({ letter: letter.id, kind: e.kind, text: e.text, status: 'missed' });
      }
      byKind.set(e.kind, stats);
    }

    for (let i = 0; i < letter.text.length; i++) {
      if (isPii[i]) piiChars++;
      else if (!/\s/.test(letter.text[i] ?? '')) {
        otherChars++;
        if (redacted[i]) otherRedacted++;
      }
    }
  }

  const sum = (pick: (s: KindStats) => number, filter: (k: EntityKind) => boolean = () => true): number =>
    [...byKind.entries()].filter(([k]) => filter(k)).reduce((a, [, s]) => a + pick(s), 0);

  const highRiskTotal = sum((s) => s.total, (k) => HIGH_RISK_KINDS.has(k));
  return {
    letters: letters.length,
    entities: sum((s) => s.total),
    byKind,
    leaks,
    piiChars,
    overallProtected: sum((s) => s.protected) / Math.max(1, sum((s) => s.total)),
    highRiskProtected: highRiskTotal === 0 ? 1 : sum((s) => s.protected, (k) => HIGH_RISK_KINDS.has(k)) / highRiskTotal,
    overRedaction: otherRedacted / Math.max(1, otherChars),
  };
}

const pct = (x: number): string => `${(x * 100).toFixed(1)} %`;

function report(result: ReturnType<typeof evaluate>, external: number): string {
  const rows = [...result.byKind.entries()]
    .sort((a, b) => Number(HIGH_RISK_KINDS.has(b[0])) - Number(HIGH_RISK_KINDS.has(a[0])) || b[1].total - a[1].total)
    .map(([kind, s]) => `| ${kind}${HIGH_RISK_KINDS.has(kind) ? ' (high-risk)' : ''} | ${s.total} | ${pct(s.protected / s.total)} | ${s.partial} | ${s.missed} |`);

  const examples = [...new Map(result.leaks.map((l) => [`${l.kind}:${l.status}`, l])).values()]
    .slice(0, 12)
    .map((l) => `- ${l.kind}, ${l.status}: \`${l.text}\` (${l.letter})`);

  return [
    '# Redaction evaluation',
    '',
    `Generated by \`npm run eval\`. ${result.letters} letters (${result.letters - external} synthetic, ${external} independent), ${result.entities} labelled personal-data items.`,
    'Rule engine only, **without Gemini Nano**: a lower bound for Chrome users with on-device AI.',
    '',
    '> The synthetic letters come from templates written alongside the detectors. Treat these numbers as a',
    '> regression test, not as real-world accuracy. Independent results come from `eval/external` and `eval/private`.',
    '',
    '| Metric | Result | Gate |',
    '|---|---|---|',
    `| High-risk items fully protected (IBAN, tax/social security no., phone, e-mail, birth date) | ${pct(result.highRiskProtected)} | ${pct(GATES.highRiskProtected)} |`,
    `| All items fully protected | ${pct(result.overallProtected)} | ≥ ${pct(GATES.overallProtected)} |`,
    `| Over-redaction (non-personal characters redacted) | ${pct(result.overRedaction)} | ≤ ${pct(GATES.overRedaction)} |`,
    '',
    '| Kind | Items | Fully protected | Partial | Missed |',
    '|---|---|---|---|---|',
    ...rows,
    '',
    '## Remaining gaps (one example per kind and status)',
    '',
    ...(examples.length ? examples : ['None.']),
    '',
    'Names in running text without any cue ("Ihre Ansprechpartnerin ist …", "Hausmeister …") are the known gap of the rule engine.',
    'In the app, Gemini Nano (on-device) and the review step cover these; neither is part of this measurement.',
    '',
  ].join('\n');
}

const external = loadExternal();
const letters = [...generateLetters(LETTER_COUNT), ...external];
const result = evaluate(letters);
const markdown = report(result, external.length);
writeFileSync(join(HERE, 'REPORT.md'), markdown);
console.log(markdown);

if (process.argv.includes('--check')) {
  const failures = [
    result.highRiskProtected < GATES.highRiskProtected && `high-risk protection ${pct(result.highRiskProtected)}`,
    result.overallProtected < GATES.overallProtected && `overall protection ${pct(result.overallProtected)}`,
    result.overRedaction > GATES.overRedaction && `over-redaction ${pct(result.overRedaction)}`,
  ].filter(Boolean);
  if (failures.length) {
    console.error(`Quality gate failed: ${failures.join(', ')}`);
    process.exit(1);
  }
  console.log('Quality gates passed.');
}
