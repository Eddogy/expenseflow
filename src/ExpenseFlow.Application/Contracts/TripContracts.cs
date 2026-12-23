using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Contracts;

public sealed record PerDiemCountryOption(string Code, string Name, int Rate);

/// <summary>What the trip form needs. Outside RatesFrom–RatesUntil another official list applies, so the form asks to check the amount.</summary>
public sealed record TripFormLookups(
    IReadOnlyList<PerDiemCountryOption> Countries,
    IReadOnlyList<ProjectOption> Projects,
    DateOnly RatesFrom,
    DateOnly RatesUntil,
    string RatesSource,
    DateOnly? HireDate);

/// <summary>Where and when. The times decide whether the first and the last day are paid in full.</summary>
public sealed record TripDates(
    [Required(ErrorMessage = "Choose a country.")] string CountryCode,
    DateOnly From,
    TimeOnly LeftAt,
    DateOnly To,
    TimeOnly BackAt);

public sealed record PerDiemLineDto(int Days, decimal PerDay, decimal Amount, bool IsShort);

/// <summary>The whole calculation, so that everybody can check it by hand. Percent: the part of the official rate the company pays.</summary>
public sealed record PerDiemDto(
    string CountryCode,
    string CountryName,
    DateOnly From,
    TimeOnly LeftAt,
    DateOnly To,
    TimeOnly BackAt,
    int Days,
    int OfficialRate,
    int Percent,
    IReadOnlyList<PerDiemLineDto> Lines,
    decimal Total);

public sealed record TripRequest(
    [Required(ErrorMessage = "Enter the dates of the trip.")] TripDates Dates,
    [Range(1, int.MaxValue, ErrorMessage = "Choose a project.")] int ProjectId,
    [Required(ErrorMessage = "Enter the purpose of the trip.")]
    [StringLength(300, MinimumLength = 5, ErrorMessage = "The purpose must be 5 to 300 characters long.")] string Purpose);

public sealed record UpdateTripRequest(
    [Required(ErrorMessage = "The expense data is missing.")] TripRequest Trip,
    [Required(ErrorMessage = "The record version is missing. Refresh the page.")] byte[] RowVersion);
