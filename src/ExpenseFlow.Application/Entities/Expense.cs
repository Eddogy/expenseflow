using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Entities;

/// <summary>
/// An expense is a state machine. Only the methods of this class change its status and fields, so the rules cannot be bypassed.
/// </summary>
public class Expense : AuditableEntity
{
    public const int MaxReceipts = 5;

    /// <summary>Days an expense has to wait before its author may remind the manager, and the same again before the next reminder.</summary>
    public const int ReminderAfterDays = 3;

    // The lists change only through methods (Approve, AddReceipt…), so that the rules are not bypassed
    private readonly List<Approval> _approvals = [];
    private readonly List<Receipt> _receipts = [];
    private readonly List<BankTransfer> _transfers = [];
    private readonly List<ExpenseMessage> _messages = [];

    // An expense is created only by Create, which checks the fields
    private Expense()
    {
    }

    public int EmployeeId { get; private set; }
    public Employee Employee { get; private set; } = null!;
    /// <summary>Empty for a per diem: nothing was bought from anybody.</summary>
    public int? VendorId { get; private set; }
    public Vendor? Vendor { get; private set; }
    public int ProjectId { get; private set; }
    public Project Project { get; private set; } = null!;

    /// <summary>The version of the row, changed by the database on every update: it shows that somebody else has changed the expense.</summary>
    public byte[] RowVersion { get; private set; } = [];
    public DateOnly ExpenseDate { get; private set; }
    public decimal Amount { get; private set; }
    public int VatRate { get; private set; }
    public decimal VatAmount { get; private set; }
    public ExpenseCategory Category { get; private set; }
    public DocumentType DocumentType { get; private set; }
    public string Description { get; private set; } = string.Empty;
    public string? Participants { get; private set; }
    public string ReceiptNumber { get; private set; } = string.Empty;

    /// <summary>Is our company printed on a fuel receipt? Without it the receipt proves neither the cost nor the VAT.</summary>
    public bool BuyerNamed { get; private set; }

    /// <summary>
    /// Paid with the bank card of the company. The manager still decides about it and it is in all the reports, but there is
    /// nobody to pay back, so the approval is its last step.
    /// </summary>
    public bool CompanyCard { get; private set; }

    /// <summary>Only for a per diem: the amount comes from here.</summary>
    public BusinessTrip? Trip { get; private set; }

    public ExpenseStatus Status { get; private set; } = ExpenseStatus.Submitted;
    public DateTime? PaidAt { get; private set; }
    public string? PaymentReference { get; private set; }
    public int? PaidById { get; private set; }
    public Employee? PaidBy { get; private set; }

    /// <summary>
    /// Set while a transfer waits for the bank's answer. Kept on the expense, not only on the transfer, because changing
    /// it changes RowVersion: of two accountants who press "Pay" together only one gets through.
    /// </summary>
    public DateTime? TransferSentAt { get; private set; }

    /// <summary>
    /// When it was last handed to the manager: the waiting is counted from here. Empty until it is saved, because the database
    /// context writes the time, the same as CreatedAt.
    /// </summary>
    public DateTime? SubmittedAt { get; private set; }

    /// <summary>Set while the manager's question waits for an answer: meanwhile the employee has the turn.</summary>
    public DateTime? QuestionAskedAt { get; private set; }

    /// <summary>
    /// The last reminder of this wait. It is a message and not a column: a reminder does not change the expense, so the page
    /// the manager has open stays valid. Load Messages first.
    /// </summary>
    public DateTime? RemindedAt => _messages.Where(m => m.Kind == MessageKind.Reminder && m.SentAt >= SubmittedAt).Max(m => (DateTime?)m.SentAt);

    public IReadOnlyCollection<ExpenseMessage> Messages => _messages;
    public IReadOnlyCollection<Approval> Approvals => _approvals;
    public IReadOnlyCollection<Receipt> Receipts => _receipts;
    public IReadOnlyCollection<BankTransfer> Transfers => _transfers;

    /// <summary>A new expense always starts as "Submitted".</summary>
    public static Expense Create(int employeeId, ExpenseDetails details)
    {
        var expense = new Expense { EmployeeId = employeeId };
        expense.Apply(details);
        return expense;
    }

    /// <summary>A per diem. It is dated by the day of coming back, and its number is made from that day.</summary>
    public static Expense CreateTrip(int employeeId, int projectId, string purpose, BusinessTrip trip)
    {
        var expense = new Expense { EmployeeId = employeeId };
        expense.ApplyTrip(projectId, purpose, trip);
        return expense;
    }

