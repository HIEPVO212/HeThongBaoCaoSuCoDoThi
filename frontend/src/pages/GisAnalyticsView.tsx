/**
 * Bản đồ số GIS Heatmap & Báo cáo thống kê
 * Hỗ trợ chọn Tỉnh/Thành phố -> Quận/Huyện toàn quốc và tìm kiếm địa điểm bất kỳ trên bản đồ thực tế
 */

import React, { useState } from 'react';
import { MapPin, Search, SlidersHorizontal } from 'lucide-react';
import {
  isIncidentNeglectedByOperator,
  KpiCardKey,
  KpiDrilldownPanel,
} from '../components/KpiDrilldownPanel';
import { UrbanHeatmapMap } from '../components/UrbanHeatmapMap';
import {
  searchPlaceOnMap,
  VIETNAM_PROVINCES,
} from '../constants/districts';
import {
  DashboardStatsResponse,
  HeatmapPoint,
  IncidentCategory,
  IncidentItem,
  RiskWarningItem,
  UserRole,
} from '../types/system.types';

interface GisAnalyticsViewProps {
  currentUserRole?: UserRole;
  incidents?: IncidentItem[];
  heatmapPoints: HeatmapPoint[];
  riskWarnings: RiskWarningItem[];
  stats: DashboardStatsResponse | null;
  categories: IncidentCategory[];
  onSelectIncidentId: (id: number) => void;
}

