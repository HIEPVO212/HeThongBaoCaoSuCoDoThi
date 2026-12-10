-- =============================================================================
-- ĐỀ TÀI DT030: HỆ THỐNG BÁO CÁO SỰ CỐ HẠ TẦNG VÀ CẢNH BÁO RỦI RO ĐÔ THỊ
-- Hệ quản trị CSDL: Microsoft SQL Server 2019
-- File: 02_stored_procedures.sql
-- QUY TẮC BẮT BUỘC (SKILL.MD):
--   1. Mọi thao tác CRUD đều thông qua Stored Procedure.
--   2. Bắt buộc sử dụng TRY...CATCH trong mọi Stored Procedure.
--   3. Bắt buộc sử dụng BEGIN TRANSACTION, COMMIT, và ROLLBACK khi thực hiện
--      từ 2 tác vụ ghi dữ liệu trở lên.
-- =============================================================================

USE [DT030_UrbanIncidentDB];
GO

-- =============================================================================
-- 1. sp_Auth_RegisterUser
-- Thực hiện 2 tác vụ ghi: Thêm Users + Ghi AuditLogs (Có Transaction & TRY...CATCH)
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Auth_RegisterUser
    @FullName NVARCHAR(150),
    @Email VARCHAR(150),
    @Phone VARCHAR(255),
    @CitizenIdNumber VARCHAR(255) = NULL,
    @CitizenIdHash CHAR(64) = NULL,
    @IsIdentityVerified BIT = 0,
    @PasswordHash VARCHAR(255),
    @Role VARCHAR(30) = 'CITIZEN',
    @AssignedDistrict NVARCHAR(100) = NULL,
    @Department NVARCHAR(150) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        IF EXISTS (SELECT 1 FROM dbo.Users WHERE Email = @Email)
        BEGIN
            RAISERROR(N'Email đã tồn tại trong hệ thống.', 16, 1);
            RETURN;
        END

        IF (@CitizenIdHash IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Users WHERE CitizenIdHash = @CitizenIdHash))
           OR (@CitizenIdNumber IS NOT NULL AND EXISTS (SELECT 1 FROM dbo.Users WHERE CitizenIdNumber = @CitizenIdNumber))
        BEGIN
            RAISERROR(N'Số Căn cước công dân (CCCD) đã được đăng ký cho tài khoản khác.', 16, 1);
            RETURN;
        END

        BEGIN TRANSACTION;

        -- Tác vụ ghi 1: Tạo tài khoản người dùng mới đã mã hóa CCCD & SĐT bằng AES-256-GCM + Blind Index HMAC-SHA256
        INSERT INTO dbo.Users (FullName, Email, Phone, CitizenIdNumber, CitizenIdHash, IsIdentityVerified, SpamViolationCount, PasswordHash, Role, AssignedDistrict, Department, IsActive, CreatedAt, UpdatedAt)
        VALUES (@FullName, @Email, @Phone, @CitizenIdNumber, @CitizenIdHash, @IsIdentityVerified, 0, @PasswordHash, @Role, @AssignedDistrict, @Department, 1, SYSDATETIME(), SYSDATETIME());

        DECLARE @NewUserId INT = SCOPE_IDENTITY();

        -- Tác vụ ghi 2: Ghi nhận Audit Log đã ẩn danh PII (Không lưu CCCD/SĐT trần trong Nhật ký)
        INSERT INTO dbo.AuditLogs (ActorId, ActionType, TargetTable, TargetId, Details, CreatedAt)
        VALUES (@NewUserId, 'REGISTER_USER_EKYC', 'Users', @NewUserId, CONCAT(N'Đăng ký tài khoản (Đã mã hóa AES-256-GCM CCCD/SĐT & xác thực OTP): ', @Email), SYSDATETIME());

        COMMIT TRANSACTION;

        SELECT Id, FullName, Email, Phone, CitizenIdNumber, CitizenIdHash, IsIdentityVerified, SpamViolationCount, Role, AssignedDistrict, Department, IsActive, CreatedAt
        FROM dbo.Users
        WHERE Id = @NewUserId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 2. sp_Auth_GetUserByEmail
