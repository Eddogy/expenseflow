import { Outlet, useNavigate } from 'react-router';
import { Logo } from './Logo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

// Rėmas viešiems puslapiams (privatumo pranešimas, P19) – be meniu, tik logotipas ir „Grįžti“.
export function PublicLayout() {
  const navigate = useNavigate();

  // Grįžtame atgal; jei istorijos nėra – į pradžią (Guard nukreips į /login)
  const goBack = () => {
    if (window.history.length > 1) void navigate(-1);
    else void navigate('/');
  };

  return (
    <div className="public-page">
      <header className="public-bar">
        <Logo />
        <div className="public-bar-actions">
          <ThemeToggle compact />
          {/* Tylus mygtukas: grįžimas – ne pagrindinis veiksmas, ryški mėtinė čia tik blaškytų */}
          <button type="button" className="btn btn-quiet public-back" onClick={goBack}>
            ← Grįžti atgal
          </button>
        </div>
      </header>
      <main id="turinys" className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
