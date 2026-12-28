# ExpenseFlow

<p align="center">
<a href="https://eddogy.github.io/expenseflow/">
  <img src="docs/screenshots/v3/cover.jpg" alt="ExpenseFlow: receipt in your phone, money in your pocket" width="100%">
</a>
</p>

<p align="center">
  <a href="https://eddogy.github.io/expenseflow/"><img src="docs/screenshots/v3/buttons/demonstration.png" alt="Open the demonstration" height="46"></a>&nbsp;
  <a href="https://eddogy.github.io/expenseflow/film.mp4"><img src="docs/screenshots/v3/buttons/film.png" alt="Film with sound" height="46"></a>&nbsp;
  <a href="https://github.com/Eddogy/expenseflow/releases/latest"><img src="docs/screenshots/v3/buttons/android.png" alt="Android app" height="46"></a>
</p>
<p align="center">
  Nothing to register, nothing to pay. <a href="#how-the-demonstration-works">How the demonstration works</a>. <a href="README.lt.md">Lietuviškai</a>
</p>

**Third-semester coursework project** (Software Systems, Kauno kolegija, 2026). After it was graded I went on improving it by myself: this is version 3.

An employee pays for fuel with their own money. The receipt lies in a wallet for a month, the manager looks for it in the mail, and accounting types it in again.
**ExpenseFlow** takes that away from a small company: the employee photographs the receipt, the manager approves it, accounting pays the money back.

## See it in a minute

<a href="https://eddogy.github.io/expenseflow/film.mp4">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/screenshots/v3/approvals.webp">
    <img src="docs/screenshots/v3/film.webp" alt="A receipt becomes an expense, the manager approves it and accounting pays it" width="100%">
  </picture>
</a>

