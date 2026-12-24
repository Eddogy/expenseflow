namespace ExpenseFlow.TestIdentity;

/// <summary>Settings of the service. The secret comes only from secrets or environment variables, never from a file in git.</summary>
public sealed class IdentityOptions
{
    public const string Section = "Identity";

    /// <summary>The address a browser opens. It is also the name of the service: whoever checks its answers compares it.</summary>
    public string PublicUrl { get; set; } = "http://localhost:5091";

    /// <summary>The only program that may ask. A real service has a list of them.</summary>
    public string ClientId { get; set; } = "expenseflow";

    /// <summary>With it the program proves that the code came to the right hands. Empty is allowed only in development.</summary>
    public string ClientSecret { get; set; } = string.Empty;

    /// <summary>Where people may be sent back. Without this list a stranger could have them sent to his own page.</summary>
    public IList<string> ReturnUrls { get; } = [];
}
