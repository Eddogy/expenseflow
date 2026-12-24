-- ExpenseFlow: example queries. SELECT, INSERT, UPDATE, DELETE and JOINs of several tables.
-- Enums are numbers in the database:
--   Status: 0 Submitted, 1 Approved, 2 Rejected, 3 Paid
--   Category: 0 Fuel, 1 Meals, 2 Transport, 3 Accommodation, 4 Equipment and supplies, 5 Other, 6 Client entertainment, 7 Communications, 8 Per diem
--   DocumentType: 0 Till receipt, 1 VAT invoice, 2 Invoice without VAT, 3 Other
-- The sample data is moved so that it ends 3 days before today, so the dates here are counted from today too.
-- The Ids match db/seed_data.json. Time in the database is UTC.
USE ExpenseFlow3; -- LocalDB (in Docker: ExpenseFlowDb)
GO

-- 1. The six main tables and the number of their records
SELECT N'Employees' AS TableName, COUNT(*) AS Records FROM Employees
UNION ALL SELECT N'Vendors',   COUNT(*) FROM Vendors
UNION ALL SELECT N'Projects',  COUNT(*) FROM Projects
UNION ALL SELECT N'Expenses',  COUNT(*) FROM Expenses
UNION ALL SELECT N'Receipts',  COUNT(*) FROM Receipts
UNION ALL SELECT N'Approvals', COUNT(*) FROM Approvals;

-- 2. Relations (foreign keys): which table points to which
SELECT OBJECT_NAME(fk.parent_object_id) AS FromTable, c.name AS ColumnName, OBJECT_NAME(fk.referenced_object_id) AS ToTable
FROM sys.foreign_keys fk
JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
WHERE OBJECT_NAME(fk.parent_object_id) IN (N'Expenses', N'Receipts', N'Approvals', N'Employees', N'Projects')
ORDER BY FromTable;

-- 3. "All expenses": four tables joined
SELECT e.Id, e.ExpenseDate, emp.FirstName + N' ' + emp.LastName AS Employee, emp.Department,
       v.Name AS Vendor, p.Code AS Project, e.Amount, e.VatAmount,
       CASE e.Status WHEN 0 THEN N'Submitted' WHEN 1 THEN N'Approved' WHEN 2 THEN N'Rejected' WHEN 3 THEN N'Paid' END AS Status
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
JOIN Vendors   v   ON v.Id   = e.VendorId
JOIN Projects  p   ON p.Id   = e.ProjectId
ORDER BY e.ExpenseDate DESC;

-- 4. One expense with its documents and the history of decisions. LEFT JOIN, because it may have neither.
--    No. 69 was rejected, corrected and submitted again.
SELECT e.Id, e.Description, r.FileName, a.DecidedAt, ap.FirstName + N' ' + ap.LastName AS DecidedBy,
       CASE a.Decision WHEN 0 THEN N'Approved' WHEN 1 THEN N'Rejected' END AS Decision, a.Comment
FROM Expenses e
LEFT JOIN Receipts  r  ON r.ExpenseId = e.Id
LEFT JOIN Approvals a  ON a.ExpenseId = e.Id
LEFT JOIN Employees ap ON ap.Id = a.ApproverId
WHERE e.Id = 69;

-- 5. Possible duplicates: the same vendor, date and amount, whoever submitted it (e.g. no. 66 and 67)
SELECT VendorId, ExpenseDate, Amount, COUNT(*) AS HowMany, STRING_AGG(CAST(Id AS nvarchar(10)), N', ') AS Expenses
FROM Expenses
GROUP BY VendorId, ExpenseDate, Amount
HAVING COUNT(*) > 1;

-- 6. The approval queue of one manager (Eglė, Id 2): submitted expenses of the people who work for her
SELECT e.Id, emp.FirstName + N' ' + emp.LastName AS Employee, e.Amount, e.ExpenseDate
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
WHERE e.Status = 0 AND emp.ManagerId = 2
ORDER BY e.ExpenseDate;

-- 7. Budgets: approved and paid expenses of every project against its limit
SELECT p.Code, p.BudgetLimit, ISNULL(SUM(e.Amount), 0) AS Used, p.BudgetLimit - ISNULL(SUM(e.Amount), 0) AS Remaining
FROM Projects p
LEFT JOIN Expenses e ON e.ProjectId = p.Id AND e.Status IN (1, 3)
GROUP BY p.Code, p.BudgetLimit
ORDER BY Remaining;

-- 8. This month by department: approved and paid expenses
SELECT emp.Department, COUNT(*) AS Expenses, SUM(e.Amount) AS Amount, SUM(e.VatAmount) AS Vat
FROM Expenses e
JOIN Employees emp ON emp.Id = e.EmployeeId
WHERE e.Status IN (1, 3)
  AND e.ExpenseDate >= DATEFROMPARTS(YEAR(GETDATE()), MONTH(GETDATE()), 1)
GROUP BY emp.Department;
GO

-- 9. INSERT → SELECT → UPDATE → DELETE of one new expense (one batch without GO, so that @NewId stays known).
--    In the program only the API does this, because it also checks the rules; here it is only an example of SQL.
DECLARE @NewId int;

-- Paulius (Id 7) adds yesterday's receipt: €12.40 with 21% VAT
INSERT INTO Expenses (EmployeeId, VendorId, ProjectId, ExpenseDate, Amount, VatRate, VatAmount, Category, DocumentType,
                      Description, ReceiptNumber, Status, CreatedAt)
VALUES (7, 8, 2, CAST(DATEADD(day, -1, GETDATE()) AS date), 12.40, 21, 2.15, 1, 0,
        N'Coffee with a client', '191/777', 0, SYSUTCDATETIME());
SET @NewId = SCOPE_IDENTITY();

SELECT Id, ExpenseDate, Amount, VatAmount, Description, Status FROM Expenses WHERE Id = @NewId;

-- The author corrects the description while the expense is still "Submitted"
UPDATE Expenses SET Description = N'Coffee with a client, contract renewal', UpdatedAt = SYSUTCDATETIME()
WHERE Id = @NewId AND Status = 0;

-- The author deletes it: only "Submitted" or "Rejected" expenses can be deleted
DELETE FROM Expenses WHERE Id = @NewId AND Status IN (0, 2);
GO
