// Text recognition on the phone through expo-text-extractor (ML Kit); the photo is not sent anywhere.
// Expo Go does not have the native module, so it is loaded only when needed; without it the person fills in the fields.

interface TextExtractor {
  isSupported: boolean;
  extractTextFromImage: (uri: string) => Promise<string[]>;
}

/** The recognition result: the text, or the reason why there is none (so that the message can be exact). */
export type RecognitionResult =
  | { kind: 'text'; texts: string[] }
  | { kind: 'unavailable' } // the module is missing (Expo Go, a phone without Google Play services)
  | { kind: 'modelLoading' } // Google Play services are still downloading the model
  | { kind: 'failed'; reason: string };

let cached: TextExtractor | null | undefined;

function extractor(): TextExtractor | null {
  if (cached === undefined) {
    try {
      // require, not import: an import at the top would run at once and throw in Expo Go.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const module = require('expo-text-extractor') as TextExtractor;
      cached = module.isSupported ? module : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

/** Can this phone recognise receipts? */
export function canRecognizeText(): boolean {
  return extractor() !== null;
}

/** The ML Kit error "the model is still downloading": worth trying again in a few seconds. */
const isModelLoading = (error: unknown) => /download|optional module|waiting/i.test(error instanceof Error ? error.message : String(error));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The text of the photo (ML Kit blocks). While the model is downloading, two more tries 3 s apart, and only then we give up. */
export async function recognizeText(uri: string): Promise<RecognitionResult> {
  const ml = extractor();
  if (!ml) return { kind: 'unavailable' };
  for (let attempt = 0; ; attempt++) {
    try {
      return { kind: 'text', texts: await ml.extractTextFromImage(uri) };
    } catch (error) {
      if (!isModelLoading(error)) return { kind: 'failed', reason: error instanceof Error ? error.message : String(error) };
      if (attempt >= 2) return { kind: 'modelLoading' };
      await wait(3000);
    }
  }
}