-- Truy vấn thông tin người dùng theo Email để xác thực JWT (Có TRY...CATCH)
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Auth_GetUserByEmail
    @Email VARCHAR(150)
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        SELECT Id, FullName, Email, Phone, CitizenIdNumber, IsIdentityVerified, SpamViolationCount, PasswordHash, Role, AssignedDistrict, Department, AvatarUrl, IsActive, CreatedAt, UpdatedAt
        FROM dbo.Users
        WHERE Email = @Email;
    END TRY
    BEGIN CATCH
        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 3. sp_Incident_Create
-- Thực hiện 4 tác vụ ghi trong Transaction:
--   (1) Thêm mới sự cố vào bảng Incidents
--   (2) Thêm hình ảnh đính kèm vào bảng IncidentImages
--   (3) Thêm lịch sử trạng thái khởi tạo vào bảng IncidentStatusLogs
--   (4) Tự động cập nhật hoặc tạo mới cảnh báo rủi ro đô thị (RiskWarnings)
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Incident_Create
    @Title NVARCHAR(250),
    @Description NVARCHAR(MAX),
    @CategoryId INT,
    @ReporterId INT,
    @Latitude DECIMAL(10, 7),
    @Longitude DECIMAL(10, 7),
    @Address NVARCHAR(350),
    @Ward NVARCHAR(100) = NULL,
    @District NVARCHAR(100) = NULL,
    @ReportedTimestamp DATETIME2,
    @Priority VARCHAR(20),
    @AiPredictedCategory VARCHAR(50) = NULL,
    @AiConfidence DECIMAL(5, 2) = NULL,
    @AiPriority VARCHAR(20) = NULL,
    @IsSpam BIT = 0,
    @SpamScore DECIMAL(5, 2) = 0.00,
    @AiAnalysisNote NVARCHAR(500) = NULL,
    @ImageUrl NVARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @Status VARCHAR(30) = CASE WHEN @IsSpam = 1 THEN 'REJECTED' ELSE 'PENDING' END;
        DECLARE @RejectionReason NVARCHAR(500) = CASE WHEN @IsSpam = 1 THEN CONCAT(N'Hệ thống AI tự động từ chối do phát hiện ảnh Spam/Giả mạo: ', ISNULL(@AiAnalysisNote, N'Không hợp lệ')) ELSE NULL END;

        -- Sinh mã sự cố tự động: INC-YYYYMMDD-XXXX
        DECLARE @Seq INT = (SELECT ISNULL(MAX(Id), 0) + 1 FROM dbo.Incidents);
        DECLARE @IncidentCode VARCHAR(30) = CONCAT('INC-', FORMAT(SYSDATETIME(), 'yyyyMMdd'), '-', RIGHT('0000' + CAST(@Seq AS VARCHAR(10)), 4));

        -- Tác vụ ghi 1: Thêm bản ghi Incidents
        INSERT INTO dbo.Incidents (
            IncidentCode, Title, Description, CategoryId, ReporterId,
            Latitude, Longitude, Address, Ward, District, ReportedTimestamp,
            Status, Priority, AiPredictedCategory, AiConfidence, AiPriority,
            IsSpam, SpamScore, AiAnalysisNote, RejectionReason, CreatedAt, UpdatedAt
        )
        VALUES (
            @IncidentCode, @Title, @Description, @CategoryId, @ReporterId,
            @Latitude, @Longitude, @Address, @Ward, @District, @ReportedTimestamp,
            @Status, @Priority, @AiPredictedCategory, @AiConfidence, @AiPriority,
            @IsSpam, @SpamScore, @AiAnalysisNote, @RejectionReason, SYSDATETIME(), SYSDATETIME()
        );

        DECLARE @NewIncidentId INT = SCOPE_IDENTITY();

        -- Tác vụ ghi 2: Thêm hình ảnh sự cố vào bảng IncidentImages
        INSERT INTO dbo.IncidentImages (IncidentId, ImageUrl, ImageType, UploadedBy, CreatedAt)
        VALUES (@NewIncidentId, @ImageUrl, 'REPORT', @ReporterId, SYSDATETIME());

        -- Tác vụ ghi 3: Ghi lịch sử trạng thái vào bảng IncidentStatusLogs
        INSERT INTO dbo.IncidentStatusLogs (IncidentId, OldStatus, NewStatus, ChangedBy, Note, CreatedAt)
        VALUES (
            @NewIncidentId,
            NULL,
            @Status,
            @ReporterId,
            CASE WHEN @IsSpam = 1
                THEN N'AI Filter tự động đánh dấu ảnh Spam/Không hợp lệ và chuyển trạng thái Từ chối.'
                ELSE N'Người dân gửi báo cáo sự cố kèm tọa độ GPS và thời gian thực.'
            END,
            SYSDATETIME()
        );

        -- Tác vụ ghi 4: Đánh giá cụm rủi ro hạ tầng trong khu vực (bán kính xấp xỉ ~0.005 độ ~ 500m)
        IF @IsSpam = 0
        BEGIN
            DECLARE @NearbyActiveCount INT = (
                SELECT COUNT(1)
                FROM dbo.Incidents
                WHERE IsSpam = 0
                  AND Status IN ('PENDING', 'IN_PROGRESS')
                  AND ABS(Latitude - @Latitude) <= 0.005
                  AND ABS(Longitude - @Longitude) <= 0.005
            );

            IF @NearbyActiveCount >= 2
            BEGIN
                DECLARE @ExistingZoneId INT = (
                    SELECT TOP 1 Id
                    FROM dbo.RiskWarnings
                    WHERE IsActive = 1
                      AND ABS(CenterLat - @Latitude) <= 0.005
                      AND ABS(CenterLng - @Longitude) <= 0.005
                );

                DECLARE @CalculatedRisk VARCHAR(20) = CASE
                    WHEN @NearbyActiveCount >= 4 OR @Priority = 'CRITICAL' THEN 'CRITICAL'
                    WHEN @NearbyActiveCount >= 3 OR @Priority = 'HIGH' THEN 'HIGH'
                    ELSE 'MEDIUM'
                END;

                IF @ExistingZoneId IS NOT NULL
                BEGIN
                    UPDATE dbo.RiskWarnings
                    SET IncidentCount = @NearbyActiveCount,
                        RiskLevel = @CalculatedRisk,
                        WarningMessage = CONCAT(N'Cảnh báo điểm nóng hạ tầng tại ', ISNULL(@Ward, N''), N' - ', @District, N': Ghi nhận ', @NearbyActiveCount, N' sự cố đang chờ khắc phục.'),
                        UpdatedAt = SYSDATETIME()
                    WHERE Id = @ExistingZoneId;
                END
                ELSE
                BEGIN
                    DECLARE @ZoneCode VARCHAR(30) = CONCAT('RISK-', FORMAT(SYSDATETIME(), 'MMdd'), '-', RIGHT('000' + CAST(@NewIncidentId AS VARCHAR(10)), 3));
                    INSERT INTO dbo.RiskWarnings (
                        ZoneCode, ZoneName, District, Ward, CenterLat, CenterLng,
                        RadiusMeters, IncidentCount, DominantCategory, RiskLevel,
                        WarningMessage, RecommendedAction, IsActive, UpdatedAt
                    )
                    VALUES (
                        @ZoneCode,
                        CONCAT(N'Điểm nóng ', ISNULL(@Ward + N', ', N''), @District),
                        @District,
                        @Ward,
                        @Latitude,
                        @Longitude,
                        400,
                        @NearbyActiveCount,
                        @AiPredictedCategory,
                        @CalculatedRisk,
                        CONCAT(N'Phát hiện cụm ', @NearbyActiveCount, N' sự cố hạ tầng gần ', @Address),
                        N'Cần cử đội phản ứng nhanh kiểm tra thực địa và rào chắn cảnh báo an toàn giao thông.',
                        1,
                        SYSDATETIME()
                    );
                END
            END
        END

        COMMIT TRANSACTION;

        SELECT i.*, c.Name AS CategoryName, c.Code AS CategoryCode, u.FullName AS ReporterName
        FROM dbo.Incidents i
        INNER JOIN dbo.IncidentCategories c ON i.CategoryId = c.Id
        INNER JOIN dbo.Users u ON i.ReporterId = u.Id
        WHERE i.Id = @NewIncidentId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 4. sp_Incident_GetList