    public void UpdateTrip(int projectId, string purpose, BusinessTrip trip, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        if (!IsPerDiem)
        {
            throw new BusinessRuleException("This expense is not a per diem.");
        }

        ApplyTrip(projectId, purpose, trip);
        HandBackToManager();
    }

    public bool IsPerDiem => Category == ExpenseCategory.PerDiem;

    /// <summary>May the employee correct or delete this expense? Only the author, and only while it is "Submitted" or "Rejected".</summary>
    public bool CanBeModifiedBy(int employeeId) =>
        EmployeeId == employeeId && Status is ExpenseStatus.Submitted or ExpenseStatus.Rejected;

    /// <summary>
    /// Only the author corrects it, while it is "Submitted" or "Rejected". A corrected rejected expense becomes "Submitted"
    /// again and goes back to the manager.
    /// </summary>
    public void UpdateDetails(ExpenseDetails details, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        if (IsPerDiem)
        {
            throw new BusinessRuleException("A per diem is corrected by changing the trip.");
        }

        Apply(details);
        HandBackToManager();
    }

    /// <summary>A correction puts a rejected expense back into the manager's queue and answers an open question.</summary>
    private void HandBackToManager()
    {
        QuestionAskedAt = null;
        if (Status == ExpenseStatus.Rejected)
        {
            Status = ExpenseStatus.Submitted;
            SubmittedAt = null; // a new wait begins
        }
    }

    /// <summary>Called on every save: writes the time only if the expense has just been submitted.</summary>
    public void StampSubmission(DateTime utcNow) => SubmittedAt ??= utcNow;

    /// <summary>The manager asks without rejecting: the expense stays where it is and waits for the author's answer.</summary>
    public void Ask(int managerEmployeeId, string question, DateTime utcNow)
    {
        EnsureStatus("You can ask only about a submitted expense.", ExpenseStatus.Submitted);
        if (managerEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("This is your own expense.");
        }

        AddMessage(managerEmployeeId, MessageKind.Question, question, "The question must be 5 to 300 characters long.", 5, utcNow);
        QuestionAskedAt = utcNow;
    }

    /// <summary>Only the author answers, and only while a question is open.</summary>
    public void Answer(int employeeId, string answer, DateTime utcNow)
    {
        if (employeeId != EmployeeId)
        {
            throw new ForbiddenException("Only the person who submitted the expense can answer.");
        }

        if (!CanBeAnsweredBy(employeeId))
        {
            throw new BusinessRuleException("There is no question to answer.");
        }

        AddMessage(employeeId, MessageKind.Answer, answer, "The answer must be 2 to 300 characters long.", 2, utcNow);
        QuestionAskedAt = null;
    }

    public bool CanBeAnsweredBy(int employeeId) =>
        EmployeeId == employeeId && Status == ExpenseStatus.Submitted && QuestionAskedAt is not null;

    /// <summary>The author's nudge. Once in three days at most, so that it stays polite.</summary>
    public void Remind(int employeeId, DateTime utcNow)
    {
        if (employeeId != EmployeeId)
        {
            throw new ForbiddenException("Only the person who submitted the expense can remind about it.");
        }

        if (!CanBeRemindedBy(employeeId, utcNow))
        {
            throw new BusinessRuleException(new("You can remind only about an expense that has waited for {0} days, and once in {0} days.", ReminderAfterDays));
        }

        _messages.Add(new ExpenseMessage { AuthorId = employeeId, Kind = MessageKind.Reminder, SentAt = utcNow });
    }

    public bool CanBeRemindedBy(int employeeId, DateTime utcNow) =>
        EmployeeId == employeeId && Status == ExpenseStatus.Submitted && QuestionAskedAt is null &&
        (RemindedAt ?? SubmittedAt) <= utcNow.AddDays(-ReminderAfterDays);

    private void AddMessage(int authorId, MessageKind kind, string text, string lengthMessage, int minLength, DateTime utcNow)
    {
        var trimmed = text?.Trim() ?? string.Empty;
        if (trimmed.Length < minLength || trimmed.Length > ExpenseMessage.MaxLength)
        {
            throw new BusinessRuleException(lengthMessage, "text");
        }

        _messages.Add(new ExpenseMessage { AuthorId = authorId, Kind = kind, Text = trimmed, SentAt = utcNow });
    }

