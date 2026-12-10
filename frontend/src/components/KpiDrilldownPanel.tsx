/**
 * Bảng chi tiết khi nhấn vào 4 thẻ KPI (Tổng phản ánh, Điểm nóng & Khẩn cấp, Đã khắc phục / Đang xử lý, Báo cáo rác / Spam)
 * Hiển thị rõ: Ai là cán bộ tiếp nhận, ai đang xử lý, và AI TIẾP NHẬN MÀ KHÔNG LÀM (ngâm hồ sơ quá hạn SLA)
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Megaphone,
  Phone,
  ShieldAlert,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { IncidentItem, RiskWarningItem, UserRole } from '../types/system.types';
import { maskCitizenId, maskPhone } from '../utils/piiSecurity';

export type KpiCardKey =
  | 'TOTAL'
  | 'URGENT'
  | 'PROGRESS'
  | 'SPAM'
  | 'NEGLECTED';

interface KpiDrilldownPanelProps {
  currentUserRole: UserRole;
  activeKpi: KpiCardKey;
  onChangeKpi: (key: KpiCardKey) => void;
  onClose: () => void;
  incidents: IncidentItem[];
  riskWarnings: RiskWarningItem[];
  onSelectIncident: (item: IncidentItem) => void;
  onUrgeIncident?: (
    item: IncidentItem,
    note: string,
    reassignToOperatorId?: number,
  ) => Promise<void>;
}

interface OperatorDirectoryMeta {
  id: number;
  fullName: string;
  phone: string;
  department: string;
  assignedArea: string;
}

const OPERATOR_DIRECTORY: OperatorDirectoryMeta[] = [
  {
    id: 2,
    fullName: 'Trần Quốc Bảo',
    phone: '0902000222',
    department: 'Đội Duy tu Giao thông & Thoát nước Trấn Biên 1',
    assignedArea: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
  },
  {
    id: 3,
    fullName: 'Lê Thị Minh Châu',
    phone: '0903000333',
    department: 'Đội Quản lý Thoát nước & Cây xanh Trấn Biên 2',
    assignedArea: 'KV Văn Miếu Trấn Biên - Bửu Long',
  },
  {
    id: 4,
    fullName: 'Võ Hoàng Hải',
    phone: '0904000444',
    department: 'Tổ Kiểm tra Hạ tầng & Chiếu sáng Trấn Biên 3',
    assignedArea: 'KV Đường Cách Mạng Tháng 8 - Hòa Bình',
  },
];

const PRIORITY_BADGE: Record<string, { label: string; cls: string }> = {
  CRITICAL: {
    label: 'KHẨN CẤP',
    cls: 'bg-red-600 text-white',
  },
  HIGH: {
    label: 'CAO',
    cls: 'bg-orange-600 text-white',
  },
  MEDIUM: {
    label: 'TRUNG BÌNH',
    cls: 'bg-amber-600 text-white',
  },
  LOW: {
    label: 'THẤP',
    cls: 'bg-slate-600 text-white',
  },
};

export function isIncidentNeglectedByOperator(item: IncidentItem): boolean {
  return (
    !item.isSpam &&
    item.status === 'PENDING' &&
    Boolean(item.assignedOperatorId || item.assignedOperatorName)
  );
}

export const KpiDrilldownPanel: React.FC<KpiDrilldownPanelProps> = ({
  currentUserRole,
  activeKpi,
  onChangeKpi,
  onClose,
  incidents,
  riskWarnings,
  onSelectIncident,
  onUrgeIncident,
}) => {
  const [selectedOperatorName, setSelectedOperatorName] = useState<
    string | null
  >(null);
  const [urgingId, setUrgingId] = useState<number | null>(null);
  const [urgeBanner, setUrgeBanner] = useState<string | null>(null);

  // Chỉ Quản lý cấp trên (ADMIN) mới được phép xem bảng giám sát & đôn đốc cán bộ
  if (currentUserRole !== 'ADMIN') {
    return null;
  }

  const handleQuickUrge = async (inc: IncidentItem) => {
    if (!onUrgeIncident) {
      onSelectIncident(inc);
      return;
    }
    setUrgingId(inc.id);
    try {
      const nextCount = (inc.urgeCount || 0) + 1;
      const note =
        nextCount >= 2
          ? `Nhắc nhở lần ${nextCount} (Quá hạn SLA ${inc.slaHours || 24}h): Yêu cầu cán bộ ${inc.assignedOperatorName || 'phụ trách'} xuống hiện trường xử lý dứt điểm trong 2 giờ tới hoặc bàn giao lại tổ khác.`
          : `Yêu cầu cán bộ ${inc.assignedOperatorName || 'phụ trách'} khẩn trương xuống hiện trường xử lý hồ sơ quá hạn SLA (${inc.slaHours || 24}h) và cập nhật ảnh nghiệm thu ngay.`;
      await onUrgeIncident(inc, note);
      setUrgeBanner(
        `Đã phát Lệnh Đôn đốc (Lần ${nextCount}) tới Cán bộ ${inc.assignedOperatorName || 'phụ trách'} cho hồ sơ ${inc.incidentCode} và ghi nhận vào Nhật ký hệ thống.`,
      );
    } finally {
      setUrgingId(null);
    }
  };

  const validIncidents = incidents.filter(
    (i) => !i.isSpam && i.status !== 'REJECTED',
  );
  const urgentIncidents = validIncidents.filter(
    (i) =>
      (i.priority === 'CRITICAL' || i.priority === 'HIGH') &&
      i.status !== 'RESOLVED',
  );
  const progressAndResolvedIncidents = validIncidents.filter(
    (i) =>
      i.status === 'RESOLVED' ||
      i.status === 'IN_PROGRESS' ||
      isIncidentNeglectedByOperator(i),
  );
  const spamIncidents = incidents.filter(
    (i) => i.isSpam || i.status === 'REJECTED',
  );
  const neglectedIncidents = validIncidents.filter(
    isIncidentNeglectedByOperator,
  );

  // Thống kê trách nhiệm của từng Cán bộ tiếp nhận
  const operatorStats = OPERATOR_DIRECTORY.map((op) => {
    const assignedList = validIncidents.filter(
      (i) =>
        i.assignedOperatorId === op.id ||
        i.assignedOperatorName === op.fullName,
    );
    const resolvedList = assignedList.filter((i) => i.status === 'RESOLVED');
    const inProgressList = assignedList.filter(
      (i) => i.status === 'IN_PROGRESS',
    );
    const neglectedList = assignedList.filter(isIncidentNeglectedByOperator);

    return {
      ...op,
      totalAssigned: assignedList.length,
      resolvedCount: resolvedList.length,
      inProgressCount: inProgressList.length,
      neglectedCount: neglectedList.length,
      neglectedItems: neglectedList,
    };
  });

  // Lọc danh sách sự cố theo thẻ KPI đang bấm + Cán bộ đang chọn (nếu có)
  const baseList: IncidentItem[] = (() => {
    switch (activeKpi) {
      case 'TOTAL':
        return incidents;
      case 'URGENT':
        return urgentIncidents;
      case 'PROGRESS':
        return progressAndResolvedIncidents;
      case 'SPAM':
        return spamIncidents;
      case 'NEGLECTED':
        return neglectedIncidents;
    }
  })();

  const displayedIncidents = selectedOperatorName
    ? baseList.filter((i) => i.assignedOperatorName === selectedOperatorName)
    : baseList;

  const kpiTitles: Record<
    KpiCardKey,
    { title: string; subtitle: string; badgeCls: string }
  > = {
    TOTAL: {
      title: `Chi tiết Tổng phản ánh tiếp nhận (${incidents.length} hồ sơ)`,
      subtitle:
        'Danh sách toàn bộ phản ánh tại Phường Trấn Biên kèm thông tin Cán bộ tiếp nhận và tình trạng thực thi thực tế',
      badgeCls: 'bg-blue-600 text-white',
    },
    URGENT: {
      title: `Chi tiết Điểm nóng & Sự cố Khẩn cấp / Mức Cao (${urgentIncidents.length} sự cố • ${riskWarnings.length} vùng rủi ro)`,
      subtitle:
        'Kiểm tra ngay sự cố khẩn cấp nào đang được xử lý và sự cố nào Cán bộ đã tiếp nhận nhưng bỏ bê chưa làm',
      badgeCls: 'bg-red-600 text-white',
    },
    PROGRESS: {
      title: `Chi tiết Đã khắc phục / Đang xử lý & Trách nhiệm Cán bộ`,
      subtitle:
        'Đối chiếu rõ Cán bộ nào đã xử lý xong, Cán bộ nào đang thi công tại hiện trường và Cán bộ nào nhận hồ sơ mà KHÔNG làm',
      badgeCls: 'bg-emerald-600 text-white',
    },
    SPAM: {
      title: `Chi tiết Báo cáo rác / Spam đã chặn tự động (${spamIncidents.length} hồ sơ)`,
      subtitle:
        'Danh sách phản ánh vi phạm hoặc hình ảnh quảng cáo không hợp lệ bị AI Vision từ chối kèm thông tin CCCD người gửi',
      badgeCls: 'bg-slate-800 text-white',
    },
    NEGLECTED: {
      title: `Danh sách Cán bộ tiếp nhận nhưng KHÔNG LÀM / Ngâm hồ sơ quá hạn (${neglectedIncidents.length} hồ sơ)`,
      subtitle:
        'Các hồ sơ đã bàn giao cho Cán bộ phụ trách nhưng Cán bộ không xuống hiện trường, không cập nhật tiến độ và để quá hạn SLA',
      badgeCls: 'bg-red-700 text-white',
    },
  };

  const currentMeta = kpiTitles[activeKpi];

  return (
    <div className="bg-white border-2 border-blue-600 rounded-xl shadow-md overflow-hidden transition-all">
      {/* Header của bảng chi tiết */}
      <div className="bg-slate-900 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide ${currentMeta.badgeCls}`}
            >
              BẢNG TRA CỨU CHI TIẾT & TRÁCH NHIỆM CÁN BỘ
            </span>
            <span className="px-2.5 py-0.5 rounded bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-semibold">
              ⚠️ Phát hiện {neglectedIncidents.length} hồ sơ Cán bộ đã tiếp nhận
              nhưng KHÔNG làm
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-bold mt-1.5">
            {currentMeta.title}
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            {currentMeta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSelectedOperatorName(null);
              onChangeKpi('NEGLECTED');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition cursor-pointer ${
              activeKpi === 'NEGLECTED'
                ? 'bg-red-600 text-white ring-2 ring-white'
                : 'bg-red-500/20 hover:bg-red-600 text-red-100 border border-red-400/40'
            }`}
          >
            <UserX className="w-3.5 h-3.5" />
            Chỉ xem Cán bộ nhận mà KHÔNG làm ({neglectedIncidents.length})
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Đóng chi tiết
          </button>
        </div>
      </div>

      {/* Thanh chuyển nhanh giữa các nhóm KPI */}
      <div className="px-5 py-2.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-700 mr-1">Chế độ xem:</span>
        {[
          {
            key: 'TOTAL' as KpiCardKey,
            label: `Tất cả tiếp nhận (${incidents.length})`,
          },
          {
            key: 'URGENT' as KpiCardKey,
            label: `Điểm nóng & Khẩn cấp (${urgentIncidents.length})`,
          },
          {
            key: 'PROGRESS' as KpiCardKey,
            label: `Đã khắc phục / Đang xử lý (${progressAndResolvedIncidents.length})`,
          },
          {
            key: 'NEGLECTED' as KpiCardKey,
            label: `🚨 Tiếp nhận mà KHÔNG làm (${neglectedIncidents.length})`,
          },
          {
            key: 'SPAM' as KpiCardKey,
            label: `Báo cáo rác / Spam (${spamIncidents.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setSelectedOperatorName(null);
              onChangeKpi(tab.key);
            }}
            className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
              activeKpi === tab.key
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}

        {selectedOperatorName && (
          <button
            type="button"
            onClick={() => setSelectedOperatorName(null)}
            className="ml-auto px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-xs hover:bg-amber-200 cursor-pointer"
          >
            Đang lọc theo cán bộ: {selectedOperatorName} (Bấm để bỏ lọc)
          </button>
        )}
      </div>

      <div className="p-5 space-y-5">
        {urgeBanner && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 flex items-center justify-between gap-2 font-semibold">
            <span className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-emerald-700 shrink-0" />
              {urgeBanner}
            </span>
            <button
              type="button"
              onClick={() => setUrgeBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 font-bold"
            >
              Đóng
            </button>
          </div>
        )}

        {/* PHẦN 1: BẢNG GIÁM SÁT TRÁCH NHIỆM CÁN BỘ TIẾP NHẬN (AI TIẾP NHẬN & AI NHẬN MÀ KHÔNG LÀM) */}
        {activeKpi !== 'SPAM' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-blue-600" />
                1. Bảng giám sát trách nhiệm Cán bộ tiếp nhận tại Phường Trấn Biên
                (Nhấn vào tên cán bộ để lọc hồ sơ của người đó)
              </h4>
              <span className="text-xs text-slate-500">
                Làm rõ cá nhân tiếp nhận hồ sơ và cảnh báo cán bộ ngâm hồ sơ không
                xử lý
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {operatorStats.map((op) => {
                const isSelected = selectedOperatorName === op.fullName;
                const hasNeglected = op.neglectedCount > 0;
                const allNeglected =
                  op.totalAssigned > 0 &&
                  op.neglectedCount === op.totalAssigned;

                return (
                  <div
                    key={op.id}
                    onClick={() =>
                      setSelectedOperatorName((prev) =>
                        prev === op.fullName ? null : op.fullName,
                      )
                    }
                    className={`p-4 rounded-lg border transition cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 ring-2 ring-blue-500 bg-blue-50/40'
                        : allNeglected
                          ? 'border-red-300 bg-red-50/30 hover:border-red-400'
                          : 'border-slate-200 bg-slate-50/60 hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900">
                            {op.fullName}
                          </span>
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                            CB-0{op.id}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-medium mt-0.5">
                          {op.department}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>Phụ trách: {op.assignedArea}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5 text-slate-700 font-medium">
                            <Phone className="w-3 h-3" />
                            {maskPhone(op.phone)}
                          </span>
                        </p>
                      </div>

                      {allNeglected ? (
                        <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase shrink-0">
                          🚨 Nhận việc không làm
                        </span>
                      ) : hasNeglected ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold shrink-0">
                          ⚠️ Có {op.neglectedCount} hồ sơ chậm trễ
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                          Đúng tiến độ
                        </span>
                      )}
                    </div>

                    {/* Chỉ số xử lý của cán bộ */}
                    <div className="grid grid-cols-4 gap-1.5 mt-3 pt-2.5 border-t border-slate-200/80 text-center">
                      <div className="p-1.5 rounded bg-white border border-slate-200">
                        <div className="text-[10px] text-slate-500">
                          Đã tiếp nhận
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {op.totalAssigned}
                        </div>
                      </div>
                      <div className="p-1.5 rounded bg-emerald-50 border border-emerald-200">
                        <div className="text-[10px] text-emerald-700">
                          Đã xong
                        </div>
                        <div className="text-sm font-bold text-emerald-700">
                          {op.resolvedCount}
                        </div>
                      </div>
                      <div className="p-1.5 rounded bg-blue-50 border border-blue-200">
                        <div className="text-[10px] text-blue-700">
                          Đang làm
                        </div>
                        <div className="text-sm font-bold text-blue-700">
                          {op.inProgressCount}
                        </div>
                      </div>
                      <div
                        className={`p-1.5 rounded border ${
                          op.neglectedCount > 0
                            ? 'bg-red-600 text-white border-red-700'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-semibold ${
                            op.neglectedCount > 0
                              ? 'text-red-100'
                              : 'text-slate-500'
                          }`}
                        >
                          Không làm
                        </div>
                        <div className="text-sm font-extrabold">
                          {op.neglectedCount}
                        </div>
                      </div>
                    </div>

                    {/* Liệt kê trực tiếp các mã sự cố mà cán bộ này nhận nhưng KHÔNG làm */}
                    {op.neglectedItems.length > 0 && (
                      <div className="mt-2.5 p-2 rounded bg-red-50 border border-red-200 text-[11px] text-red-900 space-y-1">
                        <div className="font-bold text-red-800 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span>
                            Hồ sơ đã tiếp nhận nhưng KHÔNG xử lý (Quá hạn SLA):
                          </span>
                        </div>
                        {op.neglectedItems.map((neg) => (
                          <div
                            key={neg.id}
                            className="flex items-center justify-between gap-2 pl-4 text-red-800"
                          >
                            <span className="truncate">
                              • <strong>{neg.incidentCode}</strong>: {neg.title}
                            </span>
                            <span className="shrink-0 font-bold flex items-center gap-1.5">
                              {(neg.urgeCount || 0) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[10px]">
                                  Đã đôn đốc {neg.urgeCount} lần
                                </span>
                              )}
                              <span className="underline">SLA {neg.slaHours}h</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* PHẦN 2: NẾU BẤM VÀO ĐIỂM NÓNG & KHẨN CẤP -> HIỆN THÊM 3 VÙNG RỦI RO */}
        {activeKpi === 'URGENT' && riskWarnings.length > 0 && (
          <div className="p-3.5 rounded-lg bg-red-50/70 border border-red-200 space-y-2">
            <div className="text-xs font-bold text-red-900 uppercase flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              Các tuyến đường / điểm nóng rủi ro cao tại Phường Trấn Biên (
              {riskWarnings.length} khu vực):
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {riskWarnings.map((w) => (
                <div
                  key={w.id}
                  className="p-2.5 rounded bg-white border border-red-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-red-700">{w.zoneCode}</span>
                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">
                      {w.incidentCount} sự cố liên tiếp
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {w.zoneName}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    <strong>Khuyến nghị:</strong> {w.recommendedAction}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PHẦN 3: BẢNG DANH SÁCH HỒ SƠ SỰ CỐ CHI TIẾT & TÌNH TRẠNG CÁN BỘ TIẾP NHẬN */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              2. Danh sách hồ sơ sự cố chi tiết ({displayedIncidents.length} hồ
              sơ)
            </h4>
            <span className="text-xs text-slate-500">
              Bấm nút <strong>"Xem & Đôn đốc"</strong> ở từng dòng để mở biên bản
              chi tiết
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold">
                  <th className="py-2.5 px-3">Mã & Nội dung sự cố</th>
                  <th className="py-2.5 px-3">Ưu tiên / SLA</th>
                  <th className="py-2.5 px-3">Cán bộ tiếp nhận</th>
                  <th className="py-2.5 px-3">
                    Tình trạng thực thi (Ai làm / Ai không làm)
                  </th>
                  <th className="py-2.5 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {displayedIncidents.map((inc) => {
                  const isNeglected = isIncidentNeglectedByOperator(inc);
                  const opMeta = OPERATOR_DIRECTORY.find(
                    (o) =>
                      o.id === inc.assignedOperatorId ||
                      o.fullName === inc.assignedOperatorName,
                  );
                  const prio =
                    PRIORITY_BADGE[inc.priority] || PRIORITY_BADGE.MEDIUM;

                  return (
                    <tr
                      key={inc.id}
                      className={`transition ${
                        isNeglected
                          ? 'bg-red-50/60 hover:bg-red-50'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      {/* Cột 1: Mã & Nội dung */}
                      <td className="py-3 px-3 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-blue-700">
                            {inc.incidentCode}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium border border-slate-200">
                            {inc.categoryName}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 mt-1">
                          {inc.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          📍 {inc.address}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Người báo: <strong>{inc.reporterName}</strong> (CCCD:{' '}
                          {maskCitizenId(inc.reporterCitizenId || '075201005678')})
                        </div>
                      </td>

                      {/* Cột 2: Mức độ ưu tiên & SLA */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${prio.cls}`}
                        >
                          {prio.label}
                        </span>
                        <div className="text-[11px] text-slate-600 font-medium mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Hạn SLA: <strong>{inc.slaHours || 24} giờ</strong>
                        </div>
                      </td>

                      {/* Cột 3: Cán bộ tiếp nhận */}
                      <td className="py-3 px-3">
                        {inc.isSpam || inc.status === 'REJECTED' ? (
                          <div className="text-slate-500">
                            <span className="font-semibold text-slate-700 block">
                              Hệ thống AI Vision
                            </span>
                            <span className="text-[11px]">
                              Tự động chặn ngay khi gửi
                            </span>
                          </div>
                        ) : inc.assignedOperatorName ? (
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1">
                              <span>{inc.assignedOperatorName}</span>
                              {opMeta && (
                                <span className="text-[10px] font-mono px-1 rounded bg-slate-200 text-slate-700">
                                  CB-0{opMeta.id}
                                </span>
                              )}
                            </div>
                            {opMeta && (
                              <>
                                <div className="text-[11px] text-slate-600">
                                  {opMeta.department}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  SĐT: <strong>{maskPhone(opMeta.phone)}</strong>
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                            Chưa phân công cán bộ
                          </span>
                        )}
                      </td>

                      {/* Cột 4: Tình trạng thực thi (Ai làm / Ai tiếp nhận mà không làm) */}
                      <td className="py-3 px-3 max-w-sm">
                        {inc.isSpam || inc.status === 'REJECTED' ? (
                          <div className="p-2 rounded bg-slate-100 border border-slate-300 text-slate-700">
                            <div className="font-bold text-slate-800 flex items-center gap-1">
                              <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                              Đã chặn báo cáo rác (Điểm Spam: {inc.spamScore}%)
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {inc.rejectionReason || inc.aiAnalysisNote}
                            </div>
                          </div>
                        ) : isNeglected ? (
                          <div className="p-2 rounded bg-red-100/90 border border-red-300 text-red-900">
                            <div className="font-extrabold text-red-700 flex items-center justify-between gap-1">
                              <span className="flex items-center gap-1">
                                <UserX className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  ĐÃ TIẾP NHẬN NHƯNG KHÔNG LÀM (QUÁ HẠN SLA{' '}
                                  {inc.slaHours}H)
                                </span>
                              </span>
                              {(inc.urgeCount || 0) > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-300 text-amber-950 text-[10px] font-bold shrink-0">
                                  Đã đôn đốc {inc.urgeCount} lần
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-red-800 mt-0.5">
                              Cán bộ <strong>{inc.assignedOperatorName}</strong>{' '}
                              đã nhận bàn giao nhưng không xuống hiện trường,
                              chưa có báo cáo xử lý.
                            </div>
                            {inc.lastUrgeNote && (
                              <div className="mt-1 text-[10px] text-amber-950 bg-amber-100/80 border border-amber-300 rounded px-1.5 py-1">
                                <strong>Lệnh đôn đốc gần nhất ({inc.lastUrgedByName || 'Cấp trên'}):</strong>{' '}
                                {inc.lastUrgeNote}
                              </div>
                            )}
                          </div>
                        ) : inc.status === 'IN_PROGRESS' ? (
                          <div className="p-2 rounded bg-blue-50 border border-blue-200 text-blue-900">
                            <div className="font-bold text-blue-800 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>Đang triển khai xử lý tại hiện trường</span>
                            </div>
                            <div className="text-[11px] text-blue-800 mt-0.5">
                              Ghi chú CB:{' '}
                              <em>
                                "
                                {inc.operatorNote ||
                                  'Đang điều phối lực lượng xử lý'}
                                "
                              </em>
                            </div>
                          </div>
                        ) : (
                          <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-emerald-900">
                            <div className="font-bold text-emerald-800 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>
                                Đã khắc phục hoàn tất & Nghiệm thu ảnh
                              </span>
                            </div>
                            <div className="text-[11px] text-emerald-800 mt-0.5">
                              Kết quả:{' '}
                              {inc.operatorNote ||
                                'Đã hoàn thành khắc phục sự cố'}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Cột 5: Nút đôn đốc nhanh & mở biên bản */}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {isNeglected && (
                            <button
                              type="button"
                              disabled={urgingId === inc.id}
                              onClick={() => handleQuickUrge(inc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-semibold text-xs transition cursor-pointer bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white shadow-sm"
                              title="Gửi lệnh đôn đốc ngay tới cán bộ phụ trách và lưu nhật ký"
                            >
                              <Megaphone className="w-3.5 h-3.5" />
                              {urgingId === inc.id ? 'Đang gửi...' : 'Đôn đốc ngay'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectIncident(inc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-semibold text-xs transition cursor-pointer bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isNeglected ? 'Chi tiết / Đổi CB' : 'Xem hồ sơ'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
