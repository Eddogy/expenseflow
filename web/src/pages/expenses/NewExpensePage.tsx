import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import { uploadReceipt } from '../../api/files.ts';
import { expenseFormLookupsQuery } from '../../api/queries.ts';
import type { ExpenseFormLookups } from '../../api/types.ts';
import { ErrorNotice, Loading } from '../../components/Feedback.tsx';
import { FileDrop } from '../../components/FileDrop.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { ExpenseForm } from '../../features/expenses/ExpenseForm.tsx';
import { emptyExpenseForm, type ExpenseRequest } from '../../features/expenses/expenseFormValues.ts';
import { todayLt } from '../../lib/dates.ts';

// P5: nauja išlaida. Sąrašuose – tik aktyvūs pardavėjai ir projektai (R16); serveris patikrina visas taisykles
// (400 – laukas, 409 – dublikatas, R5b). Dokumentai įkeliami po vieną, kai išlaida jau sukurta.
export function NewExpensePage() {
  const lookups = useQuery(expenseFormLookupsQuery());
  if (lookups.isPending) return <><PageHeader title="Nauja išlaida" /><Loading /></>;
  if (lookups.isError) return <><PageHeader title="Nauja išlaida" /><ErrorNotice error={lookups.error} onRetry={() => void lookups.refetch()} /></>;
  return <NewExpenseForm lookups={lookups.data} />;
}

function NewExpenseForm({ lookups }: { lookups: ExpenseFormLookups }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = todayLt();
  // Dokumentai laukia, kol išlaida bus sukurta (reikia jos Id)
  const [files, setFiles] = useState<File[]>([]);

  const create = useMutation({
    mutationFn: async (body: ExpenseRequest) => {
      const created = await unwrap(api.POST('/api/v1/expenses', { body }));
      // Nepriimto failo atveju išlaidos neatšaukiame – pasakome, kuris failas ir kodėl
      const failed: string[] = [];
      for (const file of files) {
        try {
          await uploadReceipt(created.id, file);
        } catch (error) {
          failed.push(`${file.name}: ${errorMessage(error)}`);
        }
      }
      return { created, failed };
    },
    onSuccess: async ({ created, failed }) => {
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      // Be dokumento vadovas negalės patvirtinti (R3) – primename
      const flash =
        failed.length > 0
          ? `Išlaida #${created.id} pateikta, bet nepavyko įkelti: ${failed.join('; ')}`
          : files.length === 0
            ? `Išlaida #${created.id} pateikta. Pridėkite dokumentą – be jo vadovas negalės jos patvirtinti.`
            : `Išlaida #${created.id} pateikta vadovui.`;
      void navigate(`/expenses/${created.id}`, { state: { flash } });
    },
  });

  return (
    <>
      <PageHeader title="Nauja išlaida" subtitle="Laukai, pažymėti *, privalomi." />
      <ExpenseForm
        defaultValues={emptyExpenseForm(today)}
        vendors={lookups.vendors}
        projects={lookups.projects}
        today={today}
        hireDate={lookups.hireDate}
        originalDate={null}
        submitLabel="Pateikti"
        cancelTo="/expenses"
        onSubmit={(request) => create.mutateAsync(request)}
        note={<FilePicker files={files} onChange={setFiles} />}
      />
    </>
  );
}

const MAX_FILES = 5;

/** Dokumentų pasirinkimas (JPG, PNG, PDF iki 5 MB, ne daugiau 5). Tipą ir dydį galutinai tikrina serveris. */
function FilePicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  return (
    <div>
      <FileDrop
        id="receipt-files"
        label="Dokumentai (neprivaloma, bet be jų vadovas negalės patvirtinti)"
        hint={`JPG, PNG arba PDF, iki 5 MB; ne daugiau kaip ${MAX_FILES} failai.`}
        multiple
        onFiles={(picked) => onChange([...files, ...picked].slice(0, MAX_FILES))}
      />
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <span className="file-name">{f.name}</span>
              <button type="button" className="btn btn-sm btn-ghost" aria-label={`Pašalinti ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                Pašalinti
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
