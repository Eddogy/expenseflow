using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Services;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddSingleton<LiveChanges>(); // one for the whole server: everybody listens to the same

        // Scoped, because the services use DbContext, which also lives for one request
        services.AddScoped<ICompanyService, CompanyService>();
        services.AddScoped<IVendorService, VendorService>();
        services.AddScoped<IVendorRegistryService, VendorRegistryService>();
        services.AddScoped<IProjectService, ProjectService>();
        services.AddScoped<IEmployeeService, EmployeeService>();
        services.AddScoped<IPeopleImportService, PeopleImportService>();
        services.AddScoped<IExpenseQueryService, ExpenseQueryService>();
        services.AddScoped<ExpenseDateRules>();
        services.AddScoped<IExpenseService, ExpenseService>();
        services.AddScoped<ITripService, TripService>();
        services.AddScoped<ILookupService, LookupService>();
        services.AddScoped<IReceiptService, ReceiptService>();
        services.AddScoped<IExpenseSheetService, ExpenseSheetService>();
        services.AddScoped<ExpenseWarningCalculator>();
        services.AddScoped<IApprovalService, ApprovalService>();
        services.AddScoped<PayerRules>();
        services.AddScoped<IPaymentService, PaymentService>();
        services.AddScoped<PaymentOrderUpdater>();
        services.AddScoped<IPaymentOrderService, PaymentOrderService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<IWaitingTimeService, WaitingTimeService>();
        services.AddScoped<IAuditQueryService, AuditQueryService>();
        services.AddScoped<IMyDataService, MyDataService>();
        return services;
    }
}
