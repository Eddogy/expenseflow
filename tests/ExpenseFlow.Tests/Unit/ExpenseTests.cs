using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;

namespace ExpenseFlow.Tests.Unit;

// Rules of the expense entity: at least one test for each.
public class ExpenseTests
{
    private const int Author = 1;
    private const int Manager = 2;
    private const int Accountant = 3;

    // A fixed time, so that the test always gives the same result
    private static readonly DateTime Now = new(2026, 9, 15, 9, 0, 0, DateTimeKind.Utc);

    // The fields of a valid expense; a test changes only what matters to it
    private static ExpenseDetails Details(decimal amount = 50m, int vatRate = 21, decimal? vat = null,
        ExpenseCategory category = ExpenseCategory.Fuel, string? participants = null) =>
        new(1, 1, new DateOnly(2026, 9, 14), amount, vatRate, vat, category, DocumentType.VatInvoice,
            "Fuel for a business trip", participants, "ck-0001");

    private static Expense WithReceipt(Expense expense)
    {
        expense.AddReceipt(new Receipt { FileName = "c.jpg", StoredName = "x.jpg", ContentType = "image/jpeg" }, Author);
        return expense;
    }

    // ---- Creating and VAT ----

    [Fact]
    public void Create_StartsAsSubmitted_AndCalculatesVat()
    {
        var expense = Expense.Create(Author, Details(12.10m));

        Assert.Equal(ExpenseStatus.Submitted, expense.Status);
        Assert.Equal(2.10m, expense.VatAmount);
        Assert.Equal("CK-0001", expense.ReceiptNumber); // the receipt number is saved in capitals
    }

    [Fact]
    public void Create_ZeroRateWithVat_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(vatRate: 0, vat: 1m)));

    [Fact]
    public void Create_VatAboveMax_Throws() =>
        // The largest VAT from €12.10 is €2.10, so €2.11 is too much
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
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details(category: ExpenseCategory.ClientEntertainment)));

    // ---- Approving ----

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

        Assert.Equal(ExpenseStatus.Approved, expense.Status);
        Assert.Single(expense.Approvals);
    }

    [Fact]
    public void Approve_Twice_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        // It cannot be approved twice: the expense is no longer "Submitted"
        Assert.Throws<BusinessRuleException>(() => expense.Approve(Manager, null, Now));
    }

    // ---- Rejecting ----

    [Theory]
    [InlineData("")]
    [InlineData("Ne")] // too short: 5–300 characters are needed
    public void Reject_ShortComment_Throws(string comment) =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).Reject(Manager, comment, Now));

    // Edge values: 5 and 300 characters are fine, 4 and 301 are not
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
            Assert.Equal(ExpenseStatus.Rejected, expense.Status);
        }
        else
        {
            Assert.Throws<BusinessRuleException>(() => expense.Reject(Manager, comment, Now));
            Assert.Equal(ExpenseStatus.Submitted, expense.Status); // a failed rejection does not change the status
        }
    }

    [Fact]
    public void Reject_CommentIsTrimmedBeforeCounting() =>
        // "  Ne  " has 2 characters after trimming, and spaces do not make a comment longer
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).Reject(Manager, "   Ne   ", Now));

    [Fact]
    public void Reject_Approved_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        Assert.Throws<BusinessRuleException>(() => expense.Reject(Manager, "Too late", Now));
    }

    // ---- Correcting ----

    [Fact]
    public void UpdateDetails_RejectedExpense_BecomesSubmitted()
    {
        var expense = Expense.Create(Author, Details());
        expense.Reject(Manager, "The receipt is missing", Now);

        expense.UpdateDetails(Details(60m), Author);

        Assert.Equal(ExpenseStatus.Submitted, expense.Status);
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
        // Somebody else's expense is a matter of rights (403), so the error is of another kind than a wrong status (400)
        Assert.Throws<ForbiddenException>(() => Expense.Create(Author, Details()).UpdateDetails(Details(), 99));

    [Fact]
    public void UpdateDetails_InvalidValues_KeepsOldValues()
    {
        var expense = Expense.Create(Author, Details(50m));

        Assert.Throws<BusinessRuleException>(() => expense.UpdateDetails(Details(0m), Author));

        // After a failed check the expense has not changed (it is not half changed)
        Assert.Equal(50m, expense.Amount);
    }

    // ---- Payment ----

    [Fact]
    public void MarkPaid_NotApproved_Throws() =>
        Assert.Throws<BusinessRuleException>(() => Expense.Create(Author, Details()).MarkPaid(Accountant, "PAV-1", Now));

    [Fact]
    public void MarkPaid_ByApprover_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        // Four eyes: the manager who approved it does not pay out the money
        Assert.Throws<BusinessRuleException>(() => expense.MarkPaid(Manager, "PAV-2026-1", Now));
    }

    [Fact]
    public void MarkPaid_BadReference_Throws()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        Assert.Throws<BusinessRuleException>(() => expense.MarkPaid(Accountant, "pav 1", Now)); // small letters and a space are not allowed
    }

    [Fact]
    public void MarkPaid_Valid_SetsPaymentData()
    {
        var expense = WithReceipt(Expense.Create(Author, Details()));
        expense.Approve(Manager, null, Now);

        expense.MarkPaid(Accountant, "PAV-2026-1", Now);

        Assert.Equal(ExpenseStatus.Paid, expense.Status);
        Assert.Equal(Accountant, expense.PaidById);
        Assert.Equal("PAV-2026-1", expense.PaymentReference);
        Assert.Equal(Now, expense.PaidAt);
    }

    // ---- Document files ----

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
        expense.Reject(Manager, "The receipt is missing", Now);

        expense.AddReceipt(new Receipt { FileName = "c.jpg" }, Author);

        Assert.Equal(ExpenseStatus.Submitted, expense.Status);
    }

    [Fact]
    public void RemoveReceipt_Unknown_ThrowsNotFound() =>
        Assert.Throws<NotFoundException>(() => Expense.Create(Author, Details()).RemoveReceipt(123, Author));
}
