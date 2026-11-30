/**
 * On-device text recognition with Google ML Kit (Latin script, bundled model:
 * works offline, the photo never leaves the phone).
 */
import { recognizeText } from '@infinitered/react-native-mlkit-text-recognition';
import type { TextRecognizer } from '../engine/ports';

export const mlKitRecognizer: TextRecognizer = {
  label: 'ML Kit Text Recognition (on-device)',
  recognise: async (imageUri) => {
    const result = await recognizeText(imageUri);
    // ML Kit's full text keeps the lines of an address block together, which
    // is what the address rules expect. Fall back to the blocks if it is empty.
    if (result.text.trim()) return result.text;
    return result.blocks.map((b) => b.text).join('\n');
  },
};
