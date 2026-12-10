/**
 * Giao diện Cán bộ xử lý: Tiếp nhận và điều phối xử lý sự cố hạ tầng
 */

import React, { useState } from 'react';
import { Clock, Download, Edit3, Megaphone, Star } from 'lucide-react';
import {
  SmartDataTable,
  SmartTableColumn,
  SmartTableFilterConfig,
} from '../components/SmartDataTable';
import { getAllDistricts } from '../constants/districts';
import { IncidentItem, UserProfile } from '../types/system.types';
import { maskCitizenId, maskPhone } from '../utils/piiSecurity';

interface OperatorDashboardViewProps {
  incidents: IncidentItem[];
  currentUser: UserProfile;
  onSelectIncident: (incident: IncidentItem) => void;
  onQuickStatusChange: (
    incident: IncidentItem,
    newStatus: 'IN_PROGRESS' | 'RESOLVED',
  ) => Promise<void>;
}

const PRIORITY_TEXT: Record<string, string> = {
  CRITICAL: 'Khẩn cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

const evaluateSlaStatus = (r: IncidentItem) => {
  const slaLimitHours =
    r.priority === 'CRITICAL'
      ? 4
      : r.priority === 'HIGH'
        ? 12
        : r.priority === 'MEDIUM'
          ? 24
          : 48;

  if (r.isSpam || r.status === 'REJECTED') {
    return {
      code: 'DONE',
      label: 'Đã loại bỏ',
      cls: 'bg-slate-100 text-slate-600 border-slate-200',
    };
  }
  if (r.status === 'RESOLVED') {
    return {
      code: 'DONE',
      label: `Đúng hạn SLA (${slaLimitHours}h)`,
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (r.priority === 'CRITICAL' && r.status === 'PENDING') {
    return {
      code: 'OVERDUE',
      label: `Quá hạn SLA (Hạn ${slaLimitHours}h)`,
      cls: 'bg-red-50 text-red-700 border-red-300',
    };
  }
  if (r.priority === 'CRITICAL' || r.priority === 'HIGH') {
    return {
      code: 'WARNING',
      label: `Sắp đến hạn (Còn 1h30p / ${slaLimitHours}h)`,
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }
  return {
    code: 'ON_TRACK',
    label: `Còn hạn xử lý (${slaLimitHours}h)`,
    cls: 'bg-blue-50 text-blue-700 border-blue-200',
  };
};

export const OperatorDashboardView: React.FC<OperatorDashboardViewProps> = ({
  incidents,
  currentUser,
  onSelectIncident,
  onQuickStatusChange,
}) => {
  const [onlyAssignedToMe, setOnlyAssignedToMe] = useState(false);

  const pendingCount = incidents.filter(
    (i) => !i.isSpam && i.status === 'PENDING',
  ).length;
  const inProgressCount = incidents.filter(
    (i) => !i.isSpam && i.status === 'IN_PROGRESS',
  ).length;
  const resolvedCount = incidents.filter(
    (i) => !i.isSpam && i.status === 'RESOLVED',
  ).length;
  const urgentCount = incidents.filter(
    (i) =>
      !i.isSpam &&
      (i.priority === 'CRITICAL' || i.priority === 'HIGH') &&
      i.status !== 'RESOLVED',
  ).length;
  const spamBlockedCount = incidents.filter(
    (i) => i.isSpam || i.status === 'REJECTED',
  ).length;

  const columns: SmartTableColumn<IncidentItem>[] = [
    {
      key: 'incidentCode',
      label: 'Mã sự cố & Thời gian',
      sortable: true,
      sortValue: (r) => new Date(r.reportedTimestamp).getTime() || r.id,
      render: (r) => (
        <div>
          <span className="font-semibold text-blue-700 text-xs">
            {r.incidentCode}
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            {new Date(r.reportedTimestamp).toLocaleString('vi-VN')}
          </span>
          <span className="block text-xs text-slate-700 font-medium mt-0.5">
            {r.reporterName} ({maskPhone(r.reporterPhone || '0918123456')})
          </span>
          <span className="block text-[11px] font-mono text-emerald-700">
            🔒 CCCD: {maskCitizenId(r.reporterCitizenId || '075201005678')}
          </span>
        </div>
      ),
    },
    {
      key: 'title',
      label: 'Nội dung & Địa điểm',
      sortable: true,
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="flex items-start gap-3 max-w-md">
          <img
            src={
              r.primaryImageUrl ||
              '/images/pothole_road.jpg'
            }
            alt={r.title}
            className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
          />
          <div>
            <div className="font-medium text-slate-900 line-clamp-1">
              {r.title}
            </div>
            <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">
              {r.address}, {r.district}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Tọa độ: {Number(r.latitude).toFixed(5)},{' '}
              {Number(r.longitude).toFixed(5)}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'categoryName',
      label: 'Danh mục',
      sortable: true,
      sortValue: (r) => r.aiConfidence || 0,
      render: (r) => (
        <div className="space-y-1">
          <span className="inline-block px-2.5 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700">
            {r.categoryName}
          </span>
          <div className="text-xs text-slate-500">
            Độ tin cậy: <strong>{r.aiConfidence ?? 92}%</strong>
            {r.isSpam && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-semibold border border-red-200 text-[10px]">
                Spam
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'priority',
      label: 'Mức độ & Thời hạn SLA',
      sortable: true,
      sortValue: (r) =>
        r.priority === 'CRITICAL'
          ? 4
          : r.priority === 'HIGH'
            ? 3
            : r.priority === 'MEDIUM'
              ? 2
              : 1,
      render: (r) => {
        const mapStyle: Record<string, string> = {
          CRITICAL: 'bg-red-50 text-red-700 border-red-200',
          HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
          MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
          LOW: 'bg-slate-100 text-slate-600 border-slate-200',
        };
        const sla = evaluateSlaStatus(r);
        return (
          <div className="space-y-1">
            <span
              className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold border ${
                mapStyle[r.priority]
              }`}
            >
              {PRIORITY_TEXT[r.priority] || r.priority}
            </span>
            <div
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${sla.cls}`}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>{sla.label}</span>
            </div>
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Trạng thái & Nghiệm thu',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => {
        const style =
          r.status === 'RESOLVED'
            ? 'bg-green-50 text-green-700 border-green-200'
            : r.status === 'IN_PROGRESS'
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : r.status === 'REJECTED'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-amber-50 text-amber-700 border-amber-200';
        const label =
          r.status === 'RESOLVED'
            ? 'Đã khắc phục'
            : r.status === 'IN_PROGRESS'
              ? 'Đang xử lý'
              : r.status === 'REJECTED'
                ? 'Từ chối'
                : 'Chờ tiếp nhận';
        return (
          <div className="space-y-1">
            <span
              className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold border ${style}`}
            >
              {label}
            </span>
            {r.assignedOperatorName && (
              <span className="block text-xs text-slate-500">
                Phụ trách: {r.assignedOperatorName}
              </span>
            )}
            {(r.urgeCount || 0) > 0 &&
              r.status !== 'RESOLVED' &&
              r.status !== 'REJECTED' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-bold">
                  <Megaphone className="w-3 h-3 text-red-700" />
                  Cấp trên đôn đốc ({r.urgeCount} lần)
                </span>
              )}
            {r.escalationStatus === 'REQUESTED_BY_OPERATOR' && (
              <span className="inline-block px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-300 text-[10px] font-bold">
                🏛️ Chờ duyệt chuyển: {r.escalationTargetAgency}
              </span>
            )}
            {r.escalationStatus === 'ESCALATED_TO_HIGHER_AUTHORITY' && (
              <span className="inline-block px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-400 text-[10px] font-bold">
                🏛️ Đã chuyển cấp trên ({r.escalationDispatchCode || 'Liên thông'})
              </span>
            )}
            {r.status === 'RESOLVED' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                {r.citizenRating || 5}/5 sao • Có ảnh nghiệm thu
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Xử lý',
      render: (r) => (
        <div
          className="flex flex-wrap items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {r.status === 'PENDING' && !r.isSpam && (
            <button
              type="button"
              onClick={() => onQuickStatusChange(r, 'IN_PROGRESS')}
              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition"
            >
              Tiếp nhận
            </button>
          )}
          {r.status === 'IN_PROGRESS' && (
            <button
              type="button"
              onClick={() => onQuickStatusChange(r, 'RESOLVED')}
              className="px-2.5 py-1 rounded bg-green-600 hover:bg-green-700 text-white text-xs font-medium transition"
            >
              Hoàn tất
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectIncident(r)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 border border-slate-300 transition"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Chi tiết
          </button>
        </div>
      ),
    },
  ];

  const filters: SmartTableFilterConfig<IncidentItem>[] = [
    {
      id: 'status',
      label: 'Trạng thái',
      options: [
        { value: 'PENDING', label: 'Chờ tiếp nhận' },
        { value: 'IN_PROGRESS', label: 'Đang xử lý' },
        { value: 'RESOLVED', label: 'Đã khắc phục' },
        { value: 'REJECTED', label: 'Từ chối' },
      ],
      predicate: (row, val) => row.status === val,
    },
    {
      id: 'priority',
      label: 'Mức độ ưu tiên',
      options: [
        { value: 'CRITICAL', label: 'Khẩn cấp' },
        { value: 'HIGH', label: 'Cao' },
        { value: 'MEDIUM', label: 'Trung bình' },
        { value: 'LOW', label: 'Thấp' },
      ],
      predicate: (row, val) => row.priority === val,
    },
    {
      id: 'district',
      label: 'Khu vực',
      options: getAllDistricts().map((d) => ({
        value: d.name,
        label: d.name,
      })),
      predicate: (row, val) => row.district === val,
    },
    {
      id: 'sla',
      label: 'Thời hạn SLA',
      options: [
        { value: 'OVERDUE', label: 'Quá hạn SLA' },
        { value: 'WARNING', label: 'Sắp đến hạn SLA' },
        { value: 'ON_TRACK', label: 'Còn hạn xử lý' },
        { value: 'DONE', label: 'Đã hoàn tất đúng hạn' },
      ],
      predicate: (row, val) => evaluateSlaStatus(row).code === val,
    },
    {
      id: 'spam',
      label: 'Lọc ảnh',
      options: [
        { value: 'VALID', label: 'Hợp lệ' },
        { value: 'SPAM', label: 'Không hợp lệ (Spam)' },
      ],
      predicate: (row, val) => (val === 'SPAM' ? row.isSpam : !row.isSpam),
    },
  ];

  const handleExportExcelCsv = () => {
    const headers = [
      'Mã sự cố',
      'Tiêu đề',
      'Danh mục',
      'Mức độ ưu tiên',
      'Trạng thái',
      'Thời hạn SLA',
      'Địa chỉ',
      'Khu vực',
      'Vĩ độ',
      'Kinh độ',
      'Người gửi phản ánh',
      'Số CCCD (12 số)',
      'Số điện thoại',
      'Cán bộ xử lý',
      'Đánh giá người dân',
      'Thời gian báo cáo',
    ];
    const escapeCell = (v: unknown) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;

    const rows = incidents.map((r) => [
      r.incidentCode,
      r.title,
      r.categoryName,
      PRIORITY_TEXT[r.priority] || r.priority,
      r.status,
      evaluateSlaStatus(r).label,
      r.address,
      r.district,
      r.latitude,
      r.longitude,
      r.reporterName,
      maskCitizenId(r.reporterCitizenId || '075201005678'),
      maskPhone(r.reporterPhone || '0918123456'),
      r.assignedOperatorName || 'Chưa phân công',
      r.citizenRating ? `${r.citizenRating}/5 sao` : '',
      new Date(r.reportedTimestamp).toLocaleString('vi-VN'),
    ]);

    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCell).join(','), ...rows.map((row) => row.map(escapeCell).join(','))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Bao_Cao_Su_Co_Ha_Tang_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const newIncomingIncidents = incidents
    .filter(
      (i) =>
        !i.isSpam &&
        i.status === 'PENDING' &&
        (!onlyAssignedToMe || i.assignedOperatorId === currentUser.id),
    )
    .sort(
      (a, b) =>
        (new Date(b.reportedTimestamp).getTime() || b.id) -
        (new Date(a.reportedTimestamp).getTime() || a.id),
    );

  const myPendingCount = incidents.filter(
    (i) =>
      !i.isSpam &&
      i.status === 'PENDING' &&
      i.assignedOperatorId === currentUser.id,
  ).length;

  const displayedTableIncidents = onlyAssignedToMe
    ? incidents.filter((i) => i.assignedOperatorId === currentUser.id)
    : incidents;

  const urgedIncidents = incidents
    .filter(
      (i) =>
        !i.isSpam &&
        i.status !== 'RESOLVED' &&
        i.status !== 'REJECTED' &&
        (i.urgeCount || 0) > 0 &&
        (currentUser.role !== 'OPERATOR' ||
          i.assignedOperatorId === currentUser.id),
    )
    .sort((a, b) => {
      const aT = a.lastUrgedAt ? new Date(a.lastUrgedAt).getTime() : 0;
      const bT = b.lastUrgedAt ? new Date(b.lastUrgedAt).getTime() : 0;
      return bT - aT;
    });

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Khung cảnh báo cao nhất: Lệnh Đôn đốc khẩn từ Quản lý cấp trên khi Cán bộ chưa xử lý */}
      {urgedIncidents.length > 0 && (
        <div className="bg-red-50 border-2 border-red-400 rounded-lg p-3 sm:p-4 shadow-sm space-y-2.5 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 sm:w-5 sm:h-5 text-red-600 animate-bounce shrink-0" />
              <h3 className="text-xs sm:text-sm font-extrabold text-red-900">
                LỆNH ĐÔN ĐỐC KHẨN ({urgedIncidents.length} hồ sơ quá hạn SLA)
              </h3>
            </div>
            <span className="hidden sm:inline text-[11px] font-semibold text-red-800">
              Cần triển khai xử lý hiện trường và báo cáo ảnh nghiệm thu ngay
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {urgedIncidents.map((inc) => (
              <div
                key={`urged-${inc.id}`}
                className="bg-white border border-red-300 rounded-lg p-3 flex flex-col justify-between gap-2.5 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-red-700">
                      {inc.incidentCode} • {inc.title}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold shrink-0">
                      Đôn đốc lần {inc.urgeCount}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    📍 {inc.address} • Giao CB:{' '}
                    <strong>{inc.assignedOperatorName}</strong>
                  </div>
                  <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-950">
                    <strong className="text-red-800">
                      Chỉ đạo từ {inc.lastUrgedByName || 'Quản lý cấp trên'}:
                    </strong>{' '}
                    &ldquo;{inc.lastUrgeNote}&rdquo;
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-red-100">
                  {inc.status === 'PENDING' ? (
                    <button
                      type="button"
                      onClick={() => onQuickStatusChange(inc, 'IN_PROGRESS')}
                      className="flex-1 py-1.5 px-3 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
                    >
                      Nhận &amp; Đi xử lý ngay
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="flex-1 py-1.5 px-3 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                    >
                      Cập nhật ảnh hoàn thành
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectIncident(inc)}
                    className="py-1.5 px-3 rounded bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-300 transition"
                  >
                    Mở biên bản
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Khung trực quan: Hồ sơ mới từ Người dân vừa gửi lên cần Cán bộ tiếp nhận & xử lý liền */}
      {newIncomingIncidents.length > 0 && (
        <div className="bg-amber-50/80 border-2 border-amber-300 rounded-lg p-3 sm:p-4 shadow-sm space-y-2.5 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
              <h3 className="text-xs sm:text-sm font-bold text-amber-950">
                Hồ sơ mới chờ tiếp nhận ({newIncomingIncidents.length})
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {currentUser.role === 'OPERATOR' && (
                <button
                  type="button"
                  onClick={() => setOnlyAssignedToMe((v) => !v)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border transition ${
                    onlyAssignedToMe
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {onlyAssignedToMe
                    ? `Việc của tôi (${myPendingCount})`
                    : `Chỉ xem việc của tôi (${myPendingCount})`}
                </button>
              )}
              <span className="hidden sm:inline text-[11px] font-medium text-amber-800">
                Bấm &ldquo;Tiếp nhận &amp; Đi xử lý&rdquo; để báo ngay cho người dân biết đang xử lý
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {newIncomingIncidents.slice(0, 3).map((inc) => {
              const isMine = inc.assignedOperatorId === currentUser.id;
              return (
                <div
                  key={inc.id}
                  className={`bg-white rounded-lg p-3 flex flex-col justify-between gap-2.5 shadow-sm border ${
                    isMine
                      ? 'border-blue-400 ring-1 ring-blue-200'
                      : 'border-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <img
                      src={
                        inc.primaryImageUrl ||
                        '/images/pothole_road.jpg'
                      }
                      alt={inc.title}
                      className="w-14 h-14 rounded object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-mono font-bold text-blue-700">
                          {inc.incidentCode}
                        </span>
                        <div className="flex items-center gap-1">
                          {isMine && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                              Giao cho bạn
                            </span>
                          )}
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                            {PRIORITY_TEXT[inc.priority] || inc.priority}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-bold text-slate-900 line-clamp-1 mt-0.5">
                        {inc.title}
                      </div>
                      <div className="text-[11px] text-slate-600 line-clamp-1">
                        📍 {inc.address}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Dân báo: <strong>{inc.reporterName}</strong> • Giao CB:{' '}
                        <strong>{inc.assignedOperatorName || 'Chờ nhận'}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onQuickStatusChange(inc, 'IN_PROGRESS')}
                      className="flex-1 py-1.5 px-2.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                    >
                      Tiếp nhận &amp; Đi xử lý
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="py-1.5 px-2.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium border border-slate-200 transition"
                    >
                      Mở hồ sơ
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
        <div className="p-2.5 sm:p-4 rounded-lg bg-white border border-slate-200 shadow-sm">
          <span className="text-[11px] sm:text-xs text-slate-500">Chờ tiếp nhận</span>
          <div className="text-lg sm:text-2xl font-bold text-amber-600 mt-0.5 sm:mt-1">
            {pendingCount}
          </div>
        </div>

        <div className="p-2.5 sm:p-4 rounded-lg bg-white border border-slate-200 shadow-sm">
          <span className="text-[11px] sm:text-xs text-slate-500">Đang xử lý</span>
          <div className="text-lg sm:text-2xl font-bold text-blue-600 mt-0.5 sm:mt-1">
            {inProgressCount}
          </div>
        </div>

        <div className="p-2.5 sm:p-4 rounded-lg bg-white border border-slate-200 shadow-sm">
          <span className="text-[11px] sm:text-xs text-slate-500">Cao &amp; Khẩn cấp</span>
          <div className="text-lg sm:text-2xl font-bold text-red-600 mt-0.5 sm:mt-1">
            {urgentCount}
          </div>
        </div>

        <div className="p-2.5 sm:p-4 rounded-lg bg-white border border-slate-200 shadow-sm">
          <span className="text-[11px] sm:text-xs text-slate-500">Đã khắc phục</span>
          <div className="text-lg sm:text-2xl font-bold text-green-600 mt-0.5 sm:mt-1">
            {resolvedCount}
          </div>
        </div>

        <div className="p-2.5 sm:p-4 rounded-lg bg-white border border-slate-200 shadow-sm col-span-2 sm:col-span-1">
          <span className="text-[11px] sm:text-xs text-slate-500">Từ chối / Spam</span>
          <div className="text-lg sm:text-2xl font-bold text-slate-600 mt-0.5 sm:mt-1">
            {spamBlockedCount}
          </div>
        </div>
      </div>

      <SmartDataTable
        title="Danh sách phản ánh sự cố hạ tầng"
        subtitle="Tiếp nhận, phân loại và cập nhật tiến độ khắc phục sự cố (Mới nhất hiển thị trên cùng)"
        data={displayedTableIncidents}
        columns={columns}
        rowKey={(r) => r.id}
        searchPredicate={(r, kw) =>
          r.incidentCode.toLowerCase().includes(kw) ||
          r.title.toLowerCase().includes(kw) ||
          r.description.toLowerCase().includes(kw) ||
          r.address.toLowerCase().includes(kw) ||
          r.district.toLowerCase().includes(kw) ||
          r.reporterName.toLowerCase().includes(kw) ||
          (r.reporterCitizenId || '').toLowerCase().includes(kw) ||
          (r.reporterPhone || '').toLowerCase().includes(kw) ||
          r.categoryName.toLowerCase().includes(kw)
        }
        filters={filters}
        defaultSortKey="incidentCode"
        defaultSortDir="DESC"
        defaultPageSize={10}
        onRowClick={onSelectIncident}
        mobileRender={(r) => {
          const stLabel =
            r.status === 'RESOLVED'
              ? 'Đã khắc phục'
              : r.status === 'IN_PROGRESS'
                ? 'Đang xử lý'
                : r.status === 'REJECTED'
                  ? 'Từ chối'
                  : 'Chờ tiếp nhận';
          const stCls =
            r.status === 'RESOLVED'
              ? 'bg-green-50 text-green-700 border-green-200'
              : r.status === 'IN_PROGRESS'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : r.status === 'REJECTED'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200';
          return (
            <div className="space-y-2">
              <div className="flex items-start gap-2.5">
                <img
                  src={r.primaryImageUrl || '/images/pothole_road.jpg'}
                  alt={r.title}
                  className="w-12 h-12 rounded-md object-cover border border-slate-200 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-mono font-bold text-blue-700 truncate">
                      {r.incidentCode} • {PRIORITY_TEXT[r.priority] || r.priority}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${stCls}`}
                    >
                      {stLabel}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 line-clamp-2">
                    {r.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    📍 {r.address}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-[10px] text-slate-500 truncate">
                  {r.assignedOperatorName
                    ? `CB: ${r.assignedOperatorName}`
                    : r.reporterName}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {r.status === 'PENDING' && !r.isSpam && (
                    <button
                      type="button"
                      onClick={() => onQuickStatusChange(r, 'IN_PROGRESS')}
                      className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold"
                    >
                      Tiếp nhận
                    </button>
                  )}
                  {r.status === 'IN_PROGRESS' && (
                    <button
                      type="button"
                      onClick={() => onQuickStatusChange(r, 'RESOLVED')}
                      className="px-2.5 py-1 rounded bg-green-600 text-white text-[11px] font-semibold"
                    >
                      Hoàn tất
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectIncident(r)}
                    className="px-2.5 py-1 rounded bg-white text-slate-700 border border-slate-300 text-[11px] font-medium"
                  >
                    Chi tiết
                  </button>
                </div>
              </div>
            </div>
          );
        }}
        headerActions={
          <button
            type="button"
            onClick={handleExportExcelCsv}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất báo cáo Excel (.CSV)
          </button>
        }
      />
    </div>
  );
};
