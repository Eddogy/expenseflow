using System.Globalization;

namespace ExpenseFlow.Application.Common;

/// <summary>Sumos rodomos lietuviškai: 12,10 €. Saugoma ir skaičiuojama be formatavimo.</summary>
public static class Formats
{
    public static readonly CultureInfo Lt = CultureInfo.GetCultureInfo("lt-LT");

    public static string Money(decimal value) => value.ToString("N2", Lt) + " €";
}
