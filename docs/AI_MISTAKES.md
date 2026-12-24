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
| Sample receipts looked drawn | My review | They look like photos taken with a phone and carry one stamp, "PAVYZDYS" (sample) |
| The stamp on a PDF stretched over half of the page | Looking at it; the tests did not show it | The frame follows the text |
| Office supplies were "bought" on a Sunday, because dates were moved by any number of days | Looking at the data | Dates move by whole weeks only |
| Icons in phone lists were out of place in the finished website, though not during development: the build tool rewrote the styles for old browsers and changed which rule wins | I asked to check old browsers, so the finished build was opened | Styles have their own list of browsers, and the finished build is what gets checked |
| Safari 15 did not show the sign-in card, and the approvals page broke in Firefox from 2022 | Opening the site in the browser engines of 2022 | The page was fixed, and newer functions are now an error in the build |
| Fixing low windows, a hidden menu pushed the whole page down | Looking at screenshots; the automatic check did not show it | The rule works only where the menu is a bar at the top |
| The demonstration without a server stopped building: a new part was added to the server and the tool that draws receipts did not know about it | Building the demonstration again before finishing, not only testing the server | The tool registers the same parts as the server; CI builds the demonstration for every pull request |
