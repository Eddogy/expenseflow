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
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Tests.Integration;

// Testinės paskyros: Paulius ir Greta – darbuotojai, Eglė – jų vadovė, Gabija – buhalterė, Darius – užrakinimo testui.

/// <summary>Prisijungimas, vaidmenys ir apsauga nuo CSRF (401, 403, užrakinimas, antiforgery).</summary>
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
    public async Task Health_IsAnonymousAndHealthy() // Docker ir stebėsena tikrina sveikatą be prisijungimo
    {
        var response = await factory.CreateBrowserClient().GetAsync("/api/v1/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task HomePage_IsAnonymousHtmlInLithuanian() // serverio adresas naršyklėje – paaiškinimas, ne sausas 401
    {
        var response = await factory.CreateBrowserClient().GetAsync("/");
        var html = await response.Content.ReadAsStringAsync();

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("ExpenseFlow API", html);
        Assert.Contains("Serveris veikia", html);
    }

    [Fact]
    public async Task Login_WrongPassword_Returns401WithLithuanianMessage()
    {
        var response = await factory.CreateBrowserClient().PostAsJsonAsync("/api/v1/auth/login",
            new LoginRequest("paulius.jankauskas@logitera.lt", "Neteisingas1!"));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("Neteisingas el. paštas arba slaptažodis", await response.Content.ReadAsStringAsync());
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

        // Užrakinta paskyra gauna tą pačią žinutę, kad pagal atsakymą nebūtų galima sužinoti, ar paskyra yra
        Assert.Equal(HttpStatusCode.Unauthorized, correct.StatusCode);
        Assert.Contains("Neteisingas el. paštas arba slaptažodis", await correct.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Me_AfterLogin_ReturnsRoles()
    {
        var client = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");

        var me = await client.GetFromJsonAsync<MeDto>("/api/v1/auth/me", Json.Options);

        Assert.NotNull(me);
        Assert.Contains("Vadovas", me.Roles);
        Assert.False(me.IsPending);
    }

    [Fact]
    public async Task Post_WithCookieButWithoutXsrfHeader_Returns400() // A01/CSRF: slapukas pats savaime neleidžia keisti duomenų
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
    public async Task Payments_AsEmployee_Returns403() // R10: darbuotojas apmokėjimų eilės nemato
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await client.GetAsync("/api/v1/payments");

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task MonthlyReport_AsManager_Returns403() // mėnesio ataskaita – tik buhalteriui ir administratoriui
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
    public async Task OwnExpenses_AsAdmin_Allowed() // administratorius irgi darbuotojas: teikia savo išlaidas
    {
        var client = await factory.LoginBrowserAsync("lukas.butkus@logitera.lt");

        var mine = await client.GetAsync("/api/v1/expenses");
        var form = await client.GetAsync("/api/v1/lookups/expense-form");

        Assert.Equal(HttpStatusCode.OK, mine.StatusCode);
        Assert.Equal(HttpStatusCode.OK, form.StatusCode);
    }
}

/// <summary>Išlaidos: svetimų įrašų slėpimas (R10), dublikatai (R5), lygiagretumas (R17).</summary>
[Collection(ApiCollection.Name)]
[Trait("Category", "Integration")]
public sealed class ExpenseApiTests(ApiFactory factory)
{
    // Tikras JPEG pradžios parašas: serveris failo tipą tikrina pagal turinį, ne pagal plėtinį (R9)
    private static readonly byte[] Jpeg = TestPhoto.Jpeg();

    [Fact]
    public async Task OtherEmployeesExpense_Returns404() // R10: svetimų įrašų egzistavimas neatskleidžiamas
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
    public async Task CreateExpense_Valid_Returns201_AndDuplicate409() // R5b: sutampa darbuotojas, pardavėjas, data ir suma
    {
        var client = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");
        var request = await ValidRequestAsync(client, 23.45m, "TEST-0001");

        var created = await client.PostAsJsonAsync("/api/v1/expenses", request, Json.Options);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        // Kitas čekio Nr., bet tie patys kiti laukai – tai jau dublikatas
        var duplicate = await client.PostAsJsonAsync("/api/v1/expenses", request with { ReceiptNumber = "TEST-0002" }, Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    [Fact]
    public async Task ReceiptFile_OfColleague_Returns404_ButAuthorGetsIt() // R10: svetimo čekio failo atsisiųsti negalima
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
    public async Task Approve_WithStaleRowVersion_Returns409() // R17: kas nors kitas išlaidą pakeitė, kol vadovas ją žiūrėjo
    {
        var manager = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var item = await NextApprovableAsync(manager);
        var details = await manager.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.NotNull(details);

        // Sena versija atmetama, išlaida lieka nepatvirtinta
        var stale = await manager.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve",
            new ApproveRequest(null, [0, 0, 0, 0, 0, 0, 0, 1]), Json.Options);
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);

        var ok = await manager.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve",
            new ApproveRequest(null, details.RowVersion), Json.Options);
        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
    }

    [Fact]
    public async Task Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds() // R17: lygiagretus tvirtinimas – tikras SQL Server RowVersion
    {
        var first = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var second = await factory.LoginBrowserAsync("egle.petrauskiene@logitera.lt");
        var item = await NextApprovableAsync(first);
        var details = await first.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.NotNull(details);
        var request = new ApproveRequest(null, details.RowVersion); // abu mato tą pačią versiją

        var responses = await Task.WhenAll(
            first.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve", request, Json.Options),
            second.PostAsJsonAsync($"/api/v1/approvals/{item.Id}/approve", request, Json.Options));

        // Vienas pavyksta, kitas gauna 4xx (versija pasikeitė arba jau patvirtinta) – bet niekada ne 500
        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.NoContent);
        Assert.Single(responses, r => (int)r.StatusCode is >= 400 and < 500);
        var after = await first.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{item.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Patvirtinta, after!.Status);
        Assert.Single(after.Approvals); // sprendimas įrašytas tik vieną kartą
    }

    /// <summary>Pirma vadovo eilės išlaida su dokumentu (be dokumento tvirtinti negalima – R3).</summary>
    private static async Task<ApprovalQueueItem> NextApprovableAsync(HttpClient manager)
    {
        var queue = await manager.GetFromJsonAsync<List<ApprovalQueueItem>>("/api/v1/approvals", Json.Options);
        Assert.NotNull(queue);
        return queue.First(q => q.ReceiptCount > 0);
    }

    /// <summary>Tinkama nauja išlaida: tikras pardavėjas ir šiuo metu galiojantis projektas iš formos duomenų.</summary>
    private static async Task<ExpenseRequest> ValidRequestAsync(HttpClient client, decimal amount, string receiptNumber)
    {
        var form = await client.GetFromJsonAsync<ExpenseFormLookups>("/api/v1/lookups/expense-form", Json.Options);
        Assert.NotNull(form);
        var today = LtTime.Today(TimeProvider.System); // kaip serveris – Lietuvos laiku
        var project = form.Projects.First(p => p.StartDate <= today && (p.EndDate is null || p.EndDate >= today));
        return new ExpenseRequest(form.Vendors[0].Id, project.Id, today, amount, 21, null,
            ExpenseCategory.Maitinimas, DocumentType.KasosKvitas, "Pietūs su klientu", null, receiptNumber);
    }
}

/// <summary>Tokie pat JSON nustatymai kaip API (išvardijimai tekstu), kad testo klientas suprastų atsakymus.</summary>
internal static class Json
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
    };
}

