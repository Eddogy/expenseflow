namespace ExpenseFlow.TestIdentity;

/// <summary>Somebody who can be chosen on the page.</summary>
/// <param name="Id">The number of the account. It never changes, even if the email does.</param>
/// <param name="IsEmailConfirmed">Whether the service has checked that the email belongs to this person.</param>
public sealed record Account(string Id, string Name, string Email, PageText Note, bool IsEmailConfirmed = true);

public static class Accounts
{
    /// <summary>People of the sample company of ExpenseFlow.</summary>
    public static readonly IReadOnlyList<Account> OfTheCompany =
    [
        new("a-1001", "Paulius Jankauskas", "paulius.jankauskas@logitera.lt", new("Employee", "Darbuotojas")),
        new("a-1002", "Eglė Petrauskienė", "egle.petrauskiene@logitera.lt", new("Manager", "Vadovė")),
        new("a-1003", "Gabija Žukauskienė", "gabija.zukauskiene@logitera.lt", new("Accountant", "Buhalterė")),
        new("a-1004", "Tomas Kazlauskas", "tomas.kazlauskas@logitera.lt", new("Director", "Direktorius")),
        new("a-1005", "Lukas Butkus", "lukas.butkus@logitera.lt", new("Administrator", "Administratorius")),
    ];

    /// <summary>Accounts ExpenseFlow has to refuse.</summary>
    public static readonly IReadOnlyList<Account> ToBeRefused =
    [
        new("a-2001", "Rūta Kitokia", "ruta@elsewhere.example", new(
            "Somebody the company does not know", "Žmogus, kurio įmonė nepažįsta")),
        new("a-2002", "Tomas K.", "tomas.kazlauskas@logitera.lt", new(
            "Claims the email of the director, but nobody has confirmed it", "Sako, kad tai direktoriaus paštas, bet niekas to nepatvirtino"),
            IsEmailConfirmed: false),
    ];

    public static Account? Find(string? id) => OfTheCompany.Concat(ToBeRefused).FirstOrDefault(account => account.Id == id);
}
