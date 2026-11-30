/**
 * Build-time settings. Expo inlines `process.env.EXPO_PUBLIC_*` into the
 * bundle, so each variable must be read with its full literal name, and
 * nothing secret belongs here.
 */

export type AppCheckMode = 'debug' | 'attestation';

function readMode(value: string | undefined): AppCheckMode {
  if (value === 'debug' || value === 'attestation') return value;
  // Development builds default to the debug provider, release builds to
  // Play Integrity / App Attest.
  return __DEV__ ? 'debug' : 'attestation';
}

export const config = {
  cloudModel: process.env.EXPO_PUBLIC_CLOUD_MODEL || 'gemini-3.5-flash-lite',
  /**
   * 'debug' for development and internal test APKs: each installation creates
   * its own App Check debug token (see platform/settings.ts), which has to be
   * registered once in the Firebase console. No token is ever built into the
   * app, so a shared test APK cannot use the project's Gemini quota.
   */
  appCheckMode: readMode(process.env.EXPO_PUBLIC_APPCHECK_PROVIDER),
} as const;
