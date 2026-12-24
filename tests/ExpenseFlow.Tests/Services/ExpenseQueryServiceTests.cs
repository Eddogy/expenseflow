using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// "All expenses": data from four tables, filters, sorting and paging.
public class ExpenseQueryServiceTests
{
    private static AllExpensesFilter Filter(ExpenseStatus? status = null, int? employeeId = null, int? vendorId = null,
        string sort = "date_desc", int page = 1, int pageSize = 50) =>
        new(status, employeeId, null, vendorId, null, null, sort, page, pageSize);

    [Fact]
    public async Task ListAll_JoinsEmployeeVendorAndProjectData()
    {
        using var world = new TestWorld();
        world.AddExpense();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        var page = await service.ListAllAsync(Filter(), CancellationToken.None);

        // One row has data from four tables
        var row = Assert.Single(page.Items);
        Assert.Equal(world.Worker.FullName, row.EmployeeName);
        Assert.Equal(world.Vendor.Name, row.VendorName);
        Assert.Equal(world.Project.Code, row.ProjectCode);
        Assert.Equal(1, row.ReceiptCount);
    }

    [Fact]
    public async Task ListAll_FiltersByStatusAndVendor()
    {
        using var world = new TestWorld();
        world.AddExpense();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        var pending = await service.ListAllAsync(Filter(status: ExpenseStatus.Submitted), CancellationToken.None);
        var paid = await service.ListAllAsync(Filter(status: ExpenseStatus.Paid), CancellationToken.None);
        var otherVendor = await service.ListAllAsync(Filter(vendorId: world.Vendor.Id + 1000), CancellationToken.None);

        Assert.Single(pending.Items);
        Assert.Empty(paid.Items);
        Assert.Empty(otherVendor.Items);
    }

    [Fact]
    public async Task ListAll_SortsByAmount()
    {
        using var world = new TestWorld();
        world.AddExpense(details: world.Details(amount: 10m, receipt: "CK-0001"));
        world.AddExpense(details: world.Details(amount: 90m, receipt: "CK-0002"));
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        var descending = await service.ListAllAsync(Filter(sort: "amount_desc"), CancellationToken.None);
        var ascending = await service.ListAllAsync(Filter(sort: "amount_asc"), CancellationToken.None);

        Assert.Equal(90m, descending.Items[0].Amount);
        Assert.Equal(10m, ascending.Items[0].Amount);
    }

    [Fact]
    public async Task ListAll_PagesResults_AndReportsTotal()
    {
        using var world = new TestWorld();
        for (var i = 1; i <= 5; i++)
        {
            world.AddExpense(details: world.Details(receipt: $"CK-000{i}"));
        }

        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        var second = await service.ListAllAsync(Filter(page: 2, pageSize: 2), CancellationToken.None);

        Assert.Equal(5, second.TotalCount); // the total of all pages
        Assert.Equal(2, second.Items.Count); // only 2 on this page
        Assert.Equal(2, second.Page);
    }

    [Fact]
    public async Task ListAll_HugePageNumber_DoesNotOverflow()
    {
        using var world = new TestWorld();
        world.AddExpense();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        // int.MaxValue * 1000 would overflow int; the number is limited, so the answer is a proper (empty) page
        var page = await service.ListAllAsync(Filter(page: int.MaxValue, pageSize: 1000), CancellationToken.None);

        Assert.Empty(page.Items);
        Assert.Equal(1, page.TotalCount);
    }

    [Fact]
    public async Task ListAll_UnknownSort_Throws()
    {
        using var world = new TestWorld();
        world.LoginAs(world.Accountant, AppRoles.Accountant);
        var service = new ExpenseQueryService(world.Db, world.User);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => service.ListAllAsync(Filter(sort: "nonsense"), CancellationToken.None));

        Assert.Equal("sort", ex.Field);
    }
}
