namespace ExpenseFlow.TestBank.Payments;

/// <summary>Payment states of ISO 20022, the common language of banks (code list "ExternalPaymentTransactionStatus1Code").</summary>
public static class PaymentStatus
{
    /// <summary>Received: written down, but nobody has confirmed it yet.</summary>
    public const string Received = "RCVD";

    /// <summary>Pending: confirmed, the bank is still working on it.</summary>
    public const string Pending = "PDNG";

    /// <summary>Accepted, settlement completed: the money has left the payer's account.</summary>
    public const string Paid = "ACSC";

    public const string Rejected = "RJCT";

    /// <summary>Cancelled by the payer before confirming.</summary>
    public const string Cancelled = "CANC";

    /// <summary>Only for a whole group: a part was paid and a part refused.</summary>
    public const string PartlyPaid = "PART";
}

/// <summary>Why a payment was refused (code list "ExternalStatusReason1Code").</summary>
public static class RejectReason
{
    public const string WrongAccount = "AC01";
    public const string NotEnoughMoney = "AM04";
}
