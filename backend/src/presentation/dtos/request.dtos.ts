/**
 * Tầng 4: PRESENTATION LAYER - Validated DTOs
 * Tuân thủ Skill.md: Validate dữ liệu đầu vào sử dụng class-validator và class-transformer
 */

import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import {
  IncidentPriority,
  IncidentStatus,
  UserRole,
} from '../../domain/enums/system.enums';

export class LoginDto {
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @IsNotEmpty({ message: 'Vui lòng nhập Email.' })
  email: string;

  @IsString()
  @MinLength(4, { message: 'Mật khẩu phải có ít nhất 4 ký tự.' })
  password: string;
}

export class RegisterCitizenDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ và tên.' })
  fullName: string;

  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập số điện thoại.' })
  phone: string;

  @IsOptional()
  @IsString()
  citizenIdNumber?: string;

  @IsOptional()
  @IsString()
  otpCode?: string;

  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải từ 6 ký tự trở lên.' })
  password: string;

  @IsOptional()
  @IsString()
  assignedDistrict?: string;
}

export class AnalyzeImageDto {
  @IsOptional()
  @IsString()
  imageBase64?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  filename?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  userSelectedCategory?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;
}

export class CreateIncidentDto {
  @IsString()
  @IsNotEmpty({ message: 'Tiêu đề sự cố không được để trống.' })
  title: string;

  @IsString()
  @IsNotEmpty({ message: 'Mô tả chi tiết sự cố không được để trống.' })
  description: string;

  @Type(() => Number)
  @IsNumber()
  categoryId: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @IsString()
  @IsNotEmpty({ message: 'Địa chỉ sự cố không được để trống.' })
  address: string;

  @IsOptional()
  @IsString()
  ward?: string;

  @IsString()
  @IsNotEmpty({ message: 'Quận/Huyện không được để trống.' })
  district: string;

  @IsOptional()
  @IsString()
  reportedTimestamp?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  imageBase64?: string;

  @IsOptional()
  @IsString()
  filename?: string;
}

export class UpdateIncidentStatusDto {
  @IsEnum(IncidentStatus, { message: 'Trạng thái cập nhật không hợp lệ.' })
  newStatus: IncidentStatus;

  @IsOptional()
  @IsEnum(IncidentPriority)
  priority?: IncidentPriority;

  @IsOptional()
  @IsString()
  operatorNote?: string;

  @IsOptional()
  @IsString()
  rejectionReason?: string;

  @IsOptional()
  @IsString()
  resolutionImageUrl?: string;
}

export class UpsertUserDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  userId?: number;

  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsOptional()
  @IsString()
  assignedDistrict?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @Type(() => Boolean)
  @IsBoolean()
  isActive: boolean;
}

export class UpsertCategoryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  categoryId?: number;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsEnum(IncidentPriority)
  defaultPriority: IncidentPriority;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  slaHours: number;

  @IsString()
  colorHex: string;

  @Type(() => Boolean)
  @IsBoolean()
  isActive: boolean;
}
