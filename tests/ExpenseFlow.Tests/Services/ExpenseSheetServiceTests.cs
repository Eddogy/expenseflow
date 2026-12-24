using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// One expense in one file: who may download it and what gets on it.
public class ExpenseSheetServiceTests
{
    /// <summary>Remembers what it was asked to draw.</summary>
    private sealed class Drawer : IExpenseSheetPdf
    {
        public ExpenseSheet? Sheet { get; private set; }

        public byte[] Generate(ExpenseSheet sheet)
        {
            Sheet = sheet;
            return [1];
        }
    }

    [Fact]
    public async Task Pdf_ForTheAuthor_HasTheDataAndTheDocuments()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.LoginAs(world.Worker, AppRoles.Employee);
        var drawer = new Drawer();

        var file = await world.ExpenseSheetService(drawer).GetPdfAsync(expense.Id, CancellationToken.None);

        Assert.Equal($"ExpenseFlow_{expense.Id}.pdf", file.FileName);
        Assert.Equal("Logitera, UAB", drawer.Sheet!.Company.Name);
        Assert.Equal(50m, drawer.Sheet.Expense.Amount);
        Assert.NotNull(Assert.Single(drawer.Sheet.Documents).Content);
    }

    [Fact]
    public async Task Pdf_FileMissingOnTheDisk_IsStillMade()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.Storage.Files.Clear();
        world.LoginAs(world.Worker, AppRoles.Employee);
        var drawer = new Drawer();

        await world.ExpenseSheetService(drawer).GetPdfAsync(expense.Id, CancellationToken.None);

        Assert.Null(Assert.Single(drawer.Sheet!.Documents).Content);
    }

    [Fact]
    public async Task Pdf_ForAColleagueOrTheAdministrator_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        var sheets = world.ExpenseSheetService(new Drawer());

        world.LoginAs(world.Colleague, AppRoles.Employee);
        await Assert.ThrowsAsync<NotFoundException>(() => sheets.GetPdfAsync(expense.Id, CancellationToken.None));

        world.LoginAs(world.Admin, AppRoles.Administrator); // manages people, not money
        await Assert.ThrowsAsync<NotFoundException>(() => sheets.GetPdfAsync(expense.Id, CancellationToken.None));
    }
}
