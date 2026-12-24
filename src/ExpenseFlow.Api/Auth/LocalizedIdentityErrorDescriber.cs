using ExpenseFlow.Application.Common;
using Microsoft.AspNetCore.Identity;

namespace ExpenseFlow.Api.Auth;

/// <summary>Identity messages in plain words and in both languages: only those a person can really get (password, email).</summary>
public sealed class LocalizedIdentityErrorDescriber : IdentityErrorDescriber
{
    public override IdentityError PasswordTooShort(int length) =>
        new() { Code = nameof(PasswordTooShort), Description = Texts.Get("The password must be at least {0} characters long.", length) };

    public override IdentityError PasswordRequiresDigit() =>
        new() { Code = nameof(PasswordRequiresDigit), Description = Texts.Get("The password must contain a digit.") };

    public override IdentityError PasswordRequiresUpper() =>
        new() { Code = nameof(PasswordRequiresUpper), Description = Texts.Get("The password must contain a capital letter.") };

    public override IdentityError PasswordRequiresLower() =>
        new() { Code = nameof(PasswordRequiresLower), Description = Texts.Get("The password must contain a lower case letter.") };

    public override IdentityError PasswordRequiresNonAlphanumeric() =>
        new() { Code = nameof(PasswordRequiresNonAlphanumeric), Description = Texts.Get("The password must contain a special character.") };

    // The same text for both, because the user name is the email
    public override IdentityError DuplicateEmail(string email) =>
        new() { Code = nameof(DuplicateEmail), Description = Texts.Get("An account with this email already exists.") };

    public override IdentityError DuplicateUserName(string userName) =>
        new() { Code = nameof(DuplicateUserName), Description = Texts.Get("An account with this email already exists.") };

    public override IdentityError InvalidEmail(string? email) =>
        new() { Code = nameof(InvalidEmail), Description = Texts.Get("This email address is not valid.") };

    // In a user name Identity allows only Latin letters, digits and . _ - + @
    public override IdentityError InvalidUserName(string? userName) =>
        new() { Code = nameof(InvalidUserName), Description = Texts.Get("The email can contain only Latin letters, digits and the characters \". _ - +\".") };
}
