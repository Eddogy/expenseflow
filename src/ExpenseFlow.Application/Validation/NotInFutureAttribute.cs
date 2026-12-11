using System.ComponentModel.DataAnnotations;

namespace ExpenseFlow.Application.Validation;

/// <summary>
/// Data ne ateityje („šiandien“ – Lietuvos laiku). 90 dienų ribos čia nėra, nes ta pati forma naudojama ir taisant
/// senesnę atmestą išlaidą; kitas ribas tikrina servisas.
/// </summary>
[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter)]
public sealed class NotInFutureAttribute : ValidationAttribute
{
    // Atributas priklausomybių per konstruktorių negauna, todėl TimeProvider imamas iš ValidationContext
    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        if (value is not DateOnly date)
        {
            return ValidationResult.Success; // tuščią reikšmę tikrina [Required], ne šis atributas
        }

        var time = validationContext.GetService(typeof(TimeProvider)) as TimeProvider ?? TimeProvider.System;
        string[] members = validationContext.MemberName is null ? [] : [validationContext.MemberName];

        return date > LtTime.Today(time)
            ? new ValidationResult("Data negali būti ateityje.", members)
            : ValidationResult.Success;
    }
}
