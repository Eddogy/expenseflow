import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/useAuth.ts';
import { Icon } from '../components/Icon.tsx';
import { useDropdown } from '../lib/useDropdown.ts';
import type { TextKey } from '../i18n/index.ts';
import { BankFrame } from './BankFrame.tsx';
import { people } from './people.ts';
import { chooseTrouble, useDemo, type Trouble } from './server.ts';
import { useBecome } from './useBecome.ts';

// A strip above the program: who the visitor is now, and what can be tried. It is not a part of ExpenseFlow itself.

const troubles: readonly { value: Trouble; label: TextKey }[] = [
  { value: 'none', label: 'Everything works' },
  { value: 'slow', label: 'The connection is slow' },
  { value: 'off', label: 'The server is off' },
];

export default function DemoBar() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const become = useBecome();
  const { trouble } = useDemo();
  const { ref: about, open: aboutOpen, toggle: toggleAbout } = useDropdown();
  const { ref: choice, open: choiceOpen, toggle: toggleChoice, close: closeChoice } = useDropdown();
  const current = people.find((p) => p.email === user?.email);

  return (
    <div className="demo-bar">
      <div className="demo-about" ref={about}>
        <button type="button" className="demo-button" onClick={toggleAbout} aria-expanded={aboutOpen} aria-controls="demo-about">
          <span className="demo-word">{t('Demonstration')}</span>
          {trouble !== 'none' && <span className="demo-trouble">{t(troubles.find((x) => x.value === trouble)?.label ?? 'Everything works')}</span>}
          <Icon name="chevronDown" />
        </button>
        <div id="demo-about" className="demo-panel" hidden={!aboutOpen}>
          <About />
        </div>
      </div>

      <div className="demo-choice" ref={choice}>
        <button type="button" className="demo-button demo-current" onClick={toggleChoice} aria-expanded={choiceOpen} aria-controls="demo-people">
          <span className="demo-me">
            <span>{current?.name.split(' ')[0] ?? t('Choose a person')}</span>
            {current && <span>, {t(current.job).toLowerCase()}</span>}
          </span>
          <Icon name="chevronDown" />
        </button>
        <ul id="demo-people" className={choiceOpen ? 'demo-who is-open' : 'demo-who'} aria-label={t('You are')}>
          {people.map(({ email, name, job }) => (
            <li key={email}>
              <button
                type="button"
                aria-pressed={email === current?.email}
                disabled={become.isPending}
                onClick={() => {
                  closeChoice();
                  if (email !== current?.email) become.mutate(email);
                }}
              >
                {name.split(' ')[0]} <small>{t(job)}</small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <BankFrame />
    </div>
  );
}

function About() {
  const { t } = useTranslation();
  const { trouble, asked } = useDemo();
  return (
    <>
      <p>{t('The same server as in a company, only started inside your browser. What you enter stays here and disappears when the page is reloaded.')}</p>
      <fieldset className="demo-troubles">
        <legend>{t('Try to break it')}</legend>
        {troubles.map(({ value, label }) => (
          <label key={value}>
            <input type="radio" name="trouble" checked={trouble === value} onChange={() => chooseTrouble(value)} />
            {t(label)}
          </label>
        ))}
      </fieldset>
      <h2>{t('What the page asks the server')}</h2>
      <ol className="demo-asked">
        {asked.map(({ id, method, path, status, ms }) => (
          <li key={id}>
            <b>{method}</b> <span>{path}</span> <i className={status >= 400 ? 'is-bad' : undefined}>{status}</i> <small>{ms} ms</small>
          </li>
        ))}
      </ol>
      <a className="button button-second button-small" href={import.meta.env.BASE_URL}>
        {t('Start again')}
      </a>
    </>
  );
}
