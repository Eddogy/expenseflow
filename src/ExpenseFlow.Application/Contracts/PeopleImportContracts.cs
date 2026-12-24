using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

public sealed record PeopleImportRequest(
    [Required(ErrorMessage = "Paste the list or choose a file.")]
    [StringLength(200_000, ErrorMessage = "The list is too long. Add people in several parts.")] string Text);

/// <summary>One person as the list was understood. Problems say what to correct in this line; IsManager: others in the list name this person.</summary>
public sealed record ImportedPersonDto(
    int Line,
    string Name,
    string Email,
    string Position,
    string Department,
    string? Manager,
    bool IsManager,
    IReadOnlyList<string> Problems);

/// <summary>Problems are those of the whole list, for example a missing column. SavedIds is empty until the list is saved.</summary>
public sealed record PeopleImportResult(IReadOnlyList<ImportedPersonDto> People, IReadOnlyList<string> Problems, IReadOnlyList<int> SavedIds)
{
    public bool IsReady => People.Count > 0 && Problems.Count == 0 && People.All(p => p.Problems.Count == 0);
}
