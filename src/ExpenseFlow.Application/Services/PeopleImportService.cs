using System.ComponentModel.DataAnnotations;
using System.Reflection;

namespace ExpenseFlow.Application.Services;

public interface IPeopleImportService
{
    /// <summary>What would be saved and what has to be corrected first. Saves nothing.</summary>
    Task<PeopleImportResult> CheckAsync(string text, CancellationToken ct);

    Task<PeopleImportResult> SaveAsync(string text, CancellationToken ct);
}

/// <summary>
/// All the people of a company at once, from the list it already has. All or nothing: a half-saved list would have to be
/// taken apart by hand. The rules are the same as in the form of one employee.
/// </summary>
public sealed class PeopleImportService(
    IAppDbContext db, ICurrentUser currentUser, IInvitedAccounts accounts, IUserDirectory directory, IAuditLog audit, TimeProvider time) : IPeopleImportService
{
    private const int MaxPeople = 500;

    // The annotations of EmployeeRequest, so that no rule is written twice
    private static readonly ParameterInfo[] Fields = typeof(EmployeeRequest).GetConstructors()[0].GetParameters();

    public async Task<PeopleImportResult> CheckAsync(string text, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        var (problems, people) = await ReadAsync(text, ct);
        return ToResult(problems, people, []);
    }

    public async Task<PeopleImportResult> SaveAsync(string text, CancellationToken ct)
    {
        await currentUser.EnsureRoleAsync(ct, AppRoles.Administrator);
        return await db.InSerializableTransactionAsync(async () =>
        {
            var (problems, people) = await ReadAsync(text, ct);
            var result = ToResult(problems, people, []);
            if (!result.IsReady)
            {
                return result; // the page shows the same lines with what has to be corrected
            }

            foreach (var person in people)
            {
                string[] roles = person.IsManager ? [AppRoles.Employee, AppRoles.Manager] : [AppRoles.Employee];
                person.Entity.IdentityUserId = await accounts.CreateAsync(person.Entity.Email, roles, ct);
            }

            foreach (var person in people)
            {
                person.Entity.Manager = person.ManagerInList?.Entity;
                person.Entity.ManagerId = person.ManagerId;
                db.Employees.Add(person.Entity);
            }

            audit.Add(AuditActions.PeopleImported, nameof(Employee), "–", new("People: {0}", people.Count));
            await db.SaveChangesAsync(ct);
            return ToResult([], people, [.. people.Select(p => p.Entity.Id)]);
        }, ct);
    }

    private async Task<(List<LocalizedText> Problems, List<Person> People)> ReadAsync(string text, CancellationToken ct)
    {
        var (columns, lines) = PeopleList.Read(text);
        var problems = ProblemsOf(columns, lines.Count);
        if (problems.Count > 0)
        {
            return (problems, []);
        }

        var people = lines.Select(ToPerson).ToList();
        var emails = people.Select(p => p.Entity.Email).Where(e => e.Length > 0).Distinct().ToList();
        var taken = (await db.Employees.Where(e => emails.Contains(e.Email)).Select(e => e.Email).ToListAsync(ct)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var registered = await accounts.WhichExistAsync(emails, ct);
        var known = await db.Employees.AsNoTracking()
            .Where(e => e.IsActive)
            .Select(e => new KnownPerson(e.Id, e.FirstName + " " + e.LastName, e.Email, e.IdentityUserId))
            .ToListAsync(ct);
        var managers = (await directory.ListUserIdsInRoleAsync(AppRoles.Manager, ct)).ToHashSet();

        foreach (var person in people)
        {
            CheckEmail(person, people, taken, registered);
            FindManager(person, people, known, managers);
        }

        foreach (var person in people.Where(IsUnderThemselves))
        {
            person.Problems.Add("The managers go in a circle: each is above the other.");
        }

        return ([], people);
    }

    private static List<LocalizedText> ProblemsOf(IReadOnlySet<PersonColumn> columns, int count)
    {
        var missing = new List<LocalizedText>();
        if (!columns.Contains(PersonColumn.FullName) && !(columns.Contains(PersonColumn.FirstName) && columns.Contains(PersonColumn.LastName)))
        {
            missing.Add("Name and surname");
        }

        if (!columns.Contains(PersonColumn.Email))
        {
            missing.Add("Email");
        }

        if (!columns.Contains(PersonColumn.Position))
        {
            missing.Add("Position");
        }

        if (!columns.Contains(PersonColumn.Department))
        {
            missing.Add("Department");
        }

        if (missing.Count > 0)
        {
            return [new("The first line must have the names of the columns. Not found: {0}.", missing)];
        }

        return count switch
        {
            0 => ["There are no people under the names of the columns."],
            > MaxPeople => [new("At most {0} people can be added at once.", MaxPeople)],
            _ => [],
        };
    }

    private Person ToPerson(PersonLine line)
    {
        var (first, last) = (line[PersonColumn.FirstName], line[PersonColumn.LastName]);
        if (first.Length == 0 && last.Length == 0)
        {
            // "Ona Marija Petraitė": the last word is the surname
            var full = line[PersonColumn.FullName];
            var space = full.LastIndexOf(' ');
            (first, last) = space < 0 ? (full, string.Empty) : (full[..space].Trim(), full[(space + 1)..]);
        }

        var hired = line[PersonColumn.HireDate].Length > 0 ? PeopleList.Date(line[PersonColumn.HireDate]) : null;
        var request = new EmployeeRequest(
            first, last, line[PersonColumn.Email].ToLowerInvariant(),
            line[PersonColumn.Phone].Length > 0 ? PeopleList.Phone(line[PersonColumn.Phone]) : null,
            line[PersonColumn.Position], line[PersonColumn.Department],
            line[PersonColumn.Iban].Length > 0 ? line[PersonColumn.Iban].Replace(" ", string.Empty, StringComparison.Ordinal).ToUpperInvariant() : null,
            hired, IsActive: true, ManagerId: null);

        var person = new Person(line.Number, line[PersonColumn.Manager], new Employee());
        person.Problems.AddRange(BrokenRules(request));
        if (person.Problems.Count == 0 && request.Iban is { } iban && !IbanValidator.IsValid(iban))
        {
            person.Problems.Add("This IBAN is not valid: the check digits do not match. Check that it was copied correctly.");
        }

        if (line[PersonColumn.HireDate].Length > 0 && hired is null)
        {
            person.Problems.Add("Write the hire date with the year first: 2024-03-01.");
        }
        else if (hired > LtTime.Today(time))
        {
            person.Problems.Add("The hire date cannot be in the future.");
        }

        EmployeeService.Apply(person.Entity, request);
        return person;
    }

    private static IEnumerable<LocalizedText> BrokenRules(EmployeeRequest request)
    {
        foreach (var field in Fields)
        {
            var value = typeof(EmployeeRequest).GetProperty(field.Name!)!.GetValue(request);
            // The first broken rule is enough: "enter an email" and "the email is not valid" say the same
            var broken = field.GetCustomAttributes<ValidationAttribute>().FirstOrDefault(rule => !rule.IsValid(value));
            if (broken?.ErrorMessage is { } message)
            {
                yield return message;
            }
        }
    }

    private static void CheckEmail(Person person, List<Person> people, HashSet<string> taken, IReadOnlySet<string> registered)
    {
        var email = person.Entity.Email;
        if (email.Length == 0)
        {
            return;
        }

        if (!email.All(char.IsAscii))
        {
            person.Problems.Add("The email has letters that emails do not have (ą, č, ę…).");
        }
        else if (taken.Contains(email))
        {
            person.Problems.Add("An employee with this email already exists.");
        }
        else if (registered.Contains(email))
        {
            person.Problems.Add("Somebody has already registered with this email. Activate this person on the \"People\" page.");
        }
        else if (people.Any(p => p != person && p.Entity.Email == email))
        {
            person.Problems.Add("This email is in the list more than once.");
        }
    }

    /// <summary>A manager is named by email or by name, and is either in the same list or already works here.</summary>
    private static void FindManager(Person person, List<Person> people, List<KnownPerson> known, HashSet<string> managers)
    {
        if (person.ManagerText.Length == 0)
        {
            return;
        }

        var wanted = PeopleList.Fold(person.ManagerText);
        var inList = people.Where(p => PeopleList.Fold(p.Entity.Email) == wanted || PeopleList.Fold(p.Entity.FullName) == wanted).ToList();
        var here = known.Where(k => PeopleList.Fold(k.Email) == wanted || PeopleList.Fold(k.Name) == wanted).ToList();
        switch (inList.Count + here.Count)
        {
            case 0:
                person.Problems.Add(new("Manager not found: {0}. Write the name or the email the same way as in the list.", person.ManagerText));
                break;
            case > 1:
                person.Problems.Add(new("Several people are called {0}. Write the email of the manager.", person.ManagerText));
                break;
            default:
                if (here is [var manager])
                {
                    person.ManagerId = manager.Id;
                    if (manager.AccountId is null || !managers.Contains(manager.AccountId))
                    {
                        person.Problems.Add("The chosen employee does not have the manager right. It is given on the page of that person.");
                    }
                }
                else
                {
                    person.ManagerInList = inList[0];
                    inList[0].IsManager = true;
                }

                break;
        }
    }

    private static bool IsUnderThemselves(Person person)
    {
        var seen = new HashSet<Person>();
        for (var above = person.ManagerInList; above is not null && seen.Add(above); above = above.ManagerInList)
        {
            if (above == person)
            {
                return true;
            }
        }

        return false;
    }

    private static PeopleImportResult ToResult(List<LocalizedText> problems, List<Person> people, IReadOnlyList<int> savedIds) => new(
        [.. people.Select(p => new ImportedPersonDto(
            p.Line, p.Entity.FullName.Trim(), p.Entity.Email, p.Entity.Position, p.Entity.Department,
            p.ManagerText.Length == 0 ? null : p.ManagerInList?.Entity.FullName ?? p.ManagerText, p.IsManager, [.. p.Problems.Select(x => x.ToString())]))],
        [.. problems.Select(p => p.ToString())],
        savedIds);

    private sealed record KnownPerson(int Id, string Name, string Email, string? AccountId);

    private sealed class Person(int line, string managerText, Employee entity)
    {
        public int Line { get; } = line;
        public string ManagerText { get; } = managerText;
        public Employee Entity { get; } = entity;
        public List<LocalizedText> Problems { get; } = [];
        public Person? ManagerInList { get; set; }
        public int? ManagerId { get; set; }
        public bool IsManager { get; set; }
    }
}
