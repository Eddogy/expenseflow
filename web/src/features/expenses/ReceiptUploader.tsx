import { useMutation, useQueryClient } from '@tanstack/react-query';
import { uploadReceipt } from '../../api/files.ts';
import { Notice } from '../../components/Feedback.tsx';
import { FileDrop } from '../../components/FileDrop.tsx';
import { errorMessage } from '../../api/errors.ts';

// ============================================================================
// ReceiptUploader.tsx – dokumento (čekio, sąskaitos) pridėjimas prie išlaidos. Rodomas tik tada, kai serveris leido
// taisyti (permissions.canEdit). Naršyklė paprašo failo; tipą (JPG, PNG, PDF), dydį (iki 5 MB) ir „ne daugiau 5 failų“
// galutinai tikrina serveris – čia tik pasakome, kas leidžiama. Pavykus išlaidos duomenys atsisiunčiami iš naujo.
// ============================================================================
export function ReceiptUploader({ expenseId }: { expenseId: number }) {
  const queryClient = useQueryClient();

  const upload = useMutation({
    mutationFn: (file: File) => uploadReceipt(expenseId, file),
    onSuccess: async () => {
      // Išlaida ir sąrašai (dokumentų skaičius) pasenę – atsisiunčiami iš naujo
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['expense', expenseId] }), queryClient.invalidateQueries({ queryKey: ['expenses'] })]);
    },
  });

  return (
    // Be kortelės ir antraštės: plotas stovi „Dokumento“ skyriuje po failų sąrašu
    <div className="expense-upload">
      {upload.isError && (
        <Notice kind="danger" title="Nepavyko įkelti">
          {errorMessage(upload.error)}
        </Notice>
      )}
      <FileDrop
        id="receipt-upload"
        label="Pridėti failą"
        hint={upload.isPending ? 'Įkeliama…' : 'JPG, PNG arba PDF, iki 5 MB.'}
        disabled={upload.isPending}
        onFiles={([file]) => {
          if (file) upload.mutate(file);
        }}
      />
    </div>
  );
}
