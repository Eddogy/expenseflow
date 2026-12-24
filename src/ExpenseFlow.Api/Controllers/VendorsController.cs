using ExpenseFlow.Application.Common;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Vendors, accountant only: four operations (CRUD). In REST the address is a noun (/vendors) and the HTTP method says what to do:
/// GET = read (SQL SELECT), POST = create (INSERT), PUT = change (UPDATE), DELETE = delete (DELETE).
/// </summary>
[Route("api/v1/vendors")]
// The role is checked here and once more in the service (defence in depth)
[Authorize(Roles = AppRoles.Accountant)]
public sealed class VendorsController(IVendorService vendors, IVendorRegistryService registry) : ApiControllerBase
{
    /// <summary>The list of vendors with optional filters: activity and a search by name.</summary>
    [HttpGet]
    public async Task<IReadOnlyList<VendorDto>> List([FromQuery] bool? active, [FromQuery] string? search, CancellationToken ct) =>
        await vendors.ListAsync(active, search, ct);

    /// <summary>One vendor; 404 if there is none.</summary>
    [HttpGet("{id:int}")]
    public async Task<VendorDto> Get(int id, CancellationToken ct) => await vendors.GetAsync(id, ct);

    /// <summary>A new vendor. Success is 201 Created with the address of the new record in the Location header; a VAT code already in use is a 409.</summary>
    [HttpPost]
    [ProducesResponseType<VendorDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<VendorDto>> Create(VendorRequest request, CancellationToken ct)
    {
        var created = await vendors.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Changes a vendor: all fields are replaced.</summary>
    [HttpPut("{id:int}")]
    [ProducesResponseType<VendorDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<VendorDto> Update(int id, VendorRequest request, CancellationToken ct) =>
        await vendors.UpdateAsync(id, request, ct);

    /// <summary>Deletes a vendor: 204 No Content on success, 409 if it has expenses (then it can only be made inactive).</summary>
    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await vendors.DeleteAsync(id, ct);
        return NoContent();
    }

    /// <summary>Asks the register of VAT payers about the vendor again and keeps the answer. 409 if the register does not answer.</summary>
    [HttpPost("{id:int}/vat-check")]
    [EnableRateLimiting("registry")]
    [ProducesResponseType<VendorDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<VendorDto> CheckVat(int id, CancellationToken ct) => await registry.CheckAsync(id, ct);
}
