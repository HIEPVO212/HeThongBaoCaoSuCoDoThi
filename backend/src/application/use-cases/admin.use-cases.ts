/**
 * Tầng 2: APPLICATION LAYER - System Administration Use Cases
 * Quản lý tài khoản & phân quyền người dùng, quản lý danh mục sự cố, xem nhật ký AuditLog
 */

import { Inject, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  IStoredProcedureRepository,
  SP_REPOSITORY_TOKEN,
} from '../../domain/repositories/sp-repository.interface';
import {
  IncidentPriority,
  UserRole,
} from '../../domain/enums/system.enums';
import { PiiCryptoService } from '../../infrastructure/security/pii-crypto.service';

@Injectable()
export class AdminUseCases {
  constructor(
    @Inject(SP_REPOSITORY_TOKEN)
    private readonly spRepo: IStoredProcedureRepository,
    private readonly piiCrypto: PiiCryptoService,
  ) {}

  async getUsersList(filter: {
    pageNumber?: number;
    pageSize?: number;
    sortBy?: string;
    sortDirection?: 'ASC' | 'DESC';
    role?: string;
    isActive?: string;
    district?: string;
    searchKeyword?: string;
  }) {
    const res = await this.spRepo.execSpAdminGetUsers(filter);
    return {
      ...res,
      items: res.items.map((u) =>
        this.piiCrypto.sanitizeUserForClient(u, UserRole.ADMIN),
      ),
    };
  }

  async upsertUser(params: {
    userId?: number;
    fullName: string;
    email: string;
    phone: string;
    password?: string;
    role: UserRole;
    assignedDistrict?: string;
    department?: string;
    isActive: boolean;
    actorId: number;
  }) {
    const passwordHash = params.password
      ? await bcrypt.hash(params.password, 10)
      : undefined;
    const encryptedPhone = this.piiCrypto.encryptPii(params.phone) || params.phone;

    const user = await this.spRepo.execSpAdminUpsertUser({
      userId: params.userId,
      fullName: params.fullName,
      email: params.email,
      phone: encryptedPhone,
      passwordHash,
      role: params.role,
      assignedDistrict: params.assignedDistrict,
      department: params.department,
      isActive: params.isActive,
      actorId: params.actorId,
    });

    const safeUser = this.piiCrypto.sanitizeUserForClient(user, UserRole.ADMIN);
    return {
      user: safeUser,
      executedStoredProcedure: 'dbo.sp_Admin_UpsertUser',
    };
  }

  async getCategoriesList(filter: {
    pageNumber?: number;
    pageSize?: number;
    sortBy?: string;
    sortDirection?: 'ASC' | 'DESC';
    priority?: string;
    isActive?: string;
    searchKeyword?: string;
  }) {
    return this.spRepo.execSpAdminGetCategories(filter);
  }

  async upsertCategory(params: {
    categoryId?: number;
    code: string;
    name: string;
    description: string;
    defaultPriority: IncidentPriority;
    slaHours: number;
    colorHex: string;
    isActive: boolean;
    actorId: number;
  }) {
    const category = await this.spRepo.execSpAdminUpsertCategory(params);
    return {
      category,
      executedStoredProcedure: 'dbo.sp_Admin_UpsertCategory',
    };
  }

  async getAuditLogs() {
    const logs = await this.spRepo.execSpAdminGetAuditLogs();
    return {
      items: logs,
      executedStoredProcedure: 'dbo.sp_Admin_GetAuditLogs',
    };
  }
}
