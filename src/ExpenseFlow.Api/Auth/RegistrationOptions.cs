namespace ExpenseFlow.Api.Auth;

/// <summary>Only an email of this domain can register.</summary>
public sealed class RegistrationOptions
{
    public const string Section = "Registration";
    public string AllowedEmailDomain { get; set; } = "logitera.lt";
}
