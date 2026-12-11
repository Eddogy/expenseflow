using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Pardavėjai: keturios operacijos (CRUD). REST taisyklė: adresas – daiktavardis (/vendors), o veiksmą nusako HTTP metodas:
/// GET = skaityti (SQL SELECT), POST = sukurti (INSERT), PUT = pakeisti (UPDATE), DELETE = ištrinti (DELETE).
/// </summary>
[Route("api/v1/vendors")]
// Vaidmuo tikrinamas čia ir dar kartą servise (defense in depth)
[Authorize(Roles = AppRoles.CatalogViewers)]
public sealed class VendorsController(IVendorService vendors) : ApiControllerBase
{
    /// <summary>Pardavėjų sąrašas (P12) su neprivalomais filtrais: aktyvumas ir paieška pagal pavadinimą.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<VendorDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await vendors.ListAsync(active, search, ct);

    /// <summary>Vienas pardavėjas. Jei jo nėra – 404.</summary>
    [HttpGet("{id:int}")]
    public async Task<VendorDto> Get(int id, CancellationToken ct) => await vendors.GetAsync(id, ct);

    /// <summary>Naujas pardavėjas (tik buhalteris). Sėkmė – 201 Created ir antraštė Location su naujo įrašo adresu; pasikartojantis PVM kodas – 409.</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpPost]
    [ProducesResponseType<VendorDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<VendorDto>> Create(VendorRequest request, CancellationToken ct)
    {
        var created = await vendors.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Pardavėjo pakeitimas (tik buhalteris): pakeičiami visi laukai.</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpPut("{id:int}")]
    [ProducesResponseType<VendorDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<VendorDto> Update(int id, VendorRequest request, CancellationToken ct) =>
        await vendors.UpdateAsync(id, request, ct);

    /// <summary>Pardavėjo trynimas (tik buhalteris). 204 No Content – pavyko; jei pardavėjas turi išlaidų – 409 (galima tik deaktyvuoti).</summary>
    [Authorize(Roles = AppRoles.Buhalteris)]
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await vendors.DeleteAsync(id, ct);
        return NoContent();
    }
}
