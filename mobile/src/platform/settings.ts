/**
 * The app's only persisted state, in its private documents folder:
 * - whether the counsellor chose to download the on-device name model;
 * - in test builds, this installation's App Check debug token.
 * No letter data is ever written to disk.
 */
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

interface Settings {
  privacyModelOptIn: boolean;
  appCheckDebugToken: string | null;
}

const DEFAULTS: Settings = { privacyModelOptIn: false, appCheckDebugToken: null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function settingsFile(): File {
  return new File(Paths.document, 'briefsafe-settings.json');
}

export function loadSettings(): Settings {
  try {
    const file = settingsFile();
    if (!file.exists) return DEFAULTS;
    const parsed: unknown = JSON.parse(file.textSync());
    if (typeof parsed !== 'object' || parsed === null) return DEFAULTS;
    const record = parsed as Record<string, unknown>;
    const token = record.appCheckDebugToken;
    return {
      privacyModelOptIn: record.privacyModelOptIn === true,
      appCheckDebugToken: typeof token === 'string' && UUID.test(token) ? token : null,
    };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings(patch: Partial<Settings>): void {
  try {
    const next = { ...loadSettings(), ...patch };
    const file = settingsFile();
    if (!file.exists) file.create();
    file.write(JSON.stringify(next));
  } catch (error) {
    console.warn('[BriefSafe] Could not save settings:', error);
  }
}

/** This installation's App Check debug token, created on first use. */
export function installationDebugToken(): string {
  const existing = loadSettings().appCheckDebugToken;
  if (existing) return existing;
  const token = randomUUID();
  saveSettings({ appCheckDebugToken: token });
  return token;
}
