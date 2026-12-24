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
            "API of a system for recording and approving employee expenses. Every error has the same ProblemDetails format " +
            "(application/problem+json): 400 – wrong field values, 401 – not signed in, 403 – not allowed, " +
            "404 – not found (or belongs to someone else), 409 – conflict, 429 – too many attempts. Messages follow the Accept-Language header (en, lt).";
        return Task.CompletedTask;
    }
}

/// <summary>The Bearer scheme, so that the page of the description (ApiDocsPage) accepts a JWT from POST /api/v1/auth/token.</summary>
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
            Description = "Access token of the mobile app from POST /api/v1/auth/token (the website uses a cookie).",
        };

        document.Security =
        [
            new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference("Bearer", document)] = [] },
        ];
        return Task.CompletedTask;
    }
}

/// <summary>
/// Adds the error answers (400, 401, 403, 404, 429), worked out from the attributes and parameters of each action, so that
/// the description cannot differ from what the API does. Answers described by the action itself stay as they are.
/// </summary>
public sealed class ErrorResponsesTransformer : IOpenApiOperationTransformer
{
    public async Task TransformAsync(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        var metadata = context.Description.ActionDescriptor.EndpointMetadata;

        // The fallback policy: without [AllowAnonymous] a person must sign in
        var needsLogin = !metadata.OfType<IAllowAnonymous>().Any();
        // 403 only when the action is limited to some roles
        var hasRoles = metadata.OfType<IAuthorizeData>().Any(a => !string.IsNullOrEmpty(a.Roles));
        // An Id in the route: the item may not exist, or it may be somebody else's → 404
        var parameters = context.Description.ParameterDescriptions;
        var hasRouteId = parameters.Any(p => p.Source == BindingSource.Path);
        // 400 only when there is a body or filters (a plain {id:int} never returns 400)
        var hasInput = parameters.Any(p => p.Source != BindingSource.Path && p.Source != BindingSource.Special);
        var rateLimited = metadata.OfType<EnableRateLimitingAttribute>().Any();

        if (hasInput) await AddAsync(StatusCodes.Status400BadRequest, "Wrong field values.", typeof(ValidationProblemDetails));
        if (needsLogin) await AddAsync(StatusCodes.Status401Unauthorized, "Not signed in, or the session has ended.", typeof(ProblemDetails));
        if (needsLogin && hasRoles) await AddAsync(StatusCodes.Status403Forbidden, "This role may not do this.", typeof(ProblemDetails));
        if (hasRouteId) await AddAsync(StatusCodes.Status404NotFound, "The record does not exist or belongs to someone else.", typeof(ProblemDetails));
        if (rateLimited) await AddAsync(StatusCodes.Status429TooManyRequests, "Too many attempts: wait a minute.", typeof(ProblemDetails));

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
