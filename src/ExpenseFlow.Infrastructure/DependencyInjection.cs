using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Infrastructure.Persistence;
using ExpenseFlow.Infrastructure.Seed;
using ExpenseFlow.Infrastructure.Seed.Documents;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ExpenseFlow.Infrastructure;

/// <summary>
/// Infrastruktūros registracija (priklausomybių injekcija, DI): čia Application „lizdai“ (sąsajos) susiejami su tikromis
/// klasėmis. Api projektas iškviečia vieną eilutę, o apie SQL Server ar EF Core nieko nežino.
/// </summary>
public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string connectionString)
    {
        // AddDbContext: kiekvienai HTTP užklausai sukuriamas vienas AppDbContext ir po jos išmetamas.
        // EnableRetryOnFailure: jei SQL Server dar nepasileido (pvz., Docker'yje), bandoma prisijungti kelis kartus.
        services.AddDbContext<AppDbContext>(options =>
            options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure()));

        // Servisai prašo IAppDbContext (sąsajos), o gauna tą patį užklausos AppDbContext
        services.AddScoped<IAppDbContext>(provider => provider.GetRequiredService<AppDbContext>());
        services.AddScoped<IAuditLog, ExpenseFlow.Infrastructure.Audit.AuditLogWriter>(); // audito žurnalas
        services.AddScoped<IReceiptStorage, ExpenseFlow.Infrastructure.Storage.LocalReceiptStorage>(); // čekių failai diske
        // Eksporto formatai (strategija): naujas formatas = nauja klasė ir viena eilutė čia, ReportService nekeičiamas
        services.AddSingleton<IExportFormat, ExpenseFlow.Infrastructure.Export.CsvExportFormat>();
        services.AddSingleton<IExportFormat, ExpenseFlow.Infrastructure.Export.XmlExportFormat>();
        services.AddSingleton<IPdfReportGenerator, ExpenseFlow.Infrastructure.Reports.PdfReportGenerator>();
        // Bankas: kol nėra banko sutarties – imituotas. Tikram bankui pakaktų pakeisti šią vieną eilutę
        services.AddSingleton<IBankGateway, ExpenseFlow.Infrastructure.Bank.SimulatedBankGateway>();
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
