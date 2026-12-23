namespace ExpenseFlow.Application.Enums;

/// <summary>What the bank has said about a transfer so far.</summary>
public enum BankTransferStatus
{
    /// <summary>Handed to the bank, no answer recorded yet. Money may or may not have moved.</summary>
    Sent = 0,
    Accepted = 1,
    Rejected = 2,

    /// <summary>The order was cancelled before the bank paid anything.</summary>
    Cancelled = 3,
}
