/**
 * REST API Client giao tiếp với Backend NestJS (Port 4030)
 * Tự động chuyển đổi sang dữ liệu nội bộ nếu Backend chưa được khởi chạy
 */

import {
  AiAnalysisResponse,
  AuditLogItem,
  DashboardStatsResponse,
  HeatmapPoint,
  IncidentCategory,
  IncidentItem,
  IncidentPriority,
  IncidentStatus,
  RiskWarningItem,
  UserProfile,
  UserRole,
} from '../types/system.types';
import { maskCitizenId, maskPhone, sha256Hex } from '../utils/piiSecurity';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export const HIGHER_AUTHORITIES = [
  'UBND TP. Biên Hòa - Phòng Quản lý Đô thị',
  'Sở Giao thông Vận tải Tỉnh Đồng Nai',
  'Sở Xây dựng Tỉnh Đồng Nai',
  'Công ty Điện lực Biên Hòa (PC Đồng Nai)',
  'Công ty CP Môi trường Đô thị Sonadezi Biên Hòa',
] as const;

let authToken: string | null = localStorage.getItem('urban_jwt_token');

export function setAuthToken(token: string | null) {
  authToken = token;
  if (token) {
    localStorage.setItem('urban_jwt_token', token);
  } else {
    localStorage.removeItem('urban_jwt_token');
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

// ============================================================================
// DỮ LIỆU MẪU NỘI BỘ (Đảm bảo hệ thống luôn hoạt động ngay cả khi chưa bật cổng 4030)
// ============================================================================
const localCategories: IncidentCategory[] = [
  {
    id: 1,
    code: 'SINKHOLE',
    name: 'Sụt lún mặt đường / Hố sâu',
    description: 'Hiện tượng sụt lún mặt đường gây mất an toàn giao thông',
    defaultPriority: 'CRITICAL',
    slaHours: 4,
    iconName: 'AlertOctagon',
    colorHex: '#dc2626',
    isActive: true,
  },
  {
    id: 2,
    code: 'MANHOLE_DAMAGE',
    name: 'Hư hỏng / Mất nắp cống',
    description: 'Nắp cống thoát nước bị vỡ, sập hoặc mất nắp trên vỉa hè, lòng đường',
    defaultPriority: 'HIGH',
    slaHours: 8,
    iconName: 'Disc',
    colorHex: '#ea580c',
    isActive: true,
  },
  {
    id: 3,
    code: 'FALLEN_TREE',
    name: 'Cây xanh ngã đổ / Gãy cành',
    description: 'Cây xanh bật gốc, nghiêng đổ chắn ngang đường hoặc vướng dây điện',
    defaultPriority: 'HIGH',
    slaHours: 6,
    iconName: 'Trees',
    colorHex: '#16a34a',
    isActive: true,
  },
  {
    id: 4,
    code: 'FLOODING',
    name: 'Ngập nước đô thị',
    description: 'Đoạn đường bị ngập sâu do mưa lớn, triều cường hoặc tắc cống thoát nước',
    defaultPriority: 'HIGH',
    slaHours: 12,
    iconName: 'CloudRain',
    colorHex: '#0284c7',
    isActive: true,
  },
  {
    id: 5,
    code: 'ROAD_DAMAGE',
    name: 'Mặt đường hư hỏng / Ổ gà',
    description: 'Mặt đường nhựa bong tróc, nứt nẻ hoặc xuất hiện ổ gà sâu',
    defaultPriority: 'MEDIUM',
    slaHours: 24,
    iconName: 'Construction',
    colorHex: '#ca8a04',
    isActive: true,
  },
  {
    id: 6,
    code: 'ILLEGAL_DUMPING',
    name: 'Bãi rác tự phát / Ứ đọng rác',
    description: 'Rác thải sinh hoạt, phế thải xây dựng đổ sai quy định gây ô nhiễm',
    defaultPriority: 'LOW',
    slaHours: 48,
    iconName: 'Trash2',
    colorHex: '#7c3aed',
    isActive: true,
  },
  {
    id: 7,
    code: 'STREET_LIGHT',
    name: 'Sự cố chiếu sáng / Cáp điện',
    description: 'Đèn chiếu sáng công cộng mất điện hoặc dây cáp võng thấp',
    defaultPriority: 'MEDIUM',
    slaHours: 18,
    iconName: 'Zap',
    colorHex: '#db2777',
    isActive: true,
  },
];

const localUsers: UserProfile[] = [
  {
    id: 1,
    fullName: 'Nguyễn Minh Khoa',
    email: 'admin@dothi.gov.vn',
    phone: '0901000111',
    citizenIdNumber: '075088001122',
    isIdentityVerified: true,
    spamViolationCount: 0,
    role: 'ADMIN',
    assignedDistrict: 'Phường Trấn Biên - Đồng Nai',
    department: 'Ban Quản lý Hạ tầng Đô thị Phường Trấn Biên',
    isActive: true,
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 2,
    fullName: 'Trần Quốc Bảo',
    email: 'canbo@dothi.gov.vn',
    phone: '0902000222',
    citizenIdNumber: '075091002233',
    isIdentityVerified: true,
    spamViolationCount: 0,
    role: 'OPERATOR',
    assignedDistrict: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    department: 'Đội Duy tu Giao thông & Thoát nước Trấn Biên 1',
    isActive: true,
    createdAt: '2026-10-02T08:00:00.000Z',
  },
  {
    id: 3,
    fullName: 'Lê Thị Minh Châu',
    email: 'canbo.bt@dothi.gov.vn',
    phone: '0903000333',
    citizenIdNumber: '075194003344',
    isIdentityVerified: true,
    spamViolationCount: 0,
    role: 'OPERATOR',
    assignedDistrict: 'KV Văn Miếu Trấn Biên - Bửu Long',
    department: 'Đội Quản lý Thoát nước & Cây xanh Trấn Biên 2',
    isActive: true,
    createdAt: '2026-10-03T08:00:00.000Z',
  },
  {
    id: 4,
    fullName: 'Võ Hoàng Hải',
    email: 'canbo.td@dothi.gov.vn',
    phone: '0904000444',
    citizenIdNumber: '075090004455',
    isIdentityVerified: true,
    spamViolationCount: 0,
    role: 'OPERATOR',
    assignedDistrict: 'KV Đường Cách Mạng Tháng 8 - Hòa Bình',
    department: 'Tổ Kiểm tra Hạ tầng & Chiếu sáng Trấn Biên 3',
    isActive: true,
    createdAt: '2026-10-04T08:00:00.000Z',
  },
  {
    id: 5,
    fullName: 'Nguyễn Văn An',
    email: 'nguoidan@gmail.com',
    phone: '0918123456',
    citizenIdNumber: '075201005678',
    isIdentityVerified: true,
    spamViolationCount: 0,
    role: 'CITIZEN',
    assignedDistrict: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    department: null,
    isActive: true,
    createdAt: '2026-10-05T08:00:00.000Z',
  },
  {
    id: 6,
    fullName: 'Phạm Hoàng Nam',
    email: 'hoangnam@gmail.com',
    phone: '0987654321',
    citizenIdNumber: '075199008910',
    isIdentityVerified: true,
    spamViolationCount: 1,
    role: 'CITIZEN',
    assignedDistrict: 'KV Văn Miếu Trấn Biên - Bửu Long',
    department: null,
    isActive: true,
    createdAt: '2026-10-06T08:00:00.000Z',
  },
];

// Lưu trữ mã OTP đang hiệu lực theo SĐT/Email khi đăng ký
const pendingOtpStore = new Map<
  string,
  { otpCode: string; citizenIdNumber: string; expiresAt: number }
>();

function enrichIncidentWithReporter(item: IncidentItem): IncidentItem {
  const reporter = localUsers.find((u) => u.id === item.reporterId);
  return {
    ...item,
    reporterPhone: item.reporterPhone || reporter?.phone || '0918123456',
    reporterEmail: item.reporterEmail || reporter?.email,
    reporterCitizenId:
      item.reporterCitizenId || reporter?.citizenIdNumber || '075201005678',
    reporterIsVerified:
      item.reporterIsVerified ?? reporter?.isIdentityVerified ?? true,
    reporterSpamViolations:
      reporter?.spamViolationCount ?? item.reporterSpamViolations ?? 0,
    resolutionImageUrl:
      item.resolutionImageUrl ||
      (item.status === 'RESOLVED' ? '/images/repaired_road.jpg' : null),
    citizenRating:
      item.citizenRating ?? (item.status === 'RESOLVED' ? 5 : null),
    citizenFeedback:
      item.citizenFeedback ??
      (item.status === 'RESOLVED'
        ? 'Đơn vị duy tu Phường Trấn Biên đã xử lý nhanh chóng, mặt đường đã thông thoáng và an toàn.'
        : null),
    upvoteCount: item.upvoteCount ?? (item.priority === 'CRITICAL' ? 4 : 1),
  };
}

let currentActiveUser: UserProfile = localUsers[0];

const localIncidents: IncidentItem[] = [
  {
    id: 1,
    incidentCode: 'SC-20261028-0001',
    title: 'Điểm sụt lún mặt đường Nguyễn Ái Quốc (đoạn dưới MM Mega Market Biên Hòa)',
    description:
      'Điểm mặt đường nhựa trên trục Nguyễn Ái Quốc (QL1K) bị sụt hố sâu khoảng 55cm, rộng 1.1m ngay làn xe máy, gây nguy hiểm cho phương tiện.',
    categoryId: 1,
    categoryCode: 'SINKHOLE',
    categoryName: 'Sụt lún mặt đường / Hố sâu',
    categoryColor: '#dc2626',
    slaHours: 4,
    reporterId: 6,
    reporterName: 'Phạm Hoàng Nam',
    reporterPhone: '0987654321',
    assignedOperatorId: 2,
    assignedOperatorName: 'Trần Quốc Bảo',
    latitude: 10.95538,
    longitude: 106.8135,
    address: 'Đường Nguyễn Ái Quốc (QL1K - Nút giao Huỳnh Văn Nghệ), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    reportedTimestamp: '2026-10-28T07:15:00.000Z',
    status: 'IN_PROGRESS',
    priority: 'CRITICAL',
    aiPredictedCategory: 'SINKHOLE',
    aiConfidence: 96.4,
    aiPriority: 'CRITICAL',
    isSpam: false,
    spamScore: 1.8,
    aiAnalysisNote:
      'Phân loại tự động: Điểm sụt lún hố sâu trên mặt đường Nguyễn Ái Quốc (Độ tin cậy 96.4%). Đề xuất xử lý khẩn cấp tại điểm tọa độ.',
    operatorNote:
      'Đã cử Đội duy tu Trấn Biên lắp rào chắn cảnh báo tại điểm sụp hố và đang bù bê tông nhựa.',
    primaryImageUrl: '/images/sinkhole_road.jpg',
    statusLogs: [
      {
        id: 101,
        incidentId: 1,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 6,
        changedByName: 'Phạm Hoàng Nam',
        note: 'Người dân gửi phản ánh điểm sụp hố kèm tọa độ GPS.',
        createdAt: '2026-10-28T07:15:00.000Z',
      },
      {
        id: 102,
        incidentId: 1,
        oldStatus: 'PENDING',
        newStatus: 'IN_PROGRESS',
        changedBy: 2,
        changedByName: 'Trần Quốc Bảo',
        note: 'Đã tiếp nhận và điều động đơn vị duy tu xử lý ngay tại điểm sụp hố.',
        createdAt: '2026-10-28T07:35:00.000Z',
      },
    ],
    createdAt: '2026-10-28T07:15:00.000Z',
    updatedAt: '2026-10-28T07:35:00.000Z',
  },
  {
    id: 2,
    incidentCode: 'SC-20261028-0002',
    title: 'Điểm mất nắp cống thoát nước tại ngã tư Đường Nguyễn Du - Đường N4',
    description:
      'Hố ga thoát nước bị vỡ và mất nắp chắn tại đúng điểm góc giao lộ Đường Nguyễn Du và Đường N4 (cạnh Buffet Poseidon Biên Hòa).',
    categoryId: 2,
    categoryCode: 'MANHOLE_DAMAGE',
    categoryName: 'Hư hỏng / Mất nắp cống',
    categoryColor: '#ea580c',
    slaHours: 8,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: 4,
    assignedOperatorName: 'Võ Hoàng Hải',
    latitude: 10.9566,
    longitude: 106.80956,
    address: 'Giao lộ Đường Nguyễn Du - Đường N4, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-28T08:40:00.000Z',
    status: 'PENDING',
    priority: 'CRITICAL',
    aiPredictedCategory: 'MANHOLE_DAMAGE',
    aiConfidence: 94.8,
    aiPriority: 'CRITICAL',
    isSpam: false,
    spamScore: 2.4,
    aiAnalysisNote:
      'Phân loại tự động: Điểm mất nắp hố ga thoát nước trên đường Nguyễn Du (Độ tin cậy 94.8%).',
    primaryImageUrl: '/images/manhole_damage.jpg',
    statusLogs: [
      {
        id: 201,
        incidentId: 2,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 5,
        changedByName: 'Nguyễn Văn An',
        note: 'Người dân gửi phản ánh điểm mất nắp cống kèm tọa độ GPS.',
        createdAt: '2026-10-28T08:40:00.000Z',
      },
      {
        id: 202,
        incidentId: 2,
        oldStatus: 'PENDING',
        newStatus: 'PENDING',
        changedBy: 4,
        changedByName: 'Võ Hoàng Hải',
        note: 'Cán bộ Võ Hoàng Hải đã nhận bàn giao hồ sơ nhưng chưa triển khai xử lý tại hiện trường (Quá hạn SLA 8h).',
        createdAt: '2026-10-28T08:50:00.000Z',
      },
    ],
    createdAt: '2026-10-28T08:40:00.000Z',
    updatedAt: '2026-10-28T08:40:00.000Z',
  },
  {
    id: 3,
    incidentCode: 'SC-20261028-0003',
    title: 'Ngập đoạn đường Nguyễn Du (từ ngã tư Đường N6 đến ngã tư Đường N14)',
    description:
      'Nước mưa không thoát kịp gây ngập dọc theo trục đường Nguyễn Du kéo dài 260m (từ giao lộ Đường N6 qua Đường N8, N10, N12 đến Đường N14).',
    categoryId: 4,
    categoryCode: 'FLOODING',
    categoryName: 'Ngập nước đô thị',
    categoryColor: '#0284c7',
    slaHours: 12,
    reporterId: 6,
    reporterName: 'Phạm Hoàng Nam',
    reporterPhone: '0987654321',
    assignedOperatorId: 3,
    assignedOperatorName: 'Lê Thị Minh Châu',
    latitude: 10.95877,
    longitude: 106.80946,
    address: 'Đường Nguyễn Du (Đoạn từ giao lộ N6 đến N14), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    roadSegmentLabel:
      'Tuyến đường Nguyễn Du (Đoạn từ ngã tư Đường N6 qua N8, N10, N12 đến Đường N14 — dài 260m)',
    routeCoordinates: [
      [10.95737, 106.80951],
      [10.95805, 106.80948],
      [10.95877, 106.80946],
      [10.95955, 106.80943],
      [10.9604, 106.80939],
    ],
    reportedTimestamp: '2026-10-28T06:20:00.000Z',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    aiPredictedCategory: 'FLOODING',
    aiConfidence: 95.1,
    aiPriority: 'HIGH',
    isSpam: false,
    spamScore: 1.5,
    aiAnalysisNote:
      'Phân loại tự động: Ngập nước dọc theo đoạn tuyến đường Nguyễn Du (Độ tin cậy 95.1%).',
    operatorNote:
      'Đang khơi thông toàn bộ cửa thu nước dọc mặt đường Nguyễn Du từ nút giao N6 đến N14.',
    primaryImageUrl: '/images/flooded_street.jpg',
    statusLogs: [
      {
        id: 301,
        incidentId: 3,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 6,
        changedByName: 'Phạm Hoàng Nam',
        note: 'Người dân gửi phản ánh đoạn đường bị ngập nước.',
        createdAt: '2026-10-28T06:20:00.000Z',
      },
      {
        id: 302,
        incidentId: 3,
        oldStatus: 'PENDING',
        newStatus: 'IN_PROGRESS',
        changedBy: 3,
        changedByName: 'Lê Thị Minh Châu',
        note: 'Đang thông cống thoát nước dọc tuyến đường Nguyễn Du.',
        createdAt: '2026-10-28T06:50:00.000Z',
      },
    ],
    createdAt: '2026-10-28T06:20:00.000Z',
    updatedAt: '2026-10-28T06:50:00.000Z',
  },
  {
    id: 4,
    incidentCode: 'SC-20261028-0004',
    title: 'Ngập đoạn Đường N12 (từ giao lộ Đường D4 qua Đường D2 đến Đường Nguyễn Du)',
    description:
      'Đoạn Đường N12 bị ngập cục bộ dài khoảng 280m dọc theo mặt đường từ ngã tư Đường D4 qua Đường D3, Đường D2 đến giao lộ Nguyễn Du.',
    categoryId: 4,
    categoryCode: 'FLOODING',
    categoryName: 'Ngập nước đô thị',
    categoryColor: '#0284c7',
    slaHours: 12,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: 2,
    assignedOperatorName: 'Trần Quốc Bảo',
    latitude: 10.95955,
    longitude: 106.80698,
    address: 'Đường N12 (Đoạn từ Đường D4 đến Đường Nguyễn Du), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    roadSegmentLabel:
      'Tuyến Đường N12 (Đoạn từ giao lộ Đường D4 qua Đường D3, Đường D2 đến Đường Nguyễn Du — dài 280m)',
    routeCoordinates: [
      [10.95955, 106.80552],
      [10.95955, 106.80625],
      [10.95955, 106.80698],
      [10.95955, 106.8082],
      [10.95955, 106.80943],
    ],
    reportedTimestamp: '2026-10-27T16:10:00.000Z',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    aiPredictedCategory: 'FLOODING',
    aiConfidence: 94.2,
    aiPriority: 'HIGH',
    isSpam: false,
    spamScore: 2.1,
    aiAnalysisNote:
      'Phân loại tự động: Ngập đoạn đường trên trục Đường N12 (Độ tin cậy 94.2%).',
    operatorNote:
      'Đội thoát nước đang vớt rác miệng thu nước dọc tuyến Đường N12.',
    resolvedAt: null,
    primaryImageUrl: '/images/flooded_street_2.jpg',
    statusLogs: [
      {
        id: 401,
        incidentId: 4,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 5,
        changedByName: 'Nguyễn Văn An',
        note: 'Người dân gửi phản ánh đoạn đường ngập.',
        createdAt: '2026-10-27T16:10:00.000Z',
      },
      {
        id: 402,
        incidentId: 4,
        oldStatus: 'PENDING',
        newStatus: 'IN_PROGRESS',
        changedBy: 2,
        changedByName: 'Trần Quốc Bảo',
        note: 'Đang khơi thông cống thoát nước trên đoạn Đường N12.',
        createdAt: '2026-10-27T17:45:00.000Z',
      },
    ],
    createdAt: '2026-10-27T16:10:00.000Z',
    updatedAt: '2026-10-27T17:45:00.000Z',
  },
  {
    id: 5,
    incidentCode: 'SC-20261027-0005',
    title: 'Điểm ổ gà sụp mặt đường tại giao lộ Đường D2 - Đường N8',
    description:
      'Ngay trên mặt đường tại nút giao Đường D2 và Đường N8 (cạnh KTX Cao đẳng Mỹ thuật Trang trí) xuất hiện ổ gà sâu 15cm khiến người đi xe máy dễ bị trượt bánh.',
    categoryId: 5,
    categoryCode: 'ROAD_DAMAGE',
    categoryName: 'Mặt đường hư hỏng / Ổ gà',
    categoryColor: '#ca8a04',
    slaHours: 24,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: 2,
    assignedOperatorName: 'Trần Quốc Bảo',
    latitude: 10.95805,
    longitude: 106.80698,
    address: 'Giao lộ Đường D2 - Đường N8, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-27T10:30:00.000Z',
    status: 'PENDING',
    priority: 'MEDIUM',
    aiPredictedCategory: 'ROAD_DAMAGE',
    aiConfidence: 91.5,
    aiPriority: 'MEDIUM',
    isSpam: false,
    spamScore: 3.8,
    aiAnalysisNote:
      'Phân loại tự động: Điểm hư hỏng mặt đường / ổ gà (Độ tin cậy 91.5%).',
    primaryImageUrl: '/images/pothole_road.jpg',
    statusLogs: [
      {
        id: 501,
        incidentId: 5,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 5,
        changedByName: 'Nguyễn Văn An',
        note: 'Người dân gửi phản ánh ổ gà sụp mặt đường tại giao lộ D2 - N8.',
        createdAt: '2026-10-27T10:30:00.000Z',
      },
      {
        id: 502,
        incidentId: 5,
        oldStatus: 'PENDING',
        newStatus: 'PENDING',
        changedBy: 2,
        changedByName: 'Trần Quốc Bảo',
        note: 'Cán bộ Trần Quốc Bảo đã tiếp nhận phân công nhưng chưa xuống hiện trường xử lý (Quá hạn SLA 24h).',
        createdAt: '2026-10-27T11:00:00.000Z',
      },
    ],
    createdAt: '2026-10-27T10:30:00.000Z',
    updatedAt: '2026-10-27T10:30:00.000Z',
  },
  {
    id: 6,
    incidentCode: 'SC-20261026-0006',
    title: 'Điểm cây xanh gãy nhánh chắn mặt Đường D3 (cạnh Trường Song Ngữ Lạc Hồng)',
    description:
      'Nhánh cây lớn bị gãy sau cơn mưa giông nằm chắn phần đường xe chạy trên Đường D3 (giao lộ Đường N4).',
    categoryId: 3,
    categoryCode: 'FALLEN_TREE',
    categoryName: 'Cây xanh ngã đổ / Gãy cành',
    categoryColor: '#16a34a',
    slaHours: 6,
    reporterId: 6,
    reporterName: 'Phạm Hoàng Nam',
    reporterPhone: '0987654321',
    assignedOperatorId: 3,
    assignedOperatorName: 'Lê Thị Minh Châu',
    latitude: 10.9566,
    longitude: 106.80625,
    address: 'Đường D3 - Giao lộ N4 (Cạnh Trường Song Ngữ Lạc Hồng), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-26T09:15:00.000Z',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    aiPredictedCategory: 'FALLEN_TREE',
    aiConfidence: 93.0,
    aiPriority: 'HIGH',
    isSpam: false,
    spamScore: 2.9,
    aiAnalysisNote:
      'Phân loại tự động: Điểm cây xanh gãy đổ trên Đường D3 (Độ tin cậy 93.0%).',
    operatorNote: 'Đang cắt tỉa và thu dọn nhánh cây gãy trên Đường D3.',
    resolvedAt: null,
    primaryImageUrl: '/images/fallen_tree.jpg',
    statusLogs: [
      {
        id: 601,
        incidentId: 6,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 6,
        changedByName: 'Phạm Hoàng Nam',
        note: 'Người dân gửi phản ánh nhánh cây gãy chắn Đường D3.',
        createdAt: '2026-10-26T09:15:00.000Z',
      },
      {
        id: 602,
        incidentId: 6,
        oldStatus: 'PENDING',
        newStatus: 'IN_PROGRESS',
        changedBy: 3,
        changedByName: 'Lê Thị Minh Châu',
        note: 'Cán bộ Lê Thị Minh Châu đã tiếp nhận và điều đội cây xanh cắt tỉa tại hiện trường.',
        createdAt: '2026-10-26T09:45:00.000Z',
      },
    ],
    createdAt: '2026-10-26T09:15:00.000Z',
    updatedAt: '2026-10-27T08:00:00.000Z',
  },
  {
    id: 7,
    incidentCode: 'SC-20261028-0007',
    title: 'Điểm sự cố đèn chiếu sáng & dây cáp võng thấp tại Đường D3 - Đường N10',
    description:
      'Bó cáp bị đứt móc treo võng thấp và đèn đường chập chờn ngay tại nút giao Đường D3 và Đường N10.',
    categoryId: 7,
    categoryCode: 'STREET_LIGHT',
    categoryName: 'Sự cố chiếu sáng / Cáp điện',
    categoryColor: '#db2777',
    slaHours: 18,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: 4,
    assignedOperatorName: 'Võ Hoàng Hải',
    latitude: 10.95877,
    longitude: 106.80625,
    address: 'Giao lộ Đường D3 - Đường N10, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-28T09:05:00.000Z',
    status: 'PENDING',
    priority: 'HIGH',
    aiPredictedCategory: 'STREET_LIGHT',
    aiConfidence: 90.5,
    aiPriority: 'HIGH',
    isSpam: false,
    spamScore: 3.1,
    aiAnalysisNote:
      'Phân loại tự động: Điểm sự cố cáp điện / chiếu sáng (Độ tin cậy 90.5%).',
    primaryImageUrl: '/images/tangled_cables.jpg',
    statusLogs: [
      {
        id: 701,
        incidentId: 7,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 5,
        changedByName: 'Nguyễn Văn An',
        note: 'Người dân gửi phản ánh sự cố cáp điện và đèn chiếu sáng.',
        createdAt: '2026-10-28T09:05:00.000Z',
      },
      {
        id: 702,
        incidentId: 7,
        oldStatus: 'PENDING',
        newStatus: 'PENDING',
        changedBy: 4,
        changedByName: 'Võ Hoàng Hải',
        note: 'Cán bộ Võ Hoàng Hải đã tiếp nhận hồ sơ nhưng không thực hiện xử lý hiện trường (Quá hạn SLA 18h).',
        createdAt: '2026-10-28T09:20:00.000Z',
      },
    ],
    createdAt: '2026-10-28T09:05:00.000Z',
    updatedAt: '2026-10-28T09:05:00.000Z',
  },
  {
    id: 8,
    incidentCode: 'SC-20261028-0008',
    title: 'Điểm ứ đọng rác thải sinh hoạt tự phát tại giao lộ Đường D4 - Đường N6',
    description:
      'Rác thải sinh hoạt và bao tải xà bần để tràn xuống mép đường tại nút giao Đường D4 và Đường N6.',
    categoryId: 6,
    categoryCode: 'ILLEGAL_DUMPING',
    categoryName: 'Bãi rác tự phát / Ứ đọng rác',
    categoryColor: '#7c3aed',
    slaHours: 48,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: 3,
    assignedOperatorName: 'Lê Thị Minh Châu',
    latitude: 10.95737,
    longitude: 106.80552,
    address: 'Giao lộ Đường D4 - Đường N6, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-28T10:15:00.000Z',
    status: 'PENDING',
    priority: 'LOW',
    aiPredictedCategory: 'ILLEGAL_DUMPING',
    aiConfidence: 92.4,
    aiPriority: 'LOW',
    isSpam: false,
    spamScore: 2.2,
    aiAnalysisNote:
      'Phân loại tự động: Điểm bãi rác tự phát / ứ đọng rác thải (Độ tin cậy 92.4%).',
    primaryImageUrl: '/images/illegal_dumping.jpg',
    statusLogs: [
      {
        id: 801,
        incidentId: 8,
        oldStatus: null,
        newStatus: 'PENDING',
        changedBy: 5,
        changedByName: 'Nguyễn Văn An',
        note: 'Người dân gửi phản ánh bãi rác tự phát tại giao lộ D4 - N6.',
        createdAt: '2026-10-28T10:15:00.000Z',
      },
      {
        id: 802,
        incidentId: 8,
        oldStatus: 'PENDING',
        newStatus: 'PENDING',
        changedBy: 3,
        changedByName: 'Lê Thị Minh Châu',
        note: 'Cán bộ Lê Thị Minh Châu đã tiếp nhận hồ sơ nhưng chưa cử đội thu gom xử lý (Quá hạn SLA 48h).',
        createdAt: '2026-10-28T10:40:00.000Z',
      },
    ],
    createdAt: '2026-10-28T10:15:00.000Z',
    updatedAt: '2026-10-28T10:15:00.000Z',
  },
  {
    id: 9,
    incidentCode: 'SC-20261028-0009',
    title: 'Ảnh quảng cáo không liên quan hạ tầng Phường Trấn Biên',
    description: 'Nội dung spam quảng cáo giảm giá được hệ thống lọc tự động.',
    categoryId: 5,
    categoryCode: 'ROAD_DAMAGE',
    categoryName: 'Mặt đường hư hỏng / Ổ gà',
    categoryColor: '#ca8a04',
    slaHours: 24,
    reporterId: 5,
    reporterName: 'Nguyễn Văn An',
    reporterPhone: '0918123456',
    assignedOperatorId: null,
    assignedOperatorName: null,
    latitude: 10.95538,
    longitude: 106.8135,
    address: '10 Nguyễn Ái Quốc, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    reportedTimestamp: '2026-10-28T11:00:00.000Z',
    status: 'REJECTED',
    priority: 'LOW',
    aiPredictedCategory: 'ROAD_DAMAGE',
    aiConfidence: 19.2,
    aiPriority: 'LOW',
    isSpam: true,
    spamScore: 95.8,
    aiAnalysisNote:
      'Hệ thống lọc ảnh tự động: Phát hiện ảnh không hợp lệ / Spam (95.8%).',
    rejectionReason: 'Tự động từ chối do hình ảnh không hợp lệ (Spam).',
    primaryImageUrl:
      'https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=900&q=80',
    statusLogs: [],
    createdAt: '2026-10-28T11:00:00.000Z',
    updatedAt: '2026-10-28T11:00:00.000Z',
  },
  {
    id: 10,
    incidentCode: 'SC-20261025-0010',
    title: 'Điểm bong tróc mặt đường tại giao lộ Đường D2 - Đường N4 (Đã thảm nhựa khắc phục)',
    description:
      'Điểm mặt đường nhựa bị bong tróc tại ngã tư Đường D2 và Đường N4 đã được Đội duy tu Phường Trấn Biên dặm vá bê tông nhựa nóng hoàn tất.',
    categoryId: 5,
    categoryCode: 'ROAD_DAMAGE',
    categoryName: 'Mặt đường hư hỏng / Ổ gà',
    categoryColor: '#ca8a04',
    slaHours: 24,
    reporterId: 6,
    reporterName: 'Phạm Hoàng Nam',
    reporterPhone: '0987654321',
    assignedOperatorId: 2,
    assignedOperatorName: 'Trần Quốc Bảo',
    latitude: 10.9566,
    longitude: 106.80698,
    address: 'Giao lộ Đường D2 - Đường N4, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    reportedTimestamp: '2026-10-25T08:20:00.000Z',
    status: 'RESOLVED',
    priority: 'MEDIUM',
    aiPredictedCategory: 'ROAD_DAMAGE',
    aiConfidence: 93.7,
    aiPriority: 'MEDIUM',
    isSpam: false,
    spamScore: 1.9,
    aiAnalysisNote:
      'Phân loại tự động: Điểm mặt đường hư hỏng tại giao lộ D2 - N4 (Độ tin cậy 93.7%).',
    operatorNote:
      'Đã hoàn thành thảm nhựa nóng và nghiệm thu mặt đường an toàn tại ngã tư Đường D2 - N4.',
    resolvedAt: '2026-10-25T15:30:00.000Z',
    primaryImageUrl: '/images/pothole_road.jpg',
    statusLogs: [],
    createdAt: '2026-10-25T08:20:00.000Z',
    updatedAt: '2026-10-25T15:30:00.000Z',
  },
];

const localRiskWarnings: RiskWarningItem[] = [
  {
    id: 1,
    zoneCode: 'TB-01',
    zoneName: 'Tuyến đường Nguyễn Du (Đoạn từ ngã tư Đường N6 đến ngã tư Đường N14)',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    ward: 'Phường Trấn Biên',
    centerLat: 10.95877,
    centerLng: 106.80946,
    radiusMeters: 260,
    roadSegmentLabel:
      'Đoạn dọc theo mặt đường Nguyễn Du từ giao lộ N6 đến N14 (dài 260m)',
    routeCoordinates: [
      [10.95737, 106.80951],
      [10.95805, 106.80948],
      [10.95877, 106.80946],
      [10.95955, 106.80943],
      [10.9604, 106.80939],
    ],
    incidentCount: 3,
    dominantCategory: 'FLOODING',
    riskLevel: 'CRITICAL',
    warningMessage:
      'Tuyến đường Nguyễn Du thường xuyên ngập sâu 30-40cm dọc mặt đường dài 260m khi mưa lớn.',
    recommendedAction:
      'Khơi thông cống thu nước dọc tuyến đường Nguyễn Du và lắp nắp hố ga tại ngã tư N4.',
    isActive: true,
    updatedAt: '2026-10-28T13:30:00.000Z',
  },
  {
    id: 2,
    zoneCode: 'TB-02',
    zoneName: 'Tuyến Đường N12 (Đoạn từ giao lộ Đường D4 qua Đường D2 đến Đường Nguyễn Du)',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    ward: 'Phường Trấn Biên',
    centerLat: 10.95955,
    centerLng: 106.80698,
    radiusMeters: 280,
    roadSegmentLabel:
      'Đoạn dọc trục Đường N12 từ giao lộ D4 qua D3, D2 đến Nguyễn Du (dài 280m)',
    routeCoordinates: [
      [10.95955, 106.80552],
      [10.95955, 106.80625],
      [10.95955, 106.80698],
      [10.95955, 106.8082],
      [10.95955, 106.80943],
    ],
    incidentCount: 3,
    dominantCategory: 'FLOODING',
    riskLevel: 'HIGH',
    warningMessage:
      'Ghi nhận ngập cục bộ dọc mặt Đường N12 và ổ gà tại giao lộ Đường D2.',
    recommendedAction:
      'Nạo vét hệ thống cống thoát nước dọc Đường N12 và dặm vá mặt đường tại nút giao D2.',
    isActive: true,
    updatedAt: '2026-10-28T10:00:00.000Z',
  },
  {
    id: 3,
    zoneCode: 'TB-03',
    zoneName: 'Tuyến đường Nguyễn Ái Quốc - QL1K (Đoạn nút giao Huỳnh Văn Nghệ - MM Mega Market)',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    ward: 'Phường Trấn Biên',
    centerLat: 10.95538,
    centerLng: 106.8135,
    radiusMeters: 240,
    roadSegmentLabel:
      'Đoạn dọc theo mặt đường Nguyễn Ái Quốc - QL1K qua nút giao Huỳnh Văn Nghệ (dài 240m)',
    routeCoordinates: [
      [10.95542, 106.8121],
      [10.9554, 106.8128],
      [10.95538, 106.8135],
      [10.95535, 106.8143],
      [10.95532, 106.8151],
    ],
    incidentCount: 2,
    dominantCategory: 'SINKHOLE',
    riskLevel: 'CRITICAL',
    warningMessage:
      'Ghi nhận điểm sụt lún mặt đường nghiêm trọng trên trục giao thông chính Nguyễn Ái Quốc (QL1K).',
    recommendedAction:
      'Rào chắn khẩn cấp và bù bê tông nhựa nóng tại điểm sụp hố trên đường Nguyễn Ái Quốc.',
    isActive: true,
    updatedAt: '2026-10-28T08:15:00.000Z',
  },
];

const localAuditLogs: AuditLogItem[] = [
  {
    id: 1,
    actorId: 1,
    actorName: 'Nguyễn Minh Khoa',
    actionType: 'KHỞI TẠO HỆ THỐNG',
    targetTable: 'Users',
    targetId: 1,
    details: 'Đồng bộ dữ liệu danh mục hạ tầng và phân quyền người dùng.',
    createdAt: '2026-10-28T06:00:00.000Z',
  },
  {
    id: 2,
    actorId: 3,
    actorName: 'Lê Thị Minh Châu',
    actionType: 'CẬP NHẬT TRẠNG THÁI',
    targetTable: 'Incidents',
    targetId: 1,
    details: 'Tiếp nhận xử lý sự cố SC-20261028-0001 (Đang xử lý).',
    createdAt: '2026-10-28T07:35:00.000Z',
  },
];

let backendAvailable: boolean | null = null;
let lastSyncedVersion = 0;

async function syncFetchJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 10000,
): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const method = (options.method || 'GET').toUpperCase();
    const requestUrl =
      method === 'GET'
        ? `${API_BASE}${path}${path.includes('?') ? '&' : '?'}_t=${Date.now()}`
        : `${API_BASE}${path}`;
    const res = await fetch(requestUrl, {
      cache: 'no-store',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.success !== false) {
      return json.data as T;
    }
  } catch {
    // Fallback an toàn sang dữ liệu cục bộ nếu chạy offline/tĩnh
  }
  return null;
}