    /// <summary>
    /// Only a "Submitted" expense can be approved, not one's own, and only with a document. The service must load Receipts first.
    /// </summary>
    public void Approve(int approverEmployeeId, string? comment, DateTime utcNow)
    {
        EnsureStatus("Only a submitted expense can be approved.", ExpenseStatus.Submitted);
        if (approverEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("You cannot approve your own expense.");
        }

        if (_receipts.Count == 0 && !IsPerDiem)
        {
            throw new BusinessRuleException("An expense without a document cannot be approved.");
        }

        Status = CompanyCard ? ExpenseStatus.Paid : ExpenseStatus.Approved;
        PaidAt = CompanyCard ? utcNow : null;
        QuestionAskedAt = null;
        _approvals.Add(new Approval
        {
            ApproverId = approverEmployeeId,
            Decision = ApprovalDecision.Approved,
            Comment = string.IsNullOrWhiteSpace(comment) ? null : comment.Trim(),
            DecidedAt = utcNow,
        });
    }

    /// <summary>The manager rejects it: a comment is required (5–300 characters), so that the employee knows what to correct.</summary>
    public void Reject(int approverEmployeeId, string comment, DateTime utcNow)
    {
        EnsureStatus("Only a submitted expense can be rejected.", ExpenseStatus.Submitted);
        if (approverEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("You cannot reject your own expense.");
        }

        ReturnToAuthor(approverEmployeeId, comment, utcNow);
    }

    /// <summary>
    /// The accountant sees a mistake the manager has missed: the approved expense goes back to its author, and after the
    /// correction the manager decides again. Not while its money is on the way.
    /// </summary>
    public void SendBack(int accountantEmployeeId, string reason, DateTime utcNow)
    {
        if (!CanBeSentBack)
        {
            throw new BusinessRuleException("Only an approved expense that is not paid yet can be sent back.");
        }

        EnsureNoTransferInProgress();
        if (accountantEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("This is your own expense.");
        }

        ReturnToAuthor(accountantEmployeeId, reason, utcNow);
    }

    /// <summary>Until the money leaves. With the card of the company it left before the expense was written down, so a mistake can always be corrected.</summary>
    public bool CanBeSentBack => Status == ExpenseStatus.Approved || (CompanyCard && Status == ExpenseStatus.Paid);

    private void ReturnToAuthor(int decidedById, string comment, DateTime utcNow)
    {
        var text = comment?.Trim() ?? string.Empty;
        if (text.Length is < 5 or > 300)
        {
            throw new BusinessRuleException("The reason must be 5 to 300 characters long.", "comment");
        }

        Status = ExpenseStatus.Rejected;
        PaidAt = null;
        QuestionAskedAt = null;
        _approvals.Add(new Approval
        {
            ApproverId = decidedById,
            Decision = ApprovalDecision.Rejected,
            Comment = text,
            DecidedAt = utcNow,
        });
    }

    /// <summary>
    /// The check before paying (changes nothing): it runs before the transfer, so that money does not leave for nothing.
    /// directorPaysAccountant: the director approves and pays the accountant's expense, because there is nobody else to pay it;
    /// there are still four eyes, because the author and the director are different people.
    /// </summary>
    public void EnsureCanBePaidBy(int payerEmployeeId, bool directorPaysAccountant = false)
    {
        EnsureStatus("Only an approved expense can be paid.", ExpenseStatus.Approved);
        if (payerEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("You cannot pay your own expense.");
        }

        if (LastApproverId == payerEmployeeId && !directorPaysAccountant)
        {
            throw new BusinessRuleException("The manager who approved the expense cannot also pay it.");
        }
    }

    /// <summary>
    /// Four eyes: neither the author nor the person who approved it can pay (for the exception see EnsureCanBePaidBy).
    /// </summary>
    public void MarkPaid(int payerEmployeeId, string paymentReference, DateTime utcNow, bool directorPaysAccountant = false)
    {
        EnsureCanBePaidBy(payerEmployeeId, directorPaysAccountant);
        EnsureNoTransferInProgress();

        var reference = paymentReference?.Trim() ?? string.Empty;
        if (!Regex.IsMatch(reference, RegexPatterns.PaymentReference))
        {
            throw new BusinessRuleException("Payment no.: 3–50 capital letters, digits, \"-\" or \"/\".", "paymentReference");
        }

        SetPaid(payerEmployeeId, reference, utcNow);
    }

