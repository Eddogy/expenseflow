using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ExpenseFlow.Api.Controllers;

/// <summary>The data of our own company, administrator only.</summary>
[Route("api/v1/company")]
[Authorize(Roles = AppRoles.Administrator)]
public sealed class CompanyController(ICompanyService company) : ApiControllerBase
{
    /// <summary>The company with its bank account.</summary>
    [HttpGet]
    public Task<CompanyDto> Get(CancellationToken ct) => company.GetAsync(ct);

    /// <summary>Changes all the data. 409 if another administrator has changed it in the meantime.</summary>
    [HttpPut]
    [ProducesResponseType<CompanyDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public Task<CompanyDto> Update(UpdateCompanyRequest request, CancellationToken ct) => company.UpdateAsync(request, ct);

    /// <summary>The name and the address by the VAT number, from the register of VAT payers.</summary>
    [HttpGet("registry/{vatCode}")]
    [EnableRateLimiting("registry")]
    public Task<CompanyLookupDto> Find(string vatCode, CancellationToken ct) => company.FindAsync(vatCode, ct);
}
