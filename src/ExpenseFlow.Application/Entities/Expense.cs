using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Entities;

/// <summary>
/// Išlaida – būsenų mašina. Būseną ir laukus keičia tik šios klasės metodai, todėl taisyklių apeiti neįmanoma.
/// </summary>
public class Expense : AuditableEntity
{
    public const int MaxReceipts = 5;

    // Sąrašai keičiami tik per metodus (Approve, AddReceipt…), kad nebūtų apeitos taisyklės
    private readonly List<Approval> _approvals = [];
    private readonly List<Receipt> _receipts = [];
    private readonly List<BankTransfer> _transfers = [];

    // Išlaida kuriama tik per Create, kuris patikrina laukus
    private Expense()
    {
    }

    public int EmployeeId { get; private set; }
    public Employee Employee { get; private set; } = null!;
    public int VendorId { get; private set; }
    public Vendor Vendor { get; private set; } = null!;
    public int ProjectId { get; private set; }
    public Project Project { get; private set; } = null!;

    /// <summary>Eilutės versija, kurią DB keičia su kiekvienu pakeitimu: pagal ją matome, kad išlaidą tuo metu pakeitė kitas.</summary>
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
    public ExpenseStatus Status { get; private set; } = ExpenseStatus.Pateikta;
    public DateTime? PaidAt { get; private set; }
    public string? PaymentReference { get; private set; }
    public int? PaidById { get; private set; }
    public Employee? PaidBy { get; private set; }

    /// <summary>
    /// Set while a transfer waits for the bank's answer. Kept on the expense, not only on the transfer, because changing
    /// it changes RowVersion: of two accountants who press "Pay" together only one gets through.
    /// </summary>
    public DateTime? TransferSentAt { get; private set; }

    public IReadOnlyCollection<Approval> Approvals => _approvals;
    public IReadOnlyCollection<Receipt> Receipts => _receipts;
    public IReadOnlyCollection<BankTransfer> Transfers => _transfers;

    /// <summary>Nauja išlaida visada pradeda būsenoje „Pateikta“.</summary>
    public static Expense Create(int employeeId, ExpenseDetails details)
    {
        var expense = new Expense { EmployeeId = employeeId };
        expense.Apply(details);
        return expense;
    }

    /// <summary>Ar darbuotojas gali taisyti ar trinti šią išlaidą: tik autorius ir tik kol ji „Pateikta“ ar „Atmesta“.</summary>
    public bool CanBeModifiedBy(int employeeId) =>
        EmployeeId == employeeId && Status is ExpenseStatus.Pateikta or ExpenseStatus.Atmesta;

    /// <summary>
    /// Taiso tik autorius, kol išlaida „Pateikta“ arba „Atmesta“. Pataisyta atmesta išlaida vėl tampa „Pateikta“
    /// ir keliauja vadovui iš naujo.
    /// </summary>
    public void UpdateDetails(ExpenseDetails details, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        Apply(details);
        if (Status == ExpenseStatus.Atmesta)
        {
            Status = ExpenseStatus.Pateikta;
        }
    }

    /// <summary>
    /// Tvirtinti galima tik „Pateikta“, ne savo ir su bent vienu dokumentu. Servisas prieš tai turi užkrauti Receipts.
    /// </summary>
    public void Approve(int approverEmployeeId, string? comment, DateTime utcNow)
    {
        EnsureStatus("Patvirtinti galima tik pateiktą išlaidą.", ExpenseStatus.Pateikta);
        if (approverEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("Savo išlaidos tvirtinti negalima.");
        }

        if (_receipts.Count == 0)
        {
            throw new BusinessRuleException("Išlaidos be čekio patvirtinti negalima.");
        }

        Status = ExpenseStatus.Patvirtinta;
        _approvals.Add(new Approval
        {
            ApproverId = approverEmployeeId,
            Decision = ApprovalDecision.Patvirtinta,
            Comment = string.IsNullOrWhiteSpace(comment) ? null : comment.Trim(),
            DecidedAt = utcNow,
        });
    }

