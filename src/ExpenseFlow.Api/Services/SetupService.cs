using ExpenseFlow.Api.Auth;
using ExpenseFlow.Application.Common;
using ExpenseFlow.Application.Contracts;
using ExpenseFlow.Application.Entities;
using ExpenseFlow.Application.Interfaces;
using ExpenseFlow.Application.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ExpenseFlow.Api.Services;

/// <summary>
/// The first start in a company: its data, the first administrator and one project, so that the next person can submit an
/// expense at once. Possible only while there is nobody in the system.
/// </summary>
public sealed class SetupService(
    UserManager<IdentityUser> users, IAppDbContext db, ICompanyService companies, IAuditLog audit, SetupCode code,
    IOptions<CompanySignInOptions> companySignIn, TimeProvider time)
{
    public async Task<SetupStatus> GetStatusAsync(CancellationToken ct)
    {
        var isNeeded = await IsNeededAsync(ct);
        if (isNeeded)
        {
            code.Show();
        }

        var signIn = companySignIn.Value;
        return new SetupStatus(isNeeded, (await companies.CurrentAsync(ct)).EmailDomain, signIn.IsSet ? signIn.Name : null);
    }

    /// <summary>Needs the code too: otherwise strangers could use our server for asking the register.</summary>
    public async Task<CompanyLookupDto> FindCompanyAsync(SetupLookupRequest request, CancellationToken ct)
    {
        await EnsureAllowedAsync(request.SetupCode, ct);
        return string.IsNullOrWhiteSpace(request.VatCode)
            ? new CompanyLookupDto(false, null, null)
            : await companies.AskRegistryAsync(request.VatCode, ct);
    }

    public async Task<IdentityUser> CompleteAsync(SetupRequest request, CancellationToken ct)
    {
        await EnsureAllowedAsync(request.SetupCode, ct);
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            db.ChangeTracker.Clear();
            await using var transaction = await db.BeginSerializableTransactionAsync(ct);
            var account = await SaveAsync(request, ct);
            await transaction.CommitAsync(ct);
            return account;
        });
    }

    private async Task<IdentityUser> SaveAsync(SetupRequest request, CancellationToken ct)
    {
        var email = request.Person.Email.Trim().ToLowerInvariant();
        var company = new Company();
        // Colleagues with the same domain may register themselves; the administrator can switch it off later
        companies.Fill(company, request.Company with { EmailDomain = EmailDomains.CompanyDomainOf(email) });
        db.Companies.Add(company);
        try
        {
            await db.SaveChangesAsync(ct); // the one possible row: a second request at the same moment stops here
        }
        catch (DbUpdateException)
        {
            throw AlreadyDone();
        }

        var account = new IdentityUser { UserName = email, Email = email };
        ThrowIfFailed(await users.CreateAsync(account, request.Person.Password));
        // Also a manager: people added next need somebody to approve their expenses
        ThrowIfFailed(await users.AddToRolesAsync(account, [AppRoles.Administrator, AppRoles.Manager, AppRoles.Employee]));

        var person = new Employee
        {
            FirstName = request.Person.FirstName.Trim(),
            LastName = request.Person.LastName.Trim(),
            Email = email,
            Position = request.Person.Position.Trim(),
            Department = Texts.Get("Administration"),
            IdentityUserId = account.Id,
        };
        db.Employees.Add(person);

        // Every expense belongs to a project, but a small company may not think in projects at all
        var today = LtTime.Today(time);
        db.Projects.Add(new Project
        {
            Code = $"PRJ-{today.Year}-001",
            Name = Texts.Get("General expenses"),
            ClientName = company.Name,
            BudgetLimit = 0m,
            StartDate = new DateOnly(today.Year - 1, 1, 1), // receipts from before the first start can be submitted too
            Manager = person,
        });
        audit.Add(AuditActions.SystemSetUp, nameof(Company), Company.OnlyId.ToString(), new("{0}", company.Name));
        await db.SaveChangesAsync(ct);
        return account;
    }

    private async Task<bool> IsNeededAsync(CancellationToken ct) => !await users.Users.AnyAsync(ct) && !await db.Employees.AnyAsync(ct);

    private async Task EnsureAllowedAsync(string typed, CancellationToken ct)
    {
        if (!await IsNeededAsync(ct))
        {
            throw AlreadyDone();
        }

        if (!code.Matches(typed))
        {
            throw new BusinessRuleException("The setup code is wrong. It is in the log of the server.", "setupCode");
        }
    }

    private static ConflictException AlreadyDone() => new("The system is already set up. Sign in.");

    private static void ThrowIfFailed(IdentityResult result)
    {
        if (!result.Succeeded)
        {
            var isEmail = result.Errors.Any(e => e.Code is nameof(IdentityErrorDescriber.InvalidEmail) or nameof(IdentityErrorDescriber.InvalidUserName));
            throw new BusinessRuleException(string.Join(" ", result.Errors.Select(e => e.Description).Distinct()), isEmail ? "email" : "password");
        }
    }
}
