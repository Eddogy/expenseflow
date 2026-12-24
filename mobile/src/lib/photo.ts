import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { t } from '@/i18n';

// Permission for the camera is asked only after tapping "Take a photo". Before sending, the photo is made smaller and encoded
// again, so its EXIF data (GPS location) disappears too.

const MAX_SIDE = 1600;

/** The camera is not allowed; the form then offers to open the settings. */
export class CameraPermissionError extends Error {
  constructor() {
    super(t('The camera is not allowed.'));
    this.name = 'CameraPermissionError';
  }
}

export type PhotoSource = 'camera' | 'library';

/** Returns the address of the smaller photo on the phone, or null (cancelled). */
export async function pickReceiptPhoto(source: PhotoSource): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    // After a refusal the form explains how to allow the camera; otherwise the button would seem broken.
    if (!permission.granted) throw new CameraPermissionError();
  }

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return shrunk(result);
}

/** A phone with little memory may close the app while the camera is open; the photo then waits here for the next start. */
export async function photoTakenBeforeRestart(): Promise<string | null> {
  const result = await ImagePicker.getPendingResultAsync();
  return result && 'canceled' in result ? shrunk(result) : null;
}

async function shrunk(result: ImagePicker.ImagePickerResult): Promise<string | null> {
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? shrink(asset.uri, asset.width, asset.height) : null;
}

/** The long side is at most 1600 px, JPEG 85%: a file of about 0.3–0.6 MB (the server's limit is 5 MB). Encoding again removes EXIF. */
async function shrink(uri: string, width: number, height: number): Promise<string> {
  let context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    context = context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}
