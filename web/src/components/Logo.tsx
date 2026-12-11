import { useId } from 'react';

// ============================================================================
// Logo.tsx – ExpenseFlow logotipas: ryškios mėtinės → žalios spalvos perėjimo (gradiento) plytelė su baltu ČEKIU,
// kuriame iškirpta raidė E ir matomas brūkšninis kodas. Pavadinimas rašomas šalia kaip tekstas (Expense + Flow).
//
// Kodėl toks ženklas: ExpenseFlow – išlaidų sistema, todėl pagrindinis simbolis – čekis (dantyti kraštai,
// brūkšninis kodas); raidė E (Expense) iškirpta pačiame čekyje – „neigiama erdvė“: pro ją matosi plytelė.
// Gradientas – nuo mygtukų mėtinės iki tamsiai žalios: ženklas gyvas, bet baltas čekis ant jo aiškiai matosi
// (be balto blizgesio ir per šviesaus viršaus, kurie čekį „ištirpdydavo“).
//
// Animacija (tik meniu juostoje, site.css): kartą per ~14 s E apatinė juosta susitraukia – E virsta F (Flow),
// ir vėl išsitiesia – F virsta E (Expense). Todėl apatinė juosta piešiama atskirai: tai plytelės spalvos
// stačiakampis ant čekio, atrodantis kaip skylė; jį galima siaurinti (transform), o tikros skylės – ne.
// ============================================================================

// SVG kelio komandos: M x y – eiti į tašką; L – tiesi linija; H/V – horizontali/vertikali linija; h/v – tas pats,
// bet atstumas nuo dabartinio taško; Z – uždaryti figūrą. Koordinatės – 64×64 tinklelyje (viewBox).

// 1) Čekio kontūras: viršuje ir apačioje „dantukai“ (kaip nuplėštas čekis), šonai tiesūs
const receiptOutline =
  'M14 11L17 7L20 11L23 7L26 11L29 7L32 11L35 7L38 11L41 7L44 11L47 7L50 11' + // viršus, iš kairės į dešinę
  'V53L47 57L44 53L41 57L38 53L35 57L32 53L29 57L26 53L23 57L20 53L17 57L14 53Z'; // apačia, iš dešinės į kairę

// 2) Raidės F dalis (stulpelis, viršutinė ir vidurinė juostos) – tikra skylė čekyje.
//    E = ši F + apatinė juosta (žr. 4).
const letterF = 'M21 15H42V21H27V24H37V30H27V39H21Z';

// 3) Brūkšninis kodas: septynios vertikalios juostelės skirtingo storio
const barcode =
  'M21 44h2v7h-2z M24 44h1v7h-1z M26 44h3v7h-3z M31 44h1v7h-1z M33 44h2v7h-2z M37 44h1v7h-1z M39 44h3v7h-3z';

// withText – pagal nutylėjimą true: rodomas ir pavadinimas. Tik ženklas: <Logo withText={false} />
export function Logo({ withText = true }: { withText?: boolean }) {
  // Unikalūs gradientų vardai: logotipas puslapyje gali būti kelis kartus, o SVG id turi nesikartoti
  const id = useId();
  const fill = `${id}-fill`;
  return (
    <span className="logo">
      {/* aria-hidden – ženklas dekoratyvus (šalia yra pavadinimas), ekrano skaitykla jo „neskaito“ */}
      <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          {/* userSpaceOnUse – gradientas skaičiuojamas visos plytelės koordinatėmis, todėl apatinė E juosta (4)
              gauna lygiai tą pačią spalvą, kokia toje vietoje yra plytelėje, ir atrodo kaip skylė */}
          <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="64" y2="64">
            <stop offset="0" stopColor="#3ddc97" />
            <stop offset="0.5" stopColor="#1aae72" />
            <stop offset="1" stopColor="#0b7f56" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${fill})`} />
        {/* Baltas čekis. fillRule="evenodd": F ir brūkšninio kodo vietoje – tikros skylės, pro kurias matosi plytelė */}
        <path className="logo-paper" fillRule="evenodd" d={`${receiptOutline} ${letterF} ${barcode}`} />
        {/* 4) Apatinė E juosta – plytelės spalvos stačiakampis (ne skylė), kad jį būtų galima animuoti */}
        <rect className="logo-e-foot" x="27" y="33" width="15" height="6" fill={`url(#${fill})`} />
      </svg>
      {withText && (
        <span className="logo-text">
          Expense<b>Flow</b>
        </span>
      )}
    </span>
  );
}
