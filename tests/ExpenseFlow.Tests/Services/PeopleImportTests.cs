using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Tests.Support;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Tests.Services;

// The whole company from one list: everybody or nobody, with the same rules as in the form.
public class PeopleImportTests
{
    private const string Head = "Vardas;Pavardė;El. paštas;Pareigos;Skyrius;Vadovas;Telefonas;IBAN;Dirba nuo\n";

    private static TestWorld AdminWorld()
    {
        var world = new TestWorld();
        world.LoginAs(world.Admin, AppRoles.Administrator);
        return world;
    }

    private static Task<PeopleImportResult> CheckAsync(TestWorld world, string text) =>
        world.PeopleImportService().CheckAsync(text, CancellationToken.None);

    private static string OnlyProblem(PeopleImportResult result) => Assert.Single(Assert.Single(result.People).Problems);

    [Fact]
    public async Task Save_AddsPeopleWithAccountsAndManagers()
    {
        using var world = AdminWorld();
        var text = Head +
            "Rūta;Rimkutė;Ruta.Rimkute@nauja.lt;Vadybininkė;Pardavimai;Jonas Jonaitis;8 612 34567;LT12 1000 0111 0100 1000;2024.03.01\n" +
            "Jonas;Jonaitis;jonas@nauja.lt;Pardavimų vadovas;Pardavimai;;;;";

        var result = await world.PeopleImportService().SaveAsync(text, CancellationToken.None);

        Assert.True(result.IsReady);
        Assert.Equal(2, result.SavedIds.Count);
        using var db = world.FreshDb();
        var ruta = await db.Employees.Include(e => e.Manager).SingleAsync(e => e.Email == "ruta.rimkute@nauja.lt");
        Assert.Equal("jonas@nauja.lt", ruta.Manager!.Email); // the manager is lower in the list
        Assert.Equal(("+37061234567", "LT121000011101001000", new DateOnly(2024, 3, 1)), (ruta.Phone, ruta.Iban, ruta.HireDate));
        Assert.Null(ruta.Manager.HireDate);
        Assert.Equal([AppRoles.Employee], world.Accounts.Created["ruta.rimkute@nauja.lt"]);
        Assert.Equal([AppRoles.Employee, AppRoles.Manager], world.Accounts.Created["jonas@nauja.lt"]); // named as a manager, so has the right
    }

    [Fact]
    public async Task Check_SavesNothing()
    {
        using var world = AdminWorld();
        var before = world.Db.Employees.Count();

        var result = await CheckAsync(world, Head + "Rūta;Rimkutė;ruta@nauja.lt;Vadybininkė;Pardavimai;;;;");

        Assert.True(result.IsReady);
        Assert.Empty(result.SavedIds);
        Assert.Equal(before, world.Db.Employees.Count());
        Assert.Empty(world.Accounts.Created);
    }

    [Fact]
    public async Task Save_WithOneBadLine_SavesNobody()
    {
        using var world = AdminWorld();
        var before = world.Db.Employees.Count();

        var result = await world.PeopleImportService().SaveAsync(
            Head + "Rūta;Rimkutė;ruta@nauja.lt;Vadybininkė;Pardavimai;;;;\nJonas;Jonaitis;be-eta;Vairuotojas;Logistika;;;;", CancellationToken.None);

        Assert.False(result.IsReady);
        Assert.Equal(3, result.People[1].Line); // as in Excel, where the headings are line 1
        Assert.Equal(["This email address is not valid."], result.People[1].Problems);
        Assert.Equal(before, world.Db.Employees.Count());
    }

    [Theory]
    [InlineData("R;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;;;;", "The first name must be 2 to 50 characters long.")]
    [InlineData("Rūta;Rimkutė;;Vadybininkė;Pardavimai;;;;", "Enter an email address.")]
    [InlineData("Rūta;Rimkutė;rūta@n.lt;Vadybininkė;Pardavimai;;;;", "The email has letters that emails do not have (ą, č, ę…).")]
    [InlineData("Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;;;LT121000011101001001;", "This IBAN is not valid: the check digits do not match. Check that it was copied correctly.")]
    [InlineData("Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;;;;01.03.2024", "Write the hire date with the year first: 2024-03-01.")]
    [InlineData("Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;;;;2099-01-01", "The hire date cannot be in the future.")]
    [InlineData("Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;Niekas Niekur;;;", "Manager not found: Niekas Niekur. Write the name or the email the same way as in the list.")]
    [InlineData("Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;r@n.lt;;;", "The managers go in a circle: each is above the other.")]
    public async Task Line_SaysWhatToCorrect(string line, string problem)
    {
        using var world = AdminWorld();
        Assert.Equal(problem, OnlyProblem(await CheckAsync(world, Head + line)));
    }

    [Fact]
    public async Task Email_CannotBeSomebodyElses()
    {
        using var world = AdminWorld();
        world.Accounts.Registered.Add("ona@nauja.lt");

        Assert.Equal("An employee with this email already exists.",
            OnlyProblem(await CheckAsync(world, Head + $"Rūta;Rimkutė;{world.Worker.Email};Vadybininkė;Pardavimai;;;;")));
        // Otherwise a stranger who has registered with this email first would get the rights of this person
        Assert.Equal("Somebody has already registered with this email. Activate this person on the \"People\" page.",
            OnlyProblem(await CheckAsync(world, Head + "Ona;Onaitė;ona@nauja.lt;Vadybininkė;Pardavimai;;;;")));

        var twice = await CheckAsync(world, Head + "Ona;Onaitė;o@n.lt;Vadybininkė;Pardavimai;;;;\nOna;Kita;O@n.lt;Vairuotoja;Logistika;;;;");
        Assert.All(twice.People, p => Assert.Equal(["This email is in the list more than once."], p.Problems));
    }

    [Fact]
    public async Task Manager_WhoAlreadyWorksHere_NeedsTheRight()
    {
        using var world = AdminWorld();
        var line = Head + $"Rūta;Rimkutė;r@n.lt;Vadybininkė;Pardavimai;{world.Colleague.Email};;;";
        Assert.Equal("The chosen employee does not have the manager right. It is given on the page of that person.", OnlyProblem(await CheckAsync(world, line)));

        world.GiveRole(world.Colleague, AppRoles.Manager);
        Assert.True((await world.PeopleImportService().SaveAsync(line, CancellationToken.None)).IsReady);
        Assert.Equal(world.Colleague.Id, (await world.FreshDb().Employees.SingleAsync(e => e.Email == "r@n.lt")).ManagerId);
    }

    [Theory]
    [InlineData("Vardas;Pavardė\nOna;Onaitė", "The first line must have the names of the columns. Not found: Email, Position, Department.")]
    [InlineData("Ona;Onaitė;ona@n.lt", "The first line must have the names of the columns. Not found: Name and surname, Email, Position, Department.")]
    [InlineData("Darbuotojas;El. paštas;Pareigos;Skyrius\n", "There are no people under the names of the columns.")]
    public async Task List_WithoutNeededColumns(string text, string problem)
    {
        using var world = AdminWorld();
        var result = await CheckAsync(world, text);
        Assert.Equal([problem], result.Problems);
        Assert.False(result.IsReady);
    }

    [Fact]
    public async Task OnlyAnAdministrator()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Manager, AppRoles.Manager);
        await Assert.ThrowsAsync<ForbiddenException>(() => CheckAsync(world, Head));
        await Assert.ThrowsAsync<ForbiddenException>(() => world.PeopleImportService().SaveAsync(Head, CancellationToken.None));
    }
}
