# What AI got wrong while version 3 was being built

[Lietuviškai](DI_KLAIDOS.md)

AI wrote most of the code of this project, so it matters that its work was checked. Each line is something it did badly, how that came out, and what changed.

| What was wrong | How it was found | What changed |
|---|---|---|
| **Money could be paid twice.** 2.0 sent the payment to the bank and only then saved it. After a broken connection the expense stayed "not paid" and could be paid again | Reading the payment code before version 3 | The order is saved before it is sent and has its own number; the bank pays one number once |
| Two accountants pressed *Pay* together, and one shared expense stopped the whole batch | A new test with six requests at the same moment | Only the shared line is refused, the others are paid |
| A photo of a receipt kept the place where it was taken, the time and the phone | Security review | Hidden data is removed when the file arrives, the picture itself is not touched; there is a test with files broken on purpose |
| A new manager could not be given rights: the account needed subordinates, and the employee form needed a manager's rights | Trying to create a manager in the browser | The right is given first, subordinates after it |
| A person who is both a manager and an accountant did not see approvals | Reading how the menu chooses a role | The menu looks at all rights; there is a browser test |
| The database listed 70 receipts and not one file existed | Reading the sample data code | The files are drawn when the program starts; there is a test |
| Sample data had names of real companies with made-up codes and projects | I noticed one of them | Every company is made up, the names were checked in the state register, and the codes are wrong on purpose |
| Sample receipts looked drawn | My review | They look like photos taken with a phone, and a hotel, an airline and a shop each send their own kind of invoice. The companies are made up, and their codes cannot belong to real ones |
| A train ticket had the code of an airport on the way back | Looking at it; the tests did not show it | Only flights have codes |
| Office supplies were "bought" on a Sunday, because dates were moved by any number of days | Looking at the data | Dates move by whole weeks only |
| Icons in phone lists were out of place in the finished website, though not during development: the build tool rewrote the styles for old browsers and changed which rule wins | I asked to check old browsers, so the finished build was opened | Styles have their own list of browsers, and the finished build is what gets checked |
| Safari 15 did not show the sign-in card, and the approvals page broke in Firefox from 2022 | Opening the site in the browser engines of 2022 | The page was fixed, and newer functions are now an error in the build |
| Fixing low windows, a hidden menu pushed the whole page down | Looking at screenshots; the automatic check did not show it | The rule works only where the menu is a bar at the top |
| The demonstration without a server stopped building: a new part was added to the server and the tool that draws receipts did not know about it | Building the demonstration again before finishing, not only testing the server | The tool registers the same parts as the server; CI builds the demonstration for every pull request |
| A manager who had only asked a question about an expense could be deleted, and the question would vanish from the history | Reading the code left from 2.0 | Whoever asked can only be deactivated; there is a test |
| On a bad line the app waited for ever while signing in: the time limit did not cover every request | Reading the code of the app | One time limit for every request, with a test |
| The days of the week in the calendar stayed Lithuanian on the English website | Clicking every part of the pages in both languages | The names of the days follow the language |
| For a cheap purchase the app offered 21.00: the largest number on the receipt was the VAT rate. It was wrong for 12 of 40 clear receipts | An experiment with 240 photos of receipts in a phone; the tests did not show it, because in them the only receipt with "21,00%" on it cost more than €21 | Percentages are no longer taken for an amount, and the amount is checked against its VAT; in a blurred photo it is left empty |
| On a laptop with enlarged Windows text the sign-in page did not fit and the *Approve* button was cut off: a wide window had always been checked with a tall one | I showed my own Firefox window | A window of 1311×668 is part of the check; the sign-in and the buttons of a decision fit the first screen |
| The message "Expense approved" covered the *Approve all* button | Walking the whole path in a low window and looking at the pictures | The message appears above the bar |
| In the window of the bank the language buttons "LT" and "EN" had another name for a screen reader than the one on the screen | A browser test that checks accessibility | The name begins with what can be seen |
| The final app still had the test address `localhost` inside: the build tool did not notice that the address had changed and took the old code. The made-up company did not start in the phone | Installing the finished app on a clean emulator before publishing; every test had passed | The code is always built anew, and the script checks at the end which address is inside |
| The link to the film opened the program instead, for everybody who had been on the site before: the demonstration answered every address itself | I pressed the link on the published site; it had been checked only in clean browsers | A file is opened as a file, also in a browser that still has the old copy; there is a test |
| After choosing another person the page said "not found": the program returned to an address that this person does not have | I chose the accountant on the published site | The program first asks whether this person may see the page; there is a test for every role |