-- Truy vấn danh sách sự cố có đầy đủ:
--   - Phân trang: @PageSize (-1 = Tất cả, 10, 20, 50) & @PageNumber
--   - Sắp xếp: @SortBy, @SortDirection ('ASC' / 'DESC')
--   - Lọc: @Status, @CategoryId, @Priority, @District, @IsSpam, @ReporterId
--   - Tìm kiếm: @SearchKeyword (Mã, Tiêu đề, Mô tả, Địa chỉ, Người gửi)
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Incident_GetList
    @PageNumber INT = 1,
    @PageSize INT = 10, -- Hỗ trợ -1 (All), 10, 20, 50
    @SortBy VARCHAR(50) = 'CreatedAt',
    @SortDirection VARCHAR(4) = 'DESC',
    @Status VARCHAR(30) = NULL,
    @CategoryId INT = NULL,
    @Priority VARCHAR(20) = NULL,
    @District NVARCHAR(100) = NULL,
    @IsSpam BIT = NULL,
    @ReporterId INT = NULL,
    @SearchKeyword NVARCHAR(200) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        ;WITH FilteredIncidents AS (
            SELECT
                i.Id,
                i.IncidentCode,
                i.Title,
                i.Description,
                i.CategoryId,
                c.Code AS CategoryCode,
                c.Name AS CategoryName,
                c.ColorHex AS CategoryColor,
                i.ReporterId,
                u.FullName AS ReporterName,
                u.Phone AS ReporterPhone,
                i.AssignedOperatorId,
                op.FullName AS AssignedOperatorName,
                i.Latitude,
                i.Longitude,
                i.Address,
                i.Ward,
                i.District,
                i.ReportedTimestamp,
                i.Status,
                i.Priority,
                i.AiPredictedCategory,
                i.AiConfidence,
                i.AiPriority,
                i.IsSpam,
                i.SpamScore,
                i.AiAnalysisNote,
                i.OperatorNote,
                i.RejectionReason,
                i.ResolvedAt,
                i.CreatedAt,
                i.UpdatedAt,
                (SELECT TOP 1 img.ImageUrl FROM dbo.IncidentImages img WHERE img.IncidentId = i.Id AND img.ImageType = 'REPORT' ORDER BY img.Id ASC) AS PrimaryImageUrl,
                COUNT(1) OVER() AS TotalCount
            FROM dbo.Incidents i
            INNER JOIN dbo.IncidentCategories c ON i.CategoryId = c.Id
            INNER JOIN dbo.Users u ON i.ReporterId = u.Id
            LEFT JOIN dbo.Users op ON i.AssignedOperatorId = op.Id
            WHERE (@Status IS NULL OR @Status = 'ALL' OR i.Status = @Status)
              AND (@CategoryId IS NULL OR @CategoryId = 0 OR i.CategoryId = @CategoryId)
              AND (@Priority IS NULL OR @Priority = 'ALL' OR i.Priority = @Priority)
              AND (@District IS NULL OR @District = 'ALL' OR i.District = @District)
              AND (@IsSpam IS NULL OR i.IsSpam = @IsSpam)
              AND (@ReporterId IS NULL OR i.ReporterId = @ReporterId)
              AND (
                  @SearchKeyword IS NULL OR LTRIM(RTRIM(@SearchKeyword)) = ''
                  OR i.IncidentCode LIKE '%' + @SearchKeyword + '%'
                  OR i.Title LIKE N'%' + @SearchKeyword + N'%'
                  OR i.Address LIKE N'%' + @SearchKeyword + N'%'
                  OR i.District LIKE N'%' + @SearchKeyword + N'%'
                  OR u.FullName LIKE N'%' + @SearchKeyword + N'%'
              )
        )
        SELECT *
        FROM FilteredIncidents
        ORDER BY
            CASE WHEN @SortBy = 'IncidentCode' AND @SortDirection = 'ASC' THEN IncidentCode END ASC,
            CASE WHEN @SortBy = 'IncidentCode' AND @SortDirection = 'DESC' THEN IncidentCode END DESC,
            CASE WHEN @SortBy = 'Title' AND @SortDirection = 'ASC' THEN Title END ASC,
            CASE WHEN @SortBy = 'Title' AND @SortDirection = 'DESC' THEN Title END DESC,
            CASE WHEN @SortBy = 'Priority' AND @SortDirection = 'ASC' THEN Priority END ASC,
            CASE WHEN @SortBy = 'Priority' AND @SortDirection = 'DESC' THEN Priority END DESC,
            CASE WHEN @SortBy = 'Status' AND @SortDirection = 'ASC' THEN Status END ASC,
            CASE WHEN @SortBy = 'Status' AND @SortDirection = 'DESC' THEN Status END DESC,
            CASE WHEN @SortBy = 'AiConfidence' AND @SortDirection = 'ASC' THEN AiConfidence END ASC,
            CASE WHEN @SortBy = 'AiConfidence' AND @SortDirection = 'DESC' THEN AiConfidence END DESC,
            CASE WHEN @SortBy = 'ReportedTimestamp' AND @SortDirection = 'ASC' THEN ReportedTimestamp END ASC,
            CASE WHEN @SortBy = 'ReportedTimestamp' AND @SortDirection = 'DESC' THEN ReportedTimestamp END DESC,
            CreatedAt DESC
        OFFSET CASE WHEN @PageSize <= 0 THEN 0 ELSE (@PageNumber - 1) * @PageSize END ROWS
        FETCH NEXT CASE WHEN @PageSize <= 0 THEN 999999 ELSE @PageSize END ROWS ONLY;
    END TRY
    BEGIN CATCH
        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 5. sp_Incident_GetDetailById
