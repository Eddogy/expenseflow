using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

namespace ExpenseFlow.TestIdentity.Pages;

/// <summary>What every page has: a language. ExpenseFlow sends its own ("ui_locales" in the standard), otherwise the browser decides.</summary>
public abstract class IdentityPage : PageModel
{
    [BindProperty(SupportsGet = true, Name = "ui_locales")]
    public string? Wanted { get; set; }

    public string Language => PageText.Language(Wanted ?? Request.Headers.AcceptLanguage);

    public string Say(string english, string lithuanian) => new PageText(english, lithuanian).In(Language);
}
