import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDrop } from '../../components/FileDrop.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatFileSize } from '../../lib/format.ts';
import { PdfPicture } from './PdfPicture.tsx';

// Choosing the documents of a new expense. The first thing on the page: the form is then filled in while looking at the picture.
// The files wait in the browser until the expense is created. The server has the last word on their type and size.

export const MAX_FILES = 5;

const isPdf = (file: File) => file.type === 'application/pdf';

export function FilePicker({ files, onChange }: { files: readonly File[]; onChange: (files: File[]) => void }) {
  const { t } = useTranslation();
  const [shownFile, setShownFile] = useState<File | null>(null);
  const shown = files.find((f) => f === shownFile) ?? files[0];
  const hint = t('JPG, PNG or PDF, up to 5 MB each, at most {{maxFiles}} files.', { maxFiles: MAX_FILES });
  const add = (picked: File[]) => {
    onChange([...files, ...picked].slice(0, MAX_FILES));
    setShownFile(picked[0] ?? null);
  };

  if (shown === undefined) {
    return (
      <div className="slip torn slip-drop">
        <p className="slip-shop">{t('Your receipt')}</p>
        <FileDrop id="receipt-files" label={t('Start with the document')} hint={hint} multiple onFiles={add} />
        <p className="slip-center">{t('It can be added later too, but your manager cannot approve the expense without it.')}</p>
      </div>
    );
  }
  return (
    <>
      <Picture key={`${shown.name}-${shown.lastModified}-${shown.size}`} file={shown} />
      <ul className="file-list">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className={files.length > 1 && f === shown ? 'is-shown' : undefined}>
            <Icon name={isPdf(f) ? 'document' : 'photo'} className="file-list-icon" />
            <span className="file-name">
              {f.name}
              <small>{formatFileSize(f.size)}</small>
            </span>
            {f !== shown && (
              <button type="button" className="button button-small button-quiet" aria-label={t('Show "{{fileName}}"', { fileName: f.name })} onClick={() => setShownFile(f)}>
                {t('Show')}
              </button>
            )}
            <button type="button" className="button button-small button-quiet" aria-label={t('Remove {{name}}', { name: f.name })} onClick={() => onChange(files.filter((_, j) => j !== i))}>
              {t('Remove')}
            </button>
          </li>
        ))}
      </ul>
      {files.length < MAX_FILES && <FileDrop id="receipt-files" label={t('Add another file')} hint={hint} multiple onFiles={add} />}
    </>
  );
}

function Picture({ file }: { file: File }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const photo = useRef<HTMLImageElement>(null);
  const label = t('Document {{fileName}}', { fileName: file.name });

  useEffect(() => {
    if (photo.current === null) return; // a PDF is drawn by PdfPicture
    const address = URL.createObjectURL(file);
    photo.current.src = address;
    return () => URL.revokeObjectURL(address); // otherwise the photo would stay in the memory
  }, [file]);

  if (state === 'failed') {
    return (
      <div className="doc-preview is-file">
        <Icon name="document" />
        <strong>{t('The picture cannot be shown')}</strong>
        <span>{t('Check that this is the right file')}</span>
      </div>
    );
  }
  return (
    <div className={state === 'loading' ? 'doc-preview is-loading' : 'doc-preview'}>
      {isPdf(file) ? (
        <PdfPicture source={file} label={label} onReady={() => setState('ready')} onError={() => setState('failed')} />
      ) : (
        <img ref={photo} alt={label} onLoad={() => setState('ready')} onError={() => setState('failed')} />
      )}
    </div>
  );
}
