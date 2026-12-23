namespace ExpenseFlow.Application.Interfaces;

/// <summary>Writes a payment order as a file the website of a bank can read.</summary>
public interface IPaymentFile
{
    string ContentType { get; }
    string FileExtension { get; }

    /// <param name="payFrom">The company and its account.</param>
    /// <param name="createdAt">Lithuanian time.</param>
    byte[] Write(BankOrder order, CompanyOptions payFrom, DateTime createdAt);
}