async function syncPullState(): Promise<void> {
  const remote = await syncFetchJson<{
    version: number;
    initialized: boolean;
    incidents: IncidentItem[];
    auditLogs: AuditLogItem[];
    users: UserProfile[];
  }>('/api/sync/state', {}, 12000);
  if (!remote) return;

  if (!remote.initialized) {
    const seeded = await syncFetchJson<{ version: number }>(
      '/api/sync/seed',
      {
        method: 'POST',
        body: JSON.stringify({
          incidents: localIncidents,
          auditLogs: localAuditLogs,
          users: localUsers,
        }),
      },
      12000,
    );
    if (seeded) {
      lastSyncedVersion = seeded.version;
    }
    return;
  }

  if (Array.isArray(remote.incidents) && remote.incidents.length > 0) {
    localIncidents.splice(0, localIncidents.length, ...remote.incidents);
  }
  if (Array.isArray(remote.auditLogs) && remote.auditLogs.length > 0) {
    localAuditLogs.splice(0, localAuditLogs.length, ...remote.auditLogs);
  }
  if (Array.isArray(remote.users) && remote.users.length > 0) {
    localUsers.splice(0, localUsers.length, ...remote.users);
  }
  lastSyncedVersion = remote.version;
}

async function syncPushCreateIncident(
  incident: IncidentItem,
): Promise<IncidentItem> {
  const payload = {
    method: 'POST',
    body: JSON.stringify({
      incident,
      auditLogs: localAuditLogs.slice(0, 1),
      users: localUsers,
    }),
  };
  let pushed = await syncFetchJson<{
    incident: IncidentItem;
    version: number;
  }>('/api/sync/create-incident', payload, 15000);
  if (!pushed) {
    pushed = await syncFetchJson<{
      incident: IncidentItem;
      version: number;
    }>('/api/sync/create-incident', payload, 15000);
  }
  if (pushed?.incident) {
    lastSyncedVersion = pushed.version;
    const idx = localIncidents.findIndex(
      (i) => i.incidentCode === incident.incidentCode || i.id === incident.id,
    );
    if (idx >= 0) {
      localIncidents[idx] = pushed.incident;
    }
    return pushed.incident;
  }
  return incident;
}

