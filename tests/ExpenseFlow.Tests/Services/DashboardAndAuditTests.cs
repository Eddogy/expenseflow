using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// The home page (the tasks of each role), the audit log and "My data".
public class DashboardAndAuditTests
{
    private static Expense Approved(TestWorld w, Employee author, ExpenseDetails? details = null)
    {
        var expense = w.AddExpense(author, details);
        expense.Approve(w.Manager.Id, null, TestWorld.Now.UtcDateTime);
        w.Db.SaveChanges();
        return expense;
    }

    // ---- Home page ----

    [Fact]
    public async Task Dashboard_Employee_SeesOnlyOwnPart_AndWhatToFix()
    {
        using var w = new TestWorld();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"), withReceipt: false); // no document – needs attention
        var rejected = w.AddExpense(w.Worker, w.Details(receipt: "CK-2"));
        rejected.Reject(w.Manager.Id, "State the purpose", TestWorld.Now.UtcDateTime);
        w.AddExpense(w.Worker, w.Details(receipt: "CK-3")); // in order: needs no attention
        w.Db.SaveChanges();

        w.LoginAs(w.Worker, AppRoles.Employee);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.Equal(2, dashboard.Attention.Count);
        Assert.Contains(dashboard.Attention, a => a.Note.Contains("State the purpose"));
        Assert.Contains(dashboard.Attention, a => a.Note.Contains("Add a document"));
        Assert.Equal(2, dashboard.Counts.ToFix);
        Assert.Equal(3, dashboard.MyExpenses.Sum(s => s.Count));
        Assert.Null(dashboard.Manager);
        Assert.Null(dashboard.Accountant);
        Assert.Null(dashboard.Admin);
    }

    [Fact]
    public async Task Dashboard_News_TellWhatOthersDid_NewestFirst_AndOnlyAboutOwnExpenses()
    {
        using var w = new TestWorld();
        var now = TestWorld.Now.UtcDateTime;
        var paid = w.AddExpense(w.Worker, w.Details(receipt: "CK-1"));
        paid.Approve(w.Manager.Id, null, now.AddDays(-5));
        paid.MarkPaid(w.Accountant.Id, "EF-1", now.AddDays(-3));
        var rejected = w.AddExpense(w.Worker, w.Details(receipt: "CK-2"));
        rejected.Reject(w.Manager.Id, "State the purpose", now.AddDays(-4));
        w.AddExpense(w.Accountant, w.Details(receipt: "CK-3")).Approve(w.Director.Id, null, now); // somebody else's
        w.Db.SaveChanges();

        w.LoginAs(w.Worker, AppRoles.Employee);
        var news = (await w.DashboardService().GetAsync(CancellationToken.None)).News;

        Assert.Equal([ExpenseNewsKind.Paid, ExpenseNewsKind.Rejected, ExpenseNewsKind.Approved], news.Select(n => n.Kind));
        Assert.Equal(w.Accountant.FullName, news[0].ByName);
        Assert.Equal("State the purpose", news[1].Words);
    }

    // The director pays the accountant's expense, so it counts only in the director's "Payments"
    [Fact]
    public async Task Dashboard_Director_CountsAccountantsApprovedExpenses_ToPay()
    {
        using var w = new TestWorld();
        var expense = w.AddExpense(w.Accountant, w.Details(receipt: "CK-3"));
        expense.Approve(w.Manager.Id, null, TestWorld.Now.UtcDateTime); // not approved by the director
        w.Db.SaveChanges();

        w.LoginAs(w.Director, AppRoles.Manager);
        var director = await w.DashboardService().GetAsync(CancellationToken.None);
        w.LoginAs(w.Manager, AppRoles.Manager);
        var manager = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.Equal(1, director.Counts.Payments);
        Assert.Equal(0, manager.Counts.Payments);
    }