-- Truy vấn thông tin chi tiết sự cố kèm danh sách ảnh & lịch sử xử lý
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Incident_GetDetailById
    @IncidentId INT
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        -- Result Set 1: Thông tin sự cố
        SELECT
            i.*,
            c.Code AS CategoryCode,
            c.Name AS CategoryName,
            c.ColorHex AS CategoryColor,
            c.SlaHours,
            u.FullName AS ReporterName,
            u.Email AS ReporterEmail,
            u.Phone AS ReporterPhone,
            op.FullName AS AssignedOperatorName
        FROM dbo.Incidents i
        INNER JOIN dbo.IncidentCategories c ON i.CategoryId = c.Id
        INNER JOIN dbo.Users u ON i.ReporterId = u.Id
        LEFT JOIN dbo.Users op ON i.AssignedOperatorId = op.Id
        WHERE i.Id = @IncidentId;

        -- Result Set 2: Danh sách hình ảnh
        SELECT Id, IncidentId, ImageUrl, ImageType, UploadedBy, CreatedAt
        FROM dbo.IncidentImages
        WHERE IncidentId = @IncidentId
        ORDER BY CreatedAt ASC;

        -- Result Set 3: Lịch sử chuyển trạng thái
        SELECT l.Id, l.IncidentId, l.OldStatus, l.NewStatus, l.ChangedBy, u.FullName AS ChangedByName, u.Role AS ChangedByRole, l.Note, l.CreatedAt
        FROM dbo.IncidentStatusLogs l
        INNER JOIN dbo.Users u ON l.ChangedBy = u.Id
        WHERE l.IncidentId = @IncidentId
        ORDER BY l.CreatedAt ASC;
    END TRY
    BEGIN CATCH
        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 6. sp_Incident_UpdateStatus
