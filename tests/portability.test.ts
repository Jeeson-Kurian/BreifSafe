/**
 * The rule engine also runs inside the React Native app (Hermes), which lacks
 * some regex features that browsers have. These tests keep src/core portable.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fallbackClasses, toClassRanges } from '../src/core/unicode.ts';

const CORE = new URL('../src/core/', import.meta.url);

describe('portable regex features', () => {
  it('src/core uses neither the d flag nor \\p{…} outside unicode.ts', () => {
    for (const file of readdirSync(CORE)) {
      if (!file.endsWith('.ts') || file === 'unicode.ts') continue;
      const source = readFileSync(new URL(file, CORE), 'utf8');
      assert.ok(!source.includes('\\p{'), `${file} uses a Unicode property escape`);
      assert.ok(!/\.indices\b/.test(source), `${file} reads match indices`);
      assert.ok(!/'[gimsuy]*d[gimsuy]*'\)/.test(source), `${file} builds a regex with the d flag`);
      assert.ok(!/\/[gimsuy]*d[gimsuy]*[,);]/.test(source.replace(/\/\/.*$/gm, '')), `${file} has a regex literal with the d flag`);
    }
  });

  it('toClassRanges collapses consecutive code points', () => {
    assert.equal(toClassRanges([0x41, 0x42, 0x43, 0x45]), '\\u0041-\\u0043\\u0045');
    assert.equal(toClassRanges([]), '');
  });

  it('fallback letter classes match \\p{Lu} and \\p{Ll} for Latin names', () => {
    const { upper, lower } = fallbackClasses();
    const fallbackUpper = new RegExp(`^[${upper}]$`, 'u');
    const fallbackLower = new RegExp(`^[${lower}]$`, 'u');
    // Basic Latin, Latin-1 and Latin Extended-A: German, Turkish, Polish,
    // Croatian, Romanian, Hungarian and Czech names.
    for (let code = 0x41; code <= 0x17f; code++) {
      const ch = String.fromCharCode(code);
      assert.equal(fallbackUpper.test(ch), /^\p{Lu}$/u.test(ch), `upper ${ch} U+${code.toString(16)}`);
      if (code !== 0x138 && code !== 0x149) {
        // ĸ and ŉ are lower-case letters without an upper-case form.
        assert.equal(fallbackLower.test(ch), /^\p{Ll}$/u.test(ch), `lower ${ch} U+${code.toString(16)}`);
      }
    }
  });

  it('the rule engine gives identical results with the fallback classes', () => {
    const script = `
      const { generateLetters } = await import(process.argv[1] + 'eval/generate.ts');
      const { redact } = await import(process.argv[1] + 'src/core/redactor.ts');
      const { extractDeadlines } = await import(process.argv[1] + 'src/core/deadlines.ts');
      const unicode = await import(process.argv[1] + 'src/core/unicode.ts');
      const letters = generateLetters(150).map((l) => l.text);
      process.stdout.write(JSON.stringify({
        native: unicode.HAS_PROPERTY_ESCAPES,
        out: letters.map((t) => [redact(t, { customTerms: ['Ayşe', 'Łukasz'] }).redactedText, extractDeadlines(t)]),
      }));`;
    const root = new URL('../', import.meta.url).href;
    const run = (force: boolean) =>
      JSON.parse(
        execFileSync(process.execPath, ['--input-type=module', '-e', (force ? 'globalThis.BRIEFSAFE_FORCE_UNICODE_FALLBACK = true;' : '') + script, root], {
          encoding: 'utf8',
          maxBuffer: 64 * 1024 * 1024,
        }),
      ) as { native: boolean; out: unknown };
    const native = run(false);
    const fallback = run(true);
    assert.equal(native.native, true);
    assert.equal(fallback.native, false);
    assert.deepEqual(fallback.out, native.out);
  });
});
