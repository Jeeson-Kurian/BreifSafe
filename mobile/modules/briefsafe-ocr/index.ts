/**
 * On-device text recognition, as a small local Expo module:
 * Google ML Kit (Latin, bundled model) on Android, Apple Vision on iOS.
 * Both run offline; the image never leaves the phone.
 */
import { requireNativeModule } from 'expo';

interface BriefsafeOcrNative {
  /** Recognises the text in a local image (file:// or content:// URI). */
  recognize(uri: string): Promise<string>;
}

const native = requireNativeModule<BriefsafeOcrNative>('BriefsafeOcr');

export function recognizeText(uri: string): Promise<string> {
  return native.recognize(uri);
}