-- Thực hiện 3 tác vụ ghi trong Transaction:
--   (1) Cập nhật trạng thái, người xử lý, ghi chú vào bảng Incidents
--   (2) Thêm ảnh minh chứng đã khắc phục vào bảng IncidentImages (nếu có)
--   (3) Ghi lịch sử chuyển trạng thái vào bảng IncidentStatusLogs
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Incident_UpdateStatus
    @IncidentId INT,
    @NewStatus VARCHAR(30),
    @OperatorId INT,
    @Priority VARCHAR(20) = NULL,
    @OperatorNote NVARCHAR(1000) = NULL,
    @RejectionReason NVARCHAR(500) = NULL,
    @ResolutionImageUrl NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        DECLARE @OldStatus VARCHAR(30);
        SELECT @OldStatus = Status FROM dbo.Incidents WHERE Id = @IncidentId;

        IF @OldStatus IS NULL
        BEGIN
            RAISERROR(N'Không tìm thấy sự cố cần cập nhật.', 16, 1);
            RETURN;
        END

        BEGIN TRANSACTION;

        -- Tác vụ ghi 1: Cập nhật bảng Incidents
        UPDATE dbo.Incidents
        SET Status = @NewStatus,
            AssignedOperatorId = @OperatorId,
            Priority = ISNULL(@Priority, Priority),
            OperatorNote = ISNULL(@OperatorNote, OperatorNote),
            RejectionReason = CASE WHEN @NewStatus = 'REJECTED' THEN @RejectionReason ELSE RejectionReason END,
            ResolvedAt = CASE WHEN @NewStatus = 'RESOLVED' THEN SYSDATETIME() ELSE ResolvedAt END,
            UpdatedAt = SYSDATETIME()
        WHERE Id = @IncidentId;

        -- Tác vụ ghi 2: Lưu ảnh nghiệm thu khắc phục sự cố (nếu có)
        IF @ResolutionImageUrl IS NOT NULL AND LTRIM(RTRIM(@ResolutionImageUrl)) <> ''
        BEGIN
            INSERT INTO dbo.IncidentImages (IncidentId, ImageUrl, ImageType, UploadedBy, CreatedAt)
            VALUES (@IncidentId, @ResolutionImageUrl, 'RESOLUTION', @OperatorId, SYSDATETIME());
        END

        -- Tác vụ ghi 3: Ghi nhận vào bảng IncidentStatusLogs
        INSERT INTO dbo.IncidentStatusLogs (IncidentId, OldStatus, NewStatus, ChangedBy, Note, CreatedAt)
        VALUES (
            @IncidentId,
            @OldStatus,
            @NewStatus,
            @OperatorId,
            ISNULL(@OperatorNote, ISNULL(@RejectionReason, CONCAT(N'Cập nhật trạng thái từ ', @OldStatus, N' sang ', @NewStatus))),
            SYSDATETIME()
        );

        COMMIT TRANSACTION;

        EXEC dbo.sp_Incident_GetDetailById @IncidentId = @IncidentId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 7. sp_GIS_GetHeatmapAndHotspots
