import { formatMoney } from '../../lib/format.ts';

// ============================================================================
// BudgetMeter.tsx – projekto biudžeto panaudojimas (R6): juosta + suma + procentai.
// Juostai naudojamas HTML elementas <meter> (reikšmė tarp min ir max): naršyklė pati nupiešia užpildymą, todėl NEREIKIA
// inline stiliaus „style={{ width: … }}“, kurio projekto taisyklės neleidžia. Spalva keičiasi pagal ribas
// low / high (žr. site.css, skyrius KATALOGAI): iki 50 % – žalia, 50–80 % – gintaro, virš 80 % – raudona
// (optimum={0} reiškia „geriausia – tuščia juosta“, todėl kuo pilnesnė, tuo blogiau).
// ============================================================================
export function BudgetMeter({ used, limit }: { used: number; limit: number }) {
  // Biudžeto nėra (0) – procentų skaičiuoti nėra iš ko, rodome tik sumą
  if (limit <= 0) return <span className="muted">{formatMoney(used)}</span>;
  const percent = Math.round((used / limit) * 100);
  return (
    <span className="budget">
      <meter
        aria-label="Biudžeto panaudojimas"
        min={0}
        max={limit}
        low={limit * 0.5}
        high={limit * 0.8}
        optimum={0}
        // Math.min – viršijus biudžetą juosta tiesiog pilna (reikšmė negali būti didesnė už max)
        value={Math.min(used, limit)}
      >
        {percent} %
      </meter>
      <span className={used > limit ? 'text-danger' : 'muted'}>
        {formatMoney(used)} ({percent} %)
      </span>
    </span>
  );
}
