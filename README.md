# ExpenseFlow

[Lietuviškai](README.lt.md)

Expense tracking and approval for a small company (20–50 people). An employee photographs a receipt, a manager approves it,
an accountant pays it back and downloads the monthly report. One API, a web app and an Android app.

**Version 2.0, the one you see here, was my third-semester coursework** (Software Systems, Kauno kolegija, autumn 2026).
It has been graded. I am building version 3 on my own, outside the course, because I want a project of my own that I would be happy to show.

**Most of the code was written by AI** (Claude Code). My part was planning the system, deciding how it should behave,
reviewing the results and testing it as each kind of user.

| Manager: approval queue | Accountant: payments |
|---|---|
| ![Approval queue with warnings](docs/screenshots/web-tvirtinimas.png) | ![Expenses waiting for payment](docs/screenshots/web-apmokejimai.png) |
| **Android: new expense** | **Android: expense details** |
| ![New expense form on a phone](docs/screenshots/android-nauja-islaida.png) | ![Expense details and history on a phone](docs/screenshots/android-perziura.png) |

The interface is in Lithuanian for now; English is being added in version 3. All people and amounts in the screenshots are made up.

## Try it

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and git. Nothing else has to be installed.

```bash
git clone https://github.com/Eddogy/expenseflow.git
cd expenseflow
bash paleisk.sh                                              # macOS, Linux
powershell -ExecutionPolicy Bypass -File .\paleisk.ps1       # Windows
```

The script creates random passwords, starts three containers, fills the database with sample data and prints the **demo password**.
The first start takes 5–10 minutes because the images are downloaded. Later starts take about a minute.

Open **http://localhost:8080** and sign in. Every account uses the password printed by the script
(it is also in the `.env` file, line `DEMO_PASSWORD`).

| Role | Email | What to look at |
|---|---|---|
| Employee | `paulius.jankauskas@expenseflow.lt` | Submit an expense, attach a receipt |
| Manager | `egle.petrauskiene@expenseflow.lt` | Approve or reject, see the warnings |
| Accountant | `gabija.zukauskiene@expenseflow.lt` | Pay, monthly report in PDF and CSV |
| Administrator | `lukas.butkus@expenseflow.lt` | Employees, accounts, audit log |
| Director | `tomas.kazlauskas@expenseflow.lt` | Approves managers and the accountant |

**The whole path in five steps**

1. Sign in as the employee, choose *Nauja išlaida* (New expense), fill in the form and attach a file from
   [`docs/sample-receipts`](docs/sample-receipts). Expenses older than 90 days are refused, so if the date on the sample is too old, enter today's.
2. Sign in as the manager and open *Tvirtinimas* (Approvals). Approve the expense.
3. Sign in as the accountant and open *Apmokėjimai* (Payments). Select it and pay. The bank is simulated, no money moves.
4. Open *Mėnesio ataskaita* (Monthly report) and download the PDF.
5. Sign in as the employee again: the expense is paid and its history shows who did what and when.

The API can be explored at http://localhost:8080/swagger and http://localhost:8080/scalar.

**Android:** the app that needs no server is in
[Releases, v2.1.0](https://github.com/Eddogy/expenseflow/releases/tag/v2.1.0-be-serverio). It keeps its data on the phone.
The v2.0.0 app was built for a demo server that is now switched off.

**Stop:** `docker compose stop`. **Mac with Apple Silicon:** SQL Server has no ARM image, so turn on Rosetta in
Docker Desktop (*Settings → General*) and give Docker at least 4 GB of memory.

## How it is built

```mermaid
flowchart LR
  W["Web app<br/>React, TypeScript"] -->|cookie + CSRF token| A
  M["Android app<br/>React Native, Expo"] -->|JWT| A
  A["API<br/>ASP.NET Core, .NET 10"] --> D[("SQL Server 2025")]
  A --> F["Receipt files"]
  A --> B["Bank, simulated"]
```

| Part | Technology | Why |
|---|---|---|
| API | C# 14, ASP.NET Core, EF Core, Identity | One set of rules for both clients |
| Web | React 19, TypeScript, Vite, TanStack Query | API types are generated from the OpenAPI document, not written by hand |
| Android | React Native, Expo, ML Kit | The receipt is read on the phone; the photo goes only to the company's own server |
| Database | SQL Server 2025 | Course requirement |
| Run and check | Docker Compose, GitHub Actions | The same three containers everywhere |

Code worth opening first:

- [`Expense.cs`](src/ExpenseFlow.Application/Entities/Expense.cs): an expense changes its state only through its own methods, so a rule cannot be skipped.
- [`ExpenseService.cs`](src/ExpenseFlow.Application/Services/ExpenseService.cs): permissions, duplicate check and audit entry in one transaction.
- [`PaymentService.cs`](src/ExpenseFlow.Application/Services/PaymentService.cs): who may pay whom, and paying several expenses at once.
- [`ExpenseForm.tsx`](web/src/features/expenses/ExpenseForm.tsx): the form that shows server errors next to the right field.

## Rules and the tests that hold them

| Rule | Test |
|---|---|
| Nobody approves or pays their own expense | `ExpenseTests.Approve_OwnExpense_Throws`, `PaymentTests.MarkPaid_OwnExpense_Throws` |
| Whoever approved an expense cannot also pay it | `PaymentTests.MarkPaid_ByTheApprover_Throws` |
| Two managers approving at the same moment: one succeeds | `ExpenseApiTests.Approve_TwoManagersAtTheSameTime_OnlyOneSucceeds` |
| The same receipt file cannot be used twice | `ReceiptServiceTests.Add_SameFileTwice_Conflict` |
| A web page renamed to `.png` is not accepted as a receipt | `ReceiptServiceTests.Add_HtmlRenamedToPng_Throws` |
| A colleague's expense looks as if it does not exist | `ExpenseReadTests.Get_ColleaguesExpense_IsNotFound` |
| Input VAT is deductible only with a VAT invoice | `ReportServiceTests.Monthly_DeductibleVat_OnlyForVatInvoices` |

| Tests | Number | Run |
|---|---|---|
| Server, unit | 280 | `dotnet test --solution ExpenseFlow.slnx` |
| Server, against a real SQL Server in a container | 53 | same command, needs Docker |
| Web | 148 | `cd web && npm ci && npm test` |
| Android | 63 | `cd mobile && npm ci && npm test` |

With 10,000 expenses in the database every measured request stays inside its limit. The slowest one, the monthly PDF, took
3.2 s of the allowed 10 s (measured locally, one user).

## What broke and how it was fixed

- **Receipt reading worked in development and failed in the released app.** The release build removes unused code, and it removed parts
  of ML Kit too. Keep rules fixed it. Since then the release build is tried on a device before it is published.
- **The accountant's own expenses could never be paid.** The director approves them, and whoever approves may not pay, so nobody was left.
  Now the director may do both, for the accountant only.

## What is missing

- The bank is simulated and always succeeds. Version 3 adds a test bank that can also refuse, stall and time out.
- A payment is sent before it is saved. With a simulated bank this is harmless, with a real one it could pay twice. Fixed in version 3.
- Interface in Lithuanian only, and so are the code comments.
- No online demo: the server ran on a student credit that has ended.
- The Android app is signed with a development key. There is no iPhone build.

## Folders

`src/` API, business rules, database · `web/` web app · `mobile/` Android app · `tests/` server tests ·
`db/` schema and sample data · `deploy/` running it on a server
