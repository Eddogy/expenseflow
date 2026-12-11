import { Outlet, useNavigate } from 'react-router';
import { Logo } from './Logo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

// ============================================================================
// PublicLayout.tsx – rėmas viešiems informaciniams puslapiams (privatumo pranešimas, P19), kuriuos turi matyti ir
// NEPRISIJUNGĘS žmogus (pvz., iš prisijungimo puslapio apačios). Meniu čia nėra: jis veda į vidinius puslapius,
// kurių neprisijungęs atidaryti negali. Viršuje – tik logotipas ir „Grįžti atgal“.
// ============================================================================
export function PublicLayout() {
  const navigate = useNavigate();

  // Grįžtame ten, iš kur atėjo (prisijungimas ar sistemos puslapis). Jei puslapis atidarytas tiesiogiai
  // (naršyklės istorijoje nėra ankstesnio puslapio) – į pradžią: neprisijungusį Guard ten nukreips į /login.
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
