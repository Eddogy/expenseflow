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

/// <summary>An uploaded document (multipart/form-data). The recognised values come from the app and are optional.
/// They have the same limits as an expense: a huge amount would not fit into decimal(18,2) and would end in a 500.</summary>
public sealed class ReceiptUploadForm : IValidatableObject
{
    /// <summary>An older recognised date is almost certainly a recognition mistake.</summary>
    public static readonly DateOnly MinRecognizedDate = new(2000, 1, 1);

    [Required(ErrorMessage = "Choose a file.")]
    public IFormFile File { get; set; } = null!;

    [Range(0.0, 100000.0, ErrorMessage = "The recognized amount must be between €0 and €100,000.")]
    public decimal? RecognizedAmount { get; set; }

    [NotInFuture]
    public DateOnly? RecognizedDate { get; set; }

    [StringLength(100, ErrorMessage = "The recognized vendor can be up to 100 characters long.")]
    public string? RecognizedVendor { get; set; }

    public RecognitionStatus RecognitionStatus { get; set; } = RecognitionStatus.NotProcessed;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (RecognizedDate is { } date && date < MinRecognizedDate)
        {
            yield return new ValidationResult("The recognized date is too old.", [nameof(RecognizedDate)]);
        }
    }
}

/// <summary>Document files. They are given out only through these actions, never as public files.</summary>
[Route("api/v1")]
public sealed class ReceiptsController(IReceiptService receipts) : ApiControllerBase
{
    /// <summary>Adds a document: JPG, PNG or PDF up to 5 MB (the type is checked by the content), at most 5 files per expense.</summary>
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

    /// <summary>Downloads a document: for the author, the manager who may approve it and the accountant.
    /// Pictures open in the browser, a PDF is downloaded.</summary>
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

    /// <summary>Removes a document, only while the expense can still be corrected.</summary>
    [HttpDelete("receipts/{id:int}")]
    [Authorize(Roles = AppRoles.Staff)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await receipts.DeleteAsync(id, ct);
        return NoContent();
    }
}
