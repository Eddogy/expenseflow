using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Interfaces;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;
using SkiaSharp;

namespace ExpenseFlow.Infrastructure.Reports;

/// <summary>
/// One expense on paper. The first photo stands next to the data it proves, about as wide as a real receipt; every other photo
/// has its own page, and PDF documents are added at the end as they are.
/// </summary>
public sealed class ExpenseSheetPdf : IExpenseSheetPdf
{
    /// <summary>A 5 MB file can unpack into gigabytes, so the size of a picture is read before the picture itself.</summary>
    public const long MaxPixels = 60_000_000;

    private const string Ink = "#0a1f17";
    private const string Muted = "#5b6f66";
    private const string Green = "#0b7f56";
    private const string Line = "#c3cfc9";

    static ExpenseSheetPdf() => QuestPDF.Settings.License = LicenseType.Community; // explained in PdfReportGenerator

    public byte[] Generate(ExpenseSheet sheet)
    {
        var folder = Directory.CreateTempSubdirectory("expense-sheet-"); // the library joins PDF files only on the disk
        try
        {
            var photos = new List<Photo>();
            var pdfs = new List<string>();
            var missing = new List<string>();
            foreach (var document in sheet.Documents)
            {
                if (document.ContentType == "application/pdf" && SavePdf(document.Content, folder.FullName, pdfs.Count) is { } path)
                {
                    pdfs.Add(path);
                }
                else if (document.ContentType != "application/pdf" && ReadPhoto(document.Content) is { } picture)
                {
                    photos.Add(new Photo(document.FileName, picture));
                }
                else
                {
                    missing.Add(document.FileName);
                }
            }

            var pages = Path.Combine(folder.FullName, "sheet.pdf");
            Draw(sheet, photos, pdfs.Count, missing).GeneratePdf(pages);
            if (pdfs.Count == 0)
            {
                return File.ReadAllBytes(pages);
            }

            var joined = Path.Combine(folder.FullName, "joined.pdf");
            pdfs.Aggregate(DocumentOperation.LoadFile(pages), (all, next) => all.MergeFile(next)).Save(joined);
            return File.ReadAllBytes(joined);
        }
        finally
        {
            folder.Delete(recursive: true);
        }
    }

    private sealed record Photo(string Name, byte[] Content);

    /// <summary>A PDF that cannot be opened (damaged or with a password) would spoil the whole file, so each is tried alone first.</summary>
    private static string? SavePdf(byte[]? content, string folder, int number)
    {
        if (content is null)
        {
            return null;
        }

        var original = Path.Combine(folder, $"original-{number}.pdf");
        var copy = Path.Combine(folder, $"document-{number}.pdf");
        File.WriteAllBytes(original, content);
        try
        {
            DocumentOperation.LoadFile(original).Save(copy);
            return copy;
        }
        catch (Exception) // the library throws a plain Exception
        {
            return null;
        }
    }

    /// <summary>The photo turned upright, or null when it cannot be drawn.</summary>
    public static byte[]? ReadPhoto(byte[]? content)
    {
        if (content is null)
        {
            return null;
        }

        using var data = SKData.CreateCopy(content);
        using var codec = SKCodec.Create(data);
        if (codec is null || (long)codec.Info.Width * codec.Info.Height > MaxPixels)
        {
            return null;
        }

        using var bitmap = SKBitmap.Decode(codec);
        if (bitmap is null)
        {
            return null;
        }

        if (codec.EncodedOrigin == SKEncodedOrigin.TopLeft)
        {
            return content;
        }

        using var upright = Turn(bitmap, codec.EncodedOrigin);
        using var image = SKImage.FromBitmap(upright);
        using var jpeg = image.Encode(SKEncodedImageFormat.Jpeg, 90);
        return jpeg.ToArray();
    }

