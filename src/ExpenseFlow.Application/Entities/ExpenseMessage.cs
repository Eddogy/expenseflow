namespace ExpenseFlow.Application.Entities;

/// <summary>A question about an expense, an answer to it or a reminder. It never changes, because it is history.</summary>
public class ExpenseMessage : Entity
{
    public const int MaxLength = 300;

    public int ExpenseId { get; init; }
    public Expense Expense { get; init; } = null!;
    public int AuthorId { get; init; }
    public Employee Author { get; init; } = null!;
    public MessageKind Kind { get; init; }
    public string Text { get; init; } = string.Empty;
    public DateTime SentAt { get; init; }
}
