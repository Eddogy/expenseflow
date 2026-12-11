using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Pradžios puslapis (darbų sąrašas pagal vaidmenį), audito žurnalas ir „Mano duomenys“.
public class DashboardAndAuditTests
{
    private static Expense Approved(TestWorld w, Employee author, ExpenseDetails? details = null)
    {
        var expense = w.AddExpense(author, details);
        expense.Approve(w.Manager.Id, null, TestWorld.Now.UtcDateTime);
        w.Db.SaveChanges();
        return expense;
    }

    // ---- Pradžios puslapis ----

    [Fact]
    public async Task Dashboard_Employee_SeesOnlyOwnPart_AndWhatToFix()
    {
        using var w = new TestWorld();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"), withReceipt: false); // be dokumento – reikia sutvarkyti
        var rejected = w.AddExpense(w.Worker, w.Details(receipt: "CK-2"));
        rejected.Reject(w.Manager.Id, "Nurodykite tikslą", TestWorld.Now.UtcDateTime);
        w.AddExpense(w.Worker, w.Details(receipt: "CK-3")); // tvarkinga – dėmesio nereikia
        w.Db.SaveChanges();

        w.LoginAs(w.Worker, AppRoles.Darbuotojas);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.Equal(2, dashboard.Attention.Count);
        Assert.Contains(dashboard.Attention, a => a.Note.Contains("Nurodykite tikslą"));
        Assert.Contains(dashboard.Attention, a => a.Note.Contains("Pridėkite dokumentą"));
        Assert.Equal(2, dashboard.Counts.ToFix);
        Assert.Equal(3, dashboard.MyExpenses.Sum(s => s.Count));
        Assert.Null(dashboard.Manager);
        Assert.Null(dashboard.Accountant);
        Assert.Null(dashboard.Admin);
    }

    // Buhalterio išlaidą apmoka direktorius, todėl ji skaičiuojama tik jo „Apmokėjimuose“ (R11)
    [Fact]
    public async Task Dashboard_Director_CountsAccountantsApprovedExpenses_ToPay()
    {
        using var w = new TestWorld();
        var expense = w.AddExpense(w.Accountant, w.Details(receipt: "CK-3"));
        expense.Approve(w.Manager.Id, null, TestWorld.Now.UtcDateTime); // patvirtino ne direktorius
        w.Db.SaveChanges();

        w.LoginAs(w.Director, AppRoles.Vadovas);
        var director = await w.DashboardService().GetAsync(CancellationToken.None);
        w.LoginAs(w.Manager, AppRoles.Vadovas);
        var manager = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.Equal(1, director.Counts.Payments);
        Assert.Equal(0, manager.Counts.Payments);
    }

