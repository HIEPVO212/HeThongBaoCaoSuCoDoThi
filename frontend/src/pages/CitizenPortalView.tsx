/**
 * Cổng tiếp nhận phản ánh sự cố hạ tầng (Người dân) & Theo dõi tiến độ xử lý
 * Hỗ trợ chọn Tỉnh/Thành phố, Quận/Huyện toàn quốc, tìm kiếm địa điểm hoặc chấm điểm trực tiếp trên bản đồ (Reverse Geocoding)
 */

import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  MapPin,
  Search,
  Send,
  ShieldAlert,
  ThumbsUp,
} from 'lucide-react';
import { apiClient } from '../api/apiClient';
import { compressImageFileToDataUrl } from '../utils/imageCompress';
import {
  SmartDataTable,
  SmartTableColumn,
  SmartTableFilterConfig,
} from '../components/SmartDataTable';
import { UrbanHeatmapMap } from '../components/UrbanHeatmapMap';
import {
  buildFloodRoadSegment,
  fetchRealRoadGeometryAtCoords,
  getInstantPlaceAtCoords,
  NearbyPoiItem,
  reverseGeocodeCoords,
  searchPlaceOnMap,
  VIETNAM_PROVINCES,
} from '../constants/districts';
import {
  AiAnalysisResponse,
  HeatmapPoint,
  IncidentCategory,
  IncidentItem,
  IncidentPriority,
  RiskWarningItem,
  UserProfile,
} from '../types/system.types';

interface CitizenPortalViewProps {
  currentUser: UserProfile;
  categories: IncidentCategory[];
  incidents: IncidentItem[];
  heatmapPoints: HeatmapPoint[];
  riskWarnings: RiskWarningItem[];
  onIncidentCreated: (spName: string) => Promise<void>;
  onSelectIncident: (item: IncidentItem) => void;
}

const PRESET_SCENARIOS = [
  {
    label: '🌊 Ngập đoạn đường Nguyễn Du',
    title: 'Ngập nước sâu dọc đoạn đường Nguyễn Du (từ ngã tư Đường N6 đến Đường N14)',
    description:
      'Mưa lớn khiến nước ngập sâu hơn 35cm dọc mặt đường Nguyễn Du từ giao lộ Đường N6 qua Đường N10, N12 đến Đường N14, thoát nước chậm.',
    categoryId: 4,
    lat: 10.95877,
    lng: 106.80934,
    address: 'Đường Nguyễn Du (Đoạn giao lộ N6 - N14), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    roadSegmentLabel:
      'Tuyến đường Nguyễn Du (Đoạn từ ngã tư Đường N6 qua N10, N12 đến Đường N14 — dài 260m)',
    imageUrl: '/images/flooded_street.jpg',
  },
  {
    label: '📍 Điểm sụp hố Nguyễn Ái Quốc',
    title: 'Sụt lún hố sâu mặt đường Nguyễn Ái Quốc (trước MM Mega Market Biên Hòa)',
    description:
      'Mặt đường nhựa trên trục Nguyễn Ái Quốc (QL1K) bị sập lún tạo hố sâu khoảng 55cm ngay làn xe máy, gây nguy hiểm cho người đi đường.',
    categoryId: 1,
    lat: 10.95611,
    lng: 106.81265,
    address: 'Đường Nguyễn Ái Quốc (Trước MM Mega Market Biên Hòa), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    roadSegmentLabel: '',
    imageUrl: '/images/sinkhole_road.jpg',
  },
  {
    label: '📍 Điểm mất nắp cống Nguyễn Du - N4',
    title: 'Mất nắp cống thoát nước tại ngã tư Đường Nguyễn Du - Đường N4',
    description:
      'Hố ga thoát nước bị vỡ và mất nắp đậy ngay sát góc đường Nguyễn Du giao Đường N4 (cạnh Buffet Poseidon Biên Hòa).',
    categoryId: 2,
    lat: 10.9566,
    lng: 106.80927,
    address: 'Giao lộ Đường Nguyễn Du - Đường N4, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    roadSegmentLabel: '',
    imageUrl: '/images/manhole_damage.jpg',
  },
  {
    label: '📍 Điểm cây đổ Đường D3',
    title: 'Cây xanh gãy đổ chắn mặt Đường D3 (cạnh Trường Song Ngữ Lạc Hồng)',
    description:
      'Cây xanh lớn bị gãy nhánh sau mưa giông chắn phần đường xe chạy trên Đường D3.',
    categoryId: 3,
    lat: 10.9566,
    lng: 106.80625,
    address: 'Đường D3 (Cạnh Trường Song Ngữ Lạc Hồng), Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    roadSegmentLabel: '',
    imageUrl: '/images/fallen_tree.jpg',
  },
  {
    label: 'Mẫu ảnh không hợp lệ (Spam)',
    title: 'Ảnh quảng cáo khuyến mãi không liên quan hạ tầng',
    description:
      'Nội dung spam quảng cáo không liên quan đến sự cố hạ tầng đô thị.',
    categoryId: 6,
    lat: 10.9558,
    lng: 106.8097,
    address: '10 Nguyễn Ái Quốc, Phường Trấn Biên',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    roadSegmentLabel: '',
    imageUrl:
      'https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=900&q=80',
  },
];

