import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api, unwrap } from '../../api/client.ts';
import { errorMessage } from '../../api/errors.ts';
import type { PeopleImport } from '../../api/types.ts';
import { BackLink } from '../../components/BackLink.tsx';
import { Email } from '../../components/Email.tsx';
import { Notice } from '../../components/Feedback.tsx';
import { Field } from '../../components/Field.tsx';
import { FileDrop } from '../../components/FileDrop.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';
import { readListFile } from '../../features/employees/readList.ts';
import { scrollToFirstError } from '../../lib/scrollToError.ts';

// The whole company at once: the list is copied from Excel, the server says how it understood it, and only then it is saved.

export function ImportPeoplePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [fileProblem, setFileProblem] = useState<string>();
  const [result, setResult] = useState<PeopleImport>();

  const check = useMutation({
    mutationFn: (list: string) => unwrap(api.POST('/api/v1/employees/import/check', { body: { text: list } })),
    onSuccess: setResult,
    onError: scrollToFirstError,
  });
  const save = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/employees/import', { body: { text } })),
    onSuccess: async (saved) => {
      if (!saved.isReady) {
        setResult(saved); // somebody has added the same person in the meantime
        return;
      }
      await Promise.all([['employees'], ['admin-users'], ['dashboard']].map((queryKey) => client.invalidateQueries({ queryKey })));
      void navigate('/employees/invitations', { state: { flash: t('People added: {{count}}.', { count: saved.people.length }) } });
    },
  });

  const change = (list: string) => {
    setText(list);
    setResult(undefined);
    setFileProblem(undefined);
    check.reset();
    save.reset();
  };
  const open = async (files: File[]) => {
    if (!files[0]) return;
    const file = await readListFile(files[0]);
    if (file.kind === 'workbook') {
      setFileProblem(t('Open this file in Excel, select the table, copy it and paste it above. Or save it as CSV.'));
      return;
    }
    change(file.text);
    check.mutate(file.text);
  };

  const error = check.error ?? save.error;
  return (
    <>
      <BackLink to="/employees">{t('All people')}</BackLink>
      <PageHeader title={t('Add people from a list')} subtitle={t('Copy the table from Excel together with the names of the columns.')} />
      <div className="form-cols">
        <section className="form-page">
          {error && (
            <Notice kind="danger" title={t('That did not work')}>
              {errorMessage(error)}
            </Notice>
          )}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              check.mutate(text);
            }}
          >
            <Field label={t('List of people')} htmlFor="people" error={result?.problems.join(' ')} hint={t('The order of the columns does not matter, extra ones are skipped.')}>
              {(a11y) => (
                <textarea
                  {...a11y}
                  className="input mono people-text"
                  rows={8}
                  wrap="off"
                  spellCheck={false}
                  placeholder={`${t('Name and surname; Email; Position; Department; Manager')}\n${t('Anna Smith; anna@company.lt; Designer; Studio; John Brown')}`}
                  value={text}
                  onChange={(e) => change(e.target.value)}
                />
              )}
            </Field>
            {result === undefined && (
              <>
                <FileDrop id="people-file" icon="table" accept=".csv,.txt,.tsv,.xlsx,text/csv" label={t('Or a CSV file')} hint={t('The file stays in this window until you press "Add".')} onFiles={(files) => void open(files)} />
                {fileProblem && (
                  <p className="field-error" role="alert">
                    {fileProblem}
                  </p>
                )}
              </>
            )}
            {/* Always on the page, so that a screen reader says the verdict when it appears */}
            <p className="visually-hidden" role="status">
              {result && result.people.length > 0 && <Verdict result={result} />}
            </p>
            {result && result.people.length > 0 && <FoundPeople result={result} />}
            <div className="form-actions">
              {result?.isReady ? (
                <button type="button" className="button button-main" disabled={save.isPending} onClick={() => save.mutate()}>
                  {save.isPending ? t('Saving…') : t('Add {{count}} people', { count: result.people.length })}
                </button>
              ) : (
                <button type="submit" className="button button-main" disabled={check.isPending || text.trim() === ''}>
                  {check.isPending ? t('Checking…') : t('Check the list')}
                </button>
              )}
            </div>
          </form>
        </section>
        <aside className="form-aside columns-help">
          <h2>{t('Columns')}</h2>
          <p>{t('Needed: name and surname, email, position, department.')}</p>
          <p>{t('Useful: manager, phone, IBAN, hire date. They can be added later too.')}</p>
          <p>{t('The manager is written as a name or an email. Everybody named as a manager may approve the expenses of their team.')}</p>
        </aside>
      </div>
    </>
  );
}

const wrongLines = (result: PeopleImport) => result.people.filter((p) => p.problems.length > 0);

function Verdict({ result }: { result: PeopleImport }) {
  const { t } = useTranslation();
  const wrong = wrongLines(result).length;
  const all = result.people.length;
  return wrong > 0 ? t('Lines to correct: {{count}} of {{all}}', { count: wrong, all }) : t('Everything is right: {{count}} people', { count: all });
}

/** What the server understood. The lines with mistakes come first, because only they need work. */
function FoundPeople({ result }: { result: PeopleImport }) {
  const { t } = useTranslation();
  const wrong = wrongLines(result);
  const people = [...wrong, ...result.people.filter((p) => p.problems.length === 0)];
  return (
    <section className="found-people" aria-labelledby="found-title">
      <h2 id="found-title">
        <Verdict result={result} />
      </h2>
      {wrong.length > 0 && <p className="field-hint">{t('Correct them in the text above and check again. Nobody is saved until all lines are right.')}</p>}
      <ul className="people-lines">
        {people.map((p) => (
          <li key={p.line}>
            <span className="people-line-no" aria-label={t('Line {{line}}', { line: p.line })}>{p.line}</span>
            <div>
              <b>{p.name || '–'}</b> <span className="muted"><Email address={p.email} /></span>
              <small>
                {[p.position, p.department, p.manager && `${t('Manager').toLowerCase()} ${p.manager}`].filter(Boolean).join(', ')}
                {p.isManager && <> <span className="tag">{t('Approves expenses of the team')}</span></>}
              </small>
              {p.problems.map((problem) => (
                <p key={problem} className="field-error">{problem}</p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
