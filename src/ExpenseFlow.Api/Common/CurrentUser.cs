using System.Security.Claims;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Api.Common;

/// <summary>Prisijungęs naudotojas iš slapuko arba JWT; susietas darbuotojas užkraunamas kartą per užklausą.</summary>
public sealed class CurrentUser(IHttpContextAccessor accessor, IAppDbContext db) : ICurrentUser
{
    private CurrentEmployee? _employee;
    private bool _employeeLoaded;

    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    // Slapuke – ClaimTypes.*, JWT – „sub“ ir „email“ (teiginių vardai nekeičiami)
    public string? UserId => Principal?.FindFirstValue(ClaimTypes.NameIdentifier) ?? Principal?.FindFirstValue("sub");

    public string? Email => Principal?.FindFirstValue(ClaimTypes.Email) ?? Principal?.FindFirstValue("email");

    // Tik žinomi vaidmenys – svetimi ignoruojami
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
