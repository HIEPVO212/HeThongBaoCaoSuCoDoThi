/**
 * Danh mục Tỉnh/Thành phố, Quận/Huyện Việt Nam và Dịch vụ Bản đồ (Geocoding & Instant Viewport POI Cache)
 * Hỗ trợ hiển thị TỨC THÌ (0ms) tên địa điểm / tòa nhà / siêu thị / trường đại học khi bấm vào bản đồ
 */

export interface DistrictLocation {
  name: string;
  lat: number;
  lng: number;
  zoom: number;
}

export interface ProvinceLocation {
  code: string;
  name: string;
  lat: number;
  lng: number;
  zoom: number;
  districts: DistrictLocation[];
}

export interface NearbyPoiItem {
  name: string;
  categoryLabel: string;
  streetAddress: string;
  ward?: string;
  district?: string;
  lat: number;
  lng: number;
  distanceMeters: number;
}

export interface ReverseGeocodeResult {
  placeName: string;
  categoryLabel: string;
  streetAddress: string;
  address: string;
  ward: string;
  district: string;
  city: string;
  provinceCode?: string;
  nearbyPois: NearbyPoiItem[];
}

export const VIETNAM_PROVINCES: ProvinceLocation[] = [
  {
    code: 'DNA',
    name: 'Phường Trấn Biên - Đồng Nai',
    lat: 10.9572,
    lng: 106.8105,
    zoom: 16,
    districts: [
      {
        name: 'KV Văn Miếu Trấn Biên - Bửu Long',
        lat: 10.9585,
        lng: 106.8085,
        zoom: 16,
      },
      {
        name: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
        lat: 10.9561,
        lng: 106.8135,
        zoom: 16,
      },
      {
        name: 'KV Đường Cách Mạng Tháng 8 - Hòa Bình',
        lat: 10.9478,
        lng: 106.8152,
        zoom: 16,
      },
      {
        name: 'KV Đường Hà Huy Giáp - Thanh Bình',
        lat: 10.9462,
        lng: 106.8195,
        zoom: 16,
      },
      {
        name: 'KV Đường Võ Thị Sáu - Trung Dũng',
        lat: 10.9495,
        lng: 106.8265,
        zoom: 16,
      },
      {
        name: 'KV Cầu Hóa An - Đặng Văn Trơn',
        lat: 10.9418,
        lng: 106.8135,
        zoom: 16,
      },
    ],
  },
];

interface CachedPoiEntry {
  name: string;
  categoryLabel: string;
  streetAddress: string;
  ward: string;
  district: string;
  city: string;
  provinceCode: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  priorityBonus: number;
}

