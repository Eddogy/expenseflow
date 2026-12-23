// Saving a file in the browser; on a phone through "Share", because an iPhone often does not save JSON with <a download>.

/** Is it a touch screen (the "Share" window suits it)? */
function prefersShareSheet(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Saves a file: the "Share" window, otherwise <a download>, in an old iOS a new window.
 * navigator.share works only right after a tap, so there must be no "await" before this call.
 */
export async function saveBlob(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  if (prefersShareSheet() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return;
    } catch (error) {
      // The user closed the window: not an error. Otherwise try the usual download
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  // The link must be on the page, or Firefox does not start the download
  document.body.append(link);
  link.click();
  link.remove();
  // An old iOS Safari does not support "download"
  if (!('download' in link) && typeof window.open === 'function') window.open(url, '_blank');
  // Safari and older Firefox start the download later, so the address is not released at once
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadJson(data: unknown, fileName: string): Promise<void> {
  return saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), fileName);
}
