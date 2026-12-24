using System.Text.Json;
using System.Text.Json.Serialization;
using ExpenseFlow.Api.Common;
using ExpenseFlow.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// Development uses the Windows account, so the connection string has no password
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("The setting ConnectionStrings:DefaultConnection is missing.");

// EnableRetryOnFailure: if SQL Server has not started yet (e.g. in Docker), the connection is tried several times
// SingleQuery: an expense has a few documents and messages, so one question to the database is quicker than one for each list
builder.AddExpenseFlow(options => options.UseSqlServer(connectionString,
    sql => sql.EnableRetryOnFailure().UseQuerySplittingBehavior(QuerySplittingBehavior.SingleQuery)));

if (builder.Configuration.GetValue<bool>("Seed:Enabled") && builder.Configuration.GetValue("Seed:Documents", true))
{
    builder.Services.AddSampleDocuments(); // receipt photos and invoices for the demo expenses
}

// The OpenAPI description (Swagger UI, Scalar); its texts come from the /// comments
builder.Services.AddOpenApi(o =>
{
    o.AddDocumentTransformer<ApiInfoTransformer>();
    o.AddDocumentTransformer<BearerSecuritySchemeTransformer>();
    o.AddOperationTransformer<ErrorResponsesTransformer>();
});

// The same JSON settings for the OpenAPI description, so that the generated types are right
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});

var app = builder.Build();

app.UseExpenseFlow(openPages: () =>
{
    // The API description only with OpenApi:Enabled: a public server does not give away its addresses
    if (app.Configuration.GetValue<bool>("OpenApi:Enabled"))
    {
        app.MapOpenApi().AllowAnonymous();                // /openapi/v1.json: the description (development only)
        app.UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "ExpenseFlow API v1")); // /swagger
        app.MapScalarApiReference().AllowAnonymous();     // /scalar
    }
});

// Migrations only with Database:MigrateOnStartup: on a server the database is changed deliberately
if (app.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await app.Services.InitializeDatabaseAsync(
        app.Configuration.GetValue<bool>("Seed:Enabled"), app.Configuration["Seed:DemoPassword"]);
}

app.Run();

// Needed by WebApplicationFactory<Program> in the integration tests
public partial class Program;
