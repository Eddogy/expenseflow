using ExpenseFlow.Api.Common;
using ExpenseFlow.Api.Services;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Users and roles, administrator only. The controller is thin, the rules are in AdminUserService.</summary>
[Route("api/v1/admin/users")]
[Authorize(Roles = AppRoles.Administrator)]
public sealed class AdminUsersController(AdminUserService admin, PasswordService passwords) : ApiControllerBase
{
    /// <summary>All accounts with their roles and linked employee.</summary>
    [HttpGet]
    public Task<IReadOnlyList<AdminUserDto>> List(CancellationToken ct) => admin.ListAsync(ct);

    /// <summary>Changes the roles. Administrators cannot take the administrator role away from themselves.</summary>
    [HttpPut("{id}/roles")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SetRoles(string id, SetRolesRequest request, CancellationToken ct)
    {
        await admin.SetRolesAsync(id, request.Roles, ct);
        return NoContent();
    }

    /// <summary>Links an account with an employee.</summary>
    [HttpPut("{id}/employee")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> LinkEmployee(string id, LinkEmployeeRequest request, CancellationToken ct)
    {
        await admin.LinkEmployeeAsync(id, request.EmployeeId, ct);
        return NoContent();
    }

    /// <summary>One-time link for a new password. Ends the person's sessions; the administrator never learns the password.</summary>
    [HttpPost("{id}/password-reset")]
    [ProducesResponseType<PasswordResetLink>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    public async Task<PasswordResetLink> CreatePasswordReset(string id, CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store"; // the token must not stay in any cache
        return await passwords.CreateResetLinkAsync(id, ct);
    }
}
