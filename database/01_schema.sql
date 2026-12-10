-- =============================================================================
-- ĐỀ TÀI DT030: HỆ THỐNG BÁO CÁO SỰ CỐ HẠ TẦNG VÀ CẢNH BÁO RỦI RO ĐÔ THỊ
-- Hệ quản trị CSDL: Microsoft SQL Server 2019
-- File: 01_schema.sql (Khởi tạo Database, Bảng, Ràng buộc toàn vẹn & Indexes)
-- =============================================================================

IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'DT030_UrbanIncidentDB')
BEGIN
    CREATE DATABASE [DT030_UrbanIncidentDB];
END
GO

USE [DT030_UrbanIncidentDB];
GO

-- 1. BẢNG NGƯỜI DÙNG (Users) - Tích hợp định danh CCCD 12 số & Xác thực OTP chống phản ánh quậy phá
IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        FullName NVARCHAR(150) NOT NULL,
        Email VARCHAR(150) NOT NULL UNIQUE,
        Phone VARCHAR(255) NOT NULL,
        CitizenIdNumber VARCHAR(255) NULL,
        CitizenIdHash CHAR(64) NULL,
        IsIdentityVerified BIT NOT NULL CONSTRAINT DF_Users_IsIdentityVerified DEFAULT (0),
        SpamViolationCount INT NOT NULL CONSTRAINT DF_Users_SpamViolationCount DEFAULT (0),
        PasswordHash VARCHAR(255) NOT NULL,
        Role VARCHAR(30) NOT NULL CONSTRAINT DF_Users_Role DEFAULT ('CITIZEN'),
        AssignedDistrict NVARCHAR(100) NULL,
        Department NVARCHAR(150) NULL,
        AvatarUrl NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Users_UpdatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT CK_Users_Role CHECK (Role IN ('CITIZEN', 'OPERATOR', 'ADMIN'))
    );

    CREATE INDEX IX_Users_Email ON dbo.Users(Email);
    CREATE INDEX IX_Users_CitizenIdNumber ON dbo.Users(CitizenIdNumber);
    CREATE INDEX IX_Users_CitizenIdHash ON dbo.Users(CitizenIdHash);
    CREATE INDEX IX_Users_Role_IsActive ON dbo.Users(Role, IsActive);
END
GO

-- 2. BẢNG DANH MỤC SỰ CỐ HẠ TẦNG (IncidentCategories)
IF OBJECT_ID('dbo.IncidentCategories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.IncidentCategories (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Code VARCHAR(50) NOT NULL UNIQUE,
        Name NVARCHAR(150) NOT NULL,
        Description NVARCHAR(500) NULL,
        DefaultPriority VARCHAR(20) NOT NULL CONSTRAINT DF_Cat_Priority DEFAULT ('MEDIUM'),
        SlaHours INT NOT NULL CONSTRAINT DF_Cat_SlaHours DEFAULT (24),
        IconName VARCHAR(50) NULL,
        ColorHex VARCHAR(20) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Cat_IsActive DEFAULT (1),
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Cat_CreatedAt DEFAULT (SYSDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Cat_UpdatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT CK_IncidentCategories_Priority CHECK (DefaultPriority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))
    );
END
GO

-- 3. BẢNG SỰ CỐ HẠ TẦNG (Incidents)
IF OBJECT_ID('dbo.Incidents', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Incidents (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        IncidentCode VARCHAR(30) NOT NULL UNIQUE,
        Title NVARCHAR(250) NOT NULL,
        Description NVARCHAR(MAX) NOT NULL,
        CategoryId INT NOT NULL,
        ReporterId INT NOT NULL,
        AssignedOperatorId INT NULL,
        -- Dữ liệu Không gian / GPS & Thời gian thực
        Latitude DECIMAL(10, 7) NOT NULL,
        Longitude DECIMAL(10, 7) NOT NULL,
        Address NVARCHAR(350) NOT NULL,
        Ward NVARCHAR(100) NOT NULL,
        District NVARCHAR(100) NULL,
        ReportedTimestamp DATETIME2 NOT NULL,
        -- Trạng thái & Mức độ ưu tiên
        Status VARCHAR(30) NOT NULL CONSTRAINT DF_Incidents_Status DEFAULT ('PENDING'),
        Priority VARCHAR(20) NOT NULL CONSTRAINT DF_Incidents_Priority DEFAULT ('MEDIUM'),
        -- Kết quả Phân tích từ AI Service (FastAPI / YOLO / ResNet)
        AiPredictedCategory VARCHAR(50) NULL,
        AiConfidence DECIMAL(5, 2) NULL,
        AiPriority VARCHAR(20) NULL,
        IsSpam BIT NOT NULL CONSTRAINT DF_Incidents_IsSpam DEFAULT (0),
        SpamScore DECIMAL(5, 2) NOT NULL CONSTRAINT DF_Incidents_SpamScore DEFAULT (0.00),
        AiAnalysisNote NVARCHAR(500) NULL,
        -- Thông tin xử lý của Cán bộ
        OperatorNote NVARCHAR(1000) NULL,
        RejectionReason NVARCHAR(500) NULL,
        ResolvedAt DATETIME2 NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Incidents_CreatedAt DEFAULT (SYSDATETIME()),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Incidents_UpdatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_Incidents_Category FOREIGN KEY (CategoryId) REFERENCES dbo.IncidentCategories(Id),
        CONSTRAINT FK_Incidents_Reporter FOREIGN KEY (ReporterId) REFERENCES dbo.Users(Id),
        CONSTRAINT FK_Incidents_Operator FOREIGN KEY (AssignedOperatorId) REFERENCES dbo.Users(Id),
        CONSTRAINT CK_Incidents_Status CHECK (Status IN ('PENDING', 'IN_PROGRESS', 'RESOLVED', 'REJECTED')),
        CONSTRAINT CK_Incidents_Priority CHECK (Priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))
    );

    CREATE INDEX IX_Incidents_Status_Priority ON dbo.Incidents(Status, Priority);
    CREATE INDEX IX_Incidents_Category_District ON dbo.Incidents(CategoryId, District);
    CREATE INDEX IX_Incidents_GeoCoords ON dbo.Incidents(Latitude, Longitude);
    CREATE INDEX IX_Incidents_ReporterId ON dbo.Incidents(ReporterId);
    CREATE INDEX IX_Incidents_CreatedAt ON dbo.Incidents(CreatedAt DESC);
