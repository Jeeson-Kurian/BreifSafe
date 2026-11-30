/**
 * Splits the letter into plain and redacted segments, so the review screen
 * can show the original text with every removed span marked and labelled
 * with the placeholder the cloud will see instead.
 */
import type { Detection } from '../../../src/core/types.ts';

export interface Segment {
  text: string;
  /** Set for redacted spans, e.g. "[PERSON_1]". */
  placeholder?: string;
  kind?: Detection['kind'];
  source?: Detection['source'];
}

export function highlightSegments(text: string, applied: readonly (Detection & { placeholder: string })[]): Segment[] {
  const spans = [...applied].sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let cursor = 0;
  for (const span of spans) {
    // Applied spans never overlap; skip defensively if they ever do.
    if (span.start < cursor || span.end > text.length || span.end <= span.start) continue;
    if (span.start > cursor) out.push({ text: text.slice(cursor, span.start) });
    out.push({ text: text.slice(span.start, span.end), placeholder: span.placeholder, kind: span.kind, source: span.source });
    cursor = span.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  return out;
}

/** Keys of kept spans with the text they cover, for the "kept" list. */
export function keptSpans(text: string, keep: ReadonlySet<string>): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  for (const key of keep) {
    const [start, end] = key.split(':').map(Number);
    if (start === undefined || end === undefined || !Number.isInteger(start) || !Number.isInteger(end)) continue;
    if (start < 0 || end > text.length || end <= start) continue;
    out.push({ key, text: text.slice(start, end) });
  }
  return out.sort((a, b) => Number(a.key.split(':')[0]) - Number(b.key.split(':')[0]));
}
