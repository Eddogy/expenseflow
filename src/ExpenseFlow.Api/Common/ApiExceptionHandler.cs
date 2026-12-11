using ExpenseFlow.Application.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Common;

/// <summary>Serviso išimtis paverčia vienodu ProblemDetails atsakymu, todėl valdikliams nereikia try/catch.</summary>
public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        // Klientas nutraukė užklausą – tai ne serverio klaida
        if (exception is OperationCanceledException)
        {
            return true;
        }

        var (status, title) = exception switch
        {
            // Unikalaus indekso pažeidimas, kai du naudotojai rašo vienu metu – tai konfliktas, ne 500
            DbUpdateException { InnerException: Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 } } =>
                (StatusCodes.Status409Conflict, "Konfliktas"),
            BusinessRuleException => (StatusCodes.Status400BadRequest, "Netinkami duomenys"),
            AuthenticationFailedException => (StatusCodes.Status401Unauthorized, "Neautentifikuota"),
            ForbiddenException => (StatusCodes.Status403Forbidden, "Draudžiama"),
            NotFoundException => (StatusCodes.Status404NotFound, "Nerasta"),
            ConflictException => (StatusCodes.Status409Conflict, "Konfliktas"),
            _ => (StatusCodes.Status500InternalServerError, "Serverio klaida"),
        };

        // Uždrausti veiksmai žurnale, be asmens duomenų (A09)
        if (status == StatusCodes.Status403Forbidden)
        {
            logger.LogWarning("Uždrausta: {Method} {Path}", context.Request.Method, context.Request.Path);
        }

        // 500: tikroji priežastis tik žurnale, kad neatskleistume vidaus
        var detail = status == StatusCodes.Status500InternalServerError
            ? "Įvyko netikėta klaida. Bandykite dar kartą."
            : exception is DbUpdateException ? "Toks įrašas jau yra." : exception.Message;
        if (status == StatusCodes.Status500InternalServerError)
        {
            logger.LogError(exception, "Netikėta serverio klaida");
        }

        // Klaida su lauku – tokiu pat formatu kaip automatinis 400, kad svetainė ją parodytų prie lauko
        ProblemDetails problem = exception is BusinessRuleException { Field: { } field }
            ? new ValidationProblemDetails(new Dictionary<string, string[]> { [field] = [exception.Message] })
            : new ProblemDetails();
        problem.Status = status;
        problem.Title = title;
        problem.Detail = detail;

        context.Response.StatusCode = status;
        // GetType(), kitaip ValidationProblemDetails „errors“ nebūtų įrašyti
        await context.Response.WriteAsJsonAsync(problem, problem.GetType(), cancellationToken: ct);
        return true;
    }
}
