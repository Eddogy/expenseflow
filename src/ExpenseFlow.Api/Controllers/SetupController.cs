using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>The first start in a company. Open to everybody, because there is nobody who could sign in; the code from the log of the server protects it.</summary>
[Route("api/v1/setup")]
[AllowAnonymous]
public sealed class SetupController(SetupService setup, SignInManager<IdentityUser> signIn) : ApiControllerBase
{
    /// <summary>Is the system still empty, and whose emails may register themselves?</summary>
    [HttpGet]
    public Task<SetupStatus> Get(CancellationToken ct) => setup.GetStatusAsync(ct);

    /// <summary>Checks the setup code and finds the name and the address of the company by its VAT number, so that they do not have to be typed.</summary>
    [HttpPost("company")]
    [SkipAntiforgery] // there is no session yet
    [EnableRateLimiting("login")]
    [ProducesResponseType<CompanyLookupDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<CompanyLookupDto> FindCompany(SetupLookupRequest request, CancellationToken ct) => setup.FindCompanyAsync(request, ct);

    /// <summary>Saves the company and its first administrator and signs that person in. Works once.</summary>
    [HttpPost]
    [SkipAntiforgery]
    [EnableRateLimiting("login")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Complete(SetupRequest request, CancellationToken ct)
    {
        await signIn.SignInAsync(await setup.CompleteAsync(request, ct), isPersistent: false);
        return NoContent();
    }
}
