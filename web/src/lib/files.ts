// Failo išsaugojimas naršyklėje; telefone per „Bendrinti“, nes iPhone <a download> JSON dažnai neišsaugo.

/** Ar jutiklinis ekranas (ten tinka „Bendrinti“ langas). */
function prefersShareSheet(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Išsaugo failą: „Bendrinti“ langas, kitaip <a download>, sename iOS – naujas langas.
 * navigator.share veikia tik iškart po paspaudimo, todėl prieš šį kvietimą negali būti „await“.
 */
export async function saveBlob(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  if (prefersShareSheet() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return;
    } catch (error) {
      // Naudotojas uždarė langą – ne klaida; kitu atveju bandome įprastą atsisiuntimą
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  // Nuoroda turi būti puslapyje, kitaip Firefox atsisiuntimo nepradeda
  document.body.append(link);
  link.click();
  link.remove();
  // Senas iOS Safari „download“ nepalaiko
  if (!('download' in link) && typeof window.open === 'function') window.open(url, '_blank');
  // Safari ir senesnis Firefox atsisiuntimą pradeda vėliau, todėl adresas atlaisvinamas ne iškart
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadJson(data: unknown, fileName: string): Promise<void> {
  return saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), fileName);
}