    /// <summary>
    /// Step one of a bank payment: reserve the expense. Save the result before calling the bank.
    /// Load Employee and Approvals first.
    /// </summary>
    public BankTransfer StartTransfer(string endToEndId, int payerEmployeeId, DateTime utcNow, bool directorPaysAccountant = false)
    {
        EnsureCanBePaidBy(payerEmployeeId, directorPaysAccountant);
        EnsureNoTransferInProgress();

        var transfer = new BankTransfer(endToEndId, Employee.FullName, Employee.Iban, Amount, payerEmployeeId, utcNow);
        _transfers.Add(transfer);
        TransferSentAt = utcNow;
        return transfer;
    }

    /// <summary>The transfer still waiting for an answer, if there is one. Load Transfers first.</summary>
    public BankTransfer? OpenTransfer => _transfers.SingleOrDefault(t => t.Status == BankTransferStatus.Sent);

    /// <summary>Step two, the bank said yes. The payer is whoever started the transfer, even if another person finishes it.</summary>
    public void ConfirmTransfer(string reference, DateTime utcNow)
    {
        var transfer = RequireOpenTransfer();
        transfer.Accept(reference, utcNow);
        TransferSentAt = null;
        SetPaid(transfer.RequestedById, reference, utcNow);
    }

    /// <summary>Step two, the bank said no. The expense stays approved and can be paid again.</summary>
    public void RejectTransfer(string reason, DateTime utcNow)
    {
        RequireOpenTransfer().Reject(reason, utcNow);
        TransferSentAt = null;
    }

    /// <summary>Step two, nobody confirmed it in the bank. No money has left, so the expense can be paid again.</summary>
    public void CancelTransfer(DateTime utcNow)
    {
        RequireOpenTransfer().Cancel(utcNow);
        TransferSentAt = null;
    }

    private BankTransfer RequireOpenTransfer() =>
        OpenTransfer ?? throw new InvalidOperationException($"Expense {Id} has no transfer in progress.");

    // Paying by hand while the bank is still thinking could pay the same expense twice
    private void EnsureNoTransferInProgress()
    {
        if (TransferSentAt is not null)
        {
            throw new BusinessRuleException("The payment for this expense was already sent to the bank and is waiting for an answer.");
        }
    }

    private void SetPaid(int payerEmployeeId, string reference, DateTime utcNow)
    {
        Status = ExpenseStatus.Paid;
        PaidAt = utcNow;
        PaymentReference = reference;
        PaidById = payerEmployeeId;
    }

    /// <summary>
    /// Up to 5 files, only by the author and only while the expense can be corrected. A file added to a rejected expense is
    /// a correction, so the expense becomes "Submitted" again.
    /// </summary>
    public void AddReceipt(Receipt receipt, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        if (_receipts.Count >= MaxReceipts)
        {
            throw new BusinessRuleException(new("An expense can have at most {0} files.", MaxReceipts), "file");
        }

        _receipts.Add(receipt);
        HandBackToManager();
    }

    /// <summary>Returns the removed record, because the service deletes the file itself from the disk.</summary>
    public Receipt RemoveReceipt(int receiptId, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        var receipt = _receipts.FirstOrDefault(r => r.Id == receiptId)
            ?? throw new NotFoundException("Document not found.");
        _receipts.Remove(receipt);
        return receipt;
    }

    /// <summary>
    /// Only one's own "Submitted" or "Rejected" expense can be deleted. One that has ever been approved is kept for accounting,
    /// even if it was sent back later: it may have a refused bank transfer. Load Approvals first.
    /// </summary>
    public void EnsureCanBeDeletedBy(int employeeId)
    {
        EnsureCanBeModifiedBy(employeeId);
        if (LastApproverId is not null)
        {
            throw new BusinessRuleException("This expense was already approved once, so it stays in the records. Correct it instead.");
        }
    }

    public bool CanBeDeletedBy(int employeeId) => CanBeModifiedBy(employeeId) && LastApproverId is null;

    /// <summary>The Id of the manager who approved it last, for the four eyes rule.</summary>
    public int? LastApproverId => _approvals
        .Where(a => a.Decision == ApprovalDecision.Approved)
        .OrderByDescending(a => a.DecidedAt)
        .Select(a => (int?)a.ApproverId)
        .FirstOrDefault();

    /// <summary>Not the author is a 403 (rights), a wrong status is a 400 (rule).</summary>
    public void EnsureCanBeModifiedBy(int employeeId)
    {
        if (EmployeeId != employeeId)
        {
            throw new ForbiddenException("Only the person who submitted the expense can change or delete it.");
        }

        EnsureStatus("An approved or paid expense cannot be changed or deleted.", ExpenseStatus.Submitted, ExpenseStatus.Rejected);
    }

