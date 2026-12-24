namespace ExpenseFlow.Application.Services;

public interface ICompanyService
{
    /// <summary>For other services: who we are now. Not for the website, because it has the account of the company.</summary>
    Task<Company> CurrentAsync(CancellationToken ct);

    Task<CompanyDto> GetAsync(CancellationToken ct);
    Task<CompanyDto> UpdateAsync(UpdateCompanyRequest request, CancellationToken ct);
    Task<CompanyLookupDto> FindAsync(string vatCode, CancellationToken ct);

    /// <summary>Checks the data and writes it into the company. Saving is left to the caller: the first start saves more than this.</summary>
    void Fill(Company company, CompanyRequest request);

    Task<CompanyLookupDto> AskRegistryAsync(string vatCode, CancellationToken ct);
}

/// <summary>
/// The data of our own company. Only an administrator changes it, and an administrator is never an accountant,
/// so whoever pays cannot also change the account the money leaves from.
/// </summary>
public sealed class CompanyService(
    IAppDbContext db, ICurrentUser currentUser, IVatRegistry registry, IAuditLog audit, IOptions<CompanyOptions> fromSettings) : ICompanyService
{
    public async Task<Company> CurrentAsync(CancellationToken ct) =>
        await db.Companies.AsNoTracking().SingleOrDefaultAsync(ct) ?? Company.From(fromSettings.Value);

    public async Task<CompanyDto> GetAsync(CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        return ToDto(await CurrentAsync(ct));
    }

    public async Task<CompanyDto> UpdateAsync(UpdateCompanyRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var company = await db.Companies.SingleOrDefaultAsync(ct);
        var isNew = company is null;
        company ??= Company.From(fromSettings.Value);
        var accountBefore = company.Iban;
        Fill(company, request.Company);

        if (isNew)
        {
            db.Companies.Add(company);
        }
        else
        {
            db.Entry(company).Property(c => c.RowVersion).OriginalValue = request.RowVersion ?? [];
        }

        // The number itself is not written: the log is read by more people than the settings
        audit.Add(AuditActions.CompanyChanged, nameof(Company), Company.OnlyId.ToString(),
            company.Iban == accountBefore ? null : new LocalizedText("The bank account was changed"));
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException) // another version, or somebody has just saved the first one
        {
            throw new ConflictException("Someone else has just changed the company data. Refresh the page.");
        }

        return ToDto(company);
    }

    public async Task<CompanyLookupDto> FindAsync(string vatCode, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        return await AskRegistryAsync(vatCode, ct);
    }

    public async Task<CompanyLookupDto> AskRegistryAsync(string vatCode, CancellationToken ct)
    {
        var answer = await registry.FindAsync(VendorRegistryService.Normalize(vatCode), ct);
        return new CompanyLookupDto(answer is { Registration: VatRegistration.Registered, Name: not null }, answer.Name, answer.Address);
    }

    public void Fill(Company company, CompanyRequest r)
    {
        var iban = Clean(r.Iban).ToUpperInvariant();
        if (iban.Length > 0 && !IbanValidator.IsValid(iban))
        {
            throw new BusinessRuleException("This IBAN is not valid: the check digits do not match. Check that it was copied correctly.", "iban");
        }

        var domain = Clean(r.EmailDomain).ToLowerInvariant();
        if (EmailDomains.IsPublic(domain))
        {
            throw new BusinessRuleException("Anybody can get an email of this domain. Leave the field empty and invite people instead.", "emailDomain");
        }

        var policy = r.PerDiemBasis == PerDiemBasis.Official ? PerDiemPolicy.Official : new PerDiemPolicy(r.PerDiemBasis, r.PerDiemPercent);
        if (!Enum.IsDefined(r.PerDiemBasis) || !policy.IsAllowed)
        {
            throw new BusinessRuleException(new("The law allows from {0}% to 100% of the official rate.", PerDiemPolicy.LeastPercent(r.PerDiemBasis)), "perDiemPercent");
        }

        company.Name = Clean(r.Name);
        company.Code = Clean(r.Code);
        company.VatCode = Clean(r.VatCode).ToUpperInvariant();
        company.Address = Clean(r.Address);
        company.Iban = iban;
        company.Bic = Clean(r.Bic).ToUpperInvariant();
        company.EmailDomain = domain;
        company.PerDiemBasis = policy.Basis;
        company.PerDiemPercent = policy.Percent;
    }

    private static string Clean(string? text) => text?.Trim() ?? string.Empty;

    private static CompanyDto ToDto(Company c) => new(
        c.Name, c.Code, c.VatCode, c.Address, c.Iban, c.Bic, c.EmailDomain, c.PerDiemBasis, c.PerDiemPercent, c.RowVersion);
}
