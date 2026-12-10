/**
 * Tầng 2: APPLICATION LAYER - Incident Use Cases
 * Bao gồm: CreateIncidentUseCase, GetIncidentListUseCase, GetIncidentDetailUseCase,
 * UpdateIncidentStatusUseCase, AnalyzeIncidentImageUseCase
 */

import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AI_VISION_PORT_TOKEN,
  IAiVisionPort,
  IncidentQueryFilter,
  IStoredProcedureRepository,
  SP_REPOSITORY_TOKEN,
} from '../../domain/repositories/sp-repository.interface';
import {
  IncidentPriority,
  IncidentStatus,
  UserRole,
} from '../../domain/enums/system.enums';
import { PiiCryptoService } from '../../infrastructure/security/pii-crypto.service';

@Injectable()
export class IncidentUseCases {
  constructor(
    @Inject(SP_REPOSITORY_TOKEN)
    private readonly spRepo: IStoredProcedureRepository,
    @Inject(AI_VISION_PORT_TOKEN)
    private readonly aiVisionPort: IAiVisionPort,
    private readonly piiCrypto: PiiCryptoService,
  ) {}

  async analyzeImageWithAi(params: {
    imageBase64?: string;
    imageUrl?: string;
    filename?: string;
    title?: string;
    description?: string;
    userSelectedCategory?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return this.aiVisionPort.analyzeIncidentImage(params);
  }

  async createIncident(params: {
    title: string;
    description: string;
    categoryId: number;
    reporterId: number;
    latitude: number;
    longitude: number;
    address: string;
    ward?: string;
    district: string;
    reportedTimestamp?: string;
    imageUrl?: string;
    imageBase64?: string;
    filename?: string;
  }) {
    // 1. Gọi AI Service để tự động phân loại ảnh, đánh giá mức độ ưu tiên & lọc ảnh Spam/Fake (< 3s)
    const aiAnalysis = await this.aiVisionPort.analyzeIncidentImage({
      imageBase64: params.imageBase64,
      imageUrl: params.imageUrl,
      filename: params.filename,
      title: params.title,
      description: params.description,
      latitude: params.latitude,
      longitude: params.longitude,
    });

    const finalImageUrl =
      params.imageUrl ||
      params.imageBase64 ||
      'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=900&q=80';

    // 2. Gọi Stored Procedure dbo.sp_Incident_Create (có TRY...CATCH & BEGIN/COMMIT TRANSACTION)
    const createdIncident = await this.spRepo.execSpIncidentCreate({
      title: params.title,
      description: params.description,
      categoryId: Number(params.categoryId),
      reporterId: params.reporterId,
      latitude: Number(params.latitude),
      longitude: Number(params.longitude),
      address: params.address,
      ward: params.ward,
      district: params.district,
      reportedTimestamp: params.reportedTimestamp || new Date().toISOString(),
      priority: aiAnalysis.priority || IncidentPriority.MEDIUM,
      aiPredictedCategory: aiAnalysis.predicted_category,
      aiConfidence: aiAnalysis.confidence,
      aiPriority: aiAnalysis.priority,
      isSpam: aiAnalysis.is_spam,
      spamScore: aiAnalysis.spam_score,
      aiAnalysisNote: aiAnalysis.analysis_note,
      imageUrl: finalImageUrl,
    });

    return {
      incident: createdIncident,
      aiAnalysis,
      executedStoredProcedure: 'dbo.sp_Incident_Create',
    };
  }

  async getIncidentList(
    filter: IncidentQueryFilter,
    viewerRole?: UserRole,
    viewerUserId?: number,
  ) {
    const res = await this.spRepo.execSpIncidentGetList(filter);
    return {
      ...res,
      items: res.items.map((item) =>
        this.piiCrypto.sanitizeIncidentForClient(item, viewerRole, viewerUserId),
      ),
    };
  }

  async getIncidentDetail(
    incidentId: number,
    viewerRole?: UserRole,
    viewerUserId?: number,
  ) {
    const detail = await this.spRepo.execSpIncidentGetDetailById(incidentId);
    if (!detail) {
      throw new NotFoundException(`Không tìm thấy báo cáo sự cố #${incidentId}`);
    }
    return {
      incident: this.piiCrypto.sanitizeIncidentForClient(
        detail,
        viewerRole,
        viewerUserId,
      ),
      executedStoredProcedure: 'dbo.sp_Incident_GetDetailById',
    };
  }

  async updateIncidentStatus(params: {
    incidentId: number;
    newStatus: IncidentStatus;
    operatorId: number;
    priority?: IncidentPriority;
    operatorNote?: string;
    rejectionReason?: string;
    resolutionImageUrl?: string;
  }) {
    if (
      params.newStatus === IncidentStatus.REJECTED &&
      (!params.rejectionReason || !params.rejectionReason.trim()) &&
      (!params.operatorNote || !params.operatorNote.trim())
    ) {
      throw new BadRequestException(
        'Vui lòng nhập lý do từ chối xử lý phản ánh.',
      );
    }

    const updated = await this.spRepo.execSpIncidentUpdateStatus(params);
    return {
      incident: updated,
      executedStoredProcedure: 'dbo.sp_Incident_UpdateStatus',
    };
  }
}
