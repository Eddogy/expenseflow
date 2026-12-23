using System.Text.RegularExpressions;

namespace ExpenseFlow.Application.Services;

public interface IVendorRegistryService
{
    Task<VendorLookupDto> FindAsync(string vatCode, CancellationToken ct);
    Task<VendorOption> AddAsync(string vatCode, CancellationToken ct);
    Task<VendorDto> CheckAsync(int vendorId, CancellationToken ct);
}

/// <summary>
/// Vendors by their VAT number, which is printed on every receipt. Anyone may add one this way: the name comes from the register
/// and not from the person, so an expense from a new shop does not have to wait for the accountant and the list stays clean.
/// </summary>
public sealed partial class VendorRegistryService(
    IAppDbContext db, ICurrentUser currentUser, IVatRegistry registry, IVendorService vendors, IAuditLog audit, TimeProvider time) : IVendorRegistryService
{
    public async Task<VendorLookupDto> FindAsync(string vatCode, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.All);
        var code = Normalize(vatCode);
        var known = await db.Vendors.AsNoTracking()
            .Where(v => v.VatCode == code)
            .Select(v => new { v.Id, v.Name, v.City, v.Category, v.IsActive })
            .FirstOrDefaultAsync(ct);
        if (known is not null)
        {
            // Already in our list: there is nothing to ask the register about
            return new VendorLookupDto(code, VatRegistration.Registered, known.Name, known.City,
                known.IsActive ? new VendorOption(known.Id, known.Name, code, known.Category) : null, InactiveVendor: !known.IsActive);
        }

        var answer = await registry.FindAsync(code, ct);
        return new VendorLookupDto(code, answer.Registration, answer.Name, answer.Name is null ? null : RegistryAddress.CityOf(answer.Address),
            Existing: null, InactiveVendor: false);
    }

    public async Task<VendorOption> AddAsync(string vatCode, CancellationToken ct)
    {
        var found = await FindAsync(vatCode, ct);
        if (found.Existing is { } existing)
        {
            return existing; // somebody has just added it
        }

        if (found.InactiveVendor)
        {
            throw new ConflictException("This vendor is no longer used. Ask the accountant.");
        }

        if (found is not { Registration: VatRegistration.Registered, Name: { } name })
        {
            throw new BusinessRuleException(found.Registration switch
            {
                VatRegistration.NotRegistered => "The register has no such VAT number. Check the digits.",
                VatRegistration.Registered => "The register does not show the name of this company. Ask the accountant to add it.",
                _ => "The register of VAT payers does not answer now. Try again later or ask the accountant.",
            }, "vatCode");
        }

        var vendor = new Vendor
        {
            Name = name.Length > 100 ? name[..100] : name,
            VatCode = found.VatCode,
            City = found.City ?? string.Empty,
            Category = ExpenseCategory.Other,
        };
        vendor.RecordVatCheck(VatRegistration.Registered, LtTime.UtcNow(time));
        db.Vendors.Add(vendor);
        await db.SaveChangesAsync(ct);
        audit.Add(AuditActions.VendorAdded, nameof(Vendor), vendor.Id.ToString(), new("{0}", vendor.Name));
        await db.SaveChangesAsync(ct);
        return new VendorOption(vendor.Id, vendor.Name, vendor.VatCode, vendor.Category);
    }

    public async Task<VendorDto> CheckAsync(int vendorId, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Accountant);
        var vendor = await db.Vendors.FirstOrDefaultAsync(v => v.Id == vendorId, ct) ?? throw new NotFoundException("Vendor not found.");
        if (vendor.VatCode.Length == 0)
        {
            throw new BusinessRuleException("This vendor has no VAT number.", "vatCode");
        }

        var answer = await registry.FindAsync(vendor.VatCode, ct);
        if (answer.Registration == VatRegistration.Unknown)
        {
            throw new ConflictException("The register of VAT payers does not answer now. Try again later.");
        }

        vendor.RecordVatCheck(answer.Registration, LtTime.UtcNow(time));
        await db.SaveChangesAsync(ct);
        return await vendors.GetAsync(vendorId, ct);
    }

    /// <summary>People copy the number from a receipt with spaces, or without the letters of the country.</summary>
    internal static string Normalize(string text)
    {
        var code = Separators().Replace(text, string.Empty).ToUpperInvariant();
        if (code.Length is 9 or 12 && code.All(char.IsAsciiDigit))
        {
            code = "LT" + code;
        }

        var lithuanian = code.StartsWith("LT", StringComparison.Ordinal);
        return Regex.IsMatch(code, lithuanian ? RegexPatterns.VatCode : RegexPatterns.VatCodeAny)
            ? code
            : throw new BusinessRuleException(
                lithuanian ? "Lithuanian VAT number: LT and 9 or 12 digits." : "VAT number: two country letters and digits, e.g. LT123456789.", "vatCode");
    }

    [GeneratedRegex(@"[\s.\-]")]
    private static partial Regex Separators();
}