    private void EnsureStatus(string message, params ExpenseStatus[] allowed)
    {
        if (!allowed.Contains(Status))
        {
            throw new BusinessRuleException(message);
        }
    }

    private void ApplyTrip(int projectId, string purpose, BusinessTrip trip)
    {
        var description = CheckDescription(purpose, "purpose");
        ProjectId = projectId;
        Trip = trip;
        ExpenseDate = trip.To;
        Amount = trip.Total;
        VatRate = 0;
        VatAmount = 0m;
        Category = ExpenseCategory.PerDiem;
        DocumentType = DocumentType.PerDiemCalculation;
        Description = description;
        ReceiptNumber = $"PD-{trip.To:yyyyMMdd}";
    }

    /// <summary>The length is checked after Trim, so that spaces do not make the text longer.</summary>
    private static string CheckDescription(string? text, string field)
    {
        var trimmed = (text ?? string.Empty).Trim();
        return trimmed.Length is >= 5 and <= 300
            ? trimmed
            : throw new BusinessRuleException("The description must be 5 to 300 characters long.", field);
    }

    private void Apply(ExpenseDetails d)
    {
        if (d.Category == ExpenseCategory.PerDiem || d.DocumentType == DocumentType.PerDiemCalculation)
        {
            throw new BusinessRuleException("A per diem is worked out from a trip and cannot be typed in.", "category");
        }

        if (d.Amount is < 0.01m or > 100000m)
        {
            throw new BusinessRuleException("The amount must be between €0.01 and €100,000.", "amount");
        }

        // An error and not silent rounding: the user must see what is saved
        if (HasMoreThanTwoDecimals(d.Amount))
        {
            throw new BusinessRuleException("The amount can have up to 2 decimals.", "amount");
        }

        if (d.VatAmount is { } givenVat && HasMoreThanTwoDecimals(givenVat))
        {
            throw new BusinessRuleException("The VAT amount can have up to 2 decimals.", "vatAmount");
        }

        if (d.VatRate is < 0 or > VatCalculator.MaxRate)
        {
            throw new BusinessRuleException("This VAT rate is not allowed.", "vatRate");
        }

        var description = CheckDescription(d.Description, "description");

        // VAT that was not given is calculated from the rate; with a 0% rate VAT is always 0
        var vat = d.VatRate == 0 ? 0m : d.VatAmount ?? VatCalculator.FromGross(d.Amount, d.VatRate);
        if (d.VatRate == 0 && d.VatAmount is > 0m)
        {
            throw new BusinessRuleException("With a 0% rate, VAT must be 0.", "vatAmount");
        }

        if (vat < 0m || vat > VatCalculator.MaxVat(d.Amount))
        {
            throw new BusinessRuleException(new("VAT must be between €0 and {0}.", VatCalculator.MaxVat(d.Amount)), "vatAmount");
        }

        var participants = string.IsNullOrWhiteSpace(d.Participants) ? null : d.Participants.Trim();
        if (d.Category == ExpenseCategory.ClientEntertainment && participants is null)
        {
            throw new BusinessRuleException("For client entertainment, enter the participants and the purpose.", "participants");
        }

        if (participants is { Length: > 300 })
        {
            throw new BusinessRuleException("Participants and purpose can be up to 300 characters long.", "participants");
        }

        // The fields change only after all the checks, so that an expense is never half changed
        VendorId = d.VendorId;
        ProjectId = d.ProjectId;
        ExpenseDate = d.ExpenseDate;
        Amount = d.Amount;
        VatRate = d.VatRate;
        VatAmount = vat;
        Category = d.Category;
        DocumentType = d.DocumentType;
        Description = description;
        Participants = d.Category == ExpenseCategory.ClientEntertainment ? participants : null;
        ReceiptNumber = d.ReceiptNumber.Trim().ToUpperInvariant();
        BuyerNamed = d.BuyerNamed && CashReceiptRules.CanReplaceInvoice(d.DocumentType, d.Category, d.Amount);
        CompanyCard = d.CompanyCard;
    }

    /// <summary>12.10 and 12.100 are fine (the same number), 12.105 is not.</summary>
    private static bool HasMoreThanTwoDecimals(decimal value) => decimal.Round(value, 2) != value;
}
