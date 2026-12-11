namespace ExpenseFlow.Application.Services;

/// <summary>
/// Išlaidų paslauga. Sąsaja – kad valdiklis vėliau priklausytų nuo „lizdo“, o ne nuo konkrečios klasės
/// (ir testuose būtų galima įstatyti netikrą).
/// </summary>
public interface IExpenseService
{
    Task<ExpensePage> ListMineAsync(ExpenseFilter filter, CancellationToken ct);
    Task<ExpenseDetailsDto> GetAsync(int id, CancellationToken ct);
    Task<ExpenseDetailsDto> CreateAsync(ExpenseRequest request, CancellationToken ct);
    Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateExpenseRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
}

/// <summary>
/// Servisas tik „orkestruoja“: užkrauna duomenis → patikrina teises ir taisykles → kviečia esybės metodus → įrašo.
/// Taisyklių jame mažai, nes pagrindinės gyvena pačioje Expense klasėje.
/// Priklausomybes (duomenų bazę, naudotoją) gauna per konstruktorių (priklausomybių įterpimas).
/// </summary>
public sealed class ExpenseService(IAppDbContext db, ICurrentUser currentUser, IAuditLog audit, IReceiptStorage storage, TimeProvider time) : IExpenseService
{
    /// <summary>Išlaida negali būti senesnė nei 90 dienų (tikrinama registruojant).</summary>
    public const int MaxAgeDays = 90;

    /// <summary>Didžiausias „Mano išlaidų“ puslapis.</summary>
    public const int MaxListPageSize = 1000;

    public async Task<ExpensePage> ListMineAsync(ExpenseFilter filter, CancellationToken ct)
    {
        // Reikia vaidmens (bet kurio) IR susieto aktyvaus darbuotojo: paskyra be vaidmens (laukia administratoriaus) – 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);

        // AsNoTracking – tik skaitome, todėl EF nereikia „sekti“ pakeitimų (greičiau). Where – filtras (SQL WHERE).
        // Užklausa dar NEvykdoma: ji tik sudaroma, vykdys ją pirmas CountAsync / ToListAsync.
        var query = db.Expenses.AsNoTracking().Where(e => e.EmployeeId == me.Id);

        // Kiekvienas filtras pridedamas tik jei jis nurodytas
        if (filter.Status is { } status)
        {
            query = query.Where(e => e.Status == status);
        }

        if (filter.ProjectId is { } projectId)
        {
            query = query.Where(e => e.ProjectId == projectId);
        }

        if (filter.From is { } from)
        {
            query = query.Where(e => e.ExpenseDate >= from);
        }

        if (filter.To is { } to)
        {
            query = query.Where(e => e.ExpenseDate <= to);
        }

        // Svetainė „Mano išlaidų“ filtruoja pati, todėl leidžiama paimti iki 1000 eilučių (kaip „Visose išlaidose“)
        var page = Math.Clamp(filter.Page, 1, Paging.MaxPage);
        var size = Math.Clamp(filter.PageSize, 1, MaxListPageSize);

        // await – laukiame duomenų bazės, bet nelaikome serverio gijos užimtos
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(e => e.ExpenseDate).ThenByDescending(e => e.Id) // naujausios viršuje
            .Skip((page - 1) * size).Take(size)                                  // tik šio puslapio eilutės
            .Select(e => new ExpenseListItem(                                    // tik reikalingi laukai
                e.Id, e.ExpenseDate, e.VendorId, e.Vendor.Name, e.ProjectId, e.Project.Code, e.Project.Name, e.Category,
                e.Amount, e.VatAmount, e.Status, e.Receipts.Count(), e.Description, e.ReceiptNumber))
            .ToListAsync(ct);

        return new ExpensePage(items, total, page, size);
    }