const PRIORITY_TEXT: Record<string, string> = {
  CRITICAL: 'Khẩn cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

export const GisAnalyticsView: React.FC<GisAnalyticsViewProps> = ({
  currentUserRole = 'CITIZEN',
  incidents = [],
  heatmapPoints,
  riskWarnings,
  stats,
  categories,
  onSelectIncidentId,
}) => {
  const isSupervisor = currentUserRole === 'ADMIN';
  const showKpiSummary = currentUserRole === 'ADMIN' || currentUserRole === 'OPERATOR';
  const [activeKpiCard, setActiveKpiCard] = useState<KpiCardKey | null>(null);
  const neglectedCount = incidents.filter(isIncidentNeglectedByOperator).length;

  const handleToggleKpi = (key: KpiCardKey) => {
    if (!isSupervisor) return;
    setActiveKpiCard((prev) => (prev === key ? null : key));
  };
  const [selectedProvinceCode, setSelectedProvinceCode] =
    useState<string>('DNA');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL');
  const [onlyActiveIncidents, setOnlyActiveIncidents] =
    useState<boolean>(false);
  const [showMobileMapFilters, setShowMobileMapFilters] = useState(false);
  const [showMobileAnalytics, setShowMobileAnalytics] = useState(false);

  const [focusCenter, setFocusCenter] = useState<{
    lat: number;
    lng: number;
    zoom: number;
  } | null>(null);

  // Tìm kiếm địa điểm thực tế trên bản đồ toàn quốc
  const [placeQuery, setPlaceQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [placeResults, setPlaceResults] = useState<
    Array<{
      displayName: string;
      lat: number;
      lng: number;
      district: string;
      ward: string;
      address: string;
    }>
  >([]);

  const activeProvince = VIETNAM_PROVINCES.find(
    (p) => p.code === selectedProvinceCode,
  );
  const availableDistricts = activeProvince
    ? activeProvince.districts
    : VIETNAM_PROVINCES.flatMap((p) => p.districts);

  const handleProvinceChange = (code: string) => {
    setSelectedProvinceCode(code);
    setSelectedDistrict('ALL');
    if (code === 'ALL') {
      setFocusCenter({ lat: 10.9532, lng: 106.8165, zoom: 15 });
    } else {
      const prov = VIETNAM_PROVINCES.find((p) => p.code === code);
      if (prov) {
        setFocusCenter({ lat: prov.lat, lng: prov.lng, zoom: prov.zoom });
      }
    }
  };

  const handleSelectDistrict = (val: string) => {
    setSelectedDistrict(val);
    if (val === 'ALL') {
      if (activeProvince) {
        setFocusCenter({
          lat: activeProvince.lat,
          lng: activeProvince.lng,
          zoom: activeProvince.zoom,
        });
      } else {
        setFocusCenter({ lat: 10.9532, lng: 106.8165, zoom: 15 });
      }
    } else {
      const found = availableDistricts.find((d) => d.name === val);
      if (found) {
        setFocusCenter({ lat: found.lat, lng: found.lng, zoom: found.zoom });
      }
    }
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeQuery.trim()) return;
    setSearchingPlace(true);
    try {
      const results = await searchPlaceOnMap(placeQuery);
      setPlaceResults(results);
      if (results.length > 0) {
        setFocusCenter({
          lat: results[0].lat,
          lng: results[0].lng,
          zoom: 15,
        });
      }
    } finally {
      setSearchingPlace(false);
    }
  };

  const filteredPoints = heatmapPoints.filter((pt) => {
    if (selectedDistrict !== 'ALL' && pt.district !== selectedDistrict) {
      return false;
    }
    if (
      selectedCategoryId !== 'ALL' &&
      pt.categoryCode !== selectedCategoryId
    ) {
      return false;
    }
    if (selectedPriority !== 'ALL' && pt.priority !== selectedPriority) {
      return false;
    }
    if (
      onlyActiveIncidents &&
      pt.status !== 'PENDING' &&
      pt.status !== 'IN_PROGRESS'
    ) {
      return false;
    }
    return true;
  });

  const filteredWarnings = riskWarnings.filter(
    (w) => selectedDistrict === 'ALL' || w.district === selectedDistrict,
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {stats && showKpiSummary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <button
            type="button"
            disabled={!isSupervisor}
            onClick={() => handleToggleKpi('TOTAL')}
            className={`p-3 sm:p-4 rounded-lg bg-white border text-left shadow-sm transition ${
              !isSupervisor
                ? 'border-slate-200 cursor-default'
                : activeKpiCard === 'TOTAL'
                  ? 'border-blue-600 ring-2 ring-blue-500 bg-blue-50/20 cursor-pointer'
                  : 'border-slate-200 hover:border-blue-400 hover:shadow-md cursor-pointer'
            }`}
          >
            <span className="text-[11px] sm:text-xs text-slate-500">Tổng phản ánh</span>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 sm:mt-1">
              {stats.kpi.totalReports}
            </div>
            <div className="text-[11px] sm:text-xs text-green-700 mt-0.5 sm:mt-1">
              Xử lý: <strong>{stats.kpi.resolutionRatePercent}%</strong>
            </div>
            {isSupervisor && (
              <div className="hidden sm:block text-[11px] text-blue-600 font-semibold mt-1">
                👉 Nhấn xem cán bộ tiếp nhận
              </div>
            )}
          </button>

          <button
            type="button"
            disabled={!isSupervisor}
            onClick={() => handleToggleKpi('URGENT')}
            className={`p-3 sm:p-4 rounded-lg bg-white border text-left shadow-sm transition ${
              !isSupervisor
                ? 'border-slate-200 cursor-default'
                : activeKpiCard === 'URGENT'
                  ? 'border-red-600 ring-2 ring-red-500 bg-red-50/20 cursor-pointer'
                  : 'border-slate-200 hover:border-red-400 hover:shadow-md cursor-pointer'
            }`}
          >
            <span className="text-[11px] sm:text-xs text-slate-500">
              Điểm nóng rủi ro
            </span>
            <div className="text-xl sm:text-2xl font-bold text-red-600 mt-0.5 sm:mt-1">
              {riskWarnings.length}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1">
              Khẩn/Cao: <strong>{stats.kpi.urgentOpenCount}</strong>
            </div>
            {isSupervisor && (
              <div className="hidden sm:block text-[11px] text-red-600 font-semibold mt-1">
                👉 Nhấn xem ai phụ trách
              </div>
            )}
          </button>

          <button
            type="button"
            disabled={!isSupervisor}
            onClick={() => handleToggleKpi('PROGRESS')}
            className={`p-3 sm:p-4 rounded-lg bg-white border text-left shadow-sm transition ${
              !isSupervisor
                ? 'border-slate-200 cursor-default'
                : activeKpiCard === 'PROGRESS' || activeKpiCard === 'NEGLECTED'
                  ? 'border-blue-600 ring-2 ring-blue-500 bg-blue-50/20 cursor-pointer'
                  : 'border-slate-200 hover:border-blue-400 hover:shadow-md cursor-pointer'
            }`}
          >
            <span className="text-[11px] sm:text-xs text-slate-500">
              Xong / Đang xử lý
            </span>
            <div className="text-xl sm:text-2xl font-bold text-blue-600 mt-0.5 sm:mt-1">
              {stats.kpi.resolvedCount} / {stats.kpi.inProgressCount}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1">
              TB: <strong>{stats.kpi.avgResponseHours} giờ</strong>
            </div>
            {isSupervisor && (
              <div className="hidden sm:block text-[11px] text-red-600 font-bold mt-1">
                ⚠️ {neglectedCount} hồ sơ nhận mà KHÔNG làm
              </div>
            )}
          </button>

          <button
            type="button"
            disabled={!isSupervisor}
            onClick={() => handleToggleKpi('SPAM')}
            className={`p-3 sm:p-4 rounded-lg bg-white border text-left shadow-sm transition ${
              !isSupervisor
                ? 'border-slate-200 cursor-default'
                : activeKpiCard === 'SPAM'
                  ? 'border-slate-800 ring-2 ring-slate-600 bg-slate-50 cursor-pointer'
                  : 'border-slate-200 hover:border-slate-400 hover:shadow-md cursor-pointer'
            }`}
          >
            <span className="text-[11px] sm:text-xs text-slate-500">
              Từ chối / Spam
            </span>
            <div className="text-xl sm:text-2xl font-bold text-slate-700 mt-0.5 sm:mt-1">
              {stats.kpi.rejectedOrSpamCount}
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 sm:mt-1">
              Đã lọc bằng AI
            </div>
            {isSupervisor && (
              <div className="hidden sm:block text-[11px] text-slate-600 font-semibold mt-1">
                👉 Nhấn xem chi tiết Spam
              </div>
            )}
          </button>
        </div>
      )}

      {isSupervisor && activeKpiCard && (
        <KpiDrilldownPanel
          currentUserRole={currentUserRole}
          activeKpi={activeKpiCard}
          onChangeKpi={(k) => setActiveKpiCard(k)}
          onClose={() => setActiveKpiCard(null)}
          incidents={incidents}
          riskWarnings={riskWarnings}
          onSelectIncident={(item) => onSelectIncidentId(item.id)}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm">
          <div className="flex flex-col gap-2.5 sm:gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Bản đồ GIS Sự cố & Cảnh báo đô thị
                </h3>
                <p className="hidden sm:block text-xs text-slate-500 mt-0.5">
                  Ngập nước hiển thị theo đoạn tuyến đường (Polyline); Sụp hố, ổ gà, mất nắp cống hiển thị đúng tại điểm tọa độ
                </p>
              </div>

              {/* Tìm kiếm địa điểm + Nút Bộ lọc trên mobile */}
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <form
                  onSubmit={handleSearchPlace}
                  className="relative flex items-center gap-1.5 flex-1 sm:w-72"
                >
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={placeQuery}
                      onChange={(e) => {
                        setPlaceQuery(e.target.value);
                        if (!e.target.value.trim()) setPlaceResults([]);
                      }}
                      placeholder="Tìm địa chỉ, tuyến đường..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searchingPlace}
                    className="px-2.5 sm:px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shrink-0"
                  >
                    {searchingPlace ? '...' : 'Tìm'}
                  </button>

                  {placeResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-md shadow-lg max-h-52 overflow-y-auto divide-y divide-slate-100">
                      {placeResults.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setFocusCenter({
                              lat: item.lat,
                              lng: item.lng,
                              zoom: 15,
                            });
                            setPlaceResults([]);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-blue-50 text-xs text-slate-700 block"
                        >
                          <div className="font-medium text-slate-900 truncate">
                            {item.address || item.district}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {item.displayName}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                <button
                  type="button"
                  onClick={() => setShowMobileMapFilters((v) => !v)}
                  className={`md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium shrink-0 ${
                    showMobileMapFilters
                      ? 'bg-blue-50 border-blue-300 text-blue-700'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Lọc</span>
                </button>
              </div>
            </div>

            {/* Bộ chọn Tỉnh/Thành -> Quận/Huyện -> Danh mục */}
            <div
              className={`${
                showMobileMapFilters ? 'flex' : 'hidden md:flex'
              } flex-wrap items-center gap-2 pt-1.5 border-t border-slate-100`}
            >
              <select
                value={selectedProvinceCode}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700"
              >
                <option value="ALL">Tất cả Tỉnh / Thành phố</option>
                {VIETNAM_PROVINCES.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedDistrict}
                onChange={(e) => handleSelectDistrict(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs text-slate-700"
              >
                <option value="ALL">
                  Tất cả Quận / Huyện ({availableDistricts.length})
                </option>
                {availableDistricts.map((d) => (
                  <option key={`${d.name}-${d.lat}`} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs text-slate-700"
              >
                <option value="ALL">Tất cả Danh mục</option>
                {categories.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700"
              >
                <option value="ALL">Tất cả Mức độ ưu tiên</option>
                <option value="CRITICAL">🔴 Khẩn cấp (SLA 4h)</option>
                <option value="HIGH">🟠 Cao (SLA 8-12h)</option>
                <option value="MEDIUM">🟡 Trung bình (24h)</option>
                <option value="LOW">🟢 Thấp (48h)</option>
              </select>

              <button
                type="button"
                onClick={() => setOnlyActiveIncidents((v) => !v)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition ${
                  onlyActiveIncidents
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                {onlyActiveIncidents
                  ? 'Chỉ hiện sự cố chưa xử lý'
                  : 'Hiển thị tất cả'}
              </button>
            </div>
          </div>

          <UrbanHeatmapMap
            points={filteredPoints}
            riskWarnings={filteredWarnings}
            heightClass="h-[340px] sm:h-[480px]"
            focusCenter={focusCenter}
            onSelectIncidentId={onSelectIncidentId}
          />
        </div>

        {/* Danh sách tuyến đường cảnh báo rủi ro */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-3.5 sm:p-5 space-y-3 sm:space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5 sm:pb-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Cảnh báo trọng điểm ({filteredWarnings.length})
            </h3>
          </div>

          <div className="space-y-2.5 sm:space-y-3 max-h-[300px] sm:max-h-[460px] overflow-y-auto pr-1">
            {filteredWarnings.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Chưa ghi nhận tuyến đường cảnh báo tại khu vực đang chọn.
              </div>
            ) : (
              filteredWarnings.map((zone) => (
                <div
                  key={zone.id}
                  onClick={() =>
                    setFocusCenter({
                      lat: zone.centerLat,
                      lng: zone.centerLng,
                      zoom: 16,
                    })
                  }
                  className="p-3.5 rounded-lg bg-slate-50 hover:bg-blue-50/40 border border-slate-200 hover:border-blue-300 space-y-2 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      {zone.zoneCode} • Theo tuyến đường
                    </span>
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
                      {PRIORITY_TEXT[zone.riskLevel] || zone.riskLevel} (
                      {zone.incidentCount} sự cố)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {zone.zoneName}
                  </h4>
                  {zone.roadSegmentLabel && (
                    <div className="px-2.5 py-1.5 rounded bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900">
                      🛣️ {zone.roadSegmentLabel}
                    </div>
                  )}
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {zone.warningMessage}
                  </p>
                  <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Khuyến nghị:</strong> {zone.recommendedAction}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span className="inline-flex items-center gap-1 text-blue-600 font-medium">
                      <MapPin className="w-3 h-3" />
                      Nhấn để phóng tới ({Number(zone.centerLat).toFixed(4)},{' '}
                      {Number(zone.centerLng).toFixed(4)})
                    </span>
                    <span>{zone.district}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {stats && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowMobileAnalytics((v) => !v)}
            className="md:hidden w-full py-2.5 px-3.5 rounded-lg bg-white border border-slate-200 shadow-sm text-xs font-semibold text-slate-700 flex items-center justify-between"
          >
            <span>📊 Thống kê theo danh mục &amp; khu vực</span>
            <span className="text-blue-600">
              {showMobileAnalytics ? 'Thu gọn ▲' : 'Xem thêm ▾'}
            </span>
          </button>

          <div
            className={`${
              showMobileAnalytics ? 'grid' : 'hidden md:grid'
            } grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6`}
          >
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Thống kê theo danh mục sự cố
            </h3>

            <div className="space-y-3">
              {stats.byCategory.map((cat) => {
                const maxVal = Math.max(
                  1,
                  ...stats.byCategory.map((c) => c.totalCount),
                );
                const pct = Math.round((cat.totalCount / maxVal) * 100);
                return (
                  <div key={cat.categoryId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {cat.categoryName}
                      </span>
                      <span className="text-slate-500">
                        <strong className="text-slate-900">
                          {cat.totalCount}
                        </strong>{' '}
                        ({cat.resolvedCount} đã xử lý)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(8, pct)}%`,
                          backgroundColor: cat.colorHex || '#2563eb',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                Tổng hợp tình hình xử lý theo khu vực
              </h3>
              <span className="text-xs text-slate-500">7 ngày gần nhất</span>
            </div>

            <div className="grid grid-cols-7 gap-2 items-end h-32 px-3 py-2 bg-slate-50 rounded-md border border-slate-200">
              {stats.trendByDate.map((d) => {
                const maxBar = 20;
                const hReported = Math.min(
                  100,
                  Math.round((d.reported / maxBar) * 100),
                );
                const hResolved = Math.min(
                  100,
                  Math.round((d.resolved / maxBar) * 100),
                );
                return (
                  <div
                    key={d.date}
                    className="flex flex-col items-center gap-1 h-full justify-end"
                  >
                    <div className="flex items-end gap-1 w-full justify-center h-20">
                      <div
                        title={`Tiếp nhận: ${d.reported}`}
                        style={{ height: `${hReported}%` }}
                        className="w-3 rounded-t bg-blue-600"
                      />
                      <div
                        title={`Đã khắc phục: ${d.resolved}`}
                        style={{ height: `${hResolved}%` }}
                        className="w-3 rounded-t bg-green-600"
                      />
                    </div>
                    <span className="text-[11px] text-slate-500">{d.date}</span>
                  </div>
                );
              })}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2 px-3">Khu vực</th>
                    <th className="py-2 px-3">Tổng sự cố</th>
                    <th className="py-2 px-3">Đang xử lý</th>
                    <th className="py-2 px-3">Đã khắc phục</th>
                    <th className="py-2 px-3">Khẩn cấp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-700">
                  {stats.byDistrict.map((dist) => (
                    <tr key={dist.district} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {dist.district}
                      </td>
                      <td className="py-2 px-3">{dist.totalCount}</td>
                      <td className="py-2 px-3 text-amber-600 font-semibold">
                        {dist.activeCount}
                      </td>
                      <td className="py-2 px-3 text-green-700 font-semibold">
                        {dist.resolvedCount}
                      </td>
                      <td className="py-2 px-3">
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">
                          {dist.criticalCount}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};
