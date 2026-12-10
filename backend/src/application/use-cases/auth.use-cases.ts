/**
 * Tầng 2: APPLICATION LAYER - Auth Use Cases
 * Xử lý nghiệp vụ Đăng nhập, Đăng ký tài khoản Người dân, và lấy Hồ sơ người dùng
 */

import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import {
  IStoredProcedureRepository,
  SP_REPOSITORY_TOKEN,
} from '../../domain/repositories/sp-repository.interface';
import { UserRole } from '../../domain/enums/system.enums';
import { PiiCryptoService } from '../../infrastructure/security/pii-crypto.service';

@Injectable()
export class AuthUseCases {
  constructor(
    @Inject(SP_REPOSITORY_TOKEN)
    private readonly spRepo: IStoredProcedureRepository,
    private readonly jwtService: JwtService,
    private readonly piiCrypto: PiiCryptoService,
  ) {}

  async login(email: string, passwordPlain: string) {
    const user = await this.spRepo.execSpAuthGetUserByEmail(email.trim().toLowerCase());
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa bởi Quản trị viên.');
    }

    const isPasswordValid = user.passwordHash
      ? await bcrypt.compare(passwordPlain, user.passwordHash)
      : false;

    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    const payload = {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      assignedDistrict: user.assignedDistrict,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const safeUser = this.piiCrypto.sanitizeUserForClient(user, user.role, user.id);

    return {
      accessToken,
      user: safeUser,
      executedStoredProcedure: 'dbo.sp_Auth_GetUserByEmail',
    };
  }

  async registerCitizen(params: {
    fullName: string;
    email: string;
    phone: string;
    citizenIdNumber?: string;
    otpCode?: string;
    password: string;
    assignedDistrict?: string;
  }) {
    const normalizedEmail = params.email.trim().toLowerCase();
    const existing = await this.spRepo.execSpAuthGetUserByEmail(normalizedEmail);
    if (existing) {
      throw new BadRequestException('Email này đã được đăng ký trong hệ thống.');
    }

    const cleanCccd = params.citizenIdNumber?.trim();
    if (cleanCccd && !/^\d{12}$/.test(cleanCccd)) {
      throw new BadRequestException(
        'Số Căn cước công dân (CCCD) phải gồm đúng 12 chữ số hợp lệ.',
      );
    }

    const passwordHash = await bcrypt.hash(params.password, 10);
    const encryptedPhone = this.piiCrypto.encryptPii(params.phone.trim()) || params.phone.trim();
    const encryptedCitizenId = cleanCccd
      ? this.piiCrypto.encryptPii(cleanCccd) || undefined
      : undefined;
    const citizenIdHash = cleanCccd
      ? this.piiCrypto.hashBlindIndex(cleanCccd) || undefined
      : undefined;

    const createdUser = await this.spRepo.execSpAuthRegisterUser({
      fullName: params.fullName.trim(),
      email: normalizedEmail,
      phone: encryptedPhone,
      citizenIdNumber: encryptedCitizenId,
      citizenIdHash,
      isIdentityVerified: true,
      passwordHash,
      role: UserRole.CITIZEN,
      assignedDistrict: params.assignedDistrict || 'Quận 1',
    });

    const payload = {
      sub: createdUser.id,
      email: createdUser.email,
      fullName: createdUser.fullName,
      role: createdUser.role,
      assignedDistrict: createdUser.assignedDistrict,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    const safeUser = this.piiCrypto.sanitizeUserForClient(
      createdUser,
      createdUser.role,
      createdUser.id,
    );

    return {
      accessToken,
      user: safeUser,
      executedStoredProcedure: 'dbo.sp_Auth_RegisterUser',
    };
  }

  async getCurrentUserProfile(userId: number) {
    const user = await this.spRepo.execSpAuthGetUserById(userId);
    if (!user) {
      throw new UnauthorizedException('Không tìm thấy phiên đăng nhập hợp lệ.');
    }
    return this.piiCrypto.sanitizeUserForClient(user, user.role, user.id);
  }
}
