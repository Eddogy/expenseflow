import { useEffect, useRef, useState } from 'react';

// ============================================================================
// SearchField.tsx – paieškos laukas, kuris į adresą siunčia tekstą ne po kiekvienos raidės, o praėjus 250 ms po
// paskutinio paspaudimo. Kodėl: kiekvienas adreso pakeitimas perpiešia sąrašą; rašant „kava“ to nereikia daryti keturis
// kartus, be to adresas (naršyklės istorija) nebūtų „užterštas“ tarpiniais tekstais.
//
// Teksto „atmintis“ (useState) yra ČIA, o ne adrese, nes rašant laukas turi reaguoti iškart (net jei adresas pasikeis vėliau).
// Atvirkščiai – kai adresas pasikeičia IŠORĖS (mygtukas „Išvalyti filtrus“, naršyklės „Atgal“) – laukas atnaujinamas.
// ============================================================================
export function SearchField({
  value,
  onSearch,
  placeholder,
}: {
  value: string; // dabartinė reikšmė adrese
  onSearch: (text: string) => void; // kviečiama, kai naudotojas nustoja rašyti
  placeholder: string;
}) {
  // Užrašas „Paieška“ ir laukas – viename <label>, todėl paspaudus užrašą fokusas patenka į lauką, o skaitytuvas
  // lauką vadina „Paieška“. (Užrašas yra čia, o ne puslapyje, kad jis ir laukas visada eitų kartu.)
  const [text, setText] = useState(value);
  // Paskutinė reikšmė, kurią PATYS išsiuntėme. Pagal ją skiriame „adresas pasikeitė dėl mūsų rašymo“ nuo
  // „adresas pasikeitė iš išorės“ – antraip adresui atsilikus kelias milisekundes užrašytume ant ką tik įvestos raidės.
  const sent = useRef(value);

  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = text;
      onSearch(text);
    }, 250);
    // Cleanup: jei naudotojas parašė dar vieną raidę, ankstesnis laikmatis atšaukiamas ir skaičiuojama iš naujo
    return () => clearTimeout(timer);
  }, [text, onSearch]);

  return (
    <label className="filter-search">
      Paieška
      <input
        type="search"
        className="input"
        placeholder={placeholder}
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}