const PRIORITY_TEXT: Record<string, string> = {
  CRITICAL: 'Khẩn cấp',
  HIGH: 'Cao',
  MEDIUM: 'Trung bình',
  LOW: 'Thấp',
};

export const CitizenPortalView: React.FC<CitizenPortalViewProps> = ({
  currentUser,
  categories,
  incidents,
  heatmapPoints,
  riskWarnings,
  onIncidentCreated,
  onSelectIncident,
}) => {
  const [title, setTitle] = useState(PRESET_SCENARIOS[0].title);
  const [description, setDescription] = useState(
    PRESET_SCENARIOS[0].description,
  );
  const [categoryId, setCategoryId] = useState<number>(
    PRESET_SCENARIOS[0].categoryId,
  );
  const [priority, setPriority] = useState<IncidentPriority>('HIGH');
  const [selectedProvinceCode, setSelectedProvinceCode] =
    useState<string>('DNA');
  const [latitude, setLatitude] = useState<number>(PRESET_SCENARIOS[0].lat);
  const [longitude, setLongitude] = useState<number>(PRESET_SCENARIOS[0].lng);
  const [address, setAddress] = useState(PRESET_SCENARIOS[0].address);
  const [ward, setWard] = useState(PRESET_SCENARIOS[0].ward);
  const [district, setDistrict] = useState(PRESET_SCENARIOS[0].district);
  const [roadSegmentLabel, setRoadSegmentLabel] = useState<string>(
    PRESET_SCENARIOS[0].roadSegmentLabel || '',
  );
  const [imageUrl, setImageUrl] = useState(PRESET_SCENARIOS[0].imageUrl);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [filename, setFilename] = useState<string>('incident_capture.jpg');
  const [timestamp, setTimestamp] = useState<string>(new Date().toISOString());

  const [focusCenter, setFocusCenter] = useState<{
    lat: number;
    lng: number;
    zoom: number;
  } | null>(null);
  const [mapSearchQuery, setMapSearchQuery] = useState('');
  const [mapSearchResults, setMapSearchResults] = useState<
    Array<{
      displayName: string;
      placeName: string;
      lat: number;
      lng: number;
      district: string;
      ward: string;
      address: string;
    }>
  >([]);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [selectedPlaceName, setSelectedPlaceName] = useState<string>(
    PRESET_SCENARIOS[0].address,
  );
  const [selectedPlaceCategory, setSelectedPlaceCategory] = useState<string>(
    'Địa điểm trên bản đồ',
  );
  const [nearbyPois, setNearbyPois] = useState<NearbyPoiItem[]>([]);

  const [aiResult, setAiResult] = useState<AiAnalysisResponse | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [onlyMyReports, setOnlyMyReports] = useState(false);
  const [showPresetsMobile, setShowPresetsMobile] = useState(false);
  const [showAdvancedMobile, setShowAdvancedMobile] = useState(false);
  const [showMapPickerMobile, setShowMapPickerMobile] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);

  const activeProvince =
    VIETNAM_PROVINCES.find((p) => p.code === selectedProvinceCode) ||
    VIETNAM_PROVINCES[0];

  const handleApplyPreset = (preset: (typeof PRESET_SCENARIOS)[0]) => {
    setTitle(preset.title);
    setDescription(preset.description);
    setCategoryId(preset.categoryId);
    const matchedCat = categories.find((c) => c.id === preset.categoryId);
    if (matchedCat) {
      setPriority(matchedCat.defaultPriority);
    } else if (preset.categoryId === 1) {
      setPriority('CRITICAL');
    } else if (preset.categoryId === 6) {
      setPriority('LOW');
    } else {
      setPriority('HIGH');
    }
    setLatitude(preset.lat);
    setLongitude(preset.lng);
    setAddress(preset.address);
    setWard(preset.ward);
    setDistrict(preset.district);
    setRoadSegmentLabel(preset.roadSegmentLabel || '');
    setImageUrl(preset.imageUrl);
    setImageBase64(undefined);
    setTimestamp(new Date().toISOString());
    setFocusCenter({ lat: preset.lat, lng: preset.lng, zoom: 16 });
    setAiResult(null);
    setFeedbackBanner(null);
  };

  // Khi chấm điểm trên bản đồ hoặc lấy GPS: Điền NGAY LẬP TỨC (0ms) tên địa điểm từ bộ nhớ đệm, không cần chờ xác nhận
  const handlePickMapCoordinates = async (lat: number, lng: number) => {
    setLatitude(lat);
    setLongitude(lng);
    setTimestamp(new Date().toISOString());

    // Bước 1: Điền tức thì (0ms)
    const instant = getInstantPlaceAtCoords(lat, lng);
    setSelectedPlaceName(instant.placeName);
    setSelectedPlaceCategory(instant.categoryLabel);
    setAddress(instant.address);
    if (instant.ward) setWard(instant.ward);
    if (instant.district) setDistrict(instant.district);
    if (instant.provinceCode) setSelectedProvinceCode(instant.provinceCode);
    setNearbyPois(instant.nearbyPois || []);
    if (Number(categoryId) === 4) {
      const seg = buildFloodRoadSegment(lat, lng, instant.address);
      setRoadSegmentLabel(seg.roadSegmentLabel);
    }

    // Bước 2: Nếu vị trí bấm chưa có trong bộ nhớ đệm POI, tra cứu bổ sung
    if (instant.nearbyPois.length === 0) {
      setResolvingAddress(true);
      try {
        const geo = await reverseGeocodeCoords(lat, lng);
        if (geo) {
          setSelectedPlaceName(geo.placeName);
          setSelectedPlaceCategory(geo.categoryLabel);
          setAddress(geo.address);
          if (geo.ward) setWard(geo.ward);
          if (geo.district) setDistrict(geo.district);
          if (geo.provinceCode) setSelectedProvinceCode(geo.provinceCode);
          setNearbyPois(geo.nearbyPois || []);
        }
      } finally {
        setResolvingAddress(false);
      }
    }
  };

  const handleGetBrowserGps = () => {
    setTimestamp(new Date().toISOString());
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setFocusCenter({ lat, lng, zoom: 16 });
        handlePickMapCoordinates(lat, lng);
      },
      () => {
        handlePickMapCoordinates(10.9532, 106.8165);
      },
    );
  };

  const handleSearchLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapSearchQuery.trim()) return;
    const results = await searchPlaceOnMap(mapSearchQuery);
    setMapSearchResults(results);
    if (results.length > 0) {
      const first = results[0];
      setLatitude(first.lat);
      setLongitude(first.lng);
      setAddress(first.address);
      setWard(first.ward);
      setDistrict(first.district);
      setFocusCenter({ lat: first.lat, lng: first.lng, zoom: 16 });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name || `camera_${Date.now()}.jpg`);
    setTimestamp(new Date().toISOString());
    try {
      const compressed = await compressImageFileToDataUrl(file, 800, 0.72);
      setImageBase64(compressed);
      setImageUrl(compressed);
    } catch {
      // Bỏ qua nếu không đọc được tệp
    }
  };

  const handleRunAiPreview = async () => {
    setAnalyzingAi(true);
    setFeedbackBanner(null);
    try {
      const selectedCat = categories.find((c) => c.id === Number(categoryId));
      const res = await apiClient.analyzeImage({
        imageBase64,
        imageUrl,
        filename,
        title,
        description,
        userSelectedCategory: selectedCat?.code,
        latitude,
        longitude,
      });
      setAiResult(res);
      const matchedCat = categories.find(
        (c) => c.code === res.predicted_category,
      );
      if (matchedCat) {
        setCategoryId(matchedCat.id);
      }
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackBanner(null);

    // Snapshot thông tin Người dân tại thời điểm bấm gửi (tránh bị đổi khi chuyển tab tài khoản)
    const reporterSnapshot = {
      reporterId: currentUser.id,
      reporterName: currentUser.fullName,
      reporterPhone: currentUser.phone,
      reporterCitizenId: currentUser.citizenIdNumber,
    };

    try {
      const nowIso = new Date().toISOString();
      setTimestamp(nowIso);
      const isFlood = Number(categoryId) === 4;
      const floodSeg = isFlood
        ? await fetchRealRoadGeometryAtCoords(latitude, longitude, address)
        : null;
      const res = await apiClient.createIncident({
        title,
        description,
        categoryId,
        priority,
        latitude,
        longitude,
        address,
        ward,
        district,
        roadSegmentLabel: isFlood
          ? roadSegmentLabel || floodSeg?.roadSegmentLabel
          : undefined,
        routeCoordinates: isFlood ? floodSeg?.routeCoordinates : undefined,
        reportedTimestamp: nowIso,
        imageUrl,
        imageBase64,
        filename,
        ...reporterSnapshot,
      });
      setAiResult(res.aiAnalysis);
      await onIncidentCreated(res.executedStoredProcedure);

      if (res.incident.isSpam) {
        setFeedbackBanner({
          type: 'warning',
          text: `Phản ánh ${res.incident.incidentCode} đã bị từ chối tự động do hình ảnh không hợp lệ (Spam).`,
        });
      } else {
        setFeedbackBanner({
          type: 'success',
          text: `Đã gửi phản ánh ${res.incident.incidentCode} thành công tại ${district}! Hệ thống đã chuyển ngay tới Cán bộ ${res.incident.assignedOperatorName || 'phụ trách khu vực'} tiếp nhận tức thời (Ưu tiên: ${PRIORITY_TEXT[res.incident.priority] || res.incident.priority}).`,
        });
      }
    } catch (error) {
      setFeedbackBanner({
        type: 'warning',
        text: `Không thể gửi phản ánh lúc này: ${(error as Error)?.message || 'Vui lòng thử lại.'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Phát hiện phản ánh trùng lặp trong bán kính 120m chưa xử lý xong để tránh gửi trùng
  const nearbyDuplicate = React.useMemo(() => {
    const calcMeters = (
      lat1: number,
      lon1: number,
      lat2: number,
      lon2: number,
    ) => {
      const R = 6371000;
      const dLat = ((lat2 - lat1) * Math.PI) / 180;
      const dLon = ((lon2 - lon1) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((lat1 * Math.PI) / 180) *
          Math.cos((lat2 * Math.PI) / 180) *
          Math.sin(dLon / 2) ** 2;
      return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    };

    let closest: { item: IncidentItem; distanceMeters: number } | null = null;
    for (const inc of incidents) {
      if (
        inc.isSpam ||
        inc.status === 'RESOLVED' ||
        inc.status === 'REJECTED'
      ) {
        continue;
      }
      const dist = calcMeters(
        latitude,
        longitude,
        Number(inc.latitude),
        Number(inc.longitude),
      );
      if (dist <= 120 && (!closest || dist < closest.distanceMeters)) {
        closest = { item: inc, distanceMeters: dist };
      }
    }
    return closest;
  }, [incidents, latitude, longitude]);

  const handleUpvoteDuplicate = async (dupItem: IncidentItem) => {
    const res = await apiClient.upvoteDuplicateIncident(dupItem.id);
    await onIncidentCreated('sp_Incident_UpvoteDuplicate');
    setFeedbackBanner({
      type: 'success',
      text: `Đã cộng thêm +1 xác nhận mức độ khẩn cấp vào hồ sơ ${dupItem.incidentCode} (${res.incident.upvoteCount || 2} người dân cùng xác nhận) thay vì tạo hồ sơ trùng lặp.`,
    });
  };

  const displayedIncidents = onlyMyReports
    ? incidents.filter((i) => i.reporterId === currentUser.id)
    : incidents;

  const columns: SmartTableColumn<IncidentItem>[] = [
    {
      key: 'incidentCode',
      label: 'Mã phản ánh',
      sortable: true,
      sortValue: (r) => r.incidentCode,
      render: (r) => (
        <div>
          <span className="font-semibold text-blue-700 text-xs">
            {r.incidentCode}
          </span>
          <span className="block text-xs text-slate-500 mt-0.5">
            {new Date(r.reportedTimestamp).toLocaleString('vi-VN')}
          </span>
        </div>
      ),
    },
    {
      key: 'title',
      label: 'Nội dung & Vị trí',
      sortable: true,
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="flex items-center gap-3 max-w-md">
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
            <div className="text-xs text-slate-500 line-clamp-1">
              {r.address}, {r.district}
            </div>
            {r.categoryCode === 'FLOODING' && r.roadSegmentLabel ? (
              <div className="text-[11px] font-medium text-sky-700 line-clamp-1">
                🌊 {r.roadSegmentLabel}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">
                📍 Điểm tọa độ: {Number(r.latitude).toFixed(5)},{' '}
                {Number(r.longitude).toFixed(5)}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'categoryName',
      label: 'Danh mục',
      sortable: true,
      sortValue: (r) => r.categoryName,
      render: (r) => (
        <span className="px-2.5 py-1 rounded text-xs font-medium bg-slate-100 text-slate-700">
          {r.categoryName}
        </span>
      ),
    },
    {
      key: 'priority',
      label: 'Mức độ',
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
        const badgeStyle =
          r.priority === 'CRITICAL'
            ? 'bg-red-50 text-red-700 border-red-200'
            : r.priority === 'HIGH'
              ? 'bg-orange-50 text-orange-700 border-orange-200'
              : r.priority === 'MEDIUM'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-slate-100 text-slate-600 border-slate-200';
        return (
          <span
            className={`px-2.5 py-0.5 rounded text-xs font-semibold border ${badgeStyle}`}
          >
            {PRIORITY_TEXT[r.priority] || r.priority}
          </span>
        );
      },
    },
    {
      key: 'status',
      label: 'Trạng thái',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => {
        const stStyle =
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
                : 'Đã gửi';
        return (
          <div className="space-y-1">
            <span
              className={`inline-block px-2.5 py-0.5 rounded text-xs font-semibold border ${stStyle}`}
            >
              {label}
            </span>
            {r.assignedOperatorName && !r.isSpam && (
              <span className="block text-[11px] text-slate-600">
                Tiếp nhận: <strong>{r.assignedOperatorName}</strong>
              </span>
            )}
            {r.escalationStatus === 'ESCALATED_TO_HIGHER_AUTHORITY' && (
              <span className="inline-block px-2 py-0.5 rounded bg-purple-100 text-purple-900 border border-purple-300 text-[10px] font-bold">
                🏛️ Đã chuyển {r.escalationTargetAgency} ({r.escalationDispatchCode || 'Liên thông'})
              </span>
            )}
            {r.escalationStatus === 'REQUESTED_BY_OPERATOR' && (
              <span className="inline-block px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-semibold">
                🏛️ Đang trình cấp trên hỗ trợ xử lý
              </span>
            )}
            {r.status === 'REJECTED' ? (
              <span className="block text-[11px] text-red-700 font-medium line-clamp-2">
                Lý do từ chối: &ldquo;
                {r.rejectionReason ||
                  r.operatorNote ||
                  'Phản ánh không đạt điều kiện xử lý'}
                &rdquo;
              </span>
            ) : (
              r.operatorNote && (
                <span className="block text-[11px] text-emerald-700 line-clamp-2">
                  Phản hồi: &ldquo;{r.operatorNote}&rdquo;
                </span>
              )
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Thao tác',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectIncident(r);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
        >
          <Eye className="w-3.5 h-3.5" />
          Chi tiết
        </button>
      ),
    },
  ];

  const filters: SmartTableFilterConfig<IncidentItem>[] = [
    {
      id: 'status',
      label: 'Trạng thái',
      options: [
        { value: 'PENDING', label: 'Đã gửi' },
        { value: 'IN_PROGRESS', label: 'Đang xử lý' },
        { value: 'RESOLVED', label: 'Đã khắc phục' },
        { value: 'REJECTED', label: 'Từ chối' },
      ],
      predicate: (row, val) => row.status === val,
    },
    {
      id: 'priority',
      label: 'Mức độ',
      options: [
        { value: 'CRITICAL', label: 'Khẩn cấp' },
        { value: 'HIGH', label: 'Cao' },
        { value: 'MEDIUM', label: 'Trung bình' },
        { value: 'LOW', label: 'Thấp' },
      ],
      predicate: (row, val) => row.priority === val,
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Thanh quy trình khép kín trực quan: Ẩn trên mobile để tập trung vào gửi phản ánh */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-lg p-3.5 shadow-sm">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <div className="flex items-center gap-2 p-2 rounded bg-blue-50 border border-blue-200">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <div className="font-bold text-blue-900">Dân chụp ảnh &amp; GPS</div>
              <div className="text-[11px] text-blue-700">Mở camera điện thoại / Chọn điểm</div>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded bg-amber-50 border border-amber-200">
            <span className="w-5 h-5 rounded-full bg-amber-600 text-white font-bold flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <div className="font-bold text-amber-900">Tiếp nhận tức thời</div>
              <div className="text-[11px] text-amber-700">AI duyệt &amp; Giao Cán bộ khu vực</div>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded bg-indigo-50 border border-indigo-200">
            <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center shrink-0">
              3
            </span>
            <div>
              <div className="font-bold text-indigo-900">Cán bộ xử lý hiện trường</div>
              <div className="text-[11px] text-indigo-700">Triển khai khắc phục theo SLA</div>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded bg-emerald-50 border border-emerald-200">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
              4
            </span>
            <div>
              <div className="font-bold text-emerald-900">Phản hồi &amp; Nghiệm thu</div>
              <div className="text-[11px] text-emerald-700">Gửi ảnh Trước/Sau &amp; Dân đánh giá</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        {/* Form Gửi Phản Ánh */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-3.5 sm:p-6 shadow-sm space-y-3.5 sm:space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 sm:pb-3">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate sm:whitespace-normal">
                <span className="sm:hidden">Gửi phản ánh sự cố</span>
                <span className="hidden sm:inline">
                  Gửi phản ánh sự cố hạ tầng (Phường Trấn Biên - Đồng Nai)
                </span>
              </h2>
              <p className="hidden sm:block text-xs text-slate-500">
                Ngập nước hiển thị theo đoạn tuyến đường; Sụp hố / Mất nắp cống hiển thị đúng tại điểm tọa độ
              </p>
            </div>
            <button
              type="button"
              onClick={handleGetBrowserGps}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md bg-blue-50 sm:bg-slate-100 hover:bg-blue-100 sm:hover:bg-slate-200 text-blue-700 sm:text-slate-700 border border-blue-200 sm:border-transparent text-xs font-semibold sm:font-medium shrink-0 transition"
            >
              <Compass className="w-4 h-4 text-blue-600" />
              <span className="sm:hidden">Lấy GPS</span>
              <span className="hidden sm:inline">Lấy vị trí GPS hiện tại</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between sm:block mb-1 sm:mb-1.5">
              <span className="text-xs text-slate-500">
                <span className="sm:hidden">Điền nhanh mẫu thử:</span>
                <span className="hidden sm:inline">Dữ liệu mẫu thử nghiệm nhanh:</span>
              </span>
              <button
                type="button"
                onClick={() => setShowPresetsMobile((v) => !v)}
                className="sm:hidden text-xs font-semibold text-blue-600"
              >
                {showPresetsMobile ? 'Ẩn mẫu ▲' : 'Chọn mẫu nhanh ▾'}
              </button>
            </div>
            <div
              className={`${
                showPresetsMobile ? 'flex' : 'hidden sm:flex'
              } flex-wrap gap-1.5`}
            >
              {PRESET_SCENARIOS.map((sc, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    handleApplyPreset(sc);
                    setShowPresetsMobile(false);
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-medium border transition ${
                    title === sc.title
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          {feedbackBanner && (
            <div
              className={`p-3 rounded-md border text-xs font-medium flex items-start gap-2 ${
                feedbackBanner.type === 'success'
                  ? 'bg-green-50 border-green-200 text-green-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-600" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmitIncident} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tiêu đề sự cố *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Danh mục sự cố *
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => {
                    const nextCatId = Number(e.target.value);
                    setCategoryId(nextCatId);
                    const matchedCat = categories.find(
                      (c) => c.id === nextCatId,
                    );
                    if (matchedCat) {
                      setPriority(matchedCat.defaultPriority);
                    }
                    if (nextCatId === 4 && !roadSegmentLabel) {
                      const seg = buildFloodRoadSegment(
                        latitude,
                        longitude,
                        address,
                      );
                      setRoadSegmentLabel(seg.roadSegmentLabel);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mức độ ưu tiên *
                </label>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as IncidentPriority)
                  }
                  className={`w-full px-3 py-2 rounded-md border text-sm font-semibold ${
                    priority === 'CRITICAL'
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : priority === 'HIGH'
                        ? 'bg-orange-50 border-orange-300 text-orange-800'
                        : priority === 'MEDIUM'
                          ? 'bg-amber-50 border-amber-300 text-amber-800'
                          : 'bg-slate-50 border-slate-300 text-slate-700'
                  }`}
                >
                  <option value="CRITICAL">🔴 Khẩn cấp (Xử lý ngay - SLA 4h)</option>
                  <option value="HIGH">🟠 Cao (Ưu tiên xử lý - SLA 8-12h)</option>
                  <option value="MEDIUM">🟡 Trung bình (Xử lý trong 24h)</option>
                  <option value="LOW">🟢 Thấp (Theo dõi định kỳ - 48h)</option>
                </select>
              </div>

              <div className={showAdvancedMobile ? 'block' : 'hidden sm:block'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tỉnh / Thành phố
                </label>
                <select
                  value={selectedProvinceCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    setSelectedProvinceCode(code);
                    const prov = VIETNAM_PROVINCES.find((p) => p.code === code);
                    if (prov && prov.districts[0]) {
                      const firstDist = prov.districts[0];
                      setDistrict(firstDist.name);
                      setLatitude(firstDist.lat);
                      setLongitude(firstDist.lng);
                      setFocusCenter({
                        lat: firstDist.lat,
                        lng: firstDist.lng,
                        zoom: firstDist.zoom,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                >
                  {VIETNAM_PROVINCES.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className={showAdvancedMobile ? 'block' : 'hidden sm:block'}>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quận / Huyện / Khu vực *
                </label>
                <input
                  type="text"
                  list="district-suggestions"
                  required
                  value={district}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDistrict(val);
                    const found = activeProvince.districts.find(
                      (d) => d.name === val,
                    );
                    if (found) {
                      setLatitude(found.lat);
                      setLongitude(found.lng);
                      setFocusCenter({
                        lat: found.lat,
                        lng: found.lng,
                        zoom: found.zoom,
                      });
                    }
                  }}
                  placeholder="Chọn hoặc nhập Quận/Huyện..."
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                />
                <datalist id="district-suggestions">
                  {activeProvince.districts.map((d) => (
                    <option key={d.name} value={d.name} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-700">
                    Địa chỉ cụ thể *{' '}
                    {resolvingAddress && (
                      <span className="text-blue-600 font-normal">
                        (Đang lấy địa chỉ...)
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedMobile((v) => !v)}
                    className="sm:hidden text-[11px] font-semibold text-blue-600 shrink-0"
                  >
                    {showAdvancedMobile ? 'Ẩn tọa độ ▲' : 'Sửa khu vực & GPS ▾'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                />
              </div>

              {Number(categoryId) === 4 && (
                <div className="sm:col-span-2 p-3 rounded-md bg-sky-50 border border-sky-200 space-y-1.5">
                  <label className="block text-xs font-semibold text-sky-900">
                    🌊 Đoạn đường bị ngập (Hiển thị theo dọc tuyến đường trên bản đồ GIS) *
                  </label>
                  <input
                    type="text"
                    required
                    value={roadSegmentLabel}
                    onChange={(e) => setRoadSegmentLabel(e.target.value)}
                    placeholder="VD: Tuyến đường Nguyễn Du (Đoạn từ ngã tư Đường N6 đến Đường N14)"
                    className="w-full px-3 py-1.5 rounded-md bg-white border border-sky-300 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                  <span className="hidden sm:block text-[11px] text-sky-700">
                    Hệ thống sẽ vẽ đường Polyline dọc theo đoạn đường bị ngập thay vì vẽ vòng tròn lan rộng.
                  </span>
                </div>
              )}

              <div
                className={`${
                  showAdvancedMobile ? 'grid' : 'hidden sm:grid'
                } sm:col-span-2 p-3 rounded-md bg-slate-50 border border-slate-200 grid-cols-1 sm:grid-cols-3 gap-3 text-xs`}
              >
                <div>
                  <span className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Vĩ độ (Latitude)
                  </span>
                  <input
                    type="number"
                    step="0.000001"
                    value={latitude}
                    onChange={(e) => setLatitude(Number(e.target.value))}
                    className="mt-1 w-full px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800"
                  />
                </div>
                <div>
                  <span className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    Kinh độ (Longitude)
                  </span>
                  <input
                    type="number"
                    step="0.000001"
                    value={longitude}
                    onChange={(e) => setLongitude(Number(e.target.value))}
                    className="mt-1 w-full px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800"
                  />
                </div>
                <div>
                  <span className="text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Thời gian ghi nhận
                  </span>
                  <div className="mt-1 px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 truncate">
                    {new Date(timestamp).toLocaleString('vi-VN')}
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mô tả hiện trạng *
                </label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-end">
                  <div className={`${showAdvancedMobile ? 'block' : 'hidden sm:block'} sm:col-span-7`}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hình ảnh hiện trường (Chụp từ điện thoại hoặc dán URL)
                    </label>
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setImageBase64(undefined);
                      }}
                      className="w-full px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs text-slate-700"
                    />
                  </div>
                  <div className="sm:col-span-5 flex items-center gap-2">
                    <label className="flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 sm:py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white transition">
                      <Camera className="w-4 h-4" />
                      <span>Chụp ảnh hiện trường</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    <label className="cursor-pointer inline-flex items-center justify-center gap-1 px-3 py-2.5 sm:py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 border border-slate-300 transition">
                      <span>Thư viện</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                {(imageBase64 || imageUrl) && (
                  <div className="flex items-center gap-3 p-2 rounded-md bg-slate-50 border border-slate-200">
                    <img
                      src={imageBase64 || imageUrl}
                      alt="Xem trước ảnh hiện trường"
                      className="w-16 h-12 rounded object-cover border border-slate-300 shrink-0"
                    />
                    <div className="text-[11px] text-slate-600 min-w-0">
                      <div className="font-semibold text-slate-800 truncate">
                        Ảnh đính kèm: {filename}
                      </div>
                      <div>
                        Sẵn sàng gửi kèm tọa độ GPS ({latitude.toFixed(5)},{' '}
                        {longitude.toFixed(5)})
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Cảnh báo Phát hiện Phản ánh Trùng lặp trong bán kính 120m */}
            {nearbyDuplicate && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-300 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    Phát hiện sự cố tương tự cách vị trí này{' '}
                    {nearbyDuplicate.distanceMeters}m (Tránh gửi trùng lặp)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[11px]">
                    {nearbyDuplicate.item.incidentCode} •{' '}
                    {nearbyDuplicate.item.upvoteCount || 1} người đã xác nhận
                  </span>
                </div>
                <div className="text-slate-700">
                  <strong>{nearbyDuplicate.item.title}</strong> —{' '}
                  <span className="text-slate-600">
                    {nearbyDuplicate.item.address},{' '}
                    {nearbyDuplicate.item.district}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleUpvoteDuplicate(nearbyDuplicate.item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold transition"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Xác nhận bổ sung (+1 Upvote khẩn cấp)
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectIncident(nearbyDuplicate.item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-medium transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Xem hồ sơ gốc
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleRunAiPreview}
                disabled={analyzingAi}
                className="px-4 py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold transition"
              >
                {analyzingAi
                  ? 'Đang kiểm tra ảnh...'
                  : 'Kiểm tra & Phân loại ảnh'}
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Đang gửi...' : 'Gửi phản ánh mới'}
              </button>
            </div>
          </form>
        </div>

        {/* Cột Phải: Tìm kiếm vị trí trên bản đồ (Thu gọn mặc định trên mobile) & Kết quả kiểm tra ảnh */}
        <div className="xl:col-span-5 space-y-3 sm:space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 sm:p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">
                <span className="sm:hidden">Vị trí bản đồ ({latitude.toFixed(4)}, {longitude.toFixed(4)})</span>
                <span className="hidden sm:inline">Chọn vị trí trên bản đồ (Nhấp vào điểm bất kỳ để tự lấy địa chỉ)</span>
              </span>
              <button
                type="button"
                onClick={() => setShowMapPickerMobile((v) => !v)}
                className="xl:hidden px-2.5 py-1 rounded-md bg-slate-100 text-blue-700 font-semibold border border-slate-200 shrink-0"
              >
                {showMapPickerMobile ? 'Ẩn bản đồ ▲' : 'Chấm bản đồ ▾'}
              </button>
            </div>

            <div className={`${showMapPickerMobile ? 'block' : 'hidden xl:block'} space-y-2.5`}>

            <form
              onSubmit={handleSearchLocation}
              className="relative flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mapSearchQuery}
                  onChange={(e) => {
                    setMapSearchQuery(e.target.value);
                    if (!e.target.value.trim()) setMapSearchResults([]);
                  }}
                  placeholder="Tìm kiếm địa chỉ, đường phố, tỉnh thành bất kỳ..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-slate-50 border border-slate-300 text-xs text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                Tìm
              </button>

              {mapSearchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100">
                  {mapSearchResults.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setLatitude(item.lat);
                        setLongitude(item.lng);
                        setAddress(item.address);
                        setWard(item.ward);
                        setDistrict(item.district);
                        setFocusCenter({
                          lat: item.lat,
                          lng: item.lng,
                          zoom: 16,
                        });
                        setMapSearchResults([]);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 text-xs text-slate-700 block"
                    >
                      <div className="font-medium text-slate-900 truncate">
                        {item.address} ({item.district})
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.displayName}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </form>

            <UrbanHeatmapMap
              points={heatmapPoints}
              riskWarnings={riskWarnings}
              heightClass="h-[320px]"
              focusCenter={focusCenter}
              interactivePicker={{
                latitude,
                longitude,
                placeName: selectedPlaceName,
                addressLabel: address,
                districtLabel: district,
                onChangeCoords: (lat, lng) => {
                  handlePickMapCoordinates(lat, lng);
                },
              }}
            />

            {/* Thông tin địa điểm / tòa nhà vừa bấm trên bản đồ & các POI lân cận */}
            <div className="p-3 rounded-md bg-blue-50/70 border border-blue-200 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                    {resolvingAddress
                      ? 'Đang nhận diện địa điểm tại vị trí bấm...'
                      : selectedPlaceCategory}
                  </span>
                  <div className="font-bold text-slate-900 text-sm mt-0.5">
                    {selectedPlaceName || address}
                  </div>
                  <div className="text-slate-600 mt-0.5">
                    {address} • <span className="font-semibold">{district}</span>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-slate-500 shrink-0">
                  {latitude.toFixed(5)}, {longitude.toFixed(5)}
                </span>
              </div>

              {nearbyPois.length > 0 && (
                <div className="pt-1.5 border-t border-blue-200/70">
                  <span className="text-[11px] text-slate-500 block mb-1">
                    Địa điểm / công trình tại khu vực vừa bấm (chọn nhanh):
                  </span>
                  <div className="flex sm:flex-wrap overflow-x-auto pb-1 sm:pb-0 gap-1.5">
                    {nearbyPois.map((poi, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedPlaceName(poi.name);
                          setSelectedPlaceCategory(poi.categoryLabel);
                          setLatitude(poi.lat);
                          setLongitude(poi.lng);
                          const fullAddr = [
                            poi.name,
                            poi.streetAddress,
                            poi.ward || ward,
                          ]
                            .filter(Boolean)
                            .join(', ');
                          setAddress(fullAddr);
                          if (poi.district) setDistrict(poi.district);
                        }}
                        className={`px-2 py-1 rounded text-[11px] font-medium border transition shrink-0 ${
                          selectedPlaceName === poi.name
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-blue-50'
                        }`}
                      >
                        {poi.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            </div>
          </div>

          <div
            className={`${
              aiResult ? 'block' : 'hidden md:block'
            } bg-white border border-slate-200 rounded-lg p-4 sm:p-5 shadow-sm space-y-3`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-semibold text-slate-800">
                Kết quả nhận diện & Kiểm duyệt hình ảnh
              </span>
              {aiResult && (
                <span className="text-xs text-slate-500">
                  {aiResult.processing_time_ms} ms
                </span>
              )}
            </div>

            {aiResult ? (
              <div className="space-y-3 text-xs">
                <div
                  className={`p-3 rounded-md border ${
                    aiResult.is_spam
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-blue-50/60 border-blue-200 text-slate-800'
                  }`}
                >
                  <div className="font-semibold text-sm mb-1 flex items-center justify-between">
                    <span>
                      {aiResult.is_spam
                        ? 'Hình ảnh không hợp lệ (Spam)'
                        : aiResult.predicted_category_name}
                    </span>
                    <span className="text-xs font-medium">
                      Độ tin cậy: {aiResult.confidence}%
                    </span>
                  </div>
                  <p className="text-slate-600">{aiResult.analysis_note}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">
                      Mức độ ưu tiên
                    </span>
                    <strong className="text-slate-800">
                      {PRIORITY_TEXT[aiResult.priority] || aiResult.priority}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">
                      Trạng thái ảnh
                    </span>
                    <strong
                      className={
                        aiResult.is_spam ? 'text-red-600' : 'text-green-700'
                      }
                    >
                      {aiResult.is_spam ? 'Không hợp lệ' : 'Hợp lệ'}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-slate-50 border border-slate-200">
                    <span className="text-[11px] text-slate-500 block">
                      Thời hạn xử lý
                    </span>
                    <strong className="text-slate-800">
                      {aiResult.sla_hours} giờ
                    </strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Hệ thống sẽ tự động phân loại danh mục sự cố, đánh giá mức độ nghiêm trọng và lọc bỏ hình ảnh không hợp lệ khi gửi báo cáo.
              </div>
            )}
          </div>
        </div>
      </div>

      <SmartDataTable
        title="Danh sách phản ánh sự cố"
        subtitle="Theo dõi trạng thái tiếp nhận và khắc phục sự cố hạ tầng"
        data={displayedIncidents}
        columns={columns}
        rowKey={(r) => r.id}
        searchPredicate={(r, kw) =>
          r.incidentCode.toLowerCase().includes(kw) ||
          r.title.toLowerCase().includes(kw) ||
          r.address.toLowerCase().includes(kw) ||
          r.district.toLowerCase().includes(kw) ||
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
                  : 'Đã gửi';
          const stCls =
            r.status === 'RESOLVED'
              ? 'bg-green-50 text-green-700 border-green-200'
              : r.status === 'IN_PROGRESS'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : r.status === 'REJECTED'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200';
          return (
            <div className="flex items-start gap-2.5">
              <img
                src={r.primaryImageUrl || '/images/pothole_road.jpg'}
                alt={r.title}
                className="w-12 h-12 rounded-md object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-mono font-bold text-blue-700 truncate">
                    {r.incidentCode}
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
                  {r.address}
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] text-slate-400">
                    {r.categoryName} •{' '}
                    {new Date(r.reportedTimestamp).toLocaleDateString('vi-VN')}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600">
                    Chi tiết &rsaquo;
                  </span>
                </div>
              </div>
            </div>
          );
        }}
        headerActions={
          <button
            type="button"
            onClick={() => setOnlyMyReports((v) => !v)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition ${
              onlyMyReports
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {onlyMyReports
              ? 'Đang xem: Phản ánh của tôi'
              : 'Chỉ xem phản ánh của tôi'}
          </button>
        }
      />
    </div>
  );
};
