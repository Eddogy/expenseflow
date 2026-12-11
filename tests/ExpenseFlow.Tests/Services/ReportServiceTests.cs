using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Skyriaus suvestinė vadovui ir mėnesio ataskaita buhalteriui; visos išlaidos – 2026 m. rugsėjį.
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
        w.AddExpense(details: w.Details(amount: 10m, receipt: "CK-1")); // Pateikta
        Approved(w, details: w.Details(amount: 20m, receipt: "CK-2")); // Patvirtinta
        var paid = Approved(w, details: w.Details(amount: 30m, receipt: "CK-3"));
        paid.MarkPaid(w.Accountant.Id, "PAV-1", TestWorld.Now.UtcDateTime); // Apmokėta
        var rejected = w.AddExpense(details: w.Details(amount: 40m, receipt: "CK-4"));
        rejected.Reject(w.Manager.Id, "Netinka", TestWorld.Now.UtcDateTime); // Atmesta
        w.AddExpense(w.Accountant, w.Details(amount: 50m, receipt: "CK-5")); // ne Eglės pavaldinio – nematoma (R2)
        w.Db.SaveChanges();

        w.LoginAs(w.Manager, AppRoles.Vadovas);
        var summary = await w.ReportService().GetDepartmentSummaryAsync(2026, CancellationToken.None);

        var row = Assert.Single(summary.Rows);
        Assert.Equal(w.Worker.Id, row.EmployeeId);
        Assert.Equal(9, row.Month);
        Assert.Equal((1, 1, 1, 1), (row.SubmittedCount, row.ApprovedCount, row.PaidCount, row.RejectedCount));
        Assert.Equal(60m, summary.TotalAmount); // be atmestos
        Assert.Equal(20m, summary.ApprovedAmount);
        Assert.Equal(30m, summary.PaidAmount);
    }

    [Fact]
    public async Task DepartmentSummary_Employee_Forbidden()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Worker, AppRoles.Darbuotojas);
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
        w.AddExpense(w.Colleague, w.Details(amount: 40m, receipt: "CK-4")); // Pateikta – į ataskaitą nepatenka

        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        var report = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(["Logistika", "Pardavimai"], report.Departments.Select(d => d.Department));
        var worker = Assert.Single(report.Departments[1].Employees);
        Assert.Equal((2, 30m), (worker.ExpenseCount, worker.Amount));
        Assert.Equal(60m, report.TotalAmount);
        Assert.Equal(report.TotalAmount, report.Departments.Sum(d => d.Amount)); // suvestinė sutampa su lentele
    }

    [Fact]
    public async Task Monthly_DeductibleVat_OnlyForVatInvoices()
    {
        using var w = new TestWorld();
        Approved(w, details: w.Details(amount: 121m, receipt: "CK-1")); // kasos kvitas → 0
        var invoice = w.Details(amount: 121m, receipt: "SF-1") with { DocumentType = DocumentType.PvmSaskaitaFaktura };
        Approved(w, details: invoice);

        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        var report = await w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None);

        Assert.Equal(2, report.Rows.Count);
        Assert.Equal(0m, report.Rows.Single(r => r.DocumentType == DocumentType.KasosKvitas).DeductibleVat);
        Assert.Equal(21m, report.Rows.Single(r => r.DocumentType == DocumentType.PvmSaskaitaFaktura).DeductibleVat);
    }

    [Fact]
    public async Task Monthly_Manager_Forbidden() // mėnesio ataskaita – tik buhalteriui
    {
        using var w = new TestWorld();
        w.LoginAs(w.Manager, AppRoles.Vadovas);
        await Assert.ThrowsAsync<ForbiddenException>(() => w.ReportService().GetMonthlyAsync(2026, 9, CancellationToken.None));
    }

    [Fact]
    public async Task Monthly_InvalidMonth_Throws()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        await Assert.ThrowsAsync<BusinessRuleException>(() => w.ReportService().GetMonthlyAsync(2026, 13, CancellationToken.None));
    }

    [Fact]
    public async Task MonthlyPdf_IsPdfFile()
    {
        using var w = new TestWorld();
        Approved(w);
        w.LoginAs(w.Accountant, AppRoles.Buhalteris);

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
        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        await Assert.ThrowsAsync<NotFoundException>(() => w.ReportService().ExportMonthlyAsync(2026, 9, "json", CancellationToken.None));
    }
}
