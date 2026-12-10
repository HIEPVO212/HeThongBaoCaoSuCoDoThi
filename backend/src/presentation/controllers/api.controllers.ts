/**
 * Tầng 4: PRESENTATION LAYER - REST Controllers (Auth, Incidents, GIS/Analytics, Admin)
 */

import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AuthUseCases } from '../../application/use-cases/auth.use-cases';
import { IncidentUseCases } from '../../application/use-cases/incident.use-cases';
import { GisAnalyticsUseCases } from '../../application/use-cases/gis-analytics.use-cases';
import { AdminUseCases } from '../../application/use-cases/admin.use-cases';
import { UserRole } from '../../domain/enums/system.enums';
import {
  AnalyzeImageDto,
  CreateIncidentDto,
  LoginDto,
  RegisterCitizenDto,
  UpdateIncidentStatusDto,
  UpsertCategoryDto,
  UpsertUserDto,
} from '../dtos/request.dtos';
import { CurrentUser, Public, Roles } from '../guards/jwt-rbac.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authUseCases: AuthUseCases) {}

  @Public()
  @Post('login')
  async login(@Body() dto: LoginDto) {
    const result = await this.authUseCases.login(dto.email, dto.password);
    return {
      success: true,
      data: result,
    };
  }

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterCitizenDto) {
    const result = await this.authUseCases.registerCitizen(dto);
    return {
      success: true,
      data: result,
    };
  }

  @Get('me')
  async getMe(@CurrentUser() user: { sub: number }) {
    const profile = await this.authUseCases.getCurrentUserProfile(user.sub);
    return {
      success: true,
      data: profile,
    };
  }
}

@Controller('api/incidents')
export class IncidentsController {
  constructor(
    private readonly incidentUseCases: IncidentUseCases,
    private readonly adminUseCases: AdminUseCases,
  ) {}

  @Public()
  @Get('categories')
  async getPublicCategories() {
    const result = await this.adminUseCases.getCategoriesList({
      pageSize: -1,
      isActive: 'true',
    });
    return {
      success: true,
      data: result.items,
    };
  }

  @Post('analyze-image')
  @Roles(UserRole.CITIZEN, UserRole.OPERATOR, UserRole.ADMIN)
  async analyzeImage(@Body() dto: AnalyzeImageDto) {
    const analysis = await this.incidentUseCases.analyzeImageWithAi(dto);
    return {
      success: true,
      data: analysis,
    };
  }

  @Post()
  @Roles(UserRole.CITIZEN, UserRole.OPERATOR, UserRole.ADMIN)
  async createIncident(
    @Body() dto: CreateIncidentDto,
    @CurrentUser() user: { sub: number },
  ) {
    const result = await this.incidentUseCases.createIncident({
      ...dto,
      reporterId: user.sub,
    });
    return {
      success: true,
      data: result,
    };
  }

  @Get()
  @Roles(UserRole.CITIZEN, UserRole.OPERATOR, UserRole.ADMIN)
  async getIncidentList(
    @Query('pageNumber') pageNumber?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDirection') sortDirection?: 'ASC' | 'DESC',
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
    @Query('priority') priority?: string,
    @Query('district') district?: string,
    @Query('isSpam') isSpam?: string,
    @Query('myOnly') myOnly?: string,
    @Query('searchKeyword') searchKeyword?: string,
    @CurrentUser() user?: { sub: number; role: UserRole },
  ) {
    const filterReporterId =
      myOnly === 'true' && user ? Number(user.sub) : undefined;

    const result = await this.incidentUseCases.getIncidentList(
      {
        pageNumber: pageNumber ? Number(pageNumber) : 1,
        pageSize: pageSize ? Number(pageSize) : 10,
        sortBy: sortBy || 'reportedTimestamp',
        sortDirection: sortDirection || 'DESC',
        status,
        categoryId: categoryId ? Number(categoryId) : undefined,
        priority,
        district,
        isSpam:
          isSpam === 'true' ? true : isSpam === 'false' ? false : undefined,
        reporterId: filterReporterId,
        searchKeyword,
      },
      user?.role,
      user?.sub,
    );

    return {
      success: true,
      data: result,
    };
  }

