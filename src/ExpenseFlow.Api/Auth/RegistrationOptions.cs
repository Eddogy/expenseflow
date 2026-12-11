namespace ExpenseFlow.Api.Auth;

/// <summary>Registruotis galima tik šio domeno el. paštu (R20).</summary>
public sealed class RegistrationOptions
{
    public const string Section = "Registration";
    public string AllowedEmailDomain { get; set; } = "expenseflow.lt";
}
