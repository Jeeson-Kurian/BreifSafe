/**
 * Build-time configuration from Vite env variables (see .env.example).
 * The app runs without Firebase config in "local only" mode: OCR, redaction
 * and deadline detection work, the cloud explanation is disabled.
 */

export interface AppConfig {
  firebase: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket: string;
    messagingSenderId: string;
    appId: string;
  } | null;
  recaptchaSiteKey: string | null;
  appCheckDebugToken: string | true | null;
  cloudModel: string;
}

const env = import.meta.env;

function value(v: string | undefined): string {
  return (v ?? '').trim();
}

function loadFirebase(): AppConfig['firebase'] {
  const cfg = {
    apiKey: value(env.VITE_FIREBASE_API_KEY),
    authDomain: value(env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: value(env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: value(env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: value(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: value(env.VITE_FIREBASE_APP_ID),
  };
  return cfg.apiKey && cfg.projectId && cfg.appId ? cfg : null;
}

function loadDebugToken(): AppConfig['appCheckDebugToken'] {
  const raw = value(env.VITE_APPCHECK_DEBUG_TOKEN);
  if (raw) return raw;
  // In `vite dev` without an explicit token, let the SDK print one to the console.
  return env.DEV ? true : null;
}

export const config: AppConfig = {
  firebase: loadFirebase(),
  recaptchaSiteKey: value(env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY) || null,
  appCheckDebugToken: loadDebugToken(),
  cloudModel: value(env.VITE_CLOUD_MODEL) || 'gemini-3.5-flash-lite',
};
