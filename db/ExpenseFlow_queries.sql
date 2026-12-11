-- ExpenseFlow – demonstracinės užklausos: SELECT / INSERT / UPDATE / DELETE ir JOIN per kelias lenteles.
-- Išvardijimai DB'je – skaičiai:
--   Status: 0 Pateikta, 1 Patvirtinta, 2 Atmesta, 3 Apmokėta;  Category: 0 Degalai, 1 Maitinimas, 2 Transportas,
--   3 Apgyvendinimas, 4 Įranga ir biuro prekės, 5 Kita, 6 Reprezentacija, 7 Ryšiai;  DocumentType: 0 Kasos kvitas, 1 PVM sąskaita faktūra, 2 Sąskaita faktūra, 3 Kitas.
-- Seederis datas perstumia iki „šiandien – 3 d.“, todėl datos skaičiuojamos nuo šiandienos.
-- Id sutampa su db/seed_data.json. Laikas DB'je – UTC.
USE ExpenseFlow; -- LocalDB (Docker – ExpenseFlowDb)
GO

-- 0. Šešios pagrindinės lentelės ir jų įrašų skaičius
SELECT N'Employees (darbuotojai)' AS Lentele, COUNT(*) AS Irasu FROM Employees
UNION ALL SELECT N'Vendors (pardavėjai)',   COUNT(*) FROM Vendors
UNION ALL SELECT N'Projects (projektai)',   COUNT(*) FROM Projects
UNION ALL SELECT N'Expenses (išlaidos)',    COUNT(*) FROM Expenses
UNION ALL SELECT N'Receipts (dokumentai)',  COUNT(*) FROM Receipts
UNION ALL SELECT N'Approvals (tvirtinimai)', COUNT(*) FROM Approvals;

-- 0b. Ryšiai tarp lentelių (išoriniai raktai): kuri lentelė į kurią rodo
SELECT OBJECT_NAME(fk.parent_object_id) AS IsLenteles, c.name AS Laukas, OBJECT_NAME(fk.referenced_object_id) AS ILentele
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
WHERE OBJECT_NAME(fk.parent_object_id) IN (N'Expenses', N'Receipts', N'Approvals', N'Employees', N'Projects')
ORDER BY IsLenteles;

-- 1. JOIN per 4 lenteles (P11 „Visos išlaidos“): Expenses + Employees + Vendors + Projects
SELECT e.Id, e.ExpenseDate, emp.FirstName + N' ' + emp.LastName AS Darbuotojas, emp.Department AS Skyrius,
       v.Name AS Pardavejas, p.Code AS Projektas, e.Amount AS Suma, e.VatAmount AS PVM,
       CASE e.Status WHEN 0 THEN N'Pateikta' WHEN 1 THEN N'Patvirtinta' WHEN 2 THEN N'Atmesta' WHEN 3 THEN N'Apmokėta' END AS Busena
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
JOIN Vendors   v   ON v.Id   = e.VendorId
JOIN Projects  p   ON p.Id   = e.ProjectId
ORDER BY e.ExpenseDate DESC;

-- 2. Išlaida su čekiais ir tvirtinimo istorija (4 lentelės): Nr. 69 – atmesta, pataisyta ir vėl pateikta (R1)
SELECT e.Id, e.Description, r.FileName AS Cekis, a.DecidedAt, ap.FirstName + N' ' + ap.LastName AS Sprende,
       CASE a.Decision WHEN 0 THEN N'Patvirtinta' WHEN 1 THEN N'Atmesta' END AS Sprendimas, a.Comment
FROM Expenses e
LEFT JOIN Receipts  r  ON r.ExpenseId = e.Id
LEFT JOIN Approvals a  ON a.ExpenseId = e.Id
LEFT JOIN Employees ap ON ap.Id = a.ApproverId
WHERE e.Id = 69;

-- 3. Galimi dublikatai (R5c): tas pats pardavėjas, data ir suma skirtingų darbuotojų išlaidose (pvz., Nr. 66 ir 67)
SELECT VendorId, ExpenseDate, Amount, COUNT(*) AS Kiek, STRING_AGG(CAST(Id AS nvarchar(10)), N', ') AS Islaidos
FROM Expenses
GROUP BY VendorId, ExpenseDate, Amount
HAVING COUNT(*) > 1;

-- 4. Vadovės Eglės (Id 2) tvirtinimo eilė (R2): tik tiesioginių pavaldinių pateiktos išlaidos
SELECT e.Id, emp.FirstName + N' ' + emp.LastName AS Darbuotojas, e.Amount, e.ExpenseDate
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
WHERE e.Status = 0 AND emp.ManagerId = 2
ORDER BY e.ExpenseDate;

-- 5. Projektų biudžetas (R6): patvirtintų ir apmokėtų išlaidų suma, palyginta su limitu (GROUP BY)
SELECT p.Code, p.BudgetLimit, ISNULL(SUM(e.Amount), 0) AS Panaudota, p.BudgetLimit - ISNULL(SUM(e.Amount), 0) AS Liko
FROM Projects p
LEFT JOIN Expenses e ON e.ProjectId = p.Id AND e.Status IN (1, 3)
GROUP BY p.Code, p.BudgetLimit
ORDER BY Liko;

-- 6. Mėnesio suvestinė pagal skyrius (P15): šio mėnesio patvirtintos ir apmokėtos išlaidos
SELECT emp.Department AS Skyrius, COUNT(*) AS Kiekis, SUM(e.Amount) AS Suma, SUM(e.VatAmount) AS PVM
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
WHERE e.Status IN (1, 3)
  AND e.ExpenseDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
GROUP BY emp.Department;
GO

-- 7–10. INSERT → UPDATE → DELETE su ta pačia nauja išlaida (vienas paketas be GO, kad @NewId galiotų).
-- Programoje tai daro API (taisyklės tikrinamos servise); čia – tik SQL demonstracija.
DECLARE @NewId int;

-- 7. INSERT – Paulius (Id 7) registruoja išlaidą: 12,40 € su 21 % PVM, kasos kvitas (data – vakar, R8)
INSERT INTO Expenses (EmployeeId, VendorId, ProjectId, ExpenseDate, Amount, VatRate, VatAmount, Category, DocumentType,
                      Description, ReceiptNumber, Status, CreatedAt)
VALUES (7, 8, 2, CAST(DATEADD(day, -1, GETDATE()) AS date), 12.40, 21, 2.15, 1, 0,
        N'Kava su klientu', 'CK-2026-7777', 0, SYSUTCDATETIME());
SET @NewId = SCOPE_IDENTITY();

-- 8. SELECT – ką tik įrašyta išlaida
SELECT Id, ExpenseDate, Amount, VatAmount, Description, Status FROM Expenses WHERE Id = @NewId;

-- 9. UPDATE – autorius pataiso aprašymą, kol išlaida dar „Pateikta“ (R1); UpdatedAt – UTC
UPDATE Expenses SET Description = N'Kava su klientu UAB „Baltijos medis“', UpdatedAt = SYSUTCDATETIME()
WHERE Id = @NewId AND Status = 0;

-- 10. DELETE – autorius ištrina savo nepatvirtintą išlaidą (R1, R19: patvirtintų trinti negalima)
DELETE FROM Expenses WHERE Id = @NewId AND Status IN (0, 2);
GO
