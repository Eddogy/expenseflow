namespace ExpenseFlow.Application.Interfaces;

public interface IPdfReportGenerator
{
    byte[] Generate(MonthlyReportDto report);
}
