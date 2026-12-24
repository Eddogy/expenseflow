import { useEffect, useRef } from 'react';
import { requestHeaders } from '../../api/client.ts';

// The first page of a PDF: from the server (an address) or a file that has just been chosen. Only the picture.
export function PdfPicture({ source, label, onReady, onError }: { source: string | Blob; label: string; onReady: (pages: number) => void; onError: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef({ onReady, onError });
  useEffect(() => {
    done.current = { onReady, onError };
  });

  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      try {
        const [{ drawFirstPage }, data] = await Promise.all([import('../../lib/pdf.ts'), typeof source === 'string' ? download(source, stop.signal) : source.arrayBuffer()]);
        // Drawn on its own canvas and copied: React runs an effect twice in development, and two drawings must not mix
        const drawing = document.createElement('canvas');
        const pages = await drawFirstPage(data, drawing, canvas.current?.parentElement?.clientWidth ?? 400);
        if (stop.signal.aborted || canvas.current === null) return;
        canvas.current.width = drawing.width;
        canvas.current.height = drawing.height;
        canvas.current.getContext('2d')?.drawImage(drawing, 0, 0);
        done.current.onReady(pages);
      } catch {
        if (!stop.signal.aborted) done.current.onError();
      }
    })();
    return () => stop.abort();
  }, [source]);

  return <canvas ref={canvas} role="img" aria-label={label} />;
}

async function download(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { credentials: 'same-origin', headers: requestHeaders('GET'), signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.arrayBuffer();
}
