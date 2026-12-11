// ============================================================================
// auditActions.ts – audito žurnalo veiksmai ir įrašų tipai, kaip juos rašo serveris (AuditActions.cs). Serveris žurnale
// saugo jau lietuvišką tekstą, todėl čia jų nereikia versti – tik pateikiame filtro sąrašui.
// ============================================================================
export const AUDIT_ACTIONS = [
  'Išlaida sukurta',
  'Išlaida pakeista',
  'Išlaida ištrinta',
  'Išlaida patvirtinta',
  'Išlaida atmesta',
  'Išlaida apmokėta',
  'Pridėtas dokumentas',
  'Pašalintas dokumentas',
  'IBAN pakeistas',
  'Vaidmenys pakeisti',
  'Paskyra susieta su darbuotoju',
] as const;

const entityTypeLabels: Record<string, string> = {
  Expense: 'Išlaida',
  Receipt: 'Dokumentas',
  Employee: 'Darbuotojas',
  User: 'Paskyra',
};

/** Įrašo tipas žmogui; nežinomas tipas rodomas kaip yra. */
export const entityTypeLabel = (type: string): string => entityTypeLabels[type] ?? type;
