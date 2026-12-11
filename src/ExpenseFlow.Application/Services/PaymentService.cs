namespace ExpenseFlow.Application.Services;

public interface IPaymentService
{
    Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct);
    Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct);
    Task<BatchPaymentResult> PayBatchAsync(BatchPaymentRequest request, CancellationToken ct);
}

/// <summary>
/// Apmokėjimas: buhalteris apmoka patvirtintas išlaidas, o buhalterės išlaidą – direktorius (R11).
/// </summary>
public sealed class PaymentService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IUserDirectory directory,
    IAuditLog audit,
    TimeProvider time,
    ExpenseWarningCalculator warnings,
    IBankGateway bank) : IPaymentService
{
    // Ne daugiau kaip 50 vienu kartu – taisyklė tikrinama ir servise, ne tik API
    private const int MaxBatch = 50;
    /// <summary>Kas yra apmokėtojas: buhalteris ir (arba) direktorius (vadovas, neturintis savo vadovo).</summary>
    private sealed record Payer(CurrentEmployee Employee, bool IsAccountant, bool IsDirector)
    {
        /// <summary>Direktoriui netaikoma „tvirtinęs neapmoka“ – kitaip buhalterės išlaidos niekas neapmokėtų.</summary>
        public bool PaysAccountant => IsDirector && !IsAccountant;
    }

    private async Task<Payer> RequirePayerAsync(CancellationToken ct)
    {
        // Paprastas vadovas (ne direktorius) – 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris, AppRoles.Vadovas);
        var isAccountant = currentUser.IsInRole(AppRoles.Buhalteris);
        var isDirector = currentUser.IsInRole(AppRoles.Vadovas) &&
            await db.Employees.AnyAsync(e => e.Id == me.Id && e.ManagerId == null, ct);

        if (!isAccountant && !isDirector)
        {
            throw new ForbiddenException("Šiam veiksmui neturite teisių.");
        }

        return new Payer(me, isAccountant, isDirector);
    }

    /// <summary>Buhalteris apmoka bet kurią išlaidą, direktorius – tik buhalterių.</summary>
    private async Task<bool> MayPayAsync(Payer payer, string? authorUserId, CancellationToken ct) =>
        payer.IsAccountant ||
        (payer.IsDirector && authorUserId is not null &&
         await directory.IsInRoleAsync(authorUserId, AppRoles.Buhalteris, ct));

    public async Task<IReadOnlyList<PaymentItem>> GetApprovedAsync(CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);
        var me = payer.Employee;

        var allRows = await db.Expenses.AsNoTracking()
            .Where(e => e.Status == ExpenseStatus.Patvirtinta)
            .OrderBy(e => e.ExpenseDate).ThenBy(e => e.Id)
            .Select(e => new
            {
                e.Id,
                e.ExpenseDate,
                e.EmployeeId,
                EmployeeName = e.Employee.FirstName + " " + e.Employee.LastName,
                e.Employee.Iban,
                AuthorUserId = e.Employee.IdentityUserId,
                VendorName = e.Vendor.Name,
                ProjectCode = e.Project.Code,
                e.Amount,
                e.VendorId,
                e.ProjectId,
                e.ReceiptNumber,
                e.Category,
                e.DocumentType,
                e.Status,
                e.RowVersion,
                // Paskutinis patvirtinimas: kas ir kada
                LastApproval = e.Approvals
                    .Where(a => a.Decision == ApprovalDecision.Patvirtinta)
                    .OrderByDescending(a => a.DecidedAt)
                    .Select(a => new
                    {
                        a.ApproverId,
                        ApproverName = a.Approver.FirstName + " " + a.Approver.LastName,
                        a.DecidedAt,
                    })
                    .FirstOrDefault(),
            })
            .ToListAsync(ct);

        // Direktoriui – tik buhalterių išlaidos
        var rows = allRows;
        if (!payer.IsAccountant)
        {
            var allowed = new Dictionary<string, bool>();
            rows = [];
            foreach (var row in allRows)
            {
                var key = row.AuthorUserId ?? string.Empty;
                if (!allowed.TryGetValue(key, out var ok))
                {
                    ok = await MayPayAsync(payer, row.AuthorUserId, ct);
                    allowed[key] = ok;
                }

                if (ok)
                {
                    rows.Add(row);
                }
            }
        }

        var subjects = rows
            .Select(r => new WarningSubject(r.Id, r.EmployeeId, r.VendorId, r.ProjectId, r.ExpenseDate,
                r.Amount, r.ReceiptNumber, r.Category, r.DocumentType, r.Status))
            .ToList();
        var warningMap = await warnings.ForReviewersAsync(subjects, ct);

        return rows
            .Select(r => new PaymentItem(
                r.Id,
                r.ExpenseDate,
                r.EmployeeId,
                r.EmployeeName,
                // Direktorius pilno IBAN nemato (NF22)
                payer.IsAccountant ? r.Iban : IbanMask.Mask(r.Iban),
                r.VendorName,
                r.ProjectCode,
                r.Amount,
                r.LastApproval?.ApproverName,
                r.LastApproval?.DecidedAt,
                // Keturios akys: autorius neapmoka niekada, tvirtinęs vadovas – tik išimtis direktoriui (R11)
                CanPay: me.Id != r.EmployeeId && (payer.PaysAccountant || me.Id != r.LastApproval?.ApproverId),
                warningMap.TryGetValue(r.Id, out var list) ? list : [],
                r.RowVersion))
            .ToList();
    }

    public async Task MarkPaidAsync(int expenseId, PaymentRequest request, CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);
        var me = payer.Employee;

        // Approvals reikalingi taisyklei „tvirtinęs neapmoka“
        var expense = await db.Expenses
            .Include(e => e.Approvals)
            .Include(e => e.Employee)
            .FirstOrDefaultAsync(e => e.Id == expenseId, ct)
            ?? throw new NotFoundException("Išlaida nerasta.");
        db.UseClientRowVersion(expense, request.RowVersion); // R17

        if (!await MayPayAsync(payer, expense.Employee.IdentityUserId, ct))
        {
            throw new ForbiddenException("Šios išlaidos apmokėti negalite.");
        }

        expense.MarkPaid(me.Id, request.PaymentReference, LtTime.UtcNow(time), payer.PaysAccountant);
        audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(),
            $"Patvirtinta → Apmokėta, mokėjimo Nr. {expense.PaymentReference}");
        await db.SaveWithConcurrencyCheckAsync(ct);
    }

    /// <summary>
    /// Apmokėjimas per banką: kiekviena išlaida apdorojama atskirai, todėl viena atmesta netrukdo kitoms.
    /// Tvarka: patikrinamos visos taisyklės, siunčiama į banką, tada įrašoma „Apmokėta“.
    /// </summary>
    public async Task<BatchPaymentResult> PayBatchAsync(BatchPaymentRequest request, CancellationToken ct)
    {
        var payer = await RequirePayerAsync(ct);
        var me = payer.Employee;

        // Dubliai sąraše – apmokama vieną kartą
        var items = (request.Items ?? []).DistinctBy(i => i.ExpenseId).ToList();
        if (items.Count == 0)
        {
            throw new BusinessRuleException("Pažymėkite bent vieną išlaidą.", "items");
        }

        if (items.Count > MaxBatch)
        {
            throw new BusinessRuleException($"Vienu kartu galima apmokėti ne daugiau kaip {MaxBatch} išlaidų.", "items");
        }

        var lines = new List<BatchPaymentLine>();
        var paidAmount = 0m;
        foreach (var item in items)
        {
            // Kiekviena išlaida – atskirai, kad ankstesnės klaida nepatektų į šios įrašymą
            db.ChangeTracker.Clear();
            string? sentReference = null;
            try
            {
                var expense = await db.Expenses
                    .Include(e => e.Approvals)
                    .Include(e => e.Employee)
                    .FirstOrDefaultAsync(e => e.Id == item.ExpenseId, ct)
                    ?? throw new NotFoundException("Išlaida nerasta.");
                db.UseClientRowVersion(expense, item.RowVersion); // R17: jei ką tik pakeitė kitas – įrašant bus konfliktas

                if (!await MayPayAsync(payer, expense.Employee.IdentityUserId, ct))
                {
                    throw new ForbiddenException("Šios išlaidos apmokėti negalite.");
                }

                expense.EnsureCanBePaidBy(me.Id, payer.PaysAccountant); // R7, R11 – PRIEŠ siunčiant pinigus

                var result = await bank.SendTransferAsync(new BankTransfer(
                    $"{expense.Employee.FirstName} {expense.Employee.LastName}",
                    expense.Employee.Iban,
                    expense.Amount,
                    $"Išlaidų kompensacija, išlaida Nr. {expense.Id}",
                    $"EF-{expense.Id}"), ct);
                if (!result.Accepted)
                {
                    lines.Add(new BatchPaymentLine(expense.Id, false, null, result.RejectReason));
                    continue;
                }

                sentReference = result.Reference!;
                expense.MarkPaid(me.Id, sentReference, LtTime.UtcNow(time), payer.PaysAccountant);
                audit.Add(AuditActions.ExpensePaid, nameof(Expense), expense.Id.ToString(),
                    $"Patvirtinta → Apmokėta per banką, mokėjimo Nr. {sentReference}");
                await db.SaveWithConcurrencyCheckAsync(ct);

                lines.Add(new BatchPaymentLine(expense.Id, true, sentReference, null));
                paidAmount += expense.Amount;
            }
            catch (Exception ex) when (ex is BusinessRuleException or ForbiddenException or NotFoundException or ConflictException)
            {
                // Bankas pavedimą priėmė, bet išlaidą ką tik pakeitė kitas – grąžiname banko numerį rankiniam įrašymui
                var error = sentReference is null
                    ? ex.Message
                    : $"{ex.Message} Pavedimas banke jau išsiųstas (Nr. {sentReference}) – įrašykite šį numerį ranka.";
                lines.Add(new BatchPaymentLine(item.ExpenseId, false, sentReference, error));
            }
        }

        db.ChangeTracker.Clear();
        var paidCount = lines.Count(l => l.Paid);
        return new BatchPaymentResult(paidCount, lines.Count - paidCount, paidAmount, lines);
    }
}
