/**
 * Tiện ích Bảo mật & Che giấu Dữ liệu Cá nhân (PII Protection) trên Frontend
 * Tuân thủ Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân:
 *   - Che giấu số CCCD 12 số (075201005678 -> 075******678)
 *   - Che giấu số điện thoại (0918123456 -> 091****456)
 *   - Hỗ trợ băm SHA-256 (Web Crypto API) trước khi lưu trữ hoặc đối chiếu cục bộ
 */

export function maskCitizenId(value?: string | null): string {
  if (!value) return 'Chưa định danh';
  const raw = String(value).trim();
  if (!raw) return 'Chưa định danh';
  if (raw.includes('*')) return raw;
  if (raw.length <= 6) return '*'.repeat(raw.length);
  return `${raw.slice(0, 3)}${'*'.repeat(raw.length - 6)}${raw.slice(-3)}`;
}

export function maskPhone(value?: string | null): string {
  if (!value) return 'Chưa cập nhật';
  const raw = String(value).trim();
  if (!raw) return 'Chưa cập nhật';
  if (raw.includes('*')) return raw;
  if (raw.length <= 6) return '*'.repeat(raw.length);
  return `${raw.slice(0, 3)}${'*'.repeat(raw.length - 6)}${raw.slice(-3)}`;
}

/**
 * Băm SHA-256 sử dụng Web Crypto API (hỗ trợ kiểm tra trùng lặp không lưu văn bản rõ)
 */
export async function sha256Hex(plaintext: string): Promise<string> {
  const input = plaintext.trim();
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback FNV-1a deterministic hex khi truy cập qua HTTP không có secure context
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fnv1a_${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}
