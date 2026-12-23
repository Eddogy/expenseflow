using ExpenseFlow.Application.Common;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ExpenseFlow.Api.Common;

/// <summary>An action without the antiforgery check (e.g. signing in, when there is no session yet).</summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class SkipAntiforgeryAttribute : Attribute;

/// <summary>CSRF protection: requests that change something with the cookie need the header X-XSRF-TOKEN.</summary>
public sealed class CookieAntiforgeryFilter(IAntiforgery antiforgery) : IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var request = context.HttpContext.Request;
        if (HttpMethods.IsGet(request.Method) || HttpMethods.IsHead(request.Method) ||
            HttpMethods.IsOptions(request.Method) || HttpMethods.IsTrace(request.Method))
        {
            return;
        }

        // Bearer requests pass: a browser never adds a JWT by itself, and with this header the cookie is ignored
        if (request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.Ordinal))
        {
            return;
        }

        if (context.ActionDescriptor.EndpointMetadata.OfType<SkipAntiforgeryAttribute>().Any())
        {
            return;
        }

        if (!await antiforgery.IsRequestValidAsync(context.HttpContext))
        {
            context.Result = new ObjectResult(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = Texts.Get("The data is not valid"),
                Detail = Texts.Get("The security token has expired. Refresh the page."),
            })
            {
                StatusCode = StatusCodes.Status400BadRequest,
            };
        }
    }
}
