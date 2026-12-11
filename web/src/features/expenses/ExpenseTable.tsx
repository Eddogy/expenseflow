import { ClickableRow } from '../../components/ClickableRow.tsx';
import { Link, useLocation } from 'react-router';
import { SortableTh } from '../../components/SortableTh.tsx';
import { StatusBadge } from '../../components/Badges.tsx';
import { Empty } from '../../components/Feedback.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatDate, formatMoney } from '../../lib/format.ts';
import { categoryLabels } from '../../lib/labels.ts';
import type { ExpenseCategory, ExpenseStatus } from '../../api/types.ts';
import { nextSort, sortDirection, type ExpenseSort } from './filterExpenses.ts';

// ============================================================================
// ExpenseTable.tsx – išlaidų LENTELĖ. Ji nieko nežino apie filtrus ar kam priklauso išlaidos: gauna paruoštą
// sąrašą (items) ir jį nupiešia. Ją naudoja „Mano išlaidos“ ir „Mano duomenys“ („Visos išlaidos“ turi savo lentelę AllExpensesTable su daugiau stulpelių).
// Sumos lygiuojamos dešinėje, su kableliu ir €. Jei paduoti sort ir onSort, paspaudus „Data“ ar „Suma“ lentelė rikiuojama.
// ============================================================================
/** Laukai, kuriuos lentelė nupiešia (todėl ji tinka ir pilnoms, ir trumpoms sąrašo eilutėms). */
export interface ExpenseTableRow {
  id: number;
  expenseDate: string;
  vendorName: string;
  projectCode: string;
  category: ExpenseCategory;
  amount: number;
  vatAmount: number;
  receiptCount: number;
  status: ExpenseStatus;
}

interface ExpenseTableProps {
  items: readonly ExpenseTableRow[];
  empty: string;
  sort?: ExpenseSort;
  onSort?: (sort: ExpenseSort) => void;
  showStatus?: boolean; // false – kai būsena jau pasirinkta skirtuke (visose eilutėse būtų tas pats žodis)
}

export function ExpenseTable({ items, empty, sort, onSort, showStatus = true }: ExpenseTableProps) {
  // Dabartinis adresas (su filtrais): įdedamas į nuorodą, kad išlaidos puslapis žinotų, kur grąžinti (žr. lib/backTarget.ts)
  const location = useLocation();

  // Jei sąrašas tuščias – lentelės vietoje parodome paaiškinimą (tuščias vaizdas), o ne vien antraštes
  if (items.length === 0) return <Empty>{empty}</Empty>;

  return (
    // Telefone lentelė tampa kortelėmis (table-cards, site.css): kiekvienas langelis turi žymą (data-label), o mažiau svarbūs
    // stulpeliai (hide-sm) nerodomi. Platesniame ekrane – įprasta lentelė, prireikus slenkama į šoną. Klaviatūra ją pasiekia pati: kiekvienoje eilutėje yra
    // nuoroda (#numeris), todėl Tab paspaudimai nuslenka lentelę į šoną. (Jei eilutėse nuorodų nebūtų, slenkamam
    // elementui reikėtų atskiro fokuso.) role="region" + aria-label – lentelė gauna pavadinimą skaitytuvui.
    <div className="table-wrap" role="region" aria-label="Išlaidų lentelė">
      <table className="data table-cards">
        <thead>
          <tr>
            {/* scope="col" – pasako ekrano skaitytuvui, kad šis <th> yra STULPELIO antraštė */}
            <th scope="col">Nr.</th>
            {sort && onSort ? (
              <SortableTh label="Data" direction={sortDirection(sort, 'date')} onSort={() => onSort(nextSort(sort, 'date'))} />
            ) : (
              <th scope="col">Data</th>
            )}
            <th scope="col">Pardavėjas</th>
            <th scope="col" className="hide-sm">Projektas</th>
            <th scope="col" className="hide-sm">Kategorija</th>
            {sort && onSort ? (
              <SortableTh label="Suma" className="num" direction={sortDirection(sort, 'amount')} onSort={() => onSort(nextSort(sort, 'amount'))} />
            ) : (
              <th scope="col" className="num">
                Suma
              </th>
            )}
            <th scope="col" className="num hide-sm">
              PVM
            </th>
            {showStatus && <th scope="col">Būsena</th>}
          </tr>
        </thead>
        <tbody>
          {/* map – iš kiekvieno sąrašo įrašo padaro lentelės eilutę. key={e.id} – unikalus „vardas“, pagal kurį
              React atpažįsta eilutę: pasikeitus sąrašui (pvz., filtras) jis perpiešia tik tas eilutes, kurios
              pasikeitė, o ne visą lentelę. Be key React neturi kaip atskirti eilučių ir mėtytų įspėjimus. */}
          {items.map((e) => (
            <ClickableRow key={e.id} to={`/expenses/${e.id}`} state={cameFrom(location)}>
              <td data-label="Nr.">
                {/* aria-label – skaitytuvas pasako „Išlaida #71“, o ne vien „#71“ (matomas tekstas „#71“ yra jo dalis) */}
                <Link to={`/expenses/${e.id}`} state={cameFrom(location)} className="id-link" aria-label={`Išlaida #${e.id}`}>
                  #{e.id}
                </Link>
              </td>
              <td className="nowrap" data-label="Data">{formatDate(e.expenseDate)}</td>
              <td data-label="Pardavėjas">
                {e.vendorName}
                {/* Dokumentų skaičiaus stulpelio nėra (beveik visur būtų „1“) – rodome tik tada, kai dokumento TRŪKSTA */}
                {e.receiptCount === 0 && <span className="cell-sub text-danger">be dokumento</span>}
              </td>
              <td className="nowrap hide-sm">{e.projectCode}</td>
              <td className="hide-sm">{categoryLabels[e.category]}</td>
              <td className="num" data-label="Suma">{formatMoney(e.amount)}</td>
              <td className="num hide-sm">{formatMoney(e.vatAmount)}</td>
              {showStatus && (
                <td data-label="Būsena">
                  <StatusBadge status={e.status} />
                </td>
              )}
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
