import type { ReactNode } from 'react';
import { receiptFileUrl } from '../../api/files.ts';
import type { DocumentType, ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { StatusIcon } from '../../components/Badges.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Icon } from '../../components/Icon.tsx';
import { formatDate, formatDateTime, formatFileSize, formatMoney } from '../../lib/format.ts';
import { categoryLabels, documentTypeLabels } from '../../lib/labels.ts';

/** Tai, ką rodo išlaidos peržiūra: tinka tiek serverio atsakymui, tiek pavyzdiniams duomenims. */
export interface ExpenseView {
  id: number;
  employeeName: string;
  vendorName: string;
  projectCode: string;
  projectName: string;
  expenseDate: string;
  category: ExpenseCategory;
  documentType: DocumentType;
  receiptNumber: string;
  amount: number;
  vatAmount: number;
  vatRate: number;
  description: string;
  participants?: string | null;
  paymentReference?: string | null;
  status: ExpenseStatus;
  createdAt: string;
  paidAt?: string | null;
  paidByName?: string | null; // kas apmokėjo (buhalteris ar direktorius)
  receipts: readonly ReceiptView[];
  approvals: readonly ApprovalView[];
}

export interface ReceiptView {
  id: number;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
}

export interface ApprovalView {
  id: number;
  approverName: string;
  decision: 'Patvirtinta' | 'Atmesta';
  comment?: string | null;
  decidedAt: string;
}

// ============================================================================
// ExpenseParts.tsx – išlaidos peržiūra, kurią rodo du puslapiai: išlaidos puslapis (P6) ir vadovo sprendimas (P9).
// Vadovas prieš spręsdamas mato TĄ PATĮ, ką darbuotojas, todėl parašyta vieną kartą.
//
// Kiekviena informacija – VIENOJE vietoje (anksčiau ta pati data ir būsena kartojosi 3 kartus: eigos juostoje,
// antspaude ir „Istorijoje“; dokumento tipas – „Duomenyse“, o failai – atskiroje kortelėje):
//   • Duomenys – suma ir išlaidos laukai;
//   • Dokumentas – tipas, numeris ir failai kartu;
//   • Eiga – viena laiko juosta: kas ir kada pateikė, patvirtino, atmetė (su komentaru), apmokėjo (su mokėjimo Nr.),
//     o dar neįvykę žingsniai – blankūs, su paaiškinimu, ko laukiama.
// Be kortelių: skyriai ant puslapio fono, atskirti plona linija – kaip naujos išlaidos formoje.
// ============================================================================

interface ExpenseOverviewProps {
  expense: ExpenseView;
  isOwn: boolean; // savo išlaida – eilutės „Darbuotojas“ nereikia
  canEdit?: boolean; // ar galima taisyti: tada rodomas „Pašalinti“ prie failo ir patarimas, ką daryti po atmetimo
  canOpenReceipts?: boolean; // ar galima atsidaryti failą (R10; administratoriui – ne)
  onDeleteReceipt?: (receiptId: number) => void;
  upload?: ReactNode; // failo pridėjimo plotas (tik kai galima taisyti)
  children?: ReactNode; // papildomas turinys po dokumentu (vadovo sprendimo komentaras)
}

export function ExpenseOverview({ expense: e, isOwn, canEdit = false, canOpenReceipts = false, onDeleteReceipt, upload, children }: ExpenseOverviewProps) {
  return (
    <div className="expense-view">
      <section className="expense-part expense-data" aria-labelledby="expense-data-title">
        <h2 id="expense-data-title">Duomenys</h2>
        {/* <dl> – „pavadinimas: reikšmė“ poros; skaitytuvas supranta, kuri reikšmė kuriam pavadinimui priklauso.
            Kiekviena pora – savo <div>, kad tinklelyje būtų viena „ląstelė“ (HTML tai leidžia). */}
        <dl className="expense-fields">
          <div className="span-2">
            <dt>Suma su PVM</dt>
            <dd className="expense-amount">
              {formatMoney(e.amount)}
              <span>
                PVM {formatMoney(e.vatAmount)} ({e.vatRate} %)
              </span>
            </dd>
          </div>
          <div>
            <dt>Data</dt>
            <dd>{formatDate(e.expenseDate)}</dd>
          </div>
          <div>
            <dt>Pardavėjas</dt>
            <dd>{e.vendorName}</dd>
          </div>
          <div>
            <dt>Projektas</dt>
            <dd>
              {e.projectCode} <span className="muted">{e.projectName}</span>
            </dd>
          </div>
          <div>
            <dt>Kategorija</dt>
            <dd>{categoryLabels[e.category]}</dd>
          </div>
          {!isOwn && (
            <div>
              <dt>Darbuotojas</dt>
              <dd>{e.employeeName}</dd>
            </div>
          )}
          <div className="span-2">
            <dt>Aprašymas</dt>
            <dd>{e.description}</dd>
          </div>
          {/* „Dalyviai ir tikslas“ – tik reprezentacijos išlaidoms (R15) */}
          {e.participants && (
            <div className="span-2">
              <dt>Dalyviai ir tikslas</dt>
              <dd>{e.participants}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className="expense-part expense-doc" aria-labelledby="expense-doc-title">
        <h2 id="expense-doc-title">Dokumentas</h2>
        <p className="expense-doc-name">
          {documentTypeLabels[e.documentType]} Nr. <span className="mono">{e.receiptNumber}</span>
        </p>
        <ReceiptFiles receipts={e.receipts} canOpen={canOpenReceipts} onDelete={canEdit ? onDeleteReceipt : undefined} />
        {upload}
      </section>

      {children && <div className="expense-part expense-extra">{children}</div>}

      <section className="expense-part expense-flow" aria-labelledby="expense-flow-title">
        <h2 id="expense-flow-title">Eiga</h2>
        <ExpenseFlow expense={e} canEdit={canEdit} />
      </section>
    </div>
  );
}

// Failai (išlaidos įrodymai). Žodis „dokumentas“, ne „čekis“: išlaidą įrodo ir sąskaita faktūra ar banko operacijos
// ekrano nuotrauka. Kode pavadinimas Receipt lieka – tai tik vidinis vardas.
function ReceiptFiles({ receipts, canOpen, onDelete }: { receipts: readonly ReceiptView[]; canOpen: boolean; onDelete?: (receiptId: number) => void }) {
  // R3: be failo patvirtinti negalima – vienas aiškus sakinys (ne du skirtingi pranešimai)
  if (receipts.length === 0) {
    return <p className="expense-doc-missing">Failo dar nėra – be jo vadovas išlaidos patvirtinti negali. Tinka čekis, sąskaita faktūra arba banko operacijos ekrano nuotrauka.</p>;
  }
  return (
    <ul className="file-list">
      {receipts.map((r) => (
        <li key={r.id}>
          <Icon name="receipt" className="file-list-icon" />
          <span className="file-name">
            {/* Failą atiduoda serveris tik turintiems teisę (R10); administratoriui nuorodos nerodome */}
            {canOpen ? (
              <a href={receiptFileUrl(r.id)} target="_blank" rel="noreferrer">
                {r.fileName}
              </a>
            ) : (
              r.fileName
            )}
            <small>
              {formatFileSize(r.fileSize)}, įkelta {formatDateTime(r.uploadedAt)}
            </small>
          </span>
          {/* Šalinti galima tik kol išlaidą galima taisyti; serveris tai patikrina dar kartą */}
          {onDelete && <ConfirmButton label="Pašalinti" question={`Pašalinti dokumentą „${r.fileName}“?`} className="btn btn-sm btn-quiet" onConfirm={() => onDelete(r.id)} />}
        </li>
      ))}
    </ul>
  );
}

// Vienas eigos įvykis. status – kuris būsenos ženklas rodomas (tas pats, kaip žymėse lentelėse); null – žingsnis dar neįvyko.
interface FlowEvent {
  key: string;
  title: string;
  status: ExpenseStatus | null;
  note: string; // kas ir kada (įvykusiam) arba ko laukiama (būsimam)
  comment: string | null; // vadovo komentaras (rodomas kaip citata)
  extra?: string; // papildoma eilutė, pvz., mokėjimo numeris
  rejected: boolean;
}

// Visa eiga: įvykę žingsniai iš duomenų + likę žingsniai iki apmokėjimo (blankūs). Gryna funkcija – be React.
function flowOf(e: ExpenseView, canEdit: boolean): FlowEvent[] {
  const events: FlowEvent[] = [{ key: 'submitted', title: 'Pateikta', status: 'Pateikta', note: `${e.employeeName}, ${formatDateTime(e.createdAt)}`, comment: null, rejected: false }];
  const decisions = [...e.approvals].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt));
  decisions.forEach((a, i) => {
    const rejected = a.decision === 'Atmesta';
    events.push({ key: `a${a.id}`, title: a.decision, status: a.decision, note: `${a.approverName}, ${formatDateTime(a.decidedAt)}`, comment: a.comment ?? null, rejected });
    // Po atmetimo sekė kitas sprendimas ARBA išlaida nebe „Atmesta“ – vadinasi, darbuotojas ją pataisė ir pateikė iš naujo
    if (rejected && (i < decisions.length - 1 || e.status !== 'Atmesta')) {
      events.push({ key: `r${a.id}`, title: 'Pataisyta ir pateikta iš naujo', status: 'Pateikta', note: e.employeeName, comment: null, rejected: false });
    }
  });
  if (e.paidAt) {
    events.push({ key: 'paid', title: 'Apmokėta', status: 'Apmoketa', note: `${e.paidByName ?? 'Buhalterija'}, ${formatDateTime(e.paidAt)}`, comment: null, extra: e.paymentReference ? `Mokėjimo Nr. ${e.paymentReference}` : undefined, rejected: false });
  }

  // Ko dar laukiama – kad būtų aišku, kur išlaida dabar ir kas toliau
  const todo = (key: string, title: string, note: string): FlowEvent => ({ key, title, status: null, note, comment: null, rejected: false });
  if (e.status === 'Pateikta') events.push(todo('t-approve', 'Patvirtinta', 'Laukia vadovo sprendimo'), todo('t-pay', 'Apmokėta', ''));
  if (e.status === 'Patvirtinta') events.push(todo('t-pay', 'Apmokėta', 'Laukia buhalterijos'));
  if (e.status === 'Atmesta') events.push(todo('t-fix', 'Pateikta iš naujo', canEdit ? 'Pataisykite ir išsaugokite – išlaida grįš vadovui' : 'Laukia darbuotojo pataisymų'));
  return events;
}

// Eiga – vertikali laiko juosta. <ol> (numeruotas sąrašas), nes eiliškumas svarbus.
function ExpenseFlow({ expense, canEdit }: { expense: ExpenseView; canEdit: boolean }) {
  return (
    <ol className="flow">
      {flowOf(expense, canEdit).map((ev) => (
        <li key={ev.key} className={ev.status === null ? 'flow-step is-todo' : ev.rejected ? 'flow-step is-rejected' : 'flow-step'}>
          {/* Ženklas – tas pats kaip būsenų žymėse; būsimas žingsnis – tuščias brūkšninis apskritimas */}
          {ev.status === null ? <span className="flow-todo" aria-hidden="true" /> : <StatusIcon status={ev.status} />}
          <div className="flow-text">
            <strong>{ev.title}</strong>
            {ev.note && <span>{ev.note}</span>}
            {ev.extra && <span className="mono">{ev.extra}</span>}
            {ev.comment && <q className="flow-comment">{ev.comment}</q>}
          </div>
        </li>
      ))}
    </ol>
  );
}