    /// <summary>A phone saves the photo as the sensor saw it and only notes how the phone was held. Mirrored photos do not come from phones.</summary>
    private static SKBitmap Turn(SKBitmap photo, SKEncodedOrigin origin)
    {
        var degrees = origin switch
        {
            SKEncodedOrigin.RightTop => 90,
            SKEncodedOrigin.BottomRight => 180,
            SKEncodedOrigin.LeftBottom => 270,
            _ => 0,
        };
        var (width, height) = degrees % 180 == 0 ? (photo.Width, photo.Height) : (photo.Height, photo.Width);
        var turned = new SKBitmap(width, height);
        using var canvas = new SKCanvas(turned);
        canvas.Translate(width / 2f, height / 2f);
        canvas.RotateDegrees(degrees);
        canvas.DrawBitmap(photo, -photo.Width / 2f, -photo.Height / 2f, SKSamplingOptions.Default);
        return turned;
    }

    private static Document Draw(ExpenseSheet sheet, List<Photo> photos, int pdfCount, List<string> missing) => Document.Create(container =>
    {
        container.Page(page =>
        {
            Prepare(page, sheet, isWholeFile: pdfCount == 0);
            page.Content().PaddingTop(22).Row(row =>
            {
                row.Spacing(26);
                row.RelativeItem().Column(column =>
                {
                    Amount(column, sheet.Expense);
                    Facts(column, sheet.Expense);
                    History(column, sheet.Expense);
                    Attached(column, photos.Count, pdfCount, missing);
                });
                if (photos.Count > 0)
                {
                    row.ConstantItem(8.6f, Unit.Centimetre).AlignTop().Image(photos[0].Content).FitArea().WithRasterDpi(220);
                }
                else if (sheet.Expense.Trip is { } trip)
                {
                    row.ConstantItem(8.6f, Unit.Centimetre).Column(column => PerDiem(column, trip));
                }
            });
        });

        foreach (var photo in photos.Skip(1))
        {
            container.Page(page =>
            {
                Prepare(page, sheet, isWholeFile: pdfCount == 0);
                page.Content().PaddingTop(18).AlignCenter().Image(photo.Content).FitArea().WithRasterDpi(220);
            });
        }
    }).WithMetadata(new DocumentMetadata
    {
        Title = Title(sheet.Expense),
        Creator = "ExpenseFlow",
        CreationDate = sheet.CreatedAt,
        ModifiedDate = sheet.CreatedAt,
    });

    private static string Title(ExpenseDetailsDto expense) => Texts.Get("Expense #{0}", expense.Id);

    private static void Prepare(PageDescriptor page, ExpenseSheet sheet, bool isWholeFile)
    {
        page.Size(PageSizes.A4);
        page.Margin(1.6f, Unit.Centimetre);
        page.DefaultTextStyle(style => style.FontSize(9.5f).FontColor(Ink).LineHeight(1.3f));
        page.Header().BorderBottom(1.2f).BorderColor(Ink).PaddingBottom(10).Row(row =>
        {
            row.RelativeItem().Column(column =>
            {
                column.Item().Text(sheet.Company.Name).SemiBold().FontSize(12);
                column.Item().Text(string.Join(", ", CompanyLine(sheet.Company))).FontSize(8.5f).FontColor(Muted);
            });
            row.AutoItem().AlignBottom().Text(text =>
            {
                text.Span("Expense").SemiBold();
                text.Span("Flow").SemiBold().FontColor(Green);
            });
        });
        page.Footer().PaddingTop(8).DefaultTextStyle(style => style.FontSize(8).FontColor(Muted)).Row(row =>
        {
            row.RelativeItem().Text($"{Title(sheet.Expense)}. {Texts.Get("Created: {0} (Lithuanian time).", Moment(sheet.CreatedAt))}");
            row.AutoItem().Text(text =>
            {
                text.Span(Texts.Get("Page "));
                text.CurrentPageNumber();
                if (isWholeFile) // the pages of PDF documents are added later, so with them the total is not known here
                {
                    text.Span(Texts.Get(" of "));
                    text.TotalPages();
                }
            });
        });
    }