/// <summary>Apmokėjimas per imituotą banką: numerį suteikia bankas, pasenusi versija praleidžiama (R17).</summary>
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
        // Dvi paskutinės (naujausios) – kad nesusidurtų su kitais testais, kurie ima pirmas
        var payable = queue.Where(p => p.CanPay).TakeLast(2).ToList();
        Assert.Equal(2, payable.Count);
        var (good, stale) = (payable[0], payable[1]);

        var response = await accountant.PostAsJsonAsync("/api/v1/payments/batch", new BatchPaymentRequest(
        [
            new BatchPaymentItem(good.Id, good.RowVersion),
            new BatchPaymentItem(stale.Id, [0, 0, 0, 0, 0, 0, 0, 1]), // sena versija – kažkas ją ką tik pakeitė
        ]), Json.Options);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<BatchPaymentResult>(Json.Options);
        Assert.NotNull(result);
        Assert.Equal(1, result.PaidCount);
        var paid = Assert.Single(result.Lines, l => l.Paid);
        Assert.StartsWith("BNK-", paid.PaymentReference); // numerį suteikė bankas, ne žmogus
        Assert.False(Assert.Single(result.Lines, l => !l.Paid).Paid);

        var details = await accountant.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{good.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Apmoketa, details!.Status);
        Assert.Equal(paid.PaymentReference, details.PaymentReference);
        var untouched = await accountant.GetFromJsonAsync<ExpenseDetailsDto>($"/api/v1/expenses/{stale.Id}", Json.Options);
        Assert.Equal(ExpenseStatus.Patvirtinta, untouched!.Status); // pasenusi versija neapmokėta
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
        Assert.Equal(ExpenseStatus.Apmoketa, expense.Status);
    }

    [Fact]
    public async Task PayBatch_AsEmployee_Returns403()
    {
        var worker = await factory.LoginBrowserAsync("paulius.jankauskas@logitera.lt");

        var response = await worker.PostAsJsonAsync("/api/v1/payments/batch", new BatchPaymentRequest([new BatchPaymentItem(1, [1])]), Json.Options);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }
}
