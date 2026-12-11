using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.OpenApi;

namespace ExpenseFlow.Api.Common;

public sealed class ApiInfoTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        document.Info ??= new OpenApiInfo();
        document.Info.Title = "ExpenseFlow API";
        document.Info.Version = "v1";
        document.Info.Description =
            "Darbuotojų išlaidų apskaitos ir tvirtinimo sistemos API. Klaidos grąžinamos vienodu ProblemDetails formatu " +
            "(application/problem+json): 400 – laukų klaidos, 401 – neprisijungta, 403 – nepakanka teisių, " +
            "404 – nerasta (arba svetima), 409 – konfliktas, 429 – per daug bandymų.";
        return Task.CompletedTask;
    }
}

/// <summary>Bearer schema, kad Swagger UI ir Scalar leistų įklijuoti JWT iš POST /api/v1/auth/token.</summary>
public sealed class BearerSecuritySchemeTransformer : IOpenApiDocumentTransformer
{
    public Task TransformAsync(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            Description = "Programėlės prieigos žetonas iš POST /api/v1/auth/token (svetainė naudoja slapuką).",
        };

        document.Security =
        [
            new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference("Bearer", document)] = [] },
        ];
        return Task.CompletedTask;
    }
}

/// <summary>
/// Prideda klaidų atsakymus (400, 401, 403, 404, 429), išvestus iš veiksmo atributų ir parametrų, kad aprašas
/// nenukryptų nuo tikros elgsenos. Paties veiksmo aprašyti atsakymai nekeičiami.
/// </summary>
public sealed class ErrorResponsesTransformer : IOpenApiOperationTransformer
{
    public async Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;

        // Fallback policy: be [AllowAnonymous] reikia prisijungti
        var needsLogin = !metadata.OfType<IAllowAnonymous>().Any();
        // 403 – tik kai veiksmas riboja vaidmenimis
        var hasRoles = metadata.OfType<IAuthorizeData>().Any(a => !string.IsNullOrEmpty(a.Roles));
        // Id maršrute: įrašo gali nebūti arba jis svetimas → 404
        var parameters = context.Description.ParameterDescriptions;
        var hasRouteId = parameters.Any(p => p.Source == BindingSource.Path);
        // 400 – tik kai yra užklausos turinys ar filtrai (vien {id:int} 400 negrąžina)
        var hasInput = parameters.Any(p => p.Source != BindingSource.Path && p.Source != BindingSource.Special);
        var rateLimited = metadata.OfType<EnableRateLimitingAttribute>().Any();

        if (hasInput) await AddAsync(StatusCodes.Status400BadRequest, "Neteisingi duomenys (laukų klaidos).", typeof(ValidationProblemDetails));
        if (needsLogin) await AddAsync(StatusCodes.Status401Unauthorized, "Neprisijungta arba sesija pasibaigė.", typeof(ProblemDetails));
        if (needsLogin && hasRoles) await AddAsync(StatusCodes.Status403Forbidden, "Šio vaidmens naudotojui veiksmas draudžiamas.", typeof(ProblemDetails));
        if (hasRouteId) await AddAsync(StatusCodes.Status404NotFound, "Įrašo nėra arba jis svetimas.", typeof(ProblemDetails));
        if (rateLimited) await AddAsync(StatusCodes.Status429TooManyRequests, "Per daug bandymų – palaukite minutę.", typeof(ProblemDetails));

        async Task AddAsync(int status, string description, Type bodyType)
        {
            operation.Responses ??= [];
            var key = status.ToString(System.Globalization.CultureInfo.InvariantCulture);
            if (operation.Responses.ContainsKey(key)) return;

            var schema = await context.GetOrCreateSchemaAsync(bodyType, null, cancellationToken);
            operation.Responses[key] = new OpenApiResponse
            {
                Description = description,
                Content = new Dictionary<string, OpenApiMediaType>
                {
                    ["application/problem+json"] = new OpenApiMediaType { Schema = schema },
                },
            };
        }
    }
}
