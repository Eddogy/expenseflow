using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using ExpenseFlow.Infrastructure.Seed.Documents;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Infrastructure;

/// <summary>
/// Registers the infrastructure (dependency injection): here the "sockets" of Application (interfaces) get their real
/// classes. The Api project calls one line and knows nothing about SQL Server or EF Core.
/// </summary>
public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string connectionString)
    {
        // AddDbContext: every HTTP request gets one AppDbContext, thrown away after it.
        // EnableRetryOnFailure: if SQL Server has not started yet (e.g. in Docker), the connection is tried several times.
        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure()));

        // The services ask for IAppDbContext (the interface) and get the same AppDbContext of the request
        services.AddScoped<IAppDbContext>(provider => provider.GetRequiredService<AppDbContext>());
        services.AddScoped<IAuditLog, ExpenseFlow.Infrastructure.Audit.AuditLogWriter>(); // audit log
        services.AddScoped<IReceiptStorage, ExpenseFlow.Infrastructure.Storage.LocalReceiptStorage>(); // document files on the disk
        // Export formats (strategy): a new format is a new class and one line here, ReportService does not change
        services.AddSingleton<IExportFormat, ExpenseFlow.Infrastructure.Export.CsvExportFormat>();
        services.AddSingleton<IExportFormat, ExpenseFlow.Infrastructure.Export.XmlExportFormat>();
        services.AddSingleton<IPdfReportGenerator, ExpenseFlow.Infrastructure.Reports.PdfReportGenerator>();
        services.AddSingleton<IPaymentFile, ExpenseFlow.Infrastructure.Bank.SepaPaymentFile>(); // for the bank the company already has
        services.AddScoped<DbSeeder>();
        services.AddScoped<AccountSeeder>();
        return services;
    }

    /// <summary>Receipt photos and invoices for demo expenses. Registered only when demo data is on.</summary>
    public static IServiceCollection AddSampleDocuments(this IServiceCollection services)
    {
        services.AddSingleton<SampleDocuments>();
        services.AddHostedService<SampleDocumentWriter>();
        return services;
    }
}
