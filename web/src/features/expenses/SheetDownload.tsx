import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../../api/errors.ts';
import { downloadFile } from '../../api/files.ts';
import { Icon } from '../../components/Icon.tsx';
import { showToast } from '../../lib/toast.ts';

/** One file for the archive: the data, who decided what and when, and the documents themselves. */
export function SheetDownload({ expenseId }: { expenseId: number }) {
  const { t } = useTranslation();
  const download = useMutation({
    mutationFn: () => downloadFile(`/api/v1/expenses/${expenseId}/pdf`),
    onSuccess: () => showToast(t('{{format}} file downloaded.', { format: 'PDF' })),
    onError: (error) => showToast(t('Could not download the file: {{error}}', { error: errorMessage(error) }), 'danger'),
  });
  return (
    <p className="sheet-file">
      <button type="button" className={download.isPending ? 'button button-quiet is-busy' : 'button button-quiet'} aria-busy={download.isPending} disabled={download.isPending} onClick={() => download.mutate()}>
        <Icon name="document" />
        {t('Download as PDF')}
      </button>
    </p>
  );
}
