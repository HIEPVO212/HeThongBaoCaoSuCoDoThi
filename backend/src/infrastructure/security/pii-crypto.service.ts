/**
 * Tầng 3: INFRASTRUCTURE LAYER - Bảo mật & Mã hóa Thông tin Cá nhân (PII Security)
 * Tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân:
 *   - Mã hóa đối xứng có xác thực AES-256-GCM cho CCCD, SĐT lưu trữ trong CSDL
 *   - Băm HMAC-SHA256 tạo Blind Index kiểm tra trùng lặp CCCD không cần lưu trần
 *   - Che giấu dữ liệu (Data Masking) khi trả về qua REST API và ghi AuditLog
 */

import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { IncidentEntity, UserEntity } from '../../domain/entities/domain.entities';
import { UserRole } from '../../domain/enums/system.enums';

const ENC_PREFIX = 'enc:v1:';

@Injectable()
export class PiiCryptoService {
  private readonly aesKey: Buffer;
  private readonly hmacSecret: string;

  constructor() {
    const rawEncSecret =
      process.env.PII_ENCRYPTION_KEY ||
      process.env.JWT_SECRET ||
      'dt030_pii_encryption_dev_key_configure_in_env';
    this.aesKey = crypto.createHash('sha256').update(rawEncSecret, 'utf8').digest();
    this.hmacSecret =
      process.env.PII_HASH_SECRET || `${rawEncSecret}:blind_index_v1`;
  }

  /**
   * Mã hóa dữ liệu nhạy cảm bằng AES-256-GCM (kèm IV ngẫu nhiên 12 byte và AuthTag 16 byte)
   */
  encryptPii(plaintext?: string | null): string | null {
    if (!plaintext) return null;
    const trimmed = String(plaintext).trim();
    if (!trimmed) return null;
    if (trimmed.startsWith(ENC_PREFIX)) return trimmed;

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.aesKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(trimmed, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return `${ENC_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  /**
   * Giải mã chuỗi AES-256-GCM về văn bản gốc (tương thích ngược nếu dữ liệu cũ chưa mã hóa)
   */
  decryptPii(ciphertext?: string | null): string | null {
    if (!ciphertext) return null;
    const raw = String(ciphertext).trim();
    if (!raw) return null;
    if (!raw.startsWith(ENC_PREFIX)) return raw;

    try {
      const parts = raw.slice(ENC_PREFIX.length).split(':');
      if (parts.length !== 3) return null;
      const [ivHex, tagHex, dataHex] = parts;
      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.aesKey,
        Buffer.from(ivHex, 'hex'),
      );
      decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataHex, 'hex')),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      return null;
    }
  }

  /**
   * Tạo Blind Index bằng HMAC-SHA256 để tra cứu / kiểm tra trùng CCCD mà không lộ bản rõ
   */
  hashBlindIndex(value?: string | null): string | null {
    if (!value) return null;
    const normalized = this.decryptPii(value) || String(value).trim();
    if (!normalized) return null;
    return crypto
      .createHmac('sha256', this.hmacSecret)
      .update(normalized, 'utf8')
      .digest('hex');
  }

  /**
   * Che giấu số CCCD 12 chữ số (Ví dụ: 075201005678 -> 075******678)
   */
  maskCitizenId(value?: string | null): string | null {
    const plain = this.decryptPii(value);
    if (!plain) return null;
    if (plain.length <= 6) return '*'.repeat(plain.length);
    return `${plain.slice(0, 3)}${'*'.repeat(plain.length - 6)}${plain.slice(-3)}`;
  }

  /**
   * Che giấu số điện thoại (Ví dụ: 0918123456 -> 091****456)
   */
  maskPhone(value?: string | null): string {
    const plain = this.decryptPii(value);
    if (!plain) return '';
    if (plain.length <= 6) return '*'.repeat(plain.length);
    return `${plain.slice(0, 3)}${'*'.repeat(plain.length - 6)}${plain.slice(-3)}`;
  }

  /**
   * Làm sạch dữ liệu Người dùng trước khi trả qua API (bỏ passwordHash/citizenIdHash, che CCCD & SĐT)
   */
  sanitizeUserForClient(
    user: UserEntity,
    viewerRole?: UserRole,
    viewerUserId?: number,
  ): Omit<UserEntity, 'passwordHash' | 'citizenIdHash'> & {
    piiProtected: boolean;
  } {
    const { passwordHash: _ph, citizenIdHash: _ch, ...rest } = user;
    const isSelf = viewerUserId !== undefined && Number(viewerUserId) === Number(user.id);
    const canViewMasked =
      isSelf || viewerRole === UserRole.ADMIN || viewerRole === UserRole.OPERATOR;

    return {
      ...rest,
      phone: canViewMasked ? this.maskPhone(user.phone) : '***-****-***',
      citizenIdNumber: canViewMasked
        ? this.maskCitizenId(user.citizenIdNumber)
        : null,
      piiProtected: true,
    };
  }

  /**
   * Làm sạch thông tin cá nhân người báo cáo trong Sự cố theo quyền RBAC
   */
  sanitizeIncidentForClient(
    incident: IncidentEntity,
    viewerRole?: UserRole,
    viewerUserId?: number,
  ): IncidentEntity {
    const isOwner =
      viewerUserId !== undefined &&
      Number(viewerUserId) === Number(incident.reporterId);
    const isStaff =
      viewerRole === UserRole.ADMIN || viewerRole === UserRole.OPERATOR;

    if (isStaff || isOwner) {
      return {
        ...incident,
        reporterPhone: incident.reporterPhone
          ? this.maskPhone(incident.reporterPhone)
          : undefined,
        reporterCitizenId: incident.reporterCitizenId
          ? this.maskCitizenId(incident.reporterCitizenId) || undefined
          : undefined,
      };
    }

    // Người dân khác không xem thông tin CCCD/SĐT/Email của người báo cáo khác
    return {
      ...incident,
      reporterPhone: undefined,
      reporterEmail: undefined,
      reporterCitizenId: undefined,
    };
  }
}
