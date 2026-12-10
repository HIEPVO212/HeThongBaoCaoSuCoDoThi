/**
 * Tầng 2: APPLICATION LAYER - GIS Heatmap & Analytics Use Cases
 * Phục vụ Module 4: Bản đồ số GIS Heatmap điểm nóng & Báo cáo thống kê toàn đô thị
 */

import { Inject, Injectable } from '@nestjs/common';
import {
  IStoredProcedureRepository,
  SP_REPOSITORY_TOKEN,
} from '../../domain/repositories/sp-repository.interface';

@Injectable()
export class GisAnalyticsUseCases {
  constructor(
    @Inject(SP_REPOSITORY_TOKEN)
    private readonly spRepo: IStoredProcedureRepository,
  ) {}

  async getHeatmapAndRiskHotspots(params: {
    district?: string;
    categoryId?: number;
    includeResolved?: boolean;
  }) {
    return this.spRepo.execSpGisGetHeatmapAndHotspots(params);
  }

  async getDashboardStatistics() {
    return this.spRepo.execSpAnalyticsGetDashboardStats();
  }
}
