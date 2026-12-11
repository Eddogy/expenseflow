-- ExpenseFlow – pradinė DB schema (MS SQL Server) peržiūrai per SSMS; programa DB kuria EF Core migracijomis.
-- Neįtraukta: Identity lentelės (AspNetUsers, AspNetRoles ir kt.) ir vėlesni laukai bei lentelės (VatRate, DocumentType,
-- Participants, PaidById, UpdatedAt, RowVersion, Receipts.StoredName ir Sha256, AuditLogs, RefreshTokens).
-- Galutinė schema: dotnet ef migrations script --idempotent -o db/ExpenseFlow_schema.sql

IF DB_ID(N'ExpenseFlowDb') IS NULL CREATE DATABASE ExpenseFlowDb;
GO
USE ExpenseFlowDb;
GO

CREATE TABLE Employees (
    Id              INT IDENTITY(1,1) PRIMARY KEY,
    FirstName       NVARCHAR(50)  NOT NULL,
    LastName        NVARCHAR(50)  NOT NULL,
    Email           NVARCHAR(100) NOT NULL UNIQUE,
    Phone           NVARCHAR(20)  NOT NULL,
    Position        NVARCHAR(60)  NOT NULL,
    Department      NVARCHAR(60)  NOT NULL,
    Iban            NVARCHAR(34)  NOT NULL,
    HireDate        DATE          NOT NULL,
    IsActive        BIT           NOT NULL DEFAULT 1,
    ManagerId       INT           NULL,
    IdentityUserId  NVARCHAR(450) NULL,
    CONSTRAINT FK_Employees_Manager FOREIGN KEY (ManagerId) REFERENCES Employees(Id)
);

CREATE TABLE Vendors (
    Id          INT IDENTITY(1,1) PRIMARY KEY,
    Name        NVARCHAR(100) NOT NULL,
    VatCode     NVARCHAR(14)  NOT NULL,   -- ^LT\d{9}(\d{3})?$
    CompanyCode NVARCHAR(9)   NOT NULL,   -- ^\d{9}$
    City        NVARCHAR(50)  NOT NULL,
    Category    INT           NOT NULL,   -- 0 Degalai, 1 Maitinimas, 2 Transportas, 3 Apgyvendinimas, 4 Įranga ir biuro prekės, 5 Kita, 6 Reprezentacija, 7 Ryšiai
    IsActive    BIT           NOT NULL DEFAULT 1
);

CREATE TABLE Projects (
    Id          INT IDENTITY(1,1) PRIMARY KEY,
    Code        NVARCHAR(20)  NOT NULL UNIQUE,
    Name        NVARCHAR(120) NOT NULL,
    ClientName  NVARCHAR(100) NOT NULL,
    BudgetLimit DECIMAL(18,2) NOT NULL,
    StartDate   DATE          NOT NULL,
    EndDate     DATE          NULL,
    IsActive    BIT           NOT NULL DEFAULT 1,
    ManagerId   INT           NOT NULL,
    CONSTRAINT FK_Projects_Manager FOREIGN KEY (ManagerId) REFERENCES Employees(Id)
);

CREATE TABLE Expenses (
    Id               INT IDENTITY(1,1) PRIMARY KEY,
    EmployeeId       INT           NOT NULL,
    VendorId         INT           NOT NULL,
    ProjectId        INT           NOT NULL,
    ExpenseDate      DATE          NOT NULL,
    Amount           DECIMAL(18,2) NOT NULL,
    VatAmount        DECIMAL(18,2) NOT NULL,
    Category         INT           NOT NULL,   -- kaip Vendors.Category
    Description      NVARCHAR(300) NOT NULL,
    ReceiptNumber    NVARCHAR(30)  NOT NULL,   -- ^[A-Z0-9\-\/]{3,30}$
    Status           INT           NOT NULL,   -- 0 Pateikta, 1 Patvirtinta, 2 Atmesta, 3 Apmokėta
    CreatedAt        DATETIME2     NOT NULL,
    PaidAt           DATETIME2     NULL,
    PaymentReference NVARCHAR(50)  NULL,
    CONSTRAINT FK_Expenses_Employee FOREIGN KEY (EmployeeId) REFERENCES Employees(Id),
    CONSTRAINT FK_Expenses_Vendor   FOREIGN KEY (VendorId)   REFERENCES Vendors(Id),
    CONSTRAINT FK_Expenses_Project  FOREIGN KEY (ProjectId)  REFERENCES Projects(Id)
);
CREATE INDEX IX_Expenses_Duplicate ON Expenses (VendorId, ExpenseDate, Amount);

CREATE TABLE Receipts (
    Id                INT IDENTITY(1,1) PRIMARY KEY,
    ExpenseId         INT           NOT NULL,
    FileName          NVARCHAR(200) NOT NULL,
    FilePath          NVARCHAR(300) NOT NULL,
    ContentType       NVARCHAR(50)  NOT NULL,
    FileSize          BIGINT        NOT NULL,
    UploadedAt        DATETIME2     NOT NULL,
    RecognizedAmount  DECIMAL(18,2) NULL,
    RecognizedDate    DATE          NULL,
    RecognizedVendor  NVARCHAR(100) NULL,
    RecognitionStatus INT           NOT NULL DEFAULT 0,  -- 0 Neapdorota, 1 Atpažinta, 2 Nepavyko
    CONSTRAINT FK_Receipts_Expense FOREIGN KEY (ExpenseId) REFERENCES Expenses(Id) ON DELETE CASCADE
);

CREATE TABLE Approvals (
    Id         INT IDENTITY(1,1) PRIMARY KEY,
    ExpenseId  INT           NOT NULL,
    ApproverId INT           NOT NULL,
    Decision   INT           NOT NULL,   -- 0 Patvirtinta, 1 Atmesta
    Comment    NVARCHAR(300) NOT NULL,
    DecidedAt  DATETIME2     NOT NULL,
    CONSTRAINT FK_Approvals_Expense  FOREIGN KEY (ExpenseId)  REFERENCES Expenses(Id) ON DELETE CASCADE,
    CONSTRAINT FK_Approvals_Approver FOREIGN KEY (ApproverId) REFERENCES Employees(Id)
);
GO
