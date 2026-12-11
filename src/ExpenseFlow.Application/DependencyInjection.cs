using ExpenseFlow.Application.Services;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        // Scoped, nes servisai naudoja DbContext, kuris irgi gyvena vieną užklausą
        services.AddScoped<IVendorService, VendorService>();
        services.AddScoped<IProjectService, ProjectService>();
        services.AddScoped<IEmployeeService, EmployeeService>();
        services.AddScoped<IExpenseQueryService, ExpenseQueryService>();
        services.AddScoped<IExpenseService, ExpenseService>();
        services.AddScoped<ILookupService, LookupService>();
        services.AddScoped<IReceiptService, ReceiptService>();
        services.AddScoped<ExpenseWarningCalculator>();
        services.AddScoped<IApprovalService, ApprovalService>();
        services.AddScoped<IPaymentService, PaymentService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IAuditQueryService, AuditQueryService>();
        services.AddScoped<IMyDataService, MyDataService>();
        return services;
    }
}