    [Fact]
    public async Task Dashboard_Manager_SeesApprovalQueue_NotOtherDepartments()
    {
        using var w = new TestWorld();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"));
        w.AddExpense(w.Accountant, w.Details(receipt: "CK-2")); // ne Eglės pavaldinio

        w.LoginAs(w.Manager, AppRoles.Vadovas);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Manager);
        Assert.Equal(1, dashboard.Manager.PendingApprovals);
        Assert.Equal(1, dashboard.Counts.Approvals);
        Assert.Single(dashboard.Attention, a => a.To.StartsWith("/approvals/", StringComparison.Ordinal));
        Assert.Equal(6, dashboard.Manager.Months.Count);
    }

    [Fact]
    public async Task Dashboard_Accountant_DoesNotListOwnOrSelfApprovedPayments() // R11
    {
        using var w = new TestWorld();
        Approved(w, w.Worker, w.Details(receipt: "CK-1")); // gali apmokėti
        Approved(w, w.Accountant, w.Details(receipt: "CK-2")); // jos pačios išlaida – neapmoka

        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Accountant);
        Assert.Equal(1, dashboard.Accountant.AwaitingCount); // tik tos, kurias ji gali apmokėti
        Assert.Equal(1, dashboard.Counts.Payments); // tas pats skaičius kaip meniu
        Assert.Single(dashboard.Attention, a => a.Key.StartsWith('p'));
    }

    [Fact]
    public async Task Dashboard_Admin_SeesSystemNumbers()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Admin, AppRoles.Administratorius);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Admin);
        Assert.True(dashboard.Admin.TotalEmployees >= 7);
        Assert.Null(dashboard.Manager);
    }

    [Fact]
    public async Task Dashboard_Accountant_MonthTotals_SplitDoneFromWaiting_AndSkipRejected()
    {
        using var w = new TestWorld();
        Approved(w, w.Worker, w.Details(amount: 10m, receipt: "CK-1")); // Patvirtinta → Done
        w.AddExpense(w.Worker, w.Details(amount: 20m, receipt: "CK-2")); // Pateikta → Waiting
        var rejected = w.AddExpense(w.Worker, w.Details(amount: 40m, receipt: "CK-3"));
        rejected.Reject(w.Manager.Id, "Netinka", TestWorld.Now.UtcDateTime); // Atmesta – neskaičiuojama
        w.Db.SaveChanges();

        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        var month = Assert.Single(dashboard.Accountant!.Months, m => m.Month == "2026-09");
        Assert.Equal(10m, month.Done);
        Assert.Equal(20m, month.Waiting);
        Assert.Equal(6, dashboard.Accountant.Months.Count);
    }

    // ---- Audito žurnalas ----

    [Fact]
    public async Task Audit_Employee_Forbidden()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Worker, AppRoles.Darbuotojas);
        await Assert.ThrowsAsync<ForbiddenException>(() =>
            w.AuditQueryService().ListAsync(new AuditFilter(null, null, null, null), CancellationToken.None));
    }

    [Fact]
    public async Task Audit_FiltersByActionAndDay_NewestFirst()
    {
        using var w = new TestWorld();
        w.Audit.Add(AuditActions.ExpenseCreated, "Expense", "1", "10,00 €");
        w.Audit.Add(AuditActions.ExpenseApproved, "Expense", "1", "Pateikta → Patvirtinta");
        w.Audit.Add(AuditActions.ExpenseApproved, "Expense", "2", "Pateikta → Patvirtinta");
        w.Db.SaveChanges();

        w.LoginAs(w.Accountant, AppRoles.Buhalteris);
        var byAction = await w.AuditQueryService().ListAsync(new AuditFilter(null, null, null, AuditActions.ExpenseApproved), CancellationToken.None);
        var today = await w.AuditQueryService().ListAsync(new AuditFilter(TestWorld.Today, TestWorld.Today, null, null), CancellationToken.None);
        var otherDay = await w.AuditQueryService().ListAsync(new AuditFilter(TestWorld.Today.AddDays(1), null, null, null), CancellationToken.None);

        Assert.Equal(2, byAction.TotalCount);
        Assert.Equal("2", byAction.Items[0].EntityId); // naujausias viršuje
        Assert.Equal(3, today.TotalCount);
        Assert.Equal(0, otherDay.TotalCount);
    }

    [Fact]
    public void StartOfDayUtc_IsLithuanianMidnight()
    {
        // Lietuvoje rugsėjį UTC+3: Lietuvos 2026-09-15 00:00 = 2026-09-14 21:00 UTC
        Assert.Equal(new DateTime(2026, 9, 14, 21, 0, 0), LtTime.StartOfDayUtc(new DateOnly(2026, 9, 15)));
    }

    // ---- Mano duomenys ----

    [Fact]
    public async Task MyData_ReturnsOnlyOwnExpenses_WithOwnFullIban()
    {
        using var w = new TestWorld();
        w.Worker.Iban = "LT121000011101001000";
        w.Db.SaveChanges();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"));
        w.AddExpense(w.Colleague, w.Details(receipt: "CK-2"));

        w.LoginAs(w.Worker, AppRoles.Darbuotojas);
        var data = await w.MyDataService().GetAsync(CancellationToken.None);

        Assert.Single(data.Expenses);
        Assert.Equal("LT121000011101001000", data.Employee!.Iban); // savo IBAN – pilnas
        Assert.Equal(w.Worker.Id, data.Employee.Id);
    }
}