// Danh mục địa danh / trường đại học / chợ / tuyến đường tại Khu vực Phường Trấn Biên - Đồng Nai phản hồi 0ms tức thì
const KNOWN_VN_LANDMARKS: CachedPoiEntry[] = [
  {
    name: 'Văn Miếu Trấn Biên',
    categoryLabel: 'Di tích lịch sử / Địa danh văn hóa',
    streetAddress: 'Đường Văn Miếu, Khu phố Bửu Long',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.96165,
    lng: 106.80912,
    radiusMeters: 150,
    priorityBonus: 85,
  },
  {
    name: 'Trường Đại học Lạc Hồng (Cơ sở 1)',
    categoryLabel: 'Trường Đại học',
    streetAddress: 'Số 10 Đường Huỳnh Văn Nghệ',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.95885,
    lng: 106.80745,
    radiusMeters: 135,
    priorityBonus: 85,
  },
  {
    name: 'Khu du lịch Bửu Long',
    categoryLabel: 'Khu du lịch / Danh thắng',
    streetAddress: 'Đường Huỳnh Văn Nghệ, Khu phố 4',
    ward: 'Phường Trấn Biên',
    district: 'KV Văn Miếu Trấn Biên - Bửu Long',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.96245,
    lng: 106.80415,
    radiusMeters: 160,
    priorityBonus: 85,
  },
  {
    name: 'Bến xe Biên Hòa',
    categoryLabel: 'Bến xe / Đầu mối giao thông',
    streetAddress: 'Số 04 Đường Nguyễn Ái Quốc',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Nguyễn Ái Quốc - Quang Vinh',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.95518,
    lng: 106.81482,
    radiusMeters: 130,
    priorityBonus: 80,
  },
  {
    name: 'Công viên Biên Hùng',
    categoryLabel: 'Công viên trung tâm',
    streetAddress: 'Đường 30 Tháng 4 - Hà Huy Giáp',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Hà Huy Giáp - Thanh Bình',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.94925,
    lng: 106.81955,
    radiusMeters: 140,
    priorityBonus: 80,
  },
  {
    name: 'Chợ Biên Hòa',
    categoryLabel: 'Chợ trung tâm / Thương mại',
    streetAddress: 'Đường Nguyễn Văn Trị - Cách Mạng Tháng 8',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Cách Mạng Tháng 8 - Hòa Bình',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.94612,
    lng: 106.81425,
    radiusMeters: 135,
    priorityBonus: 85,
  },
  {
    name: 'Quảng trường Tỉnh Đồng Nai',
    categoryLabel: 'Quảng trường / Cơ quan hành chính',
    streetAddress: 'Đường Nguyễn Ái Quốc - Võ Thị Sáu',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Võ Thị Sáu - Trung Dũng',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.95012,
    lng: 106.82645,
    radiusMeters: 150,
    priorityBonus: 85,
  },
  {
    name: 'Trường THPT Ngô Quyền',
    categoryLabel: 'Trường học / Cơ sở giáo dục',
    streetAddress: 'Số 61 Đường Nguyễn Ái Quốc',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Võ Thị Sáu - Trung Dũng',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.94985,
    lng: 106.82215,
    radiusMeters: 120,
    priorityBonus: 80,
  },
  {
    name: 'Ga Biên Hòa',
    categoryLabel: 'Nhà ga đường sắt',
    streetAddress: 'Đường Hưng Đạo Vương',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Võ Thị Sáu - Trung Dũng',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.95145,
    lng: 106.82112,
    radiusMeters: 130,
    priorityBonus: 80,
  },
  {
    name: 'Siêu thị Co.opmart Biên Hòa',
    categoryLabel: 'Siêu thị / Trung tâm thương mại',
    streetAddress: 'Số 121 Đường Phạm Văn Thuận - Võ Thị Sáu',
    ward: 'Phường Trấn Biên',
    district: 'KV Đường Võ Thị Sáu - Trung Dũng',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.95225,
    lng: 106.82452,
    radiusMeters: 130,
    priorityBonus: 80,
  },
  {
    name: 'Cầu Hóa An (Nút giao Nguyễn Ái Quốc - Huỳnh Văn Nghệ)',
    categoryLabel: 'Cầu đường bộ / Nút giao thông',
    streetAddress: 'Nút giao Cầu Hóa An - Nguyễn Ái Quốc',
    ward: 'Phường Trấn Biên',
    district: 'KV Cầu Hóa An - Đặng Văn Trơn',
    city: 'Tỉnh Đồng Nai',
    provinceCode: 'DNA',
    lat: 10.94215,
    lng: 106.81245,
    radiusMeters: 140,
    priorityBonus: 80,
  },
];

/**
 * Danh sách các đoạn tuyến đường thực tế tại Phường Trấn Biên (bám sát tim đường trên bản đồ Google Maps / OSM)
 */
