# Hệ Thống Báo Cáo Sự Cố Hạ Tầng và Cảnh Báo Rủi Ro Đô Thị (DT030)

- **Mã đề tài:** DT030 — Khoa Công nghệ Thông tin, Trường Đại học Lạc Hồng
- **Sinh viên thực hiện:** Võ Thanh Hiệp (MSSV: `425000132` — Lớp: `25CT401`)
- **Giảng viên hướng dẫn:** ThS. Nguyễn Minh Phúc
- **Kho mã nguồn chính thức:** https://github.com/HIEPVO212/HeThongBaoCaoSuCoDoThi

---

## 1. Kiến Trúc & Công Nghệ Sử Dụng
1. **Backend (`backend/`)**: TypeScript + **NestJS** theo kiến trúc **Clean Architecture** (4 tầng độc lập: `Domain`, `Application`, `Infrastructure`, `Presentation`), xác thực **JWT** + phân quyền **RBAC** (`CITIZEN`, `OPERATOR`, `ADMIN`).
2. **Cơ sở dữ liệu (`database/`)**: **Microsoft SQL Server 2019** sử dụng **Stored Procedures** cho 100% thao tác CRUD, tích hợp `BEGIN TRY ... END TRY BEGIN CATCH ... END CATCH` và `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK`.
3. **Frontend Web & Mobile App (`frontend/`)**: **ReactJS** + **TypeScript** + **Tailwind CSS** + **Leaflet GIS Heatmap**, tối ưu tách riêng giao diện gọn trên điện thoại (`< 768px`) và giao diện quản trị trên máy tính; tích hợp `SmartDataTable` (Phân trang, Sắp xếp, Lọc, Tìm kiếm).
4. **Dịch vụ Trí tuệ nhân tạo (`ai-service/`)**: **Python FastAPI** phân loại ảnh sự cố, đánh giá mức độ ưu tiên (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) và lọc ảnh rác/Spam.

---

## 2. Cơ Chế Mã Hóa & Bảo Mật Thông Tin Cá Nhân (PII Security)
Hệ thống áp dụng kiến trúc bảo vệ dữ liệu cá nhân theo định hướng Nghị định **13/2023/NĐ-CP**:

1. **Mã hóa dữ liệu lưu trữ bằng `AES-256-GCM`** ([`pii-crypto.service.ts`](backend/src/infrastructure/security/pii-crypto.service.ts)):
   - Số Căn cước công dân 12 chữ số (`CitizenIdNumber`) và Số điện thoại (`Phone`) được mã hóa bằng thuật toán **`AES-256-GCM`** (kèm `IV` ngẫu nhiên 12 byte và `AuthTag` 16 byte, định dạng `enc:v1:<iv>:<tag>:<cipher>`) trước khi lưu vào CSDL.
2. **Chỉ mục mù một chiều `HMAC-SHA256` (Blind Index)** ([`01_schema.sql`](database/01_schema.sql), [`02_stored_procedures.sql`](database/02_stored_procedures.sql)):
   - Tạo `CitizenIdHash CHAR(64)` bằng `HMAC-SHA256` để kiểm tra trùng lặp CCCD khi đăng ký tài khoản mà không phải lưu hay truy vấn CCCD dưới dạng văn bản rõ.
3. **Băm mật khẩu bằng `bcryptjs` (`cost = 10`)**:
   - Toàn bộ mật khẩu tài khoản quản trị, cán bộ và người dân đều được băm một chiều bằng `bcryptjs` (`bcrypt.compare`), không lưu mật khẩu trần trong mã nguồn hay CSDL.
4. **Che giấu dữ liệu (Data Masking) & Kiểm soát truy cập RBAC** ([`piiSecurity.ts`](frontend/src/utils/piiSecurity.ts)):
   - Dữ liệu trả qua REST API, hiển thị trên giao diện Web/Mobile, ghi vào `AuditLogs` và xuất file báo cáo `.CSV` đều tự động che giấu PII (ví dụ: `075******678`, `091****456`), đồng thời ẩn hoàn toàn thông tin liên hệ người báo cáo đối với tài khoản công dân khác.
5. **Quản lý khóa bí mật qua biến môi trường (`.env`)**:
   - Toàn bộ `JWT_SECRET`, `PII_ENCRYPTION_KEY`, `PII_HASH_SECRET`, `DB_PASSWORD` được tách ra `.env` (chặn bởi `.gitignore`), chỉ công khai cấu hình mẫu tại [`backend/.env.example`](backend/.env.example).

---

## 3. Tài Khoản Demo Kiểm Thử (Mật khẩu chung: `123456`)
| Vai trò | Email | Quyền hạn chính |
| :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@dothi.gov.vn` | Giám sát Dashboard SLA, điều phối đôn đốc cán bộ, xử lý kiến nghị vượt cấp, quản lý người dùng & nhật ký AuditLog |
| **Cán bộ xử lý (Operator)** | `canbo@dothi.gov.vn` | Tiếp nhận phản ánh tức thời, cập nhật tiến độ & ảnh nghiệm thu Trước/Sau, xuất báo cáo `.CSV` đã che PII |
| **Người dân (Citizen)** | `nguoidan@gmail.com` | Chụp ảnh sự cố kèm GPS trên điện thoại, đăng ký eKYC CCCD 12 số + OTP, theo dõi tiến độ xử lý & đánh giá |

---

## 4. Hướng Dẫn Khởi Chạy Nhanh
```bash
# 1. Cấu hình biến môi trường Backend
cd backend
cp .env.example .env
npm install
npm run start

# 2. Khởi chạy Frontend ReactJS + Vite (Port 5173)
cd frontend
npm install
npm run dev

# 3. (Tùy chọn) Khởi chạy AI Service FastAPI (Port 8000)
cd ai-service
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
