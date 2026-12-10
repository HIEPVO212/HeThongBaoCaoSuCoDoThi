/**
 * Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  KeyRound,
  LogIn,
  LogOut,
  Map,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiClient, getAuthToken, setAuthToken } from './api/apiClient';
import { maskCitizenId } from './utils/piiSecurity';
import { IncidentDetailModal } from './components/IncidentDetailModal';
import { CitizenPortalView } from './pages/CitizenPortalView';
import { DashboardOverviewView } from './pages/DashboardOverviewView';
import { OperatorDashboardView } from './pages/OperatorDashboardView';
import { GisAnalyticsView } from './pages/GisAnalyticsView';
import { AdminSystemView } from './pages/AdminSystemView';
import {
  AuditLogItem,
  DashboardStatsResponse,
  HeatmapPoint,
  IncidentCategory,
  IncidentItem,
  IncidentPriority,
  IncidentStatus,
  RiskWarningItem,
  UserProfile,
} from './types/system.types';

type ActiveModuleTab =
  | 'DASHBOARD'
  | 'GIS_ANALYTICS'
  | 'OPERATOR'
  | 'CITIZEN'
  | 'ADMIN';

const QUICK_ACCOUNTS = [
  {
    label: 'Quản lý (Cấp trên)',
    email: 'admin@dothi.gov.vn',
    defaultTab: 'DASHBOARD' as ActiveModuleTab,
  },
  {
    label: 'Cán bộ xử lý',
    email: 'canbo@dothi.gov.vn',
    defaultTab: 'OPERATOR' as ActiveModuleTab,
  },
  {
    label: 'Người dân',
    email: 'nguoidan@gmail.com',
    defaultTab: 'CITIZEN' as ActiveModuleTab,
  },
];

const ROLE_DISPLAY: Record<string, string> = {
  ADMIN: 'Quản lý cấp trên (Admin)',
  OPERATOR: 'Cán bộ xử lý',
  CITIZEN: 'Người dân',
};

interface LiveAlertToast {
  id: string;
  kind: 'NEW_INCIDENT' | 'URGE_ORDER' | 'ESCALATION';
  title: string;
  subtitle: string;
  badge: string;
  incident: IncidentItem;
}

const DEFAULT_DOC_TITLE =
  'Hệ thống Báo cáo Sự cố Hạ tầng & Cảnh báo Rủi ro Đô thị';

function playAlertChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // Trình duyệt có thể chặn autoplay âm thanh trước khi người dùng tương tác
  }
}

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveModuleTab>('DASHBOARD');

  // Auth Screen States (Hỗ trợ Định danh CCCD 12 số & Xác thực mã OTP chống phản ánh quậy phá)
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [email, setEmail] = useState('admin@dothi.gov.vn');
  const [password, setPassword] = useState('123456');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCitizenId, setRegCitizenId] = useState('');
  const [regCccdFrontFile, setRegCccdFrontFile] = useState('');
  const [regOtpCode, setRegOtpCode] = useState('');
  const [otpSentInfo, setOtpSentInfo] = useState<{
    demoOtpCode: string;
    message: string;
  } | null>(null);
  const [regAgreedTerms, setRegAgreedTerms] = useState(true);
  const [regDistrict, setRegDistrict] = useState('Quận 1');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(false);

  // Application Data States
  const [categories, setCategories] = useState<IncidentCategory[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [heatmapPoints, setHeatmapPoints] = useState<HeatmapPoint[]>([]);
  const [riskWarnings, setRiskWarnings] = useState<RiskWarningItem[]>([]);
  const [dashboardStats, setDashboardStats] =
    useState<DashboardStatsResponse | null>(null);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [selectedIncident, setSelectedIncident] =
    useState<IncidentItem | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<LiveAlertToast[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const knownIncidentIdsRef = useRef<Set<number>>(new Set());
  const knownUrgeMapRef = useRef<Record<number, number>>({});
  const knownEscMapRef = useRef<Record<number, string>>({});
  const baselineReadyRef = useRef<boolean>(false);

  const systemNotifications = React.useMemo(() => {
    const items: Array<{
      id: string;
      type: 'CRITICAL' | 'RISK' | 'RESOLVED';
      title: string;
      subtitle: string;
      timeLabel: string;
      onClick: () => void;
    }> = [];

    if (currentUser?.role === 'CITIZEN') {
      // Người dân nhận thông báo tiếp nhận & phản hồi kết quả xử lý từ Cán bộ
      const myOrAreaIncidents = incidents
        .filter((i) => !i.isSpam && i.reporterId === currentUser.id)
        .slice(0, 4);

      for (const inc of myOrAreaIncidents) {
        if (inc.status === 'RESOLVED') {
          items.push({
            id: `cit-res-${inc.id}`,
            type: 'RESOLVED',
            title: `[Phản hồi kết quả] ${inc.incidentCode}: Đã khắc phục xong`,
            subtitle: `Cán bộ ${inc.assignedOperatorName || 'phụ trách'} phản hồi: "${inc.operatorNote || 'Đã xử lý xong tại hiện trường'}". Bấm xem ảnh Trước/Sau & đánh giá.`,
            timeLabel: 'Đã phản hồi',
            onClick: () => {
              setNotifOpen(false);
              setSelectedIncident(inc);
            },
          });
        } else if (
          inc.escalationStatus === 'ESCALATED_TO_HIGHER_AUTHORITY'
        ) {
          items.push({
            id: `cit-esc-${inc.id}`,
            type: 'RISK',
            title: `[Đã chuyển Cấp trên • ${inc.escalationDispatchCode || 'Liên thông'}] ${inc.incidentCode}`,
            subtitle: `Vượt tầm cấp Phường — Đã chuyển lên ${inc.escalationTargetAgency}. ${inc.operatorNote || ''}`,
            timeLabel: 'Chuyển cấp trên',
            onClick: () => {
              setNotifOpen(false);
              setSelectedIncident(inc);
            },
          });
        } else if (inc.status === 'IN_PROGRESS') {
          items.push({
            id: `cit-prog-${inc.id}`,
            type: 'RISK',
            title: `[Đang xử lý] ${inc.incidentCode}: ${inc.assignedOperatorName || 'Cán bộ'} đang khắc phục`,
            subtitle: `${inc.operatorNote || 'Đơn vị duy tu đã tiếp nhận và đang xử lý tại hiện trường.'}`,
            timeLabel: 'Đang thực hiện',
            onClick: () => {
              setNotifOpen(false);
              setSelectedIncident(inc);
            },
          });
        } else {
          items.push({
            id: `cit-pend-${inc.id}`,
            type: 'CRITICAL',
            title: `[Đã tiếp nhận] ${inc.incidentCode}: Giao tới ${inc.assignedOperatorName || 'Cán bộ trực'}`,
            subtitle: `${inc.title} • ${inc.address}`,
            timeLabel: 'Vừa gửi',
            onClick: () => {
              setNotifOpen(false);
              setSelectedIncident(inc);
            },
          });
        }
      }
      return items;
    }

    // Quản lý cấp trên: hiển thị Kiến nghị vượt thẩm quyền cần ký duyệt chuyển TP / Sở / Điện lực
    if (currentUser?.role === 'ADMIN') {
      const escRequests = incidents
        .filter(
          (i) =>
            !i.isSpam &&
            i.status !== 'RESOLVED' &&
            i.status !== 'REJECTED' &&
            i.escalationStatus === 'REQUESTED_BY_OPERATOR',
        )
        .slice(0, 3);
      for (const inc of escRequests) {
        items.push({
          id: `esc-req-${inc.id}`,
          type: 'CRITICAL',
          title: `[KIẾN NGHỊ VƯỢT THẨM QUYỀN] ${inc.incidentCode}: ${inc.title}`,
          subtitle: `CB ${inc.escalationRequestedByName} đề xuất chuyển lên ${inc.escalationTargetAgency}`,
          timeLabel: 'Chờ Lãnh đạo duyệt',
          onClick: () => {
            setNotifOpen(false);
            setSelectedIncident(inc);
          },
        });
      }
    }

    // Cán bộ & Quản lý cấp trên: ưu tiên hiển thị LỆNH ĐÔN ĐỐC TỪ CẤP TRÊN ở đầu tiên
    const urgedIncidentsForBell = [...incidents]
      .filter(
        (i) =>
          !i.isSpam &&
          i.status !== 'RESOLVED' &&
          i.status !== 'REJECTED' &&
          (i.urgeCount || 0) > 0 &&
          (currentUser?.role !== 'OPERATOR' ||
            i.assignedOperatorId === currentUser.id),
      )
      .sort((a, b) => {
        const aT = a.lastUrgedAt ? new Date(a.lastUrgedAt).getTime() : 0;
        const bT = b.lastUrgedAt ? new Date(b.lastUrgedAt).getTime() : 0;
        return bT - aT;
      })
      .slice(0, 3);

    for (const inc of urgedIncidentsForBell) {
      items.push({
        id: `urge-${inc.id}-${inc.urgeCount}`,
        type: 'CRITICAL',
        title: `[LỆNH ĐÔN ĐỐC Lần ${inc.urgeCount}] ${inc.incidentCode}: ${inc.title}`,
        subtitle: `${inc.lastUrgedByName || 'Quản lý cấp trên'} chỉ đạo tới ${inc.assignedOperatorName || 'Cán bộ'}: "${inc.lastUrgeNote || 'Xử lý ngay theo SLA'}"`,
        timeLabel: 'Đôn đốc khẩn',
        onClick: () => {
          setNotifOpen(false);
          setSelectedIncident(inc);
        },
      });
    }

    // Cán bộ & Quản lý cấp trên nhận thông báo trực quan hồ sơ mới từ người dân gửi lên (ưu tiên mới nhất & giao trực tiếp cho mình)
    const newlyPending = [...incidents]
      .filter((i) => !i.isSpam && i.status === 'PENDING')
      .sort((a, b) => {
        const aTime = new Date(a.reportedTimestamp).getTime() || a.id;
        const bTime = new Date(b.reportedTimestamp).getTime() || b.id;
        if (bTime !== aTime) return bTime - aTime;
        const aMine = a.assignedOperatorId === currentUser?.id ? 1 : 0;
        const bMine = b.assignedOperatorId === currentUser?.id ? 1 : 0;
        return bMine - aMine;
      })
      .slice(0, 4);
    for (const inc of newlyPending) {
      const isMine = inc.assignedOperatorId === currentUser?.id;
      items.push({
        id: `new-${inc.id}`,
        type: 'CRITICAL',
        title: `${isMine ? '[Giao cho bạn] ' : '[Hồ sơ mới từ Dân] '}${inc.incidentCode}: ${inc.title}`,
        subtitle: `Người báo: ${inc.reporterName} • Tiếp nhận: ${inc.assignedOperatorName || 'Chờ nhận'} • ${inc.address}`,
        timeLabel: isMine ? 'Nhận trực tiếp' : 'Cần tiếp nhận ngay',
        onClick: () => {
          setNotifOpen(false);
          setSelectedIncident(inc);
        },
      });
    }

    for (const z of riskWarnings.slice(0, 2)) {
      items.push({
        id: `risk-${z.id}`,
        type: 'RISK',
        title: `[Cảnh báo Điểm nóng] ${z.zoneName} (${z.incidentCount} sự cố)`,
        subtitle: `Bán kính ${z.radiusMeters}m tại ${z.district} • ${z.recommendedAction}`,
        timeLabel: 'Cảnh báo tự động',
        onClick: () => {
          setNotifOpen(false);
          setActiveTab('GIS_ANALYTICS');
        },
      });
    }

    const resolvedRecent = incidents
      .filter((i) => !i.isSpam && i.status === 'RESOLVED')
      .slice(0, 2);
    for (const inc of resolvedRecent) {
      items.push({
        id: `res-${inc.id}`,
        type: 'RESOLVED',
        title: `[Đã khắc phục & Phản hồi dân] ${inc.incidentCode}`,
        subtitle: `${inc.title} • Cán bộ: ${inc.assignedOperatorName || 'Đội duy tu'} (${inc.citizenRating || 5}/5 sao)`,
        timeLabel: 'Hoàn thành',
        onClick: () => {
          setNotifOpen(false);
          setSelectedIncident(inc);
        },
      });
    }

    return items;
  }, [incidents, riskWarnings, currentUser]);

  const loadSystemData = useCallback(
    async (user: UserProfile, options?: { detectNewAlerts?: boolean }) => {
      setIsSyncing(true);
      try {
        const incRes = await apiClient.getIncidents({ pageSize: -1 });
        const [catList, heatRes, stats] = await Promise.all([
          apiClient.getPublicCategories(),
          apiClient.getHeatmapData({ includeResolved: true }),
          apiClient.getDashboardStats(),
        ]);

        if (
          options?.detectNewAlerts &&
          baselineReadyRef.current &&
          user.role !== 'CITIZEN'
        ) {
          const incomingAlerts: LiveAlertToast[] = [];

          for (const inc of incRes.items) {
            const isKnown = knownIncidentIdsRef.current.has(inc.id);
            const prevUrge = knownUrgeMapRef.current[inc.id] ?? 0;
            const prevEsc = knownEscMapRef.current[inc.id] ?? 'NONE';

            if (
              !isKnown &&
              !inc.isSpam &&
              inc.status !== 'RESOLVED' &&
              inc.status !== 'REJECTED'
            ) {
              const isAssignedToMe =
                user.role === 'OPERATOR' && inc.assignedOperatorId === user.id;
              incomingAlerts.push({
                id: `inc-${inc.id}-${Date.now()}`,
                kind: 'NEW_INCIDENT',
                badge: isAssignedToMe
                  ? 'GIAO TRỰC TIẾP CHO BẠN'
                  : 'PHẢN ÁNH MỚI TỪ DÂN',
                title: `${inc.incidentCode}: ${inc.title}`,
                subtitle: `${inc.reporterName || 'Người dân'} • ${inc.address}`,
                incident: inc,
              });
            } else if (
              user.role === 'OPERATOR' &&
              inc.assignedOperatorId === user.id &&
              (inc.urgeCount || 0) > prevUrge
            ) {
              incomingAlerts.push({
                id: `urge-${inc.id}-${inc.urgeCount}-${Date.now()}`,
                kind: 'URGE_ORDER',
                badge: `LỆNH ĐÔN ĐỐC LẦN ${inc.urgeCount}`,
                title: `${inc.incidentCode}: ${inc.title}`,
                subtitle:
                  inc.lastUrgeNote ||
                  'Cấp trên yêu cầu khẩn trương tiếp nhận và xử lý đúng SLA.',
                incident: inc,
              });
            } else if (
              user.role === 'ADMIN' &&
              inc.escalationStatus === 'REQUESTED_BY_OPERATOR' &&
              prevEsc !== 'REQUESTED_BY_OPERATOR'
            ) {
              incomingAlerts.push({
                id: `esc-${inc.id}-${Date.now()}`,
                kind: 'ESCALATION',
                badge: 'KIẾN NGHỊ CHUYỂN CẤP TRÊN',
                title: `${inc.incidentCode}: ${inc.title}`,
                subtitle: `CB ${inc.escalationRequestedByName || ''} đề xuất chuyển ${inc.escalationTargetAgency || 'cấp trên'}`,
                incident: inc,
              });
            }
          }

          if (incomingAlerts.length > 0) {
            setLiveAlerts((prev) => [...incomingAlerts, ...prev].slice(0, 3));
            setNotifRead(false);
            document.title = `🔔 (${incomingAlerts.length}) Phản ánh mới! | Đô thị DT030`;
            playAlertChime();
            const alertIds = new Set(incomingAlerts.map((a) => a.id));
            setTimeout(() => {
              setLiveAlerts((cur) => cur.filter((a) => !alertIds.has(a.id)));
            }, 22000);
          }
        }

        // Cập nhật mốc dữ liệu đã biết để không báo trùng
        knownIncidentIdsRef.current = new Set(incRes.items.map((i) => i.id));
        const nextUrgeMap: Record<number, number> = {};
        const nextEscMap: Record<number, string> = {};
        for (const i of incRes.items) {
          nextUrgeMap[i.id] = i.urgeCount || 0;
          nextEscMap[i.id] = i.escalationStatus || 'NONE';
        }
        knownUrgeMapRef.current = nextUrgeMap;
        knownEscMapRef.current = nextEscMap;
        baselineReadyRef.current = true;

        setCategories(catList);
        setIncidents(incRes.items);
        setHeatmapPoints(heatRes.heatmapPoints);
        setRiskWarnings(heatRes.riskWarnings);
        setDashboardStats(stats);

        if (user.role === 'ADMIN') {
          const [usersRes, logsRes] = await Promise.all([
            apiClient.getAdminUsers(),
            apiClient.getAuditLogs(),
          ]);
          setAdminUsers(usersRes.items);
          setAuditLogs(logsRes.items);
        }
      } catch (err) {
        console.error('Error loading data:', err);
      } finally {
        setIsSyncing(false);
      }
    },
    [],
  );

  useEffect(() => {
    const initSession = async () => {
      try {
        if (getAuthToken()) {
          const me = await apiClient.getMe();
          setCurrentUser(me);
          await loadSystemData(me);
          return;
        }
      } catch {
        setAuthToken(null);
      }

      try {
        const res = await apiClient.login('admin@dothi.gov.vn', '123456');
        setAuthToken(res.accessToken);
        setCurrentUser(res.user);
        await loadSystemData(res.user);
      } catch {
        // Hiển thị màn hình đăng nhập
      }
    };
    initSession();
  }, [loadSystemData]);

  // Đồng bộ thời gian thực tuần tự (không chồng chéo request) + đồng bộ ngay khi mở lại tab
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let checking = false;

    const runSyncCheck = async () => {
      if (!active || checking) return;
      checking = true;
      try {
        const syncInfo = await apiClient.checkSyncVersion();
        if (syncInfo.changed && active) {
          await loadSystemData(currentUser, { detectNewAlerts: true });
        }
      } finally {
        checking = false;
        if (active) {
          timerId = setTimeout(runSyncCheck, 1500);
        }
      }
    };

    timerId = setTimeout(runSyncCheck, 1500);

    const handleWakeSync = () => {
      if (document.visibilityState === 'visible') {
        if (timerId) clearTimeout(timerId);
        void runSyncCheck();
      }
    };
    window.addEventListener('focus', handleWakeSync);
    document.addEventListener('visibilitychange', handleWakeSync);

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('focus', handleWakeSync);
      document.removeEventListener('visibilitychange', handleWakeSync);
    };
  }, [currentUser, loadSystemData]);

  const handleQuickRoleSwitch = async (
    targetEmail: string,
    defaultTab: ActiveModuleTab,
  ) => {
    setLoadingAuth(true);
    setAuthError(null);
    try {
      const res = await apiClient.login(targetEmail, '123456');
      setAuthToken(res.accessToken);
      setCurrentUser(res.user);
      setActiveTab(defaultTab);
      setNotifRead(false);
      await loadSystemData(res.user);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Không thể chuyển đổi tài khoản',
      );
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleRequestOtp = async () => {
    setAuthError(null);
    if (!regFullName.trim()) {
      setAuthError('Vui lòng nhập Họ và tên khai sinh đúng theo thẻ CCCD.');
      return;
    }
    if (!/^\d{12}$/.test(regCitizenId.trim())) {
      setAuthError(
        'Số Căn cước công dân (CCCD) phải gồm đúng 12 chữ số định danh cá nhân.',
      );
      return;
    }
    if (!/^0\d{9,10}$/.test(regPhone.trim())) {
      setAuthError('Vui lòng nhập Số điện thoại chính chủ hợp lệ (10 chữ số).');
      return;
    }
    try {
      const res = await apiClient.requestRegistrationOtp({
        phone: regPhone,
        email,
        citizenIdNumber: regCitizenId,
      });
      setOtpSentInfo({
        demoOtpCode: res.demoOtpCode,
        message: res.message,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Không thể gửi mã OTP');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoadingAuth(true);
    try {
      if (authMode === 'LOGIN') {
        const res = await apiClient.login(email, password);
        setAuthToken(res.accessToken);
        setCurrentUser(res.user);
        setActiveTab(
          res.user.role === 'CITIZEN'
            ? 'CITIZEN'
            : res.user.role === 'OPERATOR'
              ? 'OPERATOR'
              : 'DASHBOARD',
        );
        await loadSystemData(res.user);
      } else {
        if (!/^\d{12}$/.test(regCitizenId.trim())) {
          throw new Error(
            'Vui lòng nhập đúng 12 chữ số Căn cước công dân (CCCD).',
          );
        }
        if (!otpSentInfo) {
          throw new Error(
            'Vui lòng bấm "Nhận mã OTP" để xác thực số điện thoại và CCCD trước khi hoàn tất đăng ký.',
          );
        }
        if (!regOtpCode.trim()) {
          throw new Error('Vui lòng nhập mã xác thực OTP 6 chữ số.');
        }
        if (!regAgreedTerms) {
          throw new Error(
            'Vui lòng xác nhận cam kết chịu trách nhiệm về tính trung thực của phản ánh.',
          );
        }

        const res = await apiClient.register({
          fullName: regFullName,
          email,
          phone: regPhone,
          citizenIdNumber: regCitizenId,
          otpCode: regOtpCode,
          password,
          assignedDistrict: regDistrict,
        });
        setAuthToken(res.accessToken);
        setCurrentUser(res.user);
        setActiveTab('CITIZEN');
        await loadSystemData(res.user);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Lỗi xác thực');
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
  };

  const handleOpenIncidentDetail = async (idOrItem: number | IncidentItem) => {
    const id = typeof idOrItem === 'number' ? idOrItem : idOrItem.id;
    const res = await apiClient.getIncidentDetail(id);
    setSelectedIncident(res.incident);
  };

  const handleUpdateIncidentStatus = async (
    incidentId: number,
    payload: {
      newStatus: IncidentStatus;
      priority?: IncidentPriority;
      operatorNote?: string;
      rejectionReason?: string;
      resolutionImageUrl?: string;
    },
  ) => {
    await apiClient.updateIncidentStatus(incidentId, payload);
    if (currentUser) {
      await loadSystemData(currentUser);
    }
  };

  const handleUrgeIncidentOperator = async (
    incidentId: number,
    payload: {
      note: string;
      reassignToOperatorId?: number;
      escalatePriority?: boolean;
    },
  ) => {
    const res = await apiClient.urgeIncidentOperator(incidentId, payload);
    setNotifRead(false);
    if (selectedIncident && selectedIncident.id === incidentId) {
      setSelectedIncident(res.incident);
    }
    if (currentUser) {
      await loadSystemData(currentUser);
    }
  };

  const handleRequestEscalation = async (
    incidentId: number,
    payload: {
      targetAgency: string;
      reason: string;
      safetyMeasureNote: string;
    },
  ) => {
    const res = await apiClient.requestHigherEscalation(incidentId, payload);
    setNotifRead(false);
    if (selectedIncident && selectedIncident.id === incidentId) {
      setSelectedIncident(res.incident);
    }
    if (currentUser) {
      await loadSystemData(currentUser);
    }
  };

  const handleDecideEscalation = async (
    incidentId: number,
    payload: {
      decision: 'APPROVE' | 'RETURN';
      targetAgency?: string;
      directiveNote: string;
    },
  ) => {
    const res = await apiClient.decideHigherEscalation(incidentId, payload);
    setNotifRead(false);
    if (selectedIncident && selectedIncident.id === incidentId) {
      setSelectedIncident(res.incident);
    }
    if (currentUser) {
      await loadSystemData(currentUser);
    }
  };

  const handleQuickStatusChange = async (
    incident: IncidentItem,
    newStatus: 'IN_PROGRESS' | 'RESOLVED',
  ) => {
    await handleUpdateIncidentStatus(incident.id, {
      newStatus,
      operatorNote:
        newStatus === 'IN_PROGRESS'
          ? 'Đã tiếp nhận phản ánh và điều động đơn vị phụ trách kiểm tra hiện trường.'
          : 'Đã hoàn tất khắc phục sự cố và nghiệm thu tại hiện trường.',
    });
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-11 h-11 rounded-lg bg-blue-600 flex items-center justify-center mx-auto text-white">
              <Building2 className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900 pt-1">
              Hệ thống Báo cáo Sự cố Hạ tầng & Cảnh báo Rủi ro Đô thị
            </h1>
            <p className="text-xs text-slate-500">
              Đăng nhập để tiếp tục sử dụng hệ thống
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500 block">
              Chọn nhanh tài khoản:
            </span>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() =>
                    handleQuickRoleSwitch(acc.email, acc.defaultTab)
                  }
                  className="px-2.5 py-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-xs font-medium text-slate-700 hover:text-blue-700 transition text-center"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {authMode === 'REGISTER' && (
              <>
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-blue-800">
                    <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Định danh công dân (CCCD & OTP)</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Nhằm ngăn chặn hành vi gửi phản ánh giả mạo hoặc quậy phá, mọi tài khoản công dân bắt buộc xác thực <strong>Số CCCD 12 chữ số</strong> và <strong>Mã OTP</strong> qua số điện thoại chính chủ.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Họ và tên khai sinh (trùng khớp CCCD) *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setRegFullName('Lê Hoàng Phúc');
                        setRegCitizenId('079202006889');
                        setRegPhone('0908668899');
                        setEmail('hoangphuc.cd@gmail.com');
                        setRegDistrict('Quận Bình Thạnh');
                        setRegCccdFrontFile('cccd_mat_truoc_079202006889.jpg');
                      }}
                      className="text-[11px] text-blue-600 hover:underline font-medium"
                    >
                      Điền nhanh mẫu CCCD hợp lệ
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: NGUYỄN VĂN A"
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số CCCD (12 chữ số) *
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={12}
                        placeholder="07920100xxxx"
                        value={regCitizenId}
                        onChange={(e) =>
                          setRegCitizenId(e.target.value.replace(/\D/g, ''))
                        }
                        className="w-full pl-8 pr-2.5 py-2 rounded-md bg-white border border-slate-300 text-sm font-mono text-slate-900"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 mt-0.5 block">
                      Đã nhập: {regCitizenId.length}/12 số
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Ảnh mặt trước CCCD (eKYC)
                    </label>
                    <label className="w-full cursor-pointer flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md bg-slate-50 hover:bg-slate-100 border border-dashed border-slate-300 text-xs text-slate-700 transition">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          regCccdFrontFile ? 'text-green-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">
                        {regCccdFrontFile || 'Tải ảnh thẻ CCCD...'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setRegCccdFrontFile(f.name);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số điện thoại chính chủ *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      placeholder="09xxxxxxxx"
                      value={regPhone}
                      onChange={(e) =>
                        setRegPhone(e.target.value.replace(/\D/g, ''))
                      }
                      className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Khu vực cư trú
                    </label>
                    <input
                      type="text"
                      value={regDistrict}
                      onChange={(e) => setRegDistrict(e.target.value)}
                      className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email đăng nhập *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mật khẩu *
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900"
              />
            </div>

            {authMode === 'REGISTER' && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                    <span>Mã xác thực OTP (6 chữ số) *</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                  >
                    {otpSentInfo ? 'Gửi lại mã OTP' : 'Nhận mã OTP'}
                  </button>
                </div>

                <input
                  type="text"
                  maxLength={6}
                  placeholder="Nhập 6 chữ số OTP gửi về SĐT..."
                  value={regOtpCode}
                  onChange={(e) =>
                    setRegOtpCode(e.target.value.replace(/\D/g, ''))
                  }
                  className="w-full px-3 py-2 rounded-md bg-white border border-slate-300 text-sm font-mono tracking-widest text-center font-bold text-slate-900"
                />

                {otpSentInfo && (
                  <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                    <div>
                      <span className="block font-semibold">
                        [SMS Cổng Dịch vụ Công] Mã OTP của bạn:{' '}
                        <strong className="text-sm font-mono text-emerald-700">
                          {otpSentInfo.demoOtpCode}
                        </strong>
                      </span>
                      <span className="text-[11px] text-emerald-700">
                        Xác thực cho CCCD: {regCitizenId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRegOtpCode(otpSentInfo.demoOtpCode)}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
                    >
                      Điền OTP
                    </button>
                  </div>
                )}

                <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={regAgreedTerms}
                    onChange={(e) => setRegAgreedTerms(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Tôi cam kết thông tin CCCD và phản ánh sự cố là đúng sự thật. Nếu cố tình gửi báo cáo giả mạo/quậy phá, tôi hoàn toàn chịu trách nhiệm theo quy định.
                  </span>
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={loadingAuth}
              className="w-full py-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white flex items-center justify-center gap-2 transition"
            >
              {authMode === 'LOGIN' ? (
                <>
                  <LogIn className="w-4 h-4" />
                  Đăng nhập
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Xác thực OTP & Hoàn tất đăng ký
                </>
              )}
            </button>
          </form>

          <div className="text-center text-xs text-slate-500">
            {authMode === 'LOGIN' ? (
              <button
                type="button"
                onClick={() => setAuthMode('REGISTER')}
                className="text-blue-600 hover:underline"
              >
                Chưa có tài khoản? Đăng ký mới
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthMode('LOGIN')}
                className="text-blue-600 hover:underline"
              >
                Đã có tài khoản? Đăng nhập
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      <header className="sticky top-0 z-[1000] bg-white border-b border-slate-200 px-3 sm:px-4 lg:px-8 py-2 sm:py-3 shadow-sm">
        <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-2 sm:gap-3">
          {/* Logo & Tên hệ thống (Gọn trên mobile, đầy đủ trên desktop) */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate sm:whitespace-normal">
                <span className="sm:hidden">Báo cáo Sự cố Đô thị</span>
                <span className="hidden sm:inline">
                  Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
                </span>
              </h1>
              <p className="hidden md:block text-xs text-slate-500">
                Trung tâm tiếp nhận phản ánh và giám sát an toàn hạ tầng kỹ thuật
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            {/* Bộ chuyển vai trò gọn (Dropdown trên mobile, nút đầy đủ trên desktop) */}
            <select
              aria-label="Chuyển vai trò trải nghiệm"
              value={
                QUICK_ACCOUNTS.find((a) => a.email === currentUser.email)?.email ||
                'nguoidan@gmail.com'
              }
              onChange={(e) => {
                const found = QUICK_ACCOUNTS.find((a) => a.email === e.target.value);
                if (found) {
                  void handleQuickRoleSwitch(found.email, found.defaultTab);
                }
              }}
              className="md:hidden px-2 py-1.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-800 max-w-[110px]"
            >
              {QUICK_ACCOUNTS.map((acc) => (
                <option key={acc.email} value={acc.email}>
                  {acc.label}
                </option>
              ))}
            </select>

            <div className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-md border border-slate-200">
              {QUICK_ACCOUNTS.map((acc) => {
                const isCurrent = currentUser.email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() =>
                      handleQuickRoleSwitch(acc.email, acc.defaultTab)
                    }
                    className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                      isCurrent
                        ? 'bg-white text-blue-700 shadow-sm font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 md:pl-3 md:border-l border-slate-200 relative">
              {/* Nút kiểm tra & đồng bộ Cloud tức thì */}
              <button
                type="button"
                onClick={() =>
                  void loadSystemData(currentUser, { detectNewAlerts: true })
                }
                disabled={isSyncing}
                title="Đồng bộ dữ liệu Cloud ngay"
                className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-medium transition disabled:opacity-60"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSyncing
                      ? 'bg-amber-500 animate-ping'
                      : 'bg-emerald-500'
                  }`}
                />
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span className="hidden xl:inline">
                  {isSyncing ? 'Đang đồng bộ...' : 'Live Cloud'}
                </span>
              </button>

              {/* Trung tâm Thông báo thời gian thực (Notification Center) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setNotifRead(true);
                    document.title = DEFAULT_DOC_TITLE;
                  }}
                  className={`relative p-1.5 sm:p-2 rounded-md border transition ${
                    !notifRead && systemNotifications.length > 0
                      ? 'bg-red-50 hover:bg-red-100 text-red-700 border-red-300 ring-2 ring-red-200'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                  title="Thông báo & Cảnh báo thời gian thực"
                >
                  <Bell
                    className={`w-4 h-4 ${
                      !notifRead && liveAlerts.length > 0 ? 'animate-bounce' : ''
                    }`}
                  />
                  {!notifRead && systemNotifications.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {systemNotifications.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 bg-white border border-slate-200 rounded-lg shadow-xl z-[1500] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">
                        Trung tâm Thông báo & Cảnh báo ({systemNotifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-[11px] text-blue-600 hover:underline font-medium"
                      >
                        Đóng
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {systemNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={n.onClick}
                          className="w-full text-left p-3 hover:bg-slate-50 transition flex items-start gap-2.5"
                        >
                          <div
                            className={`mt-0.5 p-1.5 rounded-md shrink-0 ${
                              n.type === 'CRITICAL'
                                ? 'bg-red-50 text-red-600'
                                : n.type === 'RISK'
                                  ? 'bg-amber-50 text-amber-600'
                                  : 'bg-emerald-50 text-emerald-600'
                            }`}
                          >
                            {n.type === 'RESOLVED' ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <AlertTriangle className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 line-clamp-1">
                              {n.title}
                            </div>
                            <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                              {n.subtitle}
                            </div>
                            <span className="text-[10px] font-medium text-blue-600 mt-1 inline-block">
                              {n.timeLabel}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="text-right hidden lg:block">
                <div className="text-xs font-semibold text-slate-900 flex items-center justify-end gap-1.5">
                  <span>{currentUser.fullName}</span>
                  {currentUser.citizenIdNumber && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium">
                      <ShieldCheck className="w-3 h-3" />
                      CCCD: {maskCitizenId(currentUser.citizenIdNumber)}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {ROLE_DISPLAY[currentUser.role] || currentUser.role} •{' '}
                  {currentUser.assignedDistrict || 'TP.HCM'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('REGISTER');
                  handleLogout();
                }}
                className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium transition"
                title="Mở màn hình Đăng ký Công dân (Xác thực CCCD & OTP)"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Đăng ký (CCCD/OTP)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('LOGIN');
                  handleLogout();
                }}
                className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-md bg-slate-100 md:bg-white hover:bg-slate-200 md:hover:bg-slate-100 text-slate-700 border border-slate-200 md:border-slate-300 text-xs font-medium transition"
                title="Đăng xuất"
              >
                <LogOut className="w-4 h-4 md:w-3.5 md:h-3.5" />
                <span className="hidden md:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>

        {/* Thanh tab điều hướng trên Máy tính / Tablet (>= md) */}
        <div className="hidden md:flex max-w-[1400px] mx-auto mt-3 pt-2.5 border-t border-slate-100 flex-wrap items-center gap-1.5">
          {currentUser.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setActiveTab('DASHBOARD')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === 'DASHBOARD'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Tổng quan & Giám sát (Quản lý)
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('GIS_ANALYTICS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === 'GIS_ANALYTICS'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Map className="w-4 h-4" />
            Bản đồ số GIS & Cảnh báo
          </button>

          {(currentUser.role === 'OPERATOR' || currentUser.role === 'ADMIN') && (
            <button
              type="button"
              onClick={() => setActiveTab('OPERATOR')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === 'OPERATOR'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              Quản lý & Xử lý sự cố
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('CITIZEN')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
              activeTab === 'CITIZEN'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Send className="w-4 h-4" />
            Gửi phản ánh sự cố
          </button>

          {currentUser.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setActiveTab('ADMIN')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition ${
                activeTab === 'ADMIN'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Shield className="w-4 h-4" />
              Quản trị hệ thống
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-3 sm:px-4 lg:px-8 pt-3 sm:py-6 pb-20 md:pb-6">
        {activeTab === 'DASHBOARD' && currentUser.role === 'ADMIN' && (
          <DashboardOverviewView
            currentUserRole={currentUser.role}
            stats={dashboardStats}
            incidents={incidents}
            riskWarnings={riskWarnings}
            categories={categories}
            onSelectIncident={(item) => handleOpenIncidentDetail(item)}
            onUrgeIncident={(item, note, reassignToOperatorId) =>
              handleUrgeIncidentOperator(item.id, {
                note,
                reassignToOperatorId,
              })
            }
            onNavigateToMap={() => setActiveTab('GIS_ANALYTICS')}
            onNavigateToOperator={() => setActiveTab('OPERATOR')}
          />
        )}

        {activeTab === 'GIS_ANALYTICS' && (
          <GisAnalyticsView
            currentUserRole={currentUser.role}
            incidents={incidents}
            heatmapPoints={heatmapPoints}
            riskWarnings={riskWarnings}
            stats={dashboardStats}
            categories={categories}
            onSelectIncidentId={(id) => handleOpenIncidentDetail(id)}
          />
        )}

        {activeTab === 'OPERATOR' &&
          (currentUser.role === 'OPERATOR' || currentUser.role === 'ADMIN') && (
            <OperatorDashboardView
              incidents={incidents}
              currentUser={currentUser}
              onSelectIncident={(item) => handleOpenIncidentDetail(item)}
              onQuickStatusChange={handleQuickStatusChange}
            />
          )}

        {(activeTab === 'CITIZEN' ||
          (currentUser.role === 'CITIZEN' &&
            activeTab !== 'GIS_ANALYTICS') ||
          (currentUser.role === 'OPERATOR' &&
            (activeTab === 'DASHBOARD' || activeTab === 'ADMIN'))) && (
          <CitizenPortalView
            currentUser={currentUser}
            categories={categories}
            incidents={incidents}
            heatmapPoints={heatmapPoints}
            riskWarnings={riskWarnings}
            onIncidentCreated={async () => {
              setNotifRead(false);
              await loadSystemData(currentUser);
            }}
            onSelectIncident={(item) => handleOpenIncidentDetail(item)}
          />
        )}

        {activeTab === 'ADMIN' && currentUser.role === 'ADMIN' && (
          <AdminSystemView
            users={adminUsers}
            categories={categories}
            auditLogs={auditLogs}
            onRefreshAdminData={async () => {
              await loadSystemData(currentUser);
            }}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-slate-200 bg-white px-6 py-3.5 text-center text-xs text-slate-500">
        Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
      </footer>

      {/* Thanh điều hướng dưới cùng gọn gàng dành riêng cho Điện thoại (< md) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-[1100] bg-white/95 backdrop-blur border-t border-slate-200 px-1 py-1 shadow-[0_-2px_10px_rgba(15,23,42,0.08)] flex items-center justify-around">
        {currentUser.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setActiveTab('DASHBOARD')}
            className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-semibold transition ${
              activeTab === 'DASHBOARD' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <BarChart3 className="w-4 h-4 mb-0.5" />
            <span>Tổng quan</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('GIS_ANALYTICS')}
          className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-semibold transition ${
            activeTab === 'GIS_ANALYTICS' ? 'text-blue-600' : 'text-slate-500'
          }`}
        >
          <Map className="w-4 h-4 mb-0.5" />
          <span>Bản đồ</span>
        </button>

        {(currentUser.role === 'OPERATOR' || currentUser.role === 'ADMIN') && (
          <button
            type="button"
            onClick={() => setActiveTab('OPERATOR')}
            className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-semibold transition ${
              activeTab === 'OPERATOR' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <ClipboardList className="w-4 h-4 mb-0.5" />
            <span>Xử lý</span>
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            setActiveTab(currentUser.role === 'CITIZEN' ? 'CITIZEN' : 'CITIZEN')
          }
          className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-semibold transition ${
            activeTab === 'CITIZEN' ||
            (currentUser.role === 'CITIZEN' && activeTab !== 'GIS_ANALYTICS')
              ? 'text-blue-600'
              : 'text-slate-500'
          }`}
        >
          <Send className="w-4 h-4 mb-0.5" />
          <span>Phản ánh</span>
        </button>

        {currentUser.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => setActiveTab('ADMIN')}
            className={`flex-1 flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-semibold transition ${
              activeTab === 'ADMIN' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Shield className="w-4 h-4 mb-0.5" />
            <span>Quản trị</span>
          </button>
        )}
      </nav>

      {/* Thông báo nổi tức thì khi có phản ánh mới từ Điện thoại / Lệnh đôn đốc */}
      {liveAlerts.length > 0 && currentUser.role !== 'CITIZEN' && (
        <div className="fixed top-16 left-3 right-3 sm:left-auto sm:right-4 sm:top-20 z-[2200] flex flex-col gap-2.5 sm:w-full max-w-md pointer-events-none">
          {liveAlerts.map((alert) => {
            const isUrge = alert.kind === 'URGE_ORDER';
            const isEsc = alert.kind === 'ESCALATION';
            const borderClass = isUrge
              ? 'border-red-400 bg-red-50/95'
              : isEsc
                ? 'border-purple-400 bg-purple-50/95'
                : 'border-blue-400 bg-white/95';
            const badgeClass = isUrge
              ? 'bg-red-600 text-white'
              : isEsc
                ? 'bg-purple-600 text-white'
                : 'bg-blue-600 text-white';

            return (
              <div
                key={alert.id}
                className={`pointer-events-auto rounded-xl border-2 shadow-2xl p-3.5 backdrop-blur-sm transition-all ${borderClass}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide animate-pulse ${badgeClass}`}
                    >
                      <Bell className="w-3 h-3" />
                      {alert.badge}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLiveAlerts((cur) =>
                        cur.filter((a) => a.id !== alert.id),
                      );
                      document.title = DEFAULT_DOC_TITLE;
                    }}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    title="Đóng thông báo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-2 text-sm font-bold text-slate-900 line-clamp-2">
                  {alert.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                  {alert.subtitle}
                </div>

                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLiveAlerts((cur) =>
                        cur.filter((a) => a.id !== alert.id),
                      );
                      setNotifRead(true);
                      document.title = DEFAULT_DOC_TITLE;
                      handleOpenIncidentDetail(alert.incident);
                    }}
                    className="px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition"
                  >
                    Xem &amp; Tiếp nhận ngay
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <IncidentDetailModal
        incident={selectedIncident}
        currentUserRole={currentUser.role}
        onClose={() => setSelectedIncident(null)}
        onUpdateStatus={handleUpdateIncidentStatus}
        onUrgeOperator={handleUrgeIncidentOperator}
        onRequestEscalation={handleRequestEscalation}
        onDecideEscalation={handleDecideEscalation}
      />
    </div>
  );
};

export default App;