    [Fact]
    public async Task Dashboard_Manager_SeesApprovalQueue_NotOtherDepartments()
    {
        using var w = new TestWorld();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"));
        w.AddExpense(w.Accountant, w.Details(receipt: "CK-2")); // not from Eglė's team

        w.LoginAs(w.Manager, AppRoles.Manager);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Manager);
        Assert.Equal(1, dashboard.Manager.PendingApprovals);
        Assert.Equal(1, dashboard.Counts.Approvals);
        Assert.Single(dashboard.Attention, a => a.To.StartsWith("/approvals/", StringComparison.Ordinal));
        Assert.Equal(6, dashboard.Manager.Months.Count);
    }

    [Fact]
    public async Task Dashboard_Accountant_DoesNotListOwnOrSelfApprovedPayments()
    {
        using var w = new TestWorld();
        Approved(w, w.Worker, w.Details(receipt: "CK-1")); // can be paid
        Approved(w, w.Accountant, w.Details(receipt: "CK-2")); // her own expense: she does not pay it

        w.LoginAs(w.Accountant, AppRoles.Accountant);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Accountant);
        Assert.Equal(1, dashboard.Accountant.AwaitingCount); // only the ones she can pay
        Assert.Equal(1, dashboard.Counts.Payments); // the same number as in the menu
        Assert.Single(dashboard.Attention, a => a.Key.StartsWith('p'));
    }

    [Fact]
    public async Task Dashboard_Admin_SeesSystemNumbers()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Admin, AppRoles.Administrator);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        Assert.NotNull(dashboard.Admin);
        Assert.True(dashboard.Admin.ActiveEmployees >= 7);
        Assert.InRange(dashboard.Admin.NotJoined, 0, dashboard.Admin.ActiveEmployees);
        Assert.Null(dashboard.Manager);
    }

    [Fact]
    public async Task Dashboard_Accountant_MonthTotals_SplitDoneFromWaiting_AndSkipRejected()
    {
        using var w = new TestWorld();
        Approved(w, w.Worker, w.Details(amount: 10m, receipt: "CK-1")); // Approved → Done
        w.AddExpense(w.Worker, w.Details(amount: 20m, receipt: "CK-2")); // Submitted → Waiting
        var rejected = w.AddExpense(w.Worker, w.Details(amount: 40m, receipt: "CK-3"));
        rejected.Reject(w.Manager.Id, "Netinka", TestWorld.Now.UtcDateTime); // Rejected: does not count
        w.Db.SaveChanges();

        w.LoginAs(w.Accountant, AppRoles.Accountant);
        var dashboard = await w.DashboardService().GetAsync(CancellationToken.None);

        var month = Assert.Single(dashboard.Accountant!.Months, m => m.Month == "2026-09");
        Assert.Equal(10m, month.Done);
        Assert.Equal(20m, month.Waiting);
        Assert.Equal(6, dashboard.Accountant.Months.Count);
    }

    // ---- Audit log ----

    [Theory]
    [InlineData(AppRoles.Employee)]
    [InlineData(AppRoles.Manager)]
    [InlineData(AppRoles.Accountant)] // the log has the accountant's own payments, so somebody else reads it
    public async Task Audit_EveryoneButTheAdministrator_IsForbidden(string role)
    {
        using var w = new TestWorld();
        w.LoginAs(w.Worker, role);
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

        w.LoginAs(w.Admin, AppRoles.Administrator);
        var byAction = await w.AuditQueryService().ListAsync(new AuditFilter(null, null, null, AuditActions.ExpenseApproved), CancellationToken.None);
        var today = await w.AuditQueryService().ListAsync(new AuditFilter(TestWorld.Today, TestWorld.Today, null, null), CancellationToken.None);
        var otherDay = await w.AuditQueryService().ListAsync(new AuditFilter(TestWorld.Today.AddDays(1), null, null, null), CancellationToken.None);

        Assert.Equal(2, byAction.TotalCount);
        Assert.Equal("2", byAction.Items[0].EntityId); // the newest first
        Assert.Equal(3, today.TotalCount);
        Assert.Equal(0, otherDay.TotalCount);
    }

    [Fact]
    public async Task Audit_NamesThePerson_NotTheAccount()
    {
        using var w = new TestWorld();
        w.LoginAs(w.Manager, AppRoles.Manager);
        w.Audit.Add(AuditActions.ExpenseApproved, "Expense", "1", null);
        w.Db.SaveChanges();

        w.LoginAs(w.Admin, AppRoles.Administrator);
        var page = await w.AuditQueryService().ListAsync(new AuditFilter(null, null, null, null), CancellationToken.None);
        var users = await w.AuditQueryService().UsersAsync(CancellationToken.None);

        Assert.Equal(w.Manager.FullName, page.Items[0].UserName);
        Assert.Equal(w.Manager.FullName, Assert.Single(users).Name);
    }

    [Fact]
    public void StartOfDayUtc_IsLithuanianMidnight()
    {
        // In September Lithuania is UTC+3: 2026-09-15 00:00 there = 2026-09-14 21:00 UTC
        Assert.Equal(new DateTime(2026, 9, 14, 21, 0, 0), LtTime.StartOfDayUtc(new DateOnly(2026, 9, 15)));
    }

    // ---- My data ----

    [Fact]
    public async Task MyData_ReturnsOnlyOwnExpenses_WithOwnFullIban()
    {
        using var w = new TestWorld();
        w.Worker.Iban = "LT121000011101001000";
        w.Db.SaveChanges();
        w.AddExpense(w.Worker, w.Details(receipt: "CK-1"));
        w.AddExpense(w.Colleague, w.Details(receipt: "CK-2"));

        w.LoginAs(w.Worker, AppRoles.Employee);
        var data = await w.MyDataService().GetAsync(CancellationToken.None);

        Assert.Single(data.Expenses);
        Assert.Equal("LT121000011101001000", data.Employee!.Iban); // one's own IBAN is full
        Assert.Equal(w.Worker.Id, data.Employee.Id);
    }
}
