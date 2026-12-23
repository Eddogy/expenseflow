using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Tests.Support;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Demo accounts: Paulius and Greta are employees, Eglė is their manager, Gabija is the accountant, Darius is for the lockout test.

/// <summary>Signing in, roles and CSRF protection (401, 403, lockout, antiforgery).</summary>
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class AuthApiTests(ApiFactory factory)
{
    [Fact]
    public async Task Expenses_WithoutLogin_Returns401()
    {
        var response = await factory.CreateBrowserClient().GetAsync("/api/v1/expenses");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Health_IsAnonymousAndHealthy() // Docker and monitoring check the health without signing in
    {
        var response = await factory.CreateBrowserClient().GetAsync("/api/v1/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task HomePage_IsAnonymousHtmlInLithuanian() // the address of the server in a browser shows an explanation and not a bare 401
    {
        var response = await factory.CreateBrowserClient().GetAsync("/");
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("ExpenseFlow API", html);
        Assert.Contains("The server is running", html);
    }

    // A person gets a page, a program gets JSON; the typed address never appears in the page (it could carry a script)
    [Theory]
    [InlineData("/nothing-here", "text/html,application/xhtml+xml", "text/html")]
    [InlineData("/nothing-here", "application/json", "application/problem+json")]
    [InlineData("/api/v1/expenses", "text/html", "application/problem+json")]
    public async Task WrongAddress_AnswersInTheFormOfTheAsker(string path, string accept, string expectedType)
    {
        var client = factory.CreateBrowserClient();
        client.DefaultRequestHeaders.Add("Accept", accept);

        var response = await client.GetAsync($"{path}?q=<script>");
        var body = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode); // also for an unknown address: a stranger does not learn which ones exist
        Assert.Equal(expectedType, response.Content.Headers.ContentType?.MediaType);
        Assert.DoesNotContain("<script>", body);
        Assert.DoesNotContain("nothing-here", body);
    }

    [Fact]
    public async Task Login_WrongPassword_Returns401WithClearMessage()
    {
        var response = await factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("paulius.jankauskas@logitera.lt", "Neteisingas1!"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("Wrong email or password", await response.Content.ReadAsStringAsync());
    }

    // One request, two languages: an error of our own rule and an error of a form field
    [Theory]
    [InlineData("lt", "Neteisingas el. paštas arba slaptažodis.", "Įveskite el. paštą.")]
    [InlineData("en-GB,en;q=0.9", "Wrong email or password.", "Enter an email address.")]
    [InlineData("de", "Wrong email or password.", "Enter an email address.")] // other languages get English
    public async Task Errors_FollowTheLanguageOfTheRequest(string language, string ruleMessage, string fieldMessage)
    {
        var client = factory.CreateBrowserClient();
        client.DefaultRequestHeaders.Add("Accept-Language", language);

        var rule = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("nobody@logitera.lt", "WrongPassword1!"));
        var field = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("", "WrongPassword1!"));

        Assert.Equal(ruleMessage, (await rule.Content.ReadFromJsonAsync<ProblemDetails>())!.Detail);
        Assert.Contains(fieldMessage, (await field.Content.ReadFromJsonAsync<ValidationProblemDetails>())!.Errors["email"]);
    }

    [Fact]
    public async Task Login_After5WrongPasswords_AccountIsLocked_EvenWithCorrectPassword() // NF17, A07
    {
        var client = factory.CreateBrowserClient();
        var wrong = new LoginRequest("darius.stonkus@logitera.lt", "Neteisingas1!");
        for (var i = 0; i < 5; i++)
        {
            await client.PostAsJsonAsync("/api/v1/auth/login", wrong);
        }

        var correct = await client.PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("darius.stonkus@logitera.lt", ApiFactory.DemoPassword));

        // A locked account gets the same message, so that the answer does not reveal whether the account exists
        Assert.Equal(HttpStatusCode.Unauthorized, correct.StatusCode);
        Assert.Contains("Wrong email or password", await correct.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Cookies_AreAllExplainedInThePrivacyNotice() // the law asks to tell people about every cookie
    {
        var client = factory.CreateBrowserClient();
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest("paulius.jankauskas@logitera.lt", ApiFactory.DemoPassword));
        var me = await client.GetAsync("/api/v1/auth/me");
        var notice = await File.ReadAllTextAsync(ApiContractTests.InRepository("web", "src", "pages", "PrivacyPage.tsx"));

        var names = login.Headers.GetValues("Set-Cookie").Concat(me.Headers.GetValues("Set-Cookie")).Select(c => c.Split('=')[0]).Distinct().ToList();

        Assert.Equal(3, names.Count);
        Assert.All(names, name => Assert.Contains(name, notice));
    }

    [Fact]
    public async Task Me_AfterLogin_ReturnsRoles()
    {
        var client = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");

        var me = await client.GetFromJsonAsync<MeDto>("/api/v1/auth/me", Json.Options);

        Assert.NotNull(me);
        Assert.Contains(AppRoles.Manager, me.Roles);
        Assert.False(me.IsPending);
    }

    [Fact]
    public async Task Post_WithCookieButWithoutXsrfHeader_Returns400() // CSRF: the cookie alone is not enough to change data
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        client.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");

        var response = await client.PostAsync("/api/v1/auth/logout", null);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Post_WithXsrfHeader_Succeeds()
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await client.PostAsync("/api/v1/auth/logout", null);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
    }

    [Fact]
    public async Task Payments_AsEmployee_Returns403() // an employee does not see the payment queue
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await client.GetAsync("/api/v1/payments");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task MonthlyReport_AsManager_Returns403() // the monthly report is only for the accountant and the administrator
    {
        var client = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");

        var response = await client.GetAsync("/api/v1/reports/monthly?year=2026&month=9");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task ResetLink_LetsThePersonBackIn_AndChangingKeepsThisBrowserSignedIn()
    {
        const string email = "dovydas.urbonas@logitera.lt"; // used only by this test
        const string viaLink = "Per-Nuoroda1!";
        var ct = TestContext.Current.CancellationToken;
        var admin = await factory.LoginBrowserAsync("lukas.butkus@logitera.lt");
        var accounts = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/v1/admin/users", Json.Options, ct);
        var id = accounts!.Single(a => a.Email == email).Id;

        var created = await admin.PostAsync($"/api/v1/admin/users/{id}/password-reset", null, ct);
        var link = await created.Content.ReadFromJsonAsync<PasswordResetLink>(Json.Options, ct);
        var reset = await factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/reset-password",
            new ResetPasswordRequest(link!.UserId, link.Token, viaLink), ct);
        Assert.Equal(HttpStatusCode.NoContent, reset.StatusCode);
        Assert.True(created.Headers.CacheControl?.NoStore);

        var browser = await factory.LoginBrowserAsync(email, viaLink);
        var changed = await browser.PostAsJsonAsync("/api/v1/auth/change-password",
            new ChangePasswordRequest(viaLink, ApiFactory.DemoPassword), ct);

        Assert.Equal(HttpStatusCode.NoContent, changed.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await browser.GetAsync("/api/v1/auth/me", ct)).StatusCode);
    }

    [Fact]
    public async Task PasswordReset_AsManager_Returns403()
    {
        var manager = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");

        var response = await manager.PostAsync("/api/v1/admin/users/any/password-reset", null, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task OwnExpenses_AsAdmin_Allowed() // the administrator is an employee too and submits expenses
    {
        var client = await factory.LoginBrowserAsync("lukas.butkus@logitera.lt");

        var mine = await client.GetAsync("/api/v1/expenses");
        var form = await client.GetAsync("/api/v1/lookups/expense-form");

        Assert.Equal(HttpStatusCode.OK, mine.StatusCode);
        Assert.Equal(HttpStatusCode.OK, form.StatusCode);
    }
}

/// <summary>Expenses: hiding other people's records, duplicates, concurrency.</summary>
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ExpenseApiTests(ApiFactory factory)
{
    // A real JPEG signature: the server checks the type by the content and not by the extension
    private static readonly byte[] Jpeg = TestPhoto.Jpeg();

    [Fact]
    public async Task OtherEmployeesExpense_Returns404() // it is not revealed that somebody else's record exists
    {
        var worker = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        var mine = await worker.GetFromJsonAsync<ExpensePage>("/api/v1/expenses?pageSize=100", Json.Options);
        Assert.NotNull(mine);

        var accountant = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");
        var all = await accountant.GetFromJsonAsync<AllExpensesPage>("/api/v1/expenses/all?pageSize=100", Json.Options);
        Assert.NotNull(all);
        var foreign = all.Items.First(e => mine.Items.All(m => m.Id != e.Id));

        var response = await worker.GetAsync($"/api/v1/expenses/{foreign.Id}");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task CreateExpense_Valid_Returns201_AndDuplicate409() // the same employee, vendor, date and amount
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        var request = await ValidRequestAsync(client, 23.45m, "TEST-0001");

        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        // Another receipt no., but the other fields are the same: already a duplicate
        var duplicate = await client.PostAsJsonAsync("/api/v1/expenses", request with { ReceiptNumber = "TEST-0002" }, Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task ReceiptFile_OfColleague_Returns404_ButAuthorGetsIt() // somebody else's document cannot be downloaded
    {
        var author = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        var created = await author.PostAsJsonAsync("/api/v1/expenses", await ValidRequestAsync(author, 31.20m, "TEST-0100"), Json.Options);
        var expense = await created.Content.ReadFromJsonAsync<ExpenseDetailsDto>(Json.Options);
        Assert.NotNull(expense);

        using var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(Jpeg);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        form.Add(file, "File", "cekis.jpg");
        var upload = await author.PostAsync($"/api/v1/expenses/{expense.Id}/receipts", form);
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var receipt = await upload.Content.ReadFromJsonAsync<ReceiptDto>(Json.Options);
        Assert.NotNull(receipt);

        var colleague = await factory.LoginBrowserAsync("greta.rimkute@logitera.lt");

        Assert.Equal(HttpStatusCode.OK, (await author.GetAsync($"/api/v1/receipts/{receipt.Id}/file")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await colleague.GetAsync($"/api/v1/receipts/{receipt.Id}/file")).StatusCode);
    }

    [Fact]
    public async Task Approve_WithStaleRowVersion_Returns409() // somebody has changed the expense while the manager was looking at it
    {
        var manager = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var item = await NextApprovableAsync(manager);
        var details = await manager.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.NotNull(details);

        // The old version is refused and the expense stays unapproved
        var stale = await manager.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve",
            new ApproveRequest(null, [0, 0, 0, 0, 0, 0, 0, 1]), Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);

        var ok = await manager.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve",
            new ApproveRequest(null, details.RowVersion), Json.Options);
        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
    }

    [Fact]
    public async Task Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds() // parallel approval, with the real RowVersion of SQL Server
    {
        var first = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var second = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var item = await NextApprovableAsync(first);
        var details = await first.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.NotNull(details);
        var request = new ApproveRequest(null, details.RowVersion); // both see the same version

        var responses = await Task.WhenAll(
            first.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve", request, Json.Options),
            second.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve", request, Json.Options));

        // One succeeds, the other gets a 4xx (the version has changed or it is already approved), but never a 500
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.NoContent);
        Assert.Single(responses, r => (int)r.StatusCode is >= 400 and < 500);
        var after = await first.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Approved, after!.Status);
        Assert.Single(after.Approvals); // the decision is saved only once
    }

    /// <summary>The first expense with a document in the manager's queue (without a document it cannot be approved).</summary>
    private static async Task<ApprovalQueueItem> NextApprovableAsync(HttpClient manager)
    {
        var queue = await manager.GetFromJsonAsync<List<ApprovalQueueItem>>("/api/v1/approvals", Json.Options);
        Assert.NotNull(queue);
        return queue.First(q => q.ReceiptCount > 0);
    }

    /// <summary>A valid new expense: a real vendor and a project that is running now, from the data of the form.</summary>
    private static async Task<ExpenseRequest> ValidRequestAsync(HttpClient client, decimal amount, string receiptNumber)
    {
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = LtTime.Today(TimeProvider.System); // Lithuanian time, like the server
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        return new ExpenseRequest(form.Vendors[0].Id, project.Id, today, amount, 21, null,
            ExpenseCategory.Meals, DocumentType.CashReceipt, "Pietūs su klientu", null, receiptNumber);
    }
}

