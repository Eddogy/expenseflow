using System.ComponentModel.DataAnnotations;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Application.Services;
using ExpenseFlow.Application.Validation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseFlow.Api.Controllers;

/// <summary>Įkeliamas čekis (multipart/form-data). Atpažintos reikšmės – iš programėlės (FR-14), neprivalomos.
/// Ribos – kaip išlaidos laukų: milžiniška suma kitaip netilptų į decimal(18,2) ir baigtųsi 500 klaida.</summary>
public sealed class ReceiptUploadForm : IValidatableObject
{
    /// <summary>Senesnė atpažinta data – beveik neabejotinai atpažinimo klaida.</summary>
    public static readonly DateOnly MinRecognizedDate = new(2000, 1, 1);

    [Required(ErrorMessage = "Pasirinkite failą.")]
    public IFormFile File { get; set; } = null!;

    [Range(0.0, 100000.0, ErrorMessage = "Atpažinta suma – nuo 0 iki 100 000 €.")]
    public decimal? RecognizedAmount { get; set; }

    [NotInFuture]
    public DateOnly? RecognizedDate { get; set; }

    [StringLength(100, ErrorMessage = "Atpažintas pardavėjas – iki 100 simbolių.")]
    public string? RecognizedVendor { get; set; }

    public RecognitionStatus RecognitionStatus { get; set; } = RecognitionStatus.Neapdorota;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (RecognizedDate is { } date && date < MinRecognizedDate)
        {
            yield return new ValidationResult("Atpažinta data per sena.", [nameof(RecognizedDate)]);
        }
    }
}

/// <summary>Čekių failai (UC2; R5a, R9, R10). Failai atiduodami tik per šiuos veiksmus – ne kaip vieši failai.</summary>
[Route("api/v1")]
public sealed class ReceiptsController(IReceiptService receipts) : ApiControllerBase
{
    /// <summary>Čekio pridėjimas: JPG, PNG arba PDF iki 5 MB (tipas – pagal turinį), ne daugiau kaip 5 failai išlaidai.</summary>
    [HttpPost("expenses/{expenseId:int}/receipts")]
    [Authorize(Roles = AppRoles.Staff)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [RequestFormLimits(MultipartBodyLengthLimit = 6 * 1024 * 1024)]
    [ProducesResponseType<ReceiptDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Upload(int expenseId, [FromForm] ReceiptUploadForm form, CancellationToken ct)
    {
        await using var content = form.File.OpenReadStream();
        var upload = new ReceiptUpload(
            form.File.FileName,
            form.File.Length,
            content,
            form.RecognizedAmount,
            form.RecognizedDate,
            form.RecognizedVendor,
            form.RecognitionStatus);
        var receipt = await receipts.AddAsync(expenseId, upload, ct);
        return CreatedAtAction(nameof(Download), new { id = receipt.Id }, receipt);
    }

    /// <summary>Čekio failo atsisiuntimas (R10): autoriui, tvirtinti galinčiam vadovui ir buhalteriui.
    /// Paveikslėliai rodomi naršyklėje, PDF – atsisiunčiamas.</summary>
    [HttpGet("receipts/{id:int}/file")]
    [Authorize(Roles = AppRoles.AnyRole)]
    [Produces("image/jpeg", "image/png", "application/pdf")]
    public async Task<IActionResult> Download(int id, CancellationToken ct)
    {
        var file = await receipts.GetFileAsync(id, ct);
        return file.ContentType == "application/pdf"
            ? File(file.Content, file.ContentType, file.FileName)
            : File(file.Content, file.ContentType);
    }

    /// <summary>Čekio šalinimas (R1, R19) – tik kol išlaidą galima taisyti.</summary>
    [HttpDelete("receipts/{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await receipts.DeleteAsync(id, ct);
        return NoContent();
    }
}
