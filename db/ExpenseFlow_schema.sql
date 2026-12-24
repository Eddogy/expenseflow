-- ExpenseFlow: the database schema (SQL Server), for reading. The program creates the database itself with EF Core migrations.
-- Generated from the code, do not edit by hand. To make it again:
--   dotnet ef dbcontext script --project src/ExpenseFlow.Infrastructure --startup-project src/ExpenseFlow.Api -o db/ExpenseFlow_schema.sql
-- Enums are numbers: see the list at the top of ExpenseFlow_queries.sql. AspNet* tables belong to ASP.NET Core Identity.

CREATE TABLE [AspNetRoles] (
    [Id] nvarchar(450) NOT NULL,
    [Name] nvarchar(256) NULL,
    [NormalizedName] nvarchar(256) NULL,
    [ConcurrencyStamp] nvarchar(max) NULL,
    CONSTRAINT [PK_AspNetRoles] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [AspNetUsers] (
    [Id] nvarchar(450) NOT NULL,
    [UserName] nvarchar(256) NULL,
    [NormalizedUserName] nvarchar(256) NULL,
    [Email] nvarchar(256) NULL,
    [NormalizedEmail] nvarchar(256) NULL,
    [EmailConfirmed] bit NOT NULL,
    [PasswordHash] nvarchar(max) NULL,
    [SecurityStamp] nvarchar(max) NULL,
    [ConcurrencyStamp] nvarchar(max) NULL,
    [PhoneNumber] nvarchar(max) NULL,
    [PhoneNumberConfirmed] bit NOT NULL,
    [TwoFactorEnabled] bit NOT NULL,
    [LockoutEnd] datetimeoffset NULL,
    [LockoutEnabled] bit NOT NULL,
    [AccessFailedCount] int NOT NULL,
    CONSTRAINT [PK_AspNetUsers] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [AuditLogs] (
    [Id] bigint NOT NULL IDENTITY,
    [OccurredAt] datetime2 NOT NULL,
    [UserId] nvarchar(450) NULL,
    [Action] nvarchar(50) NOT NULL,
    [EntityType] nvarchar(50) NOT NULL,
    [EntityId] nvarchar(50) NOT NULL,
    [Details] nvarchar(1000) NULL,
    [DetailsArgs] nvarchar(1000) NULL,
    CONSTRAINT [PK_AuditLogs] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [Company] (
    [Id] int NOT NULL,
    [Name] nvarchar(100) NOT NULL,
    [Code] nvarchar(20) NOT NULL,
    [VatCode] nvarchar(14) NOT NULL,
    [Address] nvarchar(150) NOT NULL,
    [Iban] nvarchar(34) NOT NULL,
    [Bic] nvarchar(11) NOT NULL,
    [EmailDomain] nvarchar(100) NOT NULL,
    [PerDiemBasis] int NOT NULL,
    [PerDiemPercent] int NOT NULL,
    [RowVersion] rowversion NOT NULL,
    CONSTRAINT [PK_Company] PRIMARY KEY ([Id]),
    CONSTRAINT [CK_Company_OnlyOne] CHECK ([Id] = 1)
);
GO


CREATE TABLE [Vendors] (
    [Id] int NOT NULL IDENTITY,
    [Name] nvarchar(100) NOT NULL,
    [VatCode] nvarchar(14) NOT NULL,
    [VatRegistered] bit NULL,
    [VatCheckedAt] datetime2 NULL,
    [CompanyCode] nvarchar(20) NOT NULL,
    [City] nvarchar(50) NOT NULL,
    [Category] int NOT NULL,
    [IsActive] bit NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    CONSTRAINT [PK_Vendors] PRIMARY KEY ([Id])
);
GO


CREATE TABLE [AspNetRoleClaims] (
    [Id] int NOT NULL IDENTITY,
    [RoleId] nvarchar(450) NOT NULL,
    [ClaimType] nvarchar(max) NULL,
    [ClaimValue] nvarchar(max) NULL,
    CONSTRAINT [PK_AspNetRoleClaims] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_AspNetRoleClaims_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [AspNetUserClaims] (
    [Id] int NOT NULL IDENTITY,
    [UserId] nvarchar(450) NOT NULL,
    [ClaimType] nvarchar(max) NULL,
    [ClaimValue] nvarchar(max) NULL,
    CONSTRAINT [PK_AspNetUserClaims] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_AspNetUserClaims_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [AspNetUserLogins] (
    [LoginProvider] nvarchar(450) NOT NULL,
    [ProviderKey] nvarchar(450) NOT NULL,
    [ProviderDisplayName] nvarchar(max) NULL,
    [UserId] nvarchar(450) NOT NULL,
    CONSTRAINT [PK_AspNetUserLogins] PRIMARY KEY ([LoginProvider], [ProviderKey]),
    CONSTRAINT [FK_AspNetUserLogins_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [AspNetUserRoles] (
    [UserId] nvarchar(450) NOT NULL,
    [RoleId] nvarchar(450) NOT NULL,
    CONSTRAINT [PK_AspNetUserRoles] PRIMARY KEY ([UserId], [RoleId]),
    CONSTRAINT [FK_AspNetUserRoles_AspNetRoles_RoleId] FOREIGN KEY ([RoleId]) REFERENCES [AspNetRoles] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_AspNetUserRoles_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [AspNetUserTokens] (
    [UserId] nvarchar(450) NOT NULL,
    [LoginProvider] nvarchar(450) NOT NULL,
    [Name] nvarchar(450) NOT NULL,
    [Value] nvarchar(max) NULL,
    CONSTRAINT [PK_AspNetUserTokens] PRIMARY KEY ([UserId], [LoginProvider], [Name]),
    CONSTRAINT [FK_AspNetUserTokens_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [Employees] (
    [Id] int NOT NULL IDENTITY,
    [FirstName] nvarchar(50) NOT NULL,
    [LastName] nvarchar(50) NOT NULL,
    [Email] nvarchar(100) NOT NULL,
    [Phone] nvarchar(20) NOT NULL,
    [Position] nvarchar(60) NOT NULL,
    [Department] nvarchar(60) NOT NULL,
    [Iban] nvarchar(34) NOT NULL,
    [HireDate] date NULL,
    [IsActive] bit NOT NULL,
    [ManagerId] int NULL,
    [IdentityUserId] nvarchar(450) NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    CONSTRAINT [PK_Employees] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Employees_AspNetUsers_IdentityUserId] FOREIGN KEY ([IdentityUserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE SET NULL,
    CONSTRAINT [FK_Employees_Employees_ManagerId] FOREIGN KEY ([ManagerId]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [RefreshTokens] (
    [Id] int NOT NULL IDENTITY,
    [UserId] nvarchar(450) NOT NULL,
    [TokenHash] char(64) NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [ExpiresAt] datetime2 NOT NULL,
    [RevokedAt] datetime2 NULL,
    [ReplacedByHash] char(64) NULL,
    CONSTRAINT [PK_RefreshTokens] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_RefreshTokens_AspNetUsers_UserId] FOREIGN KEY ([UserId]) REFERENCES [AspNetUsers] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [PaymentOrders] (
    [Id] int NOT NULL IDENTITY,
    [Number] varchar(24) NOT NULL,
    [Channel] int NOT NULL,
    [Status] int NOT NULL,
    [BankPaymentId] varchar(100) NULL,
    [ConfirmUrl] nvarchar(500) NULL,
    [RequestedById] int NOT NULL,
    [RequestedAt] datetime2 NOT NULL,
    [FinishedAt] datetime2 NULL,
    CONSTRAINT [PK_PaymentOrders] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_PaymentOrders_Employees_RequestedById] FOREIGN KEY ([RequestedById]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Projects] (
    [Id] int NOT NULL IDENTITY,
    [Code] nvarchar(20) NOT NULL,
    [Name] nvarchar(120) NOT NULL,
    [ClientName] nvarchar(100) NOT NULL,
    [BudgetLimit] decimal(18,2) NOT NULL,
    [StartDate] date NOT NULL,
    [EndDate] date NULL,
    [IsActive] bit NOT NULL,
    [ManagerId] int NOT NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    CONSTRAINT [PK_Projects] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Projects_Employees_ManagerId] FOREIGN KEY ([ManagerId]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Expenses] (
    [Id] int NOT NULL IDENTITY,
    [EmployeeId] int NOT NULL,
    [VendorId] int NULL,
    [ProjectId] int NOT NULL,
    [RowVersion] rowversion NOT NULL,
    [ExpenseDate] date NOT NULL,
    [Amount] decimal(18,2) NOT NULL,
    [VatRate] int NOT NULL,
    [VatAmount] decimal(18,2) NOT NULL,
    [Category] int NOT NULL,
    [DocumentType] int NOT NULL,
    [Description] nvarchar(300) NOT NULL,
    [Participants] nvarchar(300) NULL,
    [ReceiptNumber] nvarchar(30) NOT NULL,
    [BuyerNamed] bit NOT NULL,
    [CompanyCard] bit NOT NULL,
    [Status] int NOT NULL,
    [PaidAt] datetime2 NULL,
    [PaymentReference] nvarchar(50) NULL,
    [PaidById] int NULL,
    [TransferSentAt] datetime2 NULL,
    [SubmittedAt] datetime2 NULL,
    [QuestionAskedAt] datetime2 NULL,
    [CreatedAt] datetime2 NOT NULL,
    [UpdatedAt] datetime2 NULL,
    CONSTRAINT [PK_Expenses] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Expenses_Employees_EmployeeId] FOREIGN KEY ([EmployeeId]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Expenses_Employees_PaidById] FOREIGN KEY ([PaidById]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Expenses_Projects_ProjectId] FOREIGN KEY ([ProjectId]) REFERENCES [Projects] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Expenses_Vendors_VendorId] FOREIGN KEY ([VendorId]) REFERENCES [Vendors] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [Approvals] (
    [Id] int NOT NULL IDENTITY,
    [ExpenseId] int NOT NULL,
    [ApproverId] int NOT NULL,
    [Decision] int NOT NULL,
    [Comment] nvarchar(300) NULL,
    [DecidedAt] datetime2 NOT NULL,
    CONSTRAINT [PK_Approvals] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Approvals_Employees_ApproverId] FOREIGN KEY ([ApproverId]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_Approvals_Expenses_ExpenseId] FOREIGN KEY ([ExpenseId]) REFERENCES [Expenses] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [BankTransfers] (
    [Id] int NOT NULL IDENTITY,
    [ExpenseId] int NOT NULL,
    [PaymentOrderId] int NOT NULL,
    [EndToEndId] varchar(35) NOT NULL,
    [BeneficiaryName] nvarchar(101) NOT NULL,
    [BeneficiaryIban] varchar(34) NOT NULL,
    [Amount] decimal(18,2) NOT NULL,
    [Status] int NOT NULL,
    [Reference] nvarchar(50) NULL,
    [RejectReason] nvarchar(200) NULL,
    [RequestedById] int NOT NULL,
    [RequestedAt] datetime2 NOT NULL,
    [AnsweredAt] datetime2 NULL,
    CONSTRAINT [PK_BankTransfers] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_BankTransfers_Employees_RequestedById] FOREIGN KEY ([RequestedById]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BankTransfers_Expenses_ExpenseId] FOREIGN KEY ([ExpenseId]) REFERENCES [Expenses] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_BankTransfers_PaymentOrders_PaymentOrderId] FOREIGN KEY ([PaymentOrderId]) REFERENCES [PaymentOrders] ([Id]) ON DELETE NO ACTION
);
GO


CREATE TABLE [BusinessTrips] (
    [ExpenseId] int NOT NULL,
    [CountryCode] varchar(5) NOT NULL,
    [From] date NOT NULL,
    [LeftAt] time NOT NULL,
    [To] date NOT NULL,
    [BackAt] time NOT NULL,
    [OfficialRate] int NOT NULL,
    [Percent] int NOT NULL,
    CONSTRAINT [PK_BusinessTrips] PRIMARY KEY ([ExpenseId]),
    CONSTRAINT [FK_BusinessTrips_Expenses_ExpenseId] FOREIGN KEY ([ExpenseId]) REFERENCES [Expenses] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [ExpenseMessages] (
    [Id] int NOT NULL IDENTITY,
    [ExpenseId] int NOT NULL,
    [AuthorId] int NOT NULL,
    [Kind] int NOT NULL,
    [Text] nvarchar(300) NOT NULL,
    [SentAt] datetime2 NOT NULL,
    CONSTRAINT [PK_ExpenseMessages] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_ExpenseMessages_Employees_AuthorId] FOREIGN KEY ([AuthorId]) REFERENCES [Employees] ([Id]) ON DELETE NO ACTION,
    CONSTRAINT [FK_ExpenseMessages_Expenses_ExpenseId] FOREIGN KEY ([ExpenseId]) REFERENCES [Expenses] ([Id]) ON DELETE CASCADE
);
GO


CREATE TABLE [Receipts] (
    [Id] int NOT NULL IDENTITY,
    [ExpenseId] int NOT NULL,
    [FileName] nvarchar(100) NOT NULL,
    [StoredName] nvarchar(100) NOT NULL,
    [ContentType] nvarchar(50) NOT NULL,
    [FileSize] bigint NOT NULL,
    [Sha256] char(64) NULL,
    [UploadedAt] datetime2 NOT NULL,
    [RecognizedAmount] decimal(18,2) NULL,
    [RecognizedDate] date NULL,
    [RecognizedVendor] nvarchar(100) NULL,
    [RecognitionStatus] int NOT NULL,
    CONSTRAINT [PK_Receipts] PRIMARY KEY ([Id]),
    CONSTRAINT [FK_Receipts_Expenses_ExpenseId] FOREIGN KEY ([ExpenseId]) REFERENCES [Expenses] ([Id]) ON DELETE CASCADE
);
GO


CREATE INDEX [IX_Approvals_ApproverId] ON [Approvals] ([ApproverId]);
GO


CREATE INDEX [IX_Approvals_ExpenseId] ON [Approvals] ([ExpenseId]);
GO


CREATE INDEX [IX_AspNetRoleClaims_RoleId] ON [AspNetRoleClaims] ([RoleId]);
GO


CREATE UNIQUE INDEX [RoleNameIndex] ON [AspNetRoles] ([NormalizedName]) WHERE [NormalizedName] IS NOT NULL;
GO


CREATE INDEX [IX_AspNetUserClaims_UserId] ON [AspNetUserClaims] ([UserId]);
GO


CREATE INDEX [IX_AspNetUserLogins_UserId] ON [AspNetUserLogins] ([UserId]);
GO


CREATE INDEX [IX_AspNetUserRoles_RoleId] ON [AspNetUserRoles] ([RoleId]);
GO


CREATE INDEX [EmailIndex] ON [AspNetUsers] ([NormalizedEmail]);
GO


CREATE UNIQUE INDEX [UserNameIndex] ON [AspNetUsers] ([NormalizedUserName]) WHERE [NormalizedUserName] IS NOT NULL;
GO


CREATE INDEX [IX_AuditLogs_OccurredAt] ON [AuditLogs] ([OccurredAt]);
GO


CREATE UNIQUE INDEX [IX_BankTransfers_EndToEndId] ON [BankTransfers] ([EndToEndId]);
GO


CREATE UNIQUE INDEX [IX_BankTransfers_ExpenseId] ON [BankTransfers] ([ExpenseId]) WHERE [Status] IN (0, 1);
GO


CREATE INDEX [IX_BankTransfers_PaymentOrderId] ON [BankTransfers] ([PaymentOrderId]);
GO


CREATE INDEX [IX_BankTransfers_RequestedById] ON [BankTransfers] ([RequestedById]);
GO


CREATE UNIQUE INDEX [IX_Employees_Email] ON [Employees] ([Email]);
GO


CREATE UNIQUE INDEX [IX_Employees_IdentityUserId] ON [Employees] ([IdentityUserId]) WHERE [IdentityUserId] IS NOT NULL;
GO


CREATE INDEX [IX_Employees_ManagerId] ON [Employees] ([ManagerId]);
GO


CREATE INDEX [IX_ExpenseMessages_AuthorId] ON [ExpenseMessages] ([AuthorId]);
GO


CREATE INDEX [IX_ExpenseMessages_ExpenseId] ON [ExpenseMessages] ([ExpenseId]);
GO


CREATE INDEX [IX_Expenses_EmployeeId_ExpenseDate] ON [Expenses] ([EmployeeId], [ExpenseDate]);
GO


CREATE INDEX [IX_Expenses_PaidById] ON [Expenses] ([PaidById]);
GO


CREATE INDEX [IX_Expenses_ProjectId] ON [Expenses] ([ProjectId]);
GO


CREATE INDEX [IX_Expenses_Status] ON [Expenses] ([Status]);
GO


CREATE INDEX [IX_Expenses_VendorId_ExpenseDate] ON [Expenses] ([VendorId], [ExpenseDate]);
GO


CREATE UNIQUE INDEX [IX_PaymentOrders_Number] ON [PaymentOrders] ([Number]);
GO


CREATE INDEX [IX_PaymentOrders_RequestedById] ON [PaymentOrders] ([RequestedById]);
GO


CREATE INDEX [IX_PaymentOrders_Status] ON [PaymentOrders] ([Status]) WHERE [Status] IN (0, 1);
GO


CREATE UNIQUE INDEX [IX_Projects_Code] ON [Projects] ([Code]);
GO


CREATE INDEX [IX_Projects_ManagerId] ON [Projects] ([ManagerId]);
GO


CREATE INDEX [IX_Receipts_ExpenseId] ON [Receipts] ([ExpenseId]);
GO


CREATE UNIQUE INDEX [IX_Receipts_Sha256] ON [Receipts] ([Sha256]) WHERE [Sha256] IS NOT NULL;
GO


CREATE UNIQUE INDEX [IX_RefreshTokens_TokenHash] ON [RefreshTokens] ([TokenHash]);
GO


CREATE INDEX [IX_RefreshTokens_UserId] ON [RefreshTokens] ([UserId]);
GO


CREATE UNIQUE INDEX [IX_Vendors_VatCode] ON [Vendors] ([VatCode]) WHERE [VatCode] <> N'';
GO


