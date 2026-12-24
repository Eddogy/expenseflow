using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// The team report for a manager and the monthly report for the accountant; all expenses are in September 2026.
public class ReportServiceTests
{
    private static Expense Approved(TestWorld w, Employee? author = null, ExpenseDetails? details = null)
    {
        var expense = w.AddExpense(author ?? w.Worker, details);
        expense.Approve(w.Manager.Id, null, TestWorld.Now.UtcDateTime);
        w.Db.SaveChanges();
        return expense;
    }

    [Fact]
    public async Task DepartmentSummary_CountsByStatus_AndSeparatesApprovedFromPaid()
    {
        using var w = new TestWorld();
        w.AddExpense(details: w.Details(amount: 10m, receipt: "CK-1")); // submitted
        Approved(w, details: w.Details(amount: 20m, receipt: "CK-2")); // approved
        var paid = Approved(w, details: w.Details(amount: 30m, receipt: "CK-3"));
        paid.MarkPaid(w.Accountant.Id, "PAV-1", TestWorld.Now.UtcDateTime); // Paid
        var rejected = w.AddExpense(details: w.Details(amount: 40m, receipt: "CK-4"));
        rejected.Reject(w.Manager.Id, "Netinka", TestWorld.Now.UtcDateTime); // rejected
        w.AddExpense(w.Accountant, w.Details(amount: 50m, receipt: "CK-5")); // not from Eglė's team: not visible
        w.Db.SaveChanges();

        w.LoginAs(w.Manager, AppRoles.Manager);
        var summary = await w.ReportService().GetDepartmentSummaryAsync(2026, CancellationToken.None);

        var row = Assert.Single(summary.Rows);
        Assert.Equal(w.Worker.Id, row.EmployeeId);
        Assert.Equal(9, row.Month);
        Assert.Equal((1, 1, 1, 1), (row.SubmittedCount, row.ApprovedCount, row.PaidCount, row.RejectedCount));
        Assert.Equal(60m, summary.TotalAmount); // without the rejected one
        Assert.Equal(20m, summary.ApprovedAmount);
        Assert.Equal(30m, summary.PaidAmount);
    }

