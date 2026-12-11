import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

// Kameros leidimo prašoma tik paspaudus „Fotografuoti“. Prieš siunčiant nuotrauka sumažinama ir perkoduojama,
// todėl dingsta ir EXIF duomenys (GPS vieta).

const MAX_SIDE = 1600;

/** Kamera neleidžiama – forma tada pasiūlo atidaryti nustatymus. */
export class CameraPermissionError extends Error {
  constructor() {
    super('Kamera neleidžiama.');
    this.name = 'CameraPermissionError';
  }
}

/** Grąžina sumažintos nuotraukos adresą telefone arba null (atsisakyta / atšaukta). */
export async function pickReceiptPhoto(source: 'camera' | 'library'): Promise<string | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    // Atsisakius leidimo forma paaiškina, kaip jį įjungti – kitaip mygtukas atrodytų „neveikiantis“.
    if (!permission.granted) throw new CameraPermissionError();
  }

  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? shrink(asset.uri, asset.width, asset.height) : null;
}

/** Ilgoji kraštinė – iki 1600 px, JPEG 85 %: failas ~0,3–0,6 MB (serverio riba – 5 MB). Perkodavimas pašalina EXIF. */
async function shrink(uri: string, width: number, height: number): Promise<string> {
  let context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    context = context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return saved.uri;
}
