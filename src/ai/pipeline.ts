/**
 * The BriefSafe processing pipeline. Every step that touches the letter is
 * recorded in the privacy ledger with where it ran.
 *
 *   1. read      photo -> text                       local / on-device
 *   2. detect    rules + Gemini Nano entity hints    local / on-device
 *   3. redact    placeholders, send gate             local
 *   4. explain   redacted text -> explanation        cloud (online) / on-device (offline)
 *   5. rehydrate placeholders -> original values     local
 */
import {
  buildCloudPrompt,
  buildEntityPrompt,
  buildOnDeviceExplainPrompt,
  chunkText,
  entitiesToDetections,
  normaliseExplanation,
  rehydrateExplanation,
} from '../core/explanation.ts';
import { extractJson } from '../core/json.ts';
import type { PrivacyLedger } from '../core/ledger.ts';
import { redact, residualHighRisk, type RedactOptions } from '../core/redactor.ts';
import type { Detection, LetterExplanation, RedactionResult } from '../core/types.ts';
import { getModels } from './firebase.ts';
import { recogniseText, type OcrEngine } from './ocr.ts';

export class SendGateError extends Error {
  readonly residual: Detection[];
  constructor(residual: Detection[]) {
    super(`Blocked: ${residual.length} high-risk item(s) would have left the device.`);
    this.name = 'SendGateError';
    this.residual = residual;
  }
}

export async function readLetter(file: Blob, engine: OcrEngine, ledger: PrivacyLedger, onProgress?: (f: number) => void): Promise<string> {
  const text = await recogniseText(file, engine, onProgress);
  await ledger.record({
    step: 'Read photo',
    route: engine === 'nano' ? 'on-device' : 'local',
    ...(engine === 'nano' ? { model: 'Gemini Nano (ONLY_ON_DEVICE)' } : { model: 'Tesseract.js (WASM)' }),
    note: `${text.length} characters recognised. Image re-encoded without metadata.`,
  });
  return text;
}

/** Asks Gemini Nano for names/addresses the rules may have missed. */
export async function detectWithDeviceModel(text: string, ledger: PrivacyLedger): Promise<Detection[]> {
  const { onDeviceEntities } = getModels();
  const detections: Detection[] = [];
  const chunks = chunkText(text);
  for (const chunk of chunks) {
    const result = await onDeviceEntities.generateContent(buildEntityPrompt(chunk));
    try {
      detections.push(...entitiesToDetections(text, extractJson(result.response.text())));
    } catch {
      // A malformed answer for one chunk must not block redaction; rules still apply.
    }
  }
  await ledger.record({
    step: 'Find names (AI)',
    route: 'on-device',
    model: 'Gemini Nano (ONLY_ON_DEVICE)',
    note: `${chunks.length} chunk(s), ${detections.length} hint(s) verified against the text.`,
  });
  return detections;
}

export async function buildRedaction(text: string, options: RedactOptions, ledger: PrivacyLedger): Promise<RedactionResult & { detections: Detection[] }> {
  const result = redact(text, options);
  await ledger.record({
    step: 'Redact',
    route: 'local',
    note: `${result.applied.length} span(s) replaced by ${Object.keys(result.mapping).length} placeholder(s).`,
  });
  return result;
}

export type ExplainRoute = 'cloud' | 'on-device';

export interface ExplainResult {
  route: ExplainRoute;
  explanation: LetterExplanation;
}

export async function explainLetter(
  redaction: RedactionResult,
  languageCode: string,
  ledger: PrivacyLedger,
  options: { forceOffline: boolean },
): Promise<ExplainResult> {
  const residual = residualHighRisk(redaction.redactedText);
  if (residual.length > 0) throw new SendGateError(residual);

  const models = getModels();
  const today = new Date().toISOString().slice(0, 10);
  const offline = options.forceOffline || !navigator.onLine;

  if (!offline) {
    const payload = buildCloudPrompt(redaction.redactedText, languageCode, today);
    // Recorded before the call: the ledger reflects what was sent even if the request fails.
    await ledger.record({ step: 'Explain', route: 'cloud', model: `${models.cloudModelName} (ONLY_IN_CLOUD)`, payload });
    const result = await models.cloud.generateContent(payload);
    const explanation = normaliseExplanation(extractJson(result.response.text()));
    return { route: 'cloud', explanation: rehydrateExplanation(explanation, redaction.mapping) };
  }

  const result = await models.onDevice.generateContent(buildOnDeviceExplainPrompt(redaction.redactedText));
  await ledger.record({
    step: 'Explain (offline)',
    route: 'on-device',
    model: 'Gemini Nano (ONLY_ON_DEVICE)',
    note: 'No network: short English summary generated on this device.',
  });
  const explanation = normaliseExplanation(extractJson(result.response.text()));
  return { route: 'on-device', explanation: rehydrateExplanation(explanation, redaction.mapping) };
}