  @Get(':id')
  @Roles(UserRole.CITIZEN, UserRole.OPERATOR, UserRole.ADMIN)
  async getIncidentDetail(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: { sub: number; role: UserRole },
  ) {
    const result = await this.incidentUseCases.getIncidentDetail(
      id,
      user?.role,
      user?.sub,
    );
    return {
      success: true,
      data: result,
    };
  }

  @Patch(':id/status')
  @Roles(UserRole.OPERATOR, UserRole.ADMIN)
  async updateIncidentStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateIncidentStatusDto,
    @CurrentUser() user: { sub: number },
  ) {
    const result = await this.incidentUseCases.updateIncidentStatus({
      incidentId: id,
      newStatus: dto.newStatus,
      operatorId: user.sub,
      priority: dto.priority,
      operatorNote: dto.operatorNote,
      rejectionReason: dto.rejectionReason,
      resolutionImageUrl: dto.resolutionImageUrl,
    });

    return {
      success: true,
      data: result,
    };
  }
}

@Controller('api/gis-analytics')
export class GisAnalyticsController {
  constructor(private readonly gisAnalyticsUseCases: GisAnalyticsUseCases) {}

  @Get('heatmap')
  @Roles(UserRole.CITIZEN, UserRole.OPERATOR, UserRole.ADMIN)
  async getHeatmap(
    @Query('district') district?: string,
    @Query('categoryId') categoryId?: string,
    @Query('includeResolved') includeResolved?: string,
  ) {
    const result = await this.gisAnalyticsUseCases.getHeatmapAndRiskHotspots({
      district,
      categoryId: categoryId ? Number(categoryId) : undefined,
      includeResolved: includeResolved !== 'false',
    });
    return {
      success: true,
      data: result,
    };
  }

  @Get('dashboard')
  @Roles(UserRole.OPERATOR, UserRole.ADMIN)
  async getDashboardStats() {
    const result = await this.gisAnalyticsUseCases.getDashboardStatistics();
    return {
      success: true,
      data: result,
    };
  }
}

@Controller('api/admin')
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private readonly adminUseCases: AdminUseCases) {}

  @Get('users')
  async getUsers(
    @Query('pageNumber') pageNumber?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDirection') sortDirection?: 'ASC' | 'DESC',
    @Query('role') role?: string,
    @Query('isActive') isActive?: string,
    @Query('district') district?: string,
    @Query('searchKeyword') searchKeyword?: string,
  ) {
    const result = await this.adminUseCases.getUsersList({
      pageNumber: pageNumber ? Number(pageNumber) : 1,
      pageSize: pageSize ? Number(pageSize) : 10,
      sortBy,
      sortDirection,
      role,
      isActive,
      district,
      searchKeyword,
    });
    return {
      success: true,
      data: result,
    };
  }

  @Put('users')
  async upsertUser(
    @Body() dto: UpsertUserDto,
    @CurrentUser() user: { sub: number },
  ) {
    const result = await this.adminUseCases.upsertUser({
      ...dto,
      actorId: user.sub,
    });
    return {
      success: true,
      data: result,
    };
  }

  @Get('categories')
  async getCategories(
    @Query('pageNumber') pageNumber?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDirection') sortDirection?: 'ASC' | 'DESC',
    @Query('priority') priority?: string,
    @Query('isActive') isActive?: string,
    @Query('searchKeyword') searchKeyword?: string,
  ) {
    const result = await this.adminUseCases.getCategoriesList({
      pageNumber: pageNumber ? Number(pageNumber) : 1,
      pageSize: pageSize ? Number(pageSize) : 10,
      sortBy,
      sortDirection,
      priority,
      isActive,
      searchKeyword,
    });
    return {
      success: true,
      data: result,
    };
  }

  @Put('categories')
  async upsertCategory(
    @Body() dto: UpsertCategoryDto,
    @CurrentUser() user: { sub: number },
  ) {
    const result = await this.adminUseCases.upsertCategory({
      ...dto,
      actorId: user.sub,
    });
    return {
      success: true,
      data: result,
    };
  }

  @Get('audit-logs')
  async getAuditLogs() {
    const result = await this.adminUseCases.getAuditLogs();
    return {
      success: true,
      data: result,
    };
  }
}