END
GO

-- 4. BẢNG HÌNH ẢNH SỰ CỐ (IncidentImages)
IF OBJECT_ID('dbo.IncidentImages', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.IncidentImages (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        IncidentId INT NOT NULL,
        ImageUrl NVARCHAR(500) NOT NULL,
        ImageType VARCHAR(20) NOT NULL CONSTRAINT DF_Images_Type DEFAULT ('REPORT'),
        UploadedBy INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Images_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_IncidentImages_Incident FOREIGN KEY (IncidentId) REFERENCES dbo.Incidents(Id) ON DELETE CASCADE,
        CONSTRAINT FK_IncidentImages_User FOREIGN KEY (UploadedBy) REFERENCES dbo.Users(Id),
        CONSTRAINT CK_IncidentImages_Type CHECK (ImageType IN ('REPORT', 'RESOLUTION'))
    );

    CREATE INDEX IX_IncidentImages_IncidentId ON dbo.IncidentImages(IncidentId);
END
GO

-- 5. BẢNG LỊCH SỬ TRẠNG THÁI XỬ LÝ SỰ CỐ (IncidentStatusLogs)
IF OBJECT_ID('dbo.IncidentStatusLogs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.IncidentStatusLogs (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        IncidentId INT NOT NULL,
        OldStatus VARCHAR(30) NULL,
        NewStatus VARCHAR(30) NOT NULL,
        ChangedBy INT NOT NULL,
        Note NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_StatusLogs_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_StatusLogs_Incident FOREIGN KEY (IncidentId) REFERENCES dbo.Incidents(Id) ON DELETE CASCADE,
        CONSTRAINT FK_StatusLogs_User FOREIGN KEY (ChangedBy) REFERENCES dbo.Users(Id)
    );

    CREATE INDEX IX_IncidentStatusLogs_IncidentId ON dbo.IncidentStatusLogs(IncidentId, CreatedAt DESC);
END
GO

-- 6. BẢNG CẢNH BÁO ĐIỂM NÓNG RỦI RO ĐÔ THỊ (RiskWarnings)
IF OBJECT_ID('dbo.RiskWarnings', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.RiskWarnings (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        ZoneCode VARCHAR(30) NOT NULL UNIQUE,
        ZoneName NVARCHAR(200) NOT NULL,
        District NVARCHAR(100) NULL,
        Ward NVARCHAR(100) NULL,
        CenterLat DECIMAL(10, 7) NOT NULL,
        CenterLng DECIMAL(10, 7) NOT NULL,
        RadiusMeters INT NOT NULL CONSTRAINT DF_Risk_Radius DEFAULT (300),
        IncidentCount INT NOT NULL CONSTRAINT DF_Risk_Count DEFAULT (1),
        DominantCategory VARCHAR(50) NULL,
        RiskLevel VARCHAR(20) NOT NULL CONSTRAINT DF_Risk_Level DEFAULT ('MEDIUM'),
        WarningMessage NVARCHAR(500) NOT NULL,
        RecommendedAction NVARCHAR(500) NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_Risk_IsActive DEFAULT (1),
        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Risk_UpdatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT CK_RiskWarnings_Level CHECK (RiskLevel IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))
    );

    CREATE INDEX IX_RiskWarnings_Active_Level ON dbo.RiskWarnings(IsActive, RiskLevel);
END
GO

-- 7. BẢNG NHẬT KÝ HỆ THỐNG (AuditLogs)
IF OBJECT_ID('dbo.AuditLogs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditLogs (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        ActorId INT NULL,
        ActionType VARCHAR(80) NOT NULL,
        TargetTable VARCHAR(80) NOT NULL,
        TargetId INT NULL,
        Details NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_AuditLogs_CreatedAt DEFAULT (SYSDATETIME())
    );

    CREATE INDEX IX_AuditLogs_CreatedAt ON dbo.AuditLogs(CreatedAt DESC);
END
GO
