-- =============================================================================
-- ĐỀ TÀI DT030: HỆ THỐNG BÁO CÁO SỰ CỐ HẠ TẦNG VÀ CẢNH BÁO RỦI RO ĐÔ THỊ
-- Hệ quản trị CSDL: Microsoft SQL Server 2019
-- File: 03_seed_data.sql (Dữ liệu mẫu thực tế tại TP.HCM)
-- =============================================================================

USE [DT030_UrbanIncidentDB];
GO

-- 1. SEED DANH MỤC SỰ CỐ HẠ TẦNG (IncidentCategories)
IF NOT EXISTS (SELECT 1 FROM dbo.IncidentCategories)
BEGIN
    INSERT INTO dbo.IncidentCategories (Code, Name, Description, DefaultPriority, SlaHours, IconName, ColorHex, IsActive)
    VALUES
        ('SINKHOLE', N'Hố tử thần / Sụt lún mặt đường', N'Hiện tượng sụt lún nghiêm trọng trên mặt đường gây nguy hiểm trực tiếp cho người tham gia giao thông', 'CRITICAL', 4, 'AlertOctagon', '#EF4444', 1),
        ('MANHOLE_DAMAGE', N'Nắp cống vỡ / Mất nắp hố ga', N'Nắp cống thoát nước bị vỡ, sập hoặc mất cắp trên vỉa hè và lòng đường', 'HIGH', 8, 'Disc', '#F97316', 1),
        ('FALLEN_TREE', N'Cây xanh ngã đổ / Gãy cành lớn', N'Cây xanh đô thị bị bật gốc, nghiêng đổ chắn ngang đường hoặc đè lên đường dây điện', 'HIGH', 6, 'Trees', '#10B981', 1),
        ('FLOODING', N'Ngập lụt đô thị / Triều cường', N'Đoạn đường bị ngập nước sâu do mưa lớn, triều cường hoặc tắc nghẽn hệ thống thoát nước', 'HIGH', 12, 'CloudRain', '#0EA5E9', 1),
        ('ROAD_DAMAGE', N'Đường hỏng / Ổ gà, ổ voi', N'Mặt đường nhựa bị bong tróc, nứt nẻ hoặc xuất hiện ổ gà sâu gây mất an toàn', 'MEDIUM', 24, 'Construction', '#EAB308', 1),
        ('ILLEGAL_DUMPING', N'Bãi rác tự phát / Ứ đọng rác thải', N'Rác thải sinh hoạt, phế thải xây dựng đổ trộm gây ô nhiễm môi trường và mỹ quan đô thị', 'LOW', 48, 'Trash2', '#8B5CF6', 1),
        ('STREET_LIGHT', N'Sự cố đèn chiếu sáng / Cáp điện', N'Đèn đường hư hỏng hàng loạt, cột đèn nghiêng hoặc dây cáp viễn thông/điện võng thấp', 'MEDIUM', 18, 'Zap', '#EC4899', 1);
END
GO

-- 2. SEED NGƯỜI DÙNG (Users) - Mật khẩu mặc định đã hash bcrypt cho '123456'
IF NOT EXISTS (SELECT 1 FROM dbo.Users)
BEGIN
    INSERT INTO dbo.Users (FullName, Email, Phone, PasswordHash, Role, AssignedDistrict, Department, IsActive)
    VALUES
        (N'Quản Trị Hệ Thống (Admin)', 'admin@dt030.gov.vn', '0901000111', '$2b$10$CwTycUXWue0Thq9StjUM0uJ8D0R7yO/kH.vP8T4mN8V.7r7g0/k6G', 'ADMIN', N'Toàn Thành Phố', N'Trung tâm Quản lý Hạ tầng Kỹ thuật Đô thị', 1),
        (N'Trần Quốc Bảo (Cán bộ Q.1 - Q.3)', 'operator.q1@dt030.gov.vn', '0902000222', '$2b$10$CwTycUXWue0Thq9StjUM0uJ8D0R7yO/kH.vP8T4mN8V.7r7g0/k6G', 'OPERATOR', N'Quận 1', N'Đội Duy tu Giao thông & Thoát nước Khu vực 1', 1),
        (N'Lê Thị Minh Châu (Cán bộ Bình Thạnh - Thủ Đức)', 'operator.bt@dt030.gov.vn', '0903000333', '$2b$10$CwTycUXWue0Thq9StjUM0uJ8D0R7yO/kH.vP8T4mN8V.7r7g0/k6G', 'OPERATOR', N'Quận Bình Thạnh', N'Đội Quản lý Cây xanh & Chiếu sáng Khu vực 2', 1),
        (N'Nguyễn Văn An (Người dân)', 'citizen.an@gmail.com', '0918123456', '$2b$10$CwTycUXWue0Thq9StjUM0uJ8D0R7yO/kH.vP8T4mN8V.7r7g0/k6G', 'CITIZEN', N'Quận 1', NULL, 1),
        (N'Phạm Hoàng Nam (Người dân)', 'citizen.nam@gmail.com', '0987654321', '$2b$10$CwTycUXWue0Thq9StjUM0uJ8D0R7yO/k6G', 'CITIZEN', N'Quận Bình Thạnh', NULL, 1);
