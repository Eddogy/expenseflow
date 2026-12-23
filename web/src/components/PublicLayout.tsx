import { Outlet, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Logo } from './Logo.tsx';
import { LanguageSwitch } from './LanguageSwitch.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

// The frame for public pages (the privacy notice): no menu, only the logo and "Back".
export function PublicLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // Go back; without a history, go home (Guard will send to /login)
  const goBack = () => {
    if (window.history.length > 1) void navigate(-1);
    else void navigate('/');
  };

  return (
    <div className="public-page">
      <header className="public-bar">
        <Logo />
        <div className="public-bar-actions">
          <LanguageSwitch />
          <ThemeToggle compact />
          {/* A quiet button: going back is not the main action, and bright mint would only distract here */}
          <button type="button" className="button button-quiet public-back" onClick={goBack}>
            {t('← Go back')}
          </button>
        </div>
      </header>
      <main id="content" className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
