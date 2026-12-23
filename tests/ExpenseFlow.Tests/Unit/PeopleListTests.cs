using ExpenseFlow.Application.Common;

namespace ExpenseFlow.Tests.Unit;

// Lists come from Excel, payroll programs and people's own files, so they all look different.
public class PeopleListTests
{
    [Theory]
    [InlineData("Vardas\tPavardė\tEl. paštas\nOna\tPetraitė\tona@x.lt")]        // copied from Excel
    [InlineData("\uFEFFVardas;Pavardė;El. paštas\r\nOna;Petraitė;ona@x.lt\r\n")] // CSV of a Lithuanian Excel
    [InlineData("First name,Surname,E-mail\nOna,Petraitė,ona@x.lt")]             // CSV of an English Excel
    [InlineData("\n\nEL. PAŠTAS;Kabinetas;PAVARDE;vardas\nona@x.lt;12;Petraitė;Ona")] // another order, an unknown column, empty lines on top
    public void Columns_AreFoundByTheirNames(string text)
    {
        var (columns, lines) = PeopleList.Read(text);

        Assert.Equal([PersonColumn.FirstName, PersonColumn.LastName, PersonColumn.Email], columns.Order());
        var line = Assert.Single(lines);
        Assert.Equal(("Ona", "Petraitė", "ona@x.lt"), (line[PersonColumn.FirstName], line[PersonColumn.LastName], line[PersonColumn.Email]));
    }

    [Fact]
    public void Quotes_KeepSeparatorsAndLineBreaksInsideACell()
    {
        var (_, lines) = PeopleList.Read("Name and surname;Position;Email\n\"Ona Petraitė\";\"Head of sales; \"\"North\"\"\nand South\";ona@x.lt\n;;\nJonas Jonaitis;Driver;j@x.lt");

        Assert.Equal(2, lines.Count);
        Assert.Equal("Head of sales; \"North\" and South", lines[0][PersonColumn.Position]);
        Assert.Equal("j@x.lt", lines[1][PersonColumn.Email]);
    }

    [Theory]
    [InlineData("8 612 34567", "+37061234567")]
    [InlineData("0 612 34567", "+37061234567")]
    [InlineData("+370 (612) 34-567", "+37061234567")]
    [InlineData("37061234567", "+37061234567")]
    [InlineData("12345", "12345")] // not a phone: left for the rule that will refuse it
    public void Phone_InAnyForm(string typed, string expected) => Assert.Equal(expected, PeopleList.Phone(typed));

    [Theory]
    [InlineData("2024-03-01", true)]
    [InlineData("2024.03.01", true)]
    [InlineData("2024/3/1", true)]
    [InlineData("01.03.2024", false)] // the first of March or the third of January?
    [InlineData("45352", false)]
    public void Date_OnlyWithTheYearFirst(string typed, bool isRead) =>
        Assert.Equal(isRead ? new DateOnly(2024, 3, 1) : null, PeopleList.Date(typed));

    [Fact]
    public void EmptyText_HasNothing()
    {
        var (columns, lines) = PeopleList.Read(" \n ");
        Assert.Empty(columns);
        Assert.Empty(lines);
    }
}
