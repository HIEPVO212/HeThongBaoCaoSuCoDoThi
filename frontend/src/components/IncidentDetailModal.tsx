/**
 * Modal xem chi tiết sự cố & cập nhật trạng thái xử lý
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  MapPin,
  Megaphone,
  Printer,
  ShieldCheck,
  Star,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { apiClient, HIGHER_AUTHORITIES } from '../api/apiClient';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import { maskCitizenId, maskPhone } from '../utils/piiSecurity';
import {
  IncidentItem,
  IncidentPriority,
  IncidentStatus,
  UserRole,
} from '../types/system.types';

interface IncidentDetailModalProps {
  incident: IncidentItem | null;
  currentUserRole: UserRole;
  onClose: () => void;
  onUpdateStatus: (
    incidentId: number,
    payload: {
      newStatus: IncidentStatus;
      priority?: IncidentPriority;
      operatorNote?: string;
      rejectionReason?: string;
      resolutionImageUrl?: string;
    },
  ) => Promise<void>;
  onUrgeOperator?: (
    incidentId: number,
    payload: {
      note: string;
      reassignToOperatorId?: number;
      escalatePriority?: boolean;
    },
  ) => Promise<void>;
  onRequestEscalation?: (
    incidentId: number,
    payload: {
      targetAgency: string;
      reason: string;
      safetyMeasureNote: string;
    },
  ) => Promise<void>;
  onDecideEscalation?: (
    incidentId: number,
    payload: {
      decision: 'APPROVE' | 'RETURN';
      targetAgency?: string;
      directiveNote: string;
    },
  ) => Promise<void>;
}

const OPERATOR_OPTIONS = [
  { id: 2, fullName: 'Trần Quốc Bảo', dept: 'Đội Duy tu 1 (Quang Vinh)' },
  { id: 3, fullName: 'Lê Thị Minh Châu', dept: 'Đội Quản lý 2 (Văn Miếu - Bửu Long)' },
  { id: 4, fullName: 'Võ Hoàng Hải', dept: 'Tổ Hạ tầng 3 (CMT8 - Hòa Bình)' },
];

const STATUS_LABELS: Record<IncidentStatus, string> = {
  PENDING: 'Chờ tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã khắc phục',
  REJECTED: 'Từ chối',
};

const PRIORITY_LABELS: Record<IncidentPriority, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  CRITICAL: 'Khẩn cấp',
};

export const IncidentDetailModal: React.FC<IncidentDetailModalProps> = (
  props,
) => {
  if (!props.incident) return null;
  return <IncidentDetailModalBody key={props.incident.id} {...props} incident={props.incident} />;
};

const IncidentDetailModalBody: React.FC<
  Omit<IncidentDetailModalProps, 'incident'> & { incident: IncidentItem }
> = ({
  incident,
  currentUserRole,
  onClose,
  onUpdateStatus,
  onUrgeOperator,
  onRequestEscalation,
  onDecideEscalation,
}) => {
  const canManage =
    currentUserRole === 'OPERATOR' || currentUserRole === 'ADMIN';

  const [newStatus, setNewStatus] = useState<IncidentStatus>(incident.status);
  const [priority, setPriority] = useState<IncidentPriority>(incident.priority);
  const [operatorNote, setOperatorNote] = useState<string>(
    incident.operatorNote || '',
  );
  const [rejectionReason, setRejectionReason] = useState<string>(
    incident.rejectionReason || '',
  );
  const [resolutionImageUrl, setResolutionImageUrl] = useState<string>(
    incident.resolutionImageUrl || '/images/repaired_road.jpg',
  );
  const [citizenRating, setCitizenRating] = useState<number>(
    incident.citizenRating || 5,
  );
  const [citizenFeedback, setCitizenFeedback] = useState<string>(
    incident.citizenFeedback ||
      'Đơn vị thi công đã khắc phục kịp thời, mặt đường và hạ tầng đã an toàn trở lại.',
  );
  const [ratingSavedMsg, setRatingSavedMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [penaltyNotice, setPenaltyNotice] = useState<string | null>(null);

  const [urgeNote, setUrgeNote] = useState<string>(
    `Yêu cầu Cán bộ ${incident.assignedOperatorName || 'phụ trách'} khẩn trương xuống hiện trường xử lý dứt điểm hồ sơ ${incident.incidentCode} và báo cáo ảnh nghiệm thu ngay.`,
  );
  const [reassignOperatorId, setReassignOperatorId] = useState<string>('');
  const [escalatePriority, setEscalatePriority] = useState<boolean>(false);
  const [urgeSubmitting, setUrgeSubmitting] = useState(false);
  const [urgeSentMsg, setUrgeSentMsg] = useState<string | null>(null);

  const defaultAgency =
    incident.categoryCode === 'STREET_LIGHT'
      ? HIGHER_AUTHORITIES[3]
      : incident.categoryCode === 'FALLEN_TREE' ||
          incident.categoryCode === 'ILLEGAL_DUMPING'
        ? HIGHER_AUTHORITIES[4]
        : incident.categoryCode === 'SUBSIDENCE' ||
            incident.categoryCode === 'FLOODING'
          ? HIGHER_AUTHORITIES[0]
          : HIGHER_AUTHORITIES[1];

  const [escAgency, setEscAgency] = useState<string>(
    incident.escalationTargetAgency || defaultAgency,
  );
  const [escReason, setEscReason] = useState<string>(
    incident.escalationReason ||
      'Vượt thẩm quyền & năng lực thiết bị cấp Phường (cần xe cơ giới / kinh phí chuyên ngành)',
  );
  const [escSafetyNote, setEscSafetyNote] = useState<string>(
    'Đã cử cán bộ kiểm tra hiện trường, căng dây rào chắn và đặt biển cảnh báo an toàn tạm thời cho người dân.',
  );
  const [escDirective, setEscDirective] = useState<string>(
    `Thống nhất chuyển liên thông lên ${incident.escalationTargetAgency || defaultAgency} phối hợp xử lý khẩn cấp; Phường duy trì rào chắn cảnh báo tại hiện trường.`,
  );
  const [escSubmitting, setEscSubmitting] = useState(false);
  const [escFeedbackMsg, setEscFeedbackMsg] = useState<string | null>(null);

  const handleRequestEscalation = async () => {
    if (!onRequestEscalation || !escReason.trim()) return;
    setEscSubmitting(true);
    setEscFeedbackMsg(null);
    try {
      await onRequestEscalation(incident.id, {
        targetAgency: escAgency,
        reason: escReason.trim(),
        safetyMeasureNote: escSafetyNote.trim(),
      });
      setEscFeedbackMsg(
        `Đã gửi kiến nghị chuyển cấp trên (${escAgency}) tới Lãnh đạo Phường phê duyệt!`,
      );
    } finally {
      setEscSubmitting(false);
    }
  };

  const handleDecideEscalation = async (decision: 'APPROVE' | 'RETURN') => {
    if (!onDecideEscalation || !escDirective.trim()) return;
    setEscSubmitting(true);
    setEscFeedbackMsg(null);
    try {
      await onDecideEscalation(incident.id, {
        decision,
        targetAgency: escAgency,
        directiveNote: escDirective.trim(),
      });
      setEscFeedbackMsg(
        decision === 'APPROVE'
          ? `Đã ký công văn chuyển chính thức hồ sơ lên ${escAgency}!`
          : `Đã trả lại hồ sơ yêu cầu Cán bộ Phường tiếp tục xử lý.`,
      );
    } finally {
      setEscSubmitting(false);
    }
  };

  const handleSendUrgeOrder = async () => {
    if (!onUrgeOperator || !urgeNote.trim()) return;
    setUrgeSubmitting(true);
    setUrgeSentMsg(null);
    try {
      await onUrgeOperator(incident.id, {
        note: urgeNote.trim(),
        reassignToOperatorId: reassignOperatorId
          ? Number(reassignOperatorId)
          : undefined,
        escalatePriority,
      });
      const targetOp = reassignOperatorId
        ? OPERATOR_OPTIONS.find((o) => o.id === Number(reassignOperatorId))
            ?.fullName
        : incident.assignedOperatorName;
      setUrgeSentMsg(
        reassignOperatorId
          ? `Đã phát Lệnh Đôn đốc & điều chuyển hồ sơ sang Cán bộ ${targetOp} xử lý ngay!`
          : `Đã phát Lệnh Đôn đốc tới Cán bộ ${targetOp || 'phụ trách'} và ghi Nhật ký hệ thống!`,
      );
      setReassignOperatorId('');
    } finally {
      setUrgeSubmitting(false);
    }
  };

  const handleSaveCitizenRating = async () => {
    await apiClient.submitCitizenRating(incident.id, {
      rating: citizenRating,
      feedback: citizenFeedback,
    });
    setRatingSavedMsg(
      `Đã ghi nhận đánh giá ${citizenRating}/5 sao của người dân cho hồ sơ ${incident.incidentCode}.`,
    );
  };

  const handleResolutionFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 800, 0.72);
      setResolutionImageUrl(compressed);
    } catch {
      // Bỏ qua nếu không đọc được tệp
    }
  };

  const handlePenalizeReporter = async (lockAccount: boolean) => {
    await apiClient.penalizeReporterAccount({
      reporterId: incident.reporterId,
      incidentCode: incident.incidentCode,
      lockAccount,
      reason:
        rejectionReason ||
        operatorNote ||
        'Gửi phản ánh sai sự thật / hình ảnh spam quậy phá hệ thống',
    });
    const maskedCccd = maskCitizenId(incident.reporterCitizenId || '075201005678');
    setPenaltyNotice(
      lockAccount
        ? `Đã ghi nhận vi phạm và KHÓA tài khoản công dân ${incident.reporterName} (CCCD: ${maskedCccd}).`
        : `Đã ghi nhận cảnh cáo vi phạm vào hồ sơ CCCD ${maskedCccd} của ${incident.reporterName}.`,
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onUpdateStatus(incident.id, {
        newStatus,
        priority,
        operatorNote,
        rejectionReason:
          newStatus === 'REJECTED' ? rejectionReason || operatorNote : undefined,
        resolutionImageUrl:
          newStatus === 'RESOLVED' ? resolutionImageUrl || undefined : undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Lỗi khi cập nhật trạng thái',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-900/50 p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                {incident.incidentCode}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded bg-slate-100 text-slate-700">
                {incident.categoryName}
              </span>
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
                <ThumbsUp className="w-3 h-3" />
                {incident.upvoteCount || 1} người dân xác nhận
              </span>
              {incident.status === 'REJECTED' && (
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-700 border border-red-300">
                  Đã từ chối
                </span>
              )}
              {incident.isSpam && (
                <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                  Ảnh không hợp lệ (Spam)
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-1 break-words">
              {incident.title}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
              title="In biên bản / phiếu xử lý hiện trường"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">In biên bản</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md hover:bg-slate-100 text-slate-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Cột Trái */}
          <div className="lg:col-span-7 space-y-4">
            {/* Đối chiếu ảnh Trước khi xử lý & Sau khi khắc phục (Chỉ hiển thị khi đã khắc phục / đang chọn khắc phục) */}
            {incident.status !== 'REJECTED' &&
            (incident.status === 'RESOLVED' ||
              (canManage && newStatus === 'RESOLVED')) ? (
              <div className="rounded-lg overflow-hidden border border-emerald-200 bg-emerald-50/30 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Đối chiếu hiện trường Trước & Sau khi khắc phục
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                    Đã nghiệm thu hình ảnh
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-md overflow-hidden border border-slate-200 bg-white">
                    <div className="px-2.5 py-1 bg-amber-50 border-b border-amber-200 text-[11px] font-semibold text-amber-800">
                      1. Ảnh Trước khi xử lý (Người dân gửi)
                    </div>
                    <img
                      src={
                        incident.primaryImageUrl ||
                        '/images/pothole_road.jpg'
                      }
                      alt={incident.title}
                      className="w-full h-44 object-cover"
                    />
                  </div>
                  <div className="rounded-md overflow-hidden border border-emerald-300 bg-white">
                    <div className="px-2.5 py-1 bg-emerald-50 border-b border-emerald-200 text-[11px] font-semibold text-emerald-800">
                      2. Ảnh Sau khi khắc phục (Đơn vị thi công)
                    </div>
                    <img
                      src={
                        incident.resolutionImageUrl ||
                        resolutionImageUrl ||
                        '/images/repaired_road.jpg'
                      }
                      alt="Sau khi khắc phục"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                </div>
                <div className="px-2 pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Tọa độ: {Number(incident.latitude).toFixed(6)},{' '}
                    {Number(incident.longitude).toFixed(6)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Tiếp nhận:{' '}
                    {new Date(incident.reportedTimestamp).toLocaleString(
                      'vi-VN',
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={
                    incident.primaryImageUrl ||
                    '/images/pothole_road.jpg'
                  }
                  alt={incident.title}
                  className="w-full h-60 object-cover"
                />
                <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Tọa độ: {Number(incident.latitude).toFixed(6)},{' '}
                    {Number(incident.longitude).toFixed(6)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {new Date(incident.reportedTimestamp).toLocaleString(
                      'vi-VN',
                    )}
                  </span>
                </div>
              </div>
            )}

            {incident.status === 'REJECTED' && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs text-red-900 space-y-1">
                <div className="font-bold text-red-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  Hồ sơ đã bị Từ chối tiếp nhận / xử lý
                </div>
                <div>
                  <strong>Lý do từ chối:</strong>{' '}
                  {incident.rejectionReason ||
                    incident.operatorNote ||
                    'Hình ảnh hoặc nội dung không đạt điều kiện xử lý.'}
                </div>
              </div>
            )}

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Kết quả phân loại ảnh tự động
                </span>
                <span className="text-slate-600">
                  Độ tin cậy: <strong>{incident.aiConfidence ?? 92.5}%</strong>
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {incident.aiAnalysisNote}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-white border border-slate-200 space-y-2.5 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">
                  Địa điểm tại Phường Trấn Biên (Đồng Nai):
                </span>
                <span className="font-medium text-slate-800">
                  {incident.address}, {incident.ward ? `${incident.ward}, ` : ''}
                  {incident.district}
                </span>
              </div>
              {incident.categoryCode === 'FLOODING' ||
              incident.roadSegmentLabel ? (
                <div className="p-2.5 rounded-md bg-sky-50 border border-sky-200 text-xs text-sky-900">
                  <span className="font-bold block text-sky-800">
                    🌊 Đoạn đường / Tuyến đường bị ngập:
                  </span>
                  <span className="mt-0.5 block">
                    {incident.roadSegmentLabel ||
                      `Đoạn tuyến đường qua ${incident.address}`}
                  </span>
                </div>
              ) : (
                <div className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center justify-between">
                  <span>
                    <strong>📍 Loại định vị GIS:</strong> Điểm sự cố cố định (Tại vị trí chấm)
                  </span>
                  <span className="font-mono text-slate-600">
                    {Number(incident.latitude).toFixed(5)},{' '}
                    {Number(incident.longitude).toFixed(5)}
                  </span>
                </div>
              )}
              <div>
                <span className="text-xs text-slate-500 block">
                  Nội dung phản ánh:
                </span>
                <p className="text-slate-700 mt-0.5">{incident.description}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      Hồ sơ định danh người gửi phản ánh:
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Đã xác thực CCCD & OTP
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-slate-700">
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Họ và tên:
                      </span>
                      <strong className="text-slate-900">
                        {incident.reporterName}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        Số CCCD (Mã hóa AES-256-GCM):
                      </span>
                      <strong className="font-mono text-blue-700 inline-flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5" />
                        {maskCitizenId(incident.reporterCitizenId || '075201005678')}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">
                        SĐT xác thực OTP:
                      </span>
                      <strong className="text-slate-900">
                        {maskPhone(incident.reporterPhone || '0918123456')}
                      </strong>
                    </div>
                  </div>

                  {canManage && (
                    <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">
                        Lịch sử vi phạm/quậy phá:{' '}
                        <strong
                          className={
                            (incident.reporterSpamViolations || 0) > 0
                              ? 'text-red-600'
                              : 'text-slate-700'
                          }
                        >
                          {incident.reporterSpamViolations || 0} lần
                        </strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePenalizeReporter(false)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-semibold transition"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Cảnh cáo vi phạm CCCD
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePenalizeReporter(true)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold transition"
                        >
                          <Lock className="w-3 h-3" />
                          Khóa tài khoản quậy phá
                        </button>
                      </div>
                    </div>
                  )}

                  {penaltyNotice && (
                    <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                      {penaltyNotice}
                    </div>
                  )}
                </div>

                {/* Hồ sơ Cán bộ tiếp nhận & Giám sát trách nhiệm thực thi */}
                <div
                  className={`p-3 rounded-lg border space-y-1.5 text-xs ${
                    canManage &&
                    !incident.isSpam &&
                    incident.status === 'PENDING' &&
                    incident.assignedOperatorName
                      ? 'bg-red-50 border-red-300 text-red-900'
                      : 'bg-blue-50/50 border-blue-200 text-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      Cán bộ tiếp nhận:{' '}
                      <strong className="text-slate-900">
                        {incident.assignedOperatorName || 'Chưa phân công'}
                      </strong>
                    </span>
                    {!incident.isSpam &&
                    incident.status === 'PENDING' &&
                    incident.assignedOperatorName ? (
                      currentUserRole === 'ADMIN' ? (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white font-extrabold text-[10px] uppercase">
                          🚨 Tiếp nhận nhưng KHÔNG làm (Quá hạn SLA{' '}
                          {incident.slaHours || 24}h)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                          ⏳ Đã tiếp nhận • Chờ triển khai hiện trường
                        </span>
                      )
                    ) : incident.status === 'IN_PROGRESS' ? (
                      <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-bold text-[10px]">
                        🔧 Đang triển khai xử lý
                      </span>
                    ) : incident.status === 'RESOLVED' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold text-[10px]">
                        ✅ Đã xử lý hoàn tất
                      </span>
                    ) : null}
                  </div>
                  {incident.operatorNote && (
                    <div className="p-2 rounded bg-white border border-blue-200 text-[11px] text-slate-700">
                      <span className="font-bold text-blue-800 block">
                        💬 Phản hồi từ Cán bộ xử lý gửi Người dân:
                      </span>
                      <span className="mt-0.5 block">{incident.operatorNote}</span>
                    </div>
                  )}
                  {currentUserRole === 'ADMIN' &&
                    !incident.isSpam &&
                    incident.status === 'PENDING' &&
                    incident.assignedOperatorName && (
                      <p className="text-[11px] text-red-800 font-medium">
                        ⚠️ Cảnh báo cấp quản lý: Cán bộ{' '}
                        <strong>{incident.assignedOperatorName}</strong> đã nhận
                        bàn giao hồ sơ nhưng chưa xuống hiện trường xử lý và chưa
                        cập nhật báo cáo khắc phục.
                      </p>
                    )}

                  {(incident.urgeCount || 0) > 0 && (
                    <div className="p-2.5 rounded bg-red-100/90 border border-red-300 text-[11px] text-red-950 space-y-1">
                      <div className="font-bold text-red-800 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1">
                          <Megaphone className="w-3.5 h-3.5 text-red-700" />
                          Lệnh Đôn đốc từ Cấp trên (Lần {incident.urgeCount})
                        </span>
                        {incident.lastUrgedAt && (
                          <span className="text-[10px] font-normal text-red-700">
                            {new Date(incident.lastUrgedAt).toLocaleString('vi-VN')}
                          </span>
                        )}
                      </div>
                      <div>
                        <strong>Người chỉ đạo:</strong>{' '}
                        {incident.lastUrgedByName || 'Quản lý cấp trên'} —{' '}
                        <span>&ldquo;{incident.lastUrgeNote}&rdquo;</span>
                      </div>
                    </div>
                  )}

                  {incident.escalationStatus &&
                    incident.escalationStatus !== 'NONE' && (
                      <div className="p-2.5 rounded bg-purple-50 border border-purple-300 text-[11px] text-purple-950 space-y-1">
                        <div className="font-bold text-purple-900 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1">
                            <Building2 className="w-3.5 h-3.5 text-purple-700" />
                            {incident.escalationStatus === 'REQUESTED_BY_OPERATOR'
                              ? 'Kiến nghị chuyển Cấp trên (Chờ Lãnh đạo Phường duyệt)'
                              : incident.escalationStatus ===
                                  'ESCALATED_TO_HIGHER_AUTHORITY'
                                ? `Đã chuyển Cấp trên (${incident.escalationDispatchCode || 'Liên thông'})`
                                : 'Lãnh đạo trả lại Cấp Phường tự xử lý'}
                          </span>
                        </div>
                        {incident.escalationTargetAgency && (
                          <div>
                            <strong>Đơn vị cấp trên tiếp nhận:</strong>{' '}
                            {incident.escalationTargetAgency}
                          </div>
                        )}
                        {incident.escalationReason && (
                          <div>
                            <strong>Lý do vượt tầm:</strong>{' '}
                            {incident.escalationReason}
                          </div>
                        )}
                      </div>
                    )}
                </div>
              </div>
            </div>
          </div>

          {/* Cột Phải */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
              <h4 className="text-xs font-semibold uppercase text-slate-600 mb-3 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                Lịch sử xử lý
              </h4>
              <div className="space-y-3 border-l-2 border-slate-200 ml-2 pl-4">
                {(incident.statusLogs || []).map((log) => (
                  <div key={log.id} className="relative text-xs">
                    <span className="w-2 h-2 rounded-full bg-blue-600 absolute -left-[19px] top-1.5" />
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-semibold text-slate-800">
                        {STATUS_LABELS[log.newStatus] || log.newStatus}
                      </span>
                      <span>
                        {new Date(log.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{log.note}</p>
                  </div>
                ))}
              </div>
            </div>

            {currentUserRole === 'ADMIN' &&
              onUrgeOperator &&
              !incident.isSpam &&
              incident.status !== 'RESOLVED' &&
              incident.status !== 'REJECTED' && (
                <div className="p-4 rounded-lg bg-red-50/70 border-2 border-red-300 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase text-red-900 flex items-center gap-1.5">
                      <Megaphone className="w-4 h-4 text-red-600" />
                      Đôn đốc Cán bộ xử lý (Cấp trên)
                    </h4>
                    <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                      Đã đôn đốc: {incident.urgeCount || 0} lần
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Yêu cầu xuống hiện trường xử lý dứt điểm trong 2 giờ tới.',
                      'Hồ sơ quá hạn SLA - Báo cáo giải trình nguyên nhân ngay.',
                      'Chuyển giao tổ ứng trực khác xử lý thay do chậm tiến độ.',
                    ].map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() => setUrgeNote(tpl)}
                        className="px-2 py-1 rounded bg-white hover:bg-red-100 border border-red-200 text-[10px] font-medium text-red-900 transition"
                      >
                        + {tpl}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-red-900 mb-1">
                      Nội dung Lệnh Đôn đốc gửi Cán bộ
                    </label>
                    <textarea
                      rows={2}
                      value={urgeNote}
                      onChange={(e) => setUrgeNote(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-red-200 text-xs text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-red-900 mb-1">
                      Điều chuyển sang Cán bộ khác (Nếu cán bộ hiện tại không làm)
                    </label>
                    <select
                      value={reassignOperatorId}
                      onChange={(e) => setReassignOperatorId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-red-200 text-xs text-slate-800"
                    >
                      <option value="">
                        Giữ nguyên: {incident.assignedOperatorName || 'Chờ nhận'}
                      </option>
                      {OPERATOR_OPTIONS.map((op) => (
                        <option key={op.id} value={op.id}>
                          Điều chuyển cho: {op.fullName} ({op.dept})
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-red-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={escalatePriority}
                      onChange={(e) => setEscalatePriority(e.target.checked)}
                      className="rounded border-red-300"
                    />
                    <span>Nâng mức ưu tiên hồ sơ lên KHẨN CẤP (SLA 4h)</span>
                  </label>

                  {urgeSentMsg && (
                    <div className="p-2 rounded bg-emerald-50 border border-emerald-300 text-[11px] text-emerald-900 font-semibold">
                      ✅ {urgeSentMsg}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={urgeSubmitting || !urgeNote.trim()}
                    onClick={handleSendUrgeOrder}
                    className="w-full py-2 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    {urgeSubmitting
                      ? 'Đang gửi lệnh đôn đốc...'
                      : 'Gửi Lệnh Đôn đốc & Lưu Nhật ký'}
                  </button>
                </div>
              )}

            {/* Cán bộ Phường: Kiến nghị chuyển Cấp trên khi sự cố vượt khả năng/thẩm quyền */}
            {currentUserRole === 'OPERATOR' &&
              onRequestEscalation &&
              !incident.isSpam &&
              incident.status !== 'RESOLVED' &&
              incident.status !== 'REJECTED' &&
              incident.escalationStatus !== 'ESCALATED_TO_HIGHER_AUTHORITY' && (
                <div className="p-4 rounded-lg bg-purple-50/70 border border-purple-300 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase text-purple-900 flex items-center gap-1.5">
                      <ArrowUpRight className="w-4 h-4 text-purple-700" />
                      Ngoài tầm xử lý? Đưa lên Cấp trên
                    </h4>
                    {incident.escalationStatus === 'REQUESTED_BY_OPERATOR' && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                        Đang chờ Phường duyệt
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                      Cơ quan / Đơn vị cấp trên đề xuất tiếp nhận
                    </label>
                    <select
                      value={escAgency}
                      onChange={(e) => setEscAgency(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-purple-200 text-xs text-slate-800"
                    >
                      {HIGHER_AUTHORITIES.map((ag) => (
                        <option key={ag} value={ag}>
                          {ag}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                      Lý do vượt tầm xử lý cấp Phường
                    </label>
                    <input
                      type="text"
                      value={escReason}
                      onChange={(e) => setEscReason(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-purple-200 text-xs text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                      Biện pháp an toàn tạm thời tại hiện trường *
                    </label>
                    <textarea
                      rows={2}
                      value={escSafetyNote}
                      onChange={(e) => setEscSafetyNote(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-purple-200 text-xs text-slate-800"
                    />
                  </div>

                  {escFeedbackMsg && (
                    <div className="p-2 rounded bg-emerald-50 border border-emerald-300 text-[11px] text-emerald-900 font-semibold">
                      ✅ {escFeedbackMsg}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={escSubmitting || !escReason.trim() || !escSafetyNote.trim()}
                    onClick={handleRequestEscalation}
                    className="w-full py-2 rounded-md bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    {escSubmitting
                      ? 'Đang gửi kiến nghị...'
                      : 'Gửi kiến nghị lên Quản lý cấp trên'}
                  </button>
                </div>
              )}

            {/* Lãnh đạo Phường (ADMIN): Ký duyệt chuyển lên UBND TP / Sở / Điện lực hoặc trả lại Phường */}
            {currentUserRole === 'ADMIN' &&
              onDecideEscalation &&
              !incident.isSpam &&
              incident.status !== 'RESOLVED' &&
              incident.status !== 'REJECTED' && (
                <div
                  className={`p-4 rounded-lg border-2 space-y-2.5 ${
                    incident.escalationStatus === 'REQUESTED_BY_OPERATOR'
                      ? 'bg-purple-50 border-purple-500 shadow-sm'
                      : 'bg-purple-50/50 border-purple-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase text-purple-950 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-purple-700" />
                      Chuyển tuyến Cấp trên cao hơn (TP / Sở / Điện lực)
                    </h4>
                    {incident.escalationDispatchCode && (
                      <span className="px-2 py-0.5 rounded bg-purple-700 text-white text-[10px] font-mono font-bold">
                        {incident.escalationDispatchCode}
                      </span>
                    )}
                  </div>

                  {incident.escalationStatus === 'REQUESTED_BY_OPERATOR' && (
                    <div className="p-2 rounded bg-amber-50 border border-amber-300 text-[11px] text-amber-950">
                      <strong>📩 Cán bộ {incident.escalationRequestedByName} kiến nghị vượt tầm:</strong>{' '}
                      {incident.escalationReason}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                      Cơ quan cấp trên tiếp nhận chính thức
                    </label>
                    <select
                      value={escAgency}
                      onChange={(e) => {
                        setEscAgency(e.target.value);
                        setEscDirective(
                          `Thống nhất chuyển liên thông lên ${e.target.value} phối hợp xử lý khẩn cấp; Phường duy trì rào chắn cảnh báo tại hiện trường.`,
                        );
                      }}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-purple-200 text-xs text-slate-800"
                    >
                      {HIGHER_AUTHORITIES.map((ag) => (
                        <option key={ag} value={ag}>
                          {ag}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-purple-900 mb-1">
                      Nội dung Công văn / Ý kiến chỉ đạo
                    </label>
                    <textarea
                      rows={2}
                      value={escDirective}
                      onChange={(e) => setEscDirective(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded bg-white border border-purple-200 text-xs text-slate-800"
                    />
                  </div>

                  {escFeedbackMsg && (
                    <div className="p-2 rounded bg-emerald-50 border border-emerald-300 text-[11px] text-emerald-900 font-semibold">
                      ✅ {escFeedbackMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={escSubmitting || !escDirective.trim()}
                      onClick={() => handleDecideEscalation('APPROVE')}
                      className="flex-1 py-2 px-3 rounded-md bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      {escSubmitting
                        ? 'Đang ký chuyển...'
                        : 'Ký chuyển lên Cấp trên'}
                    </button>
                    {incident.escalationStatus === 'REQUESTED_BY_OPERATOR' && (
                      <button
                        type="button"
                        disabled={escSubmitting}
                        onClick={() => handleDecideEscalation('RETURN')}
                        className="py-2 px-3 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold transition"
                      >
                        Trả lại Phường làm
                      </button>
                    )}
                  </div>
                </div>
              )}

            {canManage ? (
              <form
                onSubmit={handleSubmit}
                className="p-4 rounded-lg bg-white border border-slate-200 space-y-3"
              >
                <h4 className="text-sm font-semibold text-slate-900">
                  Cập nhật trạng thái xử lý
                </h4>

                {errorMsg && (
                  <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Trạng thái
                    </label>
                    <select
                      value={newStatus}
                      onChange={(e) =>
                        setNewStatus(e.target.value as IncidentStatus)
                      }
                      className="w-full px-2.5 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-800"
                    >
                      <option value="PENDING">Chờ tiếp nhận</option>
                      <option value="IN_PROGRESS">Đang xử lý</option>
                      <option value="RESOLVED">Đã khắc phục</option>
                      <option value="REJECTED">Từ chối</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Mức độ ưu tiên
                    </label>
                    <select
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as IncidentPriority)
                      }
                      className="w-full px-2.5 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-800"
                    >
                      {(Object.keys(PRIORITY_LABELS) as IncidentPriority[]).map(
                        (p) => (
                          <option key={p} value={p}>
                            {PRIORITY_LABELS[p]}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Ghi chú xử lý
                  </label>
                  <textarea
                    rows={3}
                    value={operatorNote}
                    onChange={(e) => setOperatorNote(e.target.value)}
                    placeholder="Nhập nội dung xử lý hoặc kết quả kiểm tra hiện trường..."
                    className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-xs text-slate-800"
                  />
                </div>

                {newStatus === 'REJECTED' && (
                  <div>
                    <label className="block text-xs font-medium text-red-700 mb-1">
                      Lý do từ chối *
                    </label>
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Nhập lý do từ chối phản ánh..."
                      className="w-full px-3 py-2 rounded-md bg-white border border-red-300 text-xs text-slate-800"
                    />
                  </div>
                )}

                {newStatus === 'RESOLVED' && (
                  <div className="space-y-2 p-2.5 rounded-md bg-emerald-50/60 border border-emerald-200">
                    <label className="block text-xs font-semibold text-emerald-800">
                      Ảnh hiện trường sau khi khắc phục (Minh chứng nghiệm thu)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={resolutionImageUrl}
                        onChange={(e) => setResolutionImageUrl(e.target.value)}
                        placeholder="https://..."
                        className="flex-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs text-slate-800"
                      />
                      <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-xs font-medium text-slate-700 shrink-0">
                        <Camera className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Tải ảnh</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleResolutionFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-xs font-semibold text-white transition"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu cập nhật'}
                </button>
              </form>
            ) : (
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Thông tin tiến độ được cập nhật trực tiếp khi cán bộ chuyên trách xử lý sự cố.
              </div>
            )}

            {/* Đánh giá mức độ hài lòng của Người dân (1-5 sao) — chỉ hiển thị khi đã khắc phục */}
            {incident.status === 'RESOLVED' && (
              <div className="p-4 rounded-lg bg-amber-50/40 border border-amber-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase text-amber-900 flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                    Đánh giá nghiệm thu của Người dân
                  </h4>
                  <span className="text-xs font-bold text-amber-700">
                    {citizenRating}/5 Sao
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setCitizenRating(starVal)}
                      className="p-1 rounded hover:bg-amber-100 transition"
                      title={`Đánh giá ${starVal} sao`}
                    >
                      <Star
                        className={`w-5 h-5 ${
                          starVal <= citizenRating
                            ? 'text-amber-500 fill-amber-400'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs text-slate-600 ml-1 font-medium">
                    {citizenRating === 5
                      ? 'Rất hài lòng'
                      : citizenRating === 4
                        ? 'Hài lòng'
                        : citizenRating === 3
                          ? 'Bình thường'
                          : 'Cần xử lý lại'}
                  </span>
                </div>

                <textarea
                  rows={2}
                  value={citizenFeedback}
                  onChange={(e) => setCitizenFeedback(e.target.value)}
                  placeholder="Nhập ý kiến nhận xét của người dân về chất lượng khắc phục sự cố..."
                  className="w-full px-2.5 py-1.5 rounded bg-white border border-amber-200 text-xs text-slate-800"
                />

                {ratingSavedMsg && (
                  <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
                    {ratingSavedMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSaveCitizenRating}
                  className="w-full py-1.5 rounded bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition"
                >
                  Gửi đánh giá chất lượng xử lý
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
