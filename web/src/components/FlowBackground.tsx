// Antraštės fone – plonos linijos su lėtai tekančiais taškais („srautas“). Judesys – site.css
// (stroke-dashoffset); pathLength=100, kad tas pats CSS tiktų skirtingo ilgio linijoms.

// Taškų greitis ir pradžia – site.css klasėse (inline stilių nenaudojame)
const lines = [
  'M0 150 C 160 110, 300 190, 460 130 S 700 70, 800 95',
  'M0 185 C 180 160, 320 215, 500 170 S 720 130, 800 145',
  'M0 110 C 150 70, 320 140, 480 85 S 700 30, 800 50',
  'M0 70 C 200 40, 340 95, 520 50 S 720 10, 800 20',
];

/** quiet – darbo puslapiams: blankesnis ir lėtesnis, kad netrauktų dėmesio nuo lentelių ir formų. */
export function FlowBackground({ quiet = false }: { quiet?: boolean }) {
  return (
    // Dekoracija; ištempiama per visą juostą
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
