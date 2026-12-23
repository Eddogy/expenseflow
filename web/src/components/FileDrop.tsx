import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon.tsx';

// The area for choosing a file, in our own language: a real <input type="file"> is transparent and covers the whole area,
// so clicking, dropping, the keyboard and the phone camera all work.
interface FileDropProps {
  id: string;
  label: string;
  hint: string;
  icon?: IconName;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
}

export function FileDrop({ id, label, hint, icon = 'camera', accept = 'image/jpeg,image/png,application/pdf', multiple = false, disabled = false, onFiles }: FileDropProps) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false); // a file is held over the area: highlight it, to show where to drop

  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={over ? 'file-drop is-over' : 'file-drop'}>
        <Icon name={icon} className="file-drop-icon" />
        <span>
          <b>{multiple ? t('Choose files') : t('Choose a file')}</b> {multiple ? t('or drop them here') : t('or drop it here')}
        </span>
        <input
          id={id}
          type="file"
          multiple={multiple}
          accept={accept}
          disabled={disabled}
          aria-describedby={`${id}-hint`}
          onDragEnter={() => setOver(true)}
          onDragLeave={() => setOver(false)}
          onDrop={() => setOver(false)}
          onChange={(e) => {
            onFiles(Array.from(e.target.files ?? []));
            e.target.value = ''; // so that the same file can be chosen again
          }}
        />
      </div>
      <p id={`${id}-hint`} className="field-hint">
        {hint}
      </p>
    </div>
  );
}
