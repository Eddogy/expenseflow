namespace ExpenseFlow.Application.Services;

/// <summary>
/// What exactly was changed when an expense was corrected. The accounting law wants the value from before a change to stay known,
/// so the audit log gets the old and the new one. Free text (description, participants) may have names of people, so for it
/// the log says only that it was changed.
/// </summary>
internal sealed record ExpenseSnapshot(
    ExpenseStatus Status, int? VendorId, int ProjectId, DateOnly Date, decimal Amount, int VatRate, decimal VatAmount,
    ExpenseCategory Category, DocumentType DocumentType, string Description, string? Participants, string ReceiptNumber, bool BuyerNamed, bool CompanyCard, string? Trip)
{
    public static ExpenseSnapshot Of(Expense e) => new(
        e.Status, e.VendorId, e.ProjectId, e.ExpenseDate, e.Amount, e.VatRate, e.VatAmount,
        e.Category, e.DocumentType, e.Description, e.Participants, e.ReceiptNumber, e.BuyerNamed, e.CompanyCard,
        e.Trip is { } t ? $"{t.CountryCode} {t.From:yyyy-MM-dd} {t.LeftAt:HH:mm} – {t.To:yyyy-MM-dd} {t.BackAt:HH:mm}" : null);

    public async Task<LocalizedText?> ChangesToAsync(ExpenseSnapshot now, IAppDbContext db, CancellationToken ct)
    {
        var changes = new List<LocalizedText>();
        void Compare(bool same, LocalizedText change)
        {
            if (!same)
            {
                changes.Add(change);
            }
        }

        Compare(Status == now.Status, new("{0} → {1}", Status, now.Status));
        Compare(Amount == now.Amount, new("Amount: {0} → {1}", Amount, now.Amount));
        Compare(VatRate == now.VatRate, new("VAT rate: {0}% → {1}%", VatRate, now.VatRate));
        Compare(VatAmount == now.VatAmount, new("VAT: {0} → {1}", VatAmount, now.VatAmount));
        Compare(Date == now.Date, new("Date: {0} → {1}", Date, now.Date));

        Compare(Trip == now.Trip, new("Trip: {0} → {1}", Trip ?? "–", now.Trip ?? "–"));

        if (VendorId is { } oldVendor && now.VendorId is { } newVendor && oldVendor != newVendor)
        {
            var names = await db.Vendors.Where(v => v.Id == oldVendor || v.Id == newVendor).ToDictionaryAsync(v => v.Id, v => v.Name, ct);
            changes.Add(new("Vendor: {0} → {1}", names[oldVendor], names[newVendor]));
        }

        if (ProjectId != now.ProjectId)
        {
            var codes = await db.Projects.Where(p => p.Id == ProjectId || p.Id == now.ProjectId).ToDictionaryAsync(p => p.Id, p => p.Code, ct);
            changes.Add(new("Project: {0} → {1}", codes[ProjectId], codes[now.ProjectId]));
        }

        Compare(Category == now.Category, new("Category: {0} → {1}", Labels.English(Category), Labels.English(now.Category)));
        Compare(DocumentType == now.DocumentType, new("Document type: {0} → {1}", Labels.English(DocumentType), Labels.English(now.DocumentType)));
        Compare(ReceiptNumber == now.ReceiptNumber, new("Document no.: {0} → {1}", ReceiptNumber, now.ReceiptNumber));
        Compare(BuyerNamed == now.BuyerNamed, now.BuyerNamed ? new("The receipt names the company") : new("The receipt does not name the company"));
        Compare(CompanyCard == now.CompanyCard, now.CompanyCard ? new("Paid with the company's bank card") : new("Paid with the employee's own money"));
        Compare(Description == now.Description, new("The description was changed"));
        Compare(Participants == now.Participants, new("The participants were changed"));

        return LocalizedText.List(changes);
    }
}
