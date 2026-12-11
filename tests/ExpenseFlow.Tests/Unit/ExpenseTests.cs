using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Tests.Unit;

// Išlaidos esybės taisyklės: kiekvienai – bent vienas testas.
public class ExpenseTests
{
    private const int Author = 1;
    private const int Manager = 2;
    private const int Accountant = 3;

    // Fiksuotas laikas, kad testas visada duotų tą patį rezultatą
    private static readonly DateTime Now = new(2026, 9, 15, 9, 0, 0, DateTimeKind.Utc);

    // Tinkamos išlaidos laukai; testas keičia tik tai, kas jam svarbu
    private static ExpenseDetails Details(decimal amount = 50m, int vatRate = 21, decimal? vat = null,
        ExpenseCategory category = ExpenseCategory.Degalai, string? participants = null) =>
        new(1, 1, new DateOnly(2026, 9, 14), amount, vatRate, vat, category, DocumentType.PvmSaskaitaFaktura,
            "Kuras komandiruotei", participants, "ck-0001");

    private static Expense WithReceipt(Expense expense)
    {
        expense.AddReceipt(new Receipt { FileName = "c.jpg", StoredName = "x.jpg", ContentType = "image/jpeg" }, Author);
        return expense;
    }

    // ---- Kūrimas ir PVM ----

    [Fact]
    public void Create_StartsAsSubmitted_AndCalculatesVat()
    {
        var expense = Expense.Create(Author, Details(12.10m));

        Assert.Equal(ExpenseStatus.Pateikta, expense.Status);
        Assert.Equal(2.10m, expense.VatAmount);
        Assert.Equal("CK-0001", expense.ReceiptNumber); // čekio numeris išsaugomas didžiosiomis
    }

