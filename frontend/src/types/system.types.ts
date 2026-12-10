/**
 * Định nghĩa Kiểu dữ liệu Frontend (ReactJS + TypeScript)
 * Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị (Khu vực Phường Trấn Biên - Đồng Nai)
 */

export type UserRole = 'CITIZEN' | 'OPERATOR' | 'ADMIN';

export type IncidentStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED';

export type EscalationLevel =
  | 'NONE'
  | 'REQUESTED_BY_OPERATOR'
  | 'ESCALATED_TO_HIGHER_AUTHORITY'
  | 'RETURNED_TO_WARD';

export type IncidentPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  citizenIdNumber?: string | null;
  isIdentityVerified?: boolean;
  spamViolationCount?: number;
  role: UserRole;
  assignedDistrict?: string | null;
  department?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface IncidentCategory {
  id: number;
  code: string;
  name: string;
  description: string;
  defaultPriority: IncidentPriority;
  slaHours: number;
  iconName: string;
  colorHex: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface IncidentImage {
  id: number;
  incidentId: number;
  imageUrl: string;
  imageType: 'REPORT' | 'RESOLUTION';
  uploadedBy: number;
  createdAt: string;
}

export interface IncidentStatusLog {
  id: number;
  incidentId: number;
  oldStatus: IncidentStatus | null;
  newStatus: IncidentStatus;
  changedBy: number;
  changedByName?: string;
  changedByRole?: UserRole;
  note: string;
  createdAt: string;
}

export interface IncidentItem {
  id: number;
  incidentCode: string;
  title: string;
  description: string;
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  categoryColor: string;
  slaHours?: number;
  reporterId: number;
  reporterName: string;
  reporterPhone?: string;
  reporterEmail?: string;
  reporterCitizenId?: string;
  reporterIsVerified?: boolean;
  reporterSpamViolations?: number;
  assignedOperatorId?: number | null;
  assignedOperatorName?: string | null;
  latitude: number;
  longitude: number;
  address: string;
  ward?: string | null;
  district: string;
  reportedTimestamp: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  aiPredictedCategory?: string | null;
  aiConfidence?: number | null;
  aiPriority?: IncidentPriority | null;
  isSpam: boolean;
  spamScore: number;
  aiAnalysisNote?: string | null;
  operatorNote?: string | null;
  rejectionReason?: string | null;
  resolvedAt?: string | null;
  urgeCount?: number;
  lastUrgedAt?: string | null;
  lastUrgeNote?: string | null;
  lastUrgedByName?: string | null;
  escalationStatus?: EscalationLevel;
  escalationTargetAgency?: string | null;
  escalationReason?: string | null;
  escalationDispatchCode?: string | null;
  escalationRequestedByName?: string | null;
  escalationApprovedByName?: string | null;
  escalationAt?: string | null;
  primaryImageUrl?: string | null;
  resolutionImageUrl?: string | null;
  citizenRating?: number | null;
  citizenFeedback?: string | null;
  upvoteCount?: number;
  roadSegmentLabel?: string | null;
  routeCoordinates?: Array<[number, number]>;
  images?: IncidentImage[];
  statusLogs?: IncidentStatusLog[];
  createdAt: string;
  updatedAt: string;
}

export interface AiAnalysisResponse {
  predicted_category: string;
  predicted_category_name: string;
  confidence: number;
  priority: IncidentPriority;
  sla_hours: number;
  is_spam: boolean;
  spam_score: number;
  spam_reasons: string[];
  analysis_note: string;
  recommended_action: string;
  processing_time_ms: number;
  model_version: string;
  spatial_risk_context?: {
    cluster_detected: boolean;
    nearby_matches: Array<{
      id: string;
      title: string;
      category: string;
      priority: string;
      district: string;
      distance_meters: number;
      similarity_score: number;
    }>;
    warning_summary: string;
  };
}

export interface RiskWarningItem {
  id: number;
  zoneCode: string;
  zoneName: string;
  district: string;
  ward?: string | null;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  roadSegmentLabel?: string;
  routeCoordinates?: Array<[number, number]>;
  incidentCount: number;
  dominantCategory: string;
  riskLevel: IncidentPriority;
  warningMessage: string;
  recommendedAction: string;
  isActive: boolean;
  updatedAt: string;
}

export interface HeatmapPoint {
  id: number;
  incidentCode: string;
  title: string;
  latitude: number;
  longitude: number;
  address: string;
  ward?: string;
  district: string;
  status: IncidentStatus;
  priority: IncidentPriority;
  categoryCode: string;
  categoryName: string;
  categoryColor: string;
  reportedTimestamp: string;
  heatIntensity: number;
  primaryImageUrl?: string;
  roadSegmentLabel?: string;
  routeCoordinates?: Array<[number, number]>;
}

export interface DashboardStatsResponse {
  kpi: {
    totalReports: number;
    pendingCount: number;
    inProgressCount: number;
    resolvedCount: number;
    rejectedOrSpamCount: number;
    urgentOpenCount: number;
    resolutionRatePercent: number;
    avgResponseHours: number;
  };
  byCategory: Array<{
    categoryId: number;
    categoryCode: string;
    categoryName: string;
    colorHex: string;
    totalCount: number;
    resolvedCount: number;
  }>;
  byDistrict: Array<{
    district: string;
    totalCount: number;
    resolvedCount: number;
    activeCount: number;
    criticalCount: number;
  }>;
  trendByDate: Array<{
    date: string;
    reported: number;
    resolved: number;
    spamBlocked: number;
  }>;
  executedStoredProcedure: string;
}

export interface AuditLogItem {
  id: number;
  actorId?: number | null;
  actorName?: string;
  actionType: string;
  targetTable: string;
  targetId?: number | null;
  details: string;
  createdAt: string;
}
