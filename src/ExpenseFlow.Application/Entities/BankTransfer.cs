namespace ExpenseFlow.Application.Entities;

/// <summary>
/// One transfer to one employee, a line of a <see cref="PaymentOrder"/>.
/// Created and changed only by <see cref="Expense"/>, so it always agrees with the expense status.
/// </summary>
public class BankTransfer : Entity
{
    // for EF Core
    private BankTransfer()
    {
    }

    internal BankTransfer(string endToEndId, string beneficiaryName, string beneficiaryIban, decimal amount, int requestedById, DateTime utcNow)
    {
        EndToEndId = endToEndId;
        BeneficiaryName = beneficiaryName;
        BeneficiaryIban = beneficiaryIban;
        Amount = amount;
        RequestedById = requestedById;
        RequestedAt = utcNow;
    }

    public int ExpenseId { get; private set; }
    public Expense Expense { get; private set; } = null!;
    public int PaymentOrderId { get; private set; }
    public PaymentOrder PaymentOrder { get; private set; } = null!;

    /// <summary>Our own number, printed on the bank statement. The bank carries out one number only once.</summary>
    public string EndToEndId { get; private set; } = string.Empty;

    // Copied from the employee card, so the history stays true after the card changes
    public string BeneficiaryName { get; private set; } = string.Empty;
    public string BeneficiaryIban { get; private set; } = string.Empty;
    public decimal Amount { get; private set; }

    public BankTransferStatus Status { get; private set; } = BankTransferStatus.Sent;

    /// <summary>The bank's payment number, once accepted.</summary>
    public string? Reference { get; private set; }
    public string? RejectReason { get; private set; }

    public int RequestedById { get; private set; }
    public Employee RequestedBy { get; private set; } = null!;
    public DateTime RequestedAt { get; private set; }
    public DateTime? AnsweredAt { get; private set; }

    internal void Accept(string reference, DateTime utcNow)
    {
        Status = BankTransferStatus.Accepted;
        Reference = reference;
        AnsweredAt = utcNow;
    }

    internal void Reject(string reason, DateTime utcNow)
    {
        Status = BankTransferStatus.Rejected;
        RejectReason = reason.Length > 200 ? reason[..200] : reason;
        AnsweredAt = utcNow;
    }

    internal void Cancel(DateTime utcNow)
    {
        Status = BankTransferStatus.Cancelled;
        AnsweredAt = utcNow;
    }
}