-- Truy vấn dữ liệu không gian phục vụ Bản đồ nhiệt (Heatmap) & Điểm nóng rủi ro
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_GIS_GetHeatmapAndHotspots
    @District NVARCHAR(100) = NULL,
    @CategoryId INT = NULL,
    @IncludeResolved BIT = 1
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        -- Result Set 1: Các điểm tọa độ sự cố kèm trọng số nhiệt (HeatIntensity)
        SELECT
            i.Id,
            i.IncidentCode,
            i.Title,
            i.Latitude,
            i.Longitude,
            i.Address,
            i.Ward,
            i.District,
            i.Status,
            i.Priority,
            c.Code AS CategoryCode,
            c.Name AS CategoryName,
            c.ColorHex AS CategoryColor,
            i.ReportedTimestamp,
            CASE
                WHEN i.Priority = 'CRITICAL' THEN 1.0
                WHEN i.Priority = 'HIGH' THEN 0.8
                WHEN i.Priority = 'MEDIUM' THEN 0.55
                ELSE 0.3
            END AS HeatIntensity
        FROM dbo.Incidents i
        INNER JOIN dbo.IncidentCategories c ON i.CategoryId = c.Id
        WHERE i.IsSpam = 0
          AND (@District IS NULL OR @District = 'ALL' OR i.District = @District)
          AND (@CategoryId IS NULL OR @CategoryId = 0 OR i.CategoryId = @CategoryId)
          AND (@IncludeResolved = 1 OR i.Status IN ('PENDING', 'IN_PROGRESS'));

        -- Result Set 2: Các vùng cảnh báo điểm nóng rủi ro đô thị (RiskWarnings)
        SELECT *
        FROM dbo.RiskWarnings
        WHERE IsActive = 1
          AND (@District IS NULL OR @District = 'ALL' OR District = @District)
        ORDER BY
            CASE RiskLevel WHEN 'CRITICAL' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC,
            IncidentCount DESC;
    END TRY
    BEGIN CATCH
        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 8. sp_Analytics_GetDashboardStats
