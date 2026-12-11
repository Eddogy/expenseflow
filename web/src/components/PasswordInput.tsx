import { useState, type InputHTMLAttributes, type Ref } from 'react';

import { Icon } from './Icon.tsx';

// ============================================================================
// PasswordInput.tsx – slaptažodžio laukas su „rodyti / slėpti“ akute.
// Telefone slaptažodį įvesti be matymo sunku (klaviatūra maža), todėl žmogus gali patikrinti, ką surinko.
// Tai tas pats <input>: visos savybės (a11y, react-hook-form `register`) perduodamos jam tiesiai.
// ============================================================================

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { ref?: Ref<HTMLInputElement> };

export function PasswordInput({ className = 'input', ...rest }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <input {...rest} type={visible ? 'text' : 'password'} className={`${className} password-input`} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        // aria-pressed – skaitytuvas pasako, ar slaptažodis dabar rodomas
        aria-pressed={visible}
        aria-label={visible ? 'Slėpti slaptažodį' : 'Rodyti slaptažodį'}
        title={visible ? 'Slėpti slaptažodį' : 'Rodyti slaptažodį'}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </span>
  );
}
