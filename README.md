# ExpenseFlow

[Lietuviškai](README.lt.md) | [Watch the film](https://eddogy.github.io/expenseflow/film.mp4) | [Open the demonstration](https://eddogy.github.io/expenseflow/) | [Try it](#try-it) | [How it works](docs/ARCHITECTURE.md) | [What broke and how it was fixed](#what-broke-and-how-it-was-fixed)

<a href="https://eddogy.github.io/expenseflow/film.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/v3/cover.jpg">
    <img src="docs/screenshots/v3/film.webp" alt="A receipt becomes an expense, the manager approves it and accounting pays it" width="100%">
  </picture>
</a>

**Watch the film with sound** (57 seconds): **[English](https://eddogy.github.io/expenseflow/film.mp4)** | **[Lietuviškai](https://eddogy.github.io/expenseflow/film-lt.mp4)**. Or **[try it yourself](https://eddogy.github.io/expenseflow/)**.

An employee of a small company photographs a receipt, the manager approves it, accounting pays the money back. A web app and an Android app on one API.
It runs on the company's own computer, costs nothing and sends no receipts to anybody else.

![A manager decides about an expense with the receipt next to its data](docs/screenshots/v3/approvals.png)

| Paying people back | The month for the accounting program |
|---|---|
| ![Three expenses are ticked and the payment order shows who gets how much](docs/screenshots/v3/payments.png) | ![Monthly report with the VAT that did not come back](docs/screenshots/v3/month.png) |

![The app: what the company owes, an expense filled in from a photo of the receipt, the warning about VAT and the per diem of a trip](docs/screenshots/v3/phones.png)

**Whose work this is.** Version 2.0 was my third-semester coursework (Software Systems, Kauno kolegija, autumn 2026). After it was graded I went on
by myself, and version 3.0 is my own project. **Most of the code was written by AI** (Claude Code). I planned the system, decided how it should
behave, and tested it as each kind of user. I can explain why it works the way it does.

## Try it

**In the browser, at once:** [eddogy.github.io/expenseflow](https://eddogy.github.io/expenseflow/). Choose who you are and go. The same C# server runs inside the page
(WebAssembly, about 12 MB), so nothing you do there leaves your computer, and after a refresh everything begins again.

**The whole system on your computer.** You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and git. Nothing else has to be installed.

```bash
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
bash start.sh                                              # macOS, Linux
powershell -ExecutionPolicy Bypass -File .\start.ps1       # Windows
```

The first start takes 5–10 minutes, later ones about a minute. The script prints the **password** (it is also in `.env`, line `DEMO_PASSWORD`).
Open **http://localhost:8080** and sign in. The language is changed by clicking your name at the top.

| Role | Email | What to look at |
|---|---|---|
| Employee | `paulius.jankauskas@logitera.lt` | New expense, per diem, the "?" at the top |
| Manager | `egle.petrauskiene@logitera.lt` | Approvals: the receipt next to its data, warnings, *Ask* instead of rejecting |
| Accountant | `gabija.zukauskiene@logitera.lt` | Payments through the test bank, monthly report, lost VAT |
| Administrator | `lukas.butkus@logitera.lt` | People, invitations, company details, audit log |
| Director | `tomas.kazlauskas@logitera.lt` | Approves and pays the accountant |

**The whole path in five steps**

1. As the employee choose *New expense* and add a file from [`docs/sample-receipts`](docs/sample-receipts). The form says at once whether the VAT comes back and what to ask the seller for.
   (Expenses older than 90 days are refused; if the sample is too old, enter today's date.)
2. As the manager open *Approvals* and approve it. If both are signed in, in two browsers, the expense appears on the manager's screen by itself.
3. As the accountant open *Payments*, tick it and pay. The page of the **test bank** opens, where you choose what happens: paid, wrong account,
   no money, a slow bank, or a bank that does not answer.
4. Open *Monthly report* and download the PDF, CSV or XML.
5. As the employee again: the money is back, and the history shows who did what and when. *Download as PDF* puts it all, with the receipt, in one file.

The API is described at http://localhost:8080/scalar.
On a Mac with Apple Silicon turn on Rosetta in Docker Desktop (*Settings → General*) and give Docker at least 4 GB of memory.

**For your own company, empty:** `start.ps1 -Company` (or `start.sh --company`) → http://localhost:8090. A short guide asks for the company and its bank
account, takes the list of people copied from Excel and makes invitations for them.

**The Android app:** [download the APK](https://github.com/Eddogy/expenseflow/releases/latest) (Android 7 or newer) or [build it yourself](mobile/README.md). It talks to your own server, so
at the first start it asks for its address: `http://<this computer>:8080` on a phone in the same Wi-Fi, after `WEB_BIND` is set in `.env`
(see [`.env.example`](.env.example)), or `http://10.0.2.2:8080` in an emulator.

## What it does

| For | |
|---|---|
| The employee | The phone reads the receipt and fills in the form, also without a connection. Before submitting it is clear whether the company will get the VAT back, and what to ask the seller for if it will not. Per diems are counted from the official Lithuanian rates. |
| The manager | The receipt is next to its data, with warnings about duplicates and budgets. A question can be asked without rejecting the expense, and an employee can remind a manager who forgot. |
| The accountant | Many people are paid with one order, through the bank or with a SEPA file. The month goes to the accounting program as PDF, CSV or XML, and a report shows how much VAT was lost and why. |
| The company | People sign in with the account they already have (OpenID Connect). A seller is found by its VAT number in the EU register (VIES). An expense paid with the company's card is approved, but nobody is paid back. |

Everything is in English and Lithuanian, for light and dark screens, from a small phone to a wide monitor.

## How it is built

[How ExpenseFlow works](docs/ARCHITECTURE.md) explains it with diagrams: the life of an expense, how the money goes out, the database, who sees what, where it runs
and why it was built this way. The same as a file to print or send: [ExpenseFlow.pdf](docs/ExpenseFlow.pdf).

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  W["Web app<br/>React, TypeScript"] -->|cookie + CSRF token| A
  M["Android app<br/>React Native, Expo"] -->|JWT| A
  A["API<br/>ASP.NET Core, .NET 10"] --> D[("SQL Server 2025")]
  A --> F["Receipt files"]
  A -->|payment order, signed page| B["Test bank"]
  A -->|OpenID Connect| I["Test company accounts"]
  A --> V["VIES, the EU VAT register"]
```

| Part | Technology | Why |
|---|---|---|
| API | C# 14, ASP.NET Core, EF Core, Identity | One set of rules for the web, the phone and the demonstration |
| Web | React 19, TypeScript, Vite, TanStack Query | API types are generated from the OpenAPI document, so a change on the server is an error in the build and not on the screen |
| Android | React Native, Expo, ML Kit | One language with the web; the receipt is read without a server |
| Demonstration | The same C# server compiled to WebAssembly | A visitor can try it without any server |
| Checks | xUnit, Testcontainers, Vitest, Jest, Playwright, axe, gitleaks | On every pull request |

Code worth opening first:

- [`Expense.cs`](src/ExpenseFlow.Application/Entities/Expense.cs): an expense changes its state only through its own methods, so a rule cannot be skipped.
- [`PaymentOrderService.cs`](src/ExpenseFlow.Application/Services/PaymentOrderService.cs): an order is saved before the bank hears about it, so a lost answer never means paying twice.
- [`VatCalculator.cs`](src/ExpenseFlow.Application/Common/VatCalculator.cs): when VAT comes back and why not.
- [`BreakInTests.cs`](tests/ExpenseFlow.Tests/Integration/BreakInTests.cs): a test that reads the list of all addresses of the server and tries each one as a stranger.
- [`Scenarios`](src/ExpenseFlow.TestBank/Scenarios): the test bank, one small class for each thing that can go wrong.

## Rules and the tests that hold them

| Rule | Test |
|---|---|
| Nobody approves or pays their own expense | `ExpenseTests.Approve_OwnExpense_Throws`, `PaymentTests.MarkPaid_OwnExpense_Throws` |
| Whoever approved an expense cannot also pay it | `PaymentTests.MarkPaid_ByTheApprover_Throws` |
| Two managers approve at the same moment: one succeeds | `ExpenseApiTests.Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds` |
| Six clicks on *Pay* make one order | `BankPaymentApiTests.SixClicksAtTheSameTime_OneOrder` |
| The bank did not answer: nothing is lost and nothing is paid twice | `PaymentOrderTests.Check_BankIsSilent_NothingIsLost` |
| A web page renamed to `.png` is not accepted as a receipt | `ReceiptServiceTests.Add_HtmlRenamedToPng_Throws` |
| The place where a photo was taken is removed from it | `PhotoMetadataTests.Jpeg_LocationAndComments_AreRemoved_PictureStays` |
| Every address of the server is closed, except those listed | `BreakInTests.Stranger_GetsNowhereElse` |

| Tests | Number | Run |
|---|---|---|
| Server: rules and services | 552 | `dotnet test --project tests/ExpenseFlow.Tests --filter-not-trait "Category=Integration"` |
| Server: against a real SQL Server in a container | 100 | the same with `--filter-trait "Category=Integration"`, needs Docker |
| Web | 245 | `cd web && npm ci && npm test` |
| Android | 164 | `cd mobile && npm ci && npm test` |
| The whole system in a browser, with accessibility checks | 49 | `cd web && npm run e2e`, needs Docker |
| The demonstration without a server | 9 | `cd web && npm run build:demo && npm run e2e:demo` |

The server answers in 4–9 ms. With 10,000 expenses in the database the lists open in half a second or less; the slowest thing, a PDF of a month
with 6,000 expenses, takes about 2.5 s. On a slow phone with slow 4G there is something to look at after 1.2 s
([all measurements](docs/ARCHITECTURE.md#13-how-fast-it-is), one laptop, one user).

## What broke and how it was fixed

- **Money could have been paid twice.** Version 2.0 sent a payment and only then saved it. If the connection broke in between, the expense stayed "not paid".
  Now the order is saved first and has its own number, and the bank pays one number once.
- **Receipt reading worked in development and failed in the released app.** The release build removes unused code, and it removed parts of ML Kit too.
  Since then the release build itself is tried on a phone emulator.
- **A page broke in Firefox from 2022.** Everything had been checked only in current browsers. Now the engines of 2022 are part of the check, and newer
  functions are an error in the build.

More of what AI got wrong in version 3, and how it was found: [`docs/AI_MISTAKES.md`](docs/AI_MISTAKES.md).

## What is missing

- No real bank is connected: that needs a licence or a paid partner. The SEPA file follows the public guides of two banks, but no bank has taken it yet.
- Signing in with a company account was tried only with the test service, not with a real Microsoft or Google company.
- There is no iPhone build, and the Android app was tried on emulators (Android 7 and 17), not on many real phones.
- Accounting programs take the CSV or XML file; there is no direct connection to any of them.

**If it was offered to companies**, the next steps would be a bank connection, receipts sent by email and a direct link to the accounting program.
Each needs a contract or a server that works all the time, so they are ideas and not promises.

## Folders

The server and its test services are in `src/`, the web app in `web/`, the Android app in `mobile/`. Server tests are in `tests/`, the schema and the sample data
in `db/`, and `deploy/` explains how to run it on a server.

All people, companies and receipts here are made up.
