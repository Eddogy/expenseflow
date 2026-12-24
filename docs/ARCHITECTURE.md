# How ExpenseFlow works

[Lietuviškai](lt/ARCHITEKTURA.md) · [Back to the README](../README.md)

For somebody who wants to understand the system in twenty minutes: what happens to an expense, how the money goes out, what is in the database,
who sees what, and why it was built this way. Names in `this font` can be found in the code.

The order of the chapters follows [arc42](https://arc42.org/overview), shortened, and the diagrams go from the whole to the parts, as in the
[C4 model](https://c4model.com). They are text (Mermaid), so a change of the system and a change of its picture go in one commit.

## 1. What matters most

When two good things get in the way of each other, the one that stands higher wins.

| | What it means here |
|---|---|
| 1. The money is right | Nobody is paid twice, nobody pays themselves, and a year later it can be seen who decided what |
| 2. What people buy stays in the company | Its own computer, no paid services in between, and the photo of a receipt is read on the phone |
| 3. Clear to somebody who opens it once a month | One thing to do on a screen, words from everyday life, and an error that says what to do next |
| 4. Nothing to pay and little to look after | One command starts everything, one machine is enough |

What could not be chosen: the rules of Lithuania (VAT, per diems, how long documents are kept), the euro, no budget, and one person with an AI assistant to build it.

## 2. The whole picture

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  E(["Employee"]) --> X
  M(["Manager"]) --> X
  A(["Accountant"]) --> X
  D(["Administrator"]) --> X
  X["ExpenseFlow<br/>expenses from a receipt<br/>to the money in the account"]
  X -->|"payment order or SEPA file"| B["Bank"]
  X -->|"who is this?"| I["Accounts of the company<br/>Microsoft, Google"]
  X -->|"VAT number"| V["VIES<br/>the EU register"]
  X -->|"CSV, XML, PDF"| P["Accounting program"]
```

Only the first two are needed every day, and both can be missing: without a bank the accountant downloads a file, without company accounts people have
passwords. If VIES does not answer, the seller is typed in by hand. Nothing outside can stop an employee from submitting an expense.

## 3. How the code is divided

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  W["web/<br/>React"] --> A["Api<br/>addresses, signing in, errors"]
  M["mobile/<br/>React Native"] --> A
  X["Demo<br/>the same server in a browser"] --> A
  A --> P["Application<br/>rules: entities and services"]
  A --> I["Infrastructure<br/>database, files, PDF, bank, VIES"]
  I --> P
```

`Application` knows nothing about SQL Server, the network or the disk. It has interfaces such as `IBankGateway`, `IPaymentFile` or `IVatRegistry`, and
`Infrastructure` implements them. That is why the same rules run in tests with a database in memory, in a container with SQL Server, and in a
visitor's browser as WebAssembly.

`openapi.json` is the contract between the server and the two apps. Types for TypeScript are generated from it, and a check on every pull request stops the build
if the file and the server do not agree.

## 4. The life of an expense

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
stateDiagram-v2
  [*] --> Submitted: the employee submits
  Submitted --> Submitted: the manager asks, the employee answers
  Submitted --> Approved: the manager approves
  Submitted --> Rejected: the manager rejects, with a reason
  Rejected --> Submitted: the employee corrects
  Approved --> Rejected: the accountant sends it back
  Approved --> Paid: the bank confirms
  Submitted --> Paid: approved, paid with the company's card
  Paid --> [*]
```

Only the methods of [`Expense`](../src/ExpenseFlow.Application/Entities/Expense.cs) change the state: `Approve`, `Reject`, `SendBack`, `StartTransfer`,
`ConfirmTransfer`. There is no way to write `Status = Paid` from outside, so a new page or a new service cannot forget a rule.

The rules that matter most:

- Nobody approves or pays their own expense.
- Whoever approved an expense cannot pay it. The one exception is the director, who pays the accountant, because nobody else can. The author and the director are
  still two different people.
- Without a document an expense cannot be approved. A per diem has none, because the calculation is the document.
- An expense that was approved even once is never deleted, only corrected.
- After the money has left, nothing changes any more. Only an expense paid with the company's card can still be sent back, because there was nobody to pay.
- A question does not reject anything. While it is open, it is the employee's turn, and the expense is not counted among the things the manager has to do.

## 5. How the money goes out

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
sequenceDiagram
  participant A as Accountant
  participant W as Website
  participant S as API
  participant D as Database
  participant B as Bank
  A->>W: ticks three expenses, "Pay"
  W->>S: expenses and their versions
  S->>D: saves the order with its own number
  Note over S,D: a unique index lets one open transfer per expense in
  S->>B: order and its number
  B-->>S: address of the page to confirm on
  W->>B: the accountant is taken to the bank
  A->>B: confirms
  B-->>W: back to ExpenseFlow
  W->>S: how did it end?
  S->>B: asks the bank itself
  B-->>S: paid, refused or still working
  S->>D: each expense: paid, or approved again
```

The order is saved **before** the bank hears about it. If anything breaks later, the order is still there and says that money may be on its way.

| What goes wrong | What happens |
|---|---|
| Two accountants press *Pay* at the same moment | The database lets one order in, the other person is told that somebody was first |
| The bank does not answer when the order is sent | The order is cancelled. Nobody has got the link to confirm it, so no money can leave |
| The accountant confirms and closes the browser | `PaymentStatusWatcher` asks the bank every 30 seconds until every order has an answer |
| Somebody types the return address by hand | Nothing. The address is never believed, the bank is asked |
| The bank refuses one line of three | Two expenses become paid, the third is approved again and shows the reason |

Tried on the running system too: 20 equal requests to pay the same two expenses, sent at the same moment, five times over. Every time there was exactly one
payment order. Asking for the answer of the bank 20 times at once still records the money once.

A company without a bank connection downloads the same order as a SEPA file (`pain.001.001.09`), puts it into its own bank and marks it as paid.

The test bank is a separate program. What it does is chosen on its page, and each choice is one small class in
[`Scenarios`](../src/ExpenseFlow.TestBank/Scenarios): paid, wrong account, no money, slow, silent.

## 6. Signing in

The website gets a cookie that JavaScript cannot read, and every change carries a token against requests from other websites. The app gets a key for 15 minutes and
another one to renew it; the second is kept in the secure storage of the phone and works once.

With an account the company already has (Microsoft, Google) the phone goes through its browser:

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
sequenceDiagram
  participant P as App
  participant B as Browser of the phone
  participant S as API
  participant C as Company accounts
  P->>P: makes a secret and keeps it
  P->>B: opens the sign-in page, with a hash of the secret
  B->>S: start
  S->>C: who is this?
  C-->>S: the account, confirmed
  S-->>B: expenseflow://sign-in with a code for one minute
  B-->>P: opens the app
  P->>S: the code and the secret
  S-->>P: keys of the app
```

Another app may catch the `expenseflow://` link, but the code is worth nothing without the secret (PKCE).
Only people from the company's list get in, and an email is believed only if the account service has confirmed it.

## 7. Without a connection, and without refreshing

- **On the phone** a new expense with its photo waits in a file and is sent when there is a connection. If the server saved it but the answer got lost, a second try
  is recognised by the seller and the number of the document, so there are never two.
- **On the website** the browser keeps one connection open, and the server says only "something changed": no numbers, no names. The page then asks for
  its list in the usual way, with the usual rights. An expense that is open in front of the manager does not change by itself: the manager could approve another amount than the one they read.

## 8. What is in the database

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
erDiagram
  Employee ||--o{ Expense : submits
  Employee |o--o{ Employee : manages
  Employee ||--o{ Project : leads
  Project ||--o{ Expense : "is charged"
  Vendor |o--o{ Expense : "sold it"
  Expense ||--o{ Receipt : has
  Expense ||--o{ Approval : "was decided in"
  Expense ||--o{ ExpenseMessage : "was asked about in"
  Expense ||--o| BusinessTrip : "is a per diem for"
  Expense ||--o{ BankTransfer : "is paid by"
  PaymentOrder ||--|{ BankTransfer : contains
  Employee ||--o{ PaymentOrder : starts

  Expense {
    int Id
    date ExpenseDate
    decimal Amount
    int VatRate
    decimal VatAmount
    enum Status
    bool CompanyCard
    rowversion RowVersion
  }
  Receipt {
    string StoredName
    string ContentType
    char Sha256
  }
  PaymentOrder {
    string Number
    enum Channel
    enum Status
  }
  BankTransfer {
    string EndToEndId
    string BeneficiaryIban
    decimal Amount
    enum Status
  }
  BusinessTrip {
    string CountryCode
    date From
    date To
    int OfficialRate
  }
```

Not in the picture: `Company` (one row), `AuditLog`, `RefreshToken` and the tables of ASP.NET Core Identity.
The whole schema is in [`db/ExpenseFlow_schema.sql`](../db/ExpenseFlow_schema.sql).

Some rules are kept by the database too, because two requests at the same moment can pass the same check in code:

- one open transfer for one expense (a unique index with a filter);
- one file cannot be submitted twice (`Sha256` is unique);
- of two people who change the same expense, the second gets "somebody has changed it" (`RowVersion`).

A transfer keeps its own copy of the name and the account. When a person changes the bank, old payments still show where the money really went.

## 9. Who sees what

| | Employee | Manager | Accountant | Administrator |
|---|---|---|---|---|
| Own expenses | yes | yes | yes | yes |
| Expenses of others | no | the team, and people who have no manager | all | no |
| Approve, reject, ask | no | of those people | no | no |
| Pay | no | no (the director pays the accountant) | yes | no |
| Report for a month | no | of the team | of the company, with PDF, CSV and XML | no |
| Sellers and projects | no | no | yes | no |
| Receipts | own | of those people | all | own |
| People, rights, company details, audit log | no | no | no | yes |

One person can have several roles. An expense that is not yours answers `404` and not `403`, so its number says nothing. The administrator takes care of people
and does not see what they buy. All of this is in one place, [`ExpenseAccess`](../src/ExpenseFlow.Application/Services/ServiceHelpers.cs), and the database does the filtering.

## 10. Where it runs

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#e4f7ee','primaryTextColor':'#08140f','primaryBorderColor':'#1aae72','lineColor':'#4f8f76','secondaryColor':'#ffffff','tertiaryColor':'#f3f7f5','tertiaryBorderColor':'#9cc7b5','tertiaryTextColor':'#08140f','textColor':'#3b8265','mainBkg':'#e4f7ee','nodeBorder':'#1aae72','edgeLabelBackground':'#eef4f1','labelBackgroundColor':'#eef4f1','transitionLabelColor':'#08140f','actorBkg':'#0f2a20','actorTextColor':'#ffffff','actorBorder':'#1aae72','actorLineColor':'#4f8f76','signalColor':'#4f8f76','signalTextColor':'#3b8265','noteBkgColor':'#eef4f1','noteBorderColor':'#9cc7b5','noteTextColor':'#08140f','attributeBackgroundColorOdd':'#ffffff','attributeBackgroundColorEven':'#f3f7f5','fontSize':'15px'}}}%%
flowchart LR
  U["Browser, phone"] -->|HTTPS| C
  subgraph S["One computer with Docker"]
    C["Caddy<br/>certificate"] --> W["nginx<br/>the finished website"]
    W -->|"/api"| A["API"]
    A --> D[("SQL Server")]
    A --> F[("receipts, keys")]
  end
  A -.->|"only to try it out"| T["Test bank,<br/>test accounts"]
```

| | Started by | What is different |
|---|---|---|
| To try it | `start.ps1`, `start.sh` | Sample data, the test bank and the test accounts; only this computer can reach it |
| For a company | `start.ps1 -Company` | Empty: a guide asks for the company and its people. A database of its own, without the bank and the accounts for testing |
| On the internet | [`deploy/`](../deploy/README.md) | Caddy in front with a certificate, backups, and nothing that belongs to testing |
| The demonstration | A link, or *Try it with a made-up company* in the app | No computer at all: the same server runs inside the visitor's browser or phone, with the database in memory. Everybody has a company of their own, and it is gone after a refresh |

The database and the receipts are in Docker volumes, outside the containers, so a new version does not touch them. The database is changed by EF Core migrations when the
API starts. The browser talks to one address only: nginx gives the website and passes `/api` on, so there are no rules for foreign origins (CORS) to get wrong.

## 11. Why it was done this way

| Decision | Why | What it costs |
|---|---|---|
| One server and one database, not many small services | A company of 20–50 people has nobody to look after ten programs | It grows by a bigger machine, not by more of them |
| Rules inside the entity (`Expense`) and not in the pages | One place to read and to test, and no way around it | The class is long |
| The server has the last word on VAT and per diems | The law changes, and the website and the app must say the same | The hint about VAT appears while a person types, so that small calculation is written in the website and the app too, each with its own tests |
| Receipts are read on the phone | Photos of receipts do not leave the company, and it costs nothing | Tried with 240 new photos: the amount was right in 199 of the 200 that were not shaken. In a blurred one it is left empty, and a person always checks |
| The demonstration is the real server compiled to WebAssembly | With invented answers there would be two sets of rules, and they would drift apart | About 12 MB to download, and no PDF there |
| The app without a company opens the page of the demonstration, out of sight, and asks the server in it | No second server to write for the phone, and nobody has to keep a computer on | It needs the internet at the start and a phone with a browser that is not very old |
| Ready questions and answers under the "?", no chat with AI | It costs nothing, sends nothing out and cannot invent a rule | Somebody has to write the answers |
| No message queue, GraphQL or cache server | Nothing in the measurements asks for them | They would come with several servers |

## 12. Security

A threat, what stands against it, and the test that proves it. The tests are in `tests/ExpenseFlow.Tests`.

| Threat | Protection | Test |
|---|---|---|
| Somebody without an account tries every address | Everything is closed until it is opened on purpose; the test reads the list of addresses from the server itself | `Stranger_GetsNowhereElse` |
| Another website sends a request through your browser | A second token that the other website cannot read | `BreakInTests` |
| An employee changes the number in the address | Rights to that very record are checked, the answer is 404 | `OtherEmployeesExpense_Returns404` |
| Guessing passwords | Five mistakes lock the account for 15 minutes, and tries are limited | `Login_After5WrongPasswords_AccountIsLocked_EvenWithCorrectPassword` |
| A stolen key of the app | It is renewed once; a second use closes all sessions of that person | `Refresh_Rotates_AndReuseAfterSuccessorIsUsedRevokesAllSessions` |
| A web page or a script sent as a receipt | The type is read from the content, not from the name | `Add_HtmlRenamedToPng_Throws` |
| A photo tells where a person was | The place, the time and the phone are removed from the file | `Jpeg_LocationAndComments_AreRemoved_PictureStays` |
| A small picture that unpacks into gigabytes | Its size is read first, and a huge one is not opened | `SmallFileWithAnEnormousPicture_IsNotUnpacked` |
| A formula hidden in a CSV file | It is written as text | `Csv_NeutralizesFormulaInjection` |
| The first visitor takes over an empty system | The first page asks for a code from the log of the server | `SystemInUse_CannotBeSetUpAgain` |

What is not done: there is no second step (2FA) for signing in with a password, and no independent specialist has looked at the system.

## 13. How fast it is

Measured on one laptop, on the system started with Docker. The lines about the website are the middle of five runs, the line about the server of sixty.

| What | Result |
|---|---|
| An answer of the server | 4–9 ms, 95 of 100 within 11 ms |
| A list, with 10,000 expenses in the database | 0.5 s or less |
| The slowest thing: a PDF of a month with 6,000 expenses | about 2.5 s |
| Website on a computer: content on the screen | 0.2 s, the second time 0.1 s |
| Website on a slow phone with slow 4G: something to look at | 1.2 s |
| The same phone: the whole home page, first time and second time | 3.2 s and 0.9 s |
| What is downloaded, first time and second time | about 500 KB and 9 KB |
| How much a page jumps while it loads (CLS; good is under 0.1) | 0.00 |

What made the difference: the bar of the page is in the HTML and shows before any JavaScript arrives, each page brings only its own code, and the lists of the home page are asked for
together with the numbers and not after them.

## 14. Limits and risks

- One server. Live updates and the one-minute codes are kept in its memory.
- Lithuanian rules only: VAT, per diems and the limits for till receipts are written for Lithuania.
- One currency, the euro.
- Not tried with a real bank, a real Microsoft or Google company, or an iPhone.

## 15. Words

| Word | Here it means |
|---|---|
| Expense | One receipt or one trip that somebody wants the money back for |
| Order | One instruction to the bank that pays one or many expenses |
| Transfer | One line of an order: one expense, one person, one account |
| Per diem | A fixed amount for a day of a business trip; the state publishes it for every country |
| VAT that comes back | VAT the company may subtract, if the document is right for it |
| SEPA file | A list of payments in a format European banks accept (`pain.001`) |
| VIES | The public EU register of VAT numbers |
| PKCE | A secret made on the phone, so that a caught sign-in code is useless to anybody else |
| CSRF | A request another website sends through your browser without asking you |
