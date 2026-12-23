namespace ExpenseFlow.Application.Common;

public static class AppRoles
{
    public const string Employee = "Employee";
    public const string Manager = "Manager";
    public const string Accountant = "Accountant";
    public const string Administrator = "Administrator";

    /// <summary>
    /// Everyone submits their own expenses, the administrator too. Duties are still separate: nobody approves
    /// or pays their own expenses.
    /// </summary>
    public const string Staff = Employee + "," + Manager + "," + Accountant + "," + Administrator;

    /// <summary>A user without a role (waiting for the administrator) cannot do these actions.</summary>
    public const string AnyRole = Employee + "," + Manager + "," + Accountant + "," + Administrator;

    /// <summary>Vendors, projects and all expenses are visible to the accountant (who manages them) and the administrator (who only looks).</summary>
    public const string CatalogViewers = Accountant + "," + Administrator;

    public static readonly string[] All = [Employee, Manager, Accountant, Administrator];
}
