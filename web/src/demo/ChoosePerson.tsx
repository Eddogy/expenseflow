import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon.tsx';
import { roleLabel } from '../lib/labels.ts';
import { people } from './people.ts';
import { ServerProgress } from './ServerProgress.tsx';
import { useDemo } from './server.ts';
import { useBecome } from './useBecome.ts';

/** Takes the place of the sign-in form: nobody has to look for passwords. */
export default function ChoosePerson() {
  const { t } = useTranslation();
  const become = useBecome();
  const { news } = useDemo();
  const impossible = news.kind === 'unsupported' || news.kind === 'failed';
  return (
    <>
      <h1>{t('Who will you be today?')}</h1>
      <p className="auth-intro">{t('Begin as Paulius and hand in a receipt. Then be Eglė and approve it, and Gabija, who pays.')}</p>
      <ul className="demo-people">
        {people.map(({ email, name, role, does }) => {
          const isWaiting = become.isPending && become.variables === email;
          return (
            <li key={email}>
              <button type="button" onClick={() => become.mutate(email)} disabled={impossible || become.isPending} aria-busy={isWaiting}>
                <span className="demo-name">
                  {name} <small>{roleLabel(role)}</small>
                </span>
                <span className="demo-does">{t(does)}</span>
                {isWaiting ? <span className="demo-wait" aria-hidden="true" /> : <Icon name="chevronRight" />}
              </button>
            </li>
          );
        })}
      </ul>
      <ServerProgress />
    </>
  );
}
