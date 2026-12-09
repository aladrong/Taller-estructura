import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { UserRole, Task, Technician, Coordinator, AdminUser, BroadcastMessage, TaskStatus, Part, UsedPart, ActivityLog, filterPartsForUser, isFernandoRosalesUser, Machine, MachineMaintenance, MachineMaintenanceLog, MachineChecklistItem } from './types';
import {
  fetchTasks,
  fetchTaskById,
  fetchTechnicians,
  fetchCoordinators,
  fetchAdmins,
  fetchParts,
  fetchActiveBroadcast,
  createTask,
  updateTask,
  deleteTask,
  addTaskLog,
  saveTechnician,
  deleteTechnician,
  saveCoordinator,
  deleteCoordinator,
  authenticateCoordinator,
  authenticateCoordinatorByPhone,
  logoutCoordinator,
  setCoordinatorSessionToken,
  verifyCoordinatorSessionToken,
  authenticateAdminByPhone,
  setupAdminPhone,
  updateMyAdminPhone,
  logoutAdmin,
  setAdminSessionToken,
  verifyAdminSessionToken,
  fetchTaskAdminContact,
  savePart,
  deletePart,
  resetAllPartsStock,
  updateTaskUsedParts,
  sendTVBroadcast,
  clearTVBroadcast,
  setupSSEEventListener,
  playNotificationSound,
  setActiveSoundRole,
  isTaskDeleted,
  isTechDeleted,
  generateUniqueTaskId,
  sanitizeTechnicianRecord,
  fetchMachines,
  saveMachine,
  deleteMachine,
  fetchMachineMaintenances,
  saveMachineMaintenance,
  deleteMachineMaintenance,
  completeMachineMaintenance,
  fetchMachineMaintenanceLogs,
  resetDefaultMachinesAndRoutines,
  getLocalCachedMachines,
  getLocalCachedMaintenances,
  getLocalCachedLogs,
  syncAllAppDataToCloud,
  flushPendingCloudSyncs,
  hydrateSystemSettingsFromCloud,
  saveSystemSettingToCloud,
  subscribeToWorkScheduleChanges,
  getPendingSyncCount,
  isTaskPendingCloudSync
} from './services/api';
import { isFirestoreWritePaused } from './services/firebase';
import { Navbar } from './components/Navbar';
import { AdminView } from './components/AdminView';
import { TechnicianView } from './components/TechnicianView';
import { TvDashboardView } from './components/TvDashboardView';
import { ViewerView, ViewerColorTheme, VIEWER_THEMES } from './components/ViewerView';
import { TaskModal } from './components/TaskModal';
import { BroadcastModal } from './components/BroadcastModal';
import { TechnicianModal } from './components/TechnicianModal';
import { CoordinatorModal } from './components/CoordinatorModal';
import { CoordinatorLoginView } from './components/CoordinatorLoginView';
import { AdminAuthModal } from './components/AdminAuthModal';
import { ShareModal } from './components/ShareModal';
import { PinAuthModal } from './components/PinAuthModal';
import { TechnicianLoginView } from './components/TechnicianLoginView';
import { NotificationToast, ToastItem } from './components/NotificationToast';
import { WhatsAppNotificationModal } from './components/WhatsAppNotificationModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { TaskPartsModal } from './components/TaskPartsModal';
import { AdminPartsCatalogModal } from './components/AdminPartsCatalogModal';
import { PauseTaskModal } from './components/PauseTaskModal';
import { PartsReportModal } from './components/PartsReportModal';
import { MachineMaintenanceModal } from './components/MachineMaintenanceModal';
import { ProlongedPauseAlertModal } from './components/ProlongedPauseAlertModal';
import { 
  buildTaskWhatsAppMessage, 
  buildGroupTaskWhatsAppMessage,
  buildTaskCompletedAdminWhatsAppMessage,
  openWhatsAppChat, 
  openWhatsAppGroupChat,
  getStoredGroupName,
  getStoredGroupLink,
  getAdminWhatsAppPhone,
  isAutoNotifyAdminOnCompletionEnabled,
  isAutoNotifyLongPauseEnabled,
  getLongPauseThresholdHours,
  getProlongedPausedTasks,
  getLongPauseAlertRecords,
  updateLongPauseAlertRecord,
  fetchServerWhatsAppStatus,
  sendServerAutoWhatsAppMessage,
  LongPauseAlertRecord,
  ServerWhatsAppStatus,
  DEFAULT_ADMIN_NAME,
  DEFAULT_ADMIN_WHATSAPP_PHONE,
  getPreferredWhatsAppClientMode,
  getEffectiveAutoWhatsAppClientMode,
  WhatsAppClientMode,
  doPhoneNumbersMatch,
  cleanPhoneNumber
} from './utils/whatsapp';
import { getTaskAssignedTechIds, getTaskAssignedTechs, deduplicateTasks, normalizeTaskId, getTaskCollaborationStatus, isTaskCompleted, isTaskAssignedToTech, isOffHoursPause, getWorkHoursLabel, getTaskTechnicianActiveWorkSeconds, formatSecondsToTime } from './utils/formatters';
import { X, LogOut, MessageCircle, ExternalLink } from 'lucide-react';