    public async Task<ExpenseDetailsDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.All); // vaidmuo būtinas ir peržiūrai
        var viewer = await currentUser.GetViewerAsync(ct);

        // Include – kartu su išlaida užkrauk ir susijusius įrašus (tai SQL JOIN); VisibleTo – matomumo taisyklė
        var expense = await db.Expenses.AsNoTracking()
            .Include(e => e.Employee).ThenInclude(e => e.Manager)
            .Include(e => e.Vendor)
            .Include(e => e.Project)
            .Include(e => e.PaidBy)
            .Include(e => e.Receipts)
            .Include(e => e.Approvals).ThenInclude(a => a.Approver)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Išlaida nerasta."); // svetima išlaida irgi „nerasta“

        return ToDetails(expense, viewer);
    }

    public async Task<ExpenseDetailsDto> CreateAsync(ExpenseRequest request, CancellationToken ct)
    {
        // Reikia vaidmens (bet kurio) IR susieto aktyvaus darbuotojo: paskyra be vaidmens (laukia administratoriaus) – 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);

        // Įdarbinimo datos reikia taisyklei „išlaida ne anksčiau nei įdarbinimas“. Select – imame tik vieną lauką, ne visą darbuotoją.
        var hireDate = await db.Employees.Where(x => x.Id == me.Id).Select(x => x.HireDate).FirstAsync(ct);

        var details = request.ToDetails();
        await ValidateDetailsAsync(details, hireDate, checkMaxAge: true, ct); // taisyklės, kurioms reikia duomenų bazės
        _ = Expense.Create(me.Id, details); // esybės taisyklės (suma, PVM, reprezentacija) – klaidos dar prieš transakciją

        // Išlaida ir jos audito įrašas – VIENOJE transakcijoje: Id žinomas tik po pirmo įrašymo, o jei antras
        // įrašymas nepavyktų, atšaukiami abu. Dublikato patikra (R5b) – toje pačioje SERIALIZABLE transakcijoje:
        // du vienu metu atsiųsti vienodi užklausimai nebegali abu „nerasti“ dublikato (antrasis gauna aklavietę,
        // ji pakartojama ir tada dublikatas jau randamas → 409).
        // Vykdymo strategija (SQL Server nustatyta EnableRetryOnFailure) kartoja VISĄ bloką po laikinos klaidos,
        // todėl kiekvienas bandymas pradedamas švariai: nauja esybė, o nepavykusio bandymo objektai pamirštami.
        var strategy = db.Database.CreateExecutionStrategy();
        var attempt = 0;
        var expenseId = await strategy.ExecuteAsync(async () =>
        {
            if (attempt++ > 0)
            {
                db.ChangeTracker.Clear();
            }

            await using var transaction = await db.BeginSerializableTransactionAsync(ct);
            await EnsureNotDuplicateAsync(details, expenseId: null, me.Id, ct);
            var expense = Expense.Create(me.Id, details);
            db.Expenses.Add(expense);

            // Pirmas SaveChanges suteikia išlaidai Id; tik tada žinome, ką įrašyti į audito žurnalą
            await db.SaveChangesAsync(ct);
            audit.Add(AuditActions.ExpenseCreated, nameof(Expense), expense.Id.ToString(), Formats.Money(expense.Amount));
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return expense.Id;
        });

        return await GetAsync(expenseId, ct);
    }

    public async Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateExpenseRequest request, CancellationToken ct)
    {
        // Reikia vaidmens (bet kurio) IR susieto aktyvaus darbuotojo: paskyra be vaidmens (laukia administratoriaus) – 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var viewer = await currentUser.GetViewerAsync(ct);

        // Be AsNoTracking: šį kartą išlaidą KEIČIAME, todėl EF turi sekti pakeitimus. VisibleTo – svetima išlaida „nerasta“.
        var expense = await db.Expenses
            .Include(e => e.Employee)
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Išlaida nerasta.");

        // Teisės ir būsena pirmiausia: ne autoriui – 403, netinkamai būsenai – 400. Tik tada tikriname laukus.
        expense.EnsureCanBeModifiedBy(me.Id);
        db.UseClientRowVersion(expense, request.RowVersion); // R17: lyginsime su versija, kurią žmogus matė

        var details = request.Expense.ToDetails();

        // 90 dienų riba tikrinama tik jei data KEIČIAMA: kitaip seniai atmestos išlaidos nebūtų galima pataisyti
        await ValidateDetailsAsync(details, expense.Employee.HireDate, checkMaxAge: details.ExpenseDate != expense.ExpenseDate, ct);
        await EnsureNotDuplicateAsync(details, expense.Id, me.Id, ct); // pati išlaida dublikatu nelaikoma

        var before = expense.Status;
        expense.UpdateDetails(details, me.Id); // atmesta išlaida po pataisymo vėl tampa „Pateikta“
        audit.Add(AuditActions.ExpenseUpdated, nameof(Expense), expense.Id.ToString(),
            before != expense.Status ? $"{Labels.Of(before)} → {Labels.Of(expense.Status)}" : "Pakeisti išlaidos duomenys");
        await db.SaveWithConcurrencyCheckAsync(ct);

        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        // Reikia vaidmens (bet kurio) IR susieto aktyvaus darbuotojo: paskyra be vaidmens (laukia administratoriaus) – 403
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var viewer = await currentUser.GetViewerAsync(ct);

        // Include čekius ir tvirtinimus: trinant išlaidą jie šalinami kartu (kaskada)
        var expense = await db.Expenses
            .Include(e => e.Receipts)
            .Include(e => e.Approvals)
            .VisibleTo(viewer)
            .FirstOrDefaultAsync(e => e.Id == id, ct)
            ?? throw new NotFoundException("Išlaida nerasta.");

        expense.EnsureCanBeDeletedBy(me.Id); // patvirtintos ir apmokėtos išlaidos saugomos (apskaita)

        var files = expense.Receipts.Select(r => r.StoredName).ToList();
        db.Expenses.Remove(expense);
        audit.Add(AuditActions.ExpenseDeleted, nameof(Expense), id.ToString(),
            $"{Labels.Of(expense.Status)}, {Formats.Money(expense.Amount)}, čekių: {files.Count}");
        await db.SaveWithConcurrencyCheckAsync(ct);

        // Failus šaliname TIK po sėkmingo įrašymo: jei duomenų bazė nepavyktų, nelieka išlaidos be dokumento
        foreach (var storedName in files)
        {
            await storage.DeleteAsync(storedName, ct);
        }
    }

    /// <summary>Galutinė patikra serveryje: PVM tarifas, aktyvus pardavėjas ir projektas, data. checkMaxAge = false – taisant nepakeistą datą.</summary>
    private async Task ValidateDetailsAsync(ExpenseDetails d, DateOnly hireDate, bool checkMaxAge, CancellationToken ct)
    {
        if (!VatCalculator.AllowedRates.Contains(d.VatRate))
        {
            throw new BusinessRuleException($"Leidžiami PVM tarifai: {string.Join(", ", VatCalculator.AllowedRates)} %.", "vatRate");
        }

        // Any – ar yra bent vienas toks įrašas (SQL: EXISTS). Neaktyvus pardavėjas naujose išlaidose nebesiūlomas.
        if (!await db.Vendors.AnyAsync(v => v.Id == d.VendorId && v.IsActive, ct))
        {
            throw new BusinessRuleException("Pasirinkite aktyvų pardavėją.", "vendorId");
        }

        var project = await db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == d.ProjectId && p.IsActive, ct)
            ?? throw new BusinessRuleException("Pasirinkite aktyvų projektą.", "projectId");

        // „Šiandien“ – Lietuvos laiku iš TimeProvider (testuose jį galima sustabdyti)
        var today = LtTime.Today(time);
        if (d.ExpenseDate > today)
        {
            throw new BusinessRuleException("Data negali būti ateityje.", "expenseDate");
        }

        if (checkMaxAge && d.ExpenseDate < today.AddDays(-MaxAgeDays))
        {
            throw new BusinessRuleException($"Išlaida negali būti senesnė nei {MaxAgeDays} dienų.", "expenseDate");
        }

        if (d.ExpenseDate < hireDate)
        {
            throw new BusinessRuleException("Data negali būti ankstesnė už įdarbinimo datą.", "expenseDate");
        }

        if (!project.Covers(d.ExpenseDate))
        {
            var end = project.EndDate?.ToString("yyyy-MM-dd") ?? "…";
            throw new BusinessRuleException($"Data turi patekti į projekto laikotarpį ({project.StartDate:yyyy-MM-dd} – {end}).", "expenseDate");
        }
    }

    /// <summary>
    /// Dublikatas: to paties darbuotojo išlaida su tuo pačiu pardavėju ir data, kai sutampa suma ARBA čekio numeris.
    /// Atsakymas 409 (konfliktas). Registruojant kviečiama SERIALIZABLE transakcijoje, kad vienu metu atsiųsti vienodi
    /// užklausimai abu neprasmuktų pro šią patikrą.
    /// </summary>
    private async Task EnsureNotDuplicateAsync(ExpenseDetails d, int? expenseId, int employeeId, CancellationToken ct)
    {
        var amount = d.Amount;
        var receiptNumber = d.ReceiptNumber.Trim().ToUpperInvariant();
        var duplicateId = await db.Expenses
            .Where(e => e.EmployeeId == employeeId && e.VendorId == d.VendorId && e.ExpenseDate == d.ExpenseDate &&
                        (e.Amount == amount || e.ReceiptNumber == receiptNumber) &&
                        (expenseId == null || e.Id != expenseId)) // taisant, pati išlaida neskaičiuojama
            .Select(e => (int?)e.Id)
            .FirstOrDefaultAsync(ct);
        if (duplicateId is not null)
        {
            throw new ConflictException($"Tokia išlaida jau užregistruota (Nr. {duplicateId}).");
        }
    }

    private static ExpenseDetailsDto ToDetails(Expense e, Viewer viewer)
    {
        var me = viewer.EmployeeId;
        var canEdit = me is int editor && e.CanBeModifiedBy(editor);

        // Patvirtinti gali vadovas, kurio „sričiai“ priklauso išlaida; apmokėti – buhalteris, kuris nėra nei autorius,
        // nei tvirtinęs vadovas (keturių akių principas)
        var canApprove = e.Status == ExpenseStatus.Pateikta && ExpenseAccess.IsInApproverScope(e, viewer);
        var canPay = e.Status == ExpenseStatus.Patvirtinta && viewer.IsAccountant &&
                     me != e.EmployeeId && me != e.LastApproverId;

        return new ExpenseDetailsDto(
            e.Id, e.EmployeeId, e.Employee.FullName,
            e.VendorId, e.Vendor.Name, e.Vendor.VatCode,
            e.ProjectId, e.Project.Code, e.Project.Name,
            e.ExpenseDate, e.Amount, e.VatRate, e.VatAmount, e.Category, e.DocumentType,
            e.Description, e.Participants, e.ReceiptNumber, e.Status,
            e.CreatedAt, e.UpdatedAt, e.PaidAt, e.PaymentReference, e.PaidBy?.FullName,
            e.Receipts.Select(r => new ReceiptDto(
                r.Id, r.FileName, r.ContentType, r.FileSize, r.UploadedAt,
                r.RecognizedAmount, r.RecognizedDate, r.RecognizedVendor, r.RecognitionStatus)).ToList(),
            e.Approvals.OrderBy(a => a.DecidedAt)
                .Select(a => new ApprovalDto(a.Id, a.Approver.FullName, a.Decision, a.Comment, a.DecidedAt)).ToList(),
            e.RowVersion,
            new ExpensePermissions(canEdit, canEdit, canApprove, canPay, ExpenseAccess.CanViewReceipts(e, viewer)));
    }
}
