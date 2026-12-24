namespace ExpenseFlow.Application.Services;

public interface ITripService
{
    Task<TripFormLookups> GetFormAsync(CancellationToken ct);

    /// <summary>The calculation without saving anything: the form shows it while the person is filling it in.</summary>
    Task<PerDiemDto> CalculateAsync(TripDates dates, CancellationToken ct);

    Task<ExpenseDetailsDto> CreateAsync(TripRequest request, CancellationToken ct);
    Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateTripRequest request, CancellationToken ct);
}

/// <summary>
/// Per diems. A per diem is an ordinary expense (the same approval, payment and report), only its amount is worked out from the
/// trip and not typed in, and there is no document to add.
/// </summary>
public sealed class TripService(
    IAppDbContext db,
    ICurrentUser currentUser,
    IAuditLog audit,
    ExpenseDateRules dateRules,
    IExpenseService expenses,
    ICompanyService companies) : ITripService
{
    public async Task<TripFormLookups> GetFormAsync(CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var projects = await db.Projects.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.Code)
            .Select(p => new ProjectOption(p.Id, p.Code, p.Name, p.StartDate, p.EndDate))
            .ToListAsync(ct);
        var countries = PerDiemRates.Countries
            .Select(c => new PerDiemCountryOption(c.Code, c.Name, c.Rate))
            .OrderBy(c => c.Name, StringComparer.CurrentCulture)
            .ToList();
        return new TripFormLookups(
            countries, projects, PerDiemRates.From, PerDiemRates.Until, PerDiemRates.Source, await HireDateAsync(me.Id, ct));
    }

    public async Task<PerDiemDto> CalculateAsync(TripDates dates, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        return Describe(await ToTripAsync(dates, ct));
    }

    public async Task<ExpenseDetailsDto> CreateAsync(TripRequest request, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var trip = await ToTripAsync(request.Dates, ct);
        await CheckDatesAsync(trip, request.ProjectId, me.Id, checkMaxAge: true, ct);
        _ = Expense.CreateTrip(me.Id, request.ProjectId, request.Purpose, trip); // the rules of the entity fail before the transaction starts

        var id = await db.InSerializableTransactionAsync(async () =>
        {
            await EnsureDaysAreFreeAsync(trip, expenseId: null, me.Id, ct);
            var expense = Expense.CreateTrip(me.Id, request.ProjectId, request.Purpose, await ToTripAsync(request.Dates, ct));
            db.Expenses.Add(expense);
            await db.SaveChangesAsync(ct); // gives the Id for the audit entry
            audit.Add(AuditActions.ExpenseCreated, nameof(Expense), expense.Id.ToString(), new("{0}", expense.Amount));
            await db.SaveChangesAsync(ct);
            return expense.Id;
        }, ct);
        return await expenses.GetAsync(id, ct);
    }

    public async Task<ExpenseDetailsDto> UpdateAsync(int id, UpdateTripRequest request, CancellationToken ct)
    {
        var me = await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var expense = await db.Expenses
            .Include(e => e.Trip)
            .FirstOrDefaultAsync(e => e.Id == id && e.EmployeeId == me.Id && e.Trip != null, ct)
            ?? throw new NotFoundException("Expense not found.");
        expense.EnsureCanBeModifiedBy(me.Id);
        db.UseClientRowVersion(expense, request.RowVersion); // compare with the version the person saw

        var before = expense.Trip!;
        var trip = await ToTripAsync(request.Trip.Dates, ct);
        await CheckDatesAsync(trip, request.Trip.ProjectId, me.Id, checkMaxAge: trip.To != before.To, ct);
        await EnsureDaysAreFreeAsync(trip, expense.Id, me.Id, ct);

        var was = ExpenseSnapshot.Of(expense);
        expense.UpdateTrip(request.Trip.ProjectId, request.Trip.Purpose, trip, me.Id);
        // Another country with the same rate changes only the trip, and a manager with the old page open must still get a 409
        db.Entry(expense).State = EntityState.Modified;
        audit.Add(AuditActions.ExpenseUpdated, nameof(Expense), expense.Id.ToString(),
            await was.ChangesToAsync(ExpenseSnapshot.Of(expense), db, ct));
        await db.SaveWithConcurrencyCheckAsync(ct);
        return await expenses.GetAsync(id, ct);
    }

    internal static PerDiemDto Describe(BusinessTrip t) => new(
        t.CountryCode, PerDiemRates.NameOf(t.CountryCode), t.From, t.LeftAt, t.To, t.BackAt, t.Days, t.OfficialRate, t.Percent,
        [.. t.Lines.Select(l => new PerDiemLineDto(l.Days, l.PerDay, l.Amount, l.IsShort))], t.Total);

    private async Task<BusinessTrip> ToTripAsync(TripDates d, CancellationToken ct)
    {
        var country = PerDiemRates.Find(d.CountryCode) ?? throw new BusinessRuleException("Choose a country.", "countryCode");
        var days = Math.Max(1, d.To.DayNumber - d.From.DayNumber + 1);
        var policy = (await companies.CurrentAsync(ct)).PerDiem;
        return new BusinessTrip(country.Code, d.From, d.LeftAt, d.To, d.BackAt, country.Rate, policy.PercentFor(days));
    }

    private async Task CheckDatesAsync(BusinessTrip trip, int projectId, int employeeId, bool checkMaxAge, CancellationToken ct)
    {
        var hireDate = await HireDateAsync(employeeId, ct);
        if (trip.From < hireDate)
        {
            throw new BusinessRuleException("The date cannot be before the hire date.", "from");
        }

        // The money is counted on the day of coming back, so that is the date of the expense
        await dateRules.CheckAsync(projectId, trip.To, hireDate, checkMaxAge, "to", ct);
    }

    /// <summary>The same day cannot be paid twice, not even when one trip ends and another begins on it.</summary>
    private async Task EnsureDaysAreFreeAsync(BusinessTrip trip, int? expenseId, int employeeId, CancellationToken ct)
    {
        var other = await db.Expenses
            .Where(e => e.EmployeeId == employeeId && e.Id != expenseId && e.Trip != null && e.Trip.From <= trip.To && e.Trip.To >= trip.From)
            .Select(e => (int?)e.Id)
            .FirstOrDefaultAsync(ct);
        if (other is { } id)
        {
            throw new ConflictException(new("Some of these days are already in another trip (no. {0}).", id));
        }
    }

    private Task<DateOnly?> HireDateAsync(int employeeId, CancellationToken ct) =>
        db.Employees.Where(e => e.Id == employeeId).Select(e => e.HireDate).FirstAsync(ct);
}
