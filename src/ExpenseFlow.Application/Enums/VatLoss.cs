namespace ExpenseFlow.Application.Enums;

/// <summary>Why the company does not get all of the VAT back. The website turns the code into a sentence.</summary>
public enum VatLoss
{
    None = 0,
    NoInvoice = 1,           // a till receipt or another paper that is not a VAT invoice
    BuyerNotNamed = 2,       // a fuel receipt could count as an invoice, but the company is not printed on it
    ClientEntertainment = 3, // the law gives back only half
    AnotherCountry = 4,      // foreign VAT is not deducted here, it is asked back separately
}
