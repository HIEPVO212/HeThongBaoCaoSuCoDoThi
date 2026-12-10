/**
 * Trang Tổng quan (Dashboard) - Thống kê, Biểu đồ phân tích sự cố hạ tầng & Cảnh báo rủi ro đô thị
 * Tuân thủ chuẩn SmartDataTable (Phân trang All/50/20/10, Sắp xếp, Lọc, Tìm kiếm)
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Filter,
  MapPin,
  PieChart,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  SmartDataTable,
  SmartTableColumn,
  SmartTableFilterConfig,
} from '../components/SmartDataTable';
import {
  isIncidentNeglectedByOperator,
  KpiCardKey,
  KpiDrilldownPanel,
} from '../components/KpiDrilldownPanel';
import {
  DashboardStatsResponse,
  IncidentCategory,
  IncidentItem,
  RiskWarningItem,
  UserRole,
} from '../types/system.types';

type DashboardDistrictStat = DashboardStatsResponse['byDistrict'][number];

interface DashboardOverviewViewProps {
  currentUserRole?: UserRole;
  stats: DashboardStatsResponse | null;
  incidents: IncidentItem[];
  riskWarnings: RiskWarningItem[];
  categories: IncidentCategory[];
  onSelectIncident: (item: IncidentItem) => void;
  onUrgeIncident?: (
    item: IncidentItem,
    note: string,
    reassignToOperatorId?: number,
  ) => Promise<void>;
  onNavigateToMap: () => void;
  onNavigateToOperator: () => void;
}

const PRIORITY_BADGE: Record<string, { label: string; cls: string }> = {
  CRITICAL: {
    label: 'Khẩn cấp',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
  HIGH: {
    label: 'Cao',
    cls: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  MEDIUM: {
    label: 'Trung bình',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  LOW: {
    label: 'Thấp',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const DashboardOverviewView: React.FC<DashboardOverviewViewProps> = ({
  currentUserRole = 'ADMIN',
  stats,
  incidents,
  riskWarnings,
  onSelectIncident,
  onUrgeIncident,
  onNavigateToMap,
  onNavigateToOperator,
}) => {
  const isSupervisor = currentUserRole === 'ADMIN';
  const [timeRangeLabel, setTimeRangeLabel] = useState<'7D' | '30D' | 'ALL'>(
    '7D',
  );
  const [activeKpiCard, setActiveKpiCard] = useState<KpiCardKey | null>(null);

  const neglectedCount = incidents.filter(isIncidentNeglectedByOperator).length;
  const escalationRequests = incidents.filter(
    (i) =>
      !i.isSpam &&
      i.status !== 'RESOLVED' &&
      i.status !== 'REJECTED' &&
      i.escalationStatus === 'REQUESTED_BY_OPERATOR',
  );
  const escalatedHigherCount = incidents.filter(
    (i) =>
      !i.isSpam && i.escalationStatus === 'ESCALATED_TO_HIGHER_AUTHORITY',
  ).length;

  const handleToggleKpi = (key: KpiCardKey) => {
    if (!isSupervisor) return;
    setActiveKpiCard((prev) => (prev === key ? null : key));
  };

  if (!stats) {
    return (
      <div className="p-8 bg-white border border-slate-200 rounded-lg text-center text-sm text-slate-500">
        Đang tải dữ liệu Dashboard tổng quan...
      </div>
    );
  }

  const totalCatCount = Math.max(
    1,
    stats.byCategory.reduce((acc, c) => acc + c.totalCount, 0),
  );

  // Tính toán góc cho biểu đồ Donut SVG theo Danh mục sự cố
  let cumulativePercent = 0;
  const donutSegments = stats.byCategory.map((cat) => {
    const pct = (cat.totalCount / totalCatCount) * 100;
    const startOffset = 100 - cumulativePercent + 25;
    cumulativePercent += pct;
    return {
      ...cat,
      pct: Math.round(pct),
      strokeDasharray: `${pct} ${100 - pct}`,
      strokeDashoffset: startOffset,
    };
  });

  // Lọc danh sách sự cố khẩn cấp chưa xử lý xong
  const urgentIncidents = incidents
    .filter(
      (i) =>
        !i.isSpam &&
        (i.priority === 'CRITICAL' || i.priority === 'HIGH') &&
        i.status !== 'RESOLVED' &&
        i.status !== 'REJECTED',
    )
    .slice(0, 5);

  // Cấu hình bảng thống kê chi tiết theo Quận/Huyện (chuẩn SmartDataTable: All, 50, 20, 10)
  const districtColumns: SmartTableColumn<DashboardDistrictStat>[] = [
    {
      key: 'district',
      label: 'Quận / Huyện / Khu vực',
      sortable: true,
      sortValue: (r) => r.district,
      render: (r) => (
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>{r.district}</span>
        </div>
      ),
    },
    {
      key: 'totalCount',
      label: 'Tổng phản ánh',
      sortable: true,
      sortValue: (r) => r.totalCount,
      render: (r) => (
        <span className="font-bold text-slate-900">{r.totalCount}</span>
      ),
    },
    {
      key: 'activeCount',
      label: 'Đang chờ / Đang xử lý',
      sortable: true,
      sortValue: (r) => r.activeCount,
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-xs">
          {r.activeCount} hồ sơ
        </span>
      ),
    },
    {
      key: 'resolvedCount',
      label: 'Đã khắc phục',
      sortable: true,
      sortValue: (r) => r.resolvedCount,
      render: (r) => (
        <span className="px-2.5 py-0.5 rounded bg-green-50 text-green-700 border border-green-200 font-semibold text-xs">
          {r.resolvedCount} hoàn thành
        </span>
      ),
    },
    {
      key: 'criticalCount',
      label: 'Mức Khẩn cấp',
      sortable: true,
      sortValue: (r) => r.criticalCount,
      render: (r) => (
        <span
          className={`px-2.5 py-0.5 rounded font-semibold text-xs border ${
            r.criticalCount > 0
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-slate-50 text-slate-500 border-slate-200'
          }`}
        >
          {r.criticalCount} sự cố
        </span>
      ),
    },
    {
      key: 'rate',
      label: 'Tỷ lệ hoàn thành',
      sortable: true,
      sortValue: (r) =>
        r.totalCount > 0 ? Math.round((r.resolvedCount / r.totalCount) * 100) : 0,
      render: (r) => {
        const rate =
          r.totalCount > 0
            ? Math.round((r.resolvedCount / r.totalCount) * 100)
            : 0;
        return (
          <div className="flex items-center gap-2 min-w-[130px]">
            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  rate >= 60
                    ? 'bg-green-600'
                    : rate >= 40
                      ? 'bg-blue-600'
                      : 'bg-amber-500'
                }`}
                style={{ width: `${Math.max(6, rate)}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-700 w-9 text-right">
              {rate}%
            </span>
          </div>
        );
      },
    },
  ];

  const districtFilters: SmartTableFilterConfig<DashboardDistrictStat>[] = [
    {
      id: 'hasCritical',
      label: 'Mức độ rủi ro',
      options: [
        { value: 'CRITICAL_ONLY', label: 'Có sự cố Khẩn cấp' },
        { value: 'NORMAL', label: 'Không có sự cố Khẩn cấp' },
      ],
      predicate: (row, val) =>
        val === 'CRITICAL_ONLY' ? row.criticalCount > 0 : row.criticalCount === 0,
    },
  ];

  const handleExportDashboardCsv = () => {
    const headers = [
      'Quận / Huyện / Khu vực',
      'Tổng phản ánh',
      'Đang chờ / Đang xử lý',
      'Đã khắc phục',
      'Sự cố Khẩn cấp',
      'Tỷ lệ hoàn thành (%)',
    ];
    const escapeCell = (v: unknown) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;

    const rows = stats.byDistrict.map((d) => [
      d.district,
      d.totalCount,
      d.activeCount,
      d.resolvedCount,
      d.criticalCount,
      d.totalCount > 0 ? Math.round((d.resolvedCount / d.totalCount) * 100) : 0,
    ]);

    const csvContent =
      '\uFEFF' +
      [
        headers.map(escapeCell).join(','),
        ...rows.map((row) => row.map(escapeCell).join(',')),
      ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Thong_Ke_Theo_Khu_Vuc_${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Thanh tiêu đề Dashboard & Bộ lọc kỳ báo cáo */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            <span className="sm:hidden">Tổng quan Giám sát</span>
            <span className="hidden sm:inline">
              Bảng điều khiển Tổng quan &amp; Phân tích vận hành (Dashboard)
            </span>
          </h2>
          <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
            Theo dõi thời gian thực tình hình tiếp nhận, tiến độ xử lý sự cố hạ tầng và cảnh báo điểm nóng rủi ro đô thị
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-md border border-slate-200 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setTimeRangeLabel('7D')}
              className={`px-2 sm:px-2.5 py-1 rounded font-medium transition ${
                timeRangeLabel === '7D'
                  ? 'bg-white text-blue-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              7 ngày
            </button>
            <button
              type="button"
              onClick={() => setTimeRangeLabel('30D')}
              className={`px-2 sm:px-2.5 py-1 rounded font-medium transition ${
                timeRangeLabel === '30D'
                  ? 'bg-white text-blue-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              30 ngày
            </button>
            <button
              type="button"
              onClick={() => setTimeRangeLabel('ALL')}
              className={`px-2 sm:px-2.5 py-1 rounded font-medium transition ${
                timeRangeLabel === 'ALL'
                  ? 'bg-white text-blue-700 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportDashboardCsv}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất Excel (.CSV)
          </button>

          <button
            type="button"
            onClick={onNavigateToMap}
            className="px-2.5 sm:px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
          >
            <span className="sm:hidden">Bản đồ GIS</span>
            <span className="hidden sm:inline">Mở Bản đồ số GIS</span>
          </button>
        </div>
      </div>

      {isSupervisor && neglectedCount > 0 && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-red-900">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <strong>Giám sát SLA (Quản lý cấp trên):</strong> Hiện có{' '}
              <strong>{neglectedCount} hồ sơ</strong> đã giao cán bộ nhưng chưa
              triển khai xử lý tại hiện trường. Bạn có thể gửi{' '}
              <strong>Lệnh Đôn đốc</strong> hoặc điều chuyển cán bộ khác thực hiện.
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleToggleKpi('NEGLECTED')}
            className="px-3 py-1.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 transition cursor-pointer"
          >
            {activeKpiCard === 'NEGLECTED'
              ? 'Đang mở danh sách Đôn đốc'
              : `Mở danh sách Đôn đốc (${neglectedCount})`}
          </button>
        </div>
      )}

      {isSupervisor &&
        (escalationRequests.length > 0 || escalatedHigherCount > 0) && (
          <div className="p-3.5 rounded-lg bg-purple-50 border border-purple-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="text-xs text-purple-950 space-y-0.5">
              <div>
                <strong>
                  🏛️ Điều phối vượt thẩm quyền lên Cấp trên (UBND TP. Biên Hòa / Sở / Điện lực):
                </strong>{' '}
                {escalationRequests.length > 0 ? (
                  <>
                    Có <strong>{escalationRequests.length} kiến nghị mới</strong>{' '}
                    từ Cán bộ Phường đang chờ Lãnh đạo ký duyệt chuyển cấp trên.
                  </>
                ) : (
                  <>
                    Đang theo dõi{' '}
                    <strong>{escalatedHigherCount} hồ sơ</strong> đã chuyển công văn
                    liên thông lên Cơ quan cấp trên.
                  </>
                )}
              </div>
            </div>
            {escalationRequests.length > 0 && (
              <div className="flex flex-wrap gap-2 shrink-0">
                {escalationRequests.slice(0, 2).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIncident(item)}
                    className="px-3 py-1.5 rounded-md bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    Duyệt chuyển {item.incidentCode}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

      {/* Hàng 1: 4 Thẻ chỉ số KPI trọng tâm */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => handleToggleKpi('TOTAL')}
          className={`p-3 sm:p-5 rounded-lg bg-white border text-left shadow-sm flex items-start justify-between transition cursor-pointer ${
            activeKpiCard === 'TOTAL'
              ? 'border-blue-600 ring-2 ring-blue-500 bg-blue-50/20'
              : 'border-slate-200 hover:border-blue-400 hover:shadow-md'
          }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              Tổng phản ánh
            </span>
            <div className="text-xl sm:text-3xl font-bold text-slate-900 mt-1">
              {stats.kpi.totalReports}
            </div>
            <div className="text-[11px] sm:text-xs text-green-700 font-medium mt-1 sm:mt-2 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span>
                Xử lý: <strong>{stats.kpi.resolutionRatePercent}%</strong>
              </span>
            </div>
            <div className="hidden sm:block text-[11px] text-blue-600 font-semibold mt-1.5">
              {activeKpiCard === 'TOTAL'
                ? '▼ Đang mở chi tiết cán bộ tiếp nhận'
                : '👉 Nhấn xem ai tiếp nhận & ai không làm'}
            </div>
          </div>
          <div className="hidden sm:flex w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 items-center justify-center text-blue-600 shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleToggleKpi('URGENT')}
          className={`p-3 sm:p-5 rounded-lg bg-white border text-left shadow-sm flex items-start justify-between transition cursor-pointer ${
            activeKpiCard === 'URGENT'
              ? 'border-red-600 ring-2 ring-red-500 bg-red-50/20'
              : 'border-slate-200 hover:border-red-400 hover:shadow-md'
          }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              Khẩn cấp &amp; Điểm nóng
            </span>
            <div className="text-xl sm:text-3xl font-bold text-red-600 mt-1">
              {stats.kpi.urgentOpenCount}{' '}
              <span className="text-[11px] sm:text-sm font-normal text-slate-500">
                ({riskWarnings.length} điểm)
              </span>
            </div>
            <div className="hidden sm:block text-xs text-red-700 font-medium mt-2">
              Cần điều phối kiểm tra hiện trường ngay
            </div>
            <div className="hidden sm:block text-[11px] text-red-600 font-semibold mt-1.5">
              {activeKpiCard === 'URGENT'
                ? '▼ Đang mở chi tiết sự cố khẩn cấp'
                : '👉 Nhấn xem cán bộ phụ trách điểm nóng'}
            </div>
          </div>
          <div className="hidden sm:flex w-10 h-10 rounded-lg bg-red-50 border border-red-100 items-center justify-center text-red-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleToggleKpi('PROGRESS')}
          className={`p-3 sm:p-5 rounded-lg bg-white border text-left shadow-sm flex items-start justify-between transition cursor-pointer ${
            activeKpiCard === 'PROGRESS' || activeKpiCard === 'NEGLECTED'
              ? 'border-blue-600 ring-2 ring-blue-500 bg-blue-50/20'
              : 'border-slate-200 hover:border-blue-400 hover:shadow-md'
          }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              Xong / Đang xử lý
            </span>
            <div className="text-xl sm:text-3xl font-bold text-blue-600 mt-1">
              {stats.kpi.resolvedCount}{' '}
              <span className="text-sm sm:text-lg font-normal text-slate-400">/</span>{' '}
              <span className="text-amber-600">{stats.kpi.inProgressCount}</span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 mt-1 sm:mt-2 flex items-center gap-1">
              <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
              <span>
                TB: <strong className="text-slate-800">{stats.kpi.avgResponseHours} giờ</strong>
              </span>
            </div>
            {neglectedCount > 0 && (
              <div className="text-[10px] sm:text-[11px] text-red-600 font-bold mt-1">
                ⚠️ {neglectedCount} hồ sơ chậm xử lý
              </div>
            )}
          </div>
          <div className="hidden sm:flex w-10 h-10 rounded-lg bg-green-50 border border-green-100 items-center justify-center text-green-600 shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleToggleKpi('SPAM')}
          className={`p-3 sm:p-5 rounded-lg bg-white border text-left shadow-sm flex items-start justify-between transition cursor-pointer ${
            activeKpiCard === 'SPAM'
              ? 'border-slate-800 ring-2 ring-slate-600 bg-slate-50'
              : 'border-slate-200 hover:border-slate-400 hover:shadow-md'
          }`}
        >
          <div className="min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500">
              Spam đã chặn
            </span>
            <div className="text-xl sm:text-3xl font-bold text-slate-800 mt-1">
              {stats.kpi.rejectedOrSpamCount}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 mt-1 sm:mt-2 flex items-center gap-1">
              <Filter className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">AI Vision lọc tự động</span>
            </div>
            <div className="hidden sm:block text-[11px] text-slate-600 font-semibold mt-1.5">
              {activeKpiCard === 'SPAM'
                ? '▼ Đang mở danh sách Spam bị chặn'
                : '👉 Nhấn xem hồ sơ vi phạm & CCCD'}
            </div>
          </div>
          <div className="hidden sm:flex w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 items-center justify-center text-slate-600 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </button>
      </div>

      {/* Bảng chi tiết mở ra khi Quản lý cấp trên (ADMIN) bấm vào bất kỳ thẻ KPI nào ở trên */}
      {isSupervisor && activeKpiCard && (
        <KpiDrilldownPanel
          currentUserRole={currentUserRole}
          activeKpi={activeKpiCard}
          onChangeKpi={(k) => setActiveKpiCard(k)}
          onClose={() => setActiveKpiCard(null)}
          incidents={incidents}
          riskWarnings={riskWarnings}
          onSelectIncident={onSelectIncident}
          onUrgeIncident={onUrgeIncident}
        />
      )}

      {/* Hàng 2: Biểu đồ Xu hướng 7 ngày & Biểu đồ Donut Tỷ trọng danh mục */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Biểu đồ Cột đôi: Xu hướng Tiếp nhận vs Đã khắc phục */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Biểu đồ Xu hướng Tiếp nhận & Khắc phục sự cố
              </h3>
              <p className="text-xs text-slate-500">
                So sánh số lượng sự cố phát sinh mới và số lượng đã xử lý dứt điểm theo ngày
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" />
                Tiếp nhận mới
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
                Đã khắc phục
              </span>
            </div>
          </div>

          <div className="pt-2">
            <div className="grid grid-cols-7 gap-3 items-end h-56 px-4 pt-6 pb-3 bg-slate-50/70 rounded-lg border border-slate-200">
              {stats.trendByDate.map((item) => {
                const maxScale = Math.max(
                  15,
                  ...stats.trendByDate.map((t) =>
                    Math.max(t.reported, t.resolved),
                  ),
                );
                const reportedPct = Math.max(
                  10,
                  Math.round((item.reported / maxScale) * 100),
                );
                const resolvedPct = Math.max(
                  10,
                  Math.round((item.resolved / maxScale) * 100),
                );
                return (
                  <div
                    key={item.date}
                    className="flex flex-col items-center justify-end h-full gap-2"
                  >
                    <div className="flex items-end justify-center gap-1.5 w-full flex-1">
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[22px]">
                        <span className="text-[10px] font-bold text-blue-700 mb-1">
                          {item.reported}
                        </span>
                        <div
                          style={{ height: `${reportedPct}%` }}
                          className="w-full rounded-t bg-blue-600 hover:bg-blue-700 transition-all"
                          title={`Tiếp nhận ngày ${item.date}: ${item.reported} sự cố`}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[22px]">
                        <span className="text-[10px] font-bold text-emerald-700 mb-1">
                          {item.resolved}
                        </span>
                        <div
                          style={{ height: `${resolvedPct}%` }}
                          className="w-full rounded-t bg-emerald-500 hover:bg-emerald-600 transition-all"
                          title={`Đã khắc phục ngày ${item.date}: ${item.resolved} sự cố`}
                        />
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-slate-600 border-t border-slate-200 w-full text-center pt-1.5">
                      {item.date}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Biểu đồ Tròn (Donut) & Tỷ trọng theo Danh mục sự cố */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cơ cấu theo Danh mục sự cố
              </h3>
              <p className="text-xs text-slate-500">
                Phân bổ tỷ trọng và tiến độ xử lý từng nhóm hạ tầng
              </p>
            </div>
            <PieChart className="w-4 h-4 text-slate-400" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center pt-1">
            {/* SVG Donut Chart */}
            <div className="sm:col-span-5 flex flex-col items-center justify-center">
              <div className="relative w-36 h-36">
                <svg
                  viewBox="0 0 42 42"
                  className="w-full h-full -rotate-90"
                >
                  <circle
                    cx="21"
                    cy="21"
                    r="15.91549431"
                    fill="transparent"
                    stroke="#f1f5f9"
                    strokeWidth="6"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.categoryId}
                      cx="21"
                      cy="21"
                      r="15.91549431"
                      fill="transparent"
                      stroke={seg.colorHex || '#2563eb'}
                      strokeWidth="6"
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-bold text-slate-900">
                    {totalCatCount}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">
                    Tổng sự cố
                  </span>
                </div>
              </div>
            </div>

            {/* Danh sách chi tiết từng danh mục */}
            <div className="sm:col-span-7 space-y-2.5">
              {donutSegments.map((cat) => (
                <div key={cat.categoryId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.colorHex || '#2563eb' }}
                      />
                      <span className="truncate">{cat.categoryName}</span>
                    </span>
                    <span className="text-slate-600 shrink-0 ml-2">
                      <strong>{cat.totalCount}</strong> ({cat.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(8, cat.pct)}%`,
                        backgroundColor: cat.colorHex || '#2563eb',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Hàng 3: Danh sách Sự cố Khẩn cấp cần xử lý ngay & Cảnh báo Điểm nóng Rủi ro */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Sự cố mức độ Cao & Khẩn cấp cần ưu tiên ({urgentIncidents.length})
              </h3>
              <p className="text-xs text-slate-500">
                Các hồ sơ chưa hoàn tất khắc phục có nguy cơ mất an toàn giao thông và hạ tầng
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToOperator}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Đi tới Điều phối xử lý &rarr;
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {urgentIncidents.map((inc) => {
              const pBadge =
                PRIORITY_BADGE[inc.priority] || PRIORITY_BADGE.MEDIUM;
              return (
                <div
                  key={inc.id}
                  onClick={() => onSelectIncident(inc)}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        inc.primaryImageUrl ||
                        '/images/pothole_road.jpg'
                      }
                      alt={inc.title}
                      className="w-11 h-11 rounded object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-blue-700">
                          {inc.incidentCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${pBadge.cls}`}
                        >
                          {pBadge.label}
                        </span>
                        <span className="text-[11px] text-slate-500 truncate">
                          {inc.categoryName}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                        {inc.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {inc.address}, {inc.district}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectIncident(inc);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xử lý
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cảnh báo Điểm nóng Rủi ro */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cảnh báo Điểm nóng Rủi ro ({riskWarnings.length})
              </h3>
              <p className="text-xs text-slate-500">
                Tự động phát hiện cụm sự cố tái diễn trong cùng bán kính
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToMap}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Xem trên Bản đồ &rarr;
            </button>
          </div>

          <div className="space-y-2.5">
            {riskWarnings.map((zone) => (
              <div
                key={zone.id}
                onClick={onNavigateToMap}
                className="p-3 rounded-lg bg-red-50/40 hover:bg-red-50/80 border border-red-200 cursor-pointer transition space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-red-700">
                    {zone.zoneCode} • {zone.district}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold text-[11px]">
                    {zone.incidentCount} sự cố / BK {zone.radiusMeters}m
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  {zone.zoneName}
                </div>
                <div className="text-[11px] text-slate-600">
                  <strong>Khuyến nghị:</strong> {zone.recommendedAction}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hàng 4: Bảng Thống kê Xử lý Sự cố theo Khu vực (Chuẩn SmartDataTable: All, 50, 20, 10) */}
      <SmartDataTable
        title="Bảng thống kê tình hình xử lý sự cố theo Quận / Huyện"
        subtitle="Tổng hợp số lượng tiếp nhận, đang xử lý, đã khắc phục và tỷ lệ hoàn thành theo từng địa bàn"
        data={stats.byDistrict}
        columns={districtColumns}
        rowKey={(r) => r.district}
        searchPredicate={(r, kw) => r.district.toLowerCase().includes(kw)}
        filters={districtFilters}
        defaultSortKey="totalCount"
        defaultSortDir="DESC"
        defaultPageSize={10}
      />
    </div>
  );
};
