/**
 * Read-aloud with the browser's speech synthesis.
 *
 * Privacy: some browsers offer cloud voices (in Chrome, voices named
 * "Google …" have `localService === false` and send text to a server).
 * BriefSafe only uses voices that run on the device; if none exists for the
 * chosen language, read-aloud is disabled for it instead of falling back.
 */

const BCP47: Readonly<Record<string, string>> = {
  en: 'en', 'de-simple': 'de', tr: 'tr', ar: 'ar', uk: 'uk', ro: 'ro', bs: 'hr',
  fa: 'fa', hi: 'hi', ml: 'ml', es: 'es', fr: 'fr',
};

/** Languages close enough to share voices when no exact match exists. */
const FALLBACK: Readonly<Record<string, readonly string[]>> = { hr: ['bs', 'sr'] };

export function speechLang(code: string): string {
  return BCP47[code] ?? 'en';
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!('speechSynthesis' in globalThis)) return Promise.resolve([]);
  const voices = speechSynthesis.getVoices();
  if (voices.length > 0) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const done = (): void => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1_500);
  });
}

export async function findLocalVoice(code: string): Promise<SpeechSynthesisVoice | null> {
  const lang = speechLang(code);
  const prefixes = [lang, ...(FALLBACK[lang] ?? [])];
  const voices = (await loadVoices()).filter((v) => v.localService);
  for (const prefix of prefixes) {
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (voice) return voice;
  }
  return null;
}

export function speak(text: string, voice: SpeechSynthesisVoice, onEnd: () => void): void {
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  utterance.addEventListener('end', onEnd);
  utterance.addEventListener('error', onEnd);
  speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in globalThis) speechSynthesis.cancel();
}
