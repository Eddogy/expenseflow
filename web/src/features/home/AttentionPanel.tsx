import { Link, useLocation } from 'react-router';
import type { AttentionItem } from '../../api/types.ts';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatMoney } from '../../lib/format.ts';

// ============================================================================
// AttentionPanel.tsx – „Reikia jūsų dėmesio“: konkretūs įrašai, kuriems reikia ŠIO žmogaus veiksmo, su aiškiu mygtuku.
// Ką daryti, sprendžiama pagal tai, kur įrašas veda: išlaida – „Taisyti“, tvirtinimas – „Spręsti“,
// apmokėjimas – „Apmokėti“, paskyra – „Aktyvuoti“. Sąrašą ir priežastis apskaičiuoja serveris (GET /api/v1/dashboard).
// ============================================================================

const LIMIT = 5; // pradžia turi likti trumpa – pilni sąrašai savuose puslapiuose

// Pirmiausia – pagal įrašo rūšį (rakto raidė: p – apmokėti, f – pataisyti): buhalteriui apmokėtina išlaida veda
// į išlaidos puslapį, todėl vien pagal adresą ji būtų klaidingai pavadinta „Taisyti“.
function actionFor(item: AttentionItem): string {
  if (item.key.startsWith('p')) return 'Apmokėti';
  if (item.key.startsWith('f')) return 'Taisyti';
  const to = item.to;
  if (to.startsWith('/approvals')) return 'Spręsti';
  if (to.startsWith('/payments')) return 'Apmokėti';
  if (to.startsWith('/admin')) return 'Aktyvuoti';
  return 'Taisyti';
}

export function AttentionPanel({ items }: { items: readonly AttentionItem[] }) {
  const location = useLocation(); // atidarytas įrašas žinos, kur grąžinti „← Atgal“
  return (
    <section className="home-card" aria-labelledby="home-attention">
      <div className="home-card-head">
        <h2 id="home-attention">Reikia jūsų dėmesio</h2>
        {items.length > 0 && <span className="home-card-count">{items.length}</span>}
      </div>
      {items.length === 0 ? (
        // Tuščia vieta atrodytų kaip klaida – sakome aiškiai, kad viskas gerai
        <p className="home-empty">Šiuo metu nieko nereikia – viskas sutvarkyta.</p>
      ) : (
        <ul className="attention-list">
          {items.slice(0, LIMIT).map((item) => (
            <li key={item.key} className="attention-item">
              <div className="attention-what">
                <Link to={item.to} state={cameFrom(location)} className="attention-title">
                  <span className="attention-id">{item.label}</span> {item.text}
                </Link>
                <span className="attention-why">{item.note}</span>
              </div>
              <span className="attention-amount">{item.amount === null ? '' : formatMoney(item.amount)}</span>
              <Link to={item.to} state={cameFrom(location)} className="btn btn-sm btn-quiet attention-go" tabIndex={-1} aria-hidden="true">
                {actionFor(item)} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {items.length > LIMIT && <p className="home-card-foot">Rodoma {LIMIT} seniausių iš {items.length}.</p>}
    </section>
  );
}
