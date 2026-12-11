using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Naudotojai ir vaidmenys (P17): tik administratorius. Valdiklis plonas, taisyklės – AdminUserService.</summary>
[Route("api/v1/admin/users")]
[Authorize(Roles = AppRoles.Administratorius)]
public sealed class AdminUsersController(AdminUserService admin) : ApiControllerBase
{
    /// <summary>Visos paskyros su vaidmenimis ir susietu darbuotoju (P17).</summary>
    [HttpGet]
    public Task<IReadOnlyList<AdminUserDto>> List(CancellationToken ct) => admin.ListAsync(ct);

    /// <summary>Vaidmenų keitimas. Administratoriaus vaidmens sau atimti negalima (R20).</summary>
    [HttpPut("{id}/roles")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SetRoles(string id, SetRolesRequest request, CancellationToken ct)
    {
        await admin.SetRolesAsync(id, request.Roles, ct);
        return NoContent();
    }

    /// <summary>Paskyros susiejimas su darbuotoju (R20).</summary>
    [HttpPut("{id}/employee")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> LinkEmployee(string id, LinkEmployeeRequest request, CancellationToken ct)
    {
        await admin.LinkEmployeeAsync(id, request.EmployeeId, ct);
        return NoContent();
    }
}
