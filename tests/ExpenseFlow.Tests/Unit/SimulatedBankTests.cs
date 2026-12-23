using System.Text.RegularExpressions;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Bank;
using Microsoft.Extensions.Time.Testing;

namespace ExpenseFlow.Tests.Unit;

// IBAN kontrolinis skaičius (IbanValidator, mod 97) ir imituotas bankas: atmetimas ir mokėjimo numerio formatas.
public class SimulatedBankTests
{
    private static readonly FakeTimeProvider Time = new(new DateTimeOffset(2026, 12, 4, 10, 0, 0, TimeSpan.Zero));

    private static TransferOrder Order(string iban = "LT121000011101001000", decimal amount = 42.60m, string id = "EF-6-A") =>
        new("Paulius Jankauskas", iban, amount, "Išlaidų kompensacija, išlaida Nr. 6", id);

    [Theory]
    [InlineData("LT121000011101001000", true)]   // pavyzdinis Lietuvos IBAN (teisingas kontrolinis skaičius)
    [InlineData("LT12 1000 0111 0100 1000", true)] // su tarpais – tas pats
    [InlineData("LT121000011101001001", false)]  // pakeistas paskutinis skaitmuo – kontrolinis nesutampa
    [InlineData("LT211000011101001000", false)]  // sukeisti kontroliniai skaitmenys
    [InlineData("DE89370400440532013000", false)] // teisingas, bet ne Lietuvos (mūsų sistemoje – tik LT)
    [InlineData("", false)]
    public void IsValidIban_ChecksFormatAndMod97(string iban, bool expected) =>
        Assert.Equal(expected, IbanValidator.IsValid(iban));

    [Fact]
    public async Task ValidTransfer_IsAcceptedWithReferenceThatMatchesPaymentPattern()
    {
        var result = await new SimulatedBankGateway(Time).SendAsync(Order());

        Assert.True(result.Accepted);
        Assert.StartsWith("BNK-20261204-", result.Reference);
        // Numeris turi tikti tam pačiam šablonui, kaip ir įvestas ranka – kitaip Expense.MarkPaid jį atmestų
        Assert.Matches(new Regex(RegexPatterns.PaymentReference), result.Reference!);
    }

    [Fact]
    public async Task EveryTransfer_GetsDifferentReference()
    {
        var bank = new SimulatedBankGateway(Time);

        var first = await bank.SendAsync(Order(id: "EF-6-A"));
        var second = await bank.SendAsync(Order(id: "EF-6-B"));

        Assert.NotEqual(first.Reference, second.Reference);
    }

    [Fact]
    public async Task SameOrderTwice_GetsTheFirstAnswer() // otherwise a retry would pay twice
    {
        var bank = new SimulatedBankGateway(Time);

        var first = await bank.SendAsync(Order());
        var again = await bank.SendAsync(Order());

        Assert.Equal(first.Reference, again.Reference);
    }

    [Fact]
    public async Task BadIban_IsRejectedWithLithuanianReason()
    {
        var result = await new SimulatedBankGateway(Time).SendAsync(Order(iban: "LT121000011101001001"));

        Assert.False(result.Accepted);
        Assert.Null(result.Reference);
        Assert.Contains("IBAN", result.RejectReason);
    }

    [Fact]
    public async Task ZeroAmount_IsRejected()
    {
        var result = await new SimulatedBankGateway(Time).SendAsync(Order(amount: 0m));

        Assert.False(result.Accepted);
    }
}
