namespace ExpenseFlow.Application.Enums;

/// <summary>
/// Pateikta → Patvirtinta → Apmokėta arba Pateikta → Atmesta → (pataisyta) → Pateikta. Keičiama tik Expense metodais.
/// </summary>
public enum ExpenseStatus
{
    Pateikta = 0,
    Patvirtinta = 1,
    Atmesta = 2,
    Apmoketa = 3,
}
