using ExpenseFlow.Api.Common;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;

namespace ExpenseFlow.Tests.Services;

// CSRF protection: requests that change something without a valid token are refused, reading and [SkipAntiforgery] pass.
public class CookieAntiforgeryFilterTests
{
    private sealed class FakeAntiforgery(bool valid) : IAntiforgery
    {
        public AntiforgeryTokenSet GetAndStoreTokens(HttpContext httpContext) => new("r", "c", "f", "h");
        public AntiforgeryTokenSet GetTokens(HttpContext httpContext) => new("r", "c", "f", "h");
        public Task<bool> IsRequestValidAsync(HttpContext httpContext) => Task.FromResult(valid);
        public Task ValidateRequestAsync(HttpContext httpContext) => Task.CompletedTask;
        public void SetCookieTokenAndHeader(HttpContext httpContext) { }
    }

    private static async Task<IActionResult?> RunAsync(string method, bool tokenValid, bool skip = false)
    {
        var http = new DefaultHttpContext();
        http.Request.Method = method;
        var descriptor = new ActionDescriptor();
        if (skip)
        {
            descriptor.EndpointMetadata = [new SkipAntiforgeryAttribute()];
        }

        var context = new AuthorizationFilterContext(new ActionContext(http, new RouteData(), descriptor), []);
        await new CookieAntiforgeryFilter(new FakeAntiforgery(tokenValid)).OnAuthorizationAsync(context);
        return context.Result;
    }

    [Theory]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public async Task ChangingRequest_WithoutValidToken_IsRejectedWith400(string method)
    {
        var result = Assert.IsType<ObjectResult>(await RunAsync(method, tokenValid: false));
        Assert.Equal(400, result.StatusCode);
    }

    [Fact]
    public async Task ChangingRequest_WithValidToken_Passes() => Assert.Null(await RunAsync("POST", tokenValid: true));

    [Fact]
    public async Task ReadRequest_NeedsNoToken() => Assert.Null(await RunAsync("GET", tokenValid: false));

    [Fact]
    public async Task SkipAntiforgery_Action_NeedsNoToken() => Assert.Null(await RunAsync("POST", tokenValid: false, skip: true));
}
