using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>
/// Vendors by their VAT number, for everyone: a person who paid in a new shop adds it from the receipt.
/// The list itself stays with the accountant (VendorsController).
/// </summary>
[Route("api/v1/vendor-registry")]
[EnableRateLimiting("registry")]
public sealed class VendorRegistryController(IVendorRegistryService registry) : ApiControllerBase
{
    /// <summary>Who has this VAT number: a vendor of our list, or a company of the public register.</summary>
    [HttpGet("{vatCode}")]
    [ProducesResponseType<VendorLookupDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<VendorLookupDto> Find(string vatCode, CancellationToken ct) => await registry.FindAsync(vatCode, ct);

    /// <summary>Adds the company to our vendors under the name the register gives. If it is there already, returns that one.</summary>
    [HttpPost]
    [ProducesResponseType<VendorOption>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<VendorOption> Add(VendorByVatCodeRequest request, CancellationToken ct) => await registry.AddAsync(request.VatCode, ct);
}
