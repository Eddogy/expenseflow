using System.Text;
using System.Text.RegularExpressions;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Reports;
using SkiaSharp;

namespace ExpenseFlow.Tests.Unit;

// One expense on paper: the real library draws it, and the documents are what people really upload, damaged ones included.
public class ExpenseSheetPdfTests
{
    private static readonly DateTime Noon = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    private static byte[] Photo(int width, int height, SKEncodedImageFormat format = SKEncodedImageFormat.Jpeg)
    {
        using var bitmap = new SKBitmap(width, height, SKColorType.Gray8, SKAlphaType.Opaque);
        using var image = SKImage.FromBitmap(bitmap);
        using var data = image.Encode(format, 80);
        return data.ToArray();
    }

    /// <summary>The same photo with a note that the phone was held upright: turn it by 90 degrees.</summary>
    private static byte[] HeldUpright(byte[] jpeg) => [.. jpeg[..2], .. Support.TestPhoto.Exif(6, "x"), .. jpeg[2..]];

    private static ExpenseSheet Sheet(params SheetDocument[] documents) => new(
        new Company { Name = "Logitera, UAB", Code = "304512345", VatCode = "LT100011112222" },
        new ExpenseDetailsDto(
            12, 7, "Paulius Jankauskas", 1, "Oktana, UAB", "LT100022223333", 1, "PRJ-2026-001", "Warehouse", new DateOnly(2026, 11, 30),
            41.50m, 21, 7.20m, ExpenseCategory.Fuel, DocumentType.CashReceipt, "Fuel for a trip", null, "383/129", true, false, null,
            ExpenseStatus.Paid, Noon, null, Noon.AddDays(3), "PAY-1", "Gabija Žukauskienė", [],
            [
                new ApprovalDto(1, "Eglė Petrauskienė", ApprovalDecision.Rejected, "The date is wrong", Noon.AddHours(1)),
                new ApprovalDto(2, "Eglė Petrauskienė", ApprovalDecision.Approved, null, Noon.AddDays(2)),
            ],
            [
                new MessageDto(1, "Eglė Petrauskienė", MessageKind.Question, "Which car?", Noon.AddDays(1).AddHours(1)),
                new MessageDto(2, "Paulius Jankauskas", MessageKind.Reminder, "", Noon.AddDays(1).AddHours(2)),
            ],
            false, Noon.AddDays(1), null, null, [], new ExpensePermissions(false, false, false, false, false, false, false, true)),
        documents,
        Noon.AddDays(4));

    private static int PagesIn(byte[] pdf) => Regex.Count(Encoding.Latin1.GetString(pdf), @"/Type\s*/Page\b(?!s)");

    [Fact]
    public void OnePhoto_FitsOnOnePage_AndEveryOtherGetsItsOwn()
    {
        var pdf = new ExpenseSheetPdf();

        Assert.Equal(1, PagesIn(pdf.Generate(Sheet(new SheetDocument("a.jpg", "image/jpeg", Photo(300, 900))))));
        Assert.Equal(2, PagesIn(pdf.Generate(Sheet(
            new SheetDocument("a.jpg", "image/jpeg", Photo(300, 900)),
            new SheetDocument("b.png", "image/png", Photo(900, 300, SKEncodedImageFormat.Png))))));
    }

    [Fact]
    public void PdfDocuments_AreAddedAtTheEnd_AndADamagedOneDoesNotSpoilTheRest()
    {
        var pdf = new ExpenseSheetPdf();
        var invoice = pdf.Generate(Sheet()); // any real PDF of one page

        var file = pdf.Generate(Sheet(
            new SheetDocument("invoice.pdf", "application/pdf", invoice),
            new SheetDocument("damaged.pdf", "application/pdf", "%PDF-1.7 nothing more"u8.ToArray()),
            new SheetDocument("missing.jpg", "image/jpeg", null),
            new SheetDocument("damaged.jpg", "image/jpeg", Support.TestPhoto.Jpeg())));

        Assert.Equal(2, PagesIn(file));
    }

    [Fact]
    public void PhotoTakenWithThePhoneUpright_IsTurned()
    {
        using var picture = SKBitmap.Decode(ExpenseSheetPdf.ReadPhoto(HeldUpright(Photo(400, 300))));

        Assert.Equal((300, 400), (picture.Width, picture.Height));
    }

    [Fact]
    public void SmallFileWithAnEnormousPicture_IsNotUnpacked() // otherwise one upload could take all the memory of the server
    {
        var bomb = Photo(8000, 8000, SKEncodedImageFormat.Png);

        Assert.True(bomb.Length < 5 * 1024 * 1024);
        Assert.Null(ExpenseSheetPdf.ReadPhoto(bomb));
    }

    [Fact]
    public void Steps_AreInTheOrderTheyHappened_WithoutReminders()
    {
        var steps = ExpenseSheetPdf.StepsOf(Sheet().Expense).Select(s => s.What);

        Assert.Equal(["Submitted", "Rejected", "Corrected and submitted again", "Question", "Approved", "Paid"], steps);
    }
}
