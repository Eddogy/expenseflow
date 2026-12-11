import type { ReactNode } from 'react';

// ============================================================================
// Icon.tsx – vienas komponentas visoms ikonoms:  <Icon name="plus" />
//
// SVG (Scalable Vector Graphics) – piešinys, aprašytas komandomis (linijomis ir kreivėmis), o ne
// pikseliais, todėl vienodai ryškus bet kokio dydžio ekrane. Ikonas piešiame patys (be bibliotekos),
// nes tai mažiau priklausomybių, o spalvą ir dydį valdo tik site.css:
//   • spalva – „currentColor“: ikona imasi šalia esančio teksto spalvos;
//   • dydis – CSS klasė .icon (1,15 × šrifto dydžio).
// Visos ikonos dekoratyvios (aria-hidden): šalia visada yra tekstas, todėl ekrano skaityklei jų nereikia.
// ============================================================================

// „paths“ – žodynas: ikonos pavadinimas → jos SVG formos. Viewbox 24×24 – piešimo tinklelis,
// kuriame komandos (M – eiti į tašką, L/H/V – linija, a/A – lanko dalis, Z – uždaryti figūrą)
// nurodo koordinates. Jų mintinai mokėti nereikia – tai nukopijuoti paruošti piešiniai.
// Tik tos ikonos, kurių reikia; naują pridedame čia viena eilute.
// Nauja ikona = nauja eilutė šiame sąraše, to paties lygio kaip kitos (ne <> viduje!).
const paths = {
  plus: <path d="M12 5v14M5 12h14" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  receipt: (
    <>
      <path d="M5 2v20l2.3-1.5L9.7 22l2.3-1.5 2.3 1.5 2.4-1.5L19 22V2l-2.3 1.5L14.3 2 12 3.5 9.7 2 7.3 3.5Z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </>
  ),
  approve: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </>
  ),
  user: (
    <>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </>
  ),
  close: <path d="M18 6 6 18M6 6l12 12" />,
  // Pieštukas: įrašyti ar taisyti ranka
  pen: <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4" />,
  // Atsijungti: durys ir rodyklė į išorę
  logout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />,
  // Įspėjimas: trikampis su šauktuku (naudoja WarningList ir Notice)
  alert: (
    <>
      <path d="M12 3.6 2.9 19.4a1 1 0 0 0 .9 1.5h16.4a1 1 0 0 0 .9-1.5Z" />
      <path d="M12 10v4M12 17.3v.1" />
    </>
  ),
  // Varpelis – „Reikia jūsų dėmesio“ meniu juostoje
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
    </>
  ),
  // ☰ – „hamburgeris“: atidaro meniu telefone
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  // Saulė ir mėnulis – temos jungiklis
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4l16 16" />
    </>
  ),
  // Rodyklė žemyn – ieškomas sąrašas (Combobox)
  chevronDown: <path d="m6 9 6 6 6-6" />,
  // Kalendorius – datos laukas
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  // Meniu punktų ikonos (rodomos tik ištraukiamame meniu telefone)
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  chart: (
    <>
      <path d="M3 3v18h18" />
      <path d="M8 17v-4M13 17V8M18 17v-7" />
    </>
  ),
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M3 15h18M9 10v10" />
    </>
  ),
  wallet: (
    <>
      <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v3" />
      <path d="M3 5v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" />
      <path d="M21 12h-4a2 2 0 0 0 0 4h4Z" />
    </>
  ),
  report: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </>
  ),
  store: (
    <>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18M16 10a4 4 0 0 1-8 0" />
    </>
  ),
  folder: <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />,
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />
    </>
  ),
  shield: (
    <>
      <path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3.5 2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

// IconName = vienas iš aukščiau išvardytų pavadinimų; <Icon name="bandymas" /> TypeScript atmes dar prieš paleidžiant.
export type IconName = keyof typeof paths;

// name – kurią ikoną rodyti (privaloma); className – papildoma CSS klasė (neprivaloma, žymi „?“).
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      // Visada klasė „icon“ (dydis), o jei paduota className – pridedama po jos
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24" // piešimo tinklelis 24×24, mastelis – pagal .icon dydį
      fill="none" // vidaus neužpildome – ikona tik kontūras
      stroke="currentColor" // kontūro spalva = šalia esančio teksto spalva
      strokeWidth="1.8" // linijos storis
      strokeLinecap="round" // suapvalinti linijos galai
      strokeLinejoin="round" // suapvalinti kampai
      aria-hidden="true" // ekrano skaitykla ikonos „neskaito“ (šalia yra tekstas)
      focusable="false" // senesnė Internet Explorer klaida: neleidžia SVG gauti fokuso (Tab)
    >
      {paths[name]}
    </svg>
  );
}
