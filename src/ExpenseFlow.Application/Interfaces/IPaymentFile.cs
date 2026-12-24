namespace ExpenseFlow.Application.Interfaces;

/// <summary>Writes a payment order as a file the website of a bank can read.</summary>
public interface IPaymentFile
{
    string ContentType { get; }
    string FileExtension { get; }

    /// <param name="order">Who pays, to whom and how much.</param>
    /// <param name="createdAt">Lithuanian time.</param>
    byte[] Write(BankOrder order, DateTime createdAt);
}
