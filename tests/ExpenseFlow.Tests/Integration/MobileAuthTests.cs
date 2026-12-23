using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Signing in from the app (JWT): access token, refresh token, rotation, revocation.

[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class MobileAuthTests(ApiFactory factory)
{
    private const string Email = "paulius.jankauskas@logitera.lt";

    private async Task<TokenResponse> LoginAsync(HttpClient client, string email = Email)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/token", new LoginRequest(email, ApiFactory.DemoPassword));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<TokenResponse>())!;
    }

    [Fact]
    public async Task Token_WithValidPassword_ReturnsAccessAndRefreshTokens()
    {
        var tokens = await LoginAsync(factory.CreateBrowserClient());

        Assert.Equal(15 * 60, tokens.ExpiresIn);
        Assert.Equal(3, tokens.AccessToken.Split('.').Length); // JWT = header.content.signature
        Assert.False(string.IsNullOrWhiteSpace(tokens.RefreshToken));
    }

    [Fact]
    public async Task Token_WithWrongPassword_Returns401()
    {
        var response = await factory.CreateBrowserClient()
            .PostAsJsonAsync("/api/v1/auth/token", new LoginRequest(Email, "Neteisingas1!"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task BearerToken_GivesAccessToApi_WithoutCookie()
    {
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        var response = await client.GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task BearerToken_KeepsRoles_ForbiddenWhereRoleIsMissing()
    {
        // Roles in a JWT are checked like those of a cookie: an employee has no accountant's rights
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);

        var response = await client.GetAsync("/api/v1/expenses/all");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Theory]
    [InlineData("tai.nera.zetonas")]
    [InlineData("")]
    public async Task InvalidBearerToken_Returns401(string token)
    {
        var client = factory.CreateBrowserClient();
        client.DefaultRequestHeaders.TryAddWithoutValidation("Authorization", "Bearer " + token);

        var response = await client.GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task TamperedBearerToken_Returns401() // the signature: the server does not accept changed content
    {
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client);
        var parts = tokens.AccessToken.Split('.');
        var forged = $"{parts[0]}.{parts[1]}x.{parts[2]}";
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", forged);

        var response = await client.GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Refresh_Rotates_AndReuseAfterSuccessorIsUsedRevokesAllSessions()
    {
        var client = factory.CreateBrowserClient();
        var first = await LoginAsync(client);

        var refreshed = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(first.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var second = (await refreshed.Content.ReadFromJsonAsync<TokenResponse>())!;
        Assert.NotEqual(first.RefreshToken, second.RefreshToken);

        // Grace period: if the answer was lost, the old token returns the same successor
        var retried = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(first.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, retried.StatusCode);
        Assert.Equal(second.RefreshToken, (await retried.Content.ReadFromJsonAsync<TokenResponse>())!.RefreshToken);

        // After the successor has been used, the old token again is a sign of theft: all sessions are revoked
        var third = (await (await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(second.RefreshToken)))
            .Content.ReadFromJsonAsync<TokenResponse>())!;
        var reused = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(first.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, reused.StatusCode);
        var afterTheft = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(third.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, afterTheft.StatusCode);
    }

    [Fact]
    public async Task Refresh_ParallelRequestsWithSameToken_AllGetSameSuccessor() // atomic rotation: only one wins
    {
        var first = await LoginAsync(factory.CreateBrowserClient(), "greta.rimkute@logitera.lt");

        var responses = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ =>
            factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(first.RefreshToken))));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var tokens = await Task.WhenAll(responses.Select(r => r.Content.ReadFromJsonAsync<TokenResponse>()));
        Assert.Single(tokens.Select(t => t!.RefreshToken).Distinct());
    }

    [Fact]
    public async Task Refresh_WithUnknownToken_Returns401()
    {
        var response = await factory.CreateBrowserClient()
            .PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest("nezinomas-zetonas"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Revoke_MakesRefreshTokenUseless()
    {
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client);

        var revoke = await client.PostAsJsonAsync("/api/v1/auth/revoke", new RefreshRequest(tokens.RefreshToken));
        Assert.Equal(HttpStatusCode.NoContent, revoke.StatusCode);

        var refresh = await client.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(tokens.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
    }

    [Fact]
    public async Task BearerPost_DoesNotNeedAntiforgeryToken() // the CSRF token is only for a cookie session
    {
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);

        // An empty body → 400 (field error), not a 400 about an expired security token
        var response = await client.PostAsJsonAsync("/api/v1/expenses", new { });
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.DoesNotContain("security token", body);
    }

    [Fact]
    public async Task AccessToken_AfterSecurityStampChange_Returns401() // a change of roles or password ends the session of the app too
    {
        const string email = "ugne.zukaite@logitera.lt";
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client, email);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/expenses")).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
            await users.UpdateSecurityStampAsync((await users.FindByEmailAsync(email))!);
        }

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/expenses")).StatusCode);
    }

    [Fact]
    public async Task AccessToken_OfDeactivatedEmployee_Returns401() // an employee made inactive loses access at once
    {
        const string email = "lina.zukaite@logitera.lt";
        var client = factory.CreateBrowserClient();
        var tokens = await LoginAsync(client, email);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IAppDbContext>();
        var userId = (await scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>().FindByEmailAsync(email))!.Id;
        await db.Employees.Where(e => e.IdentityUserId == userId).ExecuteUpdateAsync(s => s.SetProperty(e => e.IsActive, false));
        try
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/expenses")).StatusCode);
        }
        finally
        {
            await db.Employees.Where(e => e.IdentityUserId == userId).ExecuteUpdateAsync(s => s.SetProperty(e => e.IsActive, true));
        }
    }

    [Fact]
    public async Task Refresh_AfterRevoke_DoesNotRevokeOtherDevices() // signing out on one device does not sign out another
    {
        var phone = factory.CreateBrowserClient();
        var tablet = factory.CreateBrowserClient();
        var phoneTokens = await LoginAsync(phone, "gabija.zukauskiene@logitera.lt");
        var tabletTokens = await LoginAsync(tablet, "gabija.zukauskiene@logitera.lt");

        await phone.PostAsJsonAsync("/api/v1/auth/revoke", new RefreshRequest(phoneTokens.RefreshToken));
        var late = await phone.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(phoneTokens.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, late.StatusCode);

        var other = await tablet.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(tabletTokens.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, other.StatusCode);
    }
}
