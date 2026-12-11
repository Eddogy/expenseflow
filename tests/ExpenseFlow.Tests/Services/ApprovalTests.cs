using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// Vadovo tvirtinimas: kas patenka į eilę (R2, R12), kas draudžiama (R3, R11), kas tik įspėja (R5c, R6, R14).
public class ApprovalTests
{
    private static readonly ApproveRequest NoComment = new((string?)null, []);

    // ---- Eilė: kieno išlaidas vadovas mato ----

    [Fact]
    public async Task Queue_ShowsSubordinatesSubmittedExpenses_OldestFirst()
    {
        using var world = new TestWorld();
        var newer = world.AddExpense(world.Worker, world.Details(date: TestWorld.Today.AddDays(-1), receipt: "CK-1"));
        var older = world.AddExpense(world.Colleague, world.Details(date: TestWorld.Today.AddDays(-5), receipt: "CK-2"));
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.Equal([older.Id, newer.Id], queue.Select(q => q.Id)); // seniausia pirma
    }

    [Fact]
    public async Task Queue_DoesNotShowOwnOtherDepartmentOrAlreadyDecided()
    {
        using var world = new TestWorld();
        world.AddExpense(world.Manager);                // savo – niekada (keturių akių principas)
        world.AddExpense(world.OtherManager);           // kito vadovo – ne pavaldinys
        var decided = world.AddExpense(world.Worker);
        decided.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime); // jau patvirtinta
        world.Db.SaveChanges();
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        // Kito vadovo išlaida eilėje nėra, nes jo vadovas (direktorius) aktyvus: ją tvirtina tik direktorius
        Assert.DoesNotContain(queue, q => q.EmployeeId == world.Manager.Id);
        Assert.DoesNotContain(queue, q => q.Id == decided.Id);
        Assert.DoesNotContain(queue, q => q.EmployeeId == world.OtherManager.Id);
    }

    [Fact]
    public async Task Queue_IncludesDirectorsExpense_ForEveryManager()
    {
        using var world = new TestWorld();
        var directors = world.AddExpense(world.Director); // direktorius vadovo neturi
        world.LoginAs(world.Manager, AppRoles.Vadovas);
        var queueOfManager = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        world.LoginAs(world.OtherManager, AppRoles.Vadovas);
        var queueOfOther = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        // Kitaip direktoriaus išlaidų niekas negalėtų patvirtinti: jos patenka į kiekvieno vadovo eilę
        Assert.Contains(queueOfManager, q => q.Id == directors.Id);
        Assert.Contains(queueOfOther, q => q.Id == directors.Id);
    }

    [Fact]
    public async Task Queue_IncludesExpensesOfEmployeeWhoseManagerIsInactive()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.Manager.IsActive = false; // Paulius dirba pas Eglę, bet Eglė jau neaktyvi
        world.Db.SaveChanges();
        world.LoginAs(world.OtherManager, AppRoles.Vadovas);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.Contains(queue, q => q.Id == expense.Id); // išlaida neturi likti be tvirtintojo
    }

    [Fact]
    public async Task Queue_WithoutManagerRole_Throws403()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<ForbiddenException>(() => world.ApprovalService().GetQueueAsync(CancellationToken.None));
    }

    // ---- Patvirtinimas ----

    [Fact]
    public async Task Approve_Valid_ChangesStatusAndWritesAudit()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await world.ApprovalService().ApproveAsync(expense.Id, new ApproveRequest("Tinka", []), CancellationToken.None);

        var saved = await world.Db.Expenses.Include(e => e.Approvals).SingleAsync();
        Assert.Equal(ExpenseStatus.Patvirtinta, saved.Status);
        Assert.Equal("Tinka", saved.Approvals.Single().Comment);
        Assert.Equal(AuditActions.ExpenseApproved, (await world.Db.AuditLogs.SingleAsync()).Action);
    }

    [Fact]
    public async Task Approve_WithoutReceipt_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker, withReceipt: false);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        // Tai klaida, o ne įspėjimas (R3)
        await Assert.ThrowsAsync<BusinessRuleException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_OtherManagersEmployee_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // Eglės pavaldinys
        world.LoginAs(world.OtherManager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_OwnExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Manager);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<NotFoundException>(() => world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None));
    }

    [Fact]
    public async Task Approve_DirectorsExpense_ByAnotherManager_Works()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Director);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await world.ApprovalService().ApproveAsync(expense.Id, NoComment, CancellationToken.None);

        Assert.Equal(ExpenseStatus.Patvirtinta, (await world.Db.Expenses.SingleAsync()).Status);
    }

    // ---- Atmetimas ----

    [Fact]
    public async Task Reject_Valid_SavesCommentAndStatus()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await world.ApprovalService().RejectAsync(expense.Id, new RejectRequest("Trūksta čekio", []), CancellationToken.None);

        var saved = await world.Db.Expenses.Include(e => e.Approvals).SingleAsync();
        Assert.Equal(ExpenseStatus.Atmesta, saved.Status);
        Assert.Equal("Trūksta čekio", saved.Approvals.Single().Comment);
    }

    [Fact]
    public async Task Reject_TooShortComment_Throws()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ApprovalService().RejectAsync(expense.Id, new RejectRequest("Ne", []), CancellationToken.None));

        Assert.Equal("comment", ex.Field); // svetainė klaidą parodys prie komentaro lauko
        // Naujas kontekstas: senajame liko nepavykęs pakeitimas, bet DB jo neįrašė
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Pateikta, (await fresh.Expenses.SingleAsync()).Status);
    }

    // ---- Įspėjimai (netrukdo tvirtinti) ----

    [Fact]
    public async Task Queue_WarnsAboutBudgetOverrun_ButStillApprovable()
    {
        using var world = new TestWorld(); // projekto biudžetas 1000 €
        var approved = world.AddExpense(world.Colleague, world.Details(amount: 950m, receipt: "CK-1", category: ExpenseCategory.Iranga, document: DocumentType.PvmSaskaitaFaktura));
        approved.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        var pending = world.AddExpense(world.Worker, world.Details(amount: 100m, receipt: "CK-2", category: ExpenseCategory.Iranga, document: DocumentType.PvmSaskaitaFaktura));
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single(q => q.Id == pending.Id);

        Assert.Contains(item.Warnings, w => w.Code == WarningCode.BudgetExceeded); // 950 + 100 > 1000
        await world.ApprovalService().ApproveAsync(pending.Id, NoComment, CancellationToken.None); // įspėjimas netrukdo
    }

    // R6 riba: biudžetas 1000,00 €, jau patvirtinta 950,00 €. Lygiai 1000,00 – dar tinka, 1000,01 – įspėjimas
    [Theory]
    [InlineData(50.00, false)]
    [InlineData(50.01, true)]
    public async Task Queue_BudgetLimitBoundary(double pendingAmount, bool warns)
    {
        using var world = new TestWorld();
        var approved = world.AddExpense(world.Colleague, world.Details(amount: 950m, receipt: "CK-1", category: ExpenseCategory.Iranga, document: DocumentType.PvmSaskaitaFaktura));
        approved.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.AddExpense(world.Worker, world.Details(amount: (decimal)pendingAmount, receipt: "CK-2", category: ExpenseCategory.Iranga, document: DocumentType.PvmSaskaitaFaktura));
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single();

        Assert.Equal(warns, item.Warnings.Any(w => w.Code == WarningCode.BudgetExceeded));
    }

    [Fact]
    public async Task Queue_WarnsAboutPossibleDuplicate_OfAnotherEmployee()
    {
        using var world = new TestWorld();
        var first = world.AddExpense(world.Worker, world.Details(amount: 50m, receipt: "CK-1"));
        world.AddExpense(world.Colleague, world.Details(amount: 50m, receipt: "CK-2")); // ta pati suma, pardavėjas ir diena
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var queue = await world.ApprovalService().GetQueueAsync(CancellationToken.None);

        Assert.All(queue, q => Assert.Contains(q.Warnings, w => w.Code == WarningCode.PossibleDuplicate));
        Assert.Contains(queue, q => q.Id == first.Id);
    }

    [Theory]
    [InlineData(ExpenseCategory.Degalai, 150.01, true)]   // kurui riba 150 €
    [InlineData(ExpenseCategory.Degalai, 150.00, false)]
    [InlineData(ExpenseCategory.Maitinimas, 100.01, true)] // kitoms kategorijoms – 100 €
    [InlineData(ExpenseCategory.Maitinimas, 100.00, false)]
    public async Task Queue_WarnsAboutCashReceiptOverLimit(ExpenseCategory category, double amount, bool warns)
    {
        using var world = new TestWorld();
        world.AddExpense(world.Worker, world.Details(amount: (decimal)amount, category: category, document: DocumentType.KasosKvitas));
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var item = (await world.ApprovalService().GetQueueAsync(CancellationToken.None)).Single();

        Assert.Equal(warns, item.Warnings.Any(w => w.Code == WarningCode.CashReceiptOverLimit));
    }
}