const REAL_ROAD_CORRIDORS: Array<{
  keywords: string[];
  centerLat: number;
  centerLng: number;
  roadSegmentLabel: string;
  routeCoordinates: Array<[number, number]>;
}> = [
  {
    keywords: ['nguyễn du', 'lam kiều', 'poseidon', 'chú 8', 'n6', 'n14'],
    centerLat: 10.95877,
    centerLng: 106.80946,
    roadSegmentLabel:
      'Tuyến đường Nguyễn Du (Đoạn từ ngã tư Đường N6 qua N8, N10, N12 đến Đường N14 — dài 260m)',
    routeCoordinates: [
      [10.95737, 106.80951],
      [10.95805, 106.80948],
      [10.95877, 106.80946],
      [10.95955, 106.80943],
      [10.9604, 106.80939],
    ],
  },
  {
    keywords: ['n12', 'd2', 'd4', 'mỹ thuật'],
    centerLat: 10.95955,
    centerLng: 106.80698,
    roadSegmentLabel:
      'Tuyến Đường N12 (Đoạn từ giao lộ Đường D4 qua Đường D3, Đường D2 đến Đường Nguyễn Du — dài 280m)',
    routeCoordinates: [
      [10.95955, 106.80552],
      [10.95955, 106.80625],
      [10.95955, 106.80698],
      [10.95955, 106.8082],
      [10.95955, 106.80943],
    ],
  },
  {
    keywords: ['d2', 'n8', 'n10'],
    centerLat: 10.95805,
    centerLng: 106.80698,
    roadSegmentLabel:
      'Tuyến Đường D2 (Đoạn từ giao lộ Đường N4 qua N6, N8, N10 đến Đường N12 — dài 250m)',
    routeCoordinates: [
      [10.9566, 106.80698],
      [10.95737, 106.80698],
      [10.95805, 106.80698],
      [10.95877, 106.80698],
      [10.95955, 106.80698],
    ],
  },
  {
    keywords: ['d3', 'song ngữ', 'lạc hồng'],
    centerLat: 10.95737,
    centerLng: 106.80625,
    roadSegmentLabel:
      'Tuyến Đường D3 (Đoạn từ Đường N4 cạnh Trường Song Ngữ Lạc Hồng đến Đường N12 — dài 250m)',
    routeCoordinates: [
      [10.9566, 106.80625],
      [10.95737, 106.80625],
      [10.95805, 106.80625],
      [10.95877, 106.80625],
      [10.95955, 106.80625],
    ],
  },
  {
    keywords: ['nguyễn ái quốc', 'ql1k', 'mm mega', 'quang vinh', 'bến xe'],
    centerLat: 10.95538,
    centerLng: 106.8135,
    roadSegmentLabel:
      'Tuyến đường Nguyễn Ái Quốc - QL1K (Đoạn qua nút giao Huỳnh Văn Nghệ - MM Mega Market Biên Hòa — dài 240m)',
    routeCoordinates: [
      [10.95542, 106.8121],
      [10.9554, 106.8128],
      [10.95538, 106.8135],
      [10.95535, 106.8143],
      [10.95532, 106.8151],
    ],
  },
];

/**
 * Tự động tạo tọa độ đoạn đường (Polyline bám sát tim đường thực tế) khi sự cố là Ngập nước (FLOODING)
 */
export function buildFloodRoadSegment(
  lat: number,
  lng: number,
  address: string,
): {
  roadSegmentLabel: string;
  routeCoordinates: Array<[number, number]>;
} {
  const lower = (address || '').toLowerCase();

  // 1. Ưu tiên khớp theo tên tuyến đường thực tế
  for (const corridor of REAL_ROAD_CORRIDORS) {
    if (corridor.keywords.some((kw) => lower.includes(kw))) {
      return {
        roadSegmentLabel: corridor.roadSegmentLabel,
        routeCoordinates: corridor.routeCoordinates,
      };
    }
  }

  // 2. Nếu tọa độ nằm gần một trong các trục đường chính (< 250m), bám vào tim đường đó
  let closestCorridor = REAL_ROAD_CORRIDORS[0];
  let minDistance = Infinity;
  for (const corridor of REAL_ROAD_CORRIDORS) {
    const d =
      Math.abs(lat - corridor.centerLat) + Math.abs(lng - corridor.centerLng);
    if (d < minDistance) {
      minDistance = d;
      closestCorridor = corridor;
    }
  }
  if (minDistance <= 0.0035) {
    return {
      roadSegmentLabel: closestCorridor.roadSegmentLabel,
      routeCoordinates: closestCorridor.routeCoordinates,
    };
  }

  // 3. Mặc định bám dọc theo trục đường ngang Đông - Tây tại đúng vĩ độ đã chọn (không vẽ chéo cắt qua nhà dân)
  return {
    roadSegmentLabel: `Đoạn ngập dọc theo tuyến ${address || 'đường nội bộ Phường Trấn Biên'} (dài 180m)`,
    routeCoordinates: [
      [Number(lat.toFixed(6)), Number((lng - 0.00085).toFixed(6))],
      [Number(lat.toFixed(6)), Number(lng.toFixed(6))],
      [Number(lat.toFixed(6)), Number((lng + 0.00085).toFixed(6))],
    ],
  };
}

