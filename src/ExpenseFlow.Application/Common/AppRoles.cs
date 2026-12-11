namespace ExpenseFlow.Application.Common;

public static class AppRoles
{
    public const string Darbuotojas = "Darbuotojas";
    public const string Vadovas = "Vadovas";
    public const string Buhalteris = "Buhalteris";
    public const string Administratorius = "Administratorius";

    /// <summary>
    /// Savo išlaidas registruoja visi, ir administratorius. Pareigų atskyrimas išlieka: savo išlaidų niekas
    /// netvirtina ir neapmoka.
    /// </summary>
    public const string Staff = Darbuotojas + "," + Vadovas + "," + Buhalteris + "," + Administratorius;

    /// <summary>Naudotojas be vaidmens (laukia administratoriaus) šių veiksmų negauna.</summary>
    public const string AnyRole = Darbuotojas + "," + Vadovas + "," + Buhalteris + "," + Administratorius;

    /// <summary>Pardavėjus, projektus ir visas išlaidas mato buhalteris (tvarko) ir administratorius (tik peržiūri).</summary>
    public const string CatalogViewers = Buhalteris + "," + Administratorius;

    public static readonly string[] All = [Darbuotojas, Vadovas, Buhalteris, Administratorius];
}
