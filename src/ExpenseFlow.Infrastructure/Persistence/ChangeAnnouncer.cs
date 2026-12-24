using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace ExpenseFlow.Infrastructure.Persistence;

/// <summary>
/// After every save that touches expenses or payments, open pages are told to ask again. It stands at the database and
/// not in the services, so that a new service cannot forget to do it. One instance belongs to one DbContext.
/// </summary>
public sealed class ChangeAnnouncer(LiveChanges changes) : SaveChangesInterceptor
{
    private bool _isWorthTelling;

    // After the save everything is "Unchanged", so it is noticed before
    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        _isWorthTelling = eventData.Context?.ChangeTracker.Entries().Any(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted
            && e.Entity is Expense or ExpenseMessage or Approval or Receipt or PaymentOrder or BankTransfer) ?? false;
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        if (_isWorthTelling)
        {
            changes.Announce();
        }

        return base.SavedChangesAsync(eventData, result, cancellationToken);
    }
}
