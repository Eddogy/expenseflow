namespace ExpenseFlow.Application.Entities;

/// <summary>
/// One payment order: expenses that are paid together and confirmed once. It is saved BEFORE the bank hears about it, so whatever
/// breaks, the order shows that money may be on its way. Money moves only after a person has confirmed it in the bank.
/// </summary>
public class PaymentOrder : Entity
{
    private readonly List<BankTransfer> _transfers = [];

    // for EF Core
    private PaymentOrder()
    {
    }

    public PaymentOrder(string number, PaymentChannel channel, int requestedById, DateTime utcNow)
    {
        Number = number;
        Channel = channel;
        RequestedById = requestedById;
        RequestedAt = utcNow;
    }

    /// <summary>Our number, for example EF-20261223-K7P2QX. The bank carries out one number only once.</summary>
    public string Number { get; private set; } = string.Empty;
    public PaymentChannel Channel { get; private set; }
    public PaymentOrderStatus Status { get; private set; } = PaymentOrderStatus.Waiting;

    /// <summary>The number of the order in the bank. Empty until the bank has taken it.</summary>
    public string? BankPaymentId { get; private set; }

    /// <summary>The page of the bank where the order is confirmed. Whoever has the link can confirm, so only the payer gets it.</summary>
    public string? ConfirmUrl { get; private set; }

    public int RequestedById { get; private set; }
    public Employee RequestedBy { get; private set; } = null!;
    public DateTime RequestedAt { get; private set; }
    public DateTime? FinishedAt { get; private set; }

    public IReadOnlyCollection<BankTransfer> Transfers => _transfers;

    public bool IsOpen => Status is PaymentOrderStatus.Waiting or PaymentOrderStatus.Processing;

    /// <summary>Takes an expense into the order; the expense itself checks that this person may pay it. Load its Employee and Approvals first.</summary>
    public void Add(Expense expense, bool directorPaysAccountant = false) =>
        _transfers.Add(expense.StartTransfer($"{Number}-{expense.Id}", RequestedById, RequestedAt, directorPaysAccountant));

    public void TakenByBank(string bankPaymentId, string confirmUrl) => (BankPaymentId, ConfirmUrl) = (bankPaymentId, confirmUrl);

    /// <summary>
    /// Writes down what the bank says about every transfer and returns the expenses that became paid. A transfer the bank says
    /// nothing about stays open. Load Transfers, their expenses and the transfers of those expenses first.
    /// </summary>
    public IReadOnlyList<Expense> Apply(IReadOnlyCollection<TransferAnswer> answers, DateTime utcNow)
    {
        var paid = new List<Expense>();
        foreach (var transfer in Open())
        {
            var answer = answers.FirstOrDefault(a => a.EndToEndId == transfer.EndToEndId);
            switch (answer?.Kind)
            {
                case TransferAnswerKind.Processing:
                    Status = PaymentOrderStatus.Processing;
                    break;
                case TransferAnswerKind.Paid:
                    transfer.Expense.ConfirmTransfer(answer.Reference ?? transfer.EndToEndId, utcNow);
                    paid.Add(transfer.Expense);
                    break;
                case TransferAnswerKind.Refused:
                    transfer.Expense.RejectTransfer(answer.Reason?.English ?? "The bank refused the payment.", utcNow);
                    break;
                case TransferAnswerKind.Cancelled:
                    transfer.Expense.CancelTransfer(utcNow);
                    break;
            }
        }

        FinishIfDone(utcNow);
        return paid;
    }

    /// <summary>A person has seen in the bank that the money left. The payment numbers are ours: the bank prints them on the statement.</summary>
    public IReadOnlyList<Expense> MarkPaid(DateTime utcNow) =>
        Apply([.. Open().Select(t => new TransferAnswer(t.EndToEndId, TransferAnswerKind.Paid))], utcNow);

    /// <summary>Nothing was paid: the expenses can be paid again.</summary>
    public void Cancel(DateTime utcNow) =>
        Apply([.. Open().Select(t => new TransferAnswer(t.EndToEndId, TransferAnswerKind.Cancelled))], utcNow);

    private List<BankTransfer> Open() => [.. _transfers.Where(t => t.Status == BankTransferStatus.Sent)];

    private void FinishIfDone(DateTime utcNow)
    {
        if (!IsOpen || _transfers.Any(t => t.Status == BankTransferStatus.Sent))
        {
            return;
        }

        Status = _transfers.All(t => t.Status == BankTransferStatus.Cancelled) ? PaymentOrderStatus.Cancelled : PaymentOrderStatus.Finished;
        FinishedAt = utcNow;
        ConfirmUrl = null; // the link has done its work
    }
}
