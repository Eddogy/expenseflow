// ============================================================================
// FlowBackground.tsx – „srautas“ tamsios antraštės fone: kelios plonos banguotos linijos, kuriomis lėtai teka šviesos
// taškai (ExpenseFlow – pinigų srautas). Labai blanku ir lėta (9–14 s), linijos išnyksta link teksto kairėje,
// todėl netrukdo skaityti. Rodoma kiekvieno puslapio antraštėje (PageHeader); darbo puslapiuose – dar blankesnė (site.css).
// Taškas – linijos brūkšnelio kaukė (stroke-dasharray), judinama keičiant poslinkį (stroke-dashoffset), žr. site.css.
// pathLength="100" – kiekvienos linijos ilgis laikomas 100 vienetų, todėl tas pats CSS tinka skirtingo ilgio linijoms.
// ============================================================================

// Keturios linijos (SVG kelias: C/S – kreivės per valdymo taškus). Kiekvieno taško greitis ir pradžia – site.css
// (klasės flow-dot-1 … flow-dot-4), nes inline stilių svetainėje nenaudojame.
const lines = [
  'M0 150 C 160 110, 300 190, 460 130 S 700 70, 800 95',
  'M0 185 C 180 160, 320 215, 500 170 S 720 130, 800 145',
  'M0 110 C 150 70, 320 140, 480 85 S 700 30, 800 50',
  'M0 70 C 200 40, 340 95, 520 50 S 720 10, 800 20',
];

/** quiet – darbo puslapiams: blankesnis ir lėtesnis, kad netrauktų dėmesio nuo lentelių ir formų. */
export function FlowBackground({ quiet = false }: { quiet?: boolean }) {
  return (
    // aria-hidden – grynai dekoracija; preserveAspectRatio="none" – ištempiama per visą juostą bet kokio pločio ekrane
    <svg className={quiet ? 'flow-bg is-quiet' : 'flow-bg'} viewBox="0 0 800 220" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {lines.map((d) => (
        <path key={`rail-${d}`} className="flow-rail" pathLength={100} d={d} />
      ))}
      {lines.map((d, i) => (
        <path key={`dot-${d}`} className={`flow-dot flow-dot-${i + 1}`} pathLength={100} d={d} />
      ))}
    </svg>
  );
}
