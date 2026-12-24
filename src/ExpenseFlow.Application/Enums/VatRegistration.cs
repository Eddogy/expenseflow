namespace ExpenseFlow.Application.Enums;

/// <summary>What the register of VAT payers says about a number.</summary>
public enum VatRegistration
{
    Unknown = 0,       // the register did not answer, or does not know this country
    Registered = 1,
    NotRegistered = 2,
}
