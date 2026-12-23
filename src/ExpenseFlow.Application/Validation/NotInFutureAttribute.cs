using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Validation;

/// <summary>
/// The date is not in the future ("today" is Lithuanian). The 90-day limit is not here, because the same form is used for
/// correcting an older rejected expense; the service checks the other limits.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter)]
public sealed class NotInFutureAttribute : ValidationAttribute
{
    // An attribute gets no dependencies through its constructor, so TimeProvider comes from ValidationContext
    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        if (value is not DateOnly date)
        {
            return ValidationResult.Success; // [Required] checks an empty value, not this attribute
        }

        var time = validationContext.GetService(typeof(TimeProvider)) as TimeProvider ?? TimeProvider.System;
        string[] members = validationContext.MemberName is null ? [] : [validationContext.MemberName];

        return date > LtTime.Today(time)
            ? new ValidationResult(Texts.Get("The date cannot be in the future."), members)
            : ValidationResult.Success;
    }
}
