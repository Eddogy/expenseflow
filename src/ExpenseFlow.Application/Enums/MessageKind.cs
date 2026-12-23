namespace ExpenseFlow.Application.Enums;

/// <summary>What a line of the talk about an expense is.</summary>
public enum MessageKind
{
    /// <summary>The manager asks; the expense waits for its author.</summary>
    Question = 0,

    /// <summary>The author answers.</summary>
    Answer = 1,

    /// <summary>The author asks the manager to hurry. It has no text.</summary>
    Reminder = 2,
}
