using System.Globalization;
using System.Runtime.CompilerServices;

namespace ExpenseFlow.Tests.Support;

/// <summary>Tests expect English texts on every computer, also on a Lithuanian Windows. A test of the other language uses InLithuanian.</summary>
internal static class EnglishByDefault
{
    [ModuleInitializer]
    internal static void Set()
    {
        var english = CultureInfo.GetCultureInfo("en");
        CultureInfo.DefaultThreadCurrentUICulture = english;
        CultureInfo.CurrentUICulture = english;
    }

    /// <summary>Reads a text as a Lithuanian user would.</summary>
    public static T InLithuanian<T>(Func<T> read)
    {
        var before = CultureInfo.CurrentUICulture;
        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("lt");
        try
        {
            return read();
        }
        finally
        {
            CultureInfo.CurrentUICulture = before;
        }
    }
}
