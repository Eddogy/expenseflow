import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { receiptFileUrl } from '../../api/files.ts';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDateTime, formatFileSize } from '../../lib/format.ts';
import type { ExpenseDetailsDto } from '../../api/types.ts';
import { PdfPicture } from './PdfPicture.tsx';

// The documents of an expense: a picture of the chosen one, next to the data it proves, and the list of files under it.
// On the screen it is a "document" and not a "receipt", because the proof can also be an invoice. In the code it stays Receipt.

type ReceiptView = Pick<ExpenseDetailsDto['receipts'][number], 'id' | 'fileName' | 'fileSize' | 'uploadedAt'>;

const isPdf = (r: ReceiptView) => r.fileName.toLowerCase().endsWith('.pdf');

interface DocumentsProps {
  receipts: readonly ReceiptView[];
  canOpen: boolean; // the server gives a file only to those who may see it
  onDelete?: (receiptId: number) => void;
}

export function Documents({ receipts, canOpen, onDelete }: DocumentsProps) {
  const { t } = useTranslation();
  const [shownId, setShownId] = useState<number | null>(null);
  // The first one, until another is chosen or the chosen one is removed
  const shown = receipts.find((r) => r.id === shownId) ?? receipts[0];

  if (shown === undefined) {
    return (
      <p className="doc-missing">
        <strong>{t('No document yet')}</strong>
        <span>{t('Without one the manager cannot approve the expense. A receipt, an invoice or a screenshot of the bank transaction will do.')}</span>
      </p>
    );
  }
  return (
    <>
      {canOpen && <Preview key={shown.id} receipt={shown} />}
      <ul className="file-list">
        {receipts.map((r) => (
          <li key={r.id} className={receipts.length > 1 && r.id === shown.id ? 'is-shown' : undefined}>
            <Icon name={isPdf(r) ? 'document' : 'photo'} className="file-list-icon" />
            <span className="file-name">
              {canOpen ? (
                <a href={receiptFileUrl(r.id)} target="_blank" rel="noreferrer">
                  {r.fileName}
                </a>
              ) : (
                r.fileName
              )}
              <small>{t('{{fileSize}}, uploaded {{uploadedAt}}', { fileSize: formatFileSize(r.fileSize), uploadedAt: formatDateTime(r.uploadedAt) })}</small>
            </span>
            {canOpen && receipts.length > 1 && r.id !== shown.id && (
              <button type="button" className="button button-small button-quiet" aria-label={t('Show "{{fileName}}"', { fileName: r.fileName })} onClick={() => setShownId(r.id)}>
                {t('Show')}
              </button>
            )}
            {onDelete && <ConfirmButton label={t('Remove')} question={t('Remove the document "{{fileName}}"?', { fileName: r.fileName })} className="button button-small button-quiet" onConfirm={() => onDelete(r.id)} />}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The picture of a document (of a PDF – its first page); a click opens the whole file. */
function Preview({ receipt }: { receipt: ReceiptView }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [pages, setPages] = useState(1);
  const url = receiptFileUrl(receipt.id);
  const label = t('Document {{fileName}}', { fileName: receipt.fileName });

  if (state === 'failed') {
    return (
      <a className="doc-preview is-file" href={url} target="_blank" rel="noreferrer">
        <Icon name="document" />
        <strong>{t('The picture cannot be shown')}</strong>
        <span>{t('Try opening the file')}</span>
      </a>
    );
  }
  return (
    <a className={state === 'loading' ? 'doc-preview is-loading' : 'doc-preview'} href={url} target="_blank" rel="noreferrer">
      {isPdf(receipt) ? (
        <PdfPicture source={url} label={label} onReady={(count) => { setPages(count); setState('ready'); }} onError={() => setState('failed')} />
      ) : (
        <img src={url} alt={label} onLoad={() => setState('ready')} onError={() => setState('failed')} />
      )}
      {pages > 1 && <span className="doc-pages">{t('Page 1 of {{pages}}', { pages })}</span>}
    </a>
  );
}
