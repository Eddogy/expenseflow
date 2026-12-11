namespace ExpenseFlow.Application.Common;

/// <summary>Lietuviški enum reikšmių pavadinimai tekstams, kuriuos mato žmogus (pvz., audito žurnale).</summary>
public static class Labels
{
    public static string Of(ExpenseStatus status) => status switch
    {
        ExpenseStatus.Pateikta => "Pateikta",
        ExpenseStatus.Patvirtinta => "Patvirtinta",
        ExpenseStatus.Atmesta => "Atmesta",
        ExpenseStatus.Apmoketa => "Apmokėta",
        _ => status.ToString(),
    };
    public static string Of(ExpenseCategory category) => category switch
    {
        ExpenseCategory.Degalai => "Degalai",
        ExpenseCategory.Maitinimas => "Maitinimas",
        ExpenseCategory.Transportas => "Transportas",
        ExpenseCategory.Apgyvendinimas => "Apgyvendinimas",
        ExpenseCategory.Iranga => "Įranga ir biuro prekės",
        ExpenseCategory.Kita => "Kita",
        ExpenseCategory.Reprezentacija => "Reprezentacija",
        ExpenseCategory.Rysiai => "Ryšiai",
        _ => category.ToString(),
    };

    public static string Of(DocumentType type) => type switch
    {
        DocumentType.KasosKvitas => "Kasos kvitas",
        DocumentType.PvmSaskaitaFaktura => "PVM sąskaita faktūra",
        DocumentType.SaskaitaFaktura => "Sąskaita faktūra",
        DocumentType.Kitas => "Kitas dokumentas",
        _ => type.ToString(),
    };
}