// Testai su nauju kontekstu, kaip tikroje užklausoje: pagauna trūkstamą Include.
public class FreshContextTests
{
    [Fact]
    public async Task Approve_LoadsReceiptsItself_WithFreshContext()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker); // čekis įrašytas per kitą kontekstą
        world.LoginAs(world.Manager, AppRoles.Vadovas);
        await using var fresh = world.FreshDb();
        var service = new Application.Services.ApprovalService(fresh, world.User, world.Audit, world.Time, new Application.Services.ExpenseWarningCalculator(fresh));

        // Be .Include(e => e.Receipts) čekių sąrašas būtų tuščias, ir tvirtinimas klaidingai sakytų „be čekio“
        await service.ApproveAsync(expense.Id, new ApproveRequest((string?)null, []), CancellationToken.None);

        Assert.Equal(ExpenseStatus.Patvirtinta, (await world.FreshDb().Expenses.SingleAsync()).Status);
    }

    [Fact]
    public async Task MarkPaid_LoadsApprovalsItself_WithFreshContext()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        expense.Approve(world.Manager.Id, null, TestWorld.Now.UtcDateTime);
        world.Db.SaveChanges();
        world.LoginAs(world.Manager, AppRoles.Buhalteris); // tvirtinęs vadovas bando apmokėti
        await using var fresh = world.FreshDb();
        var service = new Application.Services.PaymentService(fresh, world.User, world.Directory, world.Audit, world.Time, new Application.Services.ExpenseWarningCalculator(fresh), world.Bank);

        // Be .Include(e => e.Approvals) sistema nežinotų, kas tvirtino, ir leistų apmokėti (keturių akių principas apeitas)
        await Assert.ThrowsAsync<BusinessRuleException>(() => service.MarkPaidAsync(expense.Id, new PaymentRequest("PAV-2026-1", []), CancellationToken.None));
    }

    [Fact]
    public async Task Approve_WithStaleRowVersion_IsConflict() // R17: išlaidą ką tik pakeitė kitas naudotojas
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ApprovalService().ApproveAsync(expense.Id, new ApproveRequest(null, [9, 9]), CancellationToken.None));
        // Naujas kontekstas: senajame liko nepavykęs pakeitimas, bet DB jo neįrašė
        using var fresh = world.FreshDb();
        Assert.Equal(ExpenseStatus.Pateikta, (await fresh.Expenses.SingleAsync()).Status);
    }
}
