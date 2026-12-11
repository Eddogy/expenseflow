using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Services;

public interface IVendorService
{
    Task<IReadOnlyList<VendorDto>> ListAsync(bool? active, string? search, CancellationToken ct);
    Task<VendorDto> GetAsync(int id, CancellationToken ct);
    Task<VendorDto> CreateAsync(VendorRequest request, CancellationToken ct);
    Task<VendorDto> UpdateAsync(int id, VendorRequest request, CancellationToken ct);
    Task DeleteAsync(int id, CancellationToken ct);
}

/// <summary>
/// Pardavėjų CRUD (kurti, skaityti, keisti, trinti). Taisyklės:
/// • Lietuvos pardavėjo (PVM kodas LT…) kodai tikrinami griežtai, užsienio – laisviau;
/// • PVM kodas unikalus (409, jei toks jau yra);
/// • su išlaidomis susieto pardavėjo ištrinti negalima – tik deaktyvuoti (409), kad senos išlaidos neprarastų istorijos.
/// Prieigos teisės pagal vaidmenį bus pridėtos saugumo etape.
/// </summary>
public sealed class VendorService(IAppDbContext db, ICurrentUser currentUser) : IVendorService
{
    public async Task<IReadOnlyList<VendorDto>> ListAsync(bool? active, string? search, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris, AppRoles.Administratorius); // administratorius – tik peržiūra
        // AsNoTracking: skaitome tik rodymui, todėl EF nereikia sekti pakeitimų (greičiau)
        var query = db.Vendors.AsNoTracking();
        if (active is { } isActive)
        {
            query = query.Where(v => v.IsActive == isActive);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var text = search.Trim();
            query = query.Where(v => v.Name.Contains(text) || v.VatCode.Contains(text) || v.City.Contains(text));
        }

        // Select sukuria DTO jau duomenų bazėje: ji atiduoda tik reikalingus stulpelius ir suskaičiuoja išlaidas (subuzklausa)
        return await query
            .OrderBy(v => v.Name).ThenBy(v => v.Id)
            .Select(v => new VendorDto(v.Id, v.Name, v.VatCode, v.CompanyCode, v.City, v.Category, v.IsActive,
                db.Expenses.Count(e => e.VendorId == v.Id)))
            .ToListAsync(ct);
    }

    public async Task<VendorDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris, AppRoles.Administratorius);
        return await FindAsync(id, ct);
    }

    public async Task<VendorDto> CreateAsync(VendorRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris); // keisti gali tik buhalteris
        var vendor = new Vendor();
        await ApplyAsync(vendor, request, ct);
        db.Vendors.Add(vendor);
        await db.SaveChangesAsync(ct);
        return await FindAsync(vendor.Id, ct);
    }

    public async Task<VendorDto> UpdateAsync(int id, VendorRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris); // keisti gali tik buhalteris
        var vendor = await db.Vendors.FirstOrDefaultAsync(v => v.Id == id, ct)
            ?? throw new NotFoundException("Pardavėjas nerastas.");
        await ApplyAsync(vendor, request, ct);
        await db.SaveChangesAsync(ct);
        return await FindAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Buhalteris);
        var vendor = await db.Vendors.FirstOrDefaultAsync(v => v.Id == id, ct)
            ?? throw new NotFoundException("Pardavėjas nerastas.");
        if (await db.Expenses.AnyAsync(e => e.VendorId == id, ct))
        {
            throw new ConflictException("Pardavėjas turi išlaidų – jo ištrinti negalima, galima tik deaktyvuoti.");
        }

        db.Vendors.Remove(vendor);
        await db.SaveChangesAsync(ct);
    }

    private async Task<VendorDto> FindAsync(int id, CancellationToken ct) =>
        await db.Vendors.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new VendorDto(v.Id, v.Name, v.VatCode, v.CompanyCode, v.City, v.Category, v.IsActive,
                db.Expenses.Count(e => e.VendorId == v.Id)))
            .FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Pardavėjas nerastas.");

    // Perkelia užklausos laukus į esybę, prieš tai sutvarkydami tekstą ir patikrinę taisykles
    private async Task ApplyAsync(Vendor vendor, VendorRequest r, CancellationToken ct)
    {
        var vatCode = r.VatCode.Trim().ToUpperInvariant();
        var companyCode = r.CompanyCode.Trim().ToUpperInvariant();

        // Lietuvos pardavėjui kodai griežti (9 arba 12 skaitmenų PVM, 9 skaitmenys įmonės); užsienio – jau patikrinti anotacijų
        if (vatCode.StartsWith("LT", StringComparison.Ordinal))
        {
            if (!Regex.IsMatch(vatCode, RegexPatterns.VatCode))
            {
                throw new BusinessRuleException("Lietuvos PVM kodas: LT ir 9 arba 12 skaitmenų.", "vatCode");
            }

            if (!Regex.IsMatch(companyCode, RegexPatterns.CompanyCode))
            {
                throw new BusinessRuleException("Lietuvos įmonės kodas – 9 skaitmenys.", "companyCode");
            }
        }

        // Unikalumas: tikrinant keitimą nepaisome paties pardavėjo (kitaip jis „dubliuotųsi“ su savimi)
        if (await db.Vendors.AnyAsync(v => v.VatCode == vatCode && v.Id != vendor.Id, ct))
        {
            throw new ConflictException("Pardavėjas su tokiu PVM kodu jau yra.");
        }

        vendor.Name = r.Name.Trim();
        vendor.VatCode = vatCode;
        vendor.CompanyCode = companyCode;
        vendor.City = r.City.Trim();
        vendor.Category = r.Category;
        vendor.IsActive = r.IsActive;
    }
}
