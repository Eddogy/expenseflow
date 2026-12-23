using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Document files: the type by the content, the same file only once, who can download it.
public class ReceiptServiceTests
{
    private static readonly byte[] Jpeg = TestPhoto.Jpeg();

    private static ReceiptUpload Upload(byte[] bytes, string name = "cekis.jpg") =>
        new(name, bytes.Length, new MemoryStream(bytes), null, null, null, RecognitionStatus.NotProcessed);

    [Fact]
    public async Task Add_Jpeg_SavedUnderGeneratedName()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Employee);

        var receipt = await world.ReceiptService().AddAsync(expense.Id, Upload(Jpeg), CancellationToken.None);

        Assert.Equal("image/jpeg", receipt.ContentType);
        var stored = Assert.Single(world.Storage.Files);
        Assert.DoesNotContain("cekis", stored); // the server makes the file name (GUID)
    }

    [Fact]
    public async Task Add_HtmlRenamedToPng_Throws() // the type by the content and not by the extension
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Employee);

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            world.ReceiptService().AddAsync(expense.Id, Upload("<html></html>"u8.ToArray(), "test.png"), CancellationToken.None));
        Assert.Empty(world.Storage.Files);
    }

    [Fact]
    public async Task Add_SameFileTwice_Conflict() // R5a
    {
        using var world = new TestWorld();
        var first = world.AddExpense(withReceipt: false);
        var second = world.AddExpense(details: world.Details(amount: 70m, receipt: "CK-5"), withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Employee);
        await world.ReceiptService().AddAsync(first.Id, Upload(Jpeg), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ReceiptService().AddAsync(second.Id, Upload(Jpeg), CancellationToken.None));
    }

    [Fact]
    public async Task Add_ToColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Colleague, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().AddAsync(expense.Id, Upload(Jpeg), CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_Admin_Forbidden() // the administrator cannot download files
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.LoginAs(world.Admin, AppRoles.Administrator);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_ColleaguesReceipt_IsNotFound() // a colleague cannot download the file or find out that it exists
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Colleague, AppRoles.Employee);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_OtherDepartmentsManager_IsNotFound() // the manager of another department does not see the file
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.OtherManager, AppRoles.Manager);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_AuthorsManager_CanDownload() // the direct manager sees the file
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Manager);

        var file = await world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None);

        Assert.Equal("image/jpeg", file.ContentType);
    }

    [Fact]
    public async Task GetFile_PdfNamedHtml_DownloadsAsPdf() // the extension follows the checked content
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Employee);
        var pdf = "%PDF-1.7 <html><script>alert(1)</script></html>"u8.ToArray();
        var receipt = await world.ReceiptService().AddAsync(expense.Id, Upload(pdf, "cekis.html"), CancellationToken.None);

        var file = await world.ReceiptService().GetFileAsync(receipt.Id, CancellationToken.None);

        Assert.Equal("application/pdf", file.ContentType);
        Assert.Equal("cekis.pdf", file.FileName);
    }
}
