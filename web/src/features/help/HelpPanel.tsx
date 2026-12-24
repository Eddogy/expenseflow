import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { Role } from '../../api/types.ts';
import { Icon } from '../../components/Icon.tsx';
import { fold } from '../../lib/text.ts';
import { questionsFor, type Question } from './questions.ts';

/** The beginning of a word is enough, because Lithuanian changes the endings: "čekis" also finds "čekio". */
const stem = (word: string) => (word.length > 4 ? word.slice(0, -2) : word);

/** The questions with their answers. Those about the open page come first. */
export function HelpPanel({ roles, onClose }: { roles: readonly Role[]; onClose: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const { here, others } = questionsFor(roles, useLocation().pathname);

  const words = fold(text).split(/\s+/).filter(Boolean).map(stem);
  const found = [...here, ...others].filter((q) => {
    const all = fold(`${t(q.ask)} ${t(q.answer)}`);
    return words.every((word) => all.includes(word));
  });

  return (
    <>
      <div className="help-top night">
        <h2>{t('Questions and answers')}</h2>
        <button type="button" className="icon-button" aria-label={t('Close')} onClick={onClose}>
          <Icon name="close" />
        </button>
        <input type="search" className="input" aria-label={t('Search the questions')} placeholder={t('A word, e.g. VAT')} value={text} maxLength={60} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="help-list">
        {words.length === 0 ? (
          <>
            <QuestionGroup title={t('About this page')} items={here} onNavigate={onClose} />
            <QuestionGroup title={here.length > 0 ? t('Other questions') : undefined} items={others} onNavigate={onClose} />
          </>
        ) : (
          <div aria-live="polite">
            <QuestionGroup items={found} onNavigate={onClose} />
            {found.length === 0 && <p className="help-none">{t('There is no such question here. Try another word or ask your administrator.')}</p>}
          </div>
        )}
      </div>
    </>
  );
}

function QuestionGroup({ title, items, onNavigate }: { title?: string; items: readonly Question[]; onNavigate: () => void }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  return (
    <section>
      {title && <h3>{title}</h3>}
      {items.map((q) => (
        // The same name: opening one answer closes the other
        <details key={q.ask} name="help">
          <summary>{t(q.ask)}</summary>
          <p>{t(q.answer)}</p>
          {q.link && (
            <Link to={q.link.to} onClick={onNavigate}>
              {t(q.link.label)}
            </Link>
          )}
        </details>
      ))}
    </section>
  );
}
