namespace ExpenseFlow.Application.Enums;

/// <summary>DB saugomas skaičius, todėl nauja kategorija dedama tik į galą.</summary>
public enum ExpenseCategory
{
    Degalai = 0,
    Maitinimas = 1,
    Transportas = 2,
    Apgyvendinimas = 3,
    Iranga = 4,
    Kita = 5,
    Reprezentacija = 6, // privalomi dalyviai ir tikslas, atskaitomas PVM – tik 50 % (R15)
    Rysiai = 7, // mobilusis ryšys, internetas
}
