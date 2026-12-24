namespace ExpenseFlow.Infrastructure.Bank;

/// <summary>The link with the bank. Empty BaseUrl means there is none, and the company pays with a file.</summary>
public sealed class BankOptions
{
    public const string Section = "Bank";

    /// <summary>Where this server finds the bank. The accountant's browser goes to the address the bank gives itself.</summary>
    public string BaseUrl { get; set; } = string.Empty;

    /// <summary>Comes only from secrets, like every other key.</summary>
    public string ApiKey { get; set; } = string.Empty;

    /// <summary>The page of the website the bank sends the person back to; the number of the order is added to its end.</summary>
    public string ReturnUrl { get; set; } = string.Empty;

    /// <summary>Ask about unfinished orders even when nobody is looking at them. Tests ask themselves.</summary>
    public bool CheckInBackground { get; set; } = true;

    public bool IsSet => !string.IsNullOrWhiteSpace(BaseUrl);
}
