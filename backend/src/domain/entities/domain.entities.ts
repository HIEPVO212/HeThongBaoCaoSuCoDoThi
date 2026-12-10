/**
 * Tầng 1: DOMAIN LAYER - Core Entities & Enterprise Business Objects
 * Đề tài DT030: Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
 */

import {
  ImageType,
  IncidentPriority,
  IncidentStatus,
  UserRole,
} from '../enums/system.enums';

export interface UserEntity {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  citizenIdNumber?: string | null;
  citizenIdHash?: string | null;
  isIdentityVerified?: boolean;
  spamViolationCount?: number;
  passwordHash?: string;
  role: UserRole;
  assignedDistrict?: string | null;
  department?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentCategoryEntity {
  id: number;
  code: string;
  name: string;
  description: string;
  defaultPriority: IncidentPriority;
  slaHours: number;
  iconName: string;
  colorHex: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentImageEntity {
  id: number;
  incidentId: number;
  imageUrl: string;
  imageType: ImageType;
  uploadedBy: number;
  createdAt: string;
}

export interface IncidentStatusLogEntity {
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

export interface IncidentEntity {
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
  primaryImageUrl?: string | null;
  images?: IncidentImageEntity[];
  statusLogs?: IncidentStatusLogEntity[];
  createdAt: string;
  updatedAt: string;
}

export interface RiskWarningEntity {
  id: number;
  zoneCode: string;
  zoneName: string;
  district: string;
  ward?: string | null;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  incidentCount: number;
  dominantCategory: string;
  riskLevel: IncidentPriority;
  warningMessage: string;
  recommendedAction: string;
  isActive: boolean;
  updatedAt: string;
}

export interface AuditLogEntity {
  id: number;
  actorId?: number | null;
  actorName?: string;
  actionType: string;
  targetTable: string;
  targetId?: number | null;
  details: string;
  createdAt: string;
}