    private static IEnumerable<string> CompanyLine(Application.Entities.Company company)
    {
        if (!string.IsNullOrWhiteSpace(company.Code))
        {
            yield return Texts.Get("Company code {0}", company.Code);
        }

        if (!string.IsNullOrWhiteSpace(company.VatCode))
        {
            yield return Texts.Get("VAT code {0}", company.VatCode);
        }

        if (!string.IsNullOrWhiteSpace(company.Address))
        {
            yield return company.Address;
        }
    }

    private static void Amount(ColumnDescriptor column, ExpenseDetailsDto e)
    {
        column.Item().Text($"{Title(e)}, {Labels.Of(e.Status).ToLower(Formats.Culture)}").FontSize(11).SemiBold().FontColor(Muted);
        column.Item().Text(Formats.Money(e.Amount)).FontSize(28).Bold();
        if (e.Trip is null)
        {
            column.Item().Text(Texts.Get("VAT {0} ({1})", Formats.Money(e.VatAmount), Formats.Percent(e.VatRate))).FontColor(Muted);
        }
    }

    private static void Facts(ColumnDescriptor column, ExpenseDetailsDto e)
    {
        column.Item().PaddingTop(12).Table(table =>
        {
            table.ColumnsDefinition(columns =>
            {
                columns.ConstantColumn(84);
                columns.RelativeColumn();
            });

            void Fact(string name, string? value)
            {
                if (string.IsNullOrWhiteSpace(value))
                {
                    return;
                }

                table.Cell().Element(Cell).Text(name).FontColor(Muted);
                table.Cell().Element(Cell).Text(value);
            }

            Fact(Texts.Get("Employee"), e.EmployeeName);
            Fact(Texts.Get("Vendor"), e.Trip is null ? e.VendorName : null);
            Fact(Texts.Get("VAT code"), e.VendorVatCode);
            Fact(Texts.Get(e.Trip is null ? "Date" : "Return"), Day(e.ExpenseDate));
            Fact(Texts.Get("Category"), Labels.Of(e.Category));
            Fact(Texts.Get("Project"), $"{e.ProjectCode} {e.ProjectName}");
            Fact(Labels.Of(e.DocumentType), e.ReceiptNumber);
            Fact(Texts.Get(e.Trip is null ? "Description" : "Purpose of the trip"), e.Description);
            Fact(Texts.Get("Participants and purpose"), e.Participants);
            Fact(Texts.Get("Paid with"), e.Trip is not null ? null : Texts.Get(e.CompanyCard ? "Company's bank card" : "Employee's own money"));
        });
    }

    private static void History(ColumnDescriptor column, ExpenseDetailsDto e)
    {
        column.Item().PaddingTop(18).Text(Texts.Get("Progress")).SemiBold().FontSize(11);
        foreach (var step in StepsOf(e))
        {
            column.Item().ShowEntire().Element(Cell).Row(row =>
            {
                row.ConstantItem(84).Text(Moment(step.At)).FontColor(Muted);
                row.RelativeItem().Column(words =>
                {
                    words.Item().Text(text =>
                    {
                        text.Span(step.What).SemiBold();
                        text.Span(", " + step.Who);
                    });
                    if (!string.IsNullOrWhiteSpace(step.Words))
                    {
                        words.Item().Text(step.Words).FontColor(Muted);
                    }
                });
            });
        }
    }

