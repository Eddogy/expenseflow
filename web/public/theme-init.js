// theme-init.js – pasirenka šviesią ar tamsią temą DAR PRIEŠ pirmą puslapio piešimą.
//
// Kodėl atskiras failas, o ne eilutė index.html viduje: griežta saugumo politika (CSP) neleidžia „inline“ kodo,
// o šis failas kraunamas iš savo serverio (script-src 'self'). Jis paleidžiamas sinchroniškai (be type="module"),
// todėl tema nustatoma anksčiau, nei naršyklė nupiešia pirmą kadrą: tamsios temos naudotojas nemato šviesaus „blyksnio“.
//
// Taisyklė ta pati kaip src/lib/theme.ts: pirmiausia naudotojo pasirinkimas (jungiklis), jei jo nėra – sistemos nustatymas.
(() => {
  try {
    const choice = localStorage.getItem('expenseflow-theme-choice');
    const dark = choice ? choice === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch {
    // Saugykla neprieinama (pvz., privatus langas) – lieka šviesi tema; React ją vėliau pritaikys iš naujo.
  }
})();
