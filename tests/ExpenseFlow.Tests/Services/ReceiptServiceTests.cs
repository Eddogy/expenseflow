using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Tests.Support;

namespace ExpenseFlow.Tests.Services;

// Dokumentų (čekių) failai: tipas pagal turinį, tas pats failas tik kartą, kas gali atsisiųsti (R5a, R9, R10).
public class ReceiptServiceTests
{
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4];

    private static ReceiptUpload Upload(byte[] bytes, string name = "cekis.jpg") =>
        new(name, bytes.Length, new MemoryStream(bytes), null, null, null, RecognitionStatus.Neapdorota);

    [Fact]
    public async Task Add_Jpeg_SavedUnderGeneratedName()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

        var receipt = await world.ReceiptService().AddAsync(expense.Id, Upload(Jpeg), CancellationToken.None);

        Assert.Equal("image/jpeg", receipt.ContentType);
        var stored = Assert.Single(world.Storage.Files);
        Assert.DoesNotContain("cekis", stored); // R9: failo vardą sugalvoja serveris (GUID)
    }

    [Fact]
    public async Task Add_HtmlRenamedToPng_Throws() // R9: tipas pagal turinį, ne pagal plėtinį
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);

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
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        await world.ReceiptService().AddAsync(first.Id, Upload(Jpeg), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() =>
            world.ReceiptService().AddAsync(second.Id, Upload(Jpeg), CancellationToken.None));
    }

    [Fact]
    public async Task Add_ToColleaguesExpense_IsNotFound()
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Colleague, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().AddAsync(expense.Id, Upload(Jpeg), CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_Admin_Forbidden() // R10: administratorius failų neatsisiunčia
    {
        using var world = new TestWorld();
        var expense = world.AddExpense();
        world.LoginAs(world.Admin, AppRoles.Administratorius);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_ColleaguesReceipt_IsNotFound() // R10: kolegos čekio failo neatsisiunčia ir nesužino, ar jis apskritai yra
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Colleague, AppRoles.Darbuotojas);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_OtherDepartmentsManager_IsNotFound() // R10: svetimo skyriaus vadovas failo nemato
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.OtherManager, AppRoles.Vadovas);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetFile_AuthorsManager_CanDownload() // R10: tiesioginis vadovas failą mato
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(world.Worker);
        world.LoginAs(world.Manager, AppRoles.Vadovas);

        var file = await world.ReceiptService().GetFileAsync(expense.Receipts.Single().Id, CancellationToken.None);

        Assert.Equal("image/jpeg", file.ContentType);
    }

    [Fact]
    public async Task GetFile_PdfNamedHtml_DownloadsAsPdf() // R9: plėtinys pagal patikrintą turinį
    {
        using var world = new TestWorld();
        var expense = world.AddExpense(withReceipt: false);
        world.LoginAs(world.Worker, AppRoles.Darbuotojas);
        var pdf = "%PDF-1.7 <html><script>alert(1)</script></html>"u8.ToArray();
        var receipt = await world.ReceiptService().AddAsync(expense.Id, Upload(pdf, "cekis.html"), CancellationToken.None);

        var file = await world.ReceiptService().GetFileAsync(receipt.Id, CancellationToken.None);

        Assert.Equal("application/pdf", file.ContentType);
        Assert.Equal("cekis.pdf", file.FileName);
    }
}
