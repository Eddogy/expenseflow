namespace ExpenseFlow.TestBank;

/// <summary>Settings of the bank. The key comes only from secrets or environment variables, never from a file in git.</summary>
public sealed class BankOptions
{
    public const string Section = "Bank";

    /// <summary>Who may send payments. Empty is allowed only in development, where the bank listens to this computer alone.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>The address a browser opens. It differs from the one the server uses inside Docker.</summary>
    public string PublicUrl { get; set; } = "http://localhost:5090";
}