async function syncPushUpsert(incident?: IncidentItem): Promise<void> {
  const payload = {
    method: 'POST',
    body: JSON.stringify({
      incident,
      auditLogs: localAuditLogs,
      users: localUsers,
    }),
  };
  let pushed = await syncFetchJson<{ version: number }>(
    '/api/sync/upsert-incident',
    payload,
    12000,
  );
  if (!pushed) {
    pushed = await syncFetchJson<{ version: number }>(
      '/api/sync/upsert-incident',
      payload,
      12000,
    );
  }
  if (pushed) {
    lastSyncedVersion = pushed.version;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  fallbackFn: () => T,
): Promise<T> {
  if (backendAvailable === false) {
    return fallbackFn();
  }
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 300);

    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    clearTimeout(timer);

    const json = await response.json();
    if (response.ok && json.success !== false) {
      backendAvailable = true;
      return json.data as T;
    }
  } catch {
    backendAvailable = false;
  }
  return fallbackFn();
}

export const apiClient = {
  login: (email: string, password: string) =>
    request(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      () => {
        const lower = email.trim().toLowerCase();
        let found = localUsers.find((u) => u.email.toLowerCase() === lower);
        if (!found) {
          if (lower.includes('admin')) found = localUsers[0];
          else if (lower.includes('operator') || lower.includes('canbo'))
            found = localUsers[1];
          else found = localUsers[4];
        }
        currentActiveUser = found;
        return {
          accessToken: `local_jwt_${found.id}_${Date.now()}`,
          user: found,
          executedStoredProcedure: 'dbo.sp_Auth_GetUserByEmail',
        };
      },
    ),

  requestRegistrationOtp: async (payload: {
    phone: string;
    email: string;
    citizenIdNumber: string;
  }) => {
    const cleanCccd = payload.citizenIdNumber.trim();
    const cleanPhone = payload.phone.trim();
    const cleanEmail = payload.email.trim().toLowerCase();

    if (!/^\d{12}$/.test(cleanCccd)) {
      return Promise.reject(
        new Error('Số Căn cước công dân (CCCD) phải gồm đúng 12 chữ số.'),
      );
    }
    if (!/^0\d{9,10}$/.test(cleanPhone)) {
      return Promise.reject(
        new Error('Số điện thoại không đúng định dạng (10 chữ số bắt đầu bằng 0).'),
      );
    }
    if (localUsers.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return Promise.reject(
        new Error('Email này đã được đăng ký trong hệ thống.'),
      );
    }
    const cccdHash = await sha256Hex(cleanCccd);
    const maskedCccd = maskCitizenId(cleanCccd);
    if (
      localUsers.some(
        (u) =>
          u.citizenIdNumber === cleanCccd ||
          u.citizenIdNumber === maskedCccd ||
          (u as UserProfile & { citizenIdHash?: string }).citizenIdHash === cccdHash,
      )
    ) {
      return Promise.reject(
        new Error(
          'Số CCCD này đã được định danh cho một tài khoản khác trong hệ thống.',
        ),
      );
    }

    const generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    pendingOtpStore.set(cleanPhone, {
      otpCode: generatedOtp,
      citizenIdNumber: cleanCccd,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    return Promise.resolve({
      otpSent: true,
      demoOtpCode: generatedOtp,
      expiresInSeconds: 120,
      message: `Đã gửi mã OTP 6 chữ số tới số điện thoại ${maskPhone(cleanPhone)} để xác thực định danh CCCD ${maskedCccd}.`,
    });
  },

  register: (payload: {
    fullName: string;
    email: string;
    phone: string;
    citizenIdNumber: string;
    otpCode: string;
    password: string;
    assignedDistrict?: string;
  }) =>
    request(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const cleanPhone = payload.phone.trim();
        const cleanCccd = payload.citizenIdNumber.trim();
        const cleanOtp = payload.otpCode.trim();

        if (!/^\d{12}$/.test(cleanCccd)) {
          throw new Error(
            'Số Căn cước công dân (CCCD) phải gồm đúng 12 chữ số.',
          );
        }

        const storedOtp = pendingOtpStore.get(cleanPhone);
        if (!storedOtp || storedOtp.otpCode !== cleanOtp) {
          throw new Error(
            'Mã xác thực OTP không chính xác hoặc đã hết hạn. Vui lòng kiểm tra lại.',
          );
        }

        pendingOtpStore.delete(cleanPhone);
        const protectedCccd = maskCitizenId(cleanCccd);
        const protectedPhone = maskPhone(cleanPhone);

        const newUser: UserProfile = {
          id: localUsers.length + 1,
          fullName: payload.fullName.trim(),
          email: payload.email.trim().toLowerCase(),
          phone: protectedPhone,
          citizenIdNumber: protectedCccd,
          isIdentityVerified: true,
          spamViolationCount: 0,
          role: 'CITIZEN',
          assignedDistrict: payload.assignedDistrict || 'Quận 1',
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        localUsers.push(newUser);
        localAuditLogs.unshift({
          id: localAuditLogs.length + 1,
          actorId: newUser.id,
          actorName: newUser.fullName,
          actionType: 'REGISTER_USER_EKYC',
          targetTable: 'Users',
          targetId: newUser.id,
          details: `Đăng ký tài khoản công dân (Đã mã hóa & xác thực OTP, CCCD ${protectedCccd} - SĐT ${protectedPhone})`,
          createdAt: newUser.createdAt,
        });
        currentActiveUser = newUser;
        return {
          accessToken: `local_jwt_${newUser.id}_${Date.now()}`,
          user: newUser,
          executedStoredProcedure: 'dbo.sp_Auth_RegisterUser',
        };
      },
    ),

  getMe: () =>
    request('/api/auth/me', {}, () => currentActiveUser),

  getPublicCategories: () =>
    request('/api/incidents/categories', {}, () => [...localCategories]),

  analyzeImage: (payload: {
    imageBase64?: string;
    imageUrl?: string;
    filename?: string;
    title?: string;
    description?: string;
    userSelectedCategory?: string;
    latitude?: number;
    longitude?: number;
  }) =>
    request<AiAnalysisResponse>(
      '/api/incidents/analyze-image',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const text = `${payload.title || ''} ${payload.description || ''}`.toLowerCase();
        const isSpam =
          text.includes('spam') ||
          text.includes('quảng cáo') ||
          text.includes('meme') ||
          text.includes('casino');

        let cat = localCategories.find(
          (c) => c.code === payload.userSelectedCategory,
        );
        if (text.includes('sụt lún') || text.includes('hố'))
          cat = localCategories[0];
        else if (text.includes('nắp cống') || text.includes('hố ga'))
          cat = localCategories[1];
        else if (text.includes('cây')) cat = localCategories[2];
        else if (text.includes('ngập')) cat = localCategories[3];
        else if (text.includes('rác')) cat = localCategories[5];
        if (!cat) cat = localCategories[4];

        return {
          predicted_category: cat.code,
          predicted_category_name: cat.name,
          confidence: isSpam ? 21.5 : 94.6,
          priority: isSpam ? 'LOW' : cat.defaultPriority,
          sla_hours: cat.slaHours,
          is_spam: isSpam,
          spam_score: isSpam ? 94.8 : 2.1,
          spam_reasons: isSpam
            ? ['Hình ảnh không liên quan đến hạ tầng kỹ thuật đô thị']
            : [],
          analysis_note: isSpam
            ? 'Phát hiện hình ảnh không hợp lệ hoặc nội dung quảng cáo/spam.'
            : `Nhận diện sự cố: ${cat.name} (Độ chính xác: 94.6%). Đề xuất mức độ ưu tiên: ${cat.defaultPriority}.`,
          recommended_action:
            'Điều phối đơn vị phụ trách khu vực kiểm tra hiện trường và xử lý theo quy trình.',
          processing_time_ms: 45,
          model_version: 'v2.4',
        };
      },
    ),

  createIncident: async (payload: {
    title: string;
    description: string;
    categoryId: number;
    priority?: IncidentPriority;
    latitude: number;
    longitude: number;
    address: string;
    ward?: string;
    district: string;
    roadSegmentLabel?: string;
    routeCoordinates?: Array<[number, number]>;
    reportedTimestamp?: string;
    imageUrl?: string;
    imageBase64?: string;
    filename?: string;
    reporterId?: number;
    reporterName?: string;
    reporterPhone?: string;
    reporterCitizenId?: string;
  }) => {
    const res = await request(
      '/api/incidents',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const text = `${payload.title} ${payload.description}`.toLowerCase();
        const isSpam =
          text.includes('spam') ||
          text.includes('quảng cáo') ||
          text.includes('meme');
        const cat =
          localCategories.find((c) => c.id === Number(payload.categoryId)) ||
          localCategories[0];
        const newId = localIncidents.length + 1;
        const now = payload.reportedTimestamp || new Date().toISOString();

        // Snapshot người gửi tại thời điểm bấm nút (tránh race condition khi chuyển role nhanh)
        const fallbackCitizen =
          currentActiveUser.role === 'CITIZEN'
            ? currentActiveUser
            : localUsers.find((u) => u.role === 'CITIZEN') || currentActiveUser;
        const reporterId = payload.reporterId ?? fallbackCitizen.id;
        const reporterAccount =
          localUsers.find((u) => u.id === reporterId) || fallbackCitizen;
        const reporterName = payload.reporterName || reporterAccount.fullName;
        const reporterPhone = payload.reporterPhone || reporterAccount.phone;
        const reporterCitizenId =
          payload.reporterCitizenId ||
          reporterAccount.citizenIdNumber ||
          '079201005678';

        // Giao trực tiếp hồ sơ mới tới Cán bộ tiếp nhận hiện trường Trần Quốc Bảo (canbo@dothi.gov.vn)
        const assignedOperator =
          localUsers.find((u) => u.role === 'OPERATOR') || localUsers[1];

        if (isSpam) {
          if (reporterAccount) {
            reporterAccount.spamViolationCount =
              (reporterAccount.spamViolationCount || 0) + 1;
            localAuditLogs.unshift({
              id: localAuditLogs.length + 1,
              actorId: reporterAccount.id,
              actorName: reporterAccount.fullName,
              actionType: 'SPAM_VIOLATION_DETECTED',
              targetTable: 'Incidents',
              targetId: newId,
              details: `Cảnh báo phản ánh giả mạo/quậy phá từ công dân ${reporterAccount.fullName} (CCCD: ${reporterCitizenId}, SĐT: ${reporterPhone}). Tổng vi phạm: ${reporterAccount.spamViolationCount} lần.`,
              createdAt: now,
            });
          }
        }

        const created: IncidentItem = enrichIncidentWithReporter({
          id: newId,
          incidentCode: `SC-20261029-${String(newId).padStart(4, '0')}`,
          title: payload.title,
          description: payload.description,
          categoryId: cat.id,
          categoryCode: cat.code,
          categoryName: cat.name,
          categoryColor: cat.colorHex,
          slaHours: cat.slaHours,
          reporterId,
          reporterName,
          reporterPhone,
          reporterCitizenId,
          reporterIsVerified: reporterAccount.isIdentityVerified ?? true,
          reporterSpamViolations: reporterAccount.spamViolationCount || 0,
          assignedOperatorId: isSpam ? null : assignedOperator.id,
          assignedOperatorName: isSpam ? null : assignedOperator.fullName,
          latitude: Number(payload.latitude),
          longitude: Number(payload.longitude),
          address: payload.address,
          ward: payload.ward || 'Phường Trấn Biên',
          district: payload.district,
          roadSegmentLabel: payload.roadSegmentLabel,
          routeCoordinates: payload.routeCoordinates,
          reportedTimestamp: now,
          status: isSpam ? 'REJECTED' : 'PENDING',
          priority: isSpam
            ? 'LOW'
            : payload.priority || cat.defaultPriority,
          aiPredictedCategory: cat.code,
          aiConfidence: isSpam ? 19.5 : 94.8,
          aiPriority: isSpam
            ? 'LOW'
            : payload.priority || cat.defaultPriority,
          isSpam,
          spamScore: isSpam ? 95.2 : 1.9,
          aiAnalysisNote: isSpam
            ? 'Hệ thống tự động từ chối do phát hiện ảnh không hợp lệ (Spam) và ghi nhận vi phạm vào hồ sơ CCCD của người gửi.'
            : `Phân loại tự động: ${cat.name} (Độ tin cậy 94.8%).`,
          primaryImageUrl:
            payload.imageUrl ||
            payload.imageBase64 ||
            '/images/pothole_road.jpg',
          statusLogs: [
            {
              id: Date.now(),
              incidentId: newId,
              oldStatus: null,
              newStatus: isSpam ? 'REJECTED' : 'PENDING',
              changedBy: reporterId,
              changedByName: reporterName,
              note: isSpam
                ? 'Tự động từ chối do ảnh không hợp lệ và ghi nhận cảnh báo vi phạm theo CCCD.'
                : `Người dân chụp ảnh gửi kèm GPS. Hệ thống đã chuyển tự động tới Cán bộ ${assignedOperator.fullName} (${assignedOperator.department || 'Đội duy tu Phường Trấn Biên'}) tiếp nhận tức thời.`,
              createdAt: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        });

        localIncidents.unshift(created);

        return {
          incident: created,
          aiAnalysis: {
            predicted_category: cat.code,
            predicted_category_name: cat.name,
            confidence: created.aiConfidence || 94.8,
            priority: created.priority,
            sla_hours: cat.slaHours,
            is_spam: isSpam,
            spam_score: created.spamScore,
            spam_reasons: [],
            analysis_note: created.aiAnalysisNote || '',
            recommended_action: 'Đã ghi nhận vào hệ thống điều phối.',
            processing_time_ms: 42,
            model_version: 'v2.4',
          },
          executedStoredProcedure: 'dbo.sp_Incident_Create',
        };
      },
    );
    res.incident = await syncPushCreateIncident(res.incident);
    return res;
  },

  getIncidents: async (
    params?: Record<string, string | number | boolean | undefined>,
  ) => {
    await syncPullState();
    const search = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          search.append(k, String(v));
        }
      });
    }
    return request(
      `/api/incidents?${search.toString()}`,
      {},
      () => ({
        items: localIncidents.map(enrichIncidentWithReporter),
        totalCount: localIncidents.length,
        pageNumber: 1,
        pageSize: -1,
        totalPages: 1,
        executedStoredProcedure: 'dbo.sp_Incident_GetList',
      }),
    );
  },

  getIncidentDetail: (id: number) =>
    request(`/api/incidents/${id}`, {}, () => {
      const item =
        localIncidents.find((i) => i.id === Number(id)) || localIncidents[0];
      return {
        incident: enrichIncidentWithReporter(item),
        executedStoredProcedure: 'dbo.sp_Incident_GetDetailById',
      };
    }),

  penalizeReporterAccount: async (payload: {
    reporterId: number;
    incidentCode: string;
    lockAccount: boolean;
    reason: string;
  }) => {
    const targetUser = localUsers.find((u) => u.id === payload.reporterId);
    if (targetUser) {
      targetUser.spamViolationCount = (targetUser.spamViolationCount || 0) + 1;
      if (payload.lockAccount) {
        targetUser.isActive = false;
      }
      localAuditLogs.unshift({
        id: localAuditLogs.length + 1,
        actorId: currentActiveUser.id,
        actorName: currentActiveUser.fullName,
        actionType: payload.lockAccount
          ? 'LOCK_MALICIOUS_CITIZEN'
          : 'WARN_MALICIOUS_CITIZEN',
        targetTable: 'Users',
        targetId: targetUser.id,
        details: `Xử lý phản ánh sai sự thật/quậy phá (${payload.incidentCode}) đối với công dân ${targetUser.fullName} - CCCD: ${targetUser.citizenIdNumber || 'N/A'} - SĐT: ${targetUser.phone}. Lý do: ${payload.reason}. ${payload.lockAccount ? 'Đã khóa tài khoản.' : 'Đã ghi nhận cảnh cáo.'}`,
        createdAt: new Date().toISOString(),
      });
      await syncPushUpsert(undefined);
    }
    return {
      success: true,
      user: targetUser,
    };
  },

  updateIncidentStatus: async (
    id: number,
    payload: {
      newStatus: IncidentStatus;
      priority?: IncidentPriority;
      operatorNote?: string;
      rejectionReason?: string;
      resolutionImageUrl?: string;
    },
  ) => {
    const res = await request(
      `/api/incidents/${id}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
      () => {
        const item =
          localIncidents.find((i) => i.id === Number(id)) || localIncidents[0];
        const oldStatus = item.status;
        item.status = payload.newStatus;
        if (payload.priority) item.priority = payload.priority;
        if (payload.operatorNote) item.operatorNote = payload.operatorNote;
        if (payload.newStatus === 'REJECTED') {
          item.rejectionReason =
            payload.rejectionReason ||
            payload.operatorNote ||
            item.rejectionReason ||
            'Phản ánh đã bị từ chối xử lý.';
          item.resolutionImageUrl = undefined;
          item.resolvedAt = null;
        } else if (payload.newStatus === 'RESOLVED') {
          if (payload.resolutionImageUrl) {
            item.resolutionImageUrl = payload.resolutionImageUrl;
          } else if (!item.resolutionImageUrl) {
            item.resolutionImageUrl = '/images/repaired_road.jpg';
          }
          item.resolvedAt = new Date().toISOString();
          item.rejectionReason = null;
        } else {
          item.resolutionImageUrl = undefined;
          item.resolvedAt = null;
          item.rejectionReason = null;
        }
        if (currentActiveUser.role === 'OPERATOR' || !item.assignedOperatorName) {
          item.assignedOperatorId = currentActiveUser.id;
          item.assignedOperatorName = currentActiveUser.fullName;
        }
        item.updatedAt = new Date().toISOString();
        item.statusLogs = item.statusLogs || [];
        item.statusLogs.push({
          id: Date.now(),
          incidentId: item.id,
          oldStatus,
          newStatus: payload.newStatus,
          changedBy: currentActiveUser.id,
          changedByName: currentActiveUser.fullName,
          changedByRole: currentActiveUser.role,
          note:
            payload.operatorNote ||
            payload.rejectionReason ||
            `Cập nhật trạng thái sang ${payload.newStatus}`,
          createdAt: item.updatedAt,
        });
        return {
          incident: enrichIncidentWithReporter(item),
          executedStoredProcedure: 'dbo.sp_Incident_UpdateStatus',
        };
      },
    );
    await syncPushUpsert(res.incident);
    return res;
  },

  urgeIncidentOperator: async (
    incidentId: number,
    payload: {
      note: string;
      reassignToOperatorId?: number;
      escalatePriority?: boolean;
    },
  ) => {
    const res = await request(
      `/api/incidents/${incidentId}/urge`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const item =
          localIncidents.find((i) => i.id === Number(incidentId)) ||
          localIncidents[0];
        const now = new Date().toISOString();
        const prevOperatorName = item.assignedOperatorName || 'Chưa phân công';

        let reassignedToName: string | null = null;
        if (
          payload.reassignToOperatorId &&
          payload.reassignToOperatorId !== item.assignedOperatorId
        ) {
          const newOp = localUsers.find(
            (u) => u.id === Number(payload.reassignToOperatorId),
          );
          if (newOp) {
            item.assignedOperatorId = newOp.id;
            item.assignedOperatorName = newOp.fullName;
            reassignedToName = newOp.fullName;
          }
        }

        if (payload.escalatePriority && item.priority !== 'CRITICAL') {
          item.priority = 'CRITICAL';
        }

        item.urgeCount = (item.urgeCount || 0) + 1;
        item.lastUrgedAt = now;
        item.lastUrgeNote = payload.note;
        item.lastUrgedByName = currentActiveUser.fullName;
        item.updatedAt = now;

        const targetOpName = item.assignedOperatorName || prevOperatorName;
        const logNote = reassignedToName
          ? `[LỆNH ĐÔN ĐỐC LẦN ${item.urgeCount} • ĐIỀU CHUYỂN CÁN BỘ] ${currentActiveUser.fullName} (Quản lý cấp trên) đã chuyển hồ sơ từ ${prevOperatorName} sang ${reassignedToName}. Chỉ đạo: ${payload.note}`
          : `[LỆNH ĐÔN ĐỐC LẦN ${item.urgeCount}] ${currentActiveUser.fullName} (Quản lý cấp trên) nhắc nhở Cán bộ ${targetOpName}: ${payload.note}`;

        item.statusLogs = item.statusLogs || [];
        item.statusLogs.push({
          id: Date.now(),
          incidentId: item.id,
          oldStatus: item.status,
          newStatus: item.status,
          changedBy: currentActiveUser.id,
          changedByName: currentActiveUser.fullName,
          changedByRole: currentActiveUser.role,
          note: logNote,
          createdAt: now,
        });

        localAuditLogs.unshift({
          id: localAuditLogs.length + 1,
          actorId: currentActiveUser.id,
          actorName: currentActiveUser.fullName,
          actionType: reassignedToName
            ? 'SUPERVISOR_REASSIGN_OPERATOR'
            : 'SUPERVISOR_URGE_OPERATOR',
          targetTable: 'Incidents',
          targetId: item.id,
          details: `${item.incidentCode} - ${logNote}`,
          createdAt: now,
        });

        return {
          incident: enrichIncidentWithReporter(item),
          executedStoredProcedure: 'dbo.sp_Incident_UrgeOperator',
        };
      },
    );
    await syncPushUpsert(res.incident);
    return res;
  },

  requestHigherEscalation: async (
    incidentId: number,
    payload: {
      targetAgency: string;
      reason: string;
      safetyMeasureNote: string;
    },
  ) => {
    const res = await request(
      `/api/incidents/${incidentId}/escalate-request`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const item =
          localIncidents.find((i) => i.id === Number(incidentId)) ||
          localIncidents[0];
        const now = new Date().toISOString();
        const oldStatus = item.status;

        if (item.status === 'PENDING') {
          item.status = 'IN_PROGRESS';
        }
        item.escalationStatus = 'REQUESTED_BY_OPERATOR';
        item.escalationTargetAgency = payload.targetAgency;
        item.escalationReason = payload.reason;
        item.escalationRequestedByName = currentActiveUser.fullName;
        item.escalationAt = now;
        item.operatorNote = `${payload.safetyMeasureNote} (Đang trình Lãnh đạo Phường xét duyệt chuyển cấp trên: ${payload.targetAgency})`;
        item.updatedAt = now;

        const noteText = `[KIẾN NGHỊ CHUYỂN CẤP TRÊN] Cán bộ ${currentActiveUser.fullName} báo cáo sự cố vượt thẩm quyền/khả năng cấp Phường. Lý do: ${payload.reason}. Đề xuất chuyển: ${payload.targetAgency}. Đã xử lý tạm: ${payload.safetyMeasureNote}`;
        item.statusLogs = item.statusLogs || [];
        item.statusLogs.push({
          id: Date.now(),
          incidentId: item.id,
          oldStatus,
          newStatus: item.status,
          changedBy: currentActiveUser.id,
          changedByName: currentActiveUser.fullName,
          changedByRole: currentActiveUser.role,
          note: noteText,
          createdAt: now,
        });

        localAuditLogs.unshift({
          id: localAuditLogs.length + 1,
          actorId: currentActiveUser.id,
          actorName: currentActiveUser.fullName,
          actionType: 'OPERATOR_REQUEST_ESCALATION',
          targetTable: 'Incidents',
          targetId: item.id,
          details: `${item.incidentCode} - ${noteText}`,
          createdAt: now,
        });

        return {
          incident: enrichIncidentWithReporter(item),
          executedStoredProcedure: 'dbo.sp_Incident_RequestEscalation',
        };
      },
    );
    await syncPushUpsert(res.incident);
    return res;
  },

  decideHigherEscalation: async (
    incidentId: number,
    payload: {
      decision: 'APPROVE' | 'RETURN';
      targetAgency?: string;
      directiveNote: string;
    },
  ) => {
    const res = await request(
      `/api/incidents/${incidentId}/escalate-decide`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      () => {
        const item =
          localIncidents.find((i) => i.id === Number(incidentId)) ||
          localIncidents[0];
        const now = new Date().toISOString();
        const agency =
          payload.targetAgency ||
          item.escalationTargetAgency ||
          HIGHER_AUTHORITIES[0];

        if (payload.decision === 'APPROVE') {
          const dispatchCode = `CV-TB-2026-${String(item.id).padStart(4, '0')}`;
          if (item.status === 'PENDING') {
            item.status = 'IN_PROGRESS';
          }
          item.escalationStatus = 'ESCALATED_TO_HIGHER_AUTHORITY';
          item.escalationTargetAgency = agency;
          item.escalationDispatchCode = dispatchCode;
          item.escalationApprovedByName = currentActiveUser.fullName;
          item.escalationAt = now;
          item.operatorNote = `Sự cố ngoài tầm xử lý cấp Phường — Đã chuyển chính thức lên ${agency} (Số công văn: ${dispatchCode}). Chỉ đạo: ${payload.directiveNote}`;
          item.updatedAt = now;

          const noteText = `[CHUYỂN CẤP TRÊN CHÍNH THỨC • ${dispatchCode}] ${currentActiveUser.fullName} (Lãnh đạo UBND Phường) đã ký chuyển hồ sơ lên ${agency}. Ghi chú: ${payload.directiveNote}`;
          item.statusLogs = item.statusLogs || [];
          item.statusLogs.push({
            id: Date.now(),
            incidentId: item.id,
            oldStatus: item.status,
            newStatus: item.status,
            changedBy: currentActiveUser.id,
            changedByName: currentActiveUser.fullName,
            changedByRole: currentActiveUser.role,
            note: noteText,
            createdAt: now,
          });

          localAuditLogs.unshift({
            id: localAuditLogs.length + 1,
            actorId: currentActiveUser.id,
            actorName: currentActiveUser.fullName,
            actionType: 'SUPERVISOR_ESCALATE_HIGHER_LEVEL',
            targetTable: 'Incidents',
            targetId: item.id,
            details: `${item.incidentCode} - ${noteText}`,
            createdAt: now,
          });
        } else {
          item.escalationStatus = 'RETURNED_TO_WARD';
          item.escalationApprovedByName = currentActiveUser.fullName;
          item.escalationAt = now;
          item.operatorNote = `Lãnh đạo Phường không chuyển cấp trên — Yêu cầu cán bộ Phường tiếp tục xử lý: ${payload.directiveNote}`;
          item.updatedAt = now;

          const noteText = `[TRẢ LẠI CẤP PHƯỜNG] ${currentActiveUser.fullName} đánh giá sự cố trong tầm xử lý của Phường, yêu cầu cán bộ ${item.assignedOperatorName || 'phụ trách'} tiếp tục thực hiện: ${payload.directiveNote}`;
          item.statusLogs = item.statusLogs || [];
          item.statusLogs.push({
            id: Date.now(),
            incidentId: item.id,
            oldStatus: item.status,
            newStatus: item.status,
            changedBy: currentActiveUser.id,
            changedByName: currentActiveUser.fullName,
            changedByRole: currentActiveUser.role,
            note: noteText,
            createdAt: now,
          });

          localAuditLogs.unshift({
            id: localAuditLogs.length + 1,
            actorId: currentActiveUser.id,
            actorName: currentActiveUser.fullName,
            actionType: 'SUPERVISOR_RETURN_ESCALATION',
            targetTable: 'Incidents',
            targetId: item.id,
            details: `${item.incidentCode} - ${noteText}`,
            createdAt: now,
          });
        }

        return {
          incident: enrichIncidentWithReporter(item),
          executedStoredProcedure: 'dbo.sp_Incident_DecideEscalation',
        };
      },
    );
    await syncPushUpsert(res.incident);
    return res;
  },

  submitCitizenRating: async (
    incidentId: number,
    payload: { rating: number; feedback: string },
  ) => {
    const item = localIncidents.find((i) => i.id === Number(incidentId));
    if (item) {
      item.citizenRating = payload.rating;
      item.citizenFeedback = payload.feedback;
      localAuditLogs.unshift({
        id: localAuditLogs.length + 1,
        actorId: currentActiveUser.id,
        actorName: currentActiveUser.fullName,
        actionType: 'CITIZEN_RATE_RESOLUTION',
        targetTable: 'Incidents',
        targetId: item.id,
        details: `Người dân đánh giá kết quả khắc phục hồ sơ ${item.incidentCode}: ${payload.rating}/5 sao - "${payload.feedback}"`,
        createdAt: new Date().toISOString(),
      });
      await syncPushUpsert(item);
    }
    return {
      incident: item ? enrichIncidentWithReporter(item) : null,
    };
  },

  upvoteDuplicateIncident: async (incidentId: number) => {
    const item = localIncidents.find((i) => i.id === Number(incidentId));
    if (item) {
      item.upvoteCount = (item.upvoteCount || 1) + 1;
      if (item.upvoteCount >= 3 && item.priority !== 'CRITICAL') {
        item.priority = 'CRITICAL';
      }
      item.statusLogs = item.statusLogs || [];
      item.statusLogs.push({
        id: Date.now(),
        incidentId: item.id,
        oldStatus: item.status,
        newStatus: item.status,
        changedBy: currentActiveUser.id,
        changedByName: currentActiveUser.fullName,
        note: `Người dân ${currentActiveUser.fullName} (CCCD: ${currentActiveUser.citizenIdNumber || '079201005678'}) xác nhận bổ sung sự cố tại hiện trường (Tổng: ${item.upvoteCount} người xác nhận).`,
        createdAt: new Date().toISOString(),
      });
      await syncPushUpsert(item);
    }
    return {
      incident: item ? enrichIncidentWithReporter(item) : null,
    };
  },

  getHeatmapData: (params?: {
    district?: string;
    categoryId?: number;
    includeResolved?: boolean;
  }) => {
    const search = new URLSearchParams();
    if (params?.district) search.append('district', params.district);
    if (params?.categoryId)
      search.append('categoryId', String(params.categoryId));
    if (params?.includeResolved !== undefined)
      search.append('includeResolved', String(params.includeResolved));

    return request(
      `/api/gis-analytics/heatmap?${search.toString()}`,
      {},
      () => ({
        heatmapPoints: localIncidents
          .filter((i) => !i.isSpam)
          .map((i) => ({
            id: i.id,
            incidentCode: i.incidentCode,
            title: i.title,
            latitude: i.latitude,
            longitude: i.longitude,
            address: i.address,
            ward: i.ward || undefined,
            district: i.district,
            status: i.status,
            priority: i.priority,
            categoryCode: i.categoryCode,
            categoryName: i.categoryName,
            categoryColor: i.categoryColor,
            reportedTimestamp: i.reportedTimestamp,
            heatIntensity:
              i.priority === 'CRITICAL' ? 1.0 : i.priority === 'HIGH' ? 0.8 : 0.5,
            primaryImageUrl: i.primaryImageUrl || undefined,
            roadSegmentLabel: i.roadSegmentLabel || undefined,
            routeCoordinates: i.routeCoordinates,
          })),
        riskWarnings: [...localRiskWarnings],
        executedStoredProcedure: 'dbo.sp_GIS_GetHeatmapAndHotspots',
      }),
    );
  },

  getDashboardStats: () =>
    request<DashboardStatsResponse>('/api/gis-analytics/dashboard', {}, () => {
      const valid = localIncidents.filter((i) => !i.isSpam);
      const pendingCount = valid.filter((i) => i.status === 'PENDING').length;
      const inProgressCount = valid.filter(
        (i) => i.status === 'IN_PROGRESS',
      ).length;
      const resolvedCount = valid.filter((i) => i.status === 'RESOLVED').length;
      const rejectedOrSpamCount = localIncidents.filter(
        (i) => i.isSpam || i.status === 'REJECTED',
      ).length;
      const urgentOpenCount = valid.filter(
        (i) =>
          (i.priority === 'CRITICAL' || i.priority === 'HIGH') &&
          i.status !== 'RESOLVED',
      ).length;

      return {
        kpi: {
          totalReports: localIncidents.length,
          pendingCount,
          inProgressCount,
          resolvedCount,
          rejectedOrSpamCount,
          urgentOpenCount,
          resolutionRatePercent: 78,
          avgResponseHours: 4.2,
        },
        byCategory: localCategories.map((c) => {
          const items = valid.filter((i) => i.categoryId === c.id);
          return {
            categoryId: c.id,
            categoryCode: c.code,
            categoryName: c.name,
            colorHex: c.colorHex,
            totalCount: items.length,
            resolvedCount: items.filter((i) => i.status === 'RESOLVED').length,
          };
        }),
        byDistrict: [
          'KV Văn Miếu Trấn Biên - Bửu Long',
          'KV Đường Nguyễn Ái Quốc - Quang Vinh',
          'KV Đường Cách Mạng Tháng 8 - Hòa Bình',
          'KV Đường Hà Huy Giáp - Thanh Bình',
          'KV Đường Võ Thị Sáu - Trung Dũng',
          'KV Cầu Hóa An - Đặng Văn Trơn',
        ].map((d) => {
          const items = valid.filter((i) => i.district === d);
          return {
            district: d,
            totalCount: items.length,
            resolvedCount: items.filter((i) => i.status === 'RESOLVED').length,
            activeCount: items.filter(
              (i) => i.status === 'PENDING' || i.status === 'IN_PROGRESS',
            ).length,
            criticalCount: items.filter((i) => i.priority === 'CRITICAL')
              .length,
          };
        }),
        trendByDate: [
          { date: '23/10', reported: 11, resolved: 9, spamBlocked: 1 },
          { date: '24/10', reported: 9, resolved: 8, spamBlocked: 1 },
          { date: '25/10', reported: 14, resolved: 11, spamBlocked: 2 },
          { date: '26/10', reported: 12, resolved: 10, spamBlocked: 1 },
          { date: '27/10', reported: 16, resolved: 12, spamBlocked: 2 },
          { date: '28/10', reported: 15, resolved: 11, spamBlocked: 1 },
          {
            date: '29/10',
            reported: localIncidents.length + 6,
            resolved: resolvedCount + 8,
            spamBlocked: rejectedOrSpamCount,
          },
        ],
        executedStoredProcedure: 'dbo.sp_Analytics_GetDashboardStats',
      };
    }),

  getAdminUsers: () =>
    request('/api/admin/users?pageSize=-1', {}, () => ({
      items: [...localUsers],
      totalCount: localUsers.length,
      executedStoredProcedure: 'dbo.sp_Admin_GetUsers',
    })),

  upsertUser: (payload: {
    userId?: number;
    fullName: string;
    email: string;
    phone: string;
    password?: string;
    role: UserRole;
    assignedDistrict?: string;
    department?: string;
    isActive: boolean;
  }) =>
    request(
      '/api/admin/users',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      () => {
        let user = localUsers.find((u) => u.id === payload.userId);
        if (user) {
          Object.assign(user, payload);
        } else {
          user = {
            id: localUsers.length + 1,
            fullName: payload.fullName,
            email: payload.email,
            phone: payload.phone,
            role: payload.role,
            assignedDistrict: payload.assignedDistrict,
            department: payload.department,
            isActive: payload.isActive,
            createdAt: new Date().toISOString(),
          };
          localUsers.push(user);
        }
        return {
          user,
          executedStoredProcedure: 'dbo.sp_Admin_UpsertUser',
        };
      },
    ),

  getAdminCategories: () =>
    request('/api/admin/categories?pageSize=-1', {}, () => ({
      items: [...localCategories],
      totalCount: localCategories.length,
      executedStoredProcedure: 'dbo.sp_Admin_GetCategories',
    })),

  upsertCategory: (payload: {
    categoryId?: number;
    code: string;
    name: string;
    description: string;
    defaultPriority: IncidentPriority;
    slaHours: number;
    colorHex: string;
    isActive: boolean;
  }) =>
    request(
      '/api/admin/categories',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      () => {
        let cat = localCategories.find((c) => c.id === payload.categoryId);
        if (cat) {
          Object.assign(cat, payload);
        } else {
          cat = {
            id: localCategories.length + 1,
            code: payload.code,
            name: payload.name,
            description: payload.description,
            defaultPriority: payload.defaultPriority,
            slaHours: payload.slaHours,
            iconName: 'AlertTriangle',
            colorHex: payload.colorHex,
            isActive: payload.isActive,
          };
          localCategories.push(cat);
        }
        return {
          category: cat,
          executedStoredProcedure: 'dbo.sp_Admin_UpsertCategory',
        };
      },
    ),

  getAuditLogs: () =>
    request('/api/admin/audit-logs', {}, () => ({
      items: [...localAuditLogs],
      executedStoredProcedure: 'dbo.sp_Admin_GetAuditLogs',
    })),

  checkSyncVersion: async () => {
    const info = await syncFetchJson<{
      version: number;
      initialized: boolean;
      incidentCount: number;
    }>('/api/sync/version', {}, 8000);
    if (!info || !info.initialized) {
      return { changed: false, version: lastSyncedVersion };
    }
    return {
      changed: info.version !== lastSyncedVersion,
      version: info.version,
    };
  },
};
