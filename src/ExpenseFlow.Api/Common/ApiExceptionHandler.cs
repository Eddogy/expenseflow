using ExpenseFlow.Application.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Common;

/// <summary>Turns an exception of a service into the same kind of ProblemDetails answer, so controllers need no try/catch.</summary>
public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        // The client cancelled the request: not an error of the server
        if (exception is OperationCanceledException)
        {
            return true;
        }

        var (status, title) = exception switch
        {
            // A unique index was violated because two users wrote at the same time: a conflict, not a 500
            DbUpdateException { InnerException: Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 } } =>
                (StatusCodes.Status409Conflict, "Conflict"),
            BusinessRuleException => (StatusCodes.Status400BadRequest, "The data is not valid"),
            AuthenticationFailedException => (StatusCodes.Status401Unauthorized, "Not signed in"),
            ForbiddenException => (StatusCodes.Status403Forbidden, "Not allowed"),
            NotFoundException => (StatusCodes.Status404NotFound, "Not found"),
            ConflictException => (StatusCodes.Status409Conflict, "Conflict"),
            UnavailableException => (StatusCodes.Status503ServiceUnavailable, "The bank is not answering"),
            _ => (StatusCodes.Status500InternalServerError, "Server error"),
        };

        // Forbidden actions go to the log, without personal data
        if (status == StatusCodes.Status403Forbidden)
        {
            logger.LogWarning("Forbidden: {Method} {Path}", context.Request.Method, context.Request.Path);
        }

        // 500: the real reason goes only to the log, so that the inside of the system is not revealed
        var detail = status == StatusCodes.Status500InternalServerError
            ? Texts.Get("Something went wrong on the server. Try again.")
            : exception is DbUpdateException ? Texts.Get("This record already exists.") : exception.Message;
        if (status == StatusCodes.Status500InternalServerError)
        {
            logger.LogError(exception, "Unexpected server error");
        }

        // An error with a field has the same format as the automatic 400, so the website can show it next to the field
        ProblemDetails problem = exception is BusinessRuleException { Field: { } field }
            ? new ValidationProblemDetails(new Dictionary<string, string[]> { [field] = [exception.Message] })
            : new ProblemDetails();
        problem.Status = status;
        problem.Title = Texts.Get(title);
        problem.Detail = detail;

        context.Response.StatusCode = status;
        // GetType(), otherwise the "errors" of ValidationProblemDetails would not be written
        await context.Response.WriteAsJsonAsync(problem, problem.GetType(), cancellationToken: ct);
        return true;
    }
}
