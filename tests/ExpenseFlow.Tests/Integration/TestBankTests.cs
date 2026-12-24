using System.Net;
using System.Text;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Integration;

// Both sides of the conversation at once: our gateway and the real test bank. No Docker needed, so these run with the unit tests.
public sealed class TestBankTests(BankHost bank) : IClassFixture<BankHost>
{
    private static BankOrder NewOrder(params string[] ibans)
    {
        var number = "EF-" + Guid.NewGuid().ToString("N")[..12];
        return new BankOrder(7, number, new BankOrderPayer("Logitera, UAB", "LT781000022202000300", ""), [.. (ibans is [] ? ["LT121000011101001000", "LT781000022202000300"] : ibans)
            .Select((iban, i) => new BankOrderLine($"{number}-{i + 1}", "Eglė Žukauskienė", iban, 12.40m + i, "Išlaida nr. 5"))]);
    }

    private async Task<(BankOrder Order, BankPayment Payment)> StartAsync(params string[] ibans)
    {
        var order = NewOrder(ibans);
        return (order, await bank.Gateway().StartAsync(order));
    }

    private async Task<TransferAnswerKind[]> AskAsync(BankPayment payment) =>
        [.. (await bank.Gateway().AskAsync(payment.Id)).Select(a => a.Kind)];

    [Fact]
    public async Task BeforeConfirming_NothingIsPaid()
    {
        var (_, payment) = await StartAsync();

        Assert.Equal([TransferAnswerKind.NotConfirmed, TransferAnswerKind.NotConfirmed], await AskAsync(payment));
    }

    [Fact]
    public async Task Confirmed_EveryTransferGetsANumber_AndThePersonComesBack()
    {
        var (order, payment) = await StartAsync();

        Assert.Equal(BankHost.ReturnUrl + "/7", await bank.PressAsync(payment.ConfirmUrl, "Confirm"));

        var answers = await bank.Gateway().AskAsync(payment.Id);
        Assert.Equal(order.Lines.Select(l => l.EndToEndId), answers.Select(a => a.EndToEndId));
        Assert.All(answers, a =>
        {
            Assert.Equal(TransferAnswerKind.Paid, a.Kind);
            Assert.StartsWith("BNK-", a.Reference);
        });
    }

    [Fact]
    public async Task OneWrongAccount_TheOthersArePaid()
    {
        var (_, payment) = await StartAsync();
        await bank.PressAsync(payment.ConfirmUrl, "Confirm", "wrong-account");

        var answers = await bank.Gateway().AskAsync(payment.Id);

        Assert.Equal([TransferAnswerKind.Refused, TransferAnswerKind.Paid], answers.Select(a => a.Kind));
        Assert.Contains("Check the IBAN", answers[0].Reason!.English);
    }

    [Fact]
    public async Task AccountThatDoesNotExist_IsRefusedInEveryScenario()
    {
        var (_, payment) = await StartAsync("LT121000011101001001"); // the check digits do not match
        await bank.PressAsync(payment.ConfirmUrl, "Confirm");

        Assert.Equal([TransferAnswerKind.Refused], await AskAsync(payment));
    }

    [Fact]
    public async Task NoMoney_NobodyIsPaid()
    {
        var (_, payment) = await StartAsync();
        await bank.PressAsync(payment.ConfirmUrl, "Confirm", "no-money");

        var answers = await bank.Gateway().AskAsync(payment.Id);

        Assert.All(answers, a => Assert.Equal(TransferAnswerKind.Refused, a.Kind));
        Assert.Contains("not enough money", answers[0].Reason!.English);
    }

