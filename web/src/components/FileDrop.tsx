import { useState } from 'react';
import { Icon } from './Icon.tsx';

// ============================================================================
// FileDrop.tsx – failo pasirinkimo plotas „Pasirinkite failą arba nutempkite jį čia“.
// Kodėl ne paprastas <input type="file">: jo mygtuką ir tekstą („Choose Files“, „No file chosen“) piešia naršyklė
// ir jie būna angliški. Čia tikras <input> lieka (veikia klaviatūra, skaitytuvas, telefono kamera / galerija), bet jis
// permatomas ir uždėtas ant viso ploto – todėl ir paspaudimas, ir failo nutempimas pelė pataiko tiesiai į jį.
// Mes tik piešiame lietuvišką tekstą po juo.
// ============================================================================
interface FileDropProps {
  id: string;
  label: string;
  hint: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

export function FileDrop({ id, label, hint, multiple = false, disabled = false, onFiles }: FileDropProps) {
  const [over, setOver] = useState(false); // failas tempiamas virš ploto – paryškiname, kad aišku, kur paleisti

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={over ? 'file-drop is-over' : 'file-drop'}>
        <Icon name="receipt" className="file-drop-icon" />
        <span>
          <b>Pasirinkite {multiple ? 'failus' : 'failą'}</b> arba nutempkite {multiple ? 'juos' : 'jį'} čia
        </span>
        <input
          id={id}
          type="file"
          multiple={multiple}
          accept="image/jpeg,image/png,application/pdf"
          disabled={disabled}
          aria-describedby={`${id}-hint`}
          onDragEnter={() => setOver(true)}
          onDragLeave={() => setOver(false)}
          onDrop={() => setOver(false)}
          onChange={(e) => {
            onFiles(Array.from(e.target.files ?? []));
            e.target.value = ''; // kad tą patį failą būtų galima pasirinkti dar kartą
          }}
        />
      </div>
      <p id={`${id}-hint`} className="field-hint">
        {hint}
      </p>
    </div>
  );
}
