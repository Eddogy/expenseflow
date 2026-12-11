using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ExpenseFlow.Api.Common;

/// <summary>Veiksmas be antiforgery patikros (pvz., prisijungimas – sesijos dar nėra).</summary>
[AttributeUsage(AttributeTargets.Method | AttributeTargets.Class)]
public sealed class SkipAntiforgeryAttribute : Attribute;

/// <summary>CSRF apsauga: keičiančioms užklausoms su slapuku reikia antraštės X-XSRF-TOKEN.</summary>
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

        // Bearer užklausos praleidžiamos: JWT naršyklė pati neprideda, o su šia antrašte slapukas nevertinamas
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
                Title = "Saugumo žetonas negalioja – atnaujinkite puslapį.",
            })
            {
                StatusCode = StatusCodes.Status400BadRequest,
            };
        }
    }
}
