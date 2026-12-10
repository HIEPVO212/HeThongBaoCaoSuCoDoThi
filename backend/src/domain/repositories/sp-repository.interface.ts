/**
 * Tầng 1: DOMAIN LAYER - Repository & External Port Interfaces
 * Định nghĩa hợp đồng giao tiếp cho Stored Procedures (SQL Server 2019) và AI Service
 */

import {
  AuditLogEntity,
  IncidentCategoryEntity,
  IncidentEntity,
  RiskWarningEntity,
  UserEntity,
} from '../entities/domain.entities';
import {
  IncidentPriority,
  IncidentStatus,
  UserRole,
} from '../enums/system.enums';

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
  executedStoredProcedure: string;
}

export interface IncidentQueryFilter {
  pageNumber?: number;
  pageSize?: number; // -1 (All), 10, 20, 50
  sortBy?: string;
  sortDirection?: 'ASC' | 'DESC';
  status?: string;
  categoryId?: number;
  priority?: string;
  district?: string;
  isSpam?: boolean;
  reporterId?: number;
  searchKeyword?: string;
}

export interface CreateIncidentSpParams {
  title: string;
  description: string;
  categoryId: number;
  reporterId: number;
  latitude: number;
  longitude: number;
  address: string;
  ward?: string;
  district: string;
  reportedTimestamp: string;
  priority: IncidentPriority;
  aiPredictedCategory: string;
  aiConfidence: number;
  aiPriority: IncidentPriority;
  isSpam: boolean;
  spamScore: number;
  aiAnalysisNote: string;
  imageUrl: string;
}

export interface UpdateIncidentStatusSpParams {
  incidentId: number;
  newStatus: IncidentStatus;
  operatorId: number;
  priority?: IncidentPriority;
  operatorNote?: string;
  rejectionReason?: string;
  resolutionImageUrl?: string;
}

export interface AiVisionAnalysisResult {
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

export const SP_REPOSITORY_TOKEN = 'SP_REPOSITORY_TOKEN';
export const AI_VISION_PORT_TOKEN = 'AI_VISION_PORT_TOKEN';

export interface IStoredProcedureRepository {
  // Auth Stored Procedures
  execSpAuthGetUserByEmail(email: string): Promise<UserEntity | null>;
  execSpAuthGetUserById(userId: number): Promise<UserEntity | null>;
  execSpAuthRegisterUser(params: {
    fullName: string;
    email: string;
    phone: string;
    citizenIdNumber?: string;
    citizenIdHash?: string;
    isIdentityVerified?: boolean;
    passwordHash: string;
    role?: UserRole;
    assignedDistrict?: string;
    department?: string;
  }): Promise<UserEntity>;

  // Incident Stored Procedures
  execSpIncidentCreate(params: CreateIncidentSpParams): Promise<IncidentEntity>;
  execSpIncidentGetList(
    filter: IncidentQueryFilter,
  ): Promise<PaginatedResult<IncidentEntity>>;
  execSpIncidentGetDetailById(incidentId: number): Promise<IncidentEntity | null>;
  execSpIncidentUpdateStatus(
    params: UpdateIncidentStatusSpParams,
  ): Promise<IncidentEntity>;

  // GIS & Analytics Stored Procedures
  execSpGisGetHeatmapAndHotspots(params: {
    district?: string;
    categoryId?: number;
    includeResolved?: boolean;
  }): Promise<{
    heatmapPoints: Array<{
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
    }>;
    riskWarnings: RiskWarningEntity[];
    executedStoredProcedure: string;
  }>;

  execSpAnalyticsGetDashboardStats(): Promise<{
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
  }>;

  // Admin Stored Procedures (Users, Categories, AuditLogs)
  execSpAdminGetUsers(filter: {
    pageNumber?: number;
    pageSize?: number;
    sortBy?: string;
    sortDirection?: 'ASC' | 'DESC';
    role?: string;
    isActive?: string;
    district?: string;
    searchKeyword?: string;
  }): Promise<PaginatedResult<UserEntity>>;

  execSpAdminUpsertUser(params: {
    userId?: number;
    fullName: string;
    email: string;
    phone: string;
    passwordHash?: string;
    role: UserRole;
    assignedDistrict?: string;
    department?: string;
    isActive: boolean;
    actorId: number;
  }): Promise<UserEntity>;

  execSpAdminGetCategories(filter: {
    pageNumber?: number;
    pageSize?: number;
    sortBy?: string;
    sortDirection?: 'ASC' | 'DESC';
    priority?: string;
    isActive?: string;
    searchKeyword?: string;
  }): Promise<PaginatedResult<IncidentCategoryEntity>>;

  execSpAdminUpsertCategory(params: {
    categoryId?: number;
    code: string;
    name: string;
    description: string;
    defaultPriority: IncidentPriority;
    slaHours: number;
    colorHex: string;
    isActive: boolean;
    actorId: number;
  }): Promise<IncidentCategoryEntity>;

  execSpAdminGetAuditLogs(): Promise<AuditLogEntity[]>;
}

export interface IAiVisionPort {
  analyzeIncidentImage(params: {
    imageBase64?: string;
    imageUrl?: string;
    filename?: string;
    title?: string;
    description?: string;
    userSelectedCategory?: string;
    latitude?: number;
    longitude?: number;
  }): Promise<AiVisionAnalysisResult>;
}