    [Fact]
    public void Create_ZeroRateWithVat_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(vatRate: 0, vat: 1m)));

    [Fact]
    public void Create_VatAboveMax_Throws() =>
        // Daugiausia leistina PVM iš 12,10 € yra 2,10 €, todėl 2,11 € – per daug
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(12.10m, vat: 2.11m)));

    [Theory]
    [InlineData(0.00)]
    [InlineData(100000.01)]
    public void Create_AmountOutOfRange_Throws(double amount) =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details((decimal)amount)));

    [Fact]
    public void Create_AmountWithThreeDecimals_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(12.105m)));

    [Fact]
    public void Create_RepresentationWithoutParticipants_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(category: ExpenseCategory.Reprezentacija)));

    // ---- Tvirtinimas ----

    [Fact]
    public void Approve_WithoutReceipt_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).Approve(Manager, null, Now));

    [Fact]
    public void Approve_OwnExpense_Throws() =>
        Assert.Throws<BusinessRuleException>(() => WithReceipt(Expense.Create(Author, Details())).Approve(Author, null, Now));

    [Fact]
    public void Approve_Valid_ChangesStatusAndAddsApproval()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));

        expense.Approve(Manager, "Tinka", Now);

        Assert.Equal(ExpenseStatus.Patvirtinta, expense.Status);
        Assert.Single(expense.Approvals);
    }

    [Fact]
    public void Approve_Twice_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        // Antrą kartą patvirtinti negalima: išlaida jau nebe „Pateikta“
        Assert.Throws<BusinessRuleException>(() => expense.Approve(Manager, null, Now));
    }

    // ---- Atmetimas ----

    [Theory]
    [InlineData("")]
    [InlineData("Ne")] // per trumpa: reikia 5–300 simbolių
    public void Reject_ShortComment_Throws(string comment) =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).Reject(Manager, comment, Now));

    // Ribinės reikšmės: 5 ir 300 simbolių tinka, 4 ir 301 – ne (R4)
    [Theory]
    [InlineData(4, false)]
    [InlineData(5, true)]
    [InlineData(300, true)]
    [InlineData(301, false)]
    public void Reject_CommentLengthBoundaries(int length, bool allowed)
    {
        var expense = Expense.Create(Author, Details());
        var comment = new string('a', length);

        if (allowed)
        {
            expense.Reject(Manager, comment, Now);
            Assert.Equal(ExpenseStatus.Atmesta, expense.Status);
        }
        else
        {
            Assert.Throws<BusinessRuleException>(() => expense.Reject(Manager, comment, Now));
            Assert.Equal(ExpenseStatus.Pateikta, expense.Status); // nepavykęs atmetimas būsenos nekeičia
        }
    }

    [Fact]
    public void Reject_CommentIsTrimmedBeforeCounting() =>
        // „  Ne  “ po apkarpymo yra 2 simboliai, o tarpai komentaro ilgio neprideda
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).Reject(Manager, "   Ne   ", Now));

    [Fact]
    public void Reject_Approved_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        Assert.Throws<BusinessRuleException>(() => expense.Reject(Manager, "Per vėlu", Now));
    }

    // ---- Taisymas ----

    [Fact]
    public void UpdateDetails_RejectedExpense_BecomesSubmitted()
    {
        var expense = Expense.Create(Author, Details());
        expense.Reject(Manager, "Trūksta čekio", Now);

        expense.UpdateDetails(Details(60m), Author);

        Assert.Equal(ExpenseStatus.Pateikta, expense.Status);
        Assert.Equal(60m, expense.Amount);
    }

    [Fact]
    public void UpdateDetails_ApprovedExpense_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        Assert.Throws<BusinessRuleException>(() => expense.UpdateDetails(Details(60m), Author));
        Assert.Throws<BusinessRuleException>(() => expense.EnsureCanBeDeletedBy(Author));
    }

    [Fact]
    public void UpdateDetails_ByOtherEmployee_ThrowsForbidden() =>
        // Svetima išlaida: tai teisių klausimas (403), todėl kita klaidos rūšis nei netinkama būsena (400)
        Assert.Throws<ForbiddenException>(() => Expense.Create(Author, Details()).UpdateDetails(Details(), 99));

    [Fact]
    public void UpdateDetails_InvalidValues_KeepsOldValues()
    {
        var expense = Expense.Create(Author, Details(50m));

        Assert.Throws<BusinessRuleException>(() => expense.UpdateDetails(Details(0m), Author));

        // Nepavykus patikrai išlaida nepasikeitė (nelieka „pusiau pakeista“)
        Assert.Equal(50m, expense.Amount);
    }

    // ---- Apmokėjimas ----

    [Fact]
    public void MarkPaid_NotApproved_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).MarkPaid(Accountant, "PAV-1", Now));

    [Fact]
    public void MarkPaid_ByApprover_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        // Keturių akių principas: tvirtinęs vadovas pinigų neišmoka
        Assert.Throws<BusinessRuleException>(() => expense.MarkPaid(Manager, "PAV-2026-1", Now));
    }

    [Fact]
    public void MarkPaid_BadReference_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        Assert.Throws<BusinessRuleException>(() => expense.MarkPaid(Accountant, "pav 1", Now)); // mažosios ir tarpas netinka
    }

    [Fact]
    public void MarkPaid_Valid_SetsPaymentData()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        expense.MarkPaid(Accountant, "PAV-2026-1", Now);

        Assert.Equal(ExpenseStatus.Apmoketa, expense.Status);
        Assert.Equal(Accountant, expense.PaidById);
        Assert.Equal("PAV-2026-1", expense.PaymentReference);
        Assert.Equal(Now, expense.PaidAt);
    }

    // ---- Dokumentų failai ----

    [Fact]
    public void AddReceipt_SixthFile_Throws()
    {
        var expense = Expense.Create(Author, Details());
        for (var i = 0; i < Expense.MaxReceipts; i++)
        {
            expense.AddReceipt(new Receipt { FileName = $"c{i}.jpg" }, Author);
        }

        Assert.Throws<BusinessRuleException>(() => expense.AddReceipt(new Receipt { FileName = "c6.jpg" }, Author));
    }

    [Fact]
    public void AddReceipt_ToRejectedExpense_ResubmitsIt()
    {
        var expense = Expense.Create(Author, Details());
        expense.Reject(Manager, "Trūksta čekio", Now);

        expense.AddReceipt(new Receipt { FileName = "c.jpg" }, Author);

        Assert.Equal(ExpenseStatus.Pateikta, expense.Status);
    }

    [Fact]
    public void RemoveReceipt_Unknown_ThrowsNotFound() =>
        Assert.Throws<NotFoundException>(() => Expense.Create(Author, Details()).RemoveReceipt(123, Author));
}
