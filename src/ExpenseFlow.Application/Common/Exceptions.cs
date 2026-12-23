namespace ExpenseFlow.Application.Common;

// Business errors. The API turns each of them into its own HTTP code; the message is shown to the person who made the request.

/// <summary>Base class: the message is written in English and read in the language of the request.</summary>
public abstract class UserVisibleException(LocalizedText text) : Exception
{
    public override string Message => text.ToString();
}

/// <summary>A broken rule or a wrong value (400). Field is the form field the website shows the message at.</summary>
public class BusinessRuleException(LocalizedText text, string? field = null) : UserVisibleException(text)
{
    public string? Field { get; } = field;
}

/// <summary>A conflict with existing data, such as a duplicate (409).</summary>
public sealed class ConflictException(LocalizedText text) : UserVisibleException(text);

/// <summary>
/// The record does not exist or the person may not see it (404). The answer is the same in both cases, so that
/// guessing numbers does not reveal which records of other people exist.
/// </summary>
public sealed class NotFoundException(LocalizedText text) : UserVisibleException(text);

/// <summary>Signed in, but not allowed to do this (403).</summary>
public sealed class ForbiddenException(LocalizedText text) : UserVisibleException(text);

/// <summary>Another system that is needed right now does not answer (503). Nothing has changed, so it can be tried again.</summary>
public sealed class UnavailableException(LocalizedText text) : UserVisibleException(text);

/// <summary>Wrong email or password, or the session has ended (401).</summary>
public sealed class AuthenticationFailedException(LocalizedText text) : UserVisibleException(text);
