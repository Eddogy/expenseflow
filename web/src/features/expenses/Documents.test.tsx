// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Documents } from './Documents.tsx';

// jsdom cannot draw a PDF, so only the choice "a picture or a PDF" is checked here
vi.mock('./PdfPicture.tsx', () => ({ PdfPicture: ({ label }: { label: string }) => <canvas role="img" aria-label={label} /> }));

const photo = { id: 1, fileName: 'fuel.jpg', fileSize: 120_000, uploadedAt: '2026-12-01T10:00:00Z' };
const invoice = { id: 2, fileName: 'invoice.PDF', fileSize: 80_000, uploadedAt: '2026-12-02T10:00:00Z' };

describe('Documents', () => {
  it('shows a photo as a picture and a PDF as its first page', () => {
    render(<Documents receipts={[photo, invoice]} canOpen />);
    expect(screen.getByRole('img', { name: 'Document fuel.jpg' }).tagName).toBe('IMG');

    fireEvent.click(screen.getByRole('button', { name: 'Show "invoice.PDF"' }));
    expect(screen.getByRole('img', { name: 'Document invoice.PDF' }).tagName).toBe('CANVAS');
    expect(screen.queryByRole('img', { name: 'Document fuel.jpg' })).toBeNull(); // one at a time
  });

  it('shows no picture and no link to a person who may not open the file', () => {
    render(<Documents receipts={[photo]} canOpen={false} />);
    expect(screen.getByText('fuel.jpg')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('offers to open the file when its picture cannot be shown', () => {
    render(<Documents receipts={[photo]} canOpen />);
    fireEvent.error(screen.getByRole('img', { name: 'Document fuel.jpg' }));
    expect(screen.getByText('The picture cannot be shown')).toBeTruthy();
  });

  it('says why a document is needed when there is none', () => {
    render(<Documents receipts={[]} canOpen />);
    expect(screen.getByText(/Without one the manager cannot approve/)).toBeTruthy();
  });

  it('moves to the next document when the shown one is removed', () => {
    const { rerender } = render(<Documents receipts={[photo, invoice]} canOpen />);
    rerender(<Documents receipts={[invoice]} canOpen />);
    expect(screen.getByRole('img', { name: 'Document invoice.PDF' })).toBeTruthy();
  });
});
