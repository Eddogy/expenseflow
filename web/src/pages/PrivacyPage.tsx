import { Link } from 'react-router';
import { PageHeader } from '../components/PageHeader.tsx';

// P19: privatumo pranešimas – trumpas, nes BDAR reikalauja glaustos ir suprantamos informacijos.
export function PrivacyPage() {
  return (
    <>
      <PageHeader title="Privatumo pranešimas" subtitle="Atnaujinta 2026-12-04" />

      <article className="prose privacy-short">
        <h2>Kokius duomenis tvarkome</h2>
        <p>
          Vardą, pavardę, darbo el. paštą, telefoną, pareigas ir skyrių, banko sąskaitą (IBAN) kompensacijoms ir jūsų išlaidas su
          dokumentais. Asmens kodo, gimimo datos ir namų adreso nerenkame.
        </p>

        <h2>Kam jie reikalingi</h2>
        <p>
          Išlaidoms patvirtinti, apmokėti ir apskaityti – to reikia darbo santykiams, o įmonė privalo vesti buhalterinę apskaitą.
          Sprendimus dėl išlaidų priima žmonės, sistema tik įspėja (pvz., apie galimą dublikatą).
        </p>

        <h2>Kas juos mato</h2>
        <p>Jūs, jūsų vadovas, buhalterija ir sistemos administratorius – kiekvienas tik tai, ko reikia jo darbui. Kitiems duomenų neperduodame.</p>

        <h2>Kiek laiko saugome</h2>
        <p>Apmokėtas išlaidas su dokumentais – 10 metų, kaip reikalauja apskaitos teisės aktai. Nepatvirtintą išlaidą galite ištrinti patys.</p>

        <h2>Jūsų teisės</h2>
        <p>
          Viską, ką apie jus saugome, matysite ir atsisiųsite puslapyje <Link to="/my-data">„Mano duomenys“</Link>. Pastebėję
          netikslumų, kreipkitės į administratorių. Naudojame tik būtinus prisijungimo slapukus.
        </p>
      </article>
    </>
  );
}
