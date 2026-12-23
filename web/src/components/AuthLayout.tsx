import { Link, Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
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
          <h2>{t('Receipt, decision and payment in one place')}</h2>
          <p className="auth-lead">
            {t('Submit an expense with its document. Your manager approves it, accounting pays it, and you always see where it is.')}
          </p>
        </div>

        {/* The receipt with a stamp is only a picture, so it is hidden from screen readers */}
        <div className="auth-receipt" aria-hidden="true">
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
            <span>6,40</span>
          </p>
          <p className="row">
            <span>{t('Sandwich')}</span>
            <span>4,90</span>
          </p>
          <p className="row">
            <span>{t('Water')}</span>
            <span>1,10</span>
          </p>
          <hr />
          <p className="row tot">
            <span>{t('TOTAL EUR')}</span>
            <span>12,40</span>
          </p>
          <p className="row">
            <span>{t('VAT 21%')}</span>
            <span>2,15</span>
          </p>
          <hr />
          <p className="rc">{t('Thank you for your visit')}</p>
          <p className="auth-stamp">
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
