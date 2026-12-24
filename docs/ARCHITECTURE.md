# How ExpenseFlow works

[Lietuviškai](lt/ARCHITEKTURA.md) · [Back to the README](../README.md)

For somebody who wants to understand the system in fifteen minutes: what happens to an expense, how the money goes out, what is in the database,
who sees what, and why it was built this way. Names in `this font` can be found in the code.

## 1. The life of an expense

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

## 2. How the money goes out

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

A company without a bank connection downloads the same order as a SEPA file (`pain.001.001.09`), puts it into its own bank and marks it as paid.

The test bank is a separate program. What it does is chosen on its page, and each choice is one small class in
[`Scenarios`](../src/ExpenseFlow.TestBank/Scenarios): paid, wrong account, no money, slow, silent.

## 3. What is in the database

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

## 4. Who sees what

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

## 5. How the code is divided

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

## 8. Why it was done this way

| Decision | Why | What it costs |
|---|---|---|
| One server and one database, not many small services | A company of 20–50 people has nobody to look after ten programs | It grows by a bigger machine, not by more of them |
| Rules inside the entity (`Expense`) and not in the pages | One place to read and to test, and no way around it | The class is long |
| The server has the last word on VAT and per diems | The law changes, and the website and the app must say the same | The hint about VAT appears while a person types, so that small calculation is written in the website and the app too, each with its own tests |
| Receipts are read on the phone | Photos of receipts do not leave the company, and it costs nothing | Reading is weaker than with a paid service, so a person always checks |
| The demonstration is the real server compiled to WebAssembly | With invented answers there would be two sets of rules, and they would drift apart | About 12 MB to download, and no PDF there |
| Ready questions and answers under the "?", no chat with AI | It costs nothing, sends nothing out and cannot invent a rule | Somebody has to write the answers |
| No message queue, GraphQL or cache server | Nothing in the measurements asks for them | They would come with several servers |

## 9. Security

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

## 10. Limits

- One server. Live updates and the one-minute codes are kept in its memory.
- Lithuanian rules only: VAT, per diems and the limits for till receipts are written for Lithuania.
- One currency, the euro.
- Not tried with a real bank, a real Microsoft or Google company, or an iPhone.
