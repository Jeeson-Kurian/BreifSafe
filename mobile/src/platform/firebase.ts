/**
 * Firebase AI Logic for React Native (@react-native-firebase/ai).
 *
 * The phone only ever calls the cloud model with redacted text; the session
 * engine enforces that before `generate` is reached. Unlike the web SDK there
 * is no hybrid/on-device mode here: on-device work uses ML Kit and
 * ExecuTorch instead (see ocr.ts and privacy-model.tsx).
 *
 * App Check protects the Gemini quota: Play Integrity / App Attest in store
 * builds, the debug provider in development and internal test builds.
 */
import { getApp } from '@react-native-firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, Schema, type GenerativeModel } from '@react-native-firebase/ai';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider, type AppCheck } from '@react-native-firebase/app-check';
import { config } from '../config';
import type { CloudExplainer } from '../engine/ports';
import { installationDebugToken } from './settings';

/** Same schema as the web app (src/ai/firebase.ts); keep the two in sync. */
const explanationSchema = Schema.object({
  properties: {
    sender: Schema.string({ description: 'Sending authority or company, generic (e.g. "Tax office").' }),
    documentType: Schema.string({ description: 'Kind of letter, e.g. "Request for documents".' }),
    summary: Schema.string({ description: 'Three to five plain sentences: what this letter is and what it wants.' }),
    urgency: Schema.enumString({ enum: ['low', 'medium', 'high'] }),
    actions: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          detail: Schema.string(),
          dueDate: Schema.string({ nullable: true, description: 'YYYY-MM-DD or null' }),
        },
      }),
    }),
    deadlines: Schema.array({
      items: Schema.object({
        properties: {
          date: Schema.string({ description: 'YYYY-MM-DD' }),
          description: Schema.string(),
          consequence: Schema.string({ description: 'What happens if the deadline is missed.' }),
        },
      }),
    }),
    amounts: Schema.array({
      items: Schema.object({ properties: { amount: Schema.string(), purpose: Schema.string() } }),
    }),
    glossary: Schema.array({
      items: Schema.object({ properties: { term: Schema.string(), explanation: Schema.string() } }),
    }),
    caveats: Schema.array({ items: Schema.string() }),
  },
});

let appCheck: AppCheck | null = null;
let model: GenerativeModel | null = null;

/** initializeAppCheck must run once per app, before the first cloud call. */
function ensureAppCheck(): AppCheck {
  if (appCheck) return appCheck;
  const provider = new ReactNativeFirebaseAppCheckProvider();
  if (config.appCheckMode === 'debug') {
    const debugToken = installationDebugToken();
    provider.configure({
      android: { provider: 'debug', debugToken },
      apple: { provider: 'debug', debugToken },
    });
  } else {
    provider.configure({
      android: { provider: 'playIntegrity' },
      apple: { provider: 'appAttestWithDeviceCheckFallback' },
    });
  }
  appCheck = initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true });
  return appCheck;
}

function ensureModel(): GenerativeModel {
  if (model) return model;
  const ai = getAI(getApp(), {
    backend: new GoogleAIBackend(),
    appCheck: ensureAppCheck(),
    // One-time tokens: a token copied off the device cannot be replayed.
    useLimitedUseAppCheckTokens: true,
  });
  model = getGenerativeModel(
    ai,
    {
      model: config.cloudModel,
      generationConfig: { responseMimeType: 'application/json', responseSchema: explanationSchema, temperature: 0.2 },
    },
    // The SDK default is 180 s; a counsellor with a client should not wait that long.
    { timeout: 60_000 },
  );
  return model;
}

/** Call once at start-up so the first explanation does not wait for App Check. */
export function warmUpFirebase(): void {
  try {
    ensureAppCheck();
  } catch (error) {
    // Reported again, with a friendly message, on the first cloud call.
    console.warn('[BriefSafe] App Check setup failed:', error);
  }
}

export const cloudExplainer: CloudExplainer = {
  label: `${config.cloudModel} (Firebase AI Logic, cloud)`,
  generate: async (payload) => {
    const result = await ensureModel().generateContent(payload);
    return result.response.text();
  },
};