function parseRoleFromUrl(): { role: UserRole | null; strict: boolean } {
  if (typeof window === 'undefined') return { role: null, strict: false };

  const params = new URLSearchParams(window.location.search);
  const hashRaw = (window.location.hash || '').replace(/^#\/?/, '').trim();
  const hashParams = hashRaw.includes('=')
    ? new URLSearchParams(hashRaw.replace(/^[^?]*\?/, ''))
    : null;
  const pathSegment = (window.location.pathname || '')
    .replace(/^\/+|\/+$/g, '')
    .split('/')[0]
    .toLowerCase();

  const normalizeRoleToken = (token?: string | null): UserRole | null => {
    const clean = (token || '').trim().toLowerCase();
    if (!clean) return null;
    if (
      clean === 'visor' ||
      clean === 'viewer' ||
      clean === 'consulta' ||
      clean === 'visualizacion' ||
      clean === 'lectura' ||
      clean === 'solo-vista' ||
      clean === 'solo_vista' ||
      clean === 'solovista' ||
      clean === 'readonly' ||
      clean === 'read-only'
    ) {
      return 'visor';
    }
    if (clean === 'tv') return 'tv';
    if (clean === 'coordinador' || clean === 'coordinator' || clean === 'coord') return 'coordinador';
    if (clean === 'tecnico' || clean === 'tech') return 'tecnico';
    if (clean === 'admin') return 'admin';
    return null;
  };

  const roleFromQuery =
    normalizeRoleToken(params.get('role')) ||
    normalizeRoleToken(params.get('view')) ||
    normalizeRoleToken(params.get('mode'));
  const roleFromHashParam = normalizeRoleToken(hashParams?.get('role'));
  const roleFromHashToken = normalizeRoleToken(hashRaw.split(/[?&/]/)[0]);
  const roleFromPath = normalizeRoleToken(pathSegment);
  const serverBoot = (window as unknown as { __INITIAL_APP_ROLE__?: { role?: string; strict?: boolean } })
    .__INITIAL_APP_ROLE__;
  const roleFromServer = normalizeRoleToken(serverBoot?.role);

  const resolvedRole =
    roleFromQuery || roleFromHashParam || roleFromHashToken || roleFromPath || roleFromServer;

  const strictQuery = params.get('strict');
  const strictHash = hashParams?.get('strict');
  let strict =
    strictQuery === 'true' ||
    strictHash === 'true' ||
    Boolean(serverBoot?.strict);

  if (resolvedRole === 'visor' && strictQuery !== 'false' && strictHash !== 'false') {
    strict = true;
  }

  return { role: resolvedRole, strict };
}

export default function App() {
  const [isStrictRole, setIsStrictRole] = useState<boolean>(() => {
    return parseRoleFromUrl().strict;
  });

  const [currentRole, setCurrentRoleState] = useState<UserRole>(() => {
    if (typeof window !== 'undefined') {
      const { role } = parseRoleFromUrl();
      if (role) {
        return role;
      }
      // 2. Detect Smart TV browser signature
      const ua = (navigator.userAgent || '').toLowerCase();
      const isSmartTv =
        ua.includes('smart-tv') ||
        ua.includes('smarttv') ||
        ua.includes('googletv') ||
        ua.includes('hbbtv') ||
        ua.includes('webos') ||
        ua.includes('tizen') ||
        ua.includes('vizio') ||
        ua.includes('aftb') ||
        ua.includes('apple tv') ||
        ua.includes('crkey');

      if (isSmartTv) {
        return 'tv';
      }
    }
    return 'admin';
  });

  // Sync audio role immediately so initial TV events always use Christmas TV sounds
  setActiveSoundRole(currentRole);

  const ADMIN_SESSION_STORAGE_KEY = 'tallertv_admin_session_v1';
  const COORD_SESSION_STORAGE_KEY = 'tallertv_coord_session_v1';

  const readStoredAdminSession = (): { admin: AdminUser | null; token: string | null } => {
    if (typeof window === 'undefined') return { admin: null, token: null };
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.admin?.id && parsed?.token) {
          return { admin: parsed.admin as AdminUser, token: String(parsed.token) };
        }
      }
    } catch {}
    return { admin: null, token: null };
  };

  const readStoredCoordSession = (): { coordinator: Coordinator | null; token: string | null } => {
    if (typeof window === 'undefined') return { coordinator: null, token: null };
    try {
      const raw = sessionStorage.getItem(COORD_SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.coordinator?.id && parsed?.token) {
          return { coordinator: parsed.coordinator as Coordinator, token: String(parsed.token) };
        }
      }
    } catch {}
    return { coordinator: null, token: null };
  };

  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [authenticatedAdmin, setAuthenticatedAdmin] = useState<AdminUser | null>(() => readStoredAdminSession().admin);
  const [adminToken, setAdminToken] = useState<string | null>(() => readStoredAdminSession().token);
  const [isAdminAuthModalOpen, setIsAdminAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      sessionStorage.removeItem('tallertv_admin_unlocked');
    } catch {}
  }, []);

  useEffect(() => {
    setAdminSessionToken(
      currentRole === 'admin' && authenticatedAdmin ? adminToken : null
    );
  }, [currentRole, authenticatedAdmin, adminToken]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (authenticatedAdmin && adminToken) {
        sessionStorage.setItem(
          ADMIN_SESSION_STORAGE_KEY,
          JSON.stringify({ admin: authenticatedAdmin, token: adminToken })
        );
      } else {
        sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      }
    } catch {}
  }, [authenticatedAdmin, adminToken]);

  useEffect(() => {
    const stored = readStoredAdminSession();
    if (!stored.token) return;
    verifyAdminSessionToken(stored.token)
      .then((res) => {
        if (res.status === 'valid') {
          setAuthenticatedAdmin(res.admin);
          setAdminToken(stored.token);
        } else if (res.status === 'invalid') {
          setAuthenticatedAdmin(null);
          setAdminToken(null);
          setAdminSessionToken(null);
        }
      })
      .catch(() => {});
  }, []);

  const setCurrentRole = (role: UserRole) => {
    if (role === 'admin') {
      setIsStrictRole(false);
    } else if (isStrictRole && role !== currentRole) {
      if (currentRole === 'visor' || currentRole === 'coordinador' || role !== 'tecnico') {
        return;
      }
    }

    setCurrentRoleState(role);
    if (typeof window !== 'undefined' && window.history.replaceState) {
      const url = new URL(window.location.href);
      url.pathname = '/';
      url.hash = '';
      url.searchParams.set('role', role);
      if (role === 'admin') {
        url.searchParams.delete('strict');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  // Sync role if URL query/hash/path changes (e.g., back/forward or hash navigation)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleUrlChange = () => {
      const { role, strict } = parseRoleFromUrl();
      if (role) {
        setCurrentRoleState(role);
        if (strict) {
          setIsStrictRole(true);
        }
      }
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  const handleExitTvMode = () => {
    if (authenticatedAdmin) {
      setIsStrictRole(false);
      setCurrentRoleState('admin');
      if (typeof window !== 'undefined' && window.history.replaceState) {
        const url = new URL(window.location.href);
        url.pathname = '/';
        url.hash = '';
        url.searchParams.set('role', 'admin');
        url.searchParams.delete('strict');
        window.history.replaceState({}, '', url.toString());
      }
      addToast('Modo TV', 'Has salido del Modo TV al Panel Administrador.', 'info');
      return;
    }
    setIsAdminAuthModalOpen(true);
  };
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_dark_mode');
      if (saved !== null) {
        return saved === 'true';
      }
    }
    return true;
  });

  const [viewerTheme, setViewerTheme] = useState<ViewerColorTheme>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('visor_color_theme') as ViewerColorTheme | null;
        if (saved && saved in VIEWER_THEMES) {
          return saved;
        }
      } catch (e) {}
    }
    return 'claro';
  });
  const lastLightViewerThemeRef = useRef<ViewerColorTheme>(
    viewerTheme !== 'noche' ? viewerTheme : 'claro'
  );

  const handleChangeViewerTheme = useCallback((nextTheme: ViewerColorTheme) => {
    setViewerTheme(nextTheme);
    if (nextTheme !== 'noche') {
      lastLightViewerThemeRef.current = nextTheme;
    }
    try {
      localStorage.setItem('visor_color_theme', nextTheme);
    } catch (e) {}
  }, []);

  const activeViewerPalette = VIEWER_THEMES[viewerTheme] || VIEWER_THEMES.claro;
  const effectiveDarkMode = currentRole === 'visor' ? activeViewerPalette.isDark : isDarkMode;
  
  const [tasks, setTasks] = useState<Task[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);

  // Helper to ensure tasks are strictly unique by canonical ID and plate, and prevent duplicated work orders
  const dedupeTasksList = useCallback((taskList: Task[]): Task[] => {
    return deduplicateTasks(taskList.filter((t) => !isTaskDeleted(t?.id)));
  }, []);
  
  // Authenticated technician IDs (session PIN protection - non-persistent across closed tabs)
  const [authenticatedTechIds, setAuthenticatedTechIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        // Purge old persistent sessions from localStorage
        localStorage.removeItem('authenticated_tech_ids');
        const saved = sessionStorage.getItem('authenticated_tech_ids');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) {}
    }
    return [];
  });

  const [activeTechId, setActiveTechId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedAuth = sessionStorage.getItem('authenticated_tech_ids');
        if (savedAuth) {
          const parsed = JSON.parse(savedAuth);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed[0];
        }
        const saved = sessionStorage.getItem('active_tech_id');
        if (saved && saved !== 'all') return saved;
      } catch (e) {}
    }
    return '';
  });
  const [pinAuthTargetTech, setPinAuthTargetTech] = useState<Technician | null>(null);
  const [isPinModalOpen, setIsPinModalOpen] = useState<boolean>(false);

  const [broadcastMessage, setBroadcastMessage] = useState<BroadcastMessage | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(true);

  // Modals state
  const [isTaskModalOpen, setIsTaskModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [coordinators, setCoordinators] = useState<Coordinator[]>([]);
  const [authenticatedCoordinator, setAuthenticatedCoordinator] = useState<Coordinator | null>(() => readStoredCoordSession().coordinator);
  const [coordinatorToken, setCoordinatorToken] = useState<string | null>(() => readStoredCoordSession().token);

  useEffect(() => {
    setCoordinatorSessionToken(
      currentRole === 'coordinador' && authenticatedCoordinator ? coordinatorToken : null
    );
  }, [currentRole, authenticatedCoordinator, coordinatorToken]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (authenticatedCoordinator && coordinatorToken) {
        sessionStorage.setItem(
          COORD_SESSION_STORAGE_KEY,
          JSON.stringify({ coordinator: authenticatedCoordinator, token: coordinatorToken })
        );
      } else {
        sessionStorage.removeItem(COORD_SESSION_STORAGE_KEY);
      }
    } catch {}
  }, [authenticatedCoordinator, coordinatorToken]);

  useEffect(() => {
    const stored = readStoredCoordSession();
    if (!stored.token) return;
    verifyCoordinatorSessionToken(stored.token)
      .then((res) => {
        if (res.status === 'valid') {
          setAuthenticatedCoordinator(res.coordinator);
          setCoordinatorToken(stored.token);
        } else if (res.status === 'invalid') {
          setAuthenticatedCoordinator(null);
          setCoordinatorToken(null);
          setCoordinatorSessionToken(null);
        }
      })
      .catch(() => {});
  }, []);
  const [editingTech, setEditingTech] = useState<Technician | null>(null);
  const [editingCoord, setEditingCoord] = useState<Coordinator | null>(null);
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState<boolean>(false);
  const [isTechModalOpen, setIsTechModalOpen] = useState<boolean>(false);
  const [isCoordModalOpen, setIsCoordModalOpen] = useState<boolean>(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);
  const [isAdminCustomizationModalOpen, setIsAdminCustomizationModalOpen] = useState<boolean>(false);
  const [whatsAppModalTask, setWhatsAppModalTask] = useState<Partial<Task> | null>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState<boolean>(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [techToDelete, setTechToDelete] = useState<Technician | null>(null);
  const [coordToDelete, setCoordToDelete] = useState<Coordinator | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [isFetchingHighlightedTask, setIsFetchingHighlightedTask] = useState<boolean>(false);
  const hasProcessedDeepLinkRef = useRef<boolean>(false);
  const hasWarnedPhoneMismatchRef = useRef<boolean>(false);
  const triggerSyncRef = useRef<((force?: boolean) => void) | null>(null);
  const [pendingWhatsAppPrompt, setPendingWhatsAppPrompt] = useState<{
    title: string;
    recipientLabel: string;
    phone: string;
    message: string;
    url: string;
  } | null>(null);

  // Prolonged pause (>= 24h) automatic WhatsApp alert state
  const [longPauseTick, setLongPauseTick] = useState<number>(0);
  const [longPauseEnabled, setLongPauseEnabled] = useState<boolean>(() => isAutoNotifyLongPauseEnabled());
  const [longPauseThresholdHours, setLongPauseThresholdHoursState] = useState<number>(() => getLongPauseThresholdHours());
  const [longPauseRecords, setLongPauseRecords] = useState<Record<string, LongPauseAlertRecord>>(() => getLongPauseAlertRecords());
  const [isProlongedPauseModalOpen, setIsProlongedPauseModalOpen] = useState<boolean>(false);
  const [serverWhatsAppStatus, setServerWhatsAppStatus] = useState<ServerWhatsAppStatus>({
    configured: false,
    provider: null
  });
  const longPauseDispatchInFlightRef = useRef<Set<string>>(new Set());
  // Timestamp map of recent local task updates to prevent stale polling/SSE from reverting local changes
  const pendingStatusUpdatesRef = useRef<Map<string, { status: TaskStatus; timestamp: number }>>(new Map());
  // Tracks recent sub-task toggles (completedTechIds + techCompletedAt) so stale snapshots cannot undo individual sub-task completions or reopens
  const pendingSubTaskUpdatesRef = useRef<Map<string, { completedTechIds: string[]; techCompletedAt?: Record<string, string>; timestamp: number }>>(new Map());
  // Tracks newly created or recently edited tasks so stale snapshots NEVER wipe or revert them
  const recentlyProtectedTasksRef = useRef<Map<string, { task: Task; timestamp: number }>>(new Map());
  const lastAutoFlushAtRef = useRef<number>(0);
  const latestSyncDataRef = useRef<{
    tasks: Task[];
    technicians: Technician[];
    parts: Part[];
    machines: Machine[];
    machineMaintenances: MachineMaintenance[];
    machineLogs: MachineMaintenanceLog[];
  }>({
    tasks: [],
    technicians: [],
    parts: [],
    machines: [],
    machineMaintenances: [],
    machineLogs: []
  });

  // Parts Catalog & Task Used Parts state
  const [parts, setParts] = useState<Part[]>([]);
  const [isPartsCatalogModalOpen, setIsPartsCatalogModalOpen] = useState<boolean>(false);
  const [isPartsReportModalOpen, setIsPartsReportModalOpen] = useState<boolean>(false);
  const [taskForPartsModal, setTaskForPartsModal] = useState<Task | null>(null);
  const [taskForPauseModal, setTaskForPauseModal] = useState<Task | null>(null);
  const [pauseModalDefaults, setPauseModalDefaults] = useState<{ reason?: string; category?: string } | null>(null);

  // Machine Maintenance state (Exclusive to Admin and Kevin, Alejandra, Fernando)
  const [machines, setMachines] = useState<Machine[]>(() => getLocalCachedMachines());
  const [machineMaintenances, setMachineMaintenances] = useState<MachineMaintenance[]>(() => getLocalCachedMaintenances());
  const [machineLogs, setMachineLogs] = useState<MachineMaintenanceLog[]>(() => getLocalCachedLogs());
  const [isMachineMaintenanceModalOpen, setIsMachineMaintenanceModalOpen] = useState<boolean>(false);

  const isAdminRole = currentRole === 'admin';
  const isAdminAuthenticated = isAdminRole && Boolean(authenticatedAdmin);
  const isCoordRole = currentRole === 'coordinador';
  const isCoordAuthenticated = isCoordRole && Boolean(authenticatedCoordinator);
  const isManagementRole = isAdminAuthenticated || isCoordAuthenticated;
  const managementActorLabel =
    isCoordAuthenticated && authenticatedCoordinator
      ? `Coordinador (${authenticatedCoordinator.name})`
      : isAdminAuthenticated && authenticatedAdmin
      ? `Administrador (${authenticatedAdmin.name})`
      : 'Administrador';
  const managementShortActor =
    isCoordAuthenticated && authenticatedCoordinator
      ? authenticatedCoordinator.name
      : isAdminAuthenticated && authenticatedAdmin
      ? authenticatedAdmin.name
      : 'Admin';
  const managementActorId =
    isCoordAuthenticated && authenticatedCoordinator
      ? authenticatedCoordinator.id
      : isAdminAuthenticated && authenticatedAdmin
      ? authenticatedAdmin.id
      : 'admin';

  // Multi-tenant isolation for authenticated Admin (Donato vs Juan)
  const scopedCoordinatorsForAdmin = useMemo(() => {
    if (!authenticatedAdmin) return [];
    return coordinators.filter((c) => c.adminId === authenticatedAdmin.id);
  }, [coordinators, authenticatedAdmin]);

  const scopedCoordIdSetForAdmin = useMemo(
    () => new Set(scopedCoordinatorsForAdmin.map((c) => c.id)),
    [scopedCoordinatorsForAdmin]
  );

  const scopedTechniciansForAdmin = useMemo(() => {
    if (!authenticatedAdmin) return [];
    return technicians.filter(
      (t) =>
        t.adminId === authenticatedAdmin.id ||
        (t.coordinatorId && scopedCoordIdSetForAdmin.has(t.coordinatorId)) ||
        (authenticatedAdmin.id === 'admin-donato' && !t.adminId && !t.coordinatorId)
    );
  }, [technicians, authenticatedAdmin, scopedCoordIdSetForAdmin]);

  const scopedTechIdSetForAdmin = useMemo(
    () => new Set(scopedTechniciansForAdmin.map((t) => t.id)),
    [scopedTechniciansForAdmin]
  );

  const scopedTasksForAdmin = useMemo(() => {
    if (!authenticatedAdmin) return [];
    return tasks.filter((task) => {
      if (task.adminId && task.adminId === authenticatedAdmin.id) return true;
      if (task.coordinatorId && scopedCoordIdSetForAdmin.has(task.coordinatorId)) return true;
      const assignedIds = getTaskAssignedTechIds(task);
      return assignedIds.some((id) => scopedTechIdSetForAdmin.has(id));
    });
  }, [tasks, authenticatedAdmin, scopedCoordIdSetForAdmin, scopedTechIdSetForAdmin]);

  // Multi-tenant isolation for authenticated Coordinator
  const scopedTechniciansForCoord = useMemo(() => {
    if (!authenticatedCoordinator) return [];
    return technicians.filter((t) => t.coordinatorId === authenticatedCoordinator.id);
  }, [technicians, authenticatedCoordinator]);

  const scopedTechIdSetForCoord = useMemo(
    () => new Set(scopedTechniciansForCoord.map((t) => t.id)),
    [scopedTechniciansForCoord]
  );

  const scopedTasksForCoord = useMemo(() => {
    if (!authenticatedCoordinator) return [];
    return tasks.filter((task) => {
      if (task.coordinatorId && task.coordinatorId === authenticatedCoordinator.id) return true;
      const assignedIds = getTaskAssignedTechIds(task);
      return assignedIds.some((id) => scopedTechIdSetForCoord.has(id));
    });
  }, [tasks, authenticatedCoordinator, scopedTechIdSetForCoord]);

  const activeViewTechnicians = isAdminRole
    ? scopedTechniciansForAdmin
    : isCoordRole
    ? scopedTechniciansForCoord
    : technicians;
  const activeViewTasks = isAdminRole
    ? scopedTasksForAdmin
    : isCoordRole
    ? scopedTasksForCoord
    : tasks;

  // Filtered parts based on user role and technician:
  // - Admin, Coordinador & TV: can see all parts
  // - Fernando Rosales: can ONLY see Industrial parts
  // - Other Technicians: can see all parts EXCEPT Industrial
  const visiblePartsForTechnician = useMemo(() => {
    return filterPartsForUser(
      parts,
      currentRole,
      activeTechId,
      technicians.find((t) => t.id === activeTechId)?.name
    );
  }, [parts, currentRole, activeTechId, technicians]);

  // Toasts notification array
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = (title: string, message: string, type: 'info' | 'success' | 'warning' | 'broadcast' = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    const newToast: ToastItem = { id, title, message, type };
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  const handleSelectTechId = (techId: string) => {
    if (techId === 'all') {
      setActiveTechId('all');
      return;
    }
    if (authenticatedTechIds.includes(techId)) {
      setActiveTechId(techId);
    } else {
      const tech = technicians.find((t) => t.id === techId);
      if (tech) {
        setPinAuthTargetTech(tech);
        setIsPinModalOpen(true);
      } else {
        setActiveTechId(techId);
      }
    }
  };

  const handleAuthSuccess = (techId: string) => {
    // Only keep the newly authenticated technician active in current session
    const updated = [techId];
    setAuthenticatedTechIds(updated);
    setActiveTechId(techId);
    try {
      sessionStorage.setItem('authenticated_tech_ids', JSON.stringify(updated));
      sessionStorage.setItem('active_tech_id', techId);
      localStorage.removeItem('authenticated_tech_ids');
    } catch (e) {}
    const tech = technicians.find((t) => t.id === techId);
    addToast('Acceso Concedido', `¡Hola, ${tech?.name || 'Técnico'}! Sesión iniciada con éxito.`, 'success');
  };

  const handleLockSession = () => {
    setAuthenticatedTechIds([]);
    try {
      sessionStorage.removeItem('authenticated_tech_ids');
      sessionStorage.removeItem('active_tech_id');
      localStorage.removeItem('authenticated_tech_ids');
    } catch (e) {}
    addToast('Sesión Cerrada', 'La sesión del técnico ha sido cerrada. Requerirá usuario y PIN/contraseña para ingresar nuevamente.', 'info');
    setActiveTechId('all');
  };

  // Sync HTML .dark class with the active role's effective theme (Solo Vista uses its own pleasant reading palette)
  useEffect(() => {
    if (effectiveDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [effectiveDarkMode]);

  // Persist global Dark Mode preference ONLY on explicit user toggle (never clobbered by Solo Vista theme)
  const hasMountedDarkSyncRef = useRef(false);
  const skipNextDarkSyncRef = useRef(false);
  useEffect(() => {
    localStorage.setItem('app_dark_mode', isDarkMode ? 'true' : 'false');
    if (hasMountedDarkSyncRef.current) {
      if (skipNextDarkSyncRef.current) {
        skipNextDarkSyncRef.current = false;
      } else {
        saveSystemSettingToCloud('app_preferences', { darkMode: isDarkMode }).catch(() => {});
      }
    } else {
      hasMountedDarkSyncRef.current = true;
    }
  }, [isDarkMode]);

  // Deep Link handler for technicians clicking from WhatsApp (strict cellphone identification)
  useEffect(() => {
    if (technicians.length === 0) return;
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const parsedUrlRole = parseRoleFromUrl();
    const roleParam = parsedUrlRole.role || params.get('role');
    const techParam = params.get('tech') || params.get('techId') || params.get('user');
    const phoneParam = params.get('phone') || params.get('tel') || params.get('telefono');
    const pinParam = params.get('pin');
    const taskParam = params.get('task') || params.get('taskId');
    const strictParam = parsedUrlRole.strict ? 'true' : params.get('strict');

    // If we already finished deep-link resolution for this load, don't re-run
    if (hasProcessedDeepLinkRef.current) return;

    const matchedTask = taskParam
      ? tasks.find(
          (t) =>
            t.id.toLowerCase() === taskParam.toLowerCase() ||
            normalizeTaskId(t.id).toLowerCase() === normalizeTaskId(taskParam).toLowerCase()
        )
      : undefined;

    if (taskParam && !highlightedTaskId) {
      if (matchedTask && (matchedTask.status === 'completado' || matchedTask.status === 'cancelado')) {
        setHighlightedTaskId(null);
        addToast(
          'Enlace Expirado',
          'Esta orden de trabajo ya fue completada y cerrada. Los enlaces directos solo aplican a tareas pendientes, en proceso o en pausa.',
          'info'
        );
      } else {
        setHighlightedTaskId(matchedTask ? matchedTask.id : taskParam);
      }
    }

    if (roleParam === 'tecnico' || techParam || phoneParam || taskParam) {
      if (roleParam === 'tecnico' || taskParam || techParam || phoneParam) {
        setCurrentRoleState('tecnico');
      }
      if (strictParam === 'true') {
        setIsStrictRole(true);
      }

      const normName = (v?: string) =>
        (v || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');

      let matched: Technician | undefined = undefined;

      // 1. If a cellphone number is in the link, bind STRICTLY by cellphone (never fall back to another techParam!)
      if (phoneParam) {
        matched = technicians.find((t) => doPhoneNumbersMatch(t.phone, phoneParam));
        if (!matched) {
          // Clear any existing teammate session on this browser so no one enters another tech's profile
          try {
            sessionStorage.removeItem('authenticated_tech_ids');
            sessionStorage.removeItem('active_tech_id');
          } catch (e) {}
          setAuthenticatedTechIds([]);
          setActiveTechId('');
          if (!hasWarnedPhoneMismatchRef.current) {
            hasWarnedPhoneMismatchRef.current = true;
            addToast(
              'Verificación por Celular Requerida',
              'Ingresa tu número de celular registrado para verificar tu identidad y abrir tu orden asignada.',
              'warning'
            );
          }
          // Do NOT set hasProcessedDeepLinkRef = true yet, in case updated technicians arrive from cloud sync
          return;
        }
      } else if (techParam) {
        // 2. Explicit tech/user query param when phoneParam wasn't included
        const normalizedQuery = normName(techParam);
        matched = technicians.find(
          (t) =>
            t.id.toLowerCase() === techParam.toLowerCase().trim() ||
            (t.username && normName(t.username) === normalizedQuery) ||
            normName(t.name) === normalizedQuery ||
            normName(t.name).includes(normalizedQuery)
        );
      }

      hasProcessedDeepLinkRef.current = true;

      if (matched) {
        // Direct 1-click access strictly for the identified technician's own profile
        setCurrentRoleState('tecnico');
        setActiveTechId(matched.id);
        const updated = [matched.id];
        setAuthenticatedTechIds(updated);
        setIsPinModalOpen(false);
        setPinAuthTargetTech(null);
        try {
          sessionStorage.setItem('authenticated_tech_ids', JSON.stringify(updated));
          sessionStorage.setItem('active_tech_id', matched.id);
          localStorage.removeItem('authenticated_tech_ids');
        } catch (e) {}
        addToast('Acceso Concedido', `¡Hola ${matched.name}! Abriendo tu orden de trabajo.`, 'success');
      } else {
        // Neutral / group link without phone or tech params:
        // Require phone/credential login unless existing session belongs strictly to an assignee of this task
        setCurrentRoleState('tecnico');
        try {
          const existingSessionRaw = sessionStorage.getItem('authenticated_tech_ids');
          if (!existingSessionRaw) {
            setAuthenticatedTechIds([]);
            setActiveTechId('');
          } else if (matchedTask) {
            const parsed = JSON.parse(existingSessionRaw);
            const currentSessionId = Array.isArray(parsed) ? parsed[0] : null;
            if (currentSessionId && !isTaskAssignedToTech(matchedTask, currentSessionId, technicians)) {
              sessionStorage.removeItem('authenticated_tech_ids');
              sessionStorage.removeItem('active_tech_id');
              setAuthenticatedTechIds([]);
              setActiveTechId('');
            }
          }
        } catch (e) {}
        setIsPinModalOpen(false);
        setPinAuthTargetTech(null);
      }
    } else if (
      parsedUrlRole.role === 'visor' ||
      (roleParam &&
        ['visor', 'viewer', 'consulta', 'visualizacion', 'lectura', 'solo-vista', 'readonly'].includes(
          roleParam.toLowerCase()
        ))
    ) {
      hasProcessedDeepLinkRef.current = true;
      setCurrentRoleState('visor');
      if (strictParam !== 'false') {
        setIsStrictRole(true);
      }
    } else if (roleParam === 'coordinador') {
      hasProcessedDeepLinkRef.current = true;
      setCurrentRoleState('coordinador');
      if (strictParam === 'true') {
        setIsStrictRole(true);
      }
    } else if (roleParam === 'admin') {
      hasProcessedDeepLinkRef.current = true;
      setCurrentRoleState('admin');
      setIsStrictRole(false);
    } else {
      hasProcessedDeepLinkRef.current = true;
    }
  }, [technicians, highlightedTaskId]);

  // Fetch targeted task directly from cloud/server if ?task= link isn't in state yet
  useEffect(() => {
    if (!highlightedTaskId) {
      setIsFetchingHighlightedTask(false);
      return;
    }
    const normHighlight = normalizeTaskId(highlightedTaskId).toLowerCase();
    const existing = tasks.find(
      (t) =>
        t.id.toLowerCase() === highlightedTaskId.toLowerCase() ||
        normalizeTaskId(t.id).toLowerCase() === normHighlight
    );
    if (existing) {
      setIsFetchingHighlightedTask(false);
      return;
    }

    let cancelled = false;
    setIsFetchingHighlightedTask(true);
    fetchTaskById(highlightedTaskId)
      .then((fetched) => {
        if (cancelled || !fetched) return;
        if (isTaskCompleted(fetched.status) || (fetched.status as string) === 'cancelado') {
          setHighlightedTaskId(null);
          addToast(
            'Enlace Expirado',
            'Esta orden de trabajo ya fue completada y cerrada. Los enlaces directos solo aplican a tareas pendientes, en proceso o en pausa.',
            'info'
          );
          return;
        }
        setTasks((prev) =>
          dedupeTasksList([
            fetched,
            ...prev.filter((t) => normalizeTaskId(t.id) !== normalizeTaskId(fetched.id) && !isTaskDeleted(t.id))
          ])
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsFetchingHighlightedTask(false);
      });

    return () => {
      cancelled = true;
    };
  }, [highlightedTaskId, tasks]);

  // Continuous guard for neutral/group ?task= links (without ?phone= or ?tech=):
  // Once matchedTask resolves asynchronously, if the browser's cached session belongs to another technician
  // who is NOT assigned to matchedTask, clear the stale session so the right tech verifies by cellphone.
  useEffect(() => {
    if (typeof window === 'undefined' || !highlightedTaskId || tasks.length === 0 || technicians.length === 0) return;
    if (authenticatedTechIds.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    const taskParam = params.get('task') || params.get('taskId');
    const techParam = params.get('tech') || params.get('techId') || params.get('user');
    const phoneParam = params.get('phone') || params.get('tel') || params.get('telefono');
    if (!taskParam || techParam || phoneParam) return;

    const existingTask = tasks.find(
      (t) =>
        t.id.toLowerCase() === taskParam.toLowerCase() ||
        normalizeTaskId(t.id).toLowerCase() === normalizeTaskId(taskParam).toLowerCase()
    );
    if (!existingTask) return;

    const currentSessionId = authenticatedTechIds[0];
    if (currentSessionId && !isTaskAssignedToTech(existingTask, currentSessionId, technicians)) {
      try {
        sessionStorage.removeItem('authenticated_tech_ids');
        sessionStorage.removeItem('active_tech_id');
      } catch (e) {}
      setAuthenticatedTechIds([]);
      setActiveTechId('');
    }
  }, [highlightedTaskId, tasks, technicians, authenticatedTechIds]);

  // Ensure work order deep links for completed tasks expire and do not activate
  useEffect(() => {
    if (!highlightedTaskId || tasks.length === 0) return;
    const target = tasks.find(
      (t) =>
        t.id.toLowerCase() === highlightedTaskId.toLowerCase() ||
        normalizeTaskId(t.id).toLowerCase() === normalizeTaskId(highlightedTaskId).toLowerCase()
    );
    if (target && (target.status === 'completado' || target.status === 'cancelado')) {
      setHighlightedTaskId(null);
      addToast(
        'Orden Completada',
        `La orden #${target.id.slice(0, 8).toUpperCase()} ya fue completada y cerrada. El enlace directo ha expirado; puedes consultarla navegando en la app.`,
        'info'
      );
    }
  }, [highlightedTaskId, tasks]);

  // Ref to track broadcast ID to prevent duplicate chime sound
  const lastBroadcastIdRef = useRef<string | null>(null);

  // Initial Data Fetch & Periodic Real-Time Synchronization (Polling backup + SSE for TVs)
  useEffect(() => {
    let isMounted = true;
    let isSyncing = false;

    async function syncData() {
      if (isSyncing) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      isSyncing = true;
      try {
        const [fetchedTasks, fetchedTechs, fetchedCoords, fetchedAdmins, fetchedParts, activeBc, fetchedMachines, fetchedMaintenances, fetchedLogs] = await Promise.all([
          fetchTasks(),
          fetchTechnicians(),
          fetchCoordinators(),
          fetchAdmins(),
          fetchParts(),
          fetchActiveBroadcast(),
          fetchMachines(),
          fetchMachineMaintenances(),
          fetchMachineMaintenanceLogs()
        ]);

        if (!isMounted) return;

        if (fetchedTasks.length > 0 || fetchedTechs.length > 0 || fetchedCoords.length > 0 || fetchedAdmins.length > 0) {
          setIsConnected(true);
        }

        setAdmins((prev) => (JSON.stringify(prev) === JSON.stringify(fetchedAdmins) ? prev : fetchedAdmins));

        setTasks((prev) => {
          const cleanFetched = dedupeTasksList(fetchedTasks.filter((t) => !isTaskDeleted(t.id)));
          const cleanPrev = dedupeTasksList(prev.filter((t) => !isTaskDeleted(t.id)));

          // Reconcile with pendingStatusUpdatesRef & pendingSubTaskUpdatesRef to prevent stale network data from reverting optimistic updates
          const now = Date.now();
          const reconciledTasks = cleanFetched.map((ft) => {
            const canId = normalizeTaskId(ft.id);
            const pending = pendingStatusUpdatesRef.current.get(canId) || pendingStatusUpdatesRef.current.get(ft.id);
            const subPending = pendingSubTaskUpdatesRef.current.get(canId) || pendingSubTaskUpdatesRef.current.get(ft.id);
            const stillQueuedForCloud = isTaskPendingCloudSync(ft.id);
            let nextTask = ft;
            if (pending) {
              if (now - pending.timestamp < 45000 || stillQueuedForCloud) {
                if (nextTask.status !== pending.status) {
                  const localTask = cleanPrev.find((p) => normalizeTaskId(p.id) === canId);
                  nextTask = localTask
                    ? { ...nextTask, status: pending.status, completedAt: localTask.completedAt, startedAt: localTask.startedAt, pausedAt: localTask.pausedAt, pauseReason: localTask.pauseReason, pauseCategory: localTask.pauseCategory, closedByTechId: localTask.closedByTechId, closedByName: localTask.closedByName, completedTechIds: localTask.completedTechIds || nextTask.completedTechIds, logs: localTask.logs || nextTask.logs }
                    : { ...nextTask, status: pending.status };
                } else {
                  pendingStatusUpdatesRef.current.delete(canId);
                  pendingStatusUpdatesRef.current.delete(ft.id);
                }
              } else {
                pendingStatusUpdatesRef.current.delete(canId);
                pendingStatusUpdatesRef.current.delete(ft.id);
              }
            }
            if (subPending) {
              const incomingIds = JSON.stringify(nextTask.completedTechIds || []);
              const pendingIds = JSON.stringify(subPending.completedTechIds || []);
              const incomingTimes = JSON.stringify(nextTask.techCompletedAt || {});
              const pendingTimes = JSON.stringify(subPending.techCompletedAt || {});
              if (now - subPending.timestamp < 45000 || stillQueuedForCloud) {
                if (incomingIds !== pendingIds || (subPending.techCompletedAt && incomingTimes !== pendingTimes)) {
                  const localTask = cleanPrev.find((p) => normalizeTaskId(p.id) === canId);
                  nextTask = {
                    ...nextTask,
                    completedTechIds: subPending.completedTechIds,
                    ...(subPending.techCompletedAt ? { techCompletedAt: subPending.techCompletedAt } : {}),
                    ...(localTask?.logs ? { logs: localTask.logs } : {})
                  };
                } else {
                  pendingSubTaskUpdatesRef.current.delete(canId);
                  pendingSubTaskUpdatesRef.current.delete(ft.id);
                }
              } else {
                pendingSubTaskUpdatesRef.current.delete(canId);
                pendingSubTaskUpdatesRef.current.delete(ft.id);
              }
            }
            return nextTask;
          });

          // Preserve ALL non-deleted existing tasks and prevent stale remote snapshots from reverting newer local state
          const mergedMap = new Map<string, Task>();
          for (const pt of cleanPrev) {
            if (pt?.id && !isTaskDeleted(pt.id)) {
              mergedMap.set(normalizeTaskId(pt.id), pt);
            }
          }
          for (const rt of reconciledTasks) {
            if (rt?.id && !isTaskDeleted(rt.id)) {
              const canKey = normalizeTaskId(rt.id);
              const existingPt = mergedMap.get(canKey);
              if (!existingPt) {
                mergedMap.set(canKey, rt);
              } else {
                const ptTime = new Date(existingPt.updatedAt || existingPt.createdAt || 0).getTime();
                const rtTime = new Date(rt.updatedAt || rt.createdAt || 0).getTime();
                const ptDone = isTaskCompleted(existingPt.status);
                const rtDone = isTaskCompleted(rt.status);
                if (rtTime > ptTime || (rtTime === ptTime && rtDone && !ptDone)) {
                  mergedMap.set(canKey, rt);
                }
              }
            }
          }
          // Reinforce any recently created/edited task still within the protection window
          recentlyProtectedTasksRef.current.forEach((entry, key) => {
            if (isTaskDeleted(key) || now - entry.timestamp > 60000) {
              recentlyProtectedTasksRef.current.delete(key);
              return;
            }
            const canKey = normalizeTaskId(key);
            const existingMerged = mergedMap.get(canKey);
            if (!existingMerged) {
              mergedMap.set(canKey, entry.task);
            } else {
              const protectedTime = new Date(entry.task.updatedAt || entry.task.createdAt || 0).getTime();
              const existingTime = new Date(existingMerged.updatedAt || existingMerged.createdAt || 0).getTime();
              if (protectedTime >= existingTime || isTaskPendingCloudSync(canKey)) {
                const existingLogs = Array.isArray(existingMerged.logs) ? existingMerged.logs : [];
                const protectedLogs = Array.isArray(entry.task.logs) ? entry.task.logs : [];
                const mergedLogsMap = new Map<string, ActivityLog>();
                [...existingLogs, ...protectedLogs].forEach((l) => {
                  if (l?.id) mergedLogsMap.set(l.id, l);
                });
                mergedMap.set(canKey, {
                  ...existingMerged,
                  ...entry.task,
                  logs: Array.from(mergedLogsMap.values())
                });
              }
            }
          });

          const finalDeduped = dedupeTasksList(Array.from(mergedMap.values()));
          finalDeduped.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          if (JSON.stringify(cleanPrev) === JSON.stringify(finalDeduped)) return cleanPrev;
          return finalDeduped;
        });
        setTechnicians((prev) => {
          const sanitizedIncoming = fetchedTechs
            .filter((t) => t?.id && !isTechDeleted(t.id))
            .map(sanitizeTechnicianRecord);
          if (sanitizedIncoming.length === 0) {
            const survivingPrev = prev.filter((t) => t?.id && !isTechDeleted(t.id));
            return survivingPrev.length === prev.length ? prev : survivingPrev;
          }
          if (JSON.stringify(prev) === JSON.stringify(sanitizedIncoming)) return prev;
          return sanitizedIncoming;
        });
        setCoordinators((prev) => {
          if (fetchedCoords.length === 0 && prev.length > 0) return prev;
          if (JSON.stringify(prev) === JSON.stringify(fetchedCoords)) return prev;
          return fetchedCoords;
        });
        setAuthenticatedCoordinator((prevCoord) => {
          if (!prevCoord) return null;
          if (fetchedCoords.length === 0) return prevCoord;
          const match = fetchedCoords.find((c) => c.id === prevCoord.id);
          if (!match || match.status === 'inactivo') {
            setCoordinatorToken(null);
            setCoordinatorSessionToken(null);
            return null;
          }
          return JSON.stringify(match) === JSON.stringify(prevCoord) ? prevCoord : match;
        });
        setAuthenticatedTechIds((prevAuth) => {
          if (prevAuth.length === 0) return prevAuth;
          const validIds = new Set(fetchedTechs.map((t) => t.id));
          const filtered = prevAuth.filter((id) => validIds.has(id));
          if (filtered.length !== prevAuth.length) {
            try {
              sessionStorage.setItem('authenticated_tech_ids', JSON.stringify(filtered));
              if (filtered.length === 0) {
                sessionStorage.removeItem('active_tech_id');
              }
            } catch {}
            return filtered;
          }
          return prevAuth;
        });
        setParts((prev) => {
          if (fetchedParts.length === 0 && prev.length > 0) return prev;
          if (JSON.stringify(prev) === JSON.stringify(fetchedParts)) return prev;
          return fetchedParts;
        });
        setMachines((prev) => {
          if (fetchedMachines.length === 0 && prev.length > 0) return prev;
          if (JSON.stringify(prev) === JSON.stringify(fetchedMachines)) return prev;
          return fetchedMachines;
        });
        setMachineMaintenances((prev) => {
          if (fetchedMaintenances.length === 0 && prev.length > 0) return prev;
          if (JSON.stringify(prev) === JSON.stringify(fetchedMaintenances)) return prev;
          return fetchedMaintenances;
        });
        setMachineLogs((prev) => {
          if (fetchedLogs.length === 0 && prev.length > 0) return prev;
          if (JSON.stringify(prev) === JSON.stringify(fetchedLogs)) return prev;
          return fetchedLogs;
        });

        if (activeBc) {
          if (lastBroadcastIdRef.current !== activeBc.id) {
            lastBroadcastIdRef.current = activeBc.id;
            setBroadcastMessage(activeBc);
            playNotificationSound('broadcast');
            addToast('Anuncio en Vivo TV', activeBc.message, 'broadcast');
          }
        } else {
          if (lastBroadcastIdRef.current) {
            lastBroadcastIdRef.current = null;
            setBroadcastMessage(null);
          }
        }
      } catch (err) {
        if (isMounted) {
          setIsConnected(false);
        }
      } finally {
        isSyncing = false;
        const nowFlush = Date.now();
        if (getPendingSyncCount() > 0 && !isFirestoreWritePaused() && nowFlush - lastAutoFlushAtRef.current >= 20000) {
          lastAutoFlushAtRef.current = nowFlush;
          flushPendingCloudSyncs(latestSyncDataRef.current).catch(() => {});
        }
      }
    }

    // Initial load + hydrate cloud settings & ensure all local/backend data is backed up in Firestore
    hydrateSystemSettingsFromCloud()
      .then((hydrated) => {
        if (!isMounted) return;
        if (hydrated?.appPreferences?.darkMode !== undefined) {
          const savedDark = localStorage.getItem('app_dark_mode');
          if (savedDark !== null) {
            const nextDark = savedDark === 'true';
            setIsDarkMode((prev) => {
              if (prev !== nextDark) {
                skipNextDarkSyncRef.current = true;
              }
              return nextDark;
            });
          }
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tallertv-cloud-settings-hydrated', { detail: hydrated }));
        }
      })
      .catch(() => {});

    let lastSyncRunAt = 0;
    const triggerSync = (force = false) => {
      const nowMs = Date.now();
      if (!force && nowMs - lastSyncRunAt < 1500) return;
      lastSyncRunAt = nowMs;
      syncData().catch(() => {});
    };
    triggerSyncRef.current = triggerSync;

    triggerSync(true);

    // Real-time Firestore listener for dynamic Work Schedule changes
    const unsubscribeWorkSchedule = subscribeToWorkScheduleChanges();

    // Fallback polling interval (every 20s) — real-time sync is handled instantaneously via Firestore onSnapshot + SSE + foreground resync
    const pollInterval = setInterval(() => triggerSync(true), 20000);

    return () => {
      isMounted = false;
      triggerSyncRef.current = null;
      unsubscribeWorkSchedule();
      clearInterval(pollInterval);
    };
  }, []);

  // Re-sync immediately when switching into Técnico/Coordinador/TV/Visor role so latest orders arrive at once
  useEffect(() => {
    setActiveSoundRole(currentRole);
    if (currentRole === 'tecnico' || currentRole === 'coordinador' || currentRole === 'tv' || currentRole === 'visor') {
      triggerSyncRef.current?.();
    }
  }, [currentRole]);

  // Set up SSE Event Listener for Instant Real-Time Updates (<100ms)
  useEffect(() => {
    const unsubscribe = setupSSEEventListener({
      onConnectionChange: (connected) => {
        setIsConnected(connected);
      },
      onInitSync: (data) => {
        setIsConnected(true);
        if (data.tasks) {
          setTasks((prev) => {
            const cleanDataTasks = dedupeTasksList(data.tasks.filter((t: Task) => !isTaskDeleted(t.id)));
            const cleanPrev = dedupeTasksList(prev.filter((t) => !isTaskDeleted(t.id)));
            const now = Date.now();
            const reconciled = cleanDataTasks.map((dt: Task) => {
              const canId = normalizeTaskId(dt.id);
              const pending = pendingStatusUpdatesRef.current.get(canId) || pendingStatusUpdatesRef.current.get(dt.id);
              const subPending = pendingSubTaskUpdatesRef.current.get(canId) || pendingSubTaskUpdatesRef.current.get(dt.id);
              let nextTask = dt;
              if (pending && (now - pending.timestamp < 45000 || isTaskPendingCloudSync(dt.id)) && nextTask.status !== pending.status) {
                const localTask = cleanPrev.find((p) => normalizeTaskId(p.id) === canId);
                nextTask = localTask
                  ? { ...nextTask, status: pending.status, completedAt: localTask.completedAt, startedAt: localTask.startedAt, pausedAt: localTask.pausedAt, pauseReason: localTask.pauseReason, pauseCategory: localTask.pauseCategory, closedByTechId: localTask.closedByTechId, closedByName: localTask.closedByName, completedTechIds: localTask.completedTechIds || nextTask.completedTechIds, logs: localTask.logs || nextTask.logs }
                  : { ...nextTask, status: pending.status };
              }
              if (subPending && (now - subPending.timestamp < 45000 || isTaskPendingCloudSync(dt.id))) {
                if (
                  JSON.stringify(nextTask.completedTechIds || []) !== JSON.stringify(subPending.completedTechIds || []) ||
                  (subPending.techCompletedAt && JSON.stringify(nextTask.techCompletedAt || {}) !== JSON.stringify(subPending.techCompletedAt))
                ) {
                  nextTask = {
                    ...nextTask,
                    completedTechIds: subPending.completedTechIds,
                    ...(subPending.techCompletedAt ? { techCompletedAt: subPending.techCompletedAt } : {})
                  };
                }
              }
              return nextTask;
            });
            // MERGE Express init_sync tasks with existing state/Firestore tasks rather than replacing wholesale
            const finalDeduped = dedupeTasksList([...cleanPrev, ...reconciled]);
            finalDeduped.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
            return JSON.stringify(cleanPrev) === JSON.stringify(finalDeduped) ? cleanPrev : finalDeduped;
          });
        }
        if (data.technicians) {
          setTechnicians((prev) => {
            const map = new Map<string, Technician>();
            for (const pt of prev) {
              if (pt?.id && !isTechDeleted(pt.id)) map.set(pt.id, sanitizeTechnicianRecord(pt));
            }
            for (const dt of data.technicians!) {
              if (dt?.id && !isTechDeleted(dt.id)) {
                const clean = sanitizeTechnicianRecord(dt);
                const existing = map.get(clean.id);
                map.set(clean.id, existing ? { ...existing, ...clean } : clean);
              }
            }
            const next = Array.from(map.values());
            return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
          });
        }
        if (data.admins) {
          setAdmins((prev) => (JSON.stringify(prev) === JSON.stringify(data.admins) ? prev : data.admins!));
        }
        if (data.coordinators && data.coordinators.length > 0) {
          setCoordinators((prev) => {
            const merged = data.coordinators!.map((c) => {
              if (c.phone) return c;
              const prevMatch = prev.find((p) => p.id === c.id);
              return prevMatch?.phone && c.hasPhone ? { ...c, phone: prevMatch.phone } : c;
            });
            return JSON.stringify(prev) === JSON.stringify(merged) ? prev : merged;
          });
          setAuthenticatedCoordinator((prevCoord) => {
            if (!prevCoord) return null;
            const match = data.coordinators!.find((c) => c.id === prevCoord.id);
            if (!match || match.status === 'inactivo') {
              setCoordinatorToken(null);
              setCoordinatorSessionToken(null);
              return null;
            }
            const nextMatch =
              !match.phone && match.hasPhone && prevCoord.phone
                ? { ...match, phone: prevCoord.phone }
                : match;
            return JSON.stringify(nextMatch) === JSON.stringify(prevCoord) ? prevCoord : nextMatch;
          });
        }
        if (data.activeBroadcast) {
          if (lastBroadcastIdRef.current !== data.activeBroadcast.id) {
            lastBroadcastIdRef.current = data.activeBroadcast.id;
            setBroadcastMessage(data.activeBroadcast);
            playNotificationSound('broadcast');
          }
        }
      },
      onTaskCreated: (newTask) => {
        if (isTaskDeleted(newTask.id)) return;
        const canNew = normalizeTaskId(newTask.id);
        setTasks((prev) => dedupeTasksList([newTask, ...prev.filter((t) => normalizeTaskId(t.id) !== canNew && !isTaskDeleted(t.id))]));
        playNotificationSound('created');
        addToast('Nueva Tarea Registrada', `Tarea "${newTask.title}" agregada al sistema.`, 'info');
      },
      onTaskUpdated: (updatedTask, previousStatus) => {
        if (isTaskDeleted(updatedTask.id)) return;
        const canId = normalizeTaskId(updatedTask.id);
        const pending = pendingStatusUpdatesRef.current.get(canId) || pendingStatusUpdatesRef.current.get(updatedTask.id);
        const subPending = pendingSubTaskUpdatesRef.current.get(canId) || pendingSubTaskUpdatesRef.current.get(updatedTask.id);
        const now = Date.now();
        let nextUpdatedTask = updatedTask;
        if (pending) {
          if ((now - pending.timestamp < 45000 || isTaskPendingCloudSync(updatedTask.id)) && nextUpdatedTask.status !== pending.status) {
            setTasks((prev) =>
              dedupeTasksList(
                prev
                  .filter((t) => !isTaskDeleted(t.id))
                  .map((t) => (normalizeTaskId(t.id) === canId ? { ...nextUpdatedTask, status: pending.status, completedAt: t.completedAt, pausedAt: t.pausedAt, pauseReason: t.pauseReason, pauseCategory: t.pauseCategory, closedByTechId: t.closedByTechId, closedByName: t.closedByName, completedTechIds: subPending ? subPending.completedTechIds : t.completedTechIds } : t))
              )
            );
            return;
          } else {
            pendingStatusUpdatesRef.current.delete(canId);
            pendingStatusUpdatesRef.current.delete(updatedTask.id);
          }
        }
        if (subPending) {
          if (now - subPending.timestamp < 45000 || isTaskPendingCloudSync(updatedTask.id)) {
            if (
              JSON.stringify(nextUpdatedTask.completedTechIds || []) !== JSON.stringify(subPending.completedTechIds || []) ||
              (subPending.techCompletedAt && JSON.stringify(nextUpdatedTask.techCompletedAt || {}) !== JSON.stringify(subPending.techCompletedAt))
            ) {
              nextUpdatedTask = {
                ...nextUpdatedTask,
                completedTechIds: subPending.completedTechIds,
                ...(subPending.techCompletedAt ? { techCompletedAt: subPending.techCompletedAt } : {})
              };
            } else {
              pendingSubTaskUpdatesRef.current.delete(canId);
              pendingSubTaskUpdatesRef.current.delete(updatedTask.id);
            }
          } else {
            pendingSubTaskUpdatesRef.current.delete(canId);
            pendingSubTaskUpdatesRef.current.delete(updatedTask.id);
          }
        }
        setTasks((prev) => {
          const cleanPrev = prev.filter((t) => !isTaskDeleted(t.id));
          const exists = cleanPrev.some((t) => normalizeTaskId(t.id) === canId);
          const next = exists
            ? cleanPrev.map((t) => (normalizeTaskId(t.id) === canId ? nextUpdatedTask : t))
            : [nextUpdatedTask, ...cleanPrev];
          return dedupeTasksList(next);
        });
        if (updatedTask.status === 'completado' && previousStatus !== 'completado') {
          playNotificationSound('completed');
          addToast('¡Tarea Completada!', `"${updatedTask.title}" ha sido finalizada con éxito.`, 'success');
        } else if (updatedTask.priority === 'urgente') {
          playNotificationSound('urgent');
          addToast('Actualización Urgente', `Tarea "${updatedTask.title}" fue actualizada.`, 'warning');
        } else {
          playNotificationSound('created');
          addToast('Tarea Actualizada', `"${updatedTask.title}" cambió de estatus.`, 'info');
        }
      },
      onTaskDeleted: (taskId, taskTitle) => {
        const canId = normalizeTaskId(taskId);
        recentlyProtectedTasksRef.current.delete(taskId);
        pendingStatusUpdatesRef.current.delete(canId);
        pendingStatusUpdatesRef.current.delete(taskId);
        setTasks((prev) => prev.filter((t) => normalizeTaskId(t.id) !== canId));
        addToast('Tarea Eliminada', `"${taskTitle}" ha sido eliminada.`, 'warning');
      },
      onLogAdded: (taskId, log) => {
        if (isTaskDeleted(taskId)) return;
        const canId = normalizeTaskId(taskId);
        setTasks((prev) =>
          prev.map((t) => {
            if (normalizeTaskId(t.id) !== canId) return t;
            const currentLogs = Array.isArray(t.logs) ? t.logs : [];
            if (currentLogs.some((l) => l.id === log.id)) return t;
            return { ...t, logs: [...currentLogs, log], updatedAt: new Date().toISOString() };
          })
        );
      },
      onTasksUpdated: (cloudTasks) => {
        setTasks((prev) => {
          const cleanCloud = dedupeTasksList(cloudTasks.filter((ct) => !isTaskDeleted(ct.id)));
          const cleanPrev = dedupeTasksList(prev.filter((p) => !isTaskDeleted(p.id)));
          const now = Date.now();
          const reconciledTasks = cleanCloud.map((ct) => {
            const canId = normalizeTaskId(ct.id);
            const pending = pendingStatusUpdatesRef.current.get(canId) || pendingStatusUpdatesRef.current.get(ct.id);
            const subPending = pendingSubTaskUpdatesRef.current.get(canId) || pendingSubTaskUpdatesRef.current.get(ct.id);
            const stillQueuedForCloud = isTaskPendingCloudSync(ct.id);
            let nextTask = ct;
            if (pending) {
              if (now - pending.timestamp < 45000 || stillQueuedForCloud) {
                if (nextTask.status !== pending.status) {
                  const localTask = cleanPrev.find((p) => normalizeTaskId(p.id) === canId);
                  nextTask = localTask
                    ? { ...nextTask, status: pending.status, completedAt: localTask.completedAt, startedAt: localTask.startedAt, pausedAt: localTask.pausedAt, pauseReason: localTask.pauseReason, pauseCategory: localTask.pauseCategory, closedByTechId: localTask.closedByTechId, closedByName: localTask.closedByName, completedTechIds: localTask.completedTechIds || nextTask.completedTechIds, logs: localTask.logs || nextTask.logs }
                    : { ...nextTask, status: pending.status };
                } else {
                  pendingStatusUpdatesRef.current.delete(canId);
                  pendingStatusUpdatesRef.current.delete(ct.id);
                }
              } else {
                pendingStatusUpdatesRef.current.delete(canId);
                pendingStatusUpdatesRef.current.delete(ct.id);
              }
            }
            if (subPending) {
              const incomingIds = JSON.stringify(nextTask.completedTechIds || []);
              const pendingIds = JSON.stringify(subPending.completedTechIds || []);
              const incomingTimes = JSON.stringify(nextTask.techCompletedAt || {});
              const pendingTimes = JSON.stringify(subPending.techCompletedAt || {});
              if (now - subPending.timestamp < 45000 || stillQueuedForCloud) {
                if (incomingIds !== pendingIds || (subPending.techCompletedAt && incomingTimes !== pendingTimes)) {
                  const localTask = cleanPrev.find((p) => normalizeTaskId(p.id) === canId);
                  nextTask = {
                    ...nextTask,
                    completedTechIds: subPending.completedTechIds,
                    ...(subPending.techCompletedAt ? { techCompletedAt: subPending.techCompletedAt } : {}),
                    ...(localTask?.logs ? { logs: localTask.logs } : {})
                  };
                } else {
                  pendingSubTaskUpdatesRef.current.delete(canId);
                  pendingSubTaskUpdatesRef.current.delete(ct.id);
                }
              } else {
                pendingSubTaskUpdatesRef.current.delete(canId);
                pendingSubTaskUpdatesRef.current.delete(ct.id);
              }
            }
            return nextTask;
          });

          // Preserve all non-deleted existing tasks so stale snapshots NEVER overwrite newer tasks
          const mergedMap = new Map<string, Task>();
          for (const pt of cleanPrev) {
            if (pt?.id && !isTaskDeleted(pt.id)) {
              mergedMap.set(normalizeTaskId(pt.id), pt);
            }
          }
          for (const rt of reconciledTasks) {
            if (rt?.id && !isTaskDeleted(rt.id)) {
              const canKey = normalizeTaskId(rt.id);
              const existingPt = mergedMap.get(canKey);
              if (!existingPt) {
                mergedMap.set(canKey, rt);
              } else {
                const ptTime = new Date(existingPt.updatedAt || existingPt.createdAt || 0).getTime();
                const rtTime = new Date(rt.updatedAt || rt.createdAt || 0).getTime();
                const ptDone = isTaskCompleted(existingPt.status);
                const rtDone = isTaskCompleted(rt.status);
                if (rtTime > ptTime || (rtTime === ptTime && rtDone && !ptDone)) {
                  mergedMap.set(canKey, rt);
                }
              }
            }
          }
          recentlyProtectedTasksRef.current.forEach((entry, key) => {
            if (isTaskDeleted(key) || now - entry.timestamp > 60000) {
              recentlyProtectedTasksRef.current.delete(key);
              return;
            }
            const canKey = normalizeTaskId(key);
            const existingMerged = mergedMap.get(canKey);
            if (!existingMerged) {
              mergedMap.set(canKey, entry.task);
            } else {
              const protectedTime = new Date(entry.task.updatedAt || entry.task.createdAt || 0).getTime();
              const existingTime = new Date(existingMerged.updatedAt || existingMerged.createdAt || 0).getTime();
              if (protectedTime >= existingTime || isTaskPendingCloudSync(canKey)) {
                const existingLogs = Array.isArray(existingMerged.logs) ? existingMerged.logs : [];
                const protectedLogs = Array.isArray(entry.task.logs) ? entry.task.logs : [];
                const mergedLogsMap = new Map<string, ActivityLog>();
                [...existingLogs, ...protectedLogs].forEach((l) => {
                  if (l?.id) mergedLogsMap.set(l.id, l);
                });
                mergedMap.set(canKey, {
                  ...existingMerged,
                  ...entry.task,
                  logs: Array.from(mergedLogsMap.values())
                });
              }
            }
          });

          const finalDeduped = dedupeTasksList(Array.from(mergedMap.values()));
          finalDeduped.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          if (JSON.stringify(cleanPrev) === JSON.stringify(finalDeduped)) return cleanPrev;
          return finalDeduped;
        });
      },
      onTechniciansUpdated: (newTechs) => {
        const sanitized = newTechs
          .filter((t) => t?.id && !isTechDeleted(t.id))
          .map(sanitizeTechnicianRecord);
        setTechnicians((prev) => {
          if (sanitized.length === 0) {
            const survivingPrev = prev.filter((t) => t?.id && !isTechDeleted(t.id));
            return survivingPrev.length === prev.length ? prev : survivingPrev;
          }
          return JSON.stringify(prev) === JSON.stringify(sanitized) ? prev : sanitized;
        });
        setAuthenticatedTechIds((prevAuth) => {
          if (prevAuth.length === 0) return prevAuth;
          const validIds = new Set(sanitized.map((t) => t.id));
          const filtered = prevAuth.filter((id) => validIds.has(id));
          if (filtered.length !== prevAuth.length) {
            try {
              sessionStorage.setItem('authenticated_tech_ids', JSON.stringify(filtered));
              if (filtered.length === 0) {
                sessionStorage.removeItem('active_tech_id');
              }
            } catch {}
            return filtered;
          }
          return prevAuth;
        });
      },
      onAdminsUpdated: (newAdmins) => {
        setAdmins((prev) => (JSON.stringify(prev) === JSON.stringify(newAdmins) ? prev : newAdmins));
      },
      onCoordinatorsUpdated: (newCoords) => {
        setCoordinators((prev) => {
          if (newCoords.length === 0 && prev.length > 0) return prev;
          return newCoords.map((c) => {
            if (c.phone) return c;
            const prevMatch = prev.find((p) => p.id === c.id);
            return prevMatch?.phone && c.hasPhone ? { ...c, phone: prevMatch.phone } : c;
          });
        });
        setAuthenticatedCoordinator((prevCoord) => {
          if (!prevCoord) return null;
          if (newCoords.length === 0) return prevCoord;
          const match = newCoords.find((c) => c.id === prevCoord.id);
          if (!match || match.status === 'inactivo') {
            setCoordinatorToken(null);
            setCoordinatorSessionToken(null);
            return null;
          }
          const nextMatch =
            !match.phone && match.hasPhone && prevCoord.phone
              ? { ...match, phone: prevCoord.phone }
              : match;
          return JSON.stringify(nextMatch) === JSON.stringify(prevCoord) ? prevCoord : nextMatch;
        });
      },
      onPartsUpdated: (newParts) => {
        setParts(newParts);
      },
      onTVBroadcast: (broadcast) => {
        lastBroadcastIdRef.current = broadcast.id;
        setBroadcastMessage(broadcast);
        playNotificationSound('broadcast');
        addToast('Anuncio en Vivo TV', broadcast.message, 'broadcast');
        if (broadcast.durationSeconds && broadcast.durationSeconds > 0) {
          setTimeout(() => {
            setBroadcastMessage((curr) => (curr?.id === broadcast.id ? null : curr));
          }, broadcast.durationSeconds * 1000);
        }
      },
      onTVBroadcastCleared: () => {
        lastBroadcastIdRef.current = null;
        setBroadcastMessage(null);
      }
    });

    return () => unsubscribe();
  }, []);

  const [isCloudSyncing, setIsCloudSyncing] = useState(false);

  const handleFullCloudSync = useCallback(async (silent = false) => {
    if (isCloudSyncing) return;
    setIsCloudSyncing(true);
    try {
      const result = await syncAllAppDataToCloud({
        tasks,
        technicians,
        parts,
        machines,
        machineMaintenances,
        machineLogs
      });
      if (!silent) {
        if (result.success) {
          addToast(
            'Respaldo Completo en Base de Datos',
            `Todo guardado en la nube: ${result.counts.tasks} órdenes, ${result.counts.technicians} técnicos, ${result.counts.parts} piezas, ${result.counts.machines} máquinas, ${result.counts.maintenances} rutinas y ${result.counts.settings} configuraciones.`,
            'success'
          );
        } else if (result.quotaExhausted) {
          addToast(
            'Cuota Diaria de Firestore Alcanzada',
            'Se alcanzó el límite gratuito diario de escrituras en Firestore (se restablece mañana a las 00:00 UTC). Tus datos siguen guardados en el servidor local y navegador sin pérdida.',
            'warning'
          );
        } else {
          addToast(
            'Respaldo Parcial (Reintento Activo)',
            `Se guardaron los datos disponibles en la nube, con ${result.errors.length} avisos pendientes de reconexión.`,
            'warning'
          );
        }
      }
    } catch (err) {
      if (!silent) {
        addToast('Error al Respaldar', 'No se pudo completar el respaldo en la base de datos. Se reintentará al reconectar.', 'warning');
      }
    } finally {
      setIsCloudSyncing(false);
    }
  }, [isCloudSyncing, tasks, technicians, parts, machines, machineMaintenances, machineLogs]);

  // Keep latestSyncDataRef updated and automatically flush pending local writes when returning to foreground or coming online
  useEffect(() => {
    latestSyncDataRef.current = {
      tasks,
      technicians,
      parts,
      machines,
      machineMaintenances,
      machineLogs
    };
  }, [tasks, technicians, parts, machines, machineMaintenances, machineLogs]);

  useEffect(() => {
    const handleOnlineOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (getPendingSyncCount() > 0 && !isFirestoreWritePaused()) {
        flushPendingCloudSyncs({
          tasks,
          technicians,
          parts,
          machines,
          machineMaintenances,
          machineLogs
        }).catch(() => {});
      }
      triggerSyncRef.current?.();
    };

    const handleQuotaPaused = () => {
      addToast(
        'Límite Diario de Escritura en Firestore',
        'Se alcanzó la cuota diaria gratuita de escrituras en Firestore (se restablece mañana). Todos tus cambios se siguen guardando de forma segura en el servidor local y navegador.',
        'warning'
      );
    };

    window.addEventListener('online', handleOnlineOrVisible);
    window.addEventListener('focus', handleOnlineOrVisible);
    document.addEventListener('visibilitychange', handleOnlineOrVisible);
    window.addEventListener('tallertv-firestore-quota-paused', handleQuotaPaused);
    return () => {
      window.removeEventListener('online', handleOnlineOrVisible);
      window.removeEventListener('focus', handleOnlineOrVisible);
      document.removeEventListener('visibilitychange', handleOnlineOrVisible);
      window.removeEventListener('tallertv-firestore-quota-paused', handleQuotaPaused);
    };
  }, [tasks, technicians, parts, machines, machineMaintenances, machineLogs]);

  // WhatsApp Automated Notification Dispatcher
  // Tracks notified task-technician pairs to avoid duplicate dispatches
  const notifiedAssignmentsRef = useRef<Set<string>>(new Set());
  const prevTaskAssignmentsRef = useRef<Map<string, string[]>>(new Map());
  // Tracks notified task completions sent to owner Admin
  const notifiedCompletionsRef = useRef<Set<string>>(new Set());

  // Load previously notified assignments and completions from storage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('tallertv_notified_assignments');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          notifiedAssignmentsRef.current = new Set(parsed);
        }
      }
      const storedCompletions = localStorage.getItem('tallertv_notified_completions');
      if (storedCompletions) {
        const parsedComp = JSON.parse(storedCompletions);
        if (Array.isArray(parsedComp)) {
          notifiedCompletionsRef.current = new Set(parsedComp);
        }
      }
    } catch (e) {
      console.warn('Could not read notified assignments cache', e);
    }
  }, []);

  // Tracks recent completion dispatches to prevent accidental double-tap within 4 seconds
  const recentCompletionDispatchRef = useRef<Map<string, number>>(new Map());

  /**
   * Dispatches WhatsApp notification when a task is assigned to a technician.
   * CRITICAL: Strictly limited to Admin/Coordinator role. Technicians must NEVER send orders to other team members.
   */
  const autoNotifyTechnicianOnAssignment = useCallback((task: Task, tech: Technician, force = false) => {
    if (currentRole !== 'admin' && currentRole !== 'coordinador') return false;
    if (!task || !tech) return false;
    const dedupeKey = `${task.id}_${tech.id}`;

    if (!force) {
      if (notifiedAssignmentsRef.current.has(dedupeKey)) {
        return false;
      }
      if (task.notifiedTechIds && task.notifiedTechIds.includes(tech.id)) {
        notifiedAssignmentsRef.current.add(dedupeKey);
        return false;
      }
    }

    // Register notification
    notifiedAssignmentsRef.current.add(dedupeKey);
    try {
      const arr = Array.from(notifiedAssignmentsRef.current);
      localStorage.setItem('tallertv_notified_assignments', JSON.stringify(arr.slice(-300)));
    } catch (e) {}

    // Build structured message and fetch effective client mode (auto-detects mobile devices, never blocked by copy_only)
    const message = buildTaskWhatsAppMessage(task, tech);
    const clientMode = getEffectiveAutoWhatsAppClientMode();

    // Dispatch WhatsApp synchronously
    const result = openWhatsAppChat(tech.phone, message, clientMode);

    if (!result.opened && result.fallbackUrl) {
      setPendingWhatsAppPrompt({
        title: `Enviar Orden a ${tech.name}`,
        recipientLabel: `${tech.name}${tech.phone ? ` (${tech.phone})` : ''}`,
        phone: tech.phone || 'Sin número guardado',
        message,
        url: result.fallbackUrl
      });
    }

    addToast(
      'WhatsApp Listo para Técnico',
      `Notificación de "${task.title}" dirigida a ${tech.name}.`,
      'success'
    );
    return true;
  }, [currentRole]);

  /**
   * Dispatches WhatsApp notification strictly to the owner Administrator of the work order
   * (Donato or Juan) when a technician completes the order.
   */
  const autoNotifyAdminOnTaskCompleted = useCallback((task: Partial<Task>, completedByAuthor?: string) => {
    if (!task || !task.id) return false;
    if (!isAutoNotifyAdminOnCompletionEnabled()) return false;
    if (task.status !== 'completado') return false;

    const now = Date.now();
    const lastSent = recentCompletionDispatchRef.current.get(task.id) || 0;
    if (now - lastSent < 4000) {
      return false;
    }
    recentCompletionDispatchRef.current.set(task.id, now);

    notifiedCompletionsRef.current.add(task.id);
    try {
      const arr = Array.from(notifiedCompletionsRef.current);
      localStorage.setItem('tallertv_notified_completions', JSON.stringify(arr.slice(-300)));
    } catch (e) {}

    const effectiveAuthor = completedByAuthor || task.assignedToName || 'Técnico';
    const message = buildTaskCompletedAdminWhatsAppMessage(task, effectiveAuthor);
    const clientMode = getEffectiveAutoWhatsAppClientMode();

    const dispatchToPhone = (rawPhone: string, ownerName: string) => {
      const resolvedPhone = cleanPhoneNumber(rawPhone);
      if (!resolvedPhone) {
        addToast(
          'Sin Teléfono de Administrador',
          `${ownerName} aún no tiene teléfono registrado para recibir avisos por WhatsApp.`,
          'info'
        );
        return false;
      }

      let result: ReturnType<typeof openWhatsAppChat> | null = null;
      try {
        result = openWhatsAppChat(resolvedPhone, message, clientMode);
      } catch (err) {
        console.error('Error dispatching auto WhatsApp notification to Admin:', err);
      }

      const wasSentCorrectly = Boolean(result && result.opened && (result.url || result.mode === 'copy_only'));
      if (wasSentCorrectly) {
        addToast(
          `Notificación a ${ownerName}`,
          `Aviso de orden "${task.title || 'OT'}" terminada enviado a ${ownerName}.`,
          'success'
        );
        return true;
      }

      if (result?.fallbackUrl) {
        setPendingWhatsAppPrompt({
          title: 'Enviar Aviso de Orden Terminada',
          recipientLabel: ownerName,
          phone: rawPhone,
          message,
          url: result.fallbackUrl
        });
      }

      addToast(
        `Aviso Preparado para ${ownerName}`,
        `Toca el botón de WhatsApp para enviar el cierre de "${task.title || 'OT'}" a ${ownerName}.`,
        'info'
      );
      return false;
    };

    const ownerAdminName =
      task.adminName ||
      admins.find((a) => a.id === task.adminId)?.name ||
      authenticatedAdmin?.name ||
      DEFAULT_ADMIN_NAME;

    // Synchronous path if owner is Donato (or active authenticated Admin)
    if (authenticatedAdmin && (!task.adminId || task.adminId === authenticatedAdmin.id) && authenticatedAdmin.phone) {
      return dispatchToPhone(authenticatedAdmin.phone, authenticatedAdmin.name);
    }
    if (task.adminId === 'admin-donato') {
      return dispatchToPhone(DEFAULT_ADMIN_WHATSAPP_PHONE, ownerAdminName);
    }

    // Otherwise resolve owner admin contact from backend (authorizes assigned tech)
    void fetchTaskAdminContact(task.id, authenticatedTechIds[0] || activeTechId)
      .then((contact) => {
        if (contact?.phone) {
          dispatchToPhone(contact.phone, contact.adminName || ownerAdminName);
        } else if (!task.adminId) {
          const fallback = getAdminWhatsAppPhone();
          if (fallback) dispatchToPhone(fallback, ownerAdminName);
        } else {
          addToast(
            'Administrador sin Teléfono',
            `${ownerAdminName} aún no ha registrado su número de WhatsApp.`,
            'info'
          );
        }
      })
      .catch(() => {});

    return true;
  }, [admins, authenticatedAdmin, authenticatedTechIds, activeTechId]);

  // Keep track of task assignments without triggering background WhatsApp popups
  useEffect(() => {
    if (tasks.length === 0) return;
    tasks.forEach((task) => {
      const currentAssigned = getTaskAssignedTechIds(task);
      prevTaskAssignmentsRef.current.set(task.id, currentAssigned);
    });
  }, [tasks]);

  // Fetch server-side WhatsApp API availability & keep prolonged pause settings/timer live
  useEffect(() => {
    fetchServerWhatsAppStatus().then(setServerWhatsAppStatus).catch(() => {});
    const syncLongPauseSettings = () => {
      setLongPauseEnabled(isAutoNotifyLongPauseEnabled());
      setLongPauseThresholdHoursState(getLongPauseThresholdHours());
    };
    window.addEventListener('tallertv-whatsapp-settings-changed', syncLongPauseSettings);
    window.addEventListener('tallertv-cloud-settings-hydrated', syncLongPauseSettings);
    const interval = setInterval(() => {
      setLongPauseTick((t) => t + 1);
    }, 60 * 1000);
    return () => {
      window.removeEventListener('tallertv-whatsapp-settings-changed', syncLongPauseSettings);
      window.removeEventListener('tallertv-cloud-settings-hydrated', syncLongPauseSettings);
      clearInterval(interval);
    };
  }, []);

  const prolongedPausedAlerts = useMemo(
    () => getProlongedPausedTasks(tasks, technicians, longPauseThresholdHours, Date.now(), admins, ''),
    [tasks, technicians, longPauseThresholdHours, longPauseTick, admins]
  );

  const visibleProlongedAlertsForRole = useMemo(() => {
    if (currentRole === 'admin') {
      if (!authenticatedAdmin) return [];
      return getProlongedPausedTasks(
        scopedTasksForAdmin,
        scopedTechniciansForAdmin,
        longPauseThresholdHours,
        Date.now(),
        admins,
        authenticatedAdmin.phone || ''
      );
    }
    if (currentRole === 'coordinador') {
      if (!authenticatedCoordinator) return [];
      return getProlongedPausedTasks(
        scopedTasksForCoord,
        scopedTechniciansForCoord,
        longPauseThresholdHours,
        Date.now(),
        admins,
        ''
      );
    }
    if (currentRole === 'tecnico' && authenticatedTechIds.length > 0) {
      return prolongedPausedAlerts.filter((item) =>
        item.techRecipients.some((r) => authenticatedTechIds.includes(r.tech.id))
      );
    }
    return [];
  }, [
    prolongedPausedAlerts,
    currentRole,
    authenticatedAdmin,
    scopedTasksForAdmin,
    scopedTechniciansForAdmin,
    authenticatedCoordinator,
    scopedTasksForCoord,
    scopedTechniciansForCoord,
    longPauseThresholdHours,
    authenticatedTechIds,
    admins
  ]);

  // Automatic prolonged-pause (>= 24h) alert trigger for Admin + Coordinator + responsible Technician
  useEffect(() => {
    if (!longPauseEnabled) return;
    if (currentRole !== 'admin' && currentRole !== 'coordinador' && currentRole !== 'tecnico') return;
    if (visibleProlongedAlertsForRole.length === 0) return;

    const now = Date.now();
    const pendingToTrigger = visibleProlongedAlertsForRole.filter((item) => {
      if (longPauseDispatchInFlightRef.current.has(item.sessionKey)) return false;
      const rec = longPauseRecords[item.sessionKey];
      if (rec?.snoozedUntil && rec.snoozedUntil > now) return false;
      if (rec?.autoTriggeredAt) return false;
      return true;
    });

    if (pendingToTrigger.length === 0) return;

    pendingToTrigger.forEach((item) => {
      longPauseDispatchInFlightRef.current.add(item.sessionKey);
      const updatedRec = updateLongPauseAlertRecord(item.sessionKey, (prev) => ({
        ...prev,
        autoTriggeredAt: now
      }));
      setLongPauseRecords((prev) => ({ ...prev, [item.sessionKey]: updatedRec }));
    });

    playNotificationSound('urgent');

    const first = pendingToTrigger[0];
    addToast(
      `⚠️ Pausa Prolongada (≥ ${longPauseThresholdHours}h)`,
      pendingToTrigger.length === 1
        ? `La orden "${first.task.licensePlate || first.task.title}" lleva ${first.pausedDurationText} en pausa (${first.pausedByName}). Aviso WhatsApp listo para Admin y técnico.`
        : `${pendingToTrigger.length} órdenes llevan ≥ ${longPauseThresholdHours}h en pausa. Avisos WhatsApp listos para Admin y técnicos.`,
      'warning'
    );

    if (serverWhatsAppStatus.configured) {
      (async () => {
        for (const item of pendingToTrigger) {
          const adminRes = item.adminPhone
            ? await sendServerAutoWhatsAppMessage(item.adminPhone, item.adminMessage)
            : { sent: false };
          if (adminRes.sent) {
            const rec = updateLongPauseAlertRecord(item.sessionKey, (prev) => ({
              ...prev,
              adminSentAt: Date.now()
            }));
            setLongPauseRecords((prev) => ({ ...prev, [item.sessionKey]: rec }));
          }

          const sentTechNames: string[] = [];
          for (const recipient of item.techRecipients) {
            if (!recipient.cleanPhone) continue;
            const techRes = await sendServerAutoWhatsAppMessage(recipient.cleanPhone, recipient.message);
            if (techRes.sent) {
              sentTechNames.push(recipient.tech.name);
              const rec = updateLongPauseAlertRecord(item.sessionKey, (prev) => ({
                ...prev,
                techSentAt: { ...(prev.techSentAt || {}), [recipient.tech.id]: Date.now() }
              }));
              setLongPauseRecords((prev) => ({ ...prev, [item.sessionKey]: rec }));
            }
          }

          if (adminRes.sent || sentTechNames.length > 0) {
            const targets = [
              ...(adminRes.sent ? [`Administrador (${item.task.adminName || authenticatedAdmin?.name || DEFAULT_ADMIN_NAME})`] : []),
              ...sentTechNames
            ].join(', ');
            addToast(
              'WhatsApp Automático Enviado',
              `Alerta por pausa ≥ ${longPauseThresholdHours}h enviada a: ${targets}.`,
              'success'
            );
          }
          longPauseDispatchInFlightRef.current.delete(item.sessionKey);
        }
      })();
    } else {
      setIsProlongedPauseModalOpen(true);
      pendingToTrigger.forEach((item) => longPauseDispatchInFlightRef.current.delete(item.sessionKey));
    }
  }, [
    visibleProlongedAlertsForRole,
    longPauseEnabled,
    longPauseThresholdHours,
    longPauseRecords,
    currentRole,
    authenticatedAdmin,
    serverWhatsAppStatus.configured
  ]);

  const handleMarkLongPauseAdminSent = useCallback((sessionKey: string, taskId: string) => {
    const rec = updateLongPauseAlertRecord(sessionKey, (prev) => ({
      ...prev,
      adminSentAt: Date.now()
    }));
    setLongPauseRecords((prev) => ({ ...prev, [sessionKey]: rec }));
    const targetName = authenticatedAdmin?.name || DEFAULT_ADMIN_NAME;
    addToast(
      `Aviso Preparado para ${targetName}`,
      'Notificación de pausa prolongada dirigida al Administrador.',
      'success'
    );
    void addTaskLog(
      taskId,
      'Sistema (Alerta 24h)',
      `⚠️ Alerta de pausa prolongada (≥ ${longPauseThresholdHours}h) enviada por WhatsApp al Administrador (${targetName}).`
    ).catch(() => {});
  }, [longPauseThresholdHours, authenticatedAdmin]);

  const handleMarkLongPauseTechSent = useCallback((sessionKey: string, taskId: string, techId: string, techName: string) => {
    const rec = updateLongPauseAlertRecord(sessionKey, (prev) => ({
      ...prev,
      techSentAt: { ...(prev.techSentAt || {}), [techId]: Date.now() }
    }));
    setLongPauseRecords((prev) => ({ ...prev, [sessionKey]: rec }));
    addToast(
      `Aviso Preparado para ${techName}`,
      `Notificación de pausa prolongada dirigida a ${techName}.`,
      'success'
    );
    void addTaskLog(
      taskId,
      'Sistema (Alerta 24h)',
      `⚠️ Recordatorio de pausa prolongada (≥ ${longPauseThresholdHours}h) enviado por WhatsApp al técnico ${techName}.`
    ).catch(() => {});
  }, [longPauseThresholdHours]);

  const handleSnoozeLongPauseAlert = useCallback((sessionKey: string, hours = 6) => {
    const snoozedUntil = Date.now() + hours * 3600 * 1000;
    const rec = updateLongPauseAlertRecord(sessionKey, (prev) => ({
      ...prev,
      snoozedUntil,
      autoTriggeredAt: Date.now()
    }));
    setLongPauseRecords((prev) => ({ ...prev, [sessionKey]: rec }));
    addToast(
      'Recordatorio Pospuesto',
      `Se pospuso el aviso automático durante ${hours} horas.`,
      'info'
    );
  }, []);

  // Handlers
  const handleSaveTask = async (
    taskData: Partial<Task>,
    notifyWhatsApp = false,
    notifyOptions?: { sendToGroup?: boolean; groupName?: string; adminComment?: string }
  ) => {
    try {
      // ONLY edit in place if an explicit taskData.id was provided.
      // NEVER hijack or overwrite an old order just because the vehicle shares a license plate!
      const existingTask = taskData.id
        ? tasks.find((t) => normalizeTaskId(t.id) === normalizeTaskId(taskData.id))
        : null;

      if (existingTask && isTaskCompleted(existingTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede modificarla ni agregar piezas.',
          'warning'
        );
        setIsTaskModalOpen(false);
        setEditingTask(null);
        return;
      }

      const targetId = taskData.id || undefined;
      const preGeneratedId = targetId || generateUniqueTaskId();
      const nowIso = new Date().toISOString();

      const trimmedAdminComment = notifyOptions?.adminComment?.trim();
      const adminCommentLog: ActivityLog | null = trimmedAdminComment
        ? {
            id: `log-${Date.now() + 1}-${Math.random().toString(36).substring(2, 6)}`,
            taskId: preGeneratedId,
            author: isManagementRole ? managementActorLabel : 'Técnico',
            message: trimmedAdminComment,
            timestamp: new Date(Date.now() + 1).toISOString()
          }
        : null;

      const coordTag =
        isCoordAuthenticated && authenticatedCoordinator
          ? {
              coordinatorId: existingTask?.coordinatorId || authenticatedCoordinator.id,
              coordinatorName: existingTask?.coordinatorName || authenticatedCoordinator.name
            }
          : {};

      const adminTag =
        isAdminAuthenticated && authenticatedAdmin
          ? {
              adminId: existingTask?.adminId || authenticatedAdmin.id,
              adminName: existingTask?.adminName || authenticatedAdmin.name
            }
          : isCoordAuthenticated && authenticatedCoordinator?.adminId
          ? {
              adminId: existingTask?.adminId || authenticatedCoordinator.adminId,
              adminName: existingTask?.adminName || authenticatedCoordinator.adminName
            }
          : existingTask?.adminId
          ? {
              adminId: existingTask.adminId,
              adminName: existingTask.adminName
            }
          : {};

      // Resolve assigned technicians BEFORE await so single/group WhatsApp dispatch preserves user click gesture
      const previewTask: Task = {
        ...(existingTask || {}),
        ...taskData,
        ...coordTag,
        ...adminTag,
        id: preGeneratedId,
        logs: [
          ...(existingTask?.logs || []),
          ...(adminCommentLog ? [adminCommentLog] : [])
        ],
        createdAt: existingTask?.createdAt || nowIso,
        updatedAt: nowIso
      } as Task;

      // Immediately protect and display the new/edited order BEFORE any await
      recentlyProtectedTasksRef.current.set(preGeneratedId, { task: previewTask, timestamp: Date.now() });
      setTasks((prev) => {
        const cleanPrev = prev.filter((t) => !isTaskDeleted(t.id));
        if (targetId) {
          const normTarget = normalizeTaskId(targetId);
          const exists = cleanPrev.some((t) => normalizeTaskId(t.id) === normTarget);
          return dedupeTasksList(
            exists
              ? cleanPrev.map((t) => (normalizeTaskId(t.id) === normTarget ? previewTask : t))
              : [previewTask, ...cleanPrev]
          );
        }
        return dedupeTasksList([
          previewTask,
          ...cleanPrev.filter((t) => normalizeTaskId(t.id) !== normalizeTaskId(preGeneratedId))
        ]);
      });

      const taskActorShort = isManagementRole ? managementShortActor : 'Técnico';

      // Kick off cloud & Express persistence IMMEDIATELY (synchronously before opening WhatsApp)
      // so app-switching to WhatsApp cannot prevent Firestore / Express from receiving the new order!
      const savePromise = targetId
        ? updateTask(
            targetId,
            {
              ...taskData,
              ...coordTag,
              ...adminTag,
              id: targetId,
              updatedBy: taskActorShort,
              ...(adminCommentLog ? { extraLogs: [adminCommentLog] } : {})
            },
            existingTask || undefined
          )
        : createTask({
            ...taskData,
            ...coordTag,
            ...adminTag,
            id: preGeneratedId,
            createdBy: taskActorShort,
            ...(adminCommentLog
              ? {
                  logs: [
                    ...(Array.isArray(taskData.logs) && taskData.logs.length > 0
                      ? taskData.logs
                      : [
                          {
                            id: `log-${Date.now()}-init`,
                            taskId: preGeneratedId,
                            author: taskActorShort,
                            message: 'Tarea registrada en la nube.',
                            timestamp: nowIso
                          }
                        ]),
                    adminCommentLog
                  ]
                }
              : {})
          });

      const preAssignedIds = getTaskAssignedTechIds(previewTask);
      const preAssignedTechs = technicians.filter((t) => preAssignedIds.includes(t.id));
      const autoMode = getEffectiveAutoWhatsAppClientMode();

      let deferredMultiIndividual = false;
      let missingPhoneTech: Technician | null = null;

      if (notifyWhatsApp && isManagementRole && preAssignedTechs.length > 0) {
        const isMultipleOrAll = preAssignedTechs.length > 1;
        const shouldSendToGroup = isMultipleOrAll && (notifyOptions?.sendToGroup ?? true);

        if (shouldSendToGroup) {
          const groupName = notifyOptions?.groupName || getStoredGroupName();
          const groupMessage = buildGroupTaskWhatsAppMessage(previewTask, preAssignedTechs, { groupName });
          const groupLink = getStoredGroupLink();

          preAssignedTechs.forEach((tech) => {
            notifiedAssignmentsRef.current.add(`${preGeneratedId}_${tech.id}`);
          });
          try {
            const arr = Array.from(notifiedAssignmentsRef.current);
            localStorage.setItem('tallertv_notified_assignments', JSON.stringify(arr.slice(-300)));
          } catch (e) {}

          const groupResult = openWhatsAppGroupChat(groupLink, groupMessage, autoMode);
          if (!groupResult.opened && groupResult.fallbackUrl) {
            setPendingWhatsAppPrompt({
              title: `Enviar al Grupo "${groupName}"`,
              recipientLabel: `${groupName} (${preAssignedTechs.map((t) => t.name.split(' ')[0]).join(', ')})`,
              phone: 'Grupo de WhatsApp',
              message: groupMessage,
              url: groupResult.fallbackUrl
            });
          }

          addToast(
            'WhatsApp Enviado al Grupo',
            `Mensaje enviado a "${groupName}" para los ${preAssignedTechs.length} técnicos.`,
            'success'
          );
        } else if (preAssignedTechs.length === 1) {
          const singleTech = preAssignedTechs[0];
          if (!cleanPhoneNumber(singleTech.phone)) {
            missingPhoneTech = singleTech;
          } else {
            // Dispatch synchronously BEFORE await so browser never blocks popup / WhatsApp app launch
            autoNotifyTechnicianOnAssignment(previewTask, singleTech, true);
          }
        } else {
          // 2+ technicians selected with "Enviar individual (1 por 1)": open modal after save for 1-tap dispatch per tech
          deferredMultiIndividual = true;
        }
      }

      const savedTask: Task = await savePromise;
      const savedTs = Date.now();
      recentlyProtectedTasksRef.current.set(savedTask.id, { task: savedTask, timestamp: savedTs });
      if (targetId) {
        setTasks((prev) => {
          const normSaved = normalizeTaskId(savedTask.id);
          const exists = prev.some((t) => normalizeTaskId(t.id) === normSaved);
          return dedupeTasksList(
            exists
              ? prev.map((t) => (normalizeTaskId(t.id) === normSaved ? savedTask : t))
              : [savedTask, ...prev]
          );
        });
        addToast('Orden Actualizada', `"${savedTask.title}" quedó actualizada y guardada.`, 'success');
      } else {
        setTasks((prev) => dedupeTasksList([savedTask, ...prev.filter((t) => normalizeTaskId(t.id) !== normalizeTaskId(savedTask.id))]));
        addToast('Orden Guardada', `"${savedTask.title}" quedó guardada permanentemente.`, 'success');
      }
      setEditingTask(null);

      if (missingPhoneTech) {
        addToast(
          'Falta Número de Teléfono',
          `${missingPhoneTech.name} no tiene número registrado. Agrégalo ahora para enviar su enlace por WhatsApp.`,
          'warning'
        );
        setWhatsAppModalTask(savedTask);
        setIsWhatsAppModalOpen(true);
      } else if (deferredMultiIndividual) {
        addToast(
          'Envío Individual 1 por 1',
          'Orden guardada. Toca el botón verde de cada técnico para abrir su chat de WhatsApp sin bloqueos.',
          'info'
        );
        setWhatsAppModalTask(savedTask);
        setIsWhatsAppModalOpen(true);
      }
    } catch (err) {
      console.error('Failed to save task:', err);
      addToast('Error', 'No se pudo guardar la tarea. Revisa la conexión.', 'warning');
    }
  };

  const handleNotifyWhatsApp = (task: Task) => {
    setWhatsAppModalTask(task);
    setIsWhatsAppModalOpen(true);
  };

  const handleUpdateTaskMaterials = async (taskId: string, materialsUsed: string) => {
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      if (currentTask && isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie puede modificar sus materiales ni piezas.',
          'warning'
        );
        return;
      }
      await updateTask(
        taskId,
        {
          materialsUsed,
          updatedBy: isManagementRole ? managementShortActor : 'Técnico'
        },
        currentTask
      );
      addToast('Materiales Actualizados', 'Se registraron los materiales e insumos utilizados en la orden.', 'success');
    } catch (err) {
      console.error('Failed to update materials:', err);
      addToast('Error', 'No se pudieron actualizar los materiales.', 'warning');
    }
  };

  const handleSaveTechnicianPhone = async (techId: string, phone: string) => {
    const tech = technicians.find((t) => t.id === techId);
    if (!tech) return;
    const updated = { ...tech, phone };
    await saveTechnician(updated);
    setTechnicians((prev) => prev.map((t) => (t.id === techId ? updated : t)));
    addToast('Teléfono Guardado', `Teléfono de ${tech.name} actualizado exitosamente.`, 'success');
  };

  /**
   * Completes an individual technician's sub-task / intervention without closing the global work order
   * when other peer technicians are still actively working on it.
   */
  const handleCompleteIndividualSubTask = async (taskId: string, techIdParam?: string) => {
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      if (!currentTask) return;

      const assignedIds = getTaskAssignedTechIds(currentTask);
      if (isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede modificarla.',
          'warning'
        );
        return;
      }
      const prevCompleted = Array.isArray(currentTask.completedTechIds) ? currentTask.completedTechIds : [];

      const rawEffectiveId =
        techIdParam ||
        (currentRole === 'tecnico' && authenticatedTechIds.length > 0
          ? authenticatedTechIds[0]
          : activeTechId);
      const effectiveTechId =
        rawEffectiveId && rawEffectiveId !== 'all' && rawEffectiveId !== 'admin'
          ? rawEffectiveId
          : assignedIds.find((id) => !prevCompleted.includes(id)) || assignedIds[0] || '';
      if (!effectiveTechId) return;

      const activeTech = technicians.find((t) => t.id === effectiveTechId);
      const techName = activeTech ? activeTech.name : 'Técnico';
      const actorName = isManagementRole ? `${managementShortActor} (Sub-tarea ${techName})` : techName;
      const nowIso = new Date().toISOString();

      const updatedCompleted = Array.from(new Set([...prevCompleted, effectiveTechId]));
      const updatedTechCompletedAt: Record<string, string> = {
        ...(currentTask.techCompletedAt || {}),
        [effectiveTechId]: nowIso
      };
      const individualSecs = getTaskTechnicianActiveWorkSeconds(
        {
          ...currentTask,
          completedTechIds: updatedCompleted,
          techCompletedAt: updatedTechCompletedAt
        },
        effectiveTechId,
        techName
      );
      const individualTimeLabel = formatSecondsToTime(individualSecs);

      const remainingActiveIds = assignedIds.filter((id) => !updatedCompleted.includes(id));
      const remainingActiveTechs = technicians.filter((t) => remainingActiveIds.includes(t.id));

      const isLastOneNow = remainingActiveIds.length === 0;

      const logMsg = `✅ ${techName} completó su sub-tarea individual${isManagementRole ? ` (registrado por ${managementShortActor})` : ''} • Tiempo individual: ${individualTimeLabel}.${
        remainingActiveTechs.length > 0
          ? ` Restan activos en la orden: ${remainingActiveTechs.map((t) => t.name).join(', ')}.`
          : ' ¡Todas las sub-tareas han sido completadas! La orden queda lista para el Cierre Global definitivo.'
      }`;

      const subTaskLog: ActivityLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        taskId: currentTask.id,
        author: actorName,
        message: logMsg,
        timestamp: nowIso
      };

      pendingSubTaskUpdatesRef.current.set(canId, {
        completedTechIds: updatedCompleted,
        techCompletedAt: updatedTechCompletedAt,
        timestamp: Date.now()
      });

      setTasks((prevTasks) =>
        dedupeTasksList(
          prevTasks.map((t) => {
            if (normalizeTaskId(t.id) !== canId) return t;
            return {
              ...t,
              completedTechIds: updatedCompleted,
              techCompletedAt: updatedTechCompletedAt,
              updatedAt: nowIso,
              logs: [...(t.logs || []), subTaskLog]
            };
          })
        )
      );

      playNotificationSound('created');
      if (isLastOneNow) {
        addToast(
          'Sub-tarea Lista (Último Técnico)',
          `Sub-tarea de ${techName} lista (${individualTimeLabel}) y todos los compañeros han concluido. El Cierre Global está habilitado.`,
          'success'
        );
      } else {
        const waitingNames = remainingActiveTechs.map((t) => t.name).join(', ');
        addToast(
          'Sub-tarea Individual Completada',
          `Labor de ${techName} registrada (${individualTimeLabel}). La orden permanece abierta en espera de: ${waitingNames || 'los demás compañeros'}.`,
          'info'
        );
      }

      const savedSub = await updateTask(
        currentTask.id,
        {
          completedTechIds: updatedCompleted,
          techCompletedAt: updatedTechCompletedAt,
          updatedBy: actorName
        },
        currentTask
      );
      pendingSubTaskUpdatesRef.current.set(canId, {
        completedTechIds: savedSub.completedTechIds || updatedCompleted,
        techCompletedAt: savedSub.techCompletedAt || updatedTechCompletedAt,
        timestamp: Date.now()
      });
    } catch (err) {
      console.error('Failed to complete sub-task:', err);
      pendingSubTaskUpdatesRef.current.delete(normalizeTaskId(taskId));
      addToast('Error', 'No se pudo registrar la sub-tarea individual.', 'warning');
    }
  };

  /**
   * Reopens an individual sub-task if a technician marked it prematurely before the global order is closed.
   */
  const handleReopenIndividualSubTask = async (taskId: string, techIdParam?: string) => {
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      if (!currentTask) return;
      if (isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede modificarla.',
          'warning'
        );
        return;
      }

      const prevCompleted = Array.isArray(currentTask.completedTechIds) ? currentTask.completedTechIds : [];
      const rawEffectiveId =
        techIdParam ||
        (currentRole === 'tecnico' && authenticatedTechIds.length > 0
          ? authenticatedTechIds[0]
          : activeTechId);
      const effectiveTechId =
        rawEffectiveId && rawEffectiveId !== 'all' && rawEffectiveId !== 'admin'
          ? rawEffectiveId
          : prevCompleted[prevCompleted.length - 1] || '';
      if (!effectiveTechId) return;

      const activeTech = technicians.find((t) => t.id === effectiveTechId);
      const techName = activeTech ? activeTech.name : 'Técnico';
      const actorName = isManagementRole ? `${managementShortActor} (Reapertura ${techName})` : techName;
      const nowIso = new Date().toISOString();

      const updatedCompleted = prevCompleted.filter((id) => id !== effectiveTechId);
      const updatedTechCompletedAt: Record<string, string> = {
        ...(currentTask.techCompletedAt || {})
      };
      delete updatedTechCompletedAt[effectiveTechId];

      const logMsg = `🔄 Sub-tarea individual de ${techName} reabierta para continuar labores${isManagementRole ? ` (por ${managementActorLabel})` : ''}.`;

      const subTaskLog: ActivityLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        taskId: currentTask.id,
        author: actorName,
        message: logMsg,
        timestamp: nowIso
      };

      pendingSubTaskUpdatesRef.current.set(canId, {
        completedTechIds: updatedCompleted,
        techCompletedAt: updatedTechCompletedAt,
        timestamp: Date.now()
      });

      setTasks((prevTasks) =>
        dedupeTasksList(
          prevTasks.map((t) => {
            if (normalizeTaskId(t.id) !== canId) return t;
            return {
              ...t,
              completedTechIds: updatedCompleted,
              techCompletedAt: updatedTechCompletedAt,
              updatedAt: nowIso,
              logs: [...(t.logs || []), subTaskLog]
            };
          })
        )
      );

      addToast('Sub-tarea Reabierta', `La sub-tarea de ${techName} está de nuevo activa para edición.`, 'info');

      const savedSub = await updateTask(
        currentTask.id,
        {
          completedTechIds: updatedCompleted,
          techCompletedAt: updatedTechCompletedAt,
          updatedBy: actorName
        },
        currentTask
      );
      pendingSubTaskUpdatesRef.current.set(canId, {
        completedTechIds: savedSub.completedTechIds || updatedCompleted,
        techCompletedAt: savedSub.techCompletedAt || updatedTechCompletedAt,
        timestamp: Date.now()
      });
    } catch (err) {
      console.error('Failed to reopen subtask:', err);
      pendingSubTaskUpdatesRef.current.delete(normalizeTaskId(taskId));
      addToast('Error', 'No se pudo reabrir la sub-tarea.', 'warning');
    }
  };

  const handleUpdateStatus = async (
    taskId: string,
    newStatus: TaskStatus,
    pauseReason?: string,
    pauseCategory?: string,
    closingNote?: string
  ) => {
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      const effectiveTechId = (currentRole === 'tecnico' && authenticatedTechIds.length > 0)
        ? authenticatedTechIds[0]
        : activeTechId;
      const activeTech = technicians.find((t) => t.id === effectiveTechId);
      const userAuthor = isManagementRole ? managementShortActor : activeTech ? activeTech.name : 'Técnico';
      const nowIso = new Date().toISOString();

      // STRICT RULE: Once a work order is completed/closed, NOBODY (neither Admin nor Technician) can modify, reopen, or change it.
      if (currentTask && isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede reabrirla ni modificar su estatus.',
          'warning'
        );
        return;
      }

      // Multi-technician verification:
      // Verify whether other technicians are still active on this work order before allowing a global close.
      // Global close is strictly reserved for the last technician or the Administrator.
      if (newStatus === 'completado' && currentTask) {
        const collab = getTaskCollaborationStatus(
          currentTask,
          technicians,
          isManagementRole ? managementActorId : effectiveTechId,
          currentRole
        );
        if (!collab.canCloseGlobal) {
          addToast(
            'Cierre Global Restringido',
            collab.restrictionReason || 'Aún hay otros técnicos activos en esta orden. Solo puedes completar tu sub-tarea individual.',
            'warning'
          );
          await handleCompleteIndividualSubTask(taskId, effectiveTechId);
          return;
        }
      }

      const statusLabels: Record<string, string> = {
        pendiente: 'Pendiente',
        en_proceso: 'En Proceso',
        pausado: 'Pausado',
        completado: 'Completado'
      };

      const assignedIds = currentTask ? getTaskAssignedTechIds(currentTask) : [];
      const isMulti = assignedIds.length > 1;
      const finalCompletedTechIds = Array.from(
        new Set([...(currentTask?.completedTechIds || []), ...assignedIds])
      );
      const isReopeningCompletedToPending =
        currentTask?.status === 'completado' && newStatus === 'pendiente';
      const nextCompletedTechIds =
        newStatus === 'completado'
          ? finalCompletedTechIds
          : isReopeningCompletedToPending
          ? []
          : currentTask?.completedTechIds;

      // Preserve every technician's earlier individual sub-task finish timestamp; stamp remaining techs at global close
      let nextTechCompletedAt: Record<string, string> | undefined = currentTask?.techCompletedAt
        ? { ...currentTask.techCompletedAt }
        : undefined;
      if (newStatus === 'completado') {
        const mergedMap: Record<string, string> = { ...(currentTask?.techCompletedAt || {}) };
        const closeTimestamp = currentTask?.completedAt || nowIso;
        for (const tid of finalCompletedTechIds) {
          if (!mergedMap[tid]) {
            mergedMap[tid] = closeTimestamp;
          }
        }
        nextTechCompletedAt = mergedMap;
      } else if (isReopeningCompletedToPending) {
        nextTechCompletedAt = {};
      }

      const isOffHoursTarget = newStatus === 'pausado' && isOffHoursPause(pauseCategory || currentTask?.pauseCategory, pauseReason || currentTask?.pauseReason);

      let logMessage = `Estado actualizado a "${statusLabels[newStatus] || newStatus}"`;
      if (newStatus === 'pausado' && isOffHoursTarget) {
        logMessage = `🌙 Trabajo pausado (Fuera de Horario Laboral ${getWorkHoursLabel()} • Tiempo detenido sin contabilizar). Motivo: ${pauseReason || 'Fuera de horario laboral'}`;
      } else if (newStatus === 'pausado' && pauseReason) {
        logMessage = `⏸️ Trabajo pausado. Motivo: ${pauseReason}`;
      } else if (newStatus === 'en_proceso' && currentTask?.status === 'pausado') {
        logMessage = `▶️ Trabajo reanudado por ${userAuthor}`;
      } else if (newStatus === 'completado') {
        logMessage = isMulti
          ? `🏁 Orden de Trabajo CERRADA GLOBALMENTE por ${userAuthor} (${isManagementRole ? managementActorLabel : 'Último técnico en finalizar'}).`
          : `✅ Orden completada y cerrada por ${userAuthor}.`;
      } else if (currentTask?.status === 'completado') {
        logMessage = `🔓 Orden reabierta por ${managementActorLabel} a "${statusLabels[newStatus] || newStatus}".`;
      }

      const statusLog: ActivityLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        taskId: currentTask?.id || taskId,
        author: userAuthor,
        message: logMessage,
        timestamp: nowIso
      };

      const trimmedClosingNote = newStatus === 'completado' && closingNote ? closingNote.trim() : '';
      const closingNoteLog: ActivityLog | null = trimmedClosingNote
        ? {
            id: `log-${Date.now() + 1}-${Math.random().toString(36).substring(2, 6)}`,
            taskId: currentTask?.id || taskId,
            author: isManagementRole ? managementActorLabel : (activeTech ? activeTech.name : 'Técnico'),
            message: trimmedClosingNote,
            timestamp: new Date(Date.now() + 1).toISOString()
          }
        : null;

      // Register timestamp of local update under canonical ID to shield from stale polling/SSE overwrite
      pendingStatusUpdatesRef.current.set(canId, { status: newStatus, timestamp: Date.now() });
      if (Array.isArray(nextCompletedTechIds)) {
        pendingSubTaskUpdatesRef.current.set(canId, {
          completedTechIds: nextCompletedTechIds,
          ...(nextTechCompletedAt !== undefined ? { techCompletedAt: nextTechCompletedAt } : {}),
          timestamp: Date.now()
        });
      }

      // Optimistically update React state immediately:
      setTasks((prevTasks) =>
        dedupeTasksList(
          prevTasks.map((t) => {
            if (normalizeTaskId(t.id) !== canId) return t;

            let nextTotalWorkSecs = t.totalWorkSeconds || 0;
            if (t.status === 'en_proceso' && newStatus !== 'en_proceso') {
              const workAnchor = t.lastResumedAt || t.startedAt || t.createdAt;
              if (workAnchor) {
                const wMs = new Date(workAnchor).getTime();
                if (!isNaN(wMs)) {
                  nextTotalWorkSecs += Math.max(0, Math.floor((Date.now() - wMs) / 1000));
                }
              }
            }

            let prevPauseSecs = t.totalPauseSeconds || 0;
            let currentSessions = t.pauseSessions ? [...t.pauseSessions] : [];
            const isEditingExistingPause = t.status === 'pausado' && newStatus === 'pausado';

            if (t.status === 'pausado' && !isEditingExistingPause) {
              const wasOffHours = isOffHoursPause(t.pauseCategory, t.pauseReason);
              const pAnchor = t.pausedAt || t.updatedAt;
              if (pAnchor && !wasOffHours) {
                const pMs = new Date(pAnchor).getTime();
                if (!isNaN(pMs)) {
                  prevPauseSecs += Math.max(0, Math.floor((Date.now() - pMs) / 1000));
                }
              }
              if (currentSessions.length > 0) {
                const lastIdx = currentSessions.length - 1;
                if (!currentSessions[lastIdx].resumedAt) {
                  const pStart = new Date(currentSessions[lastIdx].pausedAt).getTime();
                  const dur = isNaN(pStart) ? 0 : Math.max(0, Math.floor((Date.now() - pStart) / 1000));
                  currentSessions[lastIdx] = {
                    ...currentSessions[lastIdx],
                    resumedAt: nowIso,
                    durationSeconds: dur
                  };
                }
              }
            }

            if (newStatus === 'pausado') {
              if (isEditingExistingPause && currentSessions.length > 0 && !currentSessions[currentSessions.length - 1].resumedAt) {
                const lastIdx = currentSessions.length - 1;
                currentSessions[lastIdx] = {
                  ...currentSessions[lastIdx],
                  reason: pauseReason || currentSessions[lastIdx].reason,
                  category: pauseCategory || currentSessions[lastIdx].category
                };
              } else {
                currentSessions.push({
                  id: `pause-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                  pausedAt: nowIso,
                  reason: pauseReason || t.pauseReason || 'Pausado por técnico',
                  category: pauseCategory || t.pauseCategory,
                  author: userAuthor
                });
              }
            }

            const newPauseCount = (t.pauseCount || 0) + (newStatus === 'pausado' && !isEditingExistingPause ? 1 : 0);

            const nextTask: Task = {
              ...t,
              status: newStatus,
              totalWorkSeconds: nextTotalWorkSecs,
              totalPauseSeconds: prevPauseSecs,
              pauseCount: newPauseCount,
              pauseSessions: currentSessions,
              updatedAt: nowIso,
              startedAt: newStatus === 'en_proceso' ? (t.startedAt || nowIso) : t.startedAt,
              ...(nextCompletedTechIds !== undefined ? { completedTechIds: nextCompletedTechIds } : {}),
              ...(nextTechCompletedAt !== undefined ? { techCompletedAt: nextTechCompletedAt } : {}),
              logs: [...(t.logs || []), statusLog, ...(closingNoteLog ? [closingNoteLog] : [])]
            };

            if (newStatus === 'completado') {
              nextTask.completedAt = t.completedAt || nowIso;
              nextTask.closedByTechId = isManagementRole ? managementActorId : (effectiveTechId || 'admin');
              nextTask.closedByName = userAuthor;
              delete nextTask.pausedAt;
              delete nextTask.lastResumedAt;
            } else {
              delete nextTask.completedAt;
              delete nextTask.closedByTechId;
              delete nextTask.closedByName;
            }

            if (newStatus === 'pausado') {
              nextTask.pausedAt = isEditingExistingPause ? (t.pausedAt || nowIso) : nowIso;
              nextTask.pauseReason = pauseReason || t.pauseReason;
              nextTask.pauseCategory = pauseCategory || t.pauseCategory;
              delete nextTask.lastResumedAt;
            } else if (newStatus === 'en_proceso') {
              nextTask.lastResumedAt = nowIso;
              delete nextTask.pausedAt;
              delete nextTask.pauseReason;
              delete nextTask.pauseCategory;
            } else if (newStatus === 'pendiente') {
              delete nextTask.pausedAt;
              delete nextTask.lastResumedAt;
              delete nextTask.pauseReason;
              delete nextTask.pauseCategory;
            }

            return nextTask;
          })
        )
      );

      if (newStatus === 'completado') {
        playNotificationSound('completed');
        if (isMulti) {
          addToast('¡Orden Cerrada Globalmente!', `La orden de trabajo fue finalizada para todos los técnicos por ${userAuthor}.`, 'success');
        } else {
          addToast('¡Tarea Completada!', 'La orden de trabajo ha sido marcada como completada.', 'success');
        }

        // Notify the owner Administrator when a TECHNICIAN completes the work order
        if (currentRole === 'tecnico') {
          const taskForNotification: Partial<Task> = currentTask ? {
            ...currentTask,
            status: 'completado',
            completedAt: nowIso,
            closedByName: userAuthor
          } : {
            id: taskId,
            title: 'Orden de Trabajo',
            status: 'completado',
            completedAt: nowIso,
            closedByName: userAuthor
          };
          autoNotifyAdminOnTaskCompleted(taskForNotification, userAuthor);
        }
      } else if (newStatus === 'pausado') {
        if (isOffHoursTarget) {
          playNotificationSound('created');
          addToast(
            '🌙 Pausa Fuera de Horario Laboral',
            `Horario ${getWorkHoursLabel()}: el cronómetro de la orden queda detenido y este tiempo NO se contabilizará hasta reanudar labores.`,
            'info'
          );
        } else {
          playNotificationSound('urgent');
          addToast('⏸️ Trabajo Pausado', pauseReason ? `Motivo: ${pauseReason}` : 'La orden ha sido puesta en pausa.', 'warning');
        }
      } else {
        playNotificationSound('created');
        addToast('Estatus Actualizado', `La tarea cambió a "${statusLabels[newStatus] || newStatus}".`, 'info');
      }

      // If task was re-opened, reset deduplication tracking so future completion will notify again
      if (newStatus !== 'completado') {
        notifiedCompletionsRef.current.delete(taskId);
        notifiedCompletionsRef.current.delete(canId);
        try {
          const arr = Array.from(notifiedCompletionsRef.current);
          localStorage.setItem('tallertv_notified_completions', JSON.stringify(arr.slice(-300)));
        } catch (e) {}
      }

      const savedResult = await updateTask(
        currentTask?.id || taskId,
        {
          status: newStatus,
          completedAt: newStatus === 'completado' ? (currentTask?.completedAt || nowIso) : undefined,
          pauseReason: newStatus === 'pausado' ? (pauseReason || currentTask?.pauseReason) : undefined,
          pauseCategory: newStatus === 'pausado' ? (pauseCategory || currentTask?.pauseCategory) : undefined,
          ...(nextCompletedTechIds !== undefined ? { completedTechIds: nextCompletedTechIds } : {}),
          ...(nextTechCompletedAt !== undefined ? { techCompletedAt: nextTechCompletedAt } : {}),
          closedByTechId: newStatus === 'completado' ? (isManagementRole ? managementActorId : (effectiveTechId || 'admin')) : undefined,
          closedByName: newStatus === 'completado' ? userAuthor : undefined,
          updatedBy: userAuthor,
          ...(closingNoteLog ? { extraLogs: [closingNoteLog] } : {})
        },
        currentTask
      );
      // Keep optimistic shield refreshed with exact server timestamp
      pendingStatusUpdatesRef.current.set(canId, { status: savedResult.status || newStatus, timestamp: Date.now() });
      if (Array.isArray(savedResult.completedTechIds || nextCompletedTechIds)) {
        pendingSubTaskUpdatesRef.current.set(canId, {
          completedTechIds: (savedResult.completedTechIds || nextCompletedTechIds) as string[],
          ...(savedResult.techCompletedAt || nextTechCompletedAt
            ? { techCompletedAt: savedResult.techCompletedAt || nextTechCompletedAt }
            : {}),
          timestamp: Date.now()
        });
      }
    } catch (err) {
      console.error('Failed to update status:', err);
      pendingStatusUpdatesRef.current.delete(normalizeTaskId(taskId));
      pendingSubTaskUpdatesRef.current.delete(normalizeTaskId(taskId));
      addToast('Error', 'No se pudo actualizar el estatus de la tarea.', 'warning');
    }
  };

  const handleAddLog = async (taskId: string, author: string, message: string) => {
    if (!message || !message.trim()) return;
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      if (currentTask && isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede agregar notas ni comentarios.',
          'warning'
        );
        return;
      }
      const effectiveTechId = (currentRole === 'tecnico' && authenticatedTechIds.length > 0)
        ? authenticatedTechIds[0]
        : activeTechId;
      const activeTech = technicians.find((t) => t.id === effectiveTechId);
      const effectiveAuthor = author && author !== 'Usuario' ? author : (isManagementRole ? managementShortActor : activeTech ? activeTech.name : 'Técnico');
      const nowIso = new Date().toISOString();

      const newLog: ActivityLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        taskId,
        author: effectiveAuthor,
        message: message.trim(),
        timestamp: nowIso
      };

      // Optimistically update state so comments and notes appear on screen without lag
      setTasks((prevTasks) =>
        prevTasks.map((t) => {
          if (normalizeTaskId(t.id) !== canId) return t;
          const currentLogs = Array.isArray(t.logs) ? t.logs : [];
          return {
            ...t,
            logs: [...currentLogs.filter((l) => l.id !== newLog.id), newLog],
            updatedAt: nowIso
          };
        })
      );

      addToast('Comentario Guardado', 'Nota o reporte guardado exitosamente en la bitácora.', 'success');

      await addTaskLog(taskId, effectiveAuthor, message.trim(), newLog);
    } catch (err) {
      console.error('Failed to add log:', err);
      addToast('Error', 'No se pudo guardar el comentario.', 'warning');
    }
  };

  const handleDeleteTask = (taskId: string) => {
    const canId = normalizeTaskId(taskId);
    const task = tasks.find((t) => normalizeTaskId(t.id) === canId);
    if (task) {
      setTaskToDelete(task);
    } else {
      performDeleteTask(taskId);
    }
  };

  const performDeleteTask = async (taskId: string) => {
    const canId = normalizeTaskId(taskId);
    const task = tasks.find((t) => normalizeTaskId(t.id) === canId);
    const label = task?.licensePlate || task?.title || 'Orden';
    setIsDeleting(true);
    recentlyProtectedTasksRef.current.delete(taskId);
    pendingStatusUpdatesRef.current.delete(canId);
    pendingStatusUpdatesRef.current.delete(taskId);
    // Optimistic UI removal: remove from state immediately
    setTasks((prev) => prev.filter((t) => normalizeTaskId(t.id) !== canId));
    setTaskToDelete(null);
    addToast('Tarea Eliminada', `La orden ${label} ha sido eliminada del sistema.`, 'info');
    try {
      await deleteTask(taskId);
      const refreshedParts = await fetchParts();
      if (Array.isArray(refreshedParts) && refreshedParts.length > 0) {
        setParts(refreshedParts);
      }
    } catch (err) {
      console.error('Failed to delete task:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveTechnician = async (techData: Partial<Technician>) => {
    try {
      const existingTech = techData.id ? technicians.find((t) => t.id === techData.id) : undefined;
      const payload: Partial<Technician> = {
        ...techData,
        ...(isCoordAuthenticated && authenticatedCoordinator
          ? {
              coordinatorId: techData.coordinatorId || authenticatedCoordinator.id,
              coordinatorName: techData.coordinatorName || authenticatedCoordinator.name,
              adminId: existingTech?.adminId || techData.adminId || authenticatedCoordinator.adminId,
              adminName: existingTech?.adminName || techData.adminName || authenticatedCoordinator.adminName
            }
          : isAdminAuthenticated && authenticatedAdmin
          ? {
              adminId: existingTech?.adminId || techData.adminId || authenticatedAdmin.id,
              adminName: existingTech?.adminName || techData.adminName || authenticatedAdmin.name
            }
          : existingTech?.adminId
          ? {
              adminId: existingTech.adminId,
              adminName: existingTech.adminName
            }
          : {})
      };
      const updatedList = await saveTechnician(payload);
      if (Array.isArray(updatedList)) {
        setTechnicians(updatedList);
      } else {
        const refreshed = await fetchTechnicians();
        setTechnicians(refreshed);
      }
      addToast(
        techData.id ? 'Técnico Actualizado' : 'Técnico Registrado',
        `Técnico ${techData.name || ''} ${techData.id ? 'actualizado' : 'agregado'} exitosamente.`,
        'success'
      );
    } catch (err) {
      console.error('Failed to save tech:', err);
      addToast(
        'Error',
        err instanceof Error && err.message ? err.message : 'No se pudo guardar el técnico. Intente nuevamente.',
        'warning'
      );
    }
  };

  const handleDeleteTechnician = (techId: string) => {
    const tech = technicians.find((t) => t.id === techId);
    if (tech) {
      setTechToDelete(tech);
    } else {
      performDeleteTechnician(techId);
    }
  };

  const performDeleteTechnician = async (techId: string) => {
    const tech = technicians.find((t) => t.id === techId);
    const name = tech?.name || 'Técnico';
    setIsDeleting(true);
    setTechnicians((prev) => prev.filter((t) => t.id !== techId));
    setTechToDelete(null);
    addToast('Técnico Eliminado', `El técnico ${name} fue removido del sistema.`, 'warning');
    try {
      await deleteTechnician(techId);
    } catch (err) {
      console.error('Failed to delete tech:', err);
      addToast('Error', 'No se pudo eliminar el técnico.', 'warning');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleAdminLoginByPhone = async (phone: string) => {
    try {
      const result = await authenticateAdminByPhone(phone);
      if (result?.admin && result?.token) {
        setAdminToken(result.token);
        setAdminSessionToken(result.token);
        setAuthenticatedAdmin(result.admin);
        setIsStrictRole(false);
        setCurrentRoleState('admin');
        setIsAdminAuthModalOpen(false);
        if (typeof window !== 'undefined' && window.history.replaceState) {
          const url = new URL(window.location.href);
          url.pathname = '/';
          url.hash = '';
          url.searchParams.set('role', 'admin');
          url.searchParams.delete('strict');
          window.history.replaceState({}, '', url.toString());
        }
        addToast(
          'Acceso Concedido',
          `Bienvenido, ${result.admin.name} (${result.admin.roleLabel}).`,
          'success'
        );
        triggerSyncRef.current?.(true);
        return { ok: true };
      }
      return { ok: false, error: 'Número de teléfono no reconocido.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error && err.message ? err.message : 'Número de teléfono no reconocido.'
      };
    }
  };

  const handleSetupAdminPhone = async (adminId: string, phone: string) => {
    try {
      const result = await setupAdminPhone(adminId, phone);
      if (result?.admin && result?.token) {
        setAdminToken(result.token);
        setAdminSessionToken(result.token);
        setAuthenticatedAdmin(result.admin);
        setIsStrictRole(false);
        setCurrentRoleState('admin');
        setIsAdminAuthModalOpen(false);
        setAdmins((prev) =>
          prev.map((a) =>
            a.id === result.admin.id
              ? { ...a, hasPhone: true, phoneHint: result.admin.phoneHint }
              : a
          )
        );
        if (typeof window !== 'undefined' && window.history.replaceState) {
          const url = new URL(window.location.href);
          url.pathname = '/';
          url.hash = '';
          url.searchParams.set('role', 'admin');
          url.searchParams.delete('strict');
          window.history.replaceState({}, '', url.toString());
        }
        addToast(
          'Teléfono Registrado',
          `Bienvenido, ${result.admin.name}. Ya puedes entrar siempre solo con tu número.`,
          'success'
        );
        triggerSyncRef.current?.(true);
        return { ok: true };
      }
      return { ok: false, error: 'No se pudo registrar el teléfono.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error && err.message ? err.message : 'No se pudo registrar el teléfono.'
      };
    }
  };

  const handleUpdateMyAdminPhone = async (phone: string) => {
    const updated = await updateMyAdminPhone(phone);
    setAuthenticatedAdmin(updated);
    setAdmins((prev) =>
      prev.map((a) =>
        a.id === updated.id
          ? { ...a, hasPhone: Boolean(updated.phone), phoneHint: updated.phoneHint }
          : a
      )
    );
    addToast(
      'Teléfono Actualizado',
      `Tu número (${updated.phone}) quedó guardado para iniciar sesión y alertas WhatsApp.`,
      'success'
    );
  };

  const handleAdminLogout = async () => {
    await logoutAdmin(adminToken);
    setAuthenticatedAdmin(null);
    setAdminToken(null);
    setAdminSessionToken(null);
    setEditingTask(null);
    setIsTaskModalOpen(false);
    setEditingTech(null);
    setIsTechModalOpen(false);
    setEditingCoord(null);
    setIsCoordModalOpen(false);
    addToast('Sesión Cerrada', 'Has salido de tu cuenta de administrador.', 'info');
  };

  const handleCoordinatorLogin = async (identifier: string, password: string) => {
    try {
      const result = await authenticateCoordinator(identifier, password);
      if (result?.coordinator) {
        const tok = result.token || null;
        setCoordinatorToken(tok);
        setCoordinatorSessionToken(tok);
        setAuthenticatedCoordinator(result.coordinator);
        addToast(
          'Acceso Concedido',
          `Bienvenido, ${result.coordinator.name}. Cargando tus técnicos y órdenes asignadas.`,
          'success'
        );
        triggerSyncRef.current?.(true);
        return { ok: true };
      }
      return { ok: false, error: 'Usuario o contraseña incorrectos.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error && err.message ? err.message : 'Usuario o contraseña incorrectos.'
      };
    }
  };

  const handleCoordinatorLoginByPhone = async (phone: string) => {
    try {
      const result = await authenticateCoordinatorByPhone(phone);
      if (result?.coordinator) {
        const tok = result.token || null;
        setCoordinatorToken(tok);
        setCoordinatorSessionToken(tok);
        setAuthenticatedCoordinator(result.coordinator);
        addToast(
          'Acceso Concedido',
          `Bienvenido, ${result.coordinator.name}. Cargando tus técnicos y órdenes asignadas.`,
          'success'
        );
        triggerSyncRef.current?.(true);
        return { ok: true };
      }
      return { ok: false, error: 'No encontramos un coordinador con ese número de teléfono.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error && err.message ? err.message : 'No se pudo verificar el número de teléfono.'
      };
    }
  };

  const handleCoordinatorLogout = async () => {
    await logoutCoordinator(coordinatorToken);
    setAuthenticatedCoordinator(null);
    setCoordinatorToken(null);
    setCoordinatorSessionToken(null);
    setEditingTask(null);
    setIsTaskModalOpen(false);
    setEditingTech(null);
    setIsTechModalOpen(false);
    addToast('Sesión Cerrada', 'Has cerrado sesión en el portal de coordinadores.', 'info');
  };

  const handleSaveCoordinator = async (coordData: Partial<Coordinator> & { password?: string }) => {
    try {
      const existingCoord = coordData.id ? coordinators.find((c) => c.id === coordData.id) : undefined;
      const payload: Partial<Coordinator> & { password?: string } = {
        ...coordData,
        ...(isAdminAuthenticated && authenticatedAdmin
          ? {
              adminId: existingCoord?.adminId || coordData.adminId || authenticatedAdmin.id,
              adminName: existingCoord?.adminName || coordData.adminName || authenticatedAdmin.name
            }
          : {})
      };
      const { coordinators: updatedList } = await saveCoordinator(payload);
      setCoordinators(updatedList);
      const refreshedTechs = await fetchTechnicians();
      setTechnicians(refreshedTechs);
      addToast(
        coordData.id ? 'Coordinador Actualizado' : 'Coordinador Registrado',
        `${coordData.name || 'Coordinador'} guardado exitosamente.`,
        'success'
      );
    } catch (err) {
      console.error('Failed to save coordinator:', err);
      addToast(
        'Error',
        err instanceof Error && err.message ? err.message : 'No se pudo guardar el coordinador.',
        'warning'
      );
      throw err;
    }
  };

  const handleDeleteCoordinator = (coordId: string) => {
    const coord = coordinators.find((c) => c.id === coordId);
    if (coord) {
      setCoordToDelete(coord);
    } else {
      performDeleteCoordinator(coordId);
    }
  };

  const performDeleteCoordinator = async (coordId: string) => {
    const coord = coordinators.find((c) => c.id === coordId);
    const name = coord?.name || 'Coordinador';
    setIsDeleting(true);
    setCoordinators((prev) => prev.filter((c) => c.id !== coordId));
    setTechnicians((prev) =>
      prev.map((t) =>
        t.coordinatorId === coordId ? { ...t, coordinatorId: undefined, coordinatorName: undefined } : t
      )
    );
    if (authenticatedCoordinator?.id === coordId) {
      setAuthenticatedCoordinator(null);
      setCoordinatorToken(null);
      setCoordinatorSessionToken(null);
    }
    setCoordToDelete(null);
    addToast('Coordinador Eliminado', `${name} fue removido del sistema.`, 'warning');
    try {
      await deleteCoordinator(coordId);
    } catch (err) {
      console.error('Failed to delete coordinator:', err);
      addToast('Error', 'No se pudo eliminar el coordinador.', 'warning');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUpdateTechnicianStatus = async (techId: string, status: 'disponible' | 'en_trabajo' | 'fuera_servicio') => {
    try {
      await saveTechnician({ id: techId, status });
    } catch (err) {
      console.error('Failed to update tech status:', err);
    }
  };

  const handleReorderTechnician = async (techId: string, toEnd = true) => {
    const techIndex = technicians.findIndex((t) => t.id === techId);
    if (techIndex === -1) return;
    const techToMove = technicians[techIndex];
    const remaining = technicians.filter((t) => t.id !== techId);
    const newTechs = toEnd ? [...remaining, techToMove] : [techToMove, ...remaining];
    const updatedWithOrder = newTechs.map((t, idx) => ({ ...t, order: idx + 1 }));
    setTechnicians(updatedWithOrder);
    try {
      for (const t of updatedWithOrder) {
        await saveTechnician(t);
      }
      addToast('Técnico Reordenado', `"${techToMove.name}" fue movido al final.`, 'success');
    } catch (err) {
      console.error('Failed to update technicians order:', err);
    }
  };

  const handleSendTVBroadcast = async (message: string, type: 'info' | 'warning' | 'urgent', durationSeconds: number) => {
    try {
      const newBc = await sendTVBroadcast(message, type, durationSeconds);
      if (newBc) {
        lastBroadcastIdRef.current = newBc.id;
        setBroadcastMessage(newBc);
        playNotificationSound('broadcast');
        addToast('Anuncio Transmitido a TV', `"${message}" enviado exitosamente a las pantallas.`, 'success');
      }
    } catch (err) {
      console.error('Failed to send broadcast:', err);
      addToast('Error', 'No se pudo transmitir el anuncio a las pantallas.', 'warning');
    }
  };

  const handleClearTVBroadcast = async () => {
    lastBroadcastIdRef.current = null;
    setBroadcastMessage(null);
    try {
      await clearTVBroadcast();
      addToast('Anuncio Retirado', 'El anuncio ha sido retirado de todas las pantallas TV.', 'info');
    } catch (err) {
      console.error('Failed to clear broadcast:', err);
    }
  };

  // Parts Catalog & Task Used Parts Handlers
  const handleSavePart = async (partData: Partial<Part>): Promise<Part> => {
    try {
      const saved = await savePart(partData);
      setParts((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
      });
      addToast('Pieza Guardada', `"${saved.name}" con clave [${saved.code}] guardada en el catálogo.`, 'success');
      return saved;
    } catch (err) {
      console.error('Failed to save part:', err);
      addToast('Error', 'No se pudo guardar la pieza.', 'warning');
      throw err;
    }
  };

  const handleDeletePart = async (partId: string) => {
    const partObj = parts.find((p) => p.id === partId);
    setParts((prev) => prev.filter((p) => p.id !== partId));
    try {
      await deletePart(partId);
      addToast('Pieza Eliminada', `Pieza ${partObj?.name || ''} retirada del catálogo.`, 'info');
    } catch (err) {
      console.error('Failed to delete part:', err);
      addToast('Error', 'No se pudo eliminar la pieza.', 'warning');
    }
  };

  const handleResetAllPartsStock = async () => {
    try {
      await resetAllPartsStock();
      setParts((prev) => prev.map((p) => ({ ...p, stock: 0 })));
      addToast('Almacén a 0', 'El stock de todas las piezas se ha establecido en 0 unidades sin borrar ningún repuesto.', 'success');
    } catch (err) {
      console.error('Failed to reset parts stock:', err);
      addToast('Error', 'No se pudo restablecer el stock del almacén.', 'warning');
      throw err;
    }
  };

  const handleSaveTaskUsedParts = async (
    taskId: string,
    usedParts: UsedPart[],
    generalNotes?: string
  ) => {
    try {
      const canId = normalizeTaskId(taskId);
      const currentTask = tasks.find((t) => normalizeTaskId(t.id) === canId);
      if (currentTask && isTaskCompleted(currentTask.status)) {
        addToast(
          'Orden Cerrada (Solo Lectura)',
          'Esta orden de trabajo ya fue cerrada. Nadie (ni administrador ni técnico) puede agregar ni modificar piezas.',
          'warning'
        );
        return;
      }
      const updated = await updateTaskUsedParts(taskId, usedParts, generalNotes);
      if (updated) {
        setTasks((prev) => prev.map((t) => (normalizeTaskId(t.id) === canId ? updated : t)));
        setTaskForPartsModal(updated);

        // Update parts state immediately with the deducted stock levels
        if (updated.updatedParts && updated.updatedParts.length > 0) {
          setParts((prevParts) => {
            const updatedMap = new Map(updated.updatedParts!.map((p) => [p.id, p]));
            return prevParts.map((p) => updatedMap.get(p.id) || p);
          });
        }

        // Show zero-stock alerts prominently if any part hit 0 existencias
        if (updated.stockAlerts && updated.stockAlerts.length > 0) {
          playNotificationSound('urgent');
          updated.stockAlerts.forEach((alertMsg) => {
            addToast('⚠️ Stock Agotado (0)', alertMsg, 'warning');
          });
        }

        const internalCount = usedParts.filter((p) => p.source !== 'external').length;
        const externalCount = usedParts.filter((p) => p.source === 'external').length;
        const partsDetail =
          internalCount > 0 && externalCount > 0
            ? `${internalCount} de bodega interna (stock descontado) y ${externalCount} de otra bodega`
            : externalCount > 0
            ? `${externalCount} ${externalCount === 1 ? 'pieza' : 'piezas'} de otra bodega (sin afectar stock interno)`
            : `${internalCount} ${internalCount === 1 ? 'pieza' : 'piezas'} de bodega interna (stock descontado)`;

        addToast(
          'Piezas Registradas',
          `Se registraron ${partsDetail} para ${updated.licensePlate || updated.title}.`,
          'success'
        );
      }
    } catch (err) {
      console.error('Failed to update used parts:', err);
      addToast('Error', 'No se pudieron registrar las piezas utilizadas.', 'warning');
    }
  };

  // Machine Maintenance Handlers (Restricted to Admin and Kevin, Alejandra, Fernando)
  const handleSaveMachine = async (machine: Machine) => {
    try {
      const saved = await saveMachine(machine);
      setMachines((prev) => {
        const idx = prev.findIndex((m) => m.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [...prev, saved];
      });
      addToast('Máquina Guardada', `${saved.code} - ${saved.name} registrada exitosamente.`, 'success');
    } catch (err) {
      console.error('Failed to save machine:', err);
      addToast('Error', 'No se pudo guardar la máquina.', 'warning');
    }
  };

  const handleDeleteMachine = async (machineId: string) => {
    try {
      await deleteMachine(machineId);
      setMachines((prev) => prev.filter((m) => m.id !== machineId));
      setMachineMaintenances((prev) => prev.filter((m) => m.machineId !== machineId));
      addToast('Máquina Eliminada', 'La máquina fue eliminada del sistema.', 'info');
    } catch (err) {
      console.error('Failed to delete machine:', err);
      addToast('Error', 'No se pudo eliminar la máquina.', 'warning');
    }
  };

  const handleSaveMaintenance = async (maint: MachineMaintenance) => {
    try {
      const saved = await saveMachineMaintenance(maint);
      setMachineMaintenances((prev) => {
        const idx = prev.findIndex((m) => m.id === saved.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = saved;
          return copy;
        }
        return [...prev, saved];
      });
      addToast('Mantenimiento Guardado', `Rutina "${saved.title}" programada con éxito.`, 'success');
    } catch (err) {
      console.error('Failed to save maintenance:', err);
      addToast('Error', 'No se pudo programar el mantenimiento.', 'warning');
    }
  };

  const handleDeleteMaintenance = async (maintId: string) => {
    try {
      await deleteMachineMaintenance(maintId);
      setMachineMaintenances((prev) => prev.filter((m) => m.id !== maintId));
      addToast('Rutina Eliminada', 'La rutina de mantenimiento fue eliminada.', 'info');
    } catch (err) {
      console.error('Failed to delete maintenance:', err);
      addToast('Error', 'No se pudo eliminar la rutina.', 'warning');
    }
  };

  const handleCompleteMaintenance = async (
    maintenanceId: string,
    techId: string,
    techName: string,
    notes?: string,
    updatedChecklist?: MachineChecklistItem[]
  ) => {
    try {
      const result = await completeMachineMaintenance(maintenanceId, {
        completedByTechId: techId,
        completedByTechName: techName,
        completionNotes: notes,
        checklist: updatedChecklist
      });

      if (result) {
        setMachineMaintenances((prev) =>
          prev.map((m) => (m.id === maintenanceId ? result.updatedMaintenance : m))
        );
        setMachineLogs((prev) => [result.log, ...prev]);

        // Also update machine state if last/next maintenance changed
        setMachines((prev) =>
          prev.map((mach) =>
            mach.id === result.updatedMaintenance.machineId
              ? {
                  ...mach,
                  status: 'operativa',
                  lastMaintenanceDate: result.log.completedAt,
                  nextMaintenanceDate: result.updatedMaintenance.nextDueDate
                }
              : mach
          )
        );

        addToast(
          'Mantenimiento Registrado',
          `Servicio registrado para ${result.updatedMaintenance.machineName}. Siguiente ciclo programado para ${result.updatedMaintenance.nextDueDate || 'la próxima fecha'}.`,
          'success'
        );
      }
    } catch (err) {
      console.error('Failed to complete maintenance:', err);
      addToast('Error', 'No se pudo registrar la finalización del mantenimiento.', 'warning');
    }
  };

  const handleResetMachinesCatalog = async () => {
    try {
      const res = await resetDefaultMachinesAndRoutines();
      setMachines(res.machines);
      setMachineMaintenances(res.maintenances);
      addToast(
        'Catálogo Oficial Cargado',
        'Se han restablecido las 10 máquinas oficiales y sus 40 rutinas divididas en Semanal, Mensual, Trimestral y Anual.',
        'success'
      );
    } catch (err) {
      console.error('Failed to reset machines catalog:', err);
      addToast('Error', 'No se pudo restablecer el catálogo de máquinas.', 'warning');
    }
  };

  // Metrics for Navbar
  const tasksCount = {
    pending: activeViewTasks.filter((t) => t.status === 'pendiente').length,
    inProgress: activeViewTasks.filter((t) => t.status === 'en_proceso').length,
    completed: activeViewTasks.filter((t) => t.status === 'completado').length,
    overdue: activeViewTasks.filter((t) => t.status !== 'completado' && new Date(t.endDate).getTime() < Date.now()).length
  };

  // IF TV ROLE: Render full-screen TV view
  if (currentRole === 'tv') {
    return (
      <div className="relative">
        <TvDashboardView
          tasks={tasks}
          technicians={technicians}
          broadcastMessage={broadcastMessage}
          onClearBroadcast={handleClearTVBroadcast}
          isConnected={isConnected}
          onUpdateTaskStatus={handleUpdateStatus}
          onAddLog={handleAddLog}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
          onExitTv={handleExitTvMode}
        />
        {/* Floating Role Switch Button for TV View */}
        <div className="fixed bottom-4 left-4 z-50">
          <button
            onClick={handleExitTvMode}
            className="bg-slate-900/95 hover:bg-slate-800 text-slate-200 hover:text-white px-3.5 py-2 rounded-xl border border-slate-700 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2 cursor-pointer active:scale-95 transition-all group"
            title="Salir de Modo TV y acceder al Panel de Administración"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-400 group-hover:text-rose-300" />
            <span>← Salir de Modo TV</span>
          </button>
        </div>

        <AdminAuthModal
          isOpen={isAdminAuthModalOpen}
          onClose={() => setIsAdminAuthModalOpen(false)}
          admins={admins}
          onLoginByPhone={handleAdminLoginByPhone}
          onSetupPhone={handleSetupAdminPhone}
        />
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-hidden transition-colors duration-200 font-sans ${
        currentRole === 'visor'
          ? activeViewerPalette.pageBg
          : 'bg-slate-50 dark:bg-zinc-950 bg-grid-pattern-light dark:bg-grid-pattern text-slate-900 dark:text-zinc-100'
      }`}
    >
      
      {/* Navigation Header */}
      <Navbar
        currentRole={currentRole}
        onSelectRole={setCurrentRole}
        isDarkMode={effectiveDarkMode}
        onToggleDarkMode={() => {
          if (currentRole === 'visor') {
            handleChangeViewerTheme(
              viewerTheme === 'noche' ? lastLightViewerThemeRef.current : 'noche'
            );
          } else {
            setIsDarkMode(!isDarkMode);
          }
        }}
        viewerHeaderClass={activeViewerPalette.navbarClass}
        activeTechId={authenticatedTechIds[0] || activeTechId}
        onSelectTechId={handleSelectTechId}
        technicians={technicians}
        onOpenCreateTaskModal={() => {
          setEditingTask(null);
          setIsTaskModalOpen(true);
        }}
        onOpenBroadcastModal={() => setIsBroadcastModalOpen(true)}
        onOpenShareModal={() => setIsShareModalOpen(true)}
        onOpenMachineMaintenance={() => setIsMachineMaintenanceModalOpen(true)}
        onOpenAdminCustomization={() => setIsAdminCustomizationModalOpen(true)}
        isStrictRole={isStrictRole}
        isConnected={isConnected}
        tasksCount={tasksCount}
        isAuthenticatedTech={authenticatedTechIds.length > 0}
        onLockSession={handleLockSession}
        activeAdmin={authenticatedAdmin}
        isAuthenticatedAdmin={isAdminAuthenticated}
        onLogoutAdmin={handleAdminLogout}
        activeCoordinator={authenticatedCoordinator}
        isAuthenticatedCoordinator={isCoordAuthenticated}
        onLogoutCoordinator={handleCoordinatorLogout}
      />

      {/* Main Container */}
      <main className="w-full max-w-[2560px] 2xl:max-w-none mx-auto px-2 sm:px-4 md:px-6 lg:px-8 2xl:px-10 pt-2 sm:pt-4 pb-16">
        {currentRole === 'admin' && (
          authenticatedAdmin ? (
            <AdminView
              tasks={scopedTasksForAdmin}
              technicians={scopedTechniciansForAdmin}
              onUpdateTaskStatus={handleUpdateStatus}
              onAddLog={handleAddLog}
              onOpenCreateTaskModal={() => {
                setEditingTask(null);
                setIsTaskModalOpen(true);
              }}
              onOpenEditTaskModal={(task) => {
                if (isTaskCompleted(task.status)) {
                  addToast(
                    'Orden Cerrada (Solo Lectura)',
                    'Esta orden de trabajo ya fue cerrada y no se puede editar.',
                    'warning'
                  );
                  return;
                }
                setEditingTask(task);
                setIsTaskModalOpen(true);
              }}
              onDeleteTask={handleDeleteTask}
              onOpenBroadcastModal={() => setIsBroadcastModalOpen(true)}
              onOpenTechnicianModal={(tech) => {
                setEditingTech(tech && tech.id ? tech : null);
                setIsTechModalOpen(true);
              }}
              onUpdateTechnicianStatus={handleUpdateTechnicianStatus}
              onDeleteTechnician={handleDeleteTechnician}
              onReorderTechnician={handleReorderTechnician}
              onNotifyWhatsApp={handleNotifyWhatsApp}
              onUpdateTaskMaterials={handleUpdateTaskMaterials}
              parts={parts}
              onOpenPartsCatalogModal={() => setIsPartsCatalogModalOpen(true)}
              onManageTaskParts={(task) => setTaskForPartsModal(task)}
              onRequestPause={(task, reason, category) => {
                if (isTaskCompleted(task.status)) {
                  addToast(
                    'Orden Cerrada (Solo Lectura)',
                    'Esta orden de trabajo ya fue cerrada y no se puede pausar ni modificar.',
                    'warning'
                  );
                  return;
                }
                setTaskForPauseModal(task);
                setPauseModalDefaults({ reason, category });
              }}
              onCompleteSubTask={handleCompleteIndividualSubTask}
              onReopenSubTask={handleReopenIndividualSubTask}
              onOpenMachineMaintenance={() => setIsMachineMaintenanceModalOpen(true)}
              isAdminCustomizationOpenExternal={isAdminCustomizationModalOpen}
              onCloseAdminCustomizationExternal={() => setIsAdminCustomizationModalOpen(false)}
              onOpenAdminCustomizationExternal={() => setIsAdminCustomizationModalOpen(true)}
              onFullCloudSync={() => handleFullCloudSync(false)}
              isCloudSyncing={isCloudSyncing}
              prolongedPausedAlerts={visibleProlongedAlertsForRole}
              longPauseThresholdHours={longPauseThresholdHours}
              onOpenProlongedPauseModal={() => setIsProlongedPauseModalOpen(true)}
              activeAdmin={authenticatedAdmin}
              onLogoutAdmin={handleAdminLogout}
              onUpdateAdminPhone={handleUpdateMyAdminPhone}
              coordinators={scopedCoordinatorsForAdmin}
              onOpenCoordinatorModal={(coord) => {
                setEditingCoord(coord && coord.id ? coord : null);
                setIsCoordModalOpen(true);
              }}
              onDeleteCoordinator={handleDeleteCoordinator}
            />
          ) : (
            <AdminAuthModal
              inline
              isOpen
              admins={admins}
              onLoginByPhone={handleAdminLoginByPhone}
              onSetupPhone={handleSetupAdminPhone}
            />
          )
        )}

        {currentRole === 'coordinador' && (
          authenticatedCoordinator ? (
            <AdminView
              tasks={scopedTasksForCoord}
              technicians={scopedTechniciansForCoord}
              onUpdateTaskStatus={handleUpdateStatus}
              onAddLog={handleAddLog}
              onOpenCreateTaskModal={() => {
                setEditingTask(null);
                setIsTaskModalOpen(true);
              }}
              onOpenEditTaskModal={(task) => {
                if (isTaskCompleted(task.status)) {
                  addToast(
                    'Orden Cerrada (Solo Lectura)',
                    'Esta orden de trabajo ya fue cerrada y no se puede editar.',
                    'warning'
                  );
                  return;
                }
                setEditingTask(task);
                setIsTaskModalOpen(true);
              }}
              onDeleteTask={handleDeleteTask}
              onOpenBroadcastModal={() => setIsBroadcastModalOpen(true)}
              onOpenTechnicianModal={(tech) => {
                setEditingTech(tech && tech.id ? tech : null);
                setIsTechModalOpen(true);
              }}
              onUpdateTechnicianStatus={handleUpdateTechnicianStatus}
              onDeleteTechnician={handleDeleteTechnician}
              onReorderTechnician={handleReorderTechnician}
              onNotifyWhatsApp={handleNotifyWhatsApp}
              onUpdateTaskMaterials={handleUpdateTaskMaterials}
              parts={parts}
              onOpenPartsCatalogModal={() => setIsPartsCatalogModalOpen(true)}
              onManageTaskParts={(task) => setTaskForPartsModal(task)}
              onRequestPause={(task, reason, category) => {
                if (isTaskCompleted(task.status)) {
                  addToast(
                    'Orden Cerrada (Solo Lectura)',
                    'Esta orden de trabajo ya fue cerrada y no se puede pausar ni modificar.',
                    'warning'
                  );
                  return;
                }
                setTaskForPauseModal(task);
                setPauseModalDefaults({ reason, category });
              }}
              onCompleteSubTask={handleCompleteIndividualSubTask}
              onReopenSubTask={handleReopenIndividualSubTask}
              onOpenMachineMaintenance={() => setIsMachineMaintenanceModalOpen(true)}
              isAdminCustomizationOpenExternal={isAdminCustomizationModalOpen}
              onCloseAdminCustomizationExternal={() => setIsAdminCustomizationModalOpen(false)}
              onOpenAdminCustomizationExternal={() => setIsAdminCustomizationModalOpen(true)}
              onFullCloudSync={() => handleFullCloudSync(false)}
              isCloudSyncing={isCloudSyncing}
              prolongedPausedAlerts={visibleProlongedAlertsForRole}
              longPauseThresholdHours={longPauseThresholdHours}
              onOpenProlongedPauseModal={() => setIsProlongedPauseModalOpen(true)}
              isCoordinatorMode
              activeCoordinator={authenticatedCoordinator}
              onLogoutCoordinator={handleCoordinatorLogout}
            />
          ) : (
            <CoordinatorLoginView
              coordinators={coordinators}
              onLogin={handleCoordinatorLogin}
              onLoginByPhone={handleCoordinatorLoginByPhone}
            />
          )
        )}

        {currentRole === 'tecnico' && (
          authenticatedTechIds.length > 0 ? (
            <TechnicianView
              tasks={tasks}
              technicians={technicians}
              activeTechId={authenticatedTechIds[0] || activeTechId}
              onUpdateTaskStatus={handleUpdateStatus}
              onAddLog={handleAddLog}
              onLockSession={handleLockSession}
              highlightedTaskId={highlightedTaskId}
              isFetchingHighlightedTask={isFetchingHighlightedTask}
              onManageParts={(task) => setTaskForPartsModal(task)}
              parts={visiblePartsForTechnician}
              onOpenPartsCatalog={() => setIsPartsCatalogModalOpen(true)}
              onRequestPause={(task, reason, category) => {
                if (isTaskCompleted(task.status)) {
                  addToast(
                    'Orden Cerrada (Solo Lectura)',
                    'Esta orden ya fue cerrada. Nadie (ni administrador ni técnico) puede modificarla.',
                    'warning'
                  );
                  return;
                }
                setTaskForPauseModal(task);
                setPauseModalDefaults({ reason, category });
              }}
              onCompleteSubTask={handleCompleteIndividualSubTask}
              onReopenSubTask={handleReopenIndividualSubTask}
              onOpenMachineMaintenance={() => setIsMachineMaintenanceModalOpen(true)}
              onSaveTechnician={handleSaveTechnician}
              prolongedPausedAlerts={visibleProlongedAlertsForRole}
              longPauseThresholdHours={longPauseThresholdHours}
              onOpenProlongedPauseModal={() => setIsProlongedPauseModalOpen(true)}
            />
          ) : (
            <TechnicianLoginView
              technicians={technicians}
              onAuthenticate={handleAuthSuccess}
              isFetchingHighlightedTask={isFetchingHighlightedTask}
              highlightedTask={
                highlightedTaskId
                  ? tasks.find(
                      (t) =>
                        t.id.toLowerCase() === highlightedTaskId.toLowerCase() ||
                        normalizeTaskId(t.id).toLowerCase() === normalizeTaskId(highlightedTaskId).toLowerCase()
                    ) || null
                  : null
              }
            />
          )
        )}
        {currentRole === 'visor' && (
          <ViewerView
            tasks={tasks}
            technicians={technicians}
            theme={viewerTheme}
            onChangeTheme={handleChangeViewerTheme}
          />
        )}
      </main>

      {/* Modals (Read-only visor role only allows viewing tasks; write modals are suppressed) */}
      {currentRole !== 'visor' && (
        <PinAuthModal
          isOpen={isPinModalOpen}
          onClose={() => setIsPinModalOpen(false)}
          targetTechnician={pinAuthTargetTech}
          onAuthenticateSuccess={handleAuthSuccess}
        />
      )}

      <AdminAuthModal
        isOpen={isAdminAuthModalOpen}
        onClose={() => setIsAdminAuthModalOpen(false)}
        admins={admins}
        onLoginByPhone={handleAdminLoginByPhone}
        onSetupPhone={handleSetupAdminPhone}
      />

      {currentRole !== 'visor' && (
        <>

      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSaveTask={handleSaveTask}
        taskToEdit={editingTask}
        technicians={activeViewTechnicians}
        existingTasks={activeViewTasks}
      />

      <BroadcastModal
        isOpen={isBroadcastModalOpen}
        onClose={() => setIsBroadcastModalOpen(false)}
        onSendBroadcast={handleSendTVBroadcast}
        activeBroadcast={broadcastMessage}
        onClearBroadcast={handleClearTVBroadcast}
      />

      <TechnicianModal
        isOpen={isTechModalOpen}
        onClose={() => {
          setIsTechModalOpen(false);
          setEditingTech(null);
        }}
        onSaveTechnician={handleSaveTechnician}
        existingTechs={activeViewTechnicians}
        technicianToEdit={editingTech}
        coordinators={isAdminRole ? scopedCoordinatorsForAdmin : coordinators}
        activeCoordinator={authenticatedCoordinator}
        isCoordinatorMode={isCoordRole}
      />

      <CoordinatorModal
        isOpen={isCoordModalOpen}
        onClose={() => {
          setIsCoordModalOpen(false);
          setEditingCoord(null);
        }}
        onSaveCoordinator={handleSaveCoordinator}
        coordinatorToEdit={editingCoord}
      />

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        onPreviewRole={(role) => {
          setIsShareModalOpen(false);
          setCurrentRole(role);
        }}
      />

      {/* WhatsApp Notification Dispatch Modal */}
      <WhatsAppNotificationModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => {
          setIsWhatsAppModalOpen(false);
          setWhatsAppModalTask(null);
        }}
        task={whatsAppModalTask}
        technicians={activeViewTechnicians}
        onSaveTechnicianPhone={handleSaveTechnicianPhone}
      />

      {/* Confirm Delete Task Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(taskToDelete)}
        onClose={() => setTaskToDelete(null)}
        onConfirm={() => {
          if (taskToDelete) performDeleteTask(taskToDelete.id);
        }}
        title="¿Eliminar orden de trabajo?"
        description="Esta acción retirará permanentemente la orden del sistema y de todas las pantallas TV en vivo del taller."
        itemBadge={taskToDelete?.licensePlate || (taskToDelete?.id ? `P-${taskToDelete.id.slice(-4).toUpperCase()}` : '')}
        itemSubtitle={taskToDelete?.title}
        confirmLabel="Sí, eliminar orden"
        cancelLabel="Cancelar"
        isDeleting={isDeleting}
      />

      {/* Confirm Delete Technician Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(techToDelete)}
        onClose={() => setTechToDelete(null)}
        onConfirm={() => {
          if (techToDelete) performDeleteTechnician(techToDelete.id);
        }}
        title="¿Eliminar técnico?"
        description={`Esta acción desvinculará permanentemente a ${techToDelete?.name || 'este técnico'} del equipo del taller.`}
        itemBadge={techToDelete?.role || 'Técnico'}
        itemSubtitle={techToDelete?.name}
        confirmLabel="Sí, eliminar técnico"
        cancelLabel="Cancelar"
        isDeleting={isDeleting}
      />

      {/* Confirm Delete Coordinator Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(coordToDelete)}
        onClose={() => setCoordToDelete(null)}
        onConfirm={() => {
          if (coordToDelete) performDeleteCoordinator(coordToDelete.id);
        }}
        title="¿Eliminar coordinador?"
        description={`Esta acción eliminará la cuenta de ${coordToDelete?.name || 'este coordinador'}. Sus técnicos quedarán sin coordinador asignado.`}
        itemBadge={coordToDelete?.username ? `@${coordToDelete.username}` : 'Coordinador'}
        itemSubtitle={coordToDelete?.name}
        confirmLabel="Sí, eliminar coordinador"
        cancelLabel="Cancelar"
        isDeleting={isDeleting}
      />

      {/* Admin Parts & Inventory Catalog Modal */}
      <AdminPartsCatalogModal
        isOpen={isPartsCatalogModalOpen}
        onClose={() => setIsPartsCatalogModalOpen(false)}
        parts={parts}
        userRole={currentRole}
        activeTechId={activeTechId}
        activeTechName={technicians.find((t) => t.id === activeTechId)?.name}
        onSavePart={handleSavePart}
        onDeletePart={handleDeletePart}
        onResetAllPartsStock={handleResetAllPartsStock}
        onOpenPartsReport={() => {
          setIsPartsCatalogModalOpen(false);
          setIsPartsReportModalOpen(true);
        }}
      />

      {/* Parts Inventory & Stock Report Modal */}
      {isPartsReportModalOpen && (
        <PartsReportModal
          isOpen={isPartsReportModalOpen}
          onClose={() => setIsPartsReportModalOpen(false)}
          parts={parts}
          tasks={activeViewTasks}
          technicians={activeViewTechnicians}
          userRole={currentRole}
          activeTechId={activeTechId}
          activeTechName={technicians.find((t) => t.id === activeTechId)?.name}
          onOpenPartsCatalog={() => {
            setIsPartsReportModalOpen(false);
            setIsPartsCatalogModalOpen(true);
          }}
        />
      )}

      {/* Task Used Parts Registration Modal (for Technicians, Coordinator & Admin) */}
      <TaskPartsModal
        isOpen={Boolean(taskForPartsModal)}
        onClose={() => setTaskForPartsModal(null)}
        task={taskForPartsModal}
        catalogParts={visiblePartsForTechnician}
        partsCatalog={visiblePartsForTechnician}
        fullCatalog={parts}
        technicians={activeViewTechnicians}
        activeTechName={
          currentRole === 'tecnico'
            ? technicians.find((t) => t.id === activeTechId)?.name || 'Técnico'
            : managementActorLabel
        }
        activeTechId={activeTechId}
        userRole={currentRole}
        onSaveUsedParts={handleSaveTaskUsedParts}
        onAddNewPartToCatalog={handleSavePart}
        onRequestPause={(task, defaultReason, defaultCategory) => {
          setTaskForPartsModal(null);
          setTaskForPauseModal(task);
          setPauseModalDefaults({ reason: defaultReason, category: defaultCategory });
        }}
      />

      {/* Pause Task Reason Modal (for Technicians, Coordinator & Admin) */}
      <PauseTaskModal
        isOpen={Boolean(taskForPauseModal)}
        onClose={() => {
          setTaskForPauseModal(null);
          setPauseModalDefaults(null);
        }}
        task={taskForPauseModal}
        initialReason={pauseModalDefaults?.reason}
        initialCategory={pauseModalDefaults?.category}
        currentUserName={
          currentRole === 'tecnico'
            ? technicians.find((t) => t.id === (authenticatedTechIds[0] || activeTechId))?.name || 'Técnico'
            : managementActorLabel
        }
        onConfirmPause={async (taskId, pauseReason, pauseCategory) => {
          await handleUpdateStatus(taskId, 'pausado', pauseReason, pauseCategory);
          setTaskForPauseModal(null);
          setPauseModalDefaults(null);
        }}
      />

      {/* Machine Maintenance Modal (Exclusive to Admin and Kevin, Alejandra, Fernando) */}
      <MachineMaintenanceModal
        isOpen={isMachineMaintenanceModalOpen}
        onClose={() => setIsMachineMaintenanceModalOpen(false)}
        currentRole={currentRole}
        currentTechId={authenticatedTechIds[0] || activeTechId}
        technicians={technicians}
        machines={machines}
        maintenances={machineMaintenances}
        logs={machineLogs}
        onSaveMachine={handleSaveMachine}
        onDeleteMachine={handleDeleteMachine}
        onSaveMaintenance={handleSaveMaintenance}
        onDeleteMaintenance={handleDeleteMaintenance}
        onCompleteMaintenance={handleCompleteMaintenance}
        onResetCatalog={handleResetMachinesCatalog}
      />

      {/* Prolonged Pause (>= 24h) WhatsApp Alert Modal */}
      <ProlongedPauseAlertModal
        isOpen={isProlongedPauseModalOpen}
        onClose={() => setIsProlongedPauseModalOpen(false)}
        alerts={visibleProlongedAlertsForRole}
        thresholdHours={longPauseThresholdHours}
        alertRecords={longPauseRecords}
        serverStatus={serverWhatsAppStatus}
        onMarkAdminSent={handleMarkLongPauseAdminSent}
        onMarkTechSent={handleMarkLongPauseTechSent}
        onSnoozeAlert={handleSnoozeLongPauseAlert}
        onResumeTask={(taskId) => {
          handleUpdateStatus(taskId, 'en_proceso');
        }}
      />
        </>
      )}

      {/* Direct Fallback Prompt if Browser Popup Blocker Prevented Automatic WhatsApp Opening */}
      {pendingWhatsAppPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white dark:bg-zinc-900 border-2 border-emerald-500/60 rounded-3xl shadow-2xl w-full max-w-md p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/30">
                  <MessageCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                    {pendingWhatsAppPrompt.title}
                  </h3>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-bold mt-0.5">
                    Para: {pendingWhatsAppPrompt.recipientLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingWhatsAppPrompt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-emerald-50/70 dark:bg-zinc-950/70 p-3 rounded-xl border border-emerald-200 dark:border-zinc-800 text-xs font-mono text-slate-700 dark:text-zinc-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
              {pendingWhatsAppPrompt.message}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
              <a
                href={pendingWhatsAppPrompt.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setTimeout(() => setPendingWhatsAppPrompt(null), 400)}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Abrir WhatsApp Ahora ({pendingWhatsAppPrompt.phone})</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Toast Push Notifications */}
      <NotificationToast toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />

    </div>
  );
}
