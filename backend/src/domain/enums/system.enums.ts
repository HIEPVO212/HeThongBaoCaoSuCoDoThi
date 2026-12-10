/**
 * Tầng 1: DOMAIN LAYER - System Enums
 * Đề tài DT030: Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
 */

export enum UserRole {
  CITIZEN = 'CITIZEN',
  OPERATOR = 'OPERATOR',
  ADMIN = 'ADMIN',
}

export enum IncidentStatus {
  PENDING = 'PENDING',         // Đã gửi / Chờ tiếp nhận
  IN_PROGRESS = 'IN_PROGRESS', // Đang xử lý
  RESOLVED = 'RESOLVED',       // Đã khắc phục
  REJECTED = 'REJECTED',       // Từ chối / Ảnh Spam
}

export enum IncidentPriority {
  LOW = 'LOW',           // Thấp
  MEDIUM = 'MEDIUM',     // Trung bình
  HIGH = 'HIGH',         // Cao
  CRITICAL = 'CRITICAL', // Khẩn cấp
}

export enum IncidentCategoryCode {
  SINKHOLE = 'SINKHOLE',               // Hố tử thần / Sụt lún mặt đường
  MANHOLE_DAMAGE = 'MANHOLE_DAMAGE',   // Nắp cống vỡ / Mất nắp hố ga
  FALLEN_TREE = 'FALLEN_TREE',         // Cây xanh ngã đổ
  FLOODING = 'FLOODING',               // Ngập lụt đô thị
  ROAD_DAMAGE = 'ROAD_DAMAGE',         // Đường hỏng / Ổ gà
  ILLEGAL_DUMPING = 'ILLEGAL_DUMPING', // Bãi rác tự phát
  STREET_LIGHT = 'STREET_LIGHT',       // Sự cố đèn chiếu sáng / Cáp điện
}

export enum ImageType {
  REPORT = 'REPORT',         // Ảnh hiện trường người dân gửi
  RESOLUTION = 'RESOLUTION', // Ảnh nghiệm thu sau khi cán bộ khắc phục
}
