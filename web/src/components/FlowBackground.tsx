// Thin lines with slowly moving dots in the background of a header (the "flow"). The movement is in styles/home.css
// (stroke-dashoffset); with pathLength=100 the same CSS fits lines of different length.

// The speed and start of each dot are in the classes of home.css (no inline styles)
const lines = [
  'M0 150 C 160 110, 300 190, 460 130 S 700 70, 800 95',
  'M0 185 C 180 160, 320 215, 500 170 S 720 130, 800 145',
  'M0 110 C 150 70, 320 140, 480 85 S 700 30, 800 50',
  'M0 70 C 200 40, 340 95, 520 50 S 720 10, 800 20',
];

/** quiet – for working pages: paler and slower, so that it does not distract from tables and forms. */
export function FlowBackground({ quiet = false }: { quiet?: boolean }) {
  return (
    // Decoration; stretched over the whole header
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
