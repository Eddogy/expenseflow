namespace ExpenseFlow.Application.Enums;

/// <summary>Where a payment order is on its way.</summary>
public enum PaymentOrderStatus
{
    /// <summary>Written down, but nobody has confirmed it in the bank yet. No money has moved.</summary>
    Waiting = 0,

    /// <summary>Confirmed: the bank is working on it.</summary>
    Processing = 1,

    /// <summary>The bank has answered about every transfer. Some of them may still be refused.</summary>
    Finished = 2,
    Cancelled = 3,
}

/// <summary>How the order reaches the bank.</summary>
public enum PaymentChannel
{
    /// <summary>Straight to the bank, where a person confirms it.</summary>
    Bank = 0,

    /// <summary>A SEPA file the accountant uploads to the bank of the company: works with any bank and needs no contract.</summary>
    File = 1,
}

/// <summary>What happened when the bank was asked about an order.</summary>
public enum BankContact
{
    Answered = 0,

    /// <summary>No answer for now. Nothing is lost: it is asked again.</summary>
    Silent = 1,

    /// <summary>The bank does not know the order. A person has to look at the bank statement and decide.</summary>
    Unknown = 2,
}
