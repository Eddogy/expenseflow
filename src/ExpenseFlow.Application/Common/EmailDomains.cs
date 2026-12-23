namespace ExpenseFlow.Application.Common;

/// <summary>The part of an email after @.</summary>
public static class EmailDomains
{
    // Anybody in the world can get an email here, so such a domain says nothing about where a person works
    private static readonly HashSet<string> Public = new(StringComparer.OrdinalIgnoreCase)
    {
        "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com", "yahoo.co.uk", "icloud.com", "me.com",
        "proton.me", "protonmail.com", "gmx.com", "gmx.net", "aol.com", "mail.com", "mail.ru", "yandex.ru", "inbox.lt", "inbox.lv", "one.lt", "zebra.lt",
    };

    public static bool IsPublic(string domain) => Public.Contains(domain);

    /// <summary>The domain of a company from the email of somebody who works there; empty when it is a public one.</summary>
    public static string CompanyDomainOf(string email)
    {
        var domain = email[(email.LastIndexOf('@') + 1)..].Trim().ToLowerInvariant();
        return IsPublic(domain) ? string.Empty : domain;
    }
}