END
GO

-- 3. SEED DỮ LIỆU SỰ CỐ HẠ TẦNG THỰC TẾ (Incidents)
IF NOT EXISTS (SELECT 1 FROM dbo.Incidents)
BEGIN
    EXEC dbo.sp_Incident_Create
        @Title = N'Sụt lún hố tử thần đường Nguyễn Hữu Cảnh gần cầu vượt',
        @Description = N'Mặt đường nhựa bị sụt sâu khoảng 60cm, đường kính hơn 1.2m ngay làn xe máy, rất nguy hiểm vào ban đêm.',
        @CategoryId = 1,
        @ReporterId = 4,
        @Latitude = 10.7908500,
        @Longitude = 106.7184200,
        @Address = N'220 Nguyễn Hữu Cảnh, Phường 22, Quận Bình Thạnh',
        @Ward = N'Phường 22',
        @District = N'Quận Bình Thạnh',
        @ReportedTimestamp = '2026-10-27 08:15:00',
        @Priority = 'CRITICAL',
        @AiPredictedCategory = 'SINKHOLE',
        @AiConfidence = 96.40,
        @AiPriority = 'CRITICAL',
        @IsSpam = 0,
        @SpamScore = 2.10,
        @AiAnalysisNote = N'AI nhận diện hố sụt lún mặt đường nghiêm trọng (Confidence 96.4%), ưu tiên Khẩn cấp.',
        @ImageUrl = 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=900&q=80';

    EXEC dbo.sp_Incident_Create
        @Title = N'Mất nắp cống thoát nước tại ngã tư Lê Lợi - Pasteur',
        @Description = N'Hố ga thoát nước bị vỡ và mất hoàn toàn nắp chắn ngay sát vạch qua đường cho người đi bộ.',
        @CategoryId = 2,
        @ReporterId = 4,
        @Latitude = 10.7745100,
        @Longitude = 106.7004200,
        @Address = N'92 Lê Lợi, Phường Bến Nghé, Quận 1',
        @Ward = N'Phường Bến Nghé',
        @District = N'Quận 1',
        @ReportedTimestamp = '2026-10-27 14:30:00',
        @Priority = 'HIGH',
        @AiPredictedCategory = 'MANHOLE_DAMAGE',
        @AiConfidence = 93.80,
        @AiPriority = 'HIGH',
        @IsSpam = 0,
        @SpamScore = 3.50,
        @AiAnalysisNote = N'AI phát hiện miệng cống hở không có nắp đậy (Confidence 93.8%).',
        @ImageUrl = 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=900&q=80';

    EXEC dbo.sp_Incident_Create
        @Title = N'Ngập nước sâu đường Ung Văn Khiêm sau cơn mưa lớn',
        @Description = N'Nước ngập hơn nửa bánh xe kéo dài 500m khiến hàng loạt phương tiện chết máy, cống thoát nước bị rác bít kín.',
        @CategoryId = 4,
        @ReporterId = 5,
        @Latitude = 10.8021500,
        @Longitude = 106.7219500,
        @Address = N'145 Ung Văn Khiêm, Phường 25, Quận Bình Thạnh',
        @Ward = N'Phường 25',
        @District = N'Quận Bình Thạnh',
        @ReportedTimestamp = '2026-10-28 06:45:00',
        @Priority = 'HIGH',
        @AiPredictedCategory = 'FLOODING',
        @AiConfidence = 95.10,
        @AiPriority = 'HIGH',
        @IsSpam = 0,
        @SpamScore = 1.80,
        @AiAnalysisNote = N'AI nhận diện ngập lụt diện rộng trên mặt đường đô thị (Confidence 95.1%).',
        @ImageUrl = 'https://images.unsplash.com/photo-1547683905-f686c993aae5?auto=format&fit=crop&w=900&q=80';
END
GO
