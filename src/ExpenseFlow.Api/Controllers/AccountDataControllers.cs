using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Pradžios puslapis: darbų sąrašas, skaičiai ir kortelės pagal prisijungusio žmogaus vaidmenį.</summary>
[Route("api/v1/dashboard")]
[Authorize(Roles = AppRoles.AnyRole)]
public sealed class DashboardController(IDashboardService dashboard) : ApiControllerBase
{
    /// <summary>Pradžios puslapio (P3) duomenys pagal prisijungusio žmogaus vaidmenį: laukiantys darbai ir skaičiai.</summary>
    [HttpGet]
    public async Task<DashboardDto> Get(CancellationToken ct) => await dashboard.GetAsync(ct);
}

/// <summary>Mano duomenys: kiekvienas mato tik SAVO duomenis (nėra jokio „id“ parametro, todėl svetimų paprašyti neįmanoma).</summary>
[Route("api/v1/me")]
[Authorize(Roles = AppRoles.AnyRole)]
public sealed class MeController(IMyDataService myData) : ApiControllerBase
{
    /// <summary>Visi prisijungusio žmogaus asmeniniai duomenys (BDAR – teisė susipažinti su savo duomenimis).</summary>
    [HttpGet("data")]
    public async Task<MyDataDto> Data(CancellationToken ct) => await myData.GetAsync(ct);
}

/// <summary>Audito žurnalas – tik skaitymas (buhalteris ir administratorius).</summary>
[Route("api/v1/audit")]
[Authorize(Roles = AppRoles.CatalogViewers)]
public sealed class AuditController(IAuditQueryService audit) : ApiControllerBase
{

    /// <summary>Naudotojai, turintys įrašų (filtro sąrašui).</summary>
    [HttpGet("users")]
    public async Task<IReadOnlyList<AuditUserDto>> Users(CancellationToken ct) => await audit.UsersAsync(ct);

    /// <summary>Audito žurnalo įrašai (P16) su filtrais: laikotarpis, naudotojas, veiksmas; puslapiais po 50.</summary>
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
