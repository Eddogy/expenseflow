// Teksto atpažinimas telefone (FR-14) per expo-text-extractor (ML Kit); nuotrauka niekur nesiunčiama.
// Natyvaus modulio nėra Expo Go, todėl jis įkeliamas tik prireikus – be jo laukus žmogus pildo pats.

interface TextExtractor {
  isSupported: boolean;
  extractTextFromImage: (uri: string) => Promise<string[]>;
}

/** Atpažinimo rezultatas: tekstas arba priežastis, kodėl jo nėra (kad žmogui būtų parašyta tiksliai). */
export type RecognitionResult =
  | { kind: 'text'; texts: string[] }
  | { kind: 'unavailable' } // modulio nėra (Expo Go, telefonas be Google Play paslaugų)
  | { kind: 'modelLoading' } // Google Play paslaugos dar siunčia modelį
  | { kind: 'failed'; reason: string };

let cached: TextExtractor | null | undefined;

function extractor(): TextExtractor | null {
  if (cached === undefined) {
    try {
      // require, ne import: importas viršuje būtų vykdomas iškart ir Expo Go programėlėje mestų klaidą.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const module = require('expo-text-extractor') as TextExtractor;
      cached = module.isSupported ? module : null;
    } catch {
      cached = null;
    }
  }
  return cached;
}

/** Ar šiame telefone čekio atpažinimas galimas. */
export function canRecognizeText(): boolean {
  return extractor() !== null;
}

/** ML Kit klaida „modelis dar siunčiamas“ – ją verta pakartoti po kelių sekundžių. */
const isModelLoading = (error: unknown) => /download|optional module|waiting/i.test(error instanceof Error ? error.message : String(error));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Nuotraukos tekstas (ML Kit blokai). Jei modelis dar siunčiamas – du pakartojimai po 3 s, tik tada pasiduodame. */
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