-- Tổng hợp số liệu thống kê toàn đô thị cho Dashboard Quản trị
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Analytics_GetDashboardStats
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        -- 1. KPI Tổng quan
        SELECT
            COUNT(1) AS TotalReports,
            SUM(CASE WHEN IsSpam = 0 AND Status = 'PENDING' THEN 1 ELSE 0 END) AS PendingCount,
            SUM(CASE WHEN IsSpam = 0 AND Status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS InProgressCount,
            SUM(CASE WHEN IsSpam = 0 AND Status = 'RESOLVED' THEN 1 ELSE 0 END) AS ResolvedCount,
            SUM(CASE WHEN Status = 'REJECTED' OR IsSpam = 1 THEN 1 ELSE 0 END) AS RejectedOrSpamCount,
            SUM(CASE WHEN IsSpam = 0 AND Priority IN ('HIGH', 'CRITICAL') AND Status <> 'RESOLVED' THEN 1 ELSE 0 END) AS UrgentOpenCount
        FROM dbo.Incidents;

        -- 2. Thống kê theo Danh mục sự cố
        SELECT
            c.Id AS CategoryId,
            c.Code AS CategoryCode,
            c.Name AS CategoryName,
            c.ColorHex,
            COUNT(i.Id) AS TotalCount,
            SUM(CASE WHEN i.Status = 'RESOLVED' THEN 1 ELSE 0 END) AS ResolvedCount
        FROM dbo.IncidentCategories c
        LEFT JOIN dbo.Incidents i ON c.Id = i.CategoryId AND i.IsSpam = 0
        GROUP BY c.Id, c.Code, c.Name, c.ColorHex
        ORDER BY TotalCount DESC;

        -- 3. Thống kê theo Khu vực (Quận/Huyện)
        SELECT
            District,
            COUNT(1) AS TotalCount,
            SUM(CASE WHEN Status = 'RESOLVED' THEN 1 ELSE 0 END) AS ResolvedCount,
            SUM(CASE WHEN Status IN ('PENDING', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS ActiveCount,
            SUM(CASE WHEN Priority = 'CRITICAL' THEN 1 ELSE 0 END) AS CriticalCount
        FROM dbo.Incidents
        WHERE IsSpam = 0
        GROUP BY District
        ORDER BY TotalCount DESC;
    END TRY
    BEGIN CATCH
        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 9. sp_Admin_UpsertUser
-- Thực hiện 2 tác vụ ghi trong Transaction: Thêm/Cập nhật Users + Ghi AuditLogs
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Admin_UpsertUser
    @UserId INT = NULL,
    @FullName NVARCHAR(150),
    @Email VARCHAR(150),
    @Phone VARCHAR(20),
    @PasswordHash VARCHAR(255) = NULL,
    @Role VARCHAR(30),
    @AssignedDistrict NVARCHAR(100) = NULL,
    @Department NVARCHAR(150) = NULL,
    @IsActive BIT = 1,
    @ActorId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @TargetUserId INT = @UserId;

        IF @TargetUserId IS NULL OR @TargetUserId = 0
        BEGIN
            INSERT INTO dbo.Users (FullName, Email, Phone, PasswordHash, Role, AssignedDistrict, Department, IsActive, CreatedAt, UpdatedAt)
            VALUES (@FullName, @Email, @Phone, ISNULL(@PasswordHash, '$2b$10$DefaultHashedPasswordForDemo123456'), @Role, @AssignedDistrict, @Department, @IsActive, SYSDATETIME(), SYSDATETIME());

            SET @TargetUserId = SCOPE_IDENTITY();

            INSERT INTO dbo.AuditLogs (ActorId, ActionType, TargetTable, TargetId, Details, CreatedAt)
            VALUES (@ActorId, 'ADMIN_CREATE_USER', 'Users', @TargetUserId, CONCAT(N'Admin tạo người dùng: ', @Email, N' (', @Role, N')'), SYSDATETIME());
        END
        ELSE
        BEGIN
            UPDATE dbo.Users
            SET FullName = @FullName,
                Phone = @Phone,
                Role = @Role,
                AssignedDistrict = @AssignedDistrict,
                Department = @Department,
                IsActive = @IsActive,
                UpdatedAt = SYSDATETIME()
            WHERE Id = @TargetUserId;

            INSERT INTO dbo.AuditLogs (ActorId, ActionType, TargetTable, TargetId, Details, CreatedAt)
            VALUES (@ActorId, 'ADMIN_UPDATE_USER', 'Users', @TargetUserId, CONCAT(N'Admin cập nhật người dùng ID=', @TargetUserId, N', Vai trò=', @Role), SYSDATETIME());
        END

        COMMIT TRANSACTION;

        SELECT Id, FullName, Email, Phone, Role, AssignedDistrict, Department, IsActive, CreatedAt, UpdatedAt
        FROM dbo.Users
        WHERE Id = @TargetUserId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO

-- =============================================================================
-- 10. sp_Admin_UpsertCategory
-- Thực hiện 2 tác vụ ghi trong Transaction: Thêm/Cập nhật Danh mục + Ghi AuditLogs
-- =============================================================================
CREATE OR ALTER PROCEDURE dbo.sp_Admin_UpsertCategory
    @CategoryId INT = NULL,
    @Code VARCHAR(50),
    @Name NVARCHAR(150),
    @Description NVARCHAR(500) = NULL,
    @DefaultPriority VARCHAR(20) = 'MEDIUM',
    @SlaHours INT = 24,
    @ColorHex VARCHAR(20) = '#3B82F6',
    @IsActive BIT = 1,
    @ActorId INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @TargetCatId INT = @CategoryId;

        IF @TargetCatId IS NULL OR @TargetCatId = 0
        BEGIN
            INSERT INTO dbo.IncidentCategories (Code, Name, Description, DefaultPriority, SlaHours, ColorHex, IsActive, CreatedAt, UpdatedAt)
            VALUES (@Code, @Name, @Description, @DefaultPriority, @SlaHours, @ColorHex, @IsActive, SYSDATETIME(), SYSDATETIME());

            SET @TargetCatId = SCOPE_IDENTITY();

            INSERT INTO dbo.AuditLogs (ActorId, ActionType, TargetTable, TargetId, Details, CreatedAt)
            VALUES (@ActorId, 'ADMIN_CREATE_CATEGORY', 'IncidentCategories', @TargetCatId, CONCAT(N'Thêm danh mục sự cố: ', @Name), SYSDATETIME());
        END
        ELSE
        BEGIN
            UPDATE dbo.IncidentCategories
            SET Code = @Code,
                Name = @Name,
                Description = @Description,
                DefaultPriority = @DefaultPriority,
                SlaHours = @SlaHours,
                ColorHex = @ColorHex,
                IsActive = @IsActive,
                UpdatedAt = SYSDATETIME()
            WHERE Id = @TargetCatId;

            INSERT INTO dbo.AuditLogs (ActorId, ActionType, TargetTable, TargetId, Details, CreatedAt)
            VALUES (@ActorId, 'ADMIN_UPDATE_CATEGORY', 'IncidentCategories', @TargetCatId, CONCAT(N'Cập nhật danh mục sự cố: ', @Name), SYSDATETIME());
        END

        COMMIT TRANSACTION;

        SELECT * FROM dbo.IncidentCategories WHERE Id = @TargetCatId;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0
            ROLLBACK TRANSACTION;

        DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
        DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
        DECLARE @ErrorState INT = ERROR_STATE();
        RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
    END CATCH
END
GO
