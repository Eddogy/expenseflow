using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.AspNetCore.WebUtilities;

namespace ExpenseFlow.TestBank.Pages;

/// <summary>What every page of the bank has: a language, taken from the address or, if it is not there, from the browser.</summary>
public abstract class BankPage : PageModel
{
    [BindProperty(SupportsGet = true)]
    public string? Lang { get; set; }

    public string Language => BankText.Language(Lang ?? LangOfTheMissingPage() ?? Request.Headers.AcceptLanguage);

    public string Say(string english, string lithuanian) => new BankText(english, lithuanian).In(Language);

    /// <summary>"No such payment" is shown in place of the page that was asked for, whose address had the language.</summary>
    private string? LangOfTheMissingPage() =>
        HttpContext.Features.Get<IStatusCodeReExecuteFeature>()?.OriginalQueryString is { Length: > 0 } query &&
        QueryHelpers.ParseQuery(query).TryGetValue("lang", out var lang) ? lang.ToString() : null;
}
