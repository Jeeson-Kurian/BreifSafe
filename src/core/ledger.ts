/**
 * Privacy ledger: an append-only record of every processing step, where it
 * ran, and exactly what (if anything) left the device.
 *
 * The ledger is the user-facing proof of the privacy claim. It is built from
 * the same payload string that is passed to the SDK, never from a copy.
 */
import type { LedgerEntry, Route } from './types.ts';

/** SHA-256 of the UTF-8 bytes of a string, as lower-case hex. */
export type Hasher = (payload: string) => Promise<string>;

/** Web Crypto implementation (browsers, Node). React Native injects its own. */
export const sha256Hex: Hasher = async (payload) => {
  const bytes = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

export interface RecordInput {
  step: string;
  route: Route;
  model?: string;
  /** The exact payload. Required for cloud steps, ignored otherwise. */
  payload?: string;
  note?: string;
}

export class PrivacyLedger {
  readonly #entries: LedgerEntry[] = [];
  readonly #listeners = new Set<(entries: readonly LedgerEntry[]) => void>();
  readonly #hash: Hasher;
  #nextId = 1;

  constructor(options: { hash?: Hasher } = {}) {
    this.#hash = options.hash ?? sha256Hex;
  }

  get entries(): readonly LedgerEntry[] {
    return this.#entries;
  }

  async record(input: RecordInput): Promise<LedgerEntry> {
    if (input.route === 'cloud' && input.payload === undefined) {
      throw new Error('Cloud steps must record the exact payload they send.');
    }
    const isCloud = input.route === 'cloud';
    const entry: LedgerEntry = {
      id: this.#nextId++,
      at: new Date().toISOString(),
      step: input.step,
      route: input.route,
      charsSentOffDevice: isCloud ? (input.payload ?? '').length : 0,
      ...(input.model !== undefined ? { model: input.model } : {}),
      ...(isCloud && input.payload !== undefined
        ? { payloadSha256: await this.#hash(input.payload), payloadPreview: input.payload }
        : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    };
    this.#entries.push(entry);
    this.#emit();
    return entry;
  }

  /** Total characters that left the device in this session. */
  get totalCharsSent(): number {
    return this.#entries.reduce((sum, e) => sum + e.charsSentOffDevice, 0);
  }

  clear(): void {
    this.#entries.length = 0;
    this.#nextId = 1;
    this.#emit();
  }

  subscribe(listener: (entries: readonly LedgerEntry[]) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  toJson(): string {
    return JSON.stringify({ app: 'BriefSafe', exportedAt: new Date().toISOString(), entries: this.#entries }, null, 2);
  }

  #emit(): void {
    for (const listener of this.#listeners) listener(this.#entries);
  }
}
