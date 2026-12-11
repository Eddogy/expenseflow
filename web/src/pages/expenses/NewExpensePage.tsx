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

// ============================================================================
// NewExpensePage.tsx – „Nauja išlaida“ (P5, /expenses/new, UC1). Pateikti gali darbuotojas, vadovas ir buhalteris.
// Pardavėjų ir projektų sąrašą (tik AKTYVŪS, R16) atsiunčia serveris – GET /api/v1/lookups/expense-form; tai siauras
// sąrašas be biudžetų, nes darbuotojas viso katalogo nemato. Išsaugojus siunčiamas POST /api/v1/expenses: serveris
// pakartotinai patikrina VISAS taisykles ir atsako 201 (sėkmė), 400 (klaida prie lauko) arba 409 (dublikatas, R5b).
// Dokumentus (iki 5) galima pasirinkti jau čia: išlaida sukuriama pirma, tada failai įkeliami po vieną
// (failą priima ir tikrina serveris).
// ============================================================================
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
  // Pasirinkti dokumentai laukia, kol išlaida bus sukurta (įkėlimui reikia jos Id)
  const [files, setFiles] = useState<File[]>([]);

  // useMutation – siunčia duomenis serveriui (POST). Klaidą (ApiError) pagauna pati forma ir parodo prie laukų.
  const create = useMutation({
    mutationFn: async (body: ExpenseRequest) => {
      const created = await unwrap(api.POST('/api/v1/expenses', { body }));
      // Išlaida jau sukurta. Jei kuris nors failas nepriimamas, išlaidos neatšaukiame – pasakome, kuris ir kodėl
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
      // Išlaidų sąrašai tapo pasenę: kitą kartą juos atsisiųs iš naujo
      await queryClient.invalidateQueries({ queryKey: ['expenses'] });
      // Be dokumento vadovas išlaidos patvirtinti negalės (R3) – todėl ne „pateikta vadovui“, o priminimas, ką padaryti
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
        // Pasirinkti failai – sąrašas po plotu, kiekvieną galima pašalinti prieš pateikiant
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
