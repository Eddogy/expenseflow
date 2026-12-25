# How ExpenseFlow works

[Lietuviškai](lt/ARCHITEKTURA.md) · [Back to the README](../README.md)

For somebody who wants to understand the system in twenty minutes: what happens to an expense, how the money goes out, what is in the database,
who sees what, and why it was built this way. Names in `this font` can be found in the code.

The order of the chapters follows [arc42](https://arc42.org/overview), shortened, and the diagrams go from the whole to the parts, as in the
[C4 model](https://c4model.com). They use the usual notation: data flows, UML, and crow's feet for the database.

A role has the same colour everywhere, in the diagrams and in the numbers on the pictures of the pages: the employee is blue, the manager orange, the accountant purple and the
administrator grey. Boxes of the system are green for what a person sees, yellow for the rules and blue for the data. A dashed box is somebody else's program.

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

![A data flow diagram: four roles on the left, the bank, company accounts, VIES and an accounting program on the right, and what each of them sends to ExpenseFlow and gets back](diagrams/context.svg)

The accounting program is not connected: the accountant downloads a CSV, XML or PDF file and opens it there.

Of the systems on the right only the bank and the accounts are needed every day, and both can be missing: without a bank the accountant downloads a file, without company accounts people have
passwords. If VIES does not answer, the seller is typed in by hand. Nothing outside can stop an employee from submitting an expense.

What each role can do with it:

![Eighteen use cases: five of the employee, four of the manager, five of the accountant and four of the administrator](diagrams/use-cases.svg)

A manager, an accountant and an administrator are employees too, so everything in blue belongs to them as well.

## 3. How the code is divided

Three layers, and one arrow that goes up: the layer of data implements the interfaces of the rules, so the rules depend on nothing.

![Three layers: the user interface, the business logic and the data; Infrastructure implements the interfaces of Application](diagrams/layers.svg)

`Application` knows nothing about SQL Server, the network or the disk. It has interfaces such as `IBankGateway`, `IPaymentFile` or `IVatRegistry`, and
`Infrastructure` implements them. That is why the same rules run in tests with a database in memory, in a container with SQL Server, and in a
visitor's browser as WebAssembly.

Inside, each kind of work has its own service, and each thing outside has its own interface:

![A component diagram: the website and the app use the REST API; eight services in Application; five interfaces, each implemented by a component of Infrastructure](diagrams/components.svg)

`openapi.json` is the contract between the server and the two apps. Types for TypeScript are generated from it, and a check on every pull request stops the build
if the file and the server do not agree.

## 4. The life of an expense

![An activity diagram with a lane for the employee, the manager, the accountant and the bank](diagrams/expense-path.svg)

The same as states, for one expense. The colour of an arrow says whose step it is:

![The states of an expense: submitted, approved, paid and rejected, and who moves it from one to another](diagrams/expense-states.svg)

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

## 5. When the VAT comes back

A company gets VAT back only with the right document. When the accountant notices a wrong one a month later, nothing can be done any more. Here the form says it while the person
is still at the till:

![A decision diagram: the vendor is registered for Lithuanian VAT, the document is a VAT invoice or a fuel receipt up to 150 euros with the name of the company, and client entertainment gives back half](diagrams/vat.svg)

| Paid €121.00, of which VAT €21.00 | Comes back | Lost |
|---|---|---|
| VAT invoice, equipment | €21.00 | €0.00 |
| VAT invoice, lunch with a client | €10.50 | €0.00 |
| Till receipt, equipment | €0.00 | €21.00 |
| Fuel receipt with the name of the company | €21.00 | €0.00 |
| Fuel receipt without it | €0.00 | €21.00 |

One class decides it, [`VatCalculator`](../src/ExpenseFlow.Application/Common/VatCalculator.cs). The report of the month adds up what was lost, at which vendor and why.

## 6. How the money goes out

![A sequence diagram: the order is saved, sent to the bank, confirmed there, and the server asks the bank how it ended](diagrams/payment.svg)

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

## 7. Signing in

The website gets a cookie that JavaScript cannot read, and every change carries a token against requests from other websites. The app gets a key for 15 minutes and
another one to renew it; the second is kept in the secure storage of the phone and works once.

With an account the company already has (Microsoft, Google) the phone goes through its browser:

![A sequence diagram: the app keeps a secret, the browser brings back a code for one minute, and the server gives the keys only for the code together with the secret](diagrams/signing-in.svg)

Another app may catch the `expenseflow://` link, but the code is worth nothing without the secret (PKCE).
Only people from the company's list get in, and an email is believed only if the account service has confirmed it.

## 8. Without a connection, and without refreshing

- **On the phone** a new expense with its photo waits in a file and is sent when there is a connection. If the server saved it but the answer got lost, a second try
  is recognised by the seller and the number of the document, so there are never two.
- **On the website** the browser keeps one connection open, and the server says only "something changed": no numbers, no names. The page then asks for
  its list in the usual way, with the usual rights. An expense that is open in front of the manager does not change by itself: the manager could approve another amount than the one they read.

## 9. What is in the database

![The tables of the database, their most important columns and how they are related](diagrams/database.svg)

Not in the picture: `Company` (one row), `AuditLog`, `RefreshToken` and the tables of ASP.NET Core Identity.
The whole schema is in [`db/ExpenseFlow_schema.sql`](../db/ExpenseFlow_schema.sql).

Some rules are kept by the database too, because two requests at the same moment can pass the same check in code:

- one open transfer for one expense (a unique index with a filter);
- one file cannot be submitted twice (`Sha256` is unique);
- of two people who change the same expense, the second gets "somebody has changed it" (`RowVersion`).

A transfer keeps its own copy of the name and the account. When a person changes the bank, old payments still show where the money really went.

## 10. Who sees what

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

On the phone every role has its everyday work; files and long lists are on the website:

| | On the phone and on the website | Only on the website |
|---|---|---|
| Employee | A new expense, a per diem, an answer to the manager, search in own expenses | A new password, all own data in one file |
| Manager | Approve, reject, ask, the sums of the team for a month | Search and filters in the queue, the sum of the year |
| Accountant | Pay through the bank, send back to fix, the sums of a month | PDF, CSV, XML and SEPA files, all expenses, sellers, projects |
| Administrator | People, their rights, the audit log | Company details, a list of people from Excel |

The app only leaves out what is not yours. The server is the one that refuses, and it answers both programs the same.

## 11. The pages and their forms

The website has 23 pages. Each has a number, one job, and belongs to a role; the menu shows only what the person may open.

![A map of the pages by role: what everybody has, and the pages of the employee, the manager, the accountant and the administrator; a small phone marks those that are in the app too](diagrams/pages.svg)

The pages marked with a small phone are in the app too. It is the same work on a narrow screen: cards in place of tables, and the main button at the bottom, under the thumb.

![Three screens of the app: the home page, a receipt that has filled in the form, and a warning about VAT](screenshots/v3/phones.webp)

The five pages below are the ones people spend their time on. The numbers on a picture are the numbers in the table under it.

### New expense (P6)

The receipt stays next to the form, so nobody types from memory.

![The form of a new expense with numbers from 1 to 17](screenshots/v3/pages/new.webp)

| No. | Label | Kind | What it is for |
|---|---|---|---|
| 1 | Purchase, Per diem | Switch | A purchase has a document, a trip is calculated |
| 2 | – | Picture | The document; a click opens it whole |
| 3 | Remove | Button | Takes the file away while the expense is not submitted |
| 4 | Add another file | File field | JPG, PNG or PDF, up to 5 MB each, at most 5 files |
| 5 | Vendor | List | Chosen from the list, or added by its VAT number |
| 6 | Date | Date | Not later than today |
| 7 | Amount incl. VAT | Number | The total on the receipt |
| 8 | Document type | List | Till receipt, VAT invoice and others |
| 9 | Document no. | Text | Duplicates are found by it |
| 10 | VAT rate | List | 21, 12, 5 or 0 % |
| 11 | VAT amount | Number | Left empty, it is calculated |
| 12 | €2.22 of VAT will not come back | Message | Says why, and gives the company details for an invoice |
| 13 | Category | List | Meals, transport, equipment and others |
| 14 | Project | List | Whose budget it comes from |
| 15 | Description | Text | For what and why |
| 16 | Paid with the company's bank card | Tick box | Then nothing is paid back to the employee |
| 17 | Submit | Button | Checks the fields and sends it to the manager |

### Approvals (P10)

The queue, the document and the decision are on one page, so a manager goes through the queue without leaving it.

![The page of approvals with numbers from 1 to 12](screenshots/v3/pages/approvals.webp)

| No. | Label | Kind | What it is for |
|---|---|---|---|
| 1 | Search | Text | By number, employee, vendor or project |
| 2 | Employee | List | Expenses of one person |
| 3 | Sort by | List | By date or by amount |
| 4 | Only with warnings | Tick box | Leaves only what is worth a look |
| 5 | 13 expenses | Tick box | Ticks everything that has no warning |
| 6 | Vendor, amount, warning | Row of the queue | Opens the expense on the right |
| 7 | – | Picture | The document; a click opens it whole |
| 8 | Employee, Vendor, Date … | Details | Everything the employee has written |
| 9 | Comment | Text | Needed when you ask or reject |
| 10 | Reject | Button | Back to the employee, with the reason |
| 11 | Ask | Button | A question that rejects nothing |
| 12 | Approve | Button | Passes the expense on to accounting |

### Payments (P12)

What is ticked on the left is written on the order on the right, and that is exactly what goes to the bank.

![The page of payments with numbers from 1 to 9](screenshots/v3/pages/payments.webp)

| No. | Label | Kind | What it is for |
|---|---|---|---|
| 1 | Search | Text | By number, employee, IBAN or vendor |
| 2 | Employee | List | Expenses of one person |
| 3 | Sort by | List | Whoever waits longest comes first |
| 4 | Only with warnings | Tick box | Leaves only what is worth a look |
| 5 | 22 expenses | Tick box | Ticks everything on the page |
| 6 | Name, IBAN, number, amount | Ticked expense | Goes into the order |
| 7 | Payment order | Slip | Who gets how much; two expenses of one person are one line |
| 8 | Pay €196.95 | Button | Saves the order and opens the bank |
| 9 | File for the bank | Button | The same order as a SEPA file |

### Monthly report (P14)

![The report of a month with numbers from 1 to 7](screenshots/v3/pages/monthly.webp)

| No. | Label | Kind | What it is for |
|---|---|---|---|
| 1 | 2026, 2025 | Year | Goes to the year before |
| 2 | Jan … Dec | Row of months | The sum of each month; a click opens it |
| 3 | December 2026 | Slip | Sums by category, VAT and the total |
| 4 | PDF, CSV, XML | Buttons | To print, for Excel, for the accounting program |
| 5 | By person | Table | What each person and each department has spent |
| 6 | VAT that did not come back | Table | At which vendor and why |
| 7 | Expenses | Table | Every expense of the month with its VAT |

### People (P18)

![The list of people with numbers from 1 to 5](screenshots/v3/pages/people.webp)

| No. | Label | Kind | What it is for |
|---|---|---|---|
| 1 | Search | Text | By name, email, department or position |
| 2 | Show | List | Everybody, only active or only inactive people |
| 3 | New employee | Button | Opens an empty form of a person |
| 4 | Name and surname, Position … | Table | A click on a name opens the person |
| 5 | Rights | Column | Employee, manager, accountant or administrator |

## 12. Where it runs

![Where each part runs: the computer and the phone of a user, and Caddy, nginx, the API and the database in Docker on the computer of the company](diagrams/deployment.svg)

This is the system in a company. While trying it out, the bank and the accounts are test programs in the same Docker. On the internet Caddy stands in front of nginx and
looks after the certificate.

| | Started by | What is different |
|---|---|---|
| To try it | `start.ps1`, `start.sh` | Sample data, the test bank and the test accounts; only this computer can reach it |
| For a company | `start.ps1 -Company` | Empty: a guide asks for the company and its people. A database of its own, without the bank and the accounts for testing |
| On the internet | [`deploy/`](../deploy/README.md) | Caddy in front with a certificate, backups, and nothing that belongs to testing |
| The demonstration | A link, or *Try it with a made-up company* in the app | No computer at all: the same server runs inside the visitor's browser or phone, with the database in memory. Everybody has a company of their own, and it is gone after a refresh |

The database and the receipts are in Docker volumes, outside the containers, so a new version does not touch them. The database is changed by EF Core migrations when the
API starts. The browser talks to one address only: nginx gives the website and passes `/api` on, so there are no rules for foreign origins (CORS) to get wrong.

In the demonstration the browser itself takes the place of nginx (`service-worker.ts`): it passes `/api` requests to the server running in the same page and gives
files, such as the film, as they are.

## 13. Why it was done this way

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

## 14. Security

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

## 15. How fast it is

Measured on one laptop, on the system started with Docker. The lines about the website are the middle of five runs, the line about the server of sixty.

| What | Result |
|---|---|
| An answer of the server | 5–9 ms, 95 of 100 within 11 ms |
| A list, with 10,000 expenses in the database | 0.5 s or less |
| The slowest thing: a PDF of a month with 6,000 expenses | about 2.5 s |
| Website on a computer: content on the screen | 0.2 s, the second time 0.1 s |
| Website on a slow phone with slow 4G: something to look at | 1.2 s |
| The same phone: the whole home page, first time and second time | 3.2 s and 0.9 s |
| What is downloaded, first time and second time | about 500 KB and 9 KB |
| How much a page jumps while it loads (CLS; good is under 0.1) | 0.00 |

What made the difference: the bar of the page is in the HTML and shows before any JavaScript arrives, each page brings only its own code, and the lists of the home page are asked for
together with the numbers and not after them.

## 16. Limits and risks

- One server. Live updates and the one-minute codes are kept in its memory.
- Lithuanian rules only: VAT, per diems and the limits for till receipts are written for Lithuania.
- One currency, the euro.
- Not tried with a real bank, a real Microsoft or Google company, or an iPhone.

## 17. Words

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
