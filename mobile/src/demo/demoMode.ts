// Demo režimas: programėlė veikia be serverio, o duomenys laikomi pačiame telefone (AsyncStorage).
// Čia saugoma tik tai, kas prisijungęs demo režime: darbuotojas ar vadovas (null – įprastas režimas su serveriu).

export type DemoRole = 'employee' | 'manager';

/** Demo „žetono“ pradžia: pagal ją paleidus programėlę iš naujo atpažįstame, kad buvo demo sesija ir kas joje. */
const TOKEN_PREFIX = 'demo:';

let role: DemoRole | null = null;

/** Kas prisijungęs demo režime; null – įprastas režimas (užklausos keliauja į serverį). */
export function demoRole(): DemoRole | null {
  return role;
}

export function setDemoRole(next: DemoRole | null): void {
  role = next;
}

/** Netikras žetonas demo sesijai: jį įsimena ta pati šifruota saugykla kaip ir tikrą. */
export function demoToken(next: DemoRole): string {
  return `${TOKEN_PREFIX}${next}`;
}

/** Iš įsiminto žetono – demo vaidmuo; tikras serverio žetonas grąžina null. */
export function demoRoleFromToken(token: string): DemoRole | null {
  if (token === demoToken('employee')) return 'employee';
  if (token === demoToken('manager')) return 'manager';
  return null;
}
