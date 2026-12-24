import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/errors.ts';
import type { DocumentType, ExpenseCategory } from '../api/types.ts';
import { emptyExpenseForm, type ExpenseFormValues } from '../features/expenses/expenseFormValues.ts';
import { t, type TextKey } from '../i18n/index.ts';
import { amountToInput } from '../lib/format.ts';
import { showToast } from '../lib/toast.ts';

// Nobody has a Lithuanian receipt at hand, so the demonstration offers three and fills in the form from them.

/** A line of samples/to-try.json, which is written together with the pictures. */
interface Offered {
  name: 'fuel' | 'meal' | 'hotel';
  file: string;
  contentType: string;
  expenseDate: string;
  vendorId: number;
  category: ExpenseCategory;
  amount: number;
  vatRate: number;
  documentType: DocumentType;
  buyerNamed: boolean;
  receiptNumber: string;
}

const words: Record<Offered['name'], { title: TextKey; purpose: TextKey }> = {
  fuel: { title: 'Fuel receipt', purpose: 'Fuel for a trip to a client' },
  meal: { title: 'Lunch receipt', purpose: 'Lunch during a business trip' },
  hotel: { title: 'Hotel invoice', purpose: 'Hotel, two nights at a client' },
};

const folder = `${import.meta.env.BASE_URL}samples/`;

const isOffer = (value: unknown): value is Offered[] => Array.isArray(value);

async function offers(): Promise<Offered[]> {
  const list: unknown = await (await fetch(`${folder}to-try.json`)).json();
  return isOffer(list) ? list : [];
}

export default function SampleReceipts({ projectId, onPick }: { projectId: number | undefined; onPick: (file: File, values: ExpenseFormValues) => void }) {
  const { t: say } = useTranslation();
  const list = useQuery({ queryKey: ['samples'], queryFn: offers, staleTime: Infinity });
  const take = useMutation({
    mutationFn: async (offer: Offered) => new File([await (await fetch(folder + offer.file)).blob()], offer.file, { type: offer.contentType }),
    onSuccess: (file, offer) =>
      onPick(file, {
        ...emptyExpenseForm(offer.expenseDate),
        vendorId: String(offer.vendorId),
        projectId: projectId === undefined ? '' : String(projectId),
        category: offer.category,
        amount: amountToInput(offer.amount),
        vatRate: String(offer.vatRate),
        documentType: offer.documentType,
        buyerNamed: offer.buyerNamed,
        description: t(words[offer.name].purpose),
        receiptNumber: offer.receiptNumber,
      }),
    onError: (error) => showToast(errorMessage(error), 'danger'),
  });

  return (
    <div className="demo-samples">
      <p>{say('No receipt at hand? Take one of ours, and the form will be filled in:')}</p>
      {list.data?.map((offer) => (
        <button key={offer.name} type="button" className="button button-second button-small" disabled={take.isPending} onClick={() => take.mutate(offer)}>
          {say(words[offer.name].title)}
        </button>
      ))}
    </div>
  );
}
