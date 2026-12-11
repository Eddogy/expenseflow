/** Po nepavykusio išsaugojimo nuslenka prie pirmo lauko su klaida arba pranešimo virš formos. */
export function scrollToFirstError(): void {
  setTimeout(() => {
    const target = document.querySelector<HTMLElement>('[aria-invalid="true"], .notice-danger');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (target && target.matches('input, select, textarea')) target.focus({ preventScroll: true });
  }, 150); // laukiame, kol React perpieš formą su klaidomis
}
