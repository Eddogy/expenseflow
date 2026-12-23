import { useState, type InputHTMLAttributes, type Ref } from 'react';

import { useTranslation } from 'react-i18next';
import { Icon } from './Icon.tsx';

// A password field with "show / hide": on a phone it is easier to check what was typed.

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { ref?: Ref<HTMLInputElement> };

export function PasswordInput({ className = 'input', ...rest }: Props) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <input {...rest} type={visible ? 'text' : 'password'} className={`${className} password-input`} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        // aria-pressed: a screen reader says whether the password is visible now
        aria-pressed={visible}
        aria-label={visible ? t('Hide password') : t('Show password')}
        title={visible ? t('Hide password') : t('Show password')}
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} />
      </button>
    </span>
  );
}
