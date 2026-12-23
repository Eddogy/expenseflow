namespace ExpenseFlow.Application.Enums;

/// <summary>The database keeps the number, so a new category goes only at the end.</summary>
public enum ExpenseCategory
{
    Fuel = 0,
    Meals = 1,
    Transport = 2,
    Accommodation = 3,
    Equipment = 4,
    Other = 5,
    ClientEntertainment = 6, // participants and purpose are required, only 50% of VAT is reclaimable
    Communications = 7, // mobile and internet services
    PerDiem = 8, // worked out from a business trip, cannot be chosen for a purchase
}
