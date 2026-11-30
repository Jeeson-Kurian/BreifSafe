/**
 * Getting a photo of the letter, and getting rid of it again.
 *
 * The camera result is written to this app's cache, not to the gallery.
 * Once ML Kit has read it, the copy is deleted: the session keeps only text.
 */
import { File, Paths } from 'expo-file-system';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync, type ImagePickerOptions } from 'expo-image-picker';

export type PhotoResult = { kind: 'photo'; uri: string } | { kind: 'cancelled' } | { kind: 'denied' };

const OPTIONS: ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 1,
  // No EXIF (location, device) in what the app keeps; ML Kit needs only pixels.
  exif: false,
  allowsEditing: false,
};

export async function takePhoto(): Promise<PhotoResult> {
  const permission = await requestCameraPermissionsAsync();
  if (!permission.granted) return { kind: 'denied' };
  const result = await launchCameraAsync(OPTIONS);
  const uri = result.canceled ? undefined : result.assets[0]?.uri;
  return uri ? { kind: 'photo', uri } : { kind: 'cancelled' };
}

/** Android 13+ and iOS use the system photo picker: no storage permission needed. */
export async function choosePhoto(): Promise<PhotoResult> {
  const result = await launchImageLibraryAsync(OPTIONS);
  const uri = result.canceled ? undefined : result.assets[0]?.uri;
  return uri ? { kind: 'photo', uri } : { kind: 'cancelled' };
}

/**
 * Deletes the app's own temporary copy of a photo. Only files inside this
 * app's cache are touched, never a photo in the user's gallery. Never throws.
 */
export function deletePhoto(uri: string): void {
  try {
    if (!uri.startsWith(Paths.cache.uri)) return;
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (error) {
    console.warn('[BriefSafe] Could not delete the temporary photo:', error);
  }
}