    /// <summary>Vadovas atmeta: komentaras privalomas (5–300 simbolių), kad darbuotojas žinotų, ką taisyti.</summary>
    public void Reject(int approverEmployeeId, string comment, DateTime utcNow)
    {
        EnsureStatus("Atmesti galima tik pateiktą išlaidą.", ExpenseStatus.Pateikta);
        if (approverEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("Savo išlaidos atmesti negalima.");
        }

        var text = comment?.Trim() ?? string.Empty;
        if (text.Length is < 5 or > 300)
        {
            throw new BusinessRuleException("Atmetimo priežastis privaloma (5–300 simbolių).", "comment");
        }

        Status = ExpenseStatus.Atmesta;
        _approvals.Add(new Approval
        {
            ApproverId = approverEmployeeId,
            Decision = ApprovalDecision.Atmesta,
            Comment = text,
            DecidedAt = utcNow,
        });
    }

    /// <summary>
    /// Patikra prieš apmokant (nieko nekeičia): per banką ji daroma prieš pavedimą, kad pinigai neišeitų be reikalo.
    /// directorPaysAccountant – buhalterės išlaidą tvirtina ir apmoka direktorius, nes kito apmokėtojo nėra;
    /// keturios akys išlieka – autorė ir direktorius yra skirtingi žmonės.
    /// </summary>
    public void EnsureCanBePaidBy(int payerEmployeeId, bool directorPaysAccountant = false)
    {
        EnsureStatus("Apmokėti galima tik patvirtintą išlaidą.", ExpenseStatus.Patvirtinta);
        if (payerEmployeeId == EmployeeId)
        {
            throw new BusinessRuleException("Savo išlaidos apmokėti negalima.");
        }

        if (LastApproverId == payerEmployeeId && !directorPaysAccountant)
        {
            throw new BusinessRuleException("Tvirtinęs vadovas tos pačios išlaidos apmokėti negali.");
        }
    }