/**
 * Truy vấn hình học tim đường thực tế (way["highway"]) từ bản đồ OpenStreetMap tại vị trí bất kỳ
 * để đường ngập luôn uốn theo đúng mặt đường thật trên bản đồ
 */
export async function fetchRealRoadGeometryAtCoords(
  lat: number,
  lng: number,
  fallbackAddress: string,
): Promise<{
  roadSegmentLabel: string;
  routeCoordinates: Array<[number, number]>;
}> {
  // Ưu tiên trả về ngay 0ms nếu khớp các trục đường đã hiệu chỉnh tại Phường Trấn Biên
  const lower = (fallbackAddress || '').toLowerCase();
  const matchedCorridor = REAL_ROAD_CORRIDORS.find(
    (c) =>
      c.keywords.some((kw) => lower.includes(kw)) ||
      Math.abs(lat - c.centerLat) + Math.abs(lng - c.centerLng) <= 0.0035,
  );
  if (matchedCorridor) {
    return {
      roadSegmentLabel: matchedCorridor.roadSegmentLabel,
      routeCoordinates: matchedCorridor.routeCoordinates,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 800);
  try {
    const query = `[out:json][timeout:1];way(around:45,${lat},${lng})["highway"];out geom;`;
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const data = await res.json();
      const ways = data?.elements || [];
      // Ưu tiên đường có tên (name) và có từ 2 điểm geometry trở lên
      const bestWay =
        ways.find(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (w: any) =>
            w.tags?.name &&
            Array.isArray(w.geometry) &&
            w.geometry.length >= 2,
        ) ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ways.find((w: any) => Array.isArray(w.geometry) && w.geometry.length >= 2);

      if (bestWay && Array.isArray(bestWay.geometry)) {
        const geom: Array<{ lat: number; lon: number }> = bestWay.geometry;
        let closestIdx = 0;
        let bestDist = Infinity;
        geom.forEach((pt, idx) => {
          const d = Math.hypot(pt.lat - lat, pt.lon - lng);
          if (d < bestDist) {
            bestDist = d;
            closestIdx = idx;
          }
        });

        const startIdx = Math.max(0, closestIdx - 3);
        const endIdx = Math.min(geom.length - 1, closestIdx + 3);
        const sliced = geom
          .slice(startIdx, endIdx + 1)
          .map((pt): [number, number] => [
            Number(pt.lat.toFixed(6)),
            Number(pt.lon.toFixed(6)),
          ]);

        if (sliced.length >= 2) {
          const roadName =
            bestWay.tags?.name || fallbackAddress || 'Tuyến đường nội bộ';
          return {
            roadSegmentLabel: `Tuyến ${roadName} (Đoạn ngập bám theo mặt đường thực tế)`,
            routeCoordinates: sliced,
          };
        }
      }
    }
  } catch {
    // Sử dụng dữ liệu tuyến đường chuẩn đã hiệu chỉnh nếu mạng chậm
  } finally {
    clearTimeout(timeoutId);
  }
  return buildFloodRoadSegment(lat, lng, fallbackAddress);
}

// Bộ nhớ đệm các địa điểm (POIs) trong khung nhìn bản đồ hiện tại để bấm tới đâu hiện ngay lập tức (0ms)
const viewportPoiCache: CachedPoiEntry[] = [...KNOWN_VN_LANDMARKS];
const seenPoiKeys = new Set<string>(
  KNOWN_VN_LANDMARKS.map((p) => `${p.name.toLowerCase()}_${p.lat.toFixed(3)}`),
);

export function getAllDistricts(): DistrictLocation[] {
  const list: DistrictLocation[] = [];
  VIETNAM_PROVINCES.forEach((p) => {
    p.districts.forEach((d) => list.push(d));
  });
  return list;
}

function calcDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function isWardLevelName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (
    normalized.startsWith('phường ') ||
    normalized.startsWith('xã ') ||
    normalized.startsWith('thị trấn ') ||
    normalized.startsWith('khu phố ') ||
    normalized.startsWith('ấp ')
  );
}

function findNearestProvinceAndDistrict(
  lat: number,
  lng: number,
): { province: ProvinceLocation; district: DistrictLocation } {
  let bestProvince = VIETNAM_PROVINCES[0];
  let bestDistrict = VIETNAM_PROVINCES[0].districts[0];
  let minDistance = Number.MAX_SAFE_INTEGER;

  for (const prov of VIETNAM_PROVINCES) {
    for (const dist of prov.districts) {
      const d = calcDistanceMeters(lat, lng, dist.lat, dist.lng);
      if (d < minDistance) {
        minDistance = d;
        bestProvince = prov;
        bestDistrict = dist;
      }
    }
  }
  return { province: bestProvince, district: bestDistrict };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolvePoiCategoryLabel(tags: Record<string, any>): string {
  const amenity = String(tags.amenity || '').toLowerCase();
  const building = String(tags.building || '').toLowerCase();
  const shop = String(tags.shop || '').toLowerCase();
  const tourism = String(tags.tourism || '').toLowerCase();

  if (
    shop === 'supermarket' ||
    shop === 'mall' ||
    shop === 'wholesale' ||
    shop === 'department_store' ||
    building === 'retail' ||
    building === 'supermarket'
  )
    return 'Siêu thị / Trung tâm thương mại';
  if (amenity === 'university' || amenity === 'college' || building === 'university')
    return 'Trường Đại học / Cao đẳng';
  if (amenity === 'school' || amenity === 'kindergarten' || building === 'school')
    return 'Trường học / Cơ sở giáo dục';
  if (amenity === 'hospital' || amenity === 'clinic' || amenity === 'pharmacy')
    return 'Bệnh viện / Cơ sở y tế';
  if (amenity === 'place_of_worship') return 'Công trình tôn giáo / Địa danh';
  if (building === 'apartments' || building === 'residential')
    return 'Khu căn hộ / Chung cư';
  if (amenity === 'restaurant' || amenity === 'cafe' || amenity === 'fast_food')
    return 'Nhà hàng / Quán ăn';
  if (amenity === 'marketplace') return 'Chợ / Thương mại';
  if (amenity === 'townhall' || amenity === 'police' || tags.office)
    return 'Cơ quan / Văn phòng';
  if (tourism === 'hotel' || building === 'hotel') return 'Khách sạn / Lưu trú';
  if (amenity === 'bank') return 'Ngân hàng / Giao dịch';
  if (building && building !== 'yes') return 'Tòa nhà / Công trình';
  if (shop) return 'Cửa hàng / Dịch vụ';
  return 'Địa điểm / Công trình';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function scorePoiImportanceBonus(tags: Record<string, any>, name: string): number {
  const lowerName = name.toLowerCase();
  const amenity = String(tags.amenity || '').toLowerCase();
  const building = String(tags.building || '').toLowerCase();
  const shop = String(tags.shop || '').toLowerCase();

  // Tránh việc cây ATM / trụ rút tiền (Techcombank, Vietcombank...) nằm trong siêu thị đè lên tên Siêu thị/Tòa nhà
  if (amenity === 'atm' || amenity === 'vending_machine' || amenity === 'parking') {
    return -80;
  }
  if (
    shop === 'supermarket' ||
    shop === 'mall' ||
    shop === 'wholesale' ||
    shop === 'department_store' ||
    lowerName.includes('mega market') ||
    lowerName.includes('vincom') ||
    lowerName.includes('aeon') ||
    lowerName.includes('lotte') ||
    lowerName.includes('co.op') ||
    lowerName.includes('estella')
  ) {
    return 75;
  }
  if (
    amenity === 'university' ||
    amenity === 'college' ||
    amenity === 'hospital' ||
    amenity === 'school' ||
    amenity === 'place_of_worship' ||
    building === 'university' ||
    building === 'apartments' ||
    lowerName.includes('đại học') ||
    lowerName.includes('bệnh viện') ||
    lowerName.includes('chung cư') ||
    lowerName.includes('lumiere') ||
    lowerName.includes('imperia')
  ) {
    return 70;
  }
  if (amenity === 'restaurant' || amenity === 'cafe' || tags.office) {
    return 30;
  }
  if (amenity === 'bank') {
    return -15;
  }
  return 20;
}

/**
 * Tải ngầm trước (Pre-fetch) toàn bộ địa điểm/tòa nhà/siêu thị/trường học trong vùng bản đồ đang nhìn thấy
 * Giúp khi người dùng bấm vào bất kỳ điểm nào trên màn hình là hiện tên địa điểm NGAY LẬP TỨC (0ms)
 */
export async function prefetchPoisInBounds(
  south: number,
  west: number,
  north: number,
  east: number,
): Promise<void> {
  if (Math.abs(north - south) > 0.08 || Math.abs(east - west) > 0.08) {
    return;
  }
  try {
    const query = `[out:json][timeout:4];(node(${south},${west},${north},${east})["name"]["amenity"!="atm"]["amenity"!="bench"]["amenity"!="waste_basket"]["amenity"!="parking"]["amenity"!="motorcycle_parking"]["amenity"!="toilets"]["highway"!="bus_stop"];way(${south},${west},${north},${east})["name"]["highway"!~".*"];);out center tags 80;`;
    const res = await fetch(
      `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
    );
    if (!res.ok) return;
    const data = await res.json();
    const elements = Array.isArray(data.elements) ? data.elements : [];

    for (const el of elements) {
      const tags = el.tags || {};
      const name = String(tags['name:vi'] || tags.name || '').trim();
      if (!name) continue;
      const amenity = String(tags.amenity || '').toLowerCase();
      if (amenity === 'atm' || amenity === 'vending_machine') continue;

      const elLat = Number(el.lat ?? el.center?.lat);
      const elLng = Number(el.lon ?? el.center?.lon);
      if (!elLat || !elLng) continue;

      const key = `${name.toLowerCase()}_${elLat.toFixed(3)}`;
      if (seenPoiKeys.has(key)) continue;
      seenPoiKeys.add(key);

      const nearest = findNearestProvinceAndDistrict(elLat, elLng);
      const bonus = scorePoiImportanceBonus(tags, name);
      const street = [tags['addr:housenumber'], tags['addr:street']]
        .filter(Boolean)
        .join(' ');

      viewportPoiCache.push({
        name,
        categoryLabel: resolvePoiCategoryLabel(tags),
        streetAddress: street,
        ward: tags['addr:suburb'] || tags['addr:quarter'] || '',
        district: tags['addr:district'] || nearest.district.name,
        city: nearest.province.name,
        provinceCode: nearest.province.code,
        lat: Number(elLat.toFixed(6)),
        lng: Number(elLng.toFixed(6)),
        radiusMeters: bonus >= 70 ? 120 : 75,
        priorityBonus: bonus,
      });
    }
  } catch {
    // Bỏ qua lỗi mạng khi tải ngầm
  }
}

/**
 * Tra cứu TỨC THÌ (0ms, đồng bộ) địa điểm ngay tại tọa độ vừa bấm từ bộ nhớ đệm
 * Không cần hiện bước chờ "Đang nhận diện địa điểm..."
 */
export function getInstantPlaceAtCoords(
  lat: number,
  lng: number,
): ReverseGeocodeResult {
  const nearest = findNearestProvinceAndDistrict(lat, lng);

  const candidates = viewportPoiCache
    .map((poi) => {
      const dist = calcDistanceMeters(lat, lng, poi.lat, poi.lng);
      return {
        poi,
        dist,
        effectiveScore: dist - poi.priorityBonus * 0.65,
      };
    })
    .filter((item) => item.dist <= item.poi.radiusMeters)
    .sort((a, b) => a.effectiveScore - b.effectiveScore);

  const nearbyPois: NearbyPoiItem[] = candidates.slice(0, 5).map((c) => ({
    name: c.poi.name,
    categoryLabel: c.poi.categoryLabel,
    streetAddress: c.poi.streetAddress,
    ward: c.poi.ward,
    district: c.poi.district,
    lat: c.poi.lat,
    lng: c.poi.lng,
    distanceMeters: c.dist,
  }));

  if (candidates.length > 0) {
    const best = candidates[0].poi;
    const addrParts = [best.name, best.streetAddress, best.ward].filter(Boolean);
    return {
      placeName: best.name,
      categoryLabel: best.categoryLabel,
      streetAddress: best.streetAddress || best.name,
      address: addrParts.join(', '),
      ward: best.ward || 'Khu vực trung tâm',
      district: best.district || nearest.district.name,
      city: best.city || nearest.province.name,
      provinceCode: best.provinceCode || nearest.province.code,
      nearbyPois,
    };
  }

  return {
    placeName: nearest.district.name,
    categoryLabel: 'Vị trí trên bản đồ',
    streetAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    address: `${nearest.district.name}, ${nearest.province.name}`,
    ward: '',
    district: nearest.district.name,
    city: nearest.province.name,
    provinceCode: nearest.province.code,
    nearbyPois: [],
  };
}

/**
 * Tìm kiếm tọa độ địa điểm thực tế bất kỳ tại Việt Nam qua OpenStreetMap Nominatim
 */
export async function searchPlaceOnMap(query: string): Promise<
  Array<{
    displayName: string;
    placeName: string;
    lat: number;
    lng: number;
    district: string;
    ward: string;
    address: string;
  }>
> {
  if (!query.trim()) return [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&namedetails=1&countrycodes=vn&limit=5&q=${encodeURIComponent(
      query.trim(),
    )}`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': 'vi' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return data.map((item: any) => {
      const addr = item.address || {};
      const lat = Number(Number(item.lat).toFixed(6));
      const lng = Number(Number(item.lon).toFixed(6));
      const nearest = findNearestProvinceAndDistrict(lat, lng);

      const rawDistrictCandidate =
        addr.city_district || addr.district || addr.county || addr.town || '';
      const district =
        rawDistrictCandidate && !isWardLevelName(rawDistrictCandidate)
          ? rawDistrictCandidate
          : nearest.district.name;

      const ward =
        (isWardLevelName(rawDistrictCandidate) ? rawDistrictCandidate : '') ||
        addr.quarter ||
        addr.suburb ||
        addr.village ||
        addr.neighbourhood ||
        '';

      const poiName =
        item.name ||
        item.namedetails?.['name:vi'] ||
        addr.amenity ||
        addr.university ||
        addr.school ||
        addr.hospital ||
        addr.building ||
        String(item.display_name || '').split(',')[0].trim();

      const road = [addr.house_number, addr.road].filter(Boolean).join(' ');
      const fullShortAddress =
        poiName && road && !poiName.toLowerCase().includes(road.toLowerCase())
          ? `${poiName}, ${road}`
          : poiName || road;

      return {
        displayName: item.display_name as string,
        placeName: poiName,
        lat,
        lng,
        district,
        ward,
        address: ward ? `${fullShortAddress}, ${ward}` : fullShortAddress,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Nhận diện Tên địa điểm (Siêu thị, Trường đại học, Chung cư, Bệnh viện...) + Địa chỉ chính xác
 * Kết hợp bộ nhớ đệm 0ms + Nominatim đa tầng (zoom=16 cấp Tòa nhà/Siêu thị & zoom=18 cấp Đường phố) để không bị dính cây ATM (Techcombank)
 */
export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult> {
  const instantMatch = getInstantPlaceAtCoords(lat, lng);
  // Nếu đã khớp ngay với công trình/siêu thị/trường học trong bộ nhớ đệm (< 95m) thì trả về luôn!
  if (
    instantMatch.nearbyPois.length > 0 &&
    instantMatch.nearbyPois[0].distanceMeters <= 95
  ) {
    return instantMatch;
  }

  const nearest = findNearestProvinceAndDistrict(lat, lng);

  try {
    // Gọi song song zoom=16 (Cấp siêu thị/tòa nhà/khu đô thị lớn) và zoom=18 (Cấp địa chỉ đường/số nhà)
    const urlBuilding = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&namedetails=1&lat=${lat}&lon=${lng}`;
    const urlDetail = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&namedetails=1&lat=${lat}&lon=${lng}`;

    const [resBuilding, resDetail] = await Promise.all([
      fetch(urlBuilding, { headers: { 'Accept-Language': 'vi' } }).then((r) =>
        r.ok ? r.json() : null,
      ),
      fetch(urlDetail, { headers: { 'Accept-Language': 'vi' } }).then((r) =>
        r.ok ? r.json() : null,
      ),
    ]);

    // Nếu zoom=18 trả về cây ATM hoặc máy bán nước (type=atm/bank) nằm trong siêu thị, loại bỏ để lấy tên tòa nhà/siêu thị ở zoom=16
    const isDetailMinorAtmOrBooth =
      resDetail?.type === 'atm' ||
      resDetail?.type === 'vending_machine' ||
      resDetail?.type === 'parking' ||
      (resDetail?.type === 'bank' && resBuilding?.name && resBuilding.name !== resDetail.name);

    const primaryData = isDetailMinorAtmOrBooth
      ? resBuilding || resDetail
      : resDetail || resBuilding;
    const addr = primaryData?.address || resDetail?.address || {};

    const candidates = [
      addr.city_district,
      addr.district,
      addr.county,
      addr.town,
      addr.suburb,
      addr.quarter,
      addr.village,
    ].filter(Boolean) as string[];

    let ward = '';
    let district = '';

    for (const c of candidates) {
      if (isWardLevelName(c)) {
        if (!ward) ward = c;
      } else if (
        c.toLowerCase().startsWith('quận ') ||
        c.toLowerCase().startsWith('huyện ') ||
        c.toLowerCase().startsWith('thị xã ') ||
        c.toLowerCase().includes('thủ đức') ||
        c.toLowerCase().startsWith('tp.') ||
        c.toLowerCase().startsWith('thành phố ')
      ) {
        if (!district) district = c;
      }
    }

    if (!district) {
      district = nearest.district.name;
    }

    const buildingComplexName =
      resBuilding?.name ||
      resBuilding?.namedetails?.['name:vi'] ||
      addr.supermarket ||
      addr.mall ||
      addr.university ||
      addr.college ||
      addr.school ||
      addr.hospital ||
      addr.apartments ||
      addr.commercial ||
      '';

    const detailName = isDetailMinorAtmOrBooth
      ? ''
      : resDetail?.name ||
        resDetail?.namedetails?.['name:vi'] ||
        addr.amenity ||
        addr.shop ||
        addr.building ||
        addr.office ||
        addr.tourism ||
        '';

    const chosenPoiName =
      instantMatch.nearbyPois[0]?.name ||
      buildingComplexName ||
      detailName ||
      '';

    const road = [addr.house_number, addr.road].filter(Boolean).join(' ');
    const addressParts: string[] = [];

    if (chosenPoiName) {
      addressParts.push(chosenPoiName);
    }
    if (road && !chosenPoiName.toLowerCase().includes(road.toLowerCase())) {
      addressParts.push(road);
    }
    if (
      ward &&
      !addressParts.join(', ').toLowerCase().includes(ward.toLowerCase())
    ) {
      addressParts.push(ward);
    }

    const finalAddress =
      addressParts.length > 0
        ? addressParts.join(', ')
        : primaryData?.display_name
          ? String(primaryData.display_name).split(',').slice(0, 2).join(',').trim()
          : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

    const city = addr.city || addr.state || nearest.province.name;

    return {
      placeName: chosenPoiName || road || nearest.district.name,
      categoryLabel:
        instantMatch.nearbyPois[0]?.categoryLabel ||
        (buildingComplexName ? 'Tòa nhà / Khu phức hợp' : 'Địa điểm trên bản đồ'),
      streetAddress: road || finalAddress,
      address: finalAddress,
      ward: ward || 'Khu vực trung tâm',
      district,
      city,
      provinceCode: nearest.province.code,
      nearbyPois: instantMatch.nearbyPois,
    };
  } catch {
    return instantMatch;
  }
}
