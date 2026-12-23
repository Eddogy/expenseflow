import { Link, Outlet } from 'react-router';
import { FlowBackground } from './FlowBackground.tsx';
import { Logo } from './Logo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ToastHost } from './Toast.tsx';

// Rėmas puslapiams be meniu: prisijungimas, registracija, laukimas patvirtinimo (P1, P2, P20).
export function AuthLayout() {
  return (
    <div className="auth-page">
      <aside className="auth-hero">
        {/* Tas pats fonas kaip sistemos antraštėse */}
        <FlowBackground />
        <Logo />
        <div>
          <h2>Čekis, sprendimas ir apmokėjimas vienoje vietoje</h2>
          <p className="auth-lead">
            Užregistruokite išlaidą su dokumentu. Vadovas ją patvirtins, o buhalterija apmokės – būseną matysite iškart.
          </p>
        </div>

        {/* Kvitas su antspaudu – tik iliustracija, todėl skaitytuvui paslėptas */}
        <div className="auth-receipt" aria-hidden="true">
          <p className="rc rb">Kavos stotelė, MB</p>
          <p className="rc">Laisvės al. 131, Kaunas</p>
          <p className="rc">PVM mokėtojo kodas LT100048014311</p>
          <hr />
          <p className="row">
            <span>Kvito Nr.</span>
            <span>190/098</span>
          </p>
          <p className="row">
            <span>Data</span>
            <span>2026-09-10 12:47</span>
          </p>
          <hr />
          <p className="row">
            <span>Latte 2 × 3,20</span>
            <span>6,40</span>
          </p>
          <p className="row">
            <span>Sumuštinis</span>
            <span>4,90</span>
          </p>
          <p className="row">
            <span>Vanduo</span>
            <span>1,10</span>
          </p>
          <hr />
          <p className="row tot">
            <span>Mokėti EUR</span>
            <span>12,40</span>
          </p>
          <p className="row">
            <span>PVM 21 %</span>
            <span>2,15</span>
          </p>
          <hr />
          <p className="rc">Ačiū, kad apsilankėte</p>
          <p className="auth-stamp">
            PATVIRTINTA
            <small>2026-09-11</small>
          </p>
        </div>
      </aside>

      <div className="auth-side">
        <main id="turinys" className="auth-card">
          {/* Logotipas čia – tik telefone; kompiuteryje jis kairėje juostoje */}
          <div className="auth-brand">
            <Logo />
          </div>
          <Outlet />
        </main>

        {/* Pranešimas, pvz., „Registracija priimta…“ grįžus į prisijungimą */}
        <ToastHost />
        <footer className="auth-footer">
          <span>ExpenseFlow v{__APP_VERSION__}</span>
          <Link to="/privacy">Privatumo pranešimas</Link>
          <ThemeToggle compact />
        </footer>
      </div>
    </div>
  );
}
