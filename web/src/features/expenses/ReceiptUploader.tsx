import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { uploadReceipt } from '../../api/files.ts';
import { Notice } from '../../components/Feedback.tsx';
import { FileDrop } from '../../components/FileDrop.tsx';
import { errorMessage } from '../../api/errors.ts';

// Adding a document (when permissions.canEdit allows it); the server has the last word on type, size and count.
export function ReceiptUploader({ expenseId }: { expenseId: number }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const upload = useMutation({
    mutationFn: (file: File) => uploadReceipt(expenseId, file),
    onSuccess: async () => {
      // The expense and the lists (number of documents) are out of date, so load them again
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);
    },
  });

  return (
    // No card and no title: the area is in the "Document" section under the list of files
    <div className="expense-upload">
      {upload.isError && (
        <Notice kind="danger" title={t('Upload failed')}>
          {errorMessage(upload.error)}
        </Notice>
      )}
      <FileDrop
        id="receipt-upload"
        label={t('Add a file')}
        hint={upload.isPending ? t('Loading…') : t('JPG, PNG or PDF, up to 5 MB.')}
        disabled={upload.isPending}
        onFiles={([file]) => {
          if (file) upload.mutate(file);
        }}
      />
    </div>
  );
}
