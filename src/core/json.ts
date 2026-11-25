/**
 * Tolerant JSON extraction for model output.
 *
 * Cloud calls use a response schema, but the on-device model sometimes wraps
 * JSON in code fences or adds a sentence before it. We take the first balanced
 * object or array and parse that.
 */

export function extractJson(raw: string): unknown {
  const text = raw.replace(/^﻿/, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    // fall through to the scanner
  }

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // fall through
    }
  }

  const start = text.search(/[[{]/);
  if (start === -1) throw new SyntaxError('No JSON value found in model output');

  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
  }
  throw new SyntaxError('Unbalanced JSON in model output');
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
