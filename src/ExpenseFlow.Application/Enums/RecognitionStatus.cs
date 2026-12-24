namespace ExpenseFlow.Application.Enums;

/// <summary>How the phone managed to recognise the receipt: not tried yet, succeeded or failed.</summary>
public enum RecognitionStatus
{
    NotProcessed = 0,
    Recognized = 1,
    Failed = 2,
}
