using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>The home page: tasks, numbers and cards for the role of the signed-in person.</summary>
[Route("api/v1/dashboard")]
[Authorize(Roles = AppRoles.AnyRole)]
public sealed class DashboardController(IDashboardService dashboard, IWaitingTimeService waitingTimes) : ApiControllerBase
{
    /// <summary>The home page for the role of the signed-in person: waiting tasks and numbers.</summary>
    [HttpGet]
    public async Task<DashboardDto> Get(CancellationToken ct) => await dashboard.GetAsync(ct);

    /// <summary>How many days the money usually takes to come back, and on which step it waits.</summary>
    [HttpGet("waiting-times")]
    public async Task<WaitingTimesDto> WaitingTimes(CancellationToken ct) => await waitingTimes.GetAsync(ct);
}

/// <summary>My data: people see only their OWN data (there is no "id" parameter, so nobody can ask for somebody else's).</summary>
[Route("api/v1/me")]
[Authorize(Roles = AppRoles.AnyRole)]
public sealed class MeController(IMyDataService myData) : ApiControllerBase
{
    /// <summary>All personal data of the signed-in person (GDPR: the right of access to one's own data).</summary>
    [HttpGet("data")]
    public async Task<MyDataDto> Data(CancellationToken ct) => await myData.GetAsync(ct);
}

/// <summary>The audit log, read only (administrator). It also has the actions of accountants, so they do not check themselves.</summary>
[Route("api/v1/audit")]
[Authorize(Roles = AppRoles.Administrator)]
public sealed class AuditController(IAuditQueryService audit) : ApiControllerBase
{
    /// <summary>Users who have entries (for the list of the filter).</summary>
    [HttpGet("users")]
    public async Task<IReadOnlyList<AuditUserDto>> Users(CancellationToken ct) => await audit.UsersAsync(ct);

    /// <summary>Entries of the audit log, filtered by period, user and action; 50 per page.</summary>
    [HttpGet]
    public async Task<AuditPage> List(
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        [FromQuery] string? userId,
        [FromQuery(Name = "action")] string? auditAction,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 50,
        CancellationToken ct = default) =>
        await audit.ListAsync(new AuditFilter(from, to, userId, auditAction, page, pageSize), ct);
}
