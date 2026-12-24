using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Interfaces;

namespace ExpenseFlow.Demo.Services;

/// <summary>The library that draws PDF files needs a real computer. A visitor gets a sentence that says so, not an error.</summary>
public sealed class NoPdf : IPdfReportGenerator, IExpenseSheetPdf
{
    public byte[] Generate(MonthlyReportDto report) => throw new UnavailableException(
        "This demonstration runs inside your browser, which cannot draw a PDF. CSV and XML files work here too.");

    public byte[] Generate(ExpenseSheet sheet) => throw new UnavailableException(
        "This demonstration runs inside your browser, which cannot draw a PDF. The documents of the expense open here too.");
}
