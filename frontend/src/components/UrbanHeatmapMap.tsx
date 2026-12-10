/**
 * Bản đồ số GIS thực tế & Bản đồ nhiệt (Heatmap)
 * Hỗ trợ chuyển đổi nền Bản đồ Đường phố chi tiết (Google/OSM), Vệ tinh thực tế
 * Hỗ trợ bấm vào bất kỳ địa điểm/siêu thị/trường học/tòa nhà nào trên bản đồ để hiện thông tin NGAY LẬP TỨC (0ms)
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  buildFloodRoadSegment,
  getInstantPlaceAtCoords,
  prefetchPoisInBounds,
  reverseGeocodeCoords,
  ReverseGeocodeResult,
} from '../constants/districts';
import { HeatmapPoint, RiskWarningItem } from '../types/system.types';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L: any;
  }
}

interface UrbanHeatmapMapProps {
  points: HeatmapPoint[];
  riskWarnings: RiskWarningItem[];
  heightClass?: string;
  onSelectIncidentId?: (id: number) => void;
  focusCenter?: { lat: number; lng: number; zoom: number } | null;
  interactivePicker?: {
    latitude: number;
    longitude: number;
    placeName?: string;
    addressLabel?: string;
    districtLabel?: string;
    onChangeCoords: (lat: number, lng: number) => void;
  };
}

type MapTileStyle = 'GOOGLE_STREET' | 'GOOGLE_SATELLITE' | 'OSM_STANDARD';

const TILE_PROVIDERS: Record<
  MapTileStyle,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  GOOGLE_STREET: {
    label: 'Bản đồ đường phố',
    url: 'https://mt1.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}',
    attribution: '&copy; Bản đồ số Việt Nam',
    maxZoom: 20,
  },
  GOOGLE_SATELLITE: {
    label: 'Vệ tinh thực tế',
    url: 'https://mt1.google.com/vt/lyrs=y&hl=vi&x={x}&y={y}&z={z}',
    attribution: '&copy; Ảnh vệ tinh thực tế',
    maxZoom: 20,
  },
  OSM_STANDARD: {
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
};

function getPriorityBadgeConfig(priority: string): {
  label: string;
  shortTag: string;
  colorHex: string;
  bgLightHex: string;
} {
  switch (priority) {
    case 'CRITICAL':
      return {
        label: 'Khẩn cấp',
        shortTag: 'KHẨN',
        colorHex: '#dc2626',
        bgLightHex: '#fef2f2',
      };
    case 'HIGH':
      return {
        label: 'Cao',
        shortTag: 'CAO',
        colorHex: '#ea580c',
        bgLightHex: '#fff7ed',
      };
    case 'MEDIUM':
      return {
        label: 'Trung bình',
        shortTag: 'TB',
        colorHex: '#d97706',
        bgLightHex: '#fffbeb',
      };
    default:
      return {
        label: 'Thấp',
        shortTag: 'THẤP',
        colorHex: '#475569',
        bgLightHex: '#f8fafc',
      };
  }
}

function getCategoryMapIconConfig(categoryCode: string): {
  bgHex: string;
  symbolHtml: string;
  shortLabel: string;
} {
  switch (categoryCode) {
    case 'SINKHOLE':
      return {
        bgHex: '#dc2626',
        symbolHtml: '🕳️',
        shortLabel: 'Sụp hố sâu',
      };
    case 'MANHOLE_DAMAGE':
      return {
        bgHex: '#ea580c',
        symbolHtml: '⚙️',
        shortLabel: 'Mất nắp cống',
      };
    case 'ROAD_DAMAGE':
      return {
        bgHex: '#d97706',
        symbolHtml: '🚧',
        shortLabel: 'Ổ gà / Đường hỏng',
      };
    case 'FALLEN_TREE':
      return {
        bgHex: '#16a34a',
        symbolHtml: '🌳',
        shortLabel: 'Cây xanh ngã đổ',
      };
    case 'STREET_LIGHT':
      return {
        bgHex: '#db2777',
        symbolHtml: '⚡',
        shortLabel: 'Điện / Cáp võng',
      };
    case 'ILLEGAL_DUMPING':
      return {
        bgHex: '#7c3aed',
        symbolHtml: '🗑️',
        shortLabel: 'Bãi rác tự phát',
      };
    default:
      return {
        bgHex: '#2563eb',
        symbolHtml: '📍',
        shortLabel: 'Sự cố hạ tầng',
      };
  }
}

function buildPlacePopupHtml(
  geo: ReverseGeocodeResult,
  lat: number,
  lng: number,
): string {
  return `
    <div style="min-width:240px;max-width:290px;color:#0f172a;font-family:Inter,sans-serif;line-height:1.4">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#2563eb;letter-spacing:0.03em;margin-bottom:2px">
        ${geo.categoryLabel}
      </div>
      <div style="font-size:14px;font-weight:700;color:#0f172a;margin-bottom:4px">
        ${geo.placeName}
      </div>
      <div style="font-size:12px;color:#334155;margin-bottom:4px">
        ${geo.address}
      </div>
      <div style="font-size:11px;color:#475569;font-weight:600;margin-bottom:4px">
        ${geo.district} • ${geo.city}
      </div>
      <div style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:4px">
        GPS: ${lat}, ${lng}
      </div>
    </div>
  `;
}

export const UrbanHeatmapMap: React.FC<UrbanHeatmapMapProps> = ({
  points,
  riskWarnings,
  heightClass = 'h-[500px]',
  onSelectIncidentId,
  focusCenter,
  interactivePicker,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapInstanceRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tileLayerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerGroupRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pickerMarkerRef = useRef<any>(null);
  const interactivePickerRef = useRef(interactivePicker);
  interactivePickerRef.current = interactivePicker;

  const [tileStyle, setTileStyle] = useState<MapTileStyle>('GOOGLE_STREET');
  const [showFloodRoutes, setShowFloodRoutes] = useState(true);
  const [showPointIncidents, setShowPointIncidents] = useState(true);
  const [mobileLegendOpen, setMobileLegendOpen] = useState(false);
  const [legendCategoryFilter, setLegendCategoryFilter] = useState<string | null>(
    null,
  );
  const [legendPriorityFilter, setLegendPriorityFilter] = useState<string | null>(
    null,
  );
  const [focusedMatchId, setFocusedMatchId] = useState<number | null>(null);
  const [cycleIndex, setCycleIndex] = useState<number>(0);
  const [nearestInfo, setNearestInfo] = useState<{
    title: string;
    distanceText: string;
    total: number;
  } | null>(null);

  const filterPointsByLegend = (
    items: HeatmapPoint[],
    catFilter: string | null,
    prioFilter: string | null,
  ) =>
    items.filter((pt) => {
      if (catFilter && pt.categoryCode !== catFilter) return false;
      if (prioFilter) {
        if (prioFilter === 'RESOLVED') {
          if (pt.status !== 'RESOLVED') return false;
        } else if (pt.status === 'RESOLVED' || pt.priority !== prioFilter) {
          return false;
        }
      }
      return true;
    });

  const panToNearestMatch = (
    catFilter: string | null,
    prioFilter: string | null,
    nextCycleIdx = 0,
  ) => {
    const map = mapInstanceRef.current;
    if (!catFilter && !prioFilter) {
      setFocusedMatchId(null);
      setNearestInfo(null);
      setCycleIndex(0);
      return;
    }

    const matches = filterPointsByLegend(points, catFilter, prioFilter);
    if (matches.length === 0) {
      setFocusedMatchId(null);
      setNearestInfo({
        title: 'Không có sự cố thuộc nhóm đang lọc',
        distanceText: '',
        total: 0,
      });
      return;
    }

    const center = map
      ? map.getCenter()
      : { lat: 10.9575, lng: 106.8105 };

    const getMeters = (pt: HeatmapPoint) => {
      if (map && typeof map.distance === 'function') {
        return map.distance([center.lat, center.lng], [pt.latitude, pt.longitude]);
      }
      const dLat = (pt.latitude - center.lat) * 111320;
      const dLng = (pt.longitude - center.lng) * 109000;
      return Math.hypot(dLat, dLng);
    };

    const sorted = [...matches]
      .map((pt) => ({ pt, dist: getMeters(pt) }))
      .sort((a, b) => a.dist - b.dist);

    const safeIdx = ((nextCycleIdx % sorted.length) + sorted.length) % sorted.length;
    const picked = sorted[safeIdx];
    const distMeters = Math.round(picked.dist);
    const distanceText =
      distMeters >= 1000
        ? `cách ~${(distMeters / 1000).toFixed(1)}km`
        : `cách ~${distMeters}m`;

    setCycleIndex(safeIdx);
    setFocusedMatchId(picked.pt.id);
    setNearestInfo({
      title: picked.pt.title,
      distanceText,
      total: sorted.length,
    });

    if (map) {
      map.flyTo(
        [picked.pt.latitude, picked.pt.longitude],
        Math.max(map.getZoom(), 16),
        { duration: 0.75 },
      );
    }
  };

  const handleToggleCategory = (categoryCode: string) => {
    const next = legendCategoryFilter === categoryCode ? null : categoryCode;
    setLegendCategoryFilter(next);
    if (next === 'FLOODING') {
      setShowFloodRoutes(true);
    } else if (next) {
      setShowPointIncidents(true);
    }
    panToNearestMatch(next, legendPriorityFilter, 0);
  };

  const handleTogglePriority = (priorityKey: string) => {
    const next = legendPriorityFilter === priorityKey ? null : priorityKey;
    setLegendPriorityFilter(next);
    if (next) {
      setShowFloodRoutes(true);
      setShowPointIncidents(true);
    }
    panToNearestMatch(legendCategoryFilter, next, 0);
  };

  const filteredPoints = React.useMemo(
    () =>
      filterPointsByLegend(points, legendCategoryFilter, legendPriorityFilter),
    [points, legendCategoryFilter, legendPriorityFilter],
  );

  const floodCount = filteredPoints.filter(
    (p) => p.categoryCode === 'FLOODING',
  ).length;
  const pointIncidentCount = filteredPoints.filter(
    (p) => p.categoryCode !== 'FLOODING',
  ).length;

  // Khởi tạo bản đồ Leaflet (Tập trung tại Khu vực Phường Trấn Biên - Đồng Nai)
  useEffect(() => {
    if (!mapContainerRef.current || !window.L) return;

    if (!mapInstanceRef.current) {
      const L = window.L;
      const defaultCenter = interactivePicker
        ? [interactivePicker.latitude, interactivePicker.longitude]
        : [10.9575, 106.8105];

      const map = L.map(mapContainerRef.current, {
        center: defaultCenter,
        zoom: 16,
        zoomControl: true,
      });

      const provider = TILE_PROVIDERS[tileStyle];
      const baseTile = L.tileLayer(provider.url, {
        attribution: provider.attribution,
        maxZoom: provider.maxZoom,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
      tileLayerRef.current = baseTile;
      layerGroupRef.current = group;

      // Tự động tải ngầm danh sách địa điểm/siêu thị/trường học trong khung nhìn hiện tại để bấm là hiện ngay (0ms)
      const triggerViewportPrefetch = () => {
        if (!mapInstanceRef.current) return;
        const z = mapInstanceRef.current.getZoom();
        if (z >= 14) {
          const b = mapInstanceRef.current.getBounds();
          prefetchPoisInBounds(
            b.getSouth(),
            b.getWest(),
            b.getNorth(),
            b.getEast(),
          );
        }
      };

      map.on('moveend', triggerViewportPrefetch);
      setTimeout(triggerViewportPrefetch, 300);

      // Bấm vào bất kỳ siêu thị/trường học/tòa nhà nào trên bản đồ -> Hiện thông tin NGAY LẬP TỨC (Không chờ xác nhận điểm)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      map.on('click', async (e: any) => {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));

        if (interactivePickerRef.current) {
          interactivePickerRef.current.onChangeCoords(lat, lng);
        }

        // Bước 1: Hiển thị NGAY LẬP TỨC (0ms) địa điểm từ bộ nhớ đệm khung nhìn (Ví dụ: MM Mega Market An Phú, ĐH Hồng Bàng...)
        const instantGeo = getInstantPlaceAtCoords(lat, lng);
        const popup = L.popup({ offset: [0, -6] })
          .setLatLng([lat, lng])
          .setContent(buildPlacePopupHtml(instantGeo, lat, lng))
          .openOn(map);

        // Bước 2: Nếu điểm bấm chưa có tên công trình cụ thể trong bộ nhớ đệm, bổ sung tên đường/tòa nhà sau ~150ms
        if (instantGeo.nearbyPois.length === 0) {
          const fullGeo = await reverseGeocodeCoords(lat, lng);
          if (fullGeo && mapInstanceRef.current) {
            popup.setContent(buildPlacePopupHtml(fullGeo, lat, lng));
          }
        }
      });

      // Đảm bảo Leaflet tính toán đúng kích thước khung hình
      setTimeout(() => {
        map.invalidateSize();
      }, 150);
      setTimeout(() => {
        map.invalidateSize();
      }, 500);
    }

    const handleResize = () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.invalidateSize();
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Đổi nền bản đồ (Đường phố / Vệ tinh / OSM)
  useEffect(() => {
    const L = window.L;
    const map = mapInstanceRef.current;
    if (!L || !map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const provider = TILE_PROVIDERS[tileStyle];
    tileLayerRef.current = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
    }).addTo(map);
  }, [tileStyle]);

  // Tự động di chuyển tâm bản đồ khi chọn Quận/Huyện hoặc Điểm nóng rủi ro
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !focusCenter) return;
    map.flyTo([focusCenter.lat, focusCenter.lng], focusCenter.zoom, {
      duration: 0.75,
    });
  }, [focusCenter]);

  // Vẽ các lớp dữ liệu GIS (Heatmap, Vùng cảnh báo, Điểm sự cố)
  useEffect(() => {
    const L = window.L;
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();
    const isFilterActive =
      legendCategoryFilter !== null || legendPriorityFilter !== null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let focusedLayer: any = null;

    // 1. Điểm ghim chọn tọa độ GPS khi gửi báo cáo
    if (interactivePicker) {
      const titleText =
        interactivePicker.placeName ||
        interactivePicker.addressLabel ||
        'Vị trí đã chọn trên bản đồ';
      const subAddress = interactivePicker.addressLabel || '';
      const distText = interactivePicker.districtLabel || '';

      const pickerCircle = L.circleMarker(
        [interactivePicker.latitude, interactivePicker.longitude],
        {
          radius: 10,
          color: '#ffffff',
          weight: 3,
          fillColor: '#2563eb',
          fillOpacity: 0.98,
        },
      ).bindPopup(`
        <div style="min-width:230px;color:#0f172a;font-family:Inter,sans-serif;line-height:1.4">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#2563eb;margin-bottom:2px">
            ĐỊA ĐIỂM ĐÃ CHỌN
          </div>
          <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:3px">
            ${titleText}
          </div>
          ${subAddress && subAddress !== titleText ? `<div style="font-size:12px;color:#334155;margin-bottom:3px">${subAddress}</div>` : ''}
          ${distText ? `<div style="font-size:11px;font-weight:600;color:#475569;margin-bottom:3px">${distText}</div>` : ''}
          <div style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:3px">
            Tọa độ: ${interactivePicker.latitude}, ${interactivePicker.longitude}
          </div>
        </div>
      `);
      pickerMarkerRef.current = pickerCircle;
      group.addLayer(pickerCircle);
    }

    // 2. Lớp Tuyến đường ngập nước (Hiển thị dọc theo đoạn đường/tuyến đường bị ngập bằng Polyline, KHÔNG lan vòng tròn kiểu động đất)
    if (showFloodRoutes) {
      filteredPoints
        .filter((pt) => pt.categoryCode === 'FLOODING')
        .forEach((pt) => {
          const fallbackSegment = buildFloodRoadSegment(
            pt.latitude,
            pt.longitude,
            pt.address,
          );
          const routeCoords =
            pt.routeCoordinates && pt.routeCoordinates.length >= 2
              ? pt.routeCoordinates
              : fallbackSegment.routeCoordinates;
          const segmentLabel =
            pt.roadSegmentLabel || fallbackSegment.roadSegmentLabel;

          const isResolved = pt.status === 'RESOLVED';
          const prioCfg = getPriorityBadgeConfig(pt.priority);
          const mainLineColor = isResolved ? '#16a34a' : '#0284c7';
          const borderLineColor = isResolved ? '#bbf7d0' : '#bae6fd';

          // Viền bảo vệ dọc theo đoạn đường ngập
          const outerRoadLine = L.polyline(routeCoords, {
            color: borderLineColor,
            weight: 12,
            opacity: 0.85,
            lineCap: 'round',
            lineJoin: 'round',
          });

          // Lõi đoạn đường ngập bám theo tuyến đường
          const innerRoadLine = L.polyline(routeCoords, {
            color: mainLineColor,
            weight: 6,
            opacity: 0.98,
            lineCap: 'round',
            lineJoin: 'round',
          });

          const popupHtml = `
            <div style="min-width:245px;max-width:305px;color:#0f172a;font-family:Inter,sans-serif;line-height:1.45">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px">
                <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:#0284c7">
                  🌊 TUYẾN ĐƯỜNG NGẬP • ${pt.incidentCode}
                </span>
                <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:4px;background:${prioCfg.colorHex};color:#fff">
                  Ưu tiên: ${prioCfg.label}
                </span>
              </div>
              <div style="font-size:13px;font-weight:700;color:#0f172a;margin-bottom:4px">
                ${pt.title}
              </div>
              <div style="font-size:11px;font-weight:600;color:#0369a1;background:#f0f9ff;border:1px solid #bae6fd;padding:4px 6px;border-radius:4px;margin-bottom:5px">
                Đoạn ngập: ${segmentLabel}
              </div>
              <div style="font-size:11px;color:#475569;margin-bottom:4px">
                Vị trí: ${pt.address}, ${pt.district}
              </div>
              <div style="font-size:11px;color:#64748b">
                Nhấn vào đoạn đường để xem hồ sơ xử lý
              </div>
            </div>
          `;

          outerRoadLine.bindPopup(popupHtml);
          innerRoadLine.bindPopup(popupHtml);

          if (onSelectIncidentId) {
            outerRoadLine.on('click', () => onSelectIncidentId(pt.id));
            innerRoadLine.on('click', () => onSelectIncidentId(pt.id));
          }

          group.addLayer(outerRoadLine);
          group.addLayer(innerRoadLine);

          // Hai điểm chốt đầu - cuối đoạn đường bị ngập
          const startPt = routeCoords[0];
          const endPt = routeCoords[routeCoords.length - 1];
          [startPt, endPt].forEach((coord) => {
            const capDot = L.circleMarker(coord, {
              radius: 5,
              color: '#ffffff',
              weight: 2,
              fillColor: mainLineColor,
              fillOpacity: 1,
            });
            capDot.bindPopup(popupHtml);
            if (onSelectIncidentId) {
              capDot.on('click', () => onSelectIncidentId(pt.id));
            }
            group.addLayer(capDot);
          });

          // Nhãn nổi gọn trên đoạn đường ngập kèm mức độ ưu tiên
          const midPt =
            routeCoords[Math.floor(routeCoords.length / 2)] || [
              pt.latitude,
              pt.longitude,
            ];
          const isFocusedFlood = focusedMatchId === pt.id;
          const badgeIcon = L.divIcon({
            className: 'custom-flood-segment-badge',
            html: `<div class="${isFilterActive ? 'dt030-pin-pop' : ''}" style="display:inline-flex;align-items:center;gap:4px;background:${mainLineColor};color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;border:${isFocusedFlood ? '2px solid #facc15' : '1.5px solid #fff'};white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.32)"><span>🌊 Ngập đoạn đường</span><span style="background:${prioCfg.colorHex};padding:0 4px;border-radius:3px;font-size:9px">${prioCfg.label}</span></div>`,
            iconSize: [148, 22],
            iconAnchor: [74, -6],
          });
          const midMarker = L.marker(midPt, { icon: badgeIcon }).bindPopup(
            popupHtml,
          );
          if (onSelectIncidentId) {
            midMarker.on('click', () => onSelectIncidentId(pt.id));
          }
          if (isFocusedFlood) {
            focusedLayer = midMarker;
          }
          group.addLayer(midMarker);
        });
    }

    // 3. Lớp Điểm sự cố cục bộ: Mỗi danh mục sự cố hiển thị 1 Icon riêng biệt + Nhãn Mức độ ưu tiên ngay trên mặt đường
    if (showPointIncidents) {
      filteredPoints
        .filter((pt) => pt.categoryCode !== 'FLOODING')
        .forEach((pt) => {
          const iconCfg = getCategoryMapIconConfig(pt.categoryCode);
          const prioCfg = getPriorityBadgeConfig(pt.priority);
          const isResolved = pt.status === 'RESOLVED';
          const badgeBg = isResolved ? '#15803d' : iconCfg.bgHex;
          const isFocusedPoint = focusedMatchId === pt.id;

          const customPinIcon = L.divIcon({
            className: 'custom-category-pin-icon',
            html: `
              <div class="${isFilterActive ? 'dt030-pin-pop' : ''}" style="position:relative;display:flex;flex-direction:column;align-items:center;">
                ${isFocusedPoint ? '<div class="dt030-pin-halo"></div>' : ''}
                <div style="position:absolute;top:-9px;right:-14px;background:${isResolved ? '#15803d' : prioCfg.colorHex};color:#ffffff;font-size:8px;font-weight:800;padding:1px 4px;border-radius:4px;border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,0.3);white-space:nowrap;z-index:2;">
                  ${isResolved ? 'XONG' : prioCfg.shortTag}
                </div>
                <div style="position:relative;z-index:1;width:${isFocusedPoint ? '34px' : '30px'};height:${isFocusedPoint ? '34px' : '30px'};border-radius:9999px;background:${badgeBg};border:${isFocusedPoint ? '3px solid #facc15' : '2.5px solid #ffffff'};box-shadow:0 2px 6px rgba(15,23,42,0.38);display:flex;align-items:center;justify-content:center;font-size:${isFocusedPoint ? '17px' : '15px'};line-height:1;">
                  <span>${iconCfg.symbolHtml}</span>
                </div>
                <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${badgeBg};margin-top:-1px;"></div>
              </div>
            `,
            iconSize: [34, 38],
            iconAnchor: [17, 36],
            popupAnchor: [0, -32],
          });

          const marker = L.marker([pt.latitude, pt.longitude], {
            icon: customPinIcon,
            zIndexOffset: isFocusedPoint ? 1000 : isFilterActive ? 400 : 0,
          });

          marker.bindPopup(`
            <div style="min-width:240px;color:#1e293b;font-family:Inter,sans-serif;line-height:1.45">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:2px">
                <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:${badgeBg}">
                  ${iconCfg.symbolHtml} ${iconCfg.shortLabel.toUpperCase()} • ${pt.incidentCode}
                </span>
                <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:4px;background:${prioCfg.colorHex};color:#fff">
                  Ưu tiên: ${prioCfg.label}
                </span>
              </div>
              <div style="font-size:12px;font-weight:700;color:#2563eb;margin-top:1px">
                ${pt.categoryName}
              </div>
              <div style="font-size:13px;font-weight:700;margin:3px 0;color:#0f172a">
                ${pt.title}
              </div>
              <div style="font-size:11px;color:#334155;margin-bottom:3px">
                <strong>Điểm vị trí:</strong> ${pt.address}
              </div>
              <div style="font-size:11px;color:#64748b">
                Tọa độ điểm: ${Number(pt.latitude).toFixed(5)}, ${Number(pt.longitude).toFixed(5)} • Nhấn để xem hồ sơ
              </div>
            </div>
          `);

          if (onSelectIncidentId) {
            marker.on('click', () => onSelectIncidentId(pt.id));
          }

          if (isFocusedPoint) {
            focusedLayer = marker;
          }

          group.addLayer(marker);
        });
    }

    if (focusedLayer && isFilterActive) {
      setTimeout(() => {
        if (focusedLayer && mapInstanceRef.current) {
          focusedLayer.openPopup();
        }
      }, 280);
    }

    setTimeout(() => {
      map.invalidateSize();
    }, 80);
  }, [
    points,
    filteredPoints,
    riskWarnings,
    showFloodRoutes,
    showPointIncidents,
    legendCategoryFilter,
    legendPriorityFilter,
    focusedMatchId,
    interactivePicker,
    onSelectIncidentId,
  ]);

  return (
    <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
      <div className="relative isolate z-0">
        {/* Bộ chọn kiểu Bản đồ nền (Góc trên bên trái, cạnh nút Zoom) */}
      <div className="absolute top-2.5 left-12 right-2 sm:right-auto sm:top-3 sm:left-14 z-[400] flex flex-wrap items-center gap-1 bg-white/95 p-1 rounded-md border border-slate-300 shadow-sm w-fit max-w-[calc(100%-3.75rem)]">
        {(Object.keys(TILE_PROVIDERS) as MapTileStyle[]).map((styleKey) => (
          <button
            key={styleKey}
            type="button"
            onClick={() => setTileStyle(styleKey)}
            className={`px-2 sm:px-2.5 py-1 rounded text-[11px] sm:text-xs font-medium transition ${
              tileStyle === styleKey
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {TILE_PROVIDERS[styleKey].label}
          </button>
        ))}
      </div>

      {/* Bộ bật/tắt Lớp dữ liệu GIS: Tuyến đường ngập vs Điểm sụp hố/sự cố */}
      <div className="hidden sm:flex absolute top-3 right-3 z-[400] flex-wrap items-center gap-1.5 bg-white/95 p-1 rounded-md border border-slate-300 shadow-sm">
        <button
          type="button"
          onClick={() => setShowFloodRoutes((v) => !v)}
          className={`px-2.5 py-1 rounded text-xs font-medium transition ${
            showFloodRoutes
              ? 'bg-sky-600 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          🌊 Đoạn đường ngập ({floodCount})
        </button>
        <button
          type="button"
          onClick={() => setShowPointIncidents((v) => !v)}
          className={`px-2.5 py-1 rounded text-xs font-medium transition ${
            showPointIncidents
              ? 'bg-red-600 text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          📍 Điểm sụp hố & sự cố ({pointIncidentCount})
        </button>
      </div>

      {/* Nút mở/đóng Bộ lọc & Chú giải gọn trên điện thoại (< sm) */}
      <div className="sm:hidden absolute bottom-2.5 left-2.5 right-2.5 z-[400] flex items-center justify-between gap-2 pointer-events-none">
        <button
          type="button"
          onClick={() => setMobileLegendOpen((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-slate-300 shadow-md text-[11px] font-semibold text-slate-800"
        >
          <span>{mobileLegendOpen ? '✕ Ẩn bộ lọc bản đồ' : '🔍 Lọc loại & mức độ'}</span>
          {(legendCategoryFilter || legendPriorityFilter) && (
            <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px]">
              Đang lọc
            </span>
          )}
        </button>

        {(legendCategoryFilter !== null || legendPriorityFilter !== null) && !mobileLegendOpen && (
          <button
            type="button"
            onClick={() => {
              setLegendCategoryFilter(null);
              setLegendPriorityFilter(null);
              setFocusedMatchId(null);
              setNearestInfo(null);
              setCycleIndex(0);
              setShowFloodRoutes(true);
              setShowPointIncidents(true);
            }}
            className="pointer-events-auto px-2.5 py-1.5 rounded-full bg-blue-600 text-white text-[11px] font-semibold shadow-md"
          >
            Hiện tất cả ({points.length})
          </button>
        )}
      </div>

      {/* Thanh lọc nhanh theo Loại sự cố & Mức độ ưu tiên (Nhấn vào để chỉ hiện sự cố đó và lia tới điểm gần nhất) */}
      <div
        className={`${
          mobileLegendOpen ? 'block bottom-12' : 'hidden sm:block sm:bottom-3'
        } absolute left-2.5 right-2.5 sm:left-3 sm:right-3 z-[400] bg-white/95 px-2.5 sm:px-3 py-1.5 rounded-md border border-slate-300 text-[11px] text-slate-700 space-y-1 shadow-sm max-h-36 overflow-y-auto sm:max-h-none`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-900">Loại sự cố:</span>
          {[
            {
              code: 'FLOODING',
              label: '🌊 Ngập (Tuyến đường)',
              isFloodLine: true,
              badgeBg: 'bg-red-600',
              symbol: '🌊',
            },
            {
              code: 'SINKHOLE',
              label: 'Sụp hố',
              isFloodLine: false,
              badgeBg: 'bg-red-600',
              symbol: '🕳️',
            },
            {
              code: 'MANHOLE_DAMAGE',
              label: 'Mất nắp cống',
              isFloodLine: false,
              badgeBg: 'bg-orange-600',
              symbol: '⚙️',
            },
            {
              code: 'ROAD_DAMAGE',
              label: 'Ổ gà',
              isFloodLine: false,
              badgeBg: 'bg-amber-600',
              symbol: '🚧',
            },
            {
              code: 'FALLEN_TREE',
              label: 'Cây đổ',
              isFloodLine: false,
              badgeBg: 'bg-green-600',
              symbol: '🌳',
            },
            {
              code: 'STREET_LIGHT',
              label: 'Chiếu sáng/Cáp',
              isFloodLine: false,
              badgeBg: 'bg-pink-600',
              symbol: '⚡',
            },
            {
              code: 'ILLEGAL_DUMPING',
              label: 'Bãi rác',
              isFloodLine: false,
              badgeBg: 'bg-purple-600',
              symbol: '🗑️',
            },
          ].map((item) => {
            const isSelected = legendCategoryFilter === item.code;
            const isDimmed =
              legendCategoryFilter !== null && !isSelected;
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleToggleCategory(item.code)}
                title="Nhấn để lọc loại sự cố này trên bản đồ (nhấn lại để hiện tất cả)"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition cursor-pointer select-none ${
                  isSelected
                    ? 'bg-slate-900 text-white font-semibold ring-2 ring-blue-500 shadow-sm'
                    : isDimmed
                      ? 'opacity-50 hover:opacity-100 hover:bg-slate-100'
                      : 'hover:bg-slate-100'
                }`}
              >
                {item.isFloodLine ? (
                  <>
                    <span className="w-5 h-1.5 rounded bg-sky-600 inline-block" />
                    <span className={isSelected ? 'text-white' : 'font-medium text-sky-800'}>
                      {item.label}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={`w-4 h-4 rounded-full ${item.badgeBg} text-white inline-flex items-center justify-center text-[10px]`}
                    >
                      {item.symbol}
                    </span>
                    <span>{item.label}</span>
                  </>
                )}
              </button>
            );
          })}

          {(legendCategoryFilter !== null || legendPriorityFilter !== null) && (
            <button
              type="button"
              onClick={() => {
                setLegendCategoryFilter(null);
                setLegendPriorityFilter(null);
                setFocusedMatchId(null);
                setNearestInfo(null);
                setCycleIndex(0);
                setShowFloodRoutes(true);
                setShowPointIncidents(true);
              }}
              className="ml-auto px-2 py-0.5 rounded bg-blue-600 text-white font-semibold text-[10px] hover:bg-blue-700 transition shadow-sm cursor-pointer"
            >
              Hiện tất cả ({points.length})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 border-t border-slate-200/80">
          <span className="font-semibold text-slate-900">Mức độ ưu tiên:</span>
          {[
            {
              key: 'CRITICAL',
              tag: 'KHẨN',
              tagBg: 'bg-red-600',
              label: 'Khẩn cấp (SLA 4h)',
            },
            {
              key: 'HIGH',
              tag: 'CAO',
              tagBg: 'bg-orange-600',
              label: 'Cao (SLA 8-12h)',
            },
            {
              key: 'MEDIUM',
              tag: 'TB',
              tagBg: 'bg-amber-600',
              label: 'Trung bình (24h)',
            },
            {
              key: 'LOW',
              tag: 'THẤP',
              tagBg: 'bg-slate-600',
              label: 'Thấp (48h)',
            },
            {
              key: 'RESOLVED',
              tag: 'XONG',
              tagBg: 'bg-green-700',
              label: 'Đã khắc phục',
            },
          ].map((prio) => {
            const isSelected = legendPriorityFilter === prio.key;
            const isDimmed =
              legendPriorityFilter !== null && !isSelected;
            return (
              <button
                key={prio.key}
                type="button"
                onClick={() => handleTogglePriority(prio.key)}
                title="Nhấn để lọc mức độ ưu tiên này trên bản đồ (nhấn lại để hiện tất cả)"
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition cursor-pointer select-none ${
                  isSelected
                    ? 'bg-slate-900 text-white font-semibold ring-2 ring-blue-500 shadow-sm'
                    : isDimmed
                      ? 'opacity-50 hover:opacity-100 hover:bg-slate-100'
                      : 'hover:bg-slate-100'
                }`}
              >
                <span
                  className={`px-1.5 py-0.2 rounded ${prio.tagBg} text-white font-bold text-[9px]`}
                >
                  {prio.tag}
                </span>
                <span>{prio.label}</span>
              </button>
            );
          })}
        </div>
      </div>

        <div ref={mapContainerRef} className={`w-full ${heightClass}`} />
      </div>

      {/* Thanh thông báo đang lia tới điểm gần nhất khi lọc trên bản đồ */}
      {nearestInfo && (
        <div className="px-3 py-2 bg-slate-900 text-white text-xs flex flex-wrap items-center justify-between gap-2 border-t border-slate-700">
          <div className="truncate">
            {nearestInfo.total > 0 ? (
              <>
                🎯 Tìm thấy <strong>{nearestInfo.total}</strong> sự cố • Đang lia tới điểm gần nhất ({nearestInfo.distanceText}):{' '}
                <strong>{nearestInfo.title}</strong>
              </>
            ) : (
              <span>⚠️ {nearestInfo.title}</span>
            )}
          </div>
          {nearestInfo.total > 1 && (
            <button
              type="button"
              onClick={() =>
                panToNearestMatch(
                  legendCategoryFilter,
                  legendPriorityFilter,
                  cycleIndex + 1,
                )
              }
              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold shrink-0 transition cursor-pointer"
            >
              Điểm tiếp theo ({cycleIndex + 1}/{nearestInfo.total}) &rarr;
            </button>
          )}
        </div>
      )}
    </div>
  );
};