The film with sound, 57 seconds: **[in English](https://eddogy.github.io/expenseflow/film.mp4)** or **[in Lithuanian](https://eddogy.github.io/expenseflow/film-lt.mp4)**.

## The phone reads the receipt

The shop, the date, the amount and the VAT are filled in from the photo, without a connection too. Before anything is submitted, the app says whether the company
will get the VAT back and, if not, what to ask the seller for. Per diems for a trip are counted from the official Lithuanian rates.

The same app is for everybody else too: the manager approves in it, accounting pays through the bank and sees the month, the administrator looks after people.

![Three screens of the app: what the company still owes, an expense filled in from a photo of the receipt, and a warning about the VAT](docs/screenshots/v3/phones.webp)

## The manager decides in one look

The receipt lies next to its data, with a warning if it is a duplicate or over the budget of the project. If something is unclear, the manager asks, and the expense does not
have to be rejected for it.

![Approvals: the list of expenses, the photo of a fuel receipt, and the buttons to reject, ask or approve](docs/screenshots/v3/approvals.webp)

## One order, and everybody has their money

Accounting ticks the names and pays them all at once, through the bank or with a SEPA file. The order is saved before the bank hears about it, so a broken connection never means
paying twice.

![Payments: three people are ticked, and the payment order shows who gets how much](docs/screenshots/v3/payments.webp)

## The month is already added up

By person, by category, with the VAT that comes back and the VAT that was lost. It goes to the accounting program as PDF, CSV or XML.

![Monthly report: totals of November and a table by person](docs/screenshots/v3/month.webp)

## It fits into a company that already works

People sign in with the account they already have (OpenID Connect). A seller is found by the VAT number in the EU register (VIES). What was paid with the company's card is approved
like everything else, only nobody gets money back for it. Everything is in English and Lithuanian, for light and dark screens, from a small phone to a wide monitor.
A company keeps the system on its own computer, and its receipts go to nobody else.

## What version 3 added

Version 2.0 could submit, approve and mark as paid. The next ideas came from other programs, from a lecturer, and from what was uncomfortable in 2.0.

![The test bank: who gets the money, how much, and the buttons to confirm or cancel](docs/screenshots/v3/bank.webp)

| Added | Why, and where the idea comes from |
|---|---|
| **A test bank** that pays, refuses, is late or does not answer | A lecturer's suggestion. A real bank needs a licence, and it does not break when you want to see what happens then |
| **An expense is locked before it is paid**, then marked as paid or released | Two accountants cannot pay the same expense, and if the bank refuses, it can be paid again |
| **A SEPA file** | For a company whose bank is not connected: the file is uploaded in its own internet bank |
| ***Ask* instead of rejecting** | Pleo and Expensify have it. Most of the time only one detail is missing |
| **One PDF** with the receipt, who approved it and who paid | Vecticum, a Lithuanian program. Accounting keeps one file instead of three |
| **Whether the VAT comes back**, said before submitting | Usually accounting notices a wrong receipt a week later, when the shop is far away |
| **Work without a connection**, and lists that refresh by themselves | Receipts come from petrol stations and trips, and a manager should not have to press refresh |
| **A demonstration without a server** | Nobody installs a database to look at a stranger's project |

## Try it now

**In the browser.** [Open the demonstration](https://eddogy.github.io/expenseflow/) and choose who you are: the employee, the manager, the accountant.

**On an Android phone.** [Download the APK](https://github.com/Eddogy/expenseflow/releases/latest) (Android 7 or newer), open it and press *Try it with a made-up company*.
If there is no receipt at hand, press + and take ours: the phone reads it in front of you. The APK is not from Google Play, so the phone asks whether you trust it.

<details>
<summary><b>The whole system on your own computer</b> (Docker, 5–10 minutes)</summary>

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and git. Nothing else has to be installed.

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

**The app with this server:** on a phone in the same Wi-Fi type `http://<this computer>:8080`, after `WEB_BIND` is set in `.env`
(see [`.env.example`](.env.example)); in an emulator `http://10.0.2.2:8080`. [How to build the app yourself](mobile/README.md).

</details>

<details>
<summary><b>For your own company, empty</b></summary>

`start.ps1 -Company` (or `start.sh --company`) → http://localhost:8090. A short guide asks for the company and its bank
account, takes the list of people copied from Excel and makes invitations for them.

To keep it on a server on the internet, see [`deploy/README.md`](deploy/README.md).

</details>

## How the demonstration works

There is no server behind the link, so it works day and night and costs nothing. GitHub only hands out files. Your browser downloads the same C# server that a company would run
(compiled to WebAssembly, about 12 MB) and starts it inside the page, with a made-up company, its database in memory and the test bank. The Android app does the same inside the phone.

**What to try, in two minutes**

1. Choose Paulius, the employee. Nobody asks for a password. Press *New expense* and take one of the three sample receipts: the form fills itself in.
2. In the strip at the top become Eglė, the manager, and approve the expense.
3. Become Gabija, the accountant. In *Payments* tick the expense and pay. The test bank opens, and you decide what happens: paid, wrong account, no money, no answer.
4. In the same strip open *Demonstration*: slow the connection down or switch the server off, and see every request the page makes.

| | How it differs from a real company |
|---|---|
| Rules, rights and sums | They do not: it is the same code |
| The server | Runs inside your browser or phone, not on the company's computer |
| What you enter | Goes nowhere, and disappears when you refresh the page or close the app. A company keeps it in SQL Server |
| Who sees it | Only you. The browser and the phone each have a company of their own |
| Money | Only the test bank, nothing is real |
| PDF of a report | None, a browser cannot draw it; CSV and XML work |
| Seller by VAT number, company account | None, they need the internet and a real server |

In the phone it works the same way: choose who you are, and later press the person at the top and *Be another person*. To see one expense travel from a real phone to a manager's computer, start the
whole system on your own computer.

## Whose work this is

Version 2.0 was my third-semester coursework project (Software Systems, Kauno kolegija, autumn 2026). After it was graded I went on
by myself, and version 3.0 is my own project. **Most of the code was written by AI.** I planned the system, decided how it should
behave, and tested it as each kind of user. I can explain why it works the way it does.

© 2026 Edgaras Mitkus. You are welcome to read the code and to run it to try it. Using it in another product, running it for a company or showing it as your own work
needs my written permission: see [`LICENSE`](LICENSE).

## How it is built

[How ExpenseFlow works](docs/ARCHITECTURE.md) explains it with diagrams: the life of an expense, how the money goes out, the database, who sees what, where it runs
and why it was built this way. The same as a file to print or send: [ExpenseFlow.pdf](docs/ExpenseFlow.pdf).

![The parts of ExpenseFlow and who calls whom](docs/diagrams/layers.svg)

| Part | Technology | Why |
|---|---|---|
| API | C# 14, ASP.NET Core, EF Core, Identity | One set of rules for the web, the phone and the demonstration |
| Web | React 19, TypeScript, Vite, TanStack Query | API types are generated from the OpenAPI document, so a change on the server is an error in the build and not on the screen |
| Android | React Native, Expo, ML Kit | One language with the web; the receipt is read without a server |
| Demonstration | The same C# server compiled to WebAssembly | A visitor can try it without any server |
| Database | SQL Server | It holds the last line: two people press *Pay* at the same moment, and it lets one order in |
| Checks | xUnit, Testcontainers, Vitest, Jest, Playwright, axe, gitleaks | On every pull request |

**Why the parts are so different.** Two subjects of my third semester asked for a system made of at least three different parts, so C#, TypeScript and SQL meet here on purpose.
It is useful too, because each part does what it is good at: the phone has the camera and reads the receipt, the browser has room for the tables of accounting, and only the server
decides about money. The price is that the parts can misunderstand each other. That is why they share one contract, `openapi.json`, and every pull request checks it.

**What makes it fast**

- A page brings only its own code. The files travel compressed, and the browser keeps them: about 500 KB the first time, 9 KB the second.
- While the manager reads one expense, the next one is already being loaded (TanStack Query).
- The database has an index for each question asked often: my expenses, waiting for approval, a possible duplicate.
- The phone reads the receipt itself, so nobody waits for a photo to reach a server and come back.

How fast that is in numbers: [below](#rules-and-the-tests-that-hold-them).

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
| Server: rules and services | 572 | `dotnet test --project tests/ExpenseFlow.Tests --filter-not-trait "Category=Integration"` |
| Server: against a real SQL Server in a container | 100 | the same with `--filter-trait "Category=Integration"`, needs Docker |
| Web | 250 | `cd web && npm ci && npm test` |
| Android | 210 | `cd mobile && npm ci && npm test` |
| The whole system in a browser, with accessibility checks | 49 | `cd web && npm run e2e`, needs Docker |
| The demonstration without a server | 13 | `cd web && npm run build:demo && npm run e2e:demo` |

The server answers in 5–9 ms. With 10,000 expenses in the database the lists open in half a second or less; the slowest thing, a PDF of a month
with 6,000 expenses, takes about 2.5 s. On a slow phone with slow 4G there is something to look at after 1.2 s
([all measurements](docs/ARCHITECTURE.md#15-how-fast-it-is), one laptop, one user).

## What broke and how it was fixed

- **Money could have been paid twice.** Version 2.0 sent a payment and only then saved it. If the connection broke in between, the expense stayed "not paid".
  Now the order is saved first and has its own number, and the bank pays one number once.
- **Receipt reading worked in development and failed in the released app.** The release build removes unused code, and it removed parts of ML Kit too.
  Since then the release build itself is tried on a phone emulator.
- **A cheap purchase was read as €21.00, and every test passed.** The largest number on the receipt was the VAT rate, 21.00%, and the app took it for the amount.
  A trial with 240 photos showed it: wrong for 12 of 40 clear receipts. Now a percentage is never an amount, the amount is checked against its VAT, and if the photo is blurred, the field stays empty.

More of what AI got wrong in version 3, and how it was found: [`docs/AI_MISTAKES.md`](docs/AI_MISTAKES.md).

## What is missing

- No real bank is connected: that needs a licence or a paid partner. The SEPA file follows the public guides of two banks, but no bank has taken it yet.
- Signing in with a company account was tried only with the test service, not with a real Microsoft or Google company.
- There is no iPhone build, and the Android app was tried on emulators (Android 7 and 17), not on many real phones. The server inside the phone runs on Android 17. On Android 7 with a browser engine from 2016 it does not start; the app says so and offers the browser.
- Accounting programs take the CSV or XML file; there is no direct connection to any of them.

**If it was offered to companies**, the next steps would be a bank connection, receipts sent by email and a direct link to the accounting program.
Each needs a contract or a server that works all the time, so they are ideas and not promises.

## Folders

The server and its test services are in `src/`, the web app in `web/`, the Android app in `mobile/`. Server tests are in `tests/`, the schema and the sample data
in `db/`, and `deploy/` explains how to run it on a server.

All people, companies and receipts here are made up.
