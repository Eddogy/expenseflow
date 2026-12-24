import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { ReactNode } from 'react';
import { FlowBackground } from '../../components/FlowBackground.tsx';
import { cameFrom } from '../../lib/backTarget.ts';
import { formatAmount } from '../../lib/format.ts';

// The first screen of the home page: a black desk. On the left one sentence about what to do now and one button,
// on the right the receipts it is about. Every role gets the same desk with its own work on it.

export interface DeskSlip {
  key: string;
  to: string;
  shop: string;
  date?: string;
  line: string;
  amount: number | null;
  foot?: string;
  stamp?: ReactNode;
}

interface DeskProps {
  title: string;
  text: ReactNode;
  action?: { to: string; label: string };
  also?: readonly { to: string; label: string }[]; // other work of a person with several roles
  slips?: readonly DeskSlip[];
  aside?: ReactNode; // another paper instead of the receipts
}

const MOST = 5; // more receipts would cover each other

/** "Kelio degalai, UAB" → "Kelio degalai": a receipt has no room for the legal form. */
const shortShop = (name: string) => name.replace(/,\s*\S{2,4}$/, '');

/** "Ramanauskaitė" does not fit into a narrow receipt at the usual size and would lose its last letter to another line. */
const hasLongWord = (name: string) => name.split(/[\s-]/).some((word) => word.length > 11);

export function Desk({ title, text, action, also = [], slips = [], aside }: DeskProps) {
  const { t } = useTranslation();
  const location = useLocation(); // the opened page will know where "back" leads
  return (
    <section className="desk band night">
      <title>{`${t('Home')} – ExpenseFlow`}</title>
      <FlowBackground />
      <div className="desk-words">
        <h1>{title}</h1>
        <p>{text}</p>
        {(action !== undefined || also.length > 0) && (
          <div className="desk-actions">
            {action && (
              <Link to={action.to} state={cameFrom(location)} className="button button-main button-large">
                {action.label}
              </Link>
            )}
            {also.map((item) => (
              <Link key={item.to} to={item.to} className="button button-second button-large">
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </div>
      {aside && <div className="desk-aside">{aside}</div>}
      {slips.length > 0 && (
        <ul className="desk-pile">
          {slips.slice(0, MOST).map((slip) => (
            <li key={slip.key}>
              <Link to={slip.to} state={cameFrom(location)} className={slip.stamp ? 'slip torn is-stamped' : 'slip torn'}>
                <p className={hasLongWord(slip.shop) ? 'slip-shop is-long' : 'slip-shop'}>{shortShop(slip.shop)}</p>
                {slip.date && <p className="slip-center">{slip.date}</p>}
                <hr />
                <p>{slip.line}</p>
                {slip.amount !== null && (
                  <>
                    <hr />
                    <p className="slip-line slip-total">
                      <span>EUR</span>
                      <span>{formatAmount(slip.amount)}</span>
                    </p>
                  </>
                )}
                {slip.foot && (
                  <>
                    <hr />
                    <p className="slip-center">{slip.foot}</p>
                  </>
                )}
                {slip.stamp}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
