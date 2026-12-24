using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.OpenApi;

namespace ExpenseFlow.Tests.Integration;

/// <summary>
/// The contract between the server and its two clients. openapi.json is kept in git and the TypeScript types are made
/// from it, so a changed field shows up in the pull request and cannot break the website or the app unnoticed.
/// </summary>
/// <remarks>After changing the API: set UPDATE_CONTRACT=1, run this test, then run "npm run api:types" in web/.</remarks>
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ApiContractTests(ApiFactory factory)
{
    [Fact]
    public async Task ContractFile_MatchesTheServer()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var scope = factory.Services.CreateAsyncScope();
        var document = await scope.ServiceProvider.GetRequiredKeyedService<IOpenApiDocumentProvider>("v1").GetOpenApiDocumentAsync(ct);
        document.Servers = null; // depends on where the server runs, not part of the contract
        var actual = Normalize(await document.SerializeAsJsonAsync(OpenApiSpecVersion.OpenApi3_1, ct));

        var file = ContractPath();
        if (Environment.GetEnvironmentVariable("UPDATE_CONTRACT") == "1")
        {
            await File.WriteAllTextAsync(file, actual, ct);
        }

        Assert.True(Normalize(await File.ReadAllTextAsync(file, ct)) == actual,
            "The API no longer matches src/ExpenseFlow.Api/openapi.json. If the change is intended, run this test with UPDATE_CONTRACT=1.");
    }

    // The descriptions come from the comments in the code, and git gives those Windows line ends on Windows only
    private static string Normalize(string json) => json.ReplaceLineEndings("\n").Replace("\\r\\n", "\\n").TrimEnd() + "\n";

    private static string ContractPath() => InRepository("src", "ExpenseFlow.Api", "openapi.json");

    internal static string InRepository(params string[] path)
    {
        var folder = new DirectoryInfo(AppContext.BaseDirectory);
        while (folder is not null && !File.Exists(Path.Combine(folder.FullName, "ExpenseFlow.slnx")))
        {
            folder = folder.Parent;
        }

        Assert.NotNull(folder);
        return Path.Combine([folder.FullName, .. path]);
    }
}