    /// <summary>What happened to the expense, in order. Reminders are left out: they prove nothing.</summary>
    public static IReadOnlyList<SheetStep> StepsOf(ExpenseDetailsDto e)
    {
        var steps = new List<SheetStep> { new(e.CreatedAt, Texts.Get("Submitted"), e.EmployeeName, null) };
        steps.AddRange(e.Messages
            .Where(m => m.Kind != MessageKind.Reminder)
            .Select(m => new SheetStep(m.SentAt, Texts.Get(m.Kind == MessageKind.Question ? "Question" : "Answer"), m.AuthorName, m.Text)));
        steps.AddRange(e.Approvals
            .Select(a => new SheetStep(a.DecidedAt, Texts.Get(a.Decision.ToString()), a.ApproverName, a.Comment)));
        if (e.Approvals.Any(a => a.Decision == ApprovalDecision.Rejected && a.DecidedAt < e.SubmittedAt))
        {
            steps.Add(new SheetStep(e.SubmittedAt, Texts.Get("Corrected and submitted again"), e.EmployeeName, null));
        }

        if (e.PaidAt is { } paidAt && !e.CompanyCard) // the approval was the last step of an expense paid by the company
        {
            var number = string.IsNullOrWhiteSpace(e.PaymentReference) ? null : Texts.Get("Payment no. {0}", e.PaymentReference);
            steps.Add(new SheetStep(paidAt, Texts.Get("Paid"), e.PaidByName ?? Texts.Get("Accounting"), number));
        }

        return [.. steps.OrderBy(s => s.At)]; // a stable sort: steps of the same moment stay in the order above
    }

    private static void PerDiem(ColumnDescriptor column, PerDiemDto trip)
    {
        void Row(string name, string value, bool strong = false) => column.Item().BorderBottom(0.6f).BorderColor(Line).PaddingVertical(4).Row(row =>
        {
            row.RelativeItem().Text(text => Style(text.Span(name), strong));
            row.AutoItem().Text(text => Style(text.Span(value), strong));
        });

        column.Item().Text(Texts.Get("Per diem")).SemiBold().FontSize(11);
        column.Item().PaddingBottom(4).Text(trip.CountryName).FontColor(Muted);
        Row(Texts.Get("Departure"), $"{Day(trip.From)} {Hour(trip.LeftAt)}");
        Row(Texts.Get("Return"), $"{Day(trip.To)} {Hour(trip.BackAt)}");
        Row(Texts.Get("Official rate per day"), Formats.Money(trip.OfficialRate));
        if (trip.Percent < 100)
        {
            Row(Texts.Get("The company pays"), Formats.Percent(trip.Percent));
        }

        foreach (var line in trip.Lines)
        {
            Row($"{Texts.Get(line.IsShort ? "Days under 4 hours (20%)" : "Full days")}: {line.Days} × {Formats.Money(line.PerDay)}", Formats.Money(line.Amount));
        }

        Row(Texts.Get("Total"), Formats.Money(trip.Total), strong: true);
    }

    private static void Style(TextSpanDescriptor span, bool strong)
    {
        if (strong)
        {
            span.SemiBold();
        }
    }

    /// <summary>What is on the next pages, and what is not in this file at all.</summary>
    private static void Attached(ColumnDescriptor column, int photoCount, int pdfCount, List<string> missing)
    {
        if (photoCount > 1 || pdfCount > 0)
        {
            var words = photoCount == 0 ? "The documents are on the next pages." : "More documents are on the next pages.";
            column.Item().PaddingTop(14).Text(Texts.Get(words)).FontColor(Muted);
        }

        foreach (var name in missing)
        {
            column.Item().PaddingTop(6).Text(Texts.Get("The document \"{0}\" could not be added. Open it in ExpenseFlow.", name)).FontColor(Muted);
        }
    }

    private static IContainer Cell(IContainer container) =>
        container.BorderBottom(0.6f).BorderColor(Line).PaddingVertical(4).PaddingRight(6);

    private static string Day(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static string Hour(TimeOnly time) => time.ToString("HH:mm", CultureInfo.InvariantCulture);

    private static string Moment(DateTime utc) => LtTime.ToLocal(utc).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);
}

/// <summary>One line of the history on the sheet.</summary>
public sealed record SheetStep(DateTime At, string What, string Who, string? Words);
