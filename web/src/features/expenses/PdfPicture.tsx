import { useEffect, useRef } from 'react';
import { requestHeaders } from '../../api/client.ts';

// The first page of a PDF. Only the picture: the file itself opens with a click (Documents.tsx).
export function PdfPicture({ url, label, onReady, onError }: { url: string; label: string; onReady: (pages: number) => void; onError: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef({ onReady, onError });
  useEffect(() => {
    done.current = { onReady, onError };
  });

  useEffect(() => {
    const stop = new AbortController();
    void (async () => {
      try {
        const [{ drawFirstPage }, response] = await Promise.all([import('../../lib/pdf.ts'), fetch(url, { credentials: 'same-origin', headers: requestHeaders('GET'), signal: stop.signal })]);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.arrayBuffer();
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
  }, [url]);

  return <canvas ref={canvas} role="img" aria-label={label} />;
}