    [Fact]
    public async Task DepartmentSummary_Employee_Forbidden()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Worker, AppRoles.Employee);
        await Assert.ThrowsAsync<ForbiddenException>(() => w.ReportService().GetDepartmentSummaryAsync(2026, CancellationToken.None));
    }

    [Fact]
    public async Task Monthly_SummarizesByDepartmentAndEmployee()
    {
        using var w = new TestWorld();
        w.Worker.Department = "Pardavimai";
        w.Colleague.Department = "Logistika";
        w.Db.SaveChanges();
        Approved(w, details: w.Details(amount: 10m, receipt: "CK-1"));
        Approved(w, details: w.Details(amount: 20m, receipt: "CK-2"));
        Approved(w, w.Colleague, w.Details(amount: 30m, receipt: "CK-3"));
        w.AddExpense(w.Colleague, w.Details(amount: 40m, receipt: "CK-4")); // Submitted: does not get into the report

        w.LoginAs(w.Accountant, AppRoles.Accountant);
        var report = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(["Logistika", "Pardavimai"], report.Departments.Select(d => d.Department));
        var worker = Assert.Single(report.Departments[1].Employees);
        Assert.Equal((2, 30m), (worker.ExpenseCount, worker.Amount));
        Assert.Equal(60m, report.TotalAmount);
        Assert.Equal(report.TotalAmount, report.Departments.Sum(d => d.Amount)); // the summary matches the table
    }

    [Fact]
    public async Task Year_HasTwelveMonths_AndMatchesTheMonthlyReport()
    {
        using var w = new TestWorld();
        Approved(w, details: w.Details(amount: 10m, receipt: "CK-1"));
        Approved(w, details: w.Details(amount: 20m, receipt: "CK-2"));
        w.AddExpense(details: w.Details(amount: 40m, receipt: "CK-3")); // still with the manager
        w.LoginAs(w.Accountant, AppRoles.Accountant);

        var year = await w.ReportService().GetYearAsync(2026, CancellationToken.None);
        var september = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(12, year.Count);
        Assert.Equal(("2026-09", 30m, 40m), (year[8].Month, year[8].Done, year[8].Waiting));
        Assert.Equal(september.TotalAmount, year[8].Done);
        Assert.Equal(0m, year[0].Done); // a month without expenses is there too
    }

    [Fact]
    public async Task Year_Manager_Forbidden()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Manager, AppRoles.Manager);
        await Assert.ThrowsAsync<ForbiddenException>(() => w.ReportService().GetYearAsync(2026, CancellationToken.None));
    }

    [Fact]
    public async Task Monthly_ShowsWhichPapersLostVat()
    {
        using var w = new TestWorld();
        var office = w.Details(amount: 24.20m, receipt: "CK-1") with { Category = ExpenseCategory.Equipment };
        Approved(w, details: office);
        Approved(w, details: office with { Amount = 12.10m, ReceiptNumber = "CK-2" });
        Approved(w, details: w.Details(amount: 60.50m, receipt: "CK-3") with { BuyerNamed = true }); // fuel with the company on it
        Approved(w, details: w.Details(amount: 6.05m, receipt: "CK-4")); // fuel without it
        Approved(w, details: office with { ExpenseDate = new DateOnly(2026, 8, 20), ReceiptNumber = "CK-5" }); // August
        w.AddExpense(details: office with { Amount = 36.30m, ReceiptNumber = "CK-6" }); // not approved yet

        w.LoginAs(w.Accountant, AppRoles.Accountant);
        var report = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal([
            new LostVatRow("Oktana, UAB", VatLoss.NoInvoice, 2, 6.30m),
            new LostVatRow("Oktana, UAB", VatLoss.BuyerNotNamed, 1, 1.05m),
        ], report.LostVat);
        Assert.Equal(7.35m, report.TotalLostVat);
        Assert.Equal(11.55m, report.YearLostVat); // with August
        Assert.Equal(10.50m, report.TotalDeductibleVat);
    }

    [Fact]
    public async Task Monthly_DeductibleVat_OnlyForVatInvoices()
    {
        using var w = new TestWorld();
        Approved(w, details: w.Details(amount: 121m, receipt: "CK-1")); // a till receipt → 0
        var invoice = w.Details(amount: 121m, receipt: "SF-1") with { DocumentType = DocumentType.VatInvoice };
        Approved(w, details: invoice);

        w.LoginAs(w.Accountant, AppRoles.Accountant);
        var report = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(2, report.Rows.Count);
        Assert.Equal(0m, report.Rows.Single(r => r.DocumentType == DocumentType.CashReceipt).DeductibleVat);
        Assert.Equal(21m, report.Rows.Single(r => r.DocumentType == DocumentType.VatInvoice).DeductibleVat);
    }

    [Fact]
    public async Task Monthly_Manager_Forbidden() // the monthly report is only for the accountant
    {
        using var w = new TestWorld();
        w.LoginAs(w.Manager, AppRoles.Manager);
        await Assert.ThrowsAsync<ForbiddenException>(() => w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None));
    }

    [Fact]
    public async Task Monthly_InvalidMonth_Throws()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Accountant, AppRoles.Accountant);
        await Assert.ThrowsAsync<BusinessRuleException>(() => w.ReportService().GetMonthlyAsync(2026, 13, CancellationToken.None));
    }

    [Fact]
    public async Task MonthlyPdf_IsPdfFile()
    {
        using var w = new TestWorld();
        Approved(w);
        w.LoginAs(w.Accountant, AppRoles.Accountant);

        var file = await w.ReportService().GetMonthlyPdfAsync(2026, 9, CancellationToken.None);

        var header = new byte[4];
        file.Content.ReadExactly(header);
        Assert.Equal("%PDF"u8.ToArray(), header);
        Assert.Equal("application/pdf", file.ContentType);
    }

    [Fact]
    public async Task Export_UnknownFormat_IsNotFound()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Accountant, AppRoles.Accountant);
        await Assert.ThrowsAsync<NotFoundException>(() => w.ReportService().ExportMonthlyAsync(2026, 9, "json", CancellationToken.None));
    }
}
