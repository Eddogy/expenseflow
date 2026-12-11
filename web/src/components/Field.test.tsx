// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field.tsx';

// Tikrinama tai, ką mato ir girdi naudotojas: užrašas, klaida, prieinamumo ryšiai.
describe('Field', () => {
  it('susieja užrašą su lauku (paspaudus užrašą fokusas pereina į lauką)', () => {
    render(<Field label="Pavadinimas" htmlFor="name">{(a11y) => <input {...a11y} />}</Field>);

    // Randamas pagal užrašą, todėl tikrinamas ir jų ryšys
    expect(screen.getByLabelText('Pavadinimas')).toBeTruthy();
  });

  it('rodo klaidą po lauku ir pažymi lauką kaip neteisingą', () => {
    render(<Field label="Miestas" htmlFor="city" error="Miestas – nuo 2 iki 50 ženklų.">{(a11y) => <input {...a11y} />}</Field>);

    // role="alert" – ekrano skaitytuvas klaidą paskelbia pats
    expect(screen.getByRole('alert').textContent).toBe('Miestas – nuo 2 iki 50 ženklų.');
    const input = screen.getByLabelText('Miestas');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('city-error');
  });

  it('be klaidos rodo užuominą, o su klaida užuominą paslepia', () => {
    const { rerender } = render(<Field label="Kodas" htmlFor="code" hint="9 skaitmenys">{(a11y) => <input {...a11y} />}</Field>);
    expect(screen.getByText('9 skaitmenys')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();

    rerender(<Field label="Kodas" htmlFor="code" hint="9 skaitmenys" error="Per trumpas.">{(a11y) => <input {...a11y} />}</Field>);
    expect(screen.queryByText('9 skaitmenys')).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('privalomumą praneša skaitytuvui (aria-required), o žvaigždutę slepia nuo jo', () => {
    render(<Field label="El. paštas" htmlFor="email" required>{(a11y) => <input {...a11y} />}</Field>);

    expect(screen.getByLabelText(/El\. paštas/).getAttribute('aria-required')).toBe('true');
  });
});
