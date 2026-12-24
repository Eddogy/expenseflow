/** After a failed save, scrolls to the first field with an error or to the message above the form. */
export function scrollToFirstError(): void {
  setTimeout(() => {
    const target = document.querySelector<HTMLElement>('[aria-invalid="true"], .notice-danger');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (target && target.matches('input, select, textarea')) target.focus({ preventScroll: true });
  }, 150); // wait until React draws the form with its errors
}
