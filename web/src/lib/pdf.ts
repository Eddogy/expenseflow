import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

// Draws a PDF as a picture. Loaded only when there is a PDF to show, because the library is large (see PdfPicture).
// It never runs scripts written inside a PDF, so a document from outside is safe to look at.

/** Draws the first page to the width of the canvas; returns the number of pages. */
export async function drawFirstPage(data: ArrayBuffer, canvas: HTMLCanvasElement, width: number): Promise<number> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker(); // reading happens in another thread, so the page does not freeze
  const loading = getDocument({ data, useWasm: false, enableXfa: false });
  try {
    const pdf = await loading.promise;
    const page = await pdf.getPage(1);
    const sharpness = Math.min(window.devicePixelRatio, 2); // a retina screen needs more dots, but not four times more
    const viewport = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * sharpness });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return pdf.numPages;
  } finally {
    await loading.destroy();
  }
}
