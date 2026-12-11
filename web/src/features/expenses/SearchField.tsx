import { useEffect, useRef, useState } from 'react';

// Paieškos laukas: į adresą rašoma tik praėjus 250 ms po paskutinės raidės.
// Pasikeitus adresui iš išorės (išvalyti filtrai, „Atgal“) laukas atnaujinamas.
export function SearchField({
  value,
  onSearch,
  placeholder,
}: {
  value: string; // dabartinė reikšmė adrese
  onSearch: (text: string) => void; // kviečiama, kai naudotojas nustoja rašyti
  placeholder: string;
}) {
  const [text, setText] = useState(value);
  // Ką išsiuntėme patys – kad atsiliekantis adresas neperrašytų ką tik įvestos raidės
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