/// <summary>The same JSON settings as the API (enums as text), so that the test client understands the answers.</summary>
internal static class Json
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };
}

/// <summary>Paying through the simulated bank: the bank gives the number, an outdated version is skipped.</summary>
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class BankPaymentApiTests(ApiFactory factory)
{
    [Fact]
    public async Task PayBatch_BankGivesReference_AndStaleVersionIsSkipped()
    {
        var accountant = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");
        var queue = await accountant.GetFromJsonAsync<List<PaymentItem>>("/api/v1/payments", Json.Options);
        Assert.NotNull(queue);
        // The last two (the newest), so that they do not meet other tests that take the first ones
        var payable = queue.Where(p => p.CanPay).TakeLast(2).ToList();
        Assert.Equal(2, payable.Count);
        var (good, stale) = (payable[0], payable[1]);

        var response = await accountant.PostAsJsonAsync("/api/v1/payments/batch", new BatchPaymentRequest(
        [
            new BatchPaymentItem(good.Id, good.RowVersion),
            new BatchPaymentItem(stale.Id, [0, 0, 0, 0, 0, 0, 0, 1]), // an old version: somebody has just changed it
        ]), Json.Options);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<BatchPaymentResult>(Json.Options);
        Assert.NotNull(result);
        Assert.Equal(1, result.PaidCount);
        var paid = Assert.Single(result.Lines, l => l.Paid);
        Assert.StartsWith("BNK-", paid.PaymentReference); // the bank gave the number, not a person
        Assert.False(Assert.Single(result.Lines, l => !l.Paid).Paid);

        var details = await accountant.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{good.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Paid, details!.Status);
        Assert.Equal(paid.PaymentReference, details.PaymentReference);
        var untouched = await accountant.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{stale.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Approved, untouched!.Status); // the outdated version is not paid
    }

    [Fact]
    public async Task PayBatch_TwoAccountantsAtTheSameTime_MoneyLeavesOnce()
    {
        var first = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");
        var second = await factory.LoginBrowserAsync("gabija.zukauskiene@logitera.lt");
        var queue = await first.GetFromJsonAsync<List<PaymentItem>>("/api/v1/payments", Json.Options);
        // Not the first or the last two: other tests use those
        var item = queue!.Where(p => p.CanPay).SkipLast(2).Last();
        var request = new BatchPaymentRequest([new BatchPaymentItem(item.Id, item.RowVersion)]);

        var responses = await Task.WhenAll(Enumerable.Range(0, 6).Select(i =>
            (i % 2 == 0 ? first : second).PostAsJsonAsync("/api/v1/payments/batch", request, Json.Options)));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var transfer = Assert.Single(await db.BankTransfers.Where(t => t.ExpenseId == item.Id).ToListAsync(TestContext.Current.CancellationToken));
        Assert.Equal(BankTransferStatus.Accepted, transfer.Status);
        var expense = await db.Expenses.SingleAsync(e => e.Id == item.Id, TestContext.Current.CancellationToken);
        Assert.Equal(transfer.Reference, expense.PaymentReference);
        Assert.Equal(ExpenseStatus.Paid, expense.Status);
    }

    [Fact]
    public async Task PayBatch_AsEmployee_Returns403()
    {
        var worker = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await worker.PostAsJsonAsync("/api/v1/payments/batch", new BatchPaymentRequest([new BatchPaymentItem(1, [1])]), Json.Options);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
