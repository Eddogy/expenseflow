using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.TestIdentity.Pages;

/// <summary>Also shown when a form is refused, so it must not ask for the token of the form again.</summary>
[IgnoreAntiforgeryToken]
public sealed class NotFoundModel : IdentityPage;
