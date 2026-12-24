using System.Security.Claims;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Common;

/// <summary>The signed-in user from the cookie or the JWT; the linked employee is loaded once per request.</summary>
public sealed class CurrentUser(IHttpContextAccessor accessor, IAppDbContext db) : ICurrentUser
{
    private CurrentEmployee? _employee;
    private bool _employeeLoaded;

    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    // The cookie has ClaimTypes.*, the JWT has "sub" and "email" (claim names are not renamed)
    public string? UserId => Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Principal?.FindFirstValue("sub");

    public string? Email => Principal?.FindFirstValue(ClaimTypes.Email) ?? Principal?.FindFirstValue("email");

    // Only known roles, anything else is ignored
    public IReadOnlyList<string> Roles => AppRoles.All.Where(IsInRole).ToList();

    public bool IsInRole(string role) => Principal?.IsInRole(role) ?? false;

    public async Task<CurrentEmployee?> GetEmployeeAsync(CancellationToken ct = default)
    {
        if (_employeeLoaded)
        {
            return _employee;
        }

        var userId = UserId;
        _employee = userId is null
            ? null
            : await db.Employees.AsNoTracking()
                .Where(e => e.IdentityUserId == userId)
                .Select(e => new CurrentEmployee(e.Id, e.FirstName + " " + e.LastName, e.IsActive))
                .FirstOrDefaultAsync(ct);
        _employeeLoaded = true;
        return _employee;
    }
}
