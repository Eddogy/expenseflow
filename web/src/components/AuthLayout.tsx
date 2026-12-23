import { Link, Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '../lib/format.ts';
import { FlowBackground } from './FlowBackground.tsx';
import { Logo } from './Logo.tsx';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ToastHost } from './Toast.tsx';

// The frame for pages without a menu: sign-in, registration, waiting for approval.
export function AuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="auth-page">
      <aside className="auth-hero">
        {/* The same background as in the headers of the app */}
        <FlowBackground />
        <Logo />
        <div>
          <h2>{t('Receipt in your phone, money in your pocket')}</h2>
          <p className="auth-lead">
            {t('Expenses for small companies: take a photo of the receipt, your manager approves it, accounting pays it back.')}
          </p>
        </div>

        {/* The receipt with a stamp is only a picture, so it is hidden from screen readers */}
        <div className="paper auth-receipt" aria-hidden="true">
          <p className="rc rb">{t('Coffee Stop')}</p>
          <p className="rc">{t('131 Laisvės Ave, Kaunas')}</p>
          <p className="rc">{t('VAT no. LT100048014311')}</p>
          <hr />
          <p className="row">
            <span>{t('Receipt no.')}</span>
            <span>190/098</span>
          </p>
          <p className="row">
            <span>{t('Date')}</span>
            <span>2026-09-10 12:47</span>
          </p>
          <hr />
          <p className="row">
            <span>{t('Latte 2 × 3.20')}</span>
            <span>{formatAmount(6.4)}</span>
          </p>
          <p className="row">
            <span>{t('Sandwich')}</span>
            <span>{formatAmount(4.9)}</span>
          </p>
          <p className="row">
            <span>{t('Water')}</span>
            <span>{formatAmount(1.1)}</span>
          </p>
          <hr />
          <p className="row tot">
            <span>{t('TOTAL EUR')}</span>
            <span>{formatAmount(12.4)}</span>
          </p>
          <p className="row">
            <span>{t('VAT 21%')}</span>
            <span>{formatAmount(2.15)}</span>
          </p>
          <hr />
          <p className="rc">{t('Thank you for your visit')}</p>
          <p className="paper-stamp auth-stamp">
            {t('APPROVED')}
            <small>2026-09-11</small>
          </p>
        </div>
      </aside>

      <div className="auth-side">
        <main id="content" className="auth-card">
          {/* Here the logo is only for phones; on a computer it is in the left panel */}
          <div className="auth-brand">
            <Logo />
          </div>
          <Outlet />
        </main>

        {/* A message, e.g. "Registration received…" after returning to sign-in */}
        <ToastHost />
        <footer className="auth-footer">
          <span>ExpenseFlow v{__APP_VERSION__}</span>
          <Link to="/privacy">{t('Privacy notice')}</Link>
          <LanguageSwitch />
          <ThemeToggle compact />
        </footer>
      </div>
    </div>
  );
}
