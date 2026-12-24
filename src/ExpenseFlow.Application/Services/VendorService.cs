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
/// Vendors: create, read, change, delete. The rules:
/// • codes of a Lithuanian vendor (VAT code LT…) are checked strictly, foreign ones more loosely;
/// • the VAT code is unique (409 if it already exists), and a new one is looked up in the register of VAT payers;
/// • a vendor who is not a VAT payer has no VAT code, so its name must be unique instead;
/// • a vendor with expenses cannot be deleted, only made inactive (409), so that old expenses keep their history.
/// Only for the accountant: an administrator manages people and has no work with vendors (least privilege).
/// </summary>
public sealed class VendorService(IAppDbContext db, ICurrentUser currentUser, IVatRegistry registry, TimeProvider time) : IVendorService
{
    public async Task<IReadOnlyList<VendorDto>> ListAsync(bool? active, string? search, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        // AsNoTracking: we read only to show, so EF does not have to track changes (faster)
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

        // The DTO is made in the database: only the needed columns and the number of expenses
        return await query
            .OrderBy(v => v.Name).ThenBy(v => v.Id)
            .Select(v => new VendorDto(v.Id, v.Name, v.VatCode, v.CompanyCode, v.City, v.Category, v.IsActive,
                db.Expenses.Count(e => e.VendorId == v.Id), v.VatRegistered, v.VatCheckedAt))
            .ToListAsync(ct);
    }

    public async Task<VendorDto> GetAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        return await FindAsync(id, ct);
    }

    public async Task<VendorDto> CreateAsync(VendorRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var vendor = new Vendor();
        await ApplyAsync(vendor, request, ct);
        db.Vendors.Add(vendor);
        await db.SaveChangesAsync(ct);
        return await FindAsync(vendor.Id, ct);
    }

    public async Task<VendorDto> UpdateAsync(int id, VendorRequest request, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var vendor = await db.Vendors.FirstOrDefaultAsync(v => v.Id == id, ct)
            ?? throw new NotFoundException("Vendor not found.");
        await ApplyAsync(vendor, request, ct);
        await db.SaveChangesAsync(ct);
        return await FindAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var vendor = await db.Vendors.FirstOrDefaultAsync(v => v.Id == id, ct)
            ?? throw new NotFoundException("Vendor not found.");
        if (await db.Expenses.AnyAsync(e => e.VendorId == id, ct))
        {
            throw new ConflictException("The vendor has expenses, so it can only be deactivated, not deleted.");
        }

        db.Vendors.Remove(vendor);
        await db.SaveChangesAsync(ct);
    }

    private async Task<VendorDto> FindAsync(int id, CancellationToken ct) =>
        await db.Vendors.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new VendorDto(v.Id, v.Name, v.VatCode, v.CompanyCode, v.City, v.Category, v.IsActive,
                db.Expenses.Count(e => e.VendorId == v.Id), v.VatRegistered, v.VatCheckedAt))
            .FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Vendor not found.");

    // Copies the fields of the request into the entity after tidying the text and checking the rules
    private async Task ApplyAsync(Vendor vendor, VendorRequest r, CancellationToken ct)
    {
        var vatCode = r.VatCode.Trim().ToUpperInvariant();
        var companyCode = r.CompanyCode.Trim().ToUpperInvariant();

        // Strict codes for a Lithuanian vendor (VAT: 9 or 12 digits, company: 9 digits); foreign ones were checked by the annotations
        if (vatCode.StartsWith("LT", StringComparison.Ordinal))
        {
            if (!Regex.IsMatch(vatCode, RegexPatterns.VatCode))
            {
                throw new BusinessRuleException("Lithuanian VAT number: LT and 9 or 12 digits.", "vatCode");
            }

            if (companyCode.Length > 0 && !Regex.IsMatch(companyCode, RegexPatterns.CompanyCode))
            {
                throw new BusinessRuleException("A Lithuanian company code has 9 digits.", "companyCode");
            }
        }

        // Unique: when changing, the vendor itself is skipped (otherwise it would be a duplicate of itself)
        if (vatCode.Length > 0 && await db.Vendors.AnyAsync(v => v.VatCode == vatCode && v.Id != vendor.Id, ct))
        {
            throw new ConflictException("A vendor with this VAT number already exists.");
        }

        if (r.Category == ExpenseCategory.PerDiem)
        {
            throw new BusinessRuleException("Choose another category.", "category");
        }

        var name = r.Name.Trim();
        if (vatCode.Length == 0 && await db.Vendors.AnyAsync(v => v.VatCode == string.Empty && v.Name == name && v.Id != vendor.Id, ct))
        {
            throw new ConflictException("A vendor with this name already exists.");
        }

        if (vendor.VatCode != vatCode)
        {
            vendor.ForgetVatCheck(); // it was about another number
            if (vatCode.Length > 0)
            {
                vendor.RecordVatCheck((await registry.FindAsync(vatCode, ct)).Registration, LtTime.UtcNow(time));
            }
        }

        vendor.Name = name;
        vendor.VatCode = vatCode;
        vendor.CompanyCode = companyCode;
        vendor.City = r.City.Trim();
        vendor.Category = r.Category;
        vendor.IsActive = r.IsActive;
    }
}
