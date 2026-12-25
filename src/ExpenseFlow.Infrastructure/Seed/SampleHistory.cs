using System.Globalization;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Enums;
using ExpenseFlow.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExpenseFlow.Infrastructure.Seed;

/// <summary>
/// The audit log of the sample company. The program writes the log only while people work, so what the sample data says
/// has already happened would leave no trace, and an administrator would open an empty page.
/// </summary>
public static class SampleHistory
{
    /// <summary>Adds the entries; the caller saves them together with the accounts they belong to.</summary>
    public static async Task AddAsync(AppDbContext db, CancellationToken ct)
    {
        if (await db.AuditLogs.AnyAsync(ct))
        {
            return;
        }

        // From the tracker: the accounts have just been linked and are not saved yet
        var accounts = db.Employees.Local.ToDictionary(e => e.Id, e => e.IdentityUserId);
        var expenses = await db.Expenses.AsNoTracking().AsSplitQuery()
            .Include(e => e.Approvals).Include(e => e.Messages).Include(e => e.Receipts)
            .ToListAsync(ct);

        db.AuditLogs.AddRange(expenses.SelectMany(Of).OrderBy(x => x.At).Select(x => new AuditLog
        {
            OccurredAt = x.At,
            UserId = accounts.GetValueOrDefault(x.EmployeeId),
            Action = x.Action,
            EntityType = nameof(Expense),
            EntityId = x.ExpenseId.ToString(CultureInfo.InvariantCulture),
            Details = x.Details?.English,
            DetailsArgs = x.Details?.ArgsAsJson(),
        }));
    }

    /// <summary>The same words the services write when it really happens.</summary>
    private static IEnumerable<Entry> Of(Expense expense)
    {
        yield return new(expense.Id, expense.CreatedAt, expense.EmployeeId, AuditActions.ExpenseCreated, new("{0}", expense.Amount));

        foreach (var receipt in expense.Receipts)
        {
            yield return new(expense.Id, receipt.UploadedAt, expense.EmployeeId, AuditActions.ReceiptAdded, new("Document no. {0}", receipt.Id));
        }

        foreach (var message in expense.Messages.Where(m => m.Kind != MessageKind.Reminder))
        {
            yield return new(expense.Id, message.SentAt, message.AuthorId,
                message.Kind == MessageKind.Question ? AuditActions.QuestionAsked : AuditActions.QuestionAnswered, null);
        }

        foreach (var decision in expense.Approvals)
        {
            var (action, status) = decision.Decision == ApprovalDecision.Approved
                ? (AuditActions.ExpenseApproved, ExpenseStatus.Approved)
                : (AuditActions.ExpenseRejected, ExpenseStatus.Rejected);
            yield return new(expense.Id, decision.DecidedAt, decision.ApproverId, action, new("{0} → {1}", ExpenseStatus.Submitted, status));
        }

        if (expense is { PaidAt: { } paidAt, PaidById: { } payer })
        {
            yield return new(expense.Id, paidAt, payer, AuditActions.ExpensePaid,
                new("{0} → {1}, payment no. {2}", ExpenseStatus.Approved, ExpenseStatus.Paid, expense.PaymentReference ?? "–"));
        }
    }

    private sealed record Entry(int ExpenseId, DateTime At, int EmployeeId, string Action, LocalizedText? Details);
}
