/**
 * On-device text recognition: Google ML Kit on Android (bundled Latin model),
 * Apple Vision on iOS. Both work offline; the photo never leaves the phone.
 * The native side is the local module in modules/briefsafe-ocr.
 */
import { Platform } from 'react-native';
import { recognizeText } from '../../modules/briefsafe-ocr';
import type { TextRecognizer } from '../engine/ports';

export const deviceRecognizer: TextRecognizer = {
  label: Platform.OS === 'ios' ? 'Apple Vision text recognition (on-device)' : 'ML Kit text recognition (on-device)',
  recognise: (imageUri) => recognizeText(imageUri),
};