    /// <summary>
    /// Keturių akių principas: apmoka ne autorius ir ne tas, kas tvirtino (išimtis – žr. EnsureCanBePaidBy).
    /// </summary>
    public void MarkPaid(int payerEmployeeId, string paymentReference, DateTime utcNow, bool directorPaysAccountant = false)
    {
        EnsureCanBePaidBy(payerEmployeeId, directorPaysAccountant);
        EnsureNoTransferInProgress();

        var reference = paymentReference?.Trim() ?? string.Empty;
        if (!Regex.IsMatch(reference, RegexPatterns.PaymentReference))
        {
            throw new BusinessRuleException("Mokėjimo Nr.: 3–50 didžiųjų raidžių, skaitmenų, „-“ arba „/“.", "paymentReference");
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

    private BankTransfer RequireOpenTransfer() =>
        OpenTransfer ?? throw new InvalidOperationException($"Expense {Id} has no transfer in progress.");

    // Paying by hand while the bank is still thinking could pay the same expense twice
    private void EnsureNoTransferInProgress()
    {
        if (TransferSentAt is not null)
        {
            throw new BusinessRuleException("Pavedimas už šią išlaidą jau išsiųstas į banką, laukiama atsakymo.");
        }
    }

    private void SetPaid(int payerEmployeeId, string reference, DateTime utcNow)
    {
        Status = ExpenseStatus.Apmoketa;
        PaidAt = utcNow;
        PaymentReference = reference;
        PaidById = payerEmployeeId;
    }

    /// <summary>
    /// Iki 5 failų, tik autorius ir tik kol išlaidą galima taisyti. Failas atmestai išlaidai – pataisymas,
    /// todėl ji vėl tampa „Pateikta“.
    /// </summary>
    public void AddReceipt(Receipt receipt, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        if (_receipts.Count >= MaxReceipts)
        {
            throw new BusinessRuleException($"Vienai išlaidai galima pridėti ne daugiau kaip {MaxReceipts} failus.", "file");
        }

        _receipts.Add(receipt);
        if (Status == ExpenseStatus.Atmesta)
        {
            Status = ExpenseStatus.Pateikta;
        }
    }

    /// <summary>Grąžina pašalintą įrašą, nes patį failą diske ištrina servisas.</summary>
    public Receipt RemoveReceipt(int receiptId, int editorEmployeeId)
    {
        EnsureCanBeModifiedBy(editorEmployeeId);
        var receipt = _receipts.FirstOrDefault(r => r.Id == receiptId)
            ?? throw new NotFoundException("Čekis nerastas.");
        _receipts.Remove(receipt);
        return receipt;
    }

    /// <summary>Trinti galima tik savo „Pateikta“ arba „Atmesta“ išlaidą; patvirtintos ir apmokėtos saugomos (apskaita).</summary>
    public void EnsureCanBeDeletedBy(int employeeId) => EnsureCanBeModifiedBy(employeeId);

    /// <summary>Paskutinio tvirtinusio vadovo Id – keturių akių taisyklei.</summary>
    public int? LastApproverId => _approvals
        .Where(a => a.Decision == ApprovalDecision.Patvirtinta)
        .OrderByDescending(a => a.DecidedAt)
        .Select(a => (int?)a.ApproverId)
        .FirstOrDefault();

    /// <summary>Ne autorius – 403 (teisės), netinkama būsena – 400 (taisyklė).</summary>
    public void EnsureCanBeModifiedBy(int employeeId)
    {
        if (EmployeeId != employeeId)
        {
            throw new ForbiddenException("Taisyti ir trinti išlaidą gali tik jos autorius.");
        }

        EnsureStatus("Patvirtintos ar apmokėtos išlaidos keisti ir trinti negalima.", ExpenseStatus.Pateikta, ExpenseStatus.Atmesta);
    }

    private void EnsureStatus(string message, params ExpenseStatus[] allowed)
    {
        if (!allowed.Contains(Status))
        {
            throw new BusinessRuleException(message);
        }
    }

    private void Apply(ExpenseDetails d)
    {
        if (d.Amount is < 0.01m or > 100000m)
        {
            throw new BusinessRuleException("Suma turi būti nuo 0,01 iki 100 000 €.", "amount");
        }

        // Klaida, o ne tylus apvalinimas: naudotojas turi matyti, kas įrašyta
        if (HasMoreThanTwoDecimals(d.Amount))
        {
            throw new BusinessRuleException("Suma – ne daugiau kaip 2 skaitmenys po kablelio.", "amount");
        }

        if (d.VatAmount is { } givenVat && HasMoreThanTwoDecimals(givenVat))
        {
            throw new BusinessRuleException("PVM suma – ne daugiau kaip 2 skaitmenys po kablelio.", "vatAmount");
        }

        if (d.VatRate is < 0 or > VatCalculator.MaxRate)
        {
            throw new BusinessRuleException("Neleistinas PVM tarifas.", "vatRate");
        }

        // Ilgis tikrinamas po Trim, kad tarpai neprailgintų teksto
        var description = (d.Description ?? string.Empty).Trim();
        if (description.Length is < 5 or > 300)
        {
            throw new BusinessRuleException("Aprašymas – nuo 5 iki 300 simbolių.", "description");
        }

        // Nenurodytas PVM skaičiuojamas pagal tarifą; kai tarifas 0 %, PVM visada 0
        var vat = d.VatRate == 0 ? 0m : d.VatAmount ?? VatCalculator.FromGross(d.Amount, d.VatRate);
        if (d.VatRate == 0 && d.VatAmount is > 0m)
        {
            throw new BusinessRuleException("Kai PVM tarifas 0 %, PVM suma turi būti 0.", "vatAmount");
        }

        if (vat < 0m || vat > VatCalculator.MaxVat(d.Amount))
        {
            throw new BusinessRuleException($"PVM suma turi būti nuo 0 iki {Formats.Money(VatCalculator.MaxVat(d.Amount))}.", "vatAmount");
        }

        var participants = string.IsNullOrWhiteSpace(d.Participants) ? null : d.Participants.Trim();
        if (d.Category == ExpenseCategory.Reprezentacija && participants is null)
        {
            throw new BusinessRuleException("Reprezentacijai privaloma nurodyti dalyvius ir tikslą.", "participants");
        }

        if (participants is { Length: > 300 })
        {
            throw new BusinessRuleException("Dalyviai ir tikslas – iki 300 simbolių.", "participants");
        }

        // Laukai keičiami tik po visų patikrų, kad išlaida neliktų pusiau pakeista
        VendorId = d.VendorId;
        ProjectId = d.ProjectId;
        ExpenseDate = d.ExpenseDate;
        Amount = d.Amount;
        VatRate = d.VatRate;
        VatAmount = vat;
        Category = d.Category;
        DocumentType = d.DocumentType;
        Description = description;
        Participants = d.Category == ExpenseCategory.Reprezentacija ? participants : null;
        ReceiptNumber = d.ReceiptNumber.Trim().ToUpperInvariant();
    }

    /// <summary>12,10 ir 12,100 – tinka (tas pats skaičius), 12,105 – ne.</summary>
    private static bool HasMoreThanTwoDecimals(decimal value) => decimal.Round(value, 2) != value;
}