    [Fact]
    public async Task SlowBank_WorksFirstAndPaysLater()
    {
        var (_, payment) = await StartAsync();
        await bank.PressAsync(payment.ConfirmUrl, "Confirm", "slow");
        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Processing, k));

        bank.Time.Advance(TimeSpan.FromSeconds(21));

        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Paid, k));
    }

    [Fact]
    public async Task SilentBank_IsNoAnswer_AndLaterItTurnsOutPaid()
    {
        var (_, payment) = await StartAsync();
        await bank.PressAsync(payment.ConfirmUrl, "Confirm", "silent");
        await Assert.ThrowsAsync<BankUnavailableException>(() => AskAsync(payment));

        bank.Time.Advance(TimeSpan.FromSeconds(21));

        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Paid, k));
    }

    [Fact]
    public async Task CancelledOnThePageOfTheBank_NobodyIsPaid()
    {
        var (_, payment) = await StartAsync();

        await bank.PressAsync(payment.ConfirmUrl, "Cancel");

        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Cancelled, k));
    }

    [Fact]
    public async Task CancelledByUs_TheLinkNoLongerWorks()
    {
        var (_, payment) = await StartAsync();
        Assert.True(await bank.Gateway().CancelAsync(payment.Id));
        Assert.True(await bank.Gateway().CancelAsync(payment.Id)); // twice does no harm

        await bank.PressAsync(payment.ConfirmUrl, "Confirm");

        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Cancelled, k));
    }

    [Fact]
    public async Task ConfirmedPayment_CannotBeCancelledAnyMore()
    {
        var (_, payment) = await StartAsync();
        await bank.PressAsync(payment.ConfirmUrl, "Confirm");

        Assert.False(await bank.Gateway().CancelAsync(payment.Id));
    }

    [Fact]
    public async Task ForgottenLink_CountsAsCancelled()
    {
        var (_, payment) = await StartAsync();

        bank.Time.Advance(TimeSpan.FromMinutes(31));

        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.Cancelled, k));
    }

    [Fact]
    public async Task SameOrderTwice_IsOnePayment() // the first answer was lost on the way
    {
        var order = NewOrder();

        Assert.Equal((await bank.Gateway().StartAsync(order)).Id, (await bank.Gateway().StartAsync(order)).Id);
    }

    [Fact]
    public async Task UnknownPayment_IsNotTheSameAsSilence()
    {
        await Assert.ThrowsAsync<BankPaymentUnknownException>(() => bank.Gateway().AskAsync("nothing-like-that"));
        await Assert.ThrowsAsync<BankPaymentUnknownException>(() => bank.Gateway().CancelAsync("nothing-like-that"));
    }

    [Fact]
    public async Task WrongKey_NoPayment()
    {
        var gateway = bank.Gateway("somebody-elses-key");

        await Assert.ThrowsAsync<BankUnavailableException>(() => gateway.StartAsync(NewOrder()));
        await Assert.ThrowsAsync<BankUnavailableException>(() => gateway.AskAsync("nothing-like-that")); // not even whether it exists
    }

    // The page of the bank is not a place where another website could press a button
    [Fact]
    public async Task Page_NeedsItsOwnForm_AndLetsNoForeignContentIn()
    {
        var (_, payment) = await StartAsync();
        using var browser = bank.CreateClient();
        var address = new Uri(payment.ConfirmUrl).PathAndQuery;

        var page = await browser.GetAsync(address);
        var policy = page.Headers.GetValues("Content-Security-Policy").Single();
        Assert.Contains("default-src 'none'", policy);
        Assert.Contains("form-action 'self' https://expenses.test;", policy);
        Assert.Contains("frame-ancestors 'none'", policy);

        using var forged = new StringContent("scenario=paid", Encoding.UTF8, "application/x-www-form-urlencoded");
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.PostAsync(address.Split('?')[0] + "?handler=Confirm", forged)).StatusCode);
        Assert.All(await AskAsync(payment), k => Assert.Equal(TransferAnswerKind.NotConfirmed, k));
    }

    [Theory]
    [InlineData("lt", "Bankas tokio mokėjimo nežino")]
    [InlineData("en", "The bank does not know this payment")]
    public async Task MissingPayment_IsSaidInTheLanguageOfThePerson(string language, string text)
    {
        using var browser = bank.CreateClient();

        var page = await browser.GetAsync($"/pay/nothing?lang={language}");

        Assert.Equal(HttpStatusCode.NotFound, page.StatusCode);
        Assert.Contains(text, await page.Content.ReadAsStringAsync());
    }
}
