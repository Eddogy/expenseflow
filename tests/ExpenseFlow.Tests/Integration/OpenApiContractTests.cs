using System.Text.Json;
using Microsoft.AspNetCore.Hosting;

namespace ExpenseFlow.Tests.Integration;

// The OpenAPI description must be complete: every action is described, and the error codes match what the API does.

[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class OpenApiContractTests(ApiFactory factory)
{
    private async Task<JsonElement> LoadDescriptionAsync()
    {
        // The description is off in the test environment, so this test switches it on with its own setting
        using var openFactory = factory.WithWebHostBuilder(b => b.UseSetting("OpenApi:Enabled", "true"));
        var json = await openFactory.CreateClient().GetStringAsync("/openapi/v1.json");
        return JsonDocument.Parse(json).RootElement.Clone();
    }

    private static IEnumerable<(string Path, string Method, JsonElement Operation)> Operations(JsonElement doc) =>
        doc.GetProperty("paths").EnumerateObject()
            .SelectMany(p => p.Value.EnumerateObject().Select(m => (p.Name, m.Name, m.Value)));

    [Fact]
    public async Task EveryOperation_HasDescription()
    {
        var doc = await LoadDescriptionAsync();

        var missing = Operations(doc)
            .Where(o => !o.Operation.TryGetProperty("summary", out _) && !o.Operation.TryGetProperty("description", out _))
            .Select(o => $"{o.Method.ToUpperInvariant()} {o.Path}")
            .ToList();

        Assert.True(missing.Count == 0, "Actions without a description (/// comment): " + string.Join(", ", missing));
    }

    [Fact]
    public async Task ProtectedOperations_Document401_AndRoleOnesDocument403()
    {
        var doc = await LoadDescriptionAsync();

        // Signing in, the state of the server and the first start are the only actions without a 401
        var anonymous = new[] { "/api/v1/auth/login", "/api/v1/auth/logout", "/api/v1/auth/register", "/api/v1/auth/reset-password",
            "/api/v1/auth/token", "/api/v1/auth/refresh", "/api/v1/auth/revoke",
            "/api/v1/auth/company", "/api/v1/auth/company/phone", "/api/v1/auth/company/token", "/api/v1/health", "/api/v1/setup", "/api/v1/setup/company" };
        foreach (var (path, method, op) in Operations(doc).Where(o => !anonymous.Contains(o.Path)))
        {
            Assert.True(op.GetProperty("responses").TryGetProperty("401", out _), $"{method} {path} has no 401");
        }

        // An example: only the accountant changes vendors (403), a missing record (404)
        var deleteVendor = doc.GetProperty("paths").GetProperty("/api/v1/vendors/{id}").GetProperty("delete").GetProperty("responses");
        foreach (var code in new[] { "204", "401", "403", "404", "409" })
        {
            Assert.True(deleteVendor.TryGetProperty(code, out _), $"DELETE /vendors/{{id}} has no {code}");
        }
    }

    [Fact]
    public async Task LoginTokenAndRefresh_DocumentRateLimit429()
    {
        var doc = await LoadDescriptionAsync();

        foreach (var path in new[] { "/api/v1/auth/login", "/api/v1/auth/token", "/api/v1/auth/company/token", "/api/v1/auth/refresh", "/api/v1/auth/change-password", "/api/v1/auth/reset-password" })
        {
            var responses = doc.GetProperty("paths").GetProperty(path).GetProperty("post").GetProperty("responses");
            Assert.True(responses.TryGetProperty("429", out _), $"{path} has no 429");
        }
    }

    [Fact]
    public async Task Description_HasBearerSecurityScheme() // the "Authorize" button of Swagger UI and Scalar
    {
        var doc = await LoadDescriptionAsync();

        var scheme = doc.GetProperty("components").GetProperty("securitySchemes").GetProperty("Bearer");

        Assert.Equal("bearer", scheme.GetProperty("scheme").GetString());
        Assert.Equal("JWT", scheme.GetProperty("bearerFormat").GetString());
    }
}
