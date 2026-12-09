import React, { useState, useMemo, useEffect } from 'react';
import { Task, Technician, Coordinator, AdminUser, UserRole, FilterState, TaskStatus, TaskPriority, Part } from '../types';
import { TaskCard } from './TaskCard';
import {
  PlusCircle,
  Search,
  Filter,
  Users,
  Shield,
  ShieldCheck,
  Megaphone,
  UserPlus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Layers,
  ArrowUpDown,
  Edit,
  Edit3,
  Trash2,
  Key,
  Eye,
  EyeOff,
  Table,
  LayoutGrid,
  MessageSquare,
  Car,
  Send,
  ChevronDown,
  ChevronUp,
  Trophy,
  Activity,
  ChevronRight,
  ExternalLink,
  UserX,
  Pause,
  Timer,
  ArrowDown,
  MessageCircle,
  FileSpreadsheet,
  Package,
  Boxes,
  Settings,
  Palette,
  CheckCircle,
  CloudUpload,
  Loader2,
  History,
  X,
  Moon,
  Lock,
  UserCheck,
  LogOut,
  Phone
} from 'lucide-react';
import { saveSystemSettingToCloud } from '../services/api';
import {
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  formatDateShort,
  isOverdue,
  isTaskCompletedToday,
  isTaskAssignedToTech,
  getTaskAssignedTechs,
  getTaskAssignedNames,
  isTaskUnassigned,
  isTaskPendingAssignment,
  getTaskElapsedTime,
  getTaskCollaborationStatus,
  getTaskTotalProcessSeconds,
  getTaskPauseInfo,
  formatSecondsToTime,
  normalizeLicensePlate,
  normalizeTaskId,
  isTaskOffHoursPaused,
  isTaskCompleted,
  isOutsideWorkHours,
  getEffectiveTaskWorkSchedule,
  getWorkScheduleConfig,
  getWorkHoursLabel,
  getOffHoursLabel,
  resolveTechnicianScheduleKey,
  getTechnicianWeeklyScheduleSummary,
  buildOvertimeReportData,
  WORK_SCHEDULE_CHANGED_EVENT,
  WorkScheduleConfig
} from '../utils/formatters';
import { buildTechnicianGeneralWhatsAppMessage, openWhatsAppChat, isMobileDevice, isAutoNotifyAdminOnCompletionEnabled, ProlongedPauseAlertItem } from '../utils/whatsapp';
import { TechnicianDetailModal } from './TechnicianDetailModal';
import { TaskDetailModal } from './TaskDetailModal';
import { ReportModal } from './ReportModal';
import { PartsReportModal } from './PartsReportModal';
import { CompletedTasksModal } from './CompletedTasksModal';
import { PlateHistoryModal } from './PlateHistoryModal';
import { AdminCustomizationModal, AdminCustomizationSettings, DEFAULT_ADMIN_SETTINGS } from './AdminCustomizationModal';
import { AdminWhatsAppConfigModal } from './AdminWhatsAppConfigModal';
import { WorkScheduleSection } from './WorkScheduleSection';
import { VoiceDictationButton } from './VoiceDictationButton';
import { BG_THEMES } from './TechnicianSettingsModal';
import { getWallpaperStyle } from '../utils/wallpapers';
import { BG_THEMES as BG_THEMES_PRESET } from './TechnicianSettingsModal';

interface AdminViewProps {
  tasks: Task[];
  technicians: Technician[];
  onUpdateTaskStatus: (
    taskId: string,
    newStatus: TaskStatus,
    pauseReason?: string,
    pauseCategory?: string,
    closingNote?: string
  ) => Promise<void> | void;
  onAddLog: (taskId: string, author: string, message: string) => Promise<void> | void;
  onOpenCreateTaskModal: () => void;
  onOpenEditTaskModal: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onOpenBroadcastModal: () => void;
  onOpenTechnicianModal: (techToEdit?: Technician) => void;
  onUpdateTechnicianStatus: (techId: string, status: 'disponible' | 'en_trabajo' | 'fuera_servicio') => void;
  onDeleteTechnician?: (techId: string) => void;
  onReorderTechnician?: (techId: string, toEnd?: boolean) => void;
  onNotifyWhatsApp?: (task: Task) => void;
  onUpdateTaskMaterials?: (taskId: string, materialsUsed: string) => Promise<void>;
  parts?: Part[];
  onOpenPartsCatalogModal?: () => void;
  onManageTaskParts?: (task: Task) => void;
  onRequestPause?: (task: Task, defaultReason?: string, defaultCategory?: string) => void;
  onCompleteSubTask?: (taskId: string, techId?: string) => void;
  onReopenSubTask?: (taskId: string, techId?: string) => void;
  onOpenMachineMaintenance?: () => void;
  isAdminCustomizationOpenExternal?: boolean;
  onCloseAdminCustomizationExternal?: () => void;
  onOpenAdminCustomizationExternal?: () => void;
  onFullCloudSync?: () => Promise<void>;
  isCloudSyncing?: boolean;
  prolongedPausedAlerts?: ProlongedPauseAlertItem[];
  longPauseThresholdHours?: number;
  onOpenProlongedPauseModal?: () => void;
  isCoordinatorMode?: boolean;
  activeCoordinator?: Coordinator | null;
  onLogoutCoordinator?: () => void;
  activeAdmin?: AdminUser | null;
  onLogoutAdmin?: () => void;
  onUpdateAdminPhone?: (phone: string) => Promise<void>;
  coordinators?: Coordinator[];
  onOpenCoordinatorModal?: (coordToEdit?: Coordinator) => void;
  onDeleteCoordinator?: (coordId: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  tasks,
  technicians,
  onUpdateTaskStatus,
  onAddLog,
  onOpenCreateTaskModal,
  onOpenEditTaskModal,
  onDeleteTask,
  onOpenBroadcastModal,
  onOpenTechnicianModal,
  onUpdateTechnicianStatus,
  onDeleteTechnician,
  onReorderTechnician,
  onNotifyWhatsApp,
  onUpdateTaskMaterials,
  parts = [],
  onOpenPartsCatalogModal,
  onManageTaskParts,
  onRequestPause,
  onCompleteSubTask,
  onReopenSubTask,
  onOpenMachineMaintenance,
  isAdminCustomizationOpenExternal,
  onCloseAdminCustomizationExternal,
  onOpenAdminCustomizationExternal,
  onFullCloudSync,
  isCloudSyncing = false,
  prolongedPausedAlerts = [],
  longPauseThresholdHours = 24,
  onOpenProlongedPauseModal,
  isCoordinatorMode = false,
  activeCoordinator = null,
  onLogoutCoordinator,
  activeAdmin = null,
  onLogoutAdmin,
  onUpdateAdminPhone,
  coordinators = [],
  onOpenCoordinatorModal,
  onDeleteCoordinator
}) => {
  const actorDisplayName =
    isCoordinatorMode && activeCoordinator
      ? `Coordinador (${activeCoordinator.name})`
      : activeAdmin
      ? `Administrador (${activeAdmin.name})`
      : 'Administrador';
  const actorId = isCoordinatorMode && activeCoordinator
    ? activeCoordinator.id
    : activeAdmin?.id || 'admin';
  const effectiveRole: UserRole = isCoordinatorMode ? 'coordinador' : 'admin';

  const [showPins, setShowPins] = useState<Record<string, boolean>>({});
  const [isTechsCollapsed, setIsTechsCollapsed] = useState<boolean>(false);
  const [isCoordinatorsCollapsed, setIsCoordinatorsCollapsed] = useState<boolean>(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [reportModalInitialTab, setReportModalInitialTab] = useState<'orders' | 'overtime'>('orders');
  const [isPartsReportModalOpen, setIsPartsReportModalOpen] = useState<boolean>(false);
  const [isCompletedModalOpen, setIsCompletedModalOpen] = useState<boolean>(false);
  const [plateHistoryQuery, setPlateHistoryQuery] = useState<string | null>(null);
  const [taskForCompletionNote, setTaskForCompletionNote] = useState<Task | null>(null);
  const [completionNoteText, setCompletionNoteText] = useState<string>('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState<boolean>(false);

  const handleAdminStatusChange = (taskId: string, newStatus: TaskStatus) => {
    const canId = normalizeTaskId(taskId);
    const target = tasks.find((t) => normalizeTaskId(t.id) === canId);

    if (target && isTaskCompleted(target.status)) {
      return;
    }

    if (newStatus === 'pausado' && onRequestPause && target) {
      onRequestPause(target);
      return;
    }

    // When the Administrator closes an open work order, offer a closing modal with optional comment & dictation
    if (newStatus === 'completado' && target && !isTaskCompleted(target.status)) {
      setSelectedTaskForDetail(null);
      setTaskForCompletionNote(target);
      setCompletionNoteText('');
      return;
    }

    onUpdateTaskStatus(taskId, newStatus);
  };

  const handleConfirmAdminCompletion = async () => {
    if (!taskForCompletionNote || isSubmittingCompletion) return;
    setIsSubmittingCompletion(true);
    const taskId = taskForCompletionNote.id;
    const noteToSave = completionNoteText.trim();
    try {
      const statusUpdatePromise = onUpdateTaskStatus(
        taskId,
        'completado',
        undefined,
        undefined,
        noteToSave || undefined
      );
      setTaskForCompletionNote(null);
      setCompletionNoteText('');

      await statusUpdatePromise;
    } catch (err) {
      console.error('Error al cerrar orden como administrador:', err);
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  const overtimeSummary = useMemo(
    () => buildOvertimeReportData(tasks, technicians),
    [tasks, technicians]
  );
  const [isAdminCustomizationOpenInternal, setIsAdminCustomizationOpenInternal] = useState<boolean>(false);
  const [isWhatsAppConfigOpen, setIsWhatsAppConfigOpen] = useState<boolean>(false);
  const [isAdminAutoNotifyEnabled, setIsAdminAutoNotifyEnabled] = useState<boolean>(() =>
    isAutoNotifyAdminOnCompletionEnabled()
  );
  const [isEditingAdminPhone, setIsEditingAdminPhone] = useState<boolean>(false);
  const [adminPhoneDraft, setAdminPhoneDraft] = useState<string>('');
  const [isSavingAdminPhone, setIsSavingAdminPhone] = useState<boolean>(false);
  const [adminPhoneError, setAdminPhoneError] = useState<string>('');
  const [workSchedule, setWorkSchedule] = useState<WorkScheduleConfig>(() => getWorkScheduleConfig());
  const [isWorkScheduleCollapsed, setIsWorkScheduleCollapsed] = useState<boolean>(false);
  const workScheduleSectionRef = React.useRef<HTMLDivElement | null>(null);
  const [isActionsMenuOpen, setIsActionsMenuOpen] = useState<boolean>(false);
  const actionsMenuRef = React.useRef<HTMLDivElement | null>(null);
  const workHoursLabel = getWorkHoursLabel(workSchedule);
  const offHoursLabel = getOffHoursLabel(workSchedule);

  useEffect(() => {
    if (!isActionsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setIsActionsMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsActionsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isActionsMenuOpen]);

  // Admin Customization Settings (scoped per active Admin in localStorage + Firestore)
  const adminCustomizationStorageKey = !isCoordinatorMode && activeAdmin
    ? `admin_dashboard_customization_${activeAdmin.id}`
    : 'admin_dashboard_customization_v1';
  const hadLocalAdminSettingsOnMountRef = React.useRef<boolean>(
    typeof window !== 'undefined' ? !!localStorage.getItem(adminCustomizationStorageKey) : false
  );
  const [adminSettings, setAdminSettings] = useState<AdminCustomizationSettings>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(adminCustomizationStorageKey);
        if (saved) return { ...DEFAULT_ADMIN_SETTINGS, ...JSON.parse(saved) };
      } catch (e) {
        console.error('Error loading admin settings', e);
      }
    }
    return DEFAULT_ADMIN_SETTINGS;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(adminCustomizationStorageKey);
      if (saved) {
        hadLocalAdminSettingsOnMountRef.current = true;
        setAdminSettings({ ...DEFAULT_ADMIN_SETTINGS, ...JSON.parse(saved) });
      } else {
        hadLocalAdminSettingsOnMountRef.current = false;
        setAdminSettings(DEFAULT_ADMIN_SETTINGS);
      }
    } catch (e) {
      setAdminSettings(DEFAULT_ADMIN_SETTINGS);
    }
  }, [adminCustomizationStorageKey]);

  const handleSaveAdminSettings = (newSettings: AdminCustomizationSettings) => {
    hadLocalAdminSettingsOnMountRef.current = true;
    setAdminSettings(newSettings);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(adminCustomizationStorageKey, JSON.stringify(newSettings));
        saveSystemSettingToCloud('admin_customization', newSettings).catch(() => {});
      } catch (e) {
        console.error('Error saving admin settings', e);
      }
    }
  };

  useEffect(() => {
    const onHydrated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.adminCustomization && !hadLocalAdminSettingsOnMountRef.current) {
        setAdminSettings({
          ...DEFAULT_ADMIN_SETTINGS,
          ...detail.adminCustomization
        });
      }
    };
    window.addEventListener('tallertv-cloud-settings-hydrated', onHydrated);
    return () => window.removeEventListener('tallertv-cloud-settings-hydrated', onHydrated);
  }, []);

  useEffect(() => {
    const syncWhatsAppStatus = () => {
      setIsAdminAutoNotifyEnabled(isAutoNotifyAdminOnCompletionEnabled());
    };
    const syncWorkSchedule = () => {
      setWorkSchedule({ ...getWorkScheduleConfig() });
    };
    window.addEventListener('tallertv-whatsapp-settings-changed', syncWhatsAppStatus);
    window.addEventListener('tallertv-cloud-settings-hydrated', syncWhatsAppStatus);
    window.addEventListener('tallertv-cloud-settings-hydrated', syncWorkSchedule);
    window.addEventListener(WORK_SCHEDULE_CHANGED_EVENT, syncWorkSchedule);
    return () => {
      window.removeEventListener('tallertv-whatsapp-settings-changed', syncWhatsAppStatus);
      window.removeEventListener('tallertv-cloud-settings-hydrated', syncWhatsAppStatus);
      window.removeEventListener('tallertv-cloud-settings-hydrated', syncWorkSchedule);
      window.removeEventListener(WORK_SCHEDULE_CHANGED_EVENT, syncWorkSchedule);
    };
  }, []);

  const isAdminCustomizationOpen = isAdminCustomizationOpenExternal ?? isAdminCustomizationOpenInternal;
  const handleOpenAdminCustomization = () => {
    if (onOpenAdminCustomizationExternal) {
      onOpenAdminCustomizationExternal();
    } else {
      setIsAdminCustomizationOpenInternal(true);
    }
  };
  const handleCloseAdminCustomization = () => {
    if (onCloseAdminCustomizationExternal) {
      onCloseAdminCustomizationExternal();
    } else {
      setIsAdminCustomizationOpenInternal(false);
    }
  };

  const adminBgStyle = useMemo(() => {
    return getWallpaperStyle(adminSettings.bgTheme, adminSettings.customBgUrl);
  }, [adminSettings.bgTheme, adminSettings.customBgUrl]);

  const cardGridClass = useMemo(() => {
    switch (adminSettings.gridColumns) {
      case 1:
        return 'grid grid-cols-1 gap-3.5 sm:gap-5 max-w-4xl mx-auto';
      case 2:
        return 'grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 sm:gap-5';
      case 4:
        return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-3 sm:gap-4';
      case 3:
      default:
        return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-3.5 sm:gap-4.5';
    }
  }, [adminSettings.gridColumns]);

  // Workshop technicians scoped to current admin / coordinator
  const workshopTechs = useMemo(() => {
    return technicians;
  }, [technicians]);

  const [selectedTechForDetail, setSelectedTechForDetail] = useState<Technician | null>(null);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<Task | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    if (typeof window !== 'undefined') {
      const isMobile = isMobileDevice() || window.innerWidth < 1024;
      // En computadora: SIEMPRE Tabla Ejecutiva
      // Solo en celular: vista adaptada a celular (tarjetas)
      return isMobile ? 'cards' : 'table';
    }
    return 'table';
  });

  // Automatically enforce view mode according to device type (Computer: Table, Mobile: Cards)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateViewByDevice = () => {
      const isMobile = isMobileDevice() || window.innerWidth < 1024;
      if (!isMobile) {
        // En computadora siempre forzar tabla ejecutiva
        setViewMode('table');
      } else {
        // En celular vista de tarjetas para pantalla pequeña
        setViewMode('cards');
      }
    };

    updateViewByDevice();
    window.addEventListener('resize', updateViewByDevice);
    return () => window.removeEventListener('resize', updateViewByDevice);
  }, []);
  const [expandedLogTaskId, setExpandedLogTaskId] = useState<string | null>(null);
  const [newLogInput, setNewLogInput] = useState<string>('');
  const [sortConfig, setSortConfig] = useState<{
    key: 'priority' | 'date' | 'plate' | 'title' | 'status';
    direction: 'asc' | 'desc';
  }>({
    key: 'priority',
    direction: 'desc'
  });
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    status: 'all',
    technicianId: 'all',
    priority: 'all',
    category: 'all'
  });

  const togglePinVisibility = (techId: string) => {
    setShowPins((prev) => ({ ...prev, [techId]: !prev[techId] }));
  };

  const handleSort = (key: 'priority' | 'date' | 'plate' | 'title' | 'status') => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        return {
          key,
          direction: prev.direction === 'desc' ? 'asc' : 'desc'
        };
      }
      return {
        key,
        direction: 'desc'
      };
    });
  };

  const priorityWeight: Record<TaskPriority, number> = {
    urgente: 4,
    alta: 3,
    media: 2,
    baja: 1
  };

  const statusWeight: Record<TaskStatus, number> = {
    en_proceso: 4,
    pausado: 3,
    pendiente: 2,
    completado: 1
  };

  // Count parts with zero stock for warehouse alerts
  const zeroStockPartsCount = useMemo(() => {
    return (parts || []).filter((p) => (p.stock !== undefined ? Number(p.stock) : 0) <= 0).length;
  }, [parts]);

  // Count total/completed/active orders per normalized license plate
  const plateCountsMap = useMemo(() => {
    const counts = new Map<string, { total: number; active: number; completed: number }>();
    const seenIds = new Set<string>();
    for (const t of tasks) {
      if (!t || !t.id || seenIds.has(t.id)) continue;
      seenIds.add(t.id);
      const norm = normalizeLicensePlate(t.licensePlate);
      if (!norm) continue;
      const isDone = t.status === 'completado' || (t.status as string) === 'cancelado';
      const cur = counts.get(norm) || { total: 0, active: 0, completed: 0 };
      cur.total += 1;
      if (isDone) cur.completed += 1;
      else cur.active += 1;
      counts.set(norm, cur);
    }
    return counts;
  }, [tasks]);

  // Contextual summary when Admin searches by plate
  const searchPlateSummary = useMemo(() => {
    const rawQuery = filters.search.trim();
    const normQuery = normalizeLicensePlate(rawQuery);
    if (!rawQuery || normQuery.length < 2) return null;

    const seenIds = new Set<string>();
    const plateMatches: Task[] = [];
    for (const t of tasks) {
      if (!t || !t.id || seenIds.has(t.id)) continue;
      seenIds.add(t.id);
      const normPlate = normalizeLicensePlate(t.licensePlate);
      if (normPlate && normPlate.includes(normQuery)) {
        plateMatches.push(t);
      }
    }
    if (plateMatches.length === 0) return null;
    const completed = plateMatches.filter(
      (t) => t.status === 'completado' || (t.status as string) === 'cancelado'
    ).length;
    const active = plateMatches.length - completed;
    return {
      query: rawQuery.toUpperCase(),
      total: plateMatches.length,
      active,
      completed
    };
  }, [tasks, filters.search]);

  // Filter tasks (strictly deduplicated by canonical task ID)
  const filteredTasks = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) {
      if (!t || !t.id) continue;
      const existing = map.get(t.id);
      if (!existing) {
        map.set(t.id, t);
      } else {
        const timeExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
        const timeNew = new Date(t.updatedAt || t.createdAt || 0).getTime();
        if (timeNew >= timeExisting) {
          map.set(t.id, t);
        }
      }
    }
    const deduped = Array.from(map.values());
    const hasSearchQuery = filters.search.trim().length > 0;
    const normSearchQuery = normalizeLicensePlate(filters.search);

    return deduped.filter((t) => {
      // When no search text is entered and status is 'all', hide completed tasks so the active dashboard stays clean.
      // When the Admin searches by plate or keyword, INCLUDE completed tasks so historical orders always show up!
      if (filters.status === 'all') {
        if (!hasSearchQuery) {
          const isDone = t.status === 'completado' || (t.status as string) === 'cancelado';
          if (isDone) return false;
        }
      } else if (t.status !== filters.status) {
        return false;
      }
      if (filters.technicianId !== 'all' && !isTaskAssignedToTech(t, filters.technicianId)) return false;
      if (filters.priority !== 'all' && t.priority !== filters.priority) return false;
      if (filters.category !== 'all' && t.category !== filters.category) return false;
      if (hasSearchQuery) {
        const q = filters.search.toLowerCase().trim();
        const matchPlate =
          t.licensePlate?.toLowerCase().includes(q) ||
          (normSearchQuery.length > 0 && normalizeLicensePlate(t.licensePlate).includes(normSearchQuery));
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchDesc = t.description?.toLowerCase().includes(q);
        const matchTech = (t.assignedToName || getTaskAssignedNames(t, technicians)).toLowerCase().includes(q);
        const matchId = t.id.toLowerCase().includes(q);
        if (!matchPlate && !matchTitle && !matchDesc && !matchTech && !matchId) return false;
      }
      return true;
    });
  }, [tasks, filters, technicians]);

  // Sort tasks: Active tasks (en_proceso, pausado, pendiente) on top, completed tasks at the bottom
  const sortedAndFilteredTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      const isDoneA = a.status === 'completado' || (a.status as string) === 'cancelado';
      const isDoneB = b.status === 'completado' || (b.status as string) === 'cancelado';

      // Always push finished/completed orders to the bottom ("al fondo"), active orders at the top ("arriba")
      if (isDoneA !== isDoneB) {
        return isDoneA ? 1 : -1;
      }

      // If user clicked a column header to sort within each section
      if (sortConfig.key === 'priority') {
        const diff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        if (diff !== 0) return sortConfig.direction === 'desc' ? diff : -diff;
      } else if (sortConfig.key === 'status') {
        const diff = (statusWeight[b.status] || 0) - (statusWeight[a.status] || 0);
        if (diff !== 0) return sortConfig.direction === 'desc' ? diff : -diff;
      } else if (sortConfig.key === 'plate') {
        const pA = (a.licensePlate || '').toLowerCase();
        const pB = (b.licensePlate || '').toLowerCase();
        const diff = pA.localeCompare(pB);
        if (diff !== 0) return sortConfig.direction === 'desc' ? -diff : diff;
      } else if (sortConfig.key === 'title') {
        const tA = a.title.toLowerCase();
        const tB = b.title.toLowerCase();
        const diff = tA.localeCompare(tB);
        if (diff !== 0) return sortConfig.direction === 'desc' ? -diff : diff;
      } else if (sortConfig.key === 'date') {
        const dA = new Date(a.endDate || a.createdAt).getTime();
        const dB = new Date(b.endDate || b.createdAt).getTime();
        const diff = dB - dA;
        if (diff !== 0) return sortConfig.direction === 'desc' ? diff : -diff;
      }

      // Default sorting:
      if (!isDoneA) {
        // Active orders: en_proceso > pausado > pendiente
        const activeOrder: Record<string, number> = {
          en_proceso: 3,
          pausado: 2,
          pendiente: 1
        };
        const sDiff = (activeOrder[b.status] || 0) - (activeOrder[a.status] || 0);
        if (sDiff !== 0) return sDiff;

        // Priority: urgente > alta > media > baja
        const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        if (pDiff !== 0) return pDiff;

        // Newest created/started first
        return new Date(b.createdAt || b.startDate).getTime() - new Date(a.createdAt || a.startDate).getTime();
      } else {
        // Completed orders: most recently completed/updated first
        const tA = new Date(a.completedAt || a.updatedAt || a.createdAt).getTime();
        const tB = new Date(b.completedAt || b.updatedAt || b.createdAt).getTime();
        return tB - tA;
      }
    });
  }, [filteredTasks, sortConfig]);

  // Metrics
  const totalTasks = tasks.length;
  const pendingTasks = tasks.filter((t) => t.status === 'pendiente').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'en_proceso').length;
  const pausedTasks = tasks.filter((t) => t.status === 'pausado').length;
  const completedTasks = tasks.filter((t) => t.status === 'completado').length;
  const urgentTasksCount = tasks.filter((t) => t.priority === 'urgente' && t.status !== 'completado').length;

  const isTotalActive = filters.status === 'all' && filters.priority === 'all';
  const isUrgentActive = filters.priority === 'urgente';
  const isPendingActive = filters.status === 'pendiente';
  const isInProgressActive = filters.status === 'en_proceso';
  const isPausedActive = filters.status === 'pausado';
  const isCompletedActive = filters.status === 'completado';

  return (
    <div 
      className={`space-y-3.5 pb-12 transition-all duration-300 rounded-3xl p-1 sm:p-3.5 ${adminSettings.density === 'compact' ? 'space-y-2' : 'space-y-3.5'}`} 
      style={adminBgStyle}
    >
      {/* Admin Workspace Isolation Banner */}
      {!isCoordinatorMode && activeAdmin && (
        <div className="bg-white/95 dark:bg-zinc-900/95 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl p-3.5 sm:px-4 flex flex-col gap-3 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm shadow-xs shrink-0"
                style={{ backgroundColor: activeAdmin.avatarColor || '#4f46e5' }}
              >
                {(activeAdmin.name || 'A').substring(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {activeAdmin.name}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{activeAdmin.roleLabel || 'Administrador'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md">
                    <Phone className="w-3 h-3 text-emerald-500" />
                    <span>{activeAdmin.phone || 'Sin teléfono'}</span>
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                  Espacio independiente · {coordinators.length} {coordinators.length === 1 ? 'coordinador' : 'coordinadores'} · {workshopTechs.length}{' '}
                  {workshopTechs.length === 1 ? 'técnico' : 'técnicos'} · {tasks.length}{' '}
                  {tasks.length === 1 ? 'orden' : 'órdenes'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {onUpdateAdminPhone && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminPhoneDraft(activeAdmin.phone || '');
                    setAdminPhoneError('');
                    setIsEditingAdminPhone((prev) => !prev);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{activeAdmin.phone ? 'Cambiar teléfono' : 'Registrar teléfono'}</span>
                </button>
              )}

              {onLogoutAdmin && (
                <button
                  type="button"
                  onClick={onLogoutAdmin}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cambiar Admin / Salir</span>
                </button>
              )}
            </div>
          </div>

          {isEditingAdminPhone && onUpdateAdminPhone && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAdminPhoneError('');
                setIsSavingAdminPhone(true);
                try {
                  await onUpdateAdminPhone(adminPhoneDraft);
                  setIsEditingAdminPhone(false);
                } catch (err) {
                  setAdminPhoneError(
                    err instanceof Error && err.message ? err.message : 'No se pudo actualizar el teléfono.'
                  );
                } finally {
                  setIsSavingAdminPhone(false);
                }
              }}
              className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800"
            >
              <input
                type="tel"
                inputMode="tel"
                value={adminPhoneDraft}
                onChange={(e) => {
                  setAdminPhoneError('');
                  setAdminPhoneDraft(e.target.value);
                }}
                placeholder="Ej: 77004603"
                className="flex-1 bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-1.5 text-xs font-mono text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSavingAdminPhone || !adminPhoneDraft.trim()}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {isSavingAdminPhone ? 'Guardando...' : 'Guardar teléfono'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingAdminPhone(false);
                    setAdminPhoneError('');
                  }}
                  className="px-3 py-1.5 rounded-xl text-slate-500 hover:text-slate-700 dark:text-zinc-400 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
              {adminPhoneError && (
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">{adminPhoneError}</span>
              )}
            </form>
          )}
        </div>
      )}

      {/* Coordinator Workspace Banner */}
      {isCoordinatorMode && activeCoordinator && (
        <div className="bg-white/95 dark:bg-zinc-900/95 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm shadow-xs shrink-0"
              style={{ backgroundColor: activeCoordinator.avatarColor || '#10b981' }}
            >
              {(activeCoordinator.name || 'C').substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {activeCoordinator.name}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold">
                  <UserCheck className="w-3 h-3" />
                  <span>Coordinador</span>
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                  @{activeCoordinator.username}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                {activeCoordinator.specialty || 'Coordinación de Taller'} · {workshopTechs.length}{' '}
                {workshopTechs.length === 1 ? 'técnico asignado' : 'técnicos asignados'} · {tasks.length}{' '}
                {tasks.length === 1 ? 'orden' : 'órdenes'} en tu área
              </p>
            </div>
          </div>

          {onLogoutCoordinator && (
            <button
              type="button"
              onClick={onLogoutCoordinator}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Cerrar Sesión</span>
            </button>
          )}
        </div>
      )}

      {/* Metrics Bar - Compact Filter Buttons (Botones pequeños, no filas) */}
      {adminSettings.showMetricsBar && (
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none pb-1 flex-nowrap sm:flex-wrap w-full">
        
        {/* Total Filter Button */}
        <button
          type="button"
          id="admin-filter-metric-total"
          onClick={() => setFilters((prev) => ({ ...prev, status: 'all', priority: 'all' }))}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isTotalActive
              ? 'bg-indigo-600 text-white border-indigo-700 ring-2 ring-indigo-400'
              : 'bg-white dark:bg-zinc-900/90 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-indigo-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/20'
          }`}
          title="Mostrar todas las tareas (quitar filtros de estado)"
        >
          <Layers className={`w-3.5 h-3.5 shrink-0 ${isTotalActive ? 'text-white' : 'text-indigo-500'}`} />
          <span>Total</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isTotalActive ? 'bg-indigo-700/70 text-white' : 'bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200'
          }`}>{totalTasks}</span>
        </button>

        {/* Urgentes Button Filter */}
        <button
          type="button"
          id="admin-filter-metric-urgent"
          onClick={() => {
            setFilters((prev) => ({
              ...prev,
              priority: prev.priority === 'urgente' ? 'all' : 'urgente',
              status: 'all'
            }));
            setSortConfig({ key: 'priority', direction: 'desc' });
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-bold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isUrgentActive
              ? 'bg-rose-500 text-white border-rose-600 ring-2 ring-rose-400'
              : 'bg-white dark:bg-zinc-900/90 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20'
          }`}
          title="Filtrar por tareas Urgentes"
        >
          <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${isUrgentActive ? 'text-white' : 'text-rose-600 dark:text-rose-400 animate-bounce'}`} />
          <span>Urgentes</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isUrgentActive ? 'bg-rose-700/70 text-white' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
          }`}>{urgentTasksCount}</span>
        </button>

        {/* Pendientes Filter Button */}
        <button
          type="button"
          id="admin-filter-metric-pending"
          onClick={() => {
            setFilters((prev) => ({
              ...prev,
              status: prev.status === 'pendiente' ? 'all' : 'pendiente',
              priority: 'all'
            }));
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isPendingActive
              ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-400'
              : 'bg-white dark:bg-zinc-900/90 border-amber-300 dark:border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/20'
          }`}
          title="Filtrar por tareas Pendientes"
        >
          <Clock className={`w-3.5 h-3.5 shrink-0 ${isPendingActive ? 'text-white' : 'text-amber-500'}`} />
          <span>Pendientes</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isPendingActive ? 'bg-amber-700/70 text-white' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
          }`}>{pendingTasks}</span>
        </button>

        {/* En Proceso Filter Button */}
        <button
          type="button"
          id="admin-filter-metric-in-progress"
          onClick={() => {
            setFilters((prev) => ({
              ...prev,
              status: prev.status === 'en_proceso' ? 'all' : 'en_proceso',
              priority: 'all'
            }));
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isInProgressActive
              ? 'bg-cyan-600 text-white border-cyan-700 ring-2 ring-cyan-400'
              : 'bg-white dark:bg-zinc-900/90 border-cyan-300 dark:border-cyan-500/40 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/20'
          }`}
          title="Filtrar por tareas En Proceso"
        >
          <Clock className={`w-3.5 h-3.5 shrink-0 animate-pulse ${isInProgressActive ? 'text-white' : 'text-cyan-500'}`} />
          <span>En Proceso</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isInProgressActive ? 'bg-cyan-700/70 text-white' : 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300'
          }`}>{inProgressTasks}</span>
        </button>

        {/* Pausadas Filter Button */}
        <button
          type="button"
          id="admin-filter-metric-paused"
          onClick={() => {
            setFilters((prev) => ({
              ...prev,
              status: prev.status === 'pausado' ? 'all' : 'pausado',
              priority: 'all'
            }));
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isPausedActive
              ? 'bg-amber-600 text-white border-amber-700 ring-2 ring-amber-400'
              : 'bg-white dark:bg-zinc-900/90 border-amber-300/80 dark:border-amber-600/40 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/20'
          }`}
          title="Filtrar por tareas Pausadas"
        >
          <Clock className={`w-3.5 h-3.5 shrink-0 ${isPausedActive ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
          <span>Pausadas</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isPausedActive ? 'bg-amber-700/70 text-white' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
          }`}>{pausedTasks}</span>
        </button>

        {/* Completadas Filter Button */}
        <button
          type="button"
          id="admin-filter-metric-completed"
          onClick={() => {
            setFilters((prev) => ({
              ...prev,
              status: prev.status === 'completado' ? 'all' : 'completado',
              priority: 'all'
            }));
          }}
          className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg border text-xs font-semibold shadow-2xs transition-all cursor-pointer select-none active:scale-95 ${
            isCompletedActive
              ? 'bg-emerald-600 text-white border-emerald-700 ring-2 ring-emerald-400'
              : 'bg-white dark:bg-zinc-900/90 border-emerald-300 dark:border-emerald-600/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/20'
          }`}
          title="Filtrar por tareas Completadas"
        >
          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isCompletedActive ? 'text-white' : 'text-emerald-500'}`} />
          <span>Completadas</span>
          <span className={`text-[11px] font-black px-1.5 py-0.2 rounded-md ${
            isCompletedActive ? 'bg-emerald-700/70 text-white' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
          }`}>{completedTasks}</span>
        </button>

      </div>
      )}

      {/* Prolonged Pause (>= 24h) Alert Banner */}
      {prolongedPausedAlerts.length > 0 && onOpenProlongedPauseModal && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-amber-500/15 dark:from-amber-950/60 dark:via-rose-950/40 dark:to-amber-950/60 border-2 border-amber-500/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  {prolongedPausedAlerts.length === 1
                    ? `1 orden lleva ≥ ${longPauseThresholdHours}h en pausa`
                    : `${prolongedPausedAlerts.length} órdenes llevan ≥ ${longPauseThresholdHours}h en pausa`}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                  Aviso WhatsApp Admin + Técnico
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-zinc-300 truncate mt-0.5">
                {prolongedPausedAlerts
                  .slice(0, 3)
                  .map((a) => `${a.task.licensePlate || a.task.title} (${a.pausedDurationText} • ${a.pausedByName})`)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenProlongedPauseModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Notificar por WhatsApp</span>
          </button>
        </div>
      )}

      {/* Filters & Actions Bar */}
      <div className="relative z-30 bg-white/5 dark:bg-zinc-900/5 backdrop-blur-md p-4 rounded-2xl border border-slate-200/20 dark:border-zinc-800/30 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          
          {/* Search Input & View Switcher */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por placa, título, descripción..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700/80 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, search: '' })}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* View Switcher: Tabla Ejecutiva vs Tarjetas */}
            <div className="flex items-center bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl border border-slate-200 dark:border-zinc-700 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Vista Tabla Ejecutiva"
              >
                <Table className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Tabla Ejecutiva</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Vista Tarjetas"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Tarjetas</span>
              </button>
            </div>
          </div>

          {/* Unified Actions Dropdown Button */}
          <div ref={actionsMenuRef} className="relative w-full sm:w-auto flex justify-end shrink-0">
            <button
              type="button"
              id="admin-actions-dropdown-btn"
              onClick={() => setIsActionsMenuOpen((prev) => !prev)}
              aria-expanded={isActionsMenuOpen}
              aria-haspopup="menu"
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
              title="Desplegar todas las acciones, reportes y herramientas del Administrador"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Acciones y Herramientas</span>
              {zeroStockPartsCount > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-mono text-[10px] font-black leading-none"
                  title={`${zeroStockPartsCount} piezas con stock en 0`}
                >
                  {zeroStockPartsCount}
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  isActionsMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isActionsMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-full sm:w-80 max-h-[75vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 shadow-2xl p-2 z-50 space-y-2"
              >
                {/* Grupo 1: Acciones Principales */}
                <div className="space-y-1">
                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Acciones Principales
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      onOpenCreateTaskModal();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-[0.99]"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <PlusCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">Registrar Tarea</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      onOpenBroadcastModal();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-amber-50 dark:hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Megaphone className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="truncate">Anuncio TV</span>
                    </span>
                  </button>
                </div>

                {/* Grupo 2: Reportes y Consultas */}
                <div className="pt-1.5 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                  <div className="px-2.5 pt-0.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Reportes y Consultas
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-completed-tasks-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setIsCompletedModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Abrir Centro de Órdenes Terminadas (archivo ordenado de tareas completadas)"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">Órdenes Terminadas</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white font-mono text-[10px] font-black shrink-0">
                      {completedTasks}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-plate-history-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setPlateHistoryQuery(filters.search.trim());
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Consultar el historial completo de órdenes activas y terminadas por número de placa"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="truncate">Historial Placas</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setReportModalInitialTab('orders');
                      setIsReportModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Abrir Centro de Reportes detallados"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="truncate">Reportes</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-overtime-report-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setReportModalInitialTab('overtime');
                      setIsReportModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-amber-50 dark:hover:bg-amber-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Abrir Reporte de Horas Extras (cierres fuera de horario laboral)"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Moon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">Horas Extras</span>
                    </span>
                    {overtimeSummary.entries.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-600 text-white font-mono text-[10px] font-black shrink-0">
                        {overtimeSummary.totalOvertimeFormatted}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-parts-report-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setIsPartsReportModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-teal-50 dark:hover:bg-teal-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Abrir Reporte completo de Piezas y Repuestos"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Boxes className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span className="truncate">Reporte Piezas</span>
                    </span>
                  </button>
                </div>

                {/* Grupo 3: Taller e Inventario */}
                {(onOpenPartsCatalogModal || onOpenMachineMaintenance) && (
                  <div className="pt-1.5 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                    <div className="px-2.5 pt-0.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Taller e Inventario
                    </div>

                    {onOpenPartsCatalogModal && (
                      <button
                        type="button"
                        role="menuitem"
                        id="admin-open-parts-catalog-btn"
                        onClick={() => {
                          setIsActionsMenuOpen(false);
                          onOpenPartsCatalogModal();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-amber-50 dark:hover:bg-amber-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                        title="Abrir Catálogo de Repuestos y Piezas"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Package
                            className={`w-4 h-4 shrink-0 ${
                              zeroStockPartsCount > 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          />
                          <span className="truncate">Almacén Piezas</span>
                        </span>
                        {zeroStockPartsCount > 0 && (
                          <span
                            className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white font-mono text-[10px] font-black flex items-center gap-0.5 shrink-0"
                            title={`${zeroStockPartsCount} piezas con stock en 0`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                            {zeroStockPartsCount}
                          </span>
                        )}
                      </button>
                    )}

                    {onOpenMachineMaintenance && (
                      <button
                        type="button"
                        role="menuitem"
                        id="admin-open-machine-maintenance-btn"
                        onClick={() => {
                          setIsActionsMenuOpen(false);
                          onOpenMachineMaintenance();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-violet-50 dark:hover:bg-violet-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                        title="Abrir Mantenimiento de Máquinas"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Settings className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                          <span className="truncate">Máquinas</span>
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Grupo 4: Configuración y Sistema */}
                <div className="pt-1.5 border-t border-slate-100 dark:border-zinc-800 space-y-1">
                  <div className="px-2.5 pt-0.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Configuración y Sistema
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-work-schedule-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setIsWorkScheduleCollapsed(false);
                      setTimeout(() => {
                        workScheduleSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }, 60);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title={`Configurar horario de jornada laboral (actual: ${workHoursLabel})`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="truncate">Jornada: {workHoursLabel}</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-whatsapp-config-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      setIsWhatsAppConfigOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title={`Configurar notificaciones automáticas de WhatsApp${activeAdmin?.phone ? ` (${activeAdmin.name} • ${activeAdmin.phone})` : ''}`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MessageCircle
                        className={`w-4 h-4 shrink-0 ${
                          isAdminAutoNotifyEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">Notif. WhatsApp</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-black shrink-0 ${
                        isAdminAutoNotifyEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-400 dark:bg-zinc-600 text-white'
                      }`}
                    >
                      {isAdminAutoNotifyEnabled ? (activeAdmin?.phone ? `ON • ${activeAdmin.phone}` : 'ON') : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    id="admin-open-customization-btn"
                    onClick={() => {
                      setIsActionsMenuOpen(false);
                      handleOpenAdminCustomization();
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                    title="Personalizar diseño, colores, columnas y fondo del Administrador"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Palette className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span className="truncate">Personalizar</span>
                    </span>
                  </button>

                  {onFullCloudSync && (
                    <button
                      type="button"
                      role="menuitem"
                      id="admin-full-cloud-sync-btn"
                      onClick={() => {
                        setIsActionsMenuOpen(false);
                        onFullCloudSync();
                      }}
                      disabled={isCloudSyncing}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-500/15 disabled:opacity-60 text-sky-700 dark:text-sky-300 text-xs font-semibold transition-colors cursor-pointer"
                      title="Guardar y sincronizar todas las órdenes, notas, técnicos, piezas, máquinas y configuraciones en la base de datos"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {isCloudSyncing ? (
                          <Loader2 className="w-4 h-4 text-sky-600 dark:text-sky-400 animate-spin shrink-0" />
                        ) : (
                          <CloudUpload className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        )}
                        <span className="truncate">{isCloudSyncing ? 'Guardando...' : 'Guardar en BD'}</span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

        </div>

        {/* Filter Dropdowns & Auto-Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-slate-500 font-semibold pr-2">
              <Filter className="w-3.5 h-3.5" />
              <span>Filtros:</span>
            </div>

            {/* Status Filter */}
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              <option value="all">Todos los estatus</option>
              <option value="pendiente">Pendiente (Amber)</option>
              <option value="en_proceso">En Proceso (Cyan)</option>
              <option value="pausado">Pausado (Amarillo/Detenido)</option>
              <option value="completado">Completado (Emerald)</option>
            </select>

            {/* Technician Filter */}
            <select
              value={filters.technicianId}
              onChange={(e) => setFilters({ ...filters, technicianId: e.target.value })}
              className="bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              <option value="all">Todos los técnicos</option>
              <option value="unassigned">🚫 Sin Asignar (No asignados)</option>
              {workshopTechs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            {/* Priority Filter */}
            <select
              value={filters.priority}
              onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
              className="bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              <option value="all">Todas las prioridades</option>
              <option value="urgente">Urgente 🔥</option>
              <option value="alta">Alta</option>
              <option value="media">Media</option>
              <option value="baja">Baja</option>
            </select>

            {/* Category Filter */}
            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 dark:text-zinc-300 cursor-pointer"
            >
              <option value="all">Todas las categorías</option>
              <option value="Mantenimiento">Mantenimiento</option>
              <option value="Soporte Técnico">Soporte Técnico</option>
            </select>

            {/* Clear Filters */}
            {(filters.status !== 'all' || filters.technicianId !== 'all' || filters.priority !== 'all' || filters.category !== 'all' || filters.search) && (
              <button
                onClick={() =>
                  setFilters({ search: '', status: 'all', technicianId: 'all', priority: 'all', category: 'all' })
                }
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold ml-2"
              >
                Limpiar Filtros
              </button>
            )}

            {/* Quick Unassigned Filter Button if any exist */}
            {tasks.filter((t) => isTaskPendingAssignment(t)).length > 0 && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, technicianId: 'unassigned' })}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer shadow-2xs border ${
                  filters.technicianId === 'unassigned'
                    ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-400'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/40 animate-badge-pulse'
                }`}
                title="Ver órdenes de trabajo pendientes de asignar"
              >
                <UserX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>⚠️ {tasks.filter((t) => isTaskPendingAssignment(t)).length} sin asignar</span>
              </button>
            )}
          </div>

          {/* Quick Automatic Priority Sorting Pill */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSort('priority')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-black transition-all cursor-pointer shadow-xs select-none ${
                sortConfig.key === 'priority' && sortConfig.direction === 'desc'
                  ? 'bg-rose-500 text-white border-rose-600 ring-2 ring-rose-400/40'
                  : sortConfig.key === 'priority' && sortConfig.direction === 'asc'
                  ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-400/40'
                  : 'bg-slate-50 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
              title="Click para ordenar automáticamente por prioridad (Urgente primero)"
            >
              <span>🔥</span>
              <span>
                {sortConfig.key === 'priority'
                  ? sortConfig.direction === 'desc'
                    ? 'Prioridad Automática (Urgentes 1º)'
                    : 'Prioridad Inversa (Bajas 1º)'
                  : 'Ordenar por Prioridad'}
              </span>
              {sortConfig.key === 'priority' && (
                sortConfig.direction === 'desc' ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Contextual Plate History Banner when searching by plate */}
        {searchPlateSummary && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/70 dark:border-zinc-800 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-zinc-200">
              <History className="w-4 h-4 text-indigo-500 shrink-0" />
              <span>
                Historial encontrado para placa{' '}
                <strong className="font-mono">{searchPlateSummary.query}</strong>:{' '}
                <strong className="font-mono tabular-nums">{searchPlateSummary.total}</strong>{' '}
                {searchPlateSummary.total === 1 ? 'orden' : 'órdenes'} (
                <span className="text-cyan-600 dark:text-cyan-400 font-semibold tabular-nums">
                  {searchPlateSummary.active} {searchPlateSummary.active === 1 ? 'activa' : 'activas'}
                </span>
                {' · '}
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                  {searchPlateSummary.completed} {searchPlateSummary.completed === 1 ? 'terminada' : 'terminadas'}
                </span>
                )
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPlateHistoryQuery(filters.search.trim())}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors cursor-pointer shrink-0"
            >
              <History className="w-3.5 h-3.5" />
              <span>Ver Historial Completo de Placa</span>
            </button>
          </div>
        )}
      </div>

      {/* Task List: Tabla Ejecutiva or Grid Cards */}
      {viewMode === 'table' ? (
        <div className="bg-white/75 dark:bg-zinc-900/75 backdrop-blur-md rounded-2xl border border-slate-200/60 dark:border-zinc-800/80 shadow-xs overflow-hidden">
          <div className="md:hidden px-3 py-1.5 bg-slate-100/70 dark:bg-zinc-800/70 border-b border-slate-200/60 dark:border-zinc-700/60 text-[10px] text-slate-500 dark:text-zinc-400 font-bold flex items-center justify-between">
            <span>Desliza para ver todas las columnas</span>
            <span>↔</span>
          </div>
          <div className="overflow-x-auto touch-pan-x bg-white/75 dark:bg-zinc-900/75 backdrop-blur-md">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-zinc-800/80 text-slate-500 dark:text-zinc-400 font-bold border-b border-slate-200 dark:border-zinc-800 uppercase tracking-wider text-[11px]">
                  
                  {/* Column 1: EDICIÓN AL PRINCIPIO (Fácil acceso para el Admin) */}
                  <th className="py-3.5 px-3 font-black text-center w-28 whitespace-nowrap bg-indigo-500/10 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-r border-slate-200/80 dark:border-zinc-800">
                    <div className="flex items-center justify-center gap-1.5">
                      <Edit className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Editar</span>
                    </div>
                  </th>

                  {/* Column 2: Placa */}
                  <th
                    onClick={() => handleSort('plate')}
                    className="py-3.5 px-4 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors select-none group"
                    title="Ordenar por Placa"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Vehículo / Placa</span>
                      {sortConfig.key === 'plate' ? (
                        sortConfig.direction === 'desc' ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> : <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>

                  {/* Column 3: Tarea */}
                  <th
                    onClick={() => handleSort('title')}
                    className="py-3.5 px-4 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors select-none group"
                    title="Ordenar por Título"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Tarea / Trabajo</span>
                      {sortConfig.key === 'title' ? (
                        sortConfig.direction === 'desc' ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> : <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>

                  {/* Column 4: Estatus */}
                  <th
                    onClick={() => handleSort('status')}
                    className="py-3.5 px-4 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors select-none group"
                    title="Ordenar por Estatus"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Estatus</span>
                      {sortConfig.key === 'status' ? (
                        sortConfig.direction === 'desc' ? <ChevronDown className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" /> : <ChevronUp className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>

                  {/* Column 5: Prioridad (Highlighted & Clickable) */}
                  <th
                    onClick={() => handleSort('priority')}
                    className={`py-3.5 px-4 font-bold cursor-pointer transition-all select-none group ${
                      sortConfig.key === 'priority'
                        ? 'bg-rose-500/15 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-x border-rose-200 dark:border-rose-800/60'
                        : 'hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                    title="Ordenar automáticamente por Prioridad (Urgente primero)"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1">
                        <span>Prioridad</span>
                        <span className="text-xs">🔥</span>
                      </span>
                      {sortConfig.key === 'priority' ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded-full font-black shadow-2xs">
                          {sortConfig.direction === 'desc' ? 'Urgentes 1º' : 'Bajas 1º'}
                          {sortConfig.direction === 'desc' ? <ChevronDown className="w-3 h-3 ml-0.5" /> : <ChevronUp className="w-3 h-3 ml-0.5" />}
                        </span>
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500 transition-colors" />
                      )}
                    </div>
                  </th>

                  {/* Column 6: Técnico Asignado */}
                  <th className="py-3.5 px-4 font-bold">Técnico Asignado</th>

                  {/* Column 7: Plazo de Entrega */}
                  <th
                    onClick={() => handleSort('date')}
                    className="py-3.5 px-4 font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors select-none group"
                    title="Ordenar por Fecha de Entrega"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Plazo de Entrega</span>
                      {sortConfig.key === 'date' ? (
                        sortConfig.direction === 'desc' ? <ChevronDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> : <ChevronUp className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>

                  {/* Column 8: Materiales y Piezas Utilizadas */}
                  <th className="py-3.5 px-4 font-bold min-w-[200px]">
                    <div className="flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-amber-500" />
                      <span>Piezas y Materiales</span>
                    </div>
                  </th>

                  <th className="py-3.5 px-4 font-bold text-center">Notas y Comentarios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                {sortedAndFilteredTasks.map((task) => {
                  const statusInfo = getStatusInfo(task.status);
                  const priorityInfo = getPriorityInfo(task.priority);
                  const plateStyle = getPlatePriorityStyle(task.priority);
                  const overdue = isOverdue(task.endDate, task.status, task);
                  const assignedTechs = getTaskAssignedTechs(task, technicians);
                  const assignedNames = getTaskAssignedNames(task, technicians);
                  const unassigned = isTaskUnassigned(task);
                  const isPendingAssignment = isTaskPendingAssignment(task);
                  const isLogsExpanded = expandedLogTaskId === task.id;

                  return (
                    <React.Fragment key={task.id}>
                      <tr
                        onClick={() => setSelectedTaskForDetail(task)}
                        className={`hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 transition-colors cursor-pointer ${
                          overdue
                            ? 'bg-rose-500/5 dark:bg-rose-950/10'
                            : isPendingAssignment
                            ? 'bg-amber-500/[0.04] dark:bg-amber-950/20'
                            : ''
                        }`}
                        title="Haz clic para ver toda la información de esta orden de trabajo"
                      >
                        
                        {/* 1. BOTÓN DE EDICIÓN AL PRINCIPIO */}
                        <td
                          onClick={(e) => e.stopPropagation()}
                          className="py-3 px-3 whitespace-nowrap text-center bg-indigo-500/[0.03] dark:bg-indigo-950/20 border-r border-slate-200/70 dark:border-zinc-800"
                        >
                          <div className="flex items-center justify-center gap-1">
                            {isTaskCompleted(task.status) ? (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-black"
                                title="Orden cerrada: modo solo lectura. Nadie puede modificarla ni agregar piezas."
                              >
                                <Lock className="w-3 h-3 shrink-0" />
                                <span>Cerrada</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenEditTaskModal(task)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-all cursor-pointer shadow-xs hover:shadow hover:scale-105 active:scale-95"
                                title={`Editar orden de trabajo ${task.licensePlate || task.title}`}
                              >
                                <Edit className="w-3.5 h-3.5" />
                                <span>Editar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              id={`delete-task-btn-${task.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTask(task.id);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-all cursor-pointer active:scale-90 focus:outline-none focus:ring-2 focus:ring-rose-400/40"
                              title="Eliminar orden de trabajo"
                              aria-label="Eliminar orden de trabajo"
                            >
                              <Trash2 className="w-4 h-4 transition-transform hover:scale-110" />
                            </button>
                            {assignedTechs.length > 0 && onNotifyWhatsApp && (
                              <button
                                type="button"
                                onClick={() => onNotifyWhatsApp(task)}
                                className="p-1.5 rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors cursor-pointer"
                                title="Enviar orden de trabajo y enlace por WhatsApp al técnico"
                              >
                                <MessageCircle className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500/20" />
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 2. Placa (Color según prioridad; Parpadea si no está asignada; Click para abrir Historial) */}
                        <td className="py-3 px-4 max-w-[220px] whitespace-normal align-middle">
                          {(() => {
                            const normP = normalizeLicensePlate(task.licensePlate);
                            const plateCounts = normP ? plateCountsMap.get(normP) : undefined;
                            const hasMultipleOrders = plateCounts && plateCounts.total > 1;

                            return (
                              <div className="flex items-center gap-1.5 max-w-full">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    if (task.licensePlate) {
                                      e.stopPropagation();
                                      setPlateHistoryQuery(task.licensePlate);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 max-w-full text-left whitespace-normal break-words leading-snug font-mono font-black text-sm px-2.5 py-1 rounded-lg border-2 shadow-xs tracking-wider transition-transform ${
                                    task.licensePlate ? 'cursor-pointer hover:scale-[1.03]' : ''
                                  } ${plateStyle?.badgeBg || 'bg-slate-100'} ${
                                    isPendingAssignment ? 'animate-plate-blink ring-2 ring-amber-500/80 dark:ring-amber-400' : ''
                                  }`}
                                  title={
                                    task.licensePlate
                                      ? `Ver historial completo de órdenes para la placa ${task.licensePlate}${
                                          plateCounts ? ` (${plateCounts.total} órdenes en total)` : ''
                                        }`
                                      : 'Sin placa asignada'
                                  }
                                >
                                  <Car className={`w-3.5 h-3.5 shrink-0 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                                  <span className="whitespace-normal break-words leading-snug">
                                    {task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}
                                  </span>
                                  {isPendingAssignment && (
                                    <span className="relative flex h-2 w-2 shrink-0 ml-0.5" title="Alerta: Sin Asignar">
                                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80"></span>
                                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                                    </span>
                                  )}
                                </button>
                                {hasMultipleOrders && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPlateHistoryQuery(task.licensePlate || '');
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 font-mono text-[10px] font-bold tabular-nums transition-colors cursor-pointer shrink-0"
                                    title={`Esta placa tiene ${plateCounts.total} órdenes registradas (${plateCounts.active} activas, ${plateCounts.completed} terminadas)`}
                                  >
                                    <History className="w-2.5 h-2.5" />
                                    <span>{plateCounts.total}</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                        </td>

                        {/* 3. Tarea / Trabajo (Parpadea si no está asignada) */}
                        <td className="py-3 px-4 min-w-[200px]">
                          <div className="flex items-center gap-2">
                            <div
                              className={`font-extrabold text-sm line-clamp-1 ${
                                isPendingAssignment
                                  ? 'animate-title-blink font-black text-amber-600 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {task.title}
                            </div>
                            {isPendingAssignment && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 px-1.5 py-0.5 rounded shadow-2xs animate-badge-pulse shrink-0">
                                <span>⚠️ Sin Asignar</span>
                              </span>
                            )}
                          </div>
                          {task.description && (
                            <p className="text-slate-500 dark:text-zinc-400 text-[11px] line-clamp-1 mt-0.5">
                              {task.description}
                            </p>
                          )}
                          <span className="inline-block mt-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-zinc-700">
                            {task.category || 'Mantenimiento'}
                          </span>
                        </td>

                        {/* Estatus Selector */}
                        <td onClick={(e) => e.stopPropagation()} className="py-3 px-4 whitespace-nowrap">
                          {isTaskCompleted(task.status) ? (
                            <span
                              className="inline-flex items-center gap-1.5 text-xs font-black px-2.5 py-1 rounded-lg border bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40"
                              title="Orden cerrada: nadie (ni administrador ni técnico) puede cambiar el estatus ni reabrirla"
                            >
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>✅ Completado</span>
                            </span>
                          ) : (
                            <select
                              value={task.status}
                              onChange={(e) => {
                                const newStatus = e.target.value as TaskStatus;
                                if (newStatus === 'pausado' && onRequestPause) {
                                  onRequestPause(task);
                                } else {
                                  handleAdminStatusChange(task.id, newStatus);
                                }
                              }}
                              className={`text-xs font-bold px-2.5 py-1 rounded-lg border focus:outline-none cursor-pointer ${
                                task.status === 'pendiente'
                                  ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
                                  : task.status === 'en_proceso'
                                  ? 'bg-cyan-100 text-cyan-900 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40'
                                  : task.status === 'pausado'
                                  ? 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40'
                                  : 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                              }`}
                            >
                              <option value="pendiente">⏳ Pendiente</option>
                              <option value="en_proceso">⚡ En Proceso</option>
                              <option value="pausado">⏸️ Pausado</option>
                              <option value="completado">✅ Completado</option>
                            </select>
                          )}
                          {task.status === 'pausado' && (() => {
                            const offHours = isTaskOffHoursPaused(task);
                            return (
                              <div className={`mt-1 flex items-center gap-1 text-[10px] font-medium ${
                                offHours
                                  ? 'text-indigo-700 dark:text-indigo-300'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}>
                                <span
                                  className="truncate max-w-[175px]"
                                  title={
                                    offHours
                                      ? `Fuera de Horario Laboral (${workHoursLabel}) • Tiempo detenido sin contabilizar. ${task.pauseReason || ''}`
                                      : task.pauseReason
                                      ? `Motivo: ${task.pauseReason}`
                                      : 'Pausado'
                                  }
                                >
                                  {offHours
                                    ? '🌙 Fuera de Horario (No contado)'
                                    : task.pauseReason
                                    ? `⏸️ ${task.pauseReason}`
                                    : '⏸️ Sin motivo registrado'}
                                </span>
                                {onRequestPause && !isTaskCompleted(task.status) && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onRequestPause(task);
                                    }}
                                    className={`${
                                      offHours
                                        ? 'text-indigo-600 dark:text-indigo-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    } hover:underline font-bold shrink-0 cursor-pointer`}
                                    title="Editar motivo de pausa"
                                  >
                                    Editar
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                          {(() => {
                            const pSecs = getTaskTotalProcessSeconds(task);
                            const pInfo = getTaskPauseInfo(task);
                            const effSchedule = getEffectiveTaskWorkSchedule(task);
                            const outsideNow =
                              !isTaskCompleted(task.status) &&
                              !effSchedule.includeOffHours &&
                              isOutsideWorkHours(new Date(), effSchedule);
                            return (
                              <div className="mt-1 flex flex-col gap-0.5 text-[10px]">
                                <div
                                  className="font-mono font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1"
                                  title={
                                    effSchedule.includeOffHours
                                      ? 'Horario continuo 24h (incluye fuera de horario)'
                                      : `Solo suma horas dentro de ${effSchedule.label}. Fuera de horario no cuenta.`
                                  }
                                >
                                  {pInfo.isOffHoursPaused || outsideNow ? (
                                    <Moon className="w-3 h-3 text-indigo-500" />
                                  ) : (
                                    <Timer className="w-3 h-3 text-cyan-500" />
                                  )}
                                  <span>
                                    Proceso: {formatSecondsToTime(pSecs)}
                                    {pInfo.isOffHoursPaused || outsideNow ? ' (Fuera horario)' : ''}
                                  </span>
                                </div>
                                {effSchedule.isCustom && (
                                  <div className="font-mono text-indigo-600 dark:text-indigo-300 font-semibold flex items-center gap-1">
                                    <Clock className="w-2.5 h-2.5" />
                                    <span>
                                      {effSchedule.includeOffHours ? 'Turno 24h autorizado' : `Turno: ${effSchedule.label}`}
                                    </span>
                                  </div>
                                )}
                                {pInfo.pauseSeconds > 0 && (
                                  <div className="font-mono text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1">
                                    <Pause className="w-2.5 h-2.5 fill-amber-500" />
                                    <span>Pausa: {pInfo.formattedTime} ({pInfo.countablePauseCount || pInfo.pauseCount})</span>
                                  </div>
                                )}
                                {pInfo.offHoursPauseSeconds > 0 && (
                                  <div
                                    className="font-mono text-indigo-700 dark:text-indigo-300 font-semibold flex items-center gap-1"
                                    title={`Tiempo pausado manualmente fuera de horario laboral (${effSchedule.offHoursLabel}) • Excluido del conteo`}
                                  >
                                    <Moon className="w-2.5 h-2.5" />
                                    <span>Pausa fuera horario: {pInfo.formattedOffHoursTime} (No contado)</span>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          {(() => {
                            const collab = getTaskCollaborationStatus(task, technicians, actorId, effectiveRole);
                            if (collab.isMultiTech) {
                              return (
                                <div className="mt-1.5 space-y-1">
                                  <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    <Users className="w-3 h-3 text-indigo-500" />
                                    <span>Colaboración: {collab.completedCount}/{collab.totalAssignedCount}</span>
                                  </div>
                                  {!isTaskCompleted(task.status) && (onCompleteSubTask || onReopenSubTask) && (
                                    <div className="flex flex-wrap gap-1">
                                      {assignedTechs.map((tech) => {
                                        const isDone = (task.completedTechIds || []).includes(tech.id);
                                        return (
                                          <button
                                            key={tech.id}
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (isDone) {
                                                onReopenSubTask?.(task.id, tech.id);
                                              } else {
                                                onCompleteSubTask?.(task.id, tech.id);
                                              }
                                            }}
                                            title={isDone ? `Reabrir sub-tarea de ${tech.name}` : `Completar sub-tarea de ${tech.name}`}
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border transition-colors cursor-pointer ${
                                              isDone
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                                                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-cyan-500/20'
                                            }`}
                                          >
                                            {isDone ? '✓' : '○'} {tech.name.split(' ')[0]}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </td>

                        {/* Prioridad */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border ${priorityInfo?.badgeBg || 'bg-slate-100'}`}>
                            {priorityInfo?.label || 'Prioridad'}
                          </span>
                        </td>

                        {/* Técnico Asignado */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {unassigned ? (
                            isTaskCompleted(task.status) ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-700">
                                <Lock className="w-3 h-3" />
                                <span>Sin Asignar</span>
                              </span>
                            ) : (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenEditTaskModal(task);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 px-2.5 py-1 rounded-lg border-2 border-amber-400 dark:border-amber-500 animate-badge-pulse transition-colors cursor-pointer shadow-xs"
                                title="Click para asignar técnico inmediatamente"
                              >
                                <UserX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-bounce" />
                                <span>⚠️ ¡Asignar Técnico!</span>
                              </button>
                            )
                          ) : (
                            <div className="flex items-center gap-2 max-w-[200px]">
                              {/* Stack of avatars */}
                              <div className="flex items-center -space-x-1.5 shrink-0">
                                {assignedTechs.slice(0, 3).map((tech) => (
                                  <div
                                    key={tech.id}
                                    className="w-6 h-6 rounded-full flex items-center justify-center text-white font-bold text-[10px] ring-1 ring-white dark:ring-zinc-800 shadow-xs"
                                    style={{ backgroundColor: tech.avatarColor || '#3b82f6' }}
                                    title={`${tech.name || 'Técnico'} (${tech.specialty || 'General'})`}
                                  >
                                    {(tech.name || 'T').substring(0, 2).toUpperCase()}
                                  </div>
                                ))}
                                {assignedTechs.length > 3 && (
                                  <div className="w-6 h-6 rounded-full bg-slate-600 text-white font-bold text-[9px] flex items-center justify-center ring-1 ring-white dark:ring-zinc-800">
                                    +{assignedTechs.length - 3}
                                  </div>
                                )}
                              </div>
                              <span className="font-semibold text-slate-800 dark:text-zinc-200 text-xs truncate" title={assignedNames}>
                                {assignedNames}
                              </span>
                              {onNotifyWhatsApp && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onNotifyWhatsApp(task);
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 font-bold text-[10px] transition-colors cursor-pointer shrink-0 ml-auto"
                                  title="Notificar asignación por WhatsApp"
                                >
                                  <MessageCircle className="w-3 h-3 text-emerald-500 fill-emerald-500/20" />
                                  <span className="hidden xl:inline">WhatsApp</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Plazo / Vencimiento */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className={`font-semibold text-xs ${overdue ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-700 dark:text-zinc-300'}`}>
                              {formatDateShort(task.endDate)}
                            </span>
                            {overdue ? (
                              <span className="text-[10px] font-extrabold text-rose-500 flex items-center gap-1 animate-pulse">
                                <AlertTriangle className="w-3 h-3" /> ¡Fuera de plazo!
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                                Inicio: {formatDateShort(task.startDate)}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Materiales y Piezas Utilizadas */}
                        <td className="py-3 px-4 max-w-[240px]">
                          {task.usedParts && task.usedParts.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap gap-1">
                                {task.usedParts.map((p, pIdx) => {
                                  const isExternal = p.source === 'external';
                                  return (
                                    <span
                                      key={p.id || pIdx}
                                      className={`inline-flex items-center gap-1 font-mono text-[10px] font-bold px-1.5 py-0.5 rounded shadow-2xs border ${
                                        isExternal
                                          ? 'bg-cyan-950 text-cyan-300 border-cyan-500/40'
                                          : 'bg-slate-900 text-amber-400 border-amber-500/30'
                                      }`}
                                      title={`${p.name} - ${p.quantity} ${p.unit || 'pza'}${isExternal ? ` (${p.warehouseName || 'Otra Bodega'})` : ''}`}
                                    >
                                      <span className={isExternal ? 'text-cyan-200 font-sans' : 'text-amber-300'}>
                                        {isExternal ? (p.warehouseName || 'Otra Bodega') : `[${p.code}]`}
                                      </span>
                                      <span className="text-slate-200 font-sans font-medium truncate max-w-[95px]">{p.name}</span>
                                      <span className={isExternal ? 'text-cyan-300' : 'text-amber-400'}>x{p.quantity}</span>
                                    </span>
                                  );
                                })}
                              </div>
                              {onManageTaskParts && !isTaskCompleted(task.status) && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onManageTaskParts(task);
                                  }}
                                  className="text-[10px] text-amber-600 dark:text-amber-400 hover:underline font-bold text-left cursor-pointer flex items-center gap-1"
                                >
                                  <Edit className="w-2.5 h-2.5" />
                                  <span>Editar piezas ({task.usedParts.length})</span>
                                </button>
                              )}
                            </div>
                          ) : task.materialsUsed ? (
                            <div
                              onClick={(e) => {
                                if (isTaskCompleted(task.status)) return;
                                e.stopPropagation();
                                if (onManageTaskParts) {
                                  onManageTaskParts(task);
                                } else {
                                  onOpenEditTaskModal(task);
                                }
                              }}
                              className={`p-1.5 rounded-lg bg-amber-500/10 dark:bg-zinc-800 border border-amber-500/20 dark:border-zinc-700/70 text-[11px] text-slate-800 dark:text-zinc-200 line-clamp-2 transition-colors ${
                                isTaskCompleted(task.status) ? '' : 'cursor-pointer hover:border-amber-400'
                              }`}
                              title={
                                isTaskCompleted(task.status)
                                  ? 'Orden cerrada: solo lectura'
                                  : 'Haz clic para ver o editar las piezas utilizadas'
                              }
                            >
                              {task.materialsUsed}
                            </div>
                          ) : isTaskCompleted(task.status) ? (
                            <span className="text-[11px] text-slate-400 dark:text-zinc-500 italic inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              <span>Sin piezas (Cerrada)</span>
                            </span>
                          ) : onManageTaskParts ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onManageTaskParts(task);
                              }}
                              className="text-[11px] text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 italic flex items-center gap-1 transition-colors cursor-pointer"
                              title="Registrar piezas utilizadas en esta orden con clave de producto"
                            >
                              <Package className="w-3 h-3 text-amber-500" />
                              <span>+ Registrar piezas</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenEditTaskModal(task);
                              }}
                              className="text-[11px] text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 italic flex items-center gap-1 transition-colors cursor-pointer"
                              title="Anotar materiales utilizados en esta tarea"
                            >
                              <span>+ Anotar materiales</span>
                            </button>
                          )}
                        </td>

                        {/* Bitácora Button */}
                        <td
                          onClick={(e) => e.stopPropagation()}
                          className="py-3 px-4 whitespace-nowrap text-center"
                        >
                          <button
                            onClick={() => setExpandedLogTaskId(isLogsExpanded ? null : task.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                              isLogsExpanded
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700'
                            }`}
                            title="Ver o agregar notas en la bitácora"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>{task.logs?.length || 0}</span>
                            {isLogsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Log Drawer Row */}
                      {isLogsExpanded && (
                        <tr
                          onClick={(e) => e.stopPropagation()}
                          className="bg-slate-50/90 dark:bg-zinc-800/90 border-b border-slate-200 dark:border-zinc-700"
                        >
                          <td colSpan={9} className="p-4">
                            <div className="max-w-3xl space-y-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider flex items-center gap-1.5">
                                  <MessageSquare className="w-4 h-4 text-indigo-500" />
                                  <span>Notas y Comentarios — Técnicos y Admin ({task.logs?.length || 0})</span>
                                </h4>
                              </div>

                              {/* Logs & comments list */}
                              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {task.logs && task.logs.length > 0 ? (
                                  task.logs.map((log) => (
                                    <div key={log.id} className="bg-white dark:bg-zinc-900 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-700/80 text-xs">
                                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                                        <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.author}</span>
                                        <span>{formatDateShort(log.timestamp)}</span>
                                      </div>
                                      <p className="text-slate-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">{log.message}</p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-xs text-slate-400 dark:text-zinc-500 italic">No hay notas ni comentarios registrados aún.</p>
                                )}
                              </div>

                              {/* Add log/comment form */}
                              {isTaskCompleted(task.status) ? (
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Orden cerrada: modo solo lectura. Nadie puede agregar o editar notas ni comentarios.</span>
                                </div>
                              ) : (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    if (!newLogInput.trim()) return;
                                    onAddLog(task.id, actorDisplayName, newLogInput.trim());
                                    setNewLogInput('');
                                  }}
                                  className="space-y-2 pt-1"
                                >
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      Firmarás como: <strong className="text-indigo-600 dark:text-indigo-400">{actorDisplayName}</strong>
                                    </span>
                                    <VoiceDictationButton
                                      variant="indigo"
                                      compact
                                      label="Dictar Comentario por Audio"
                                      onTranscript={(transcribed) => {
                                        setNewLogInput((prev) =>
                                          prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                                        );
                                      }}
                                    />
                                  </div>
                                  <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                                    <textarea
                                      rows={2}
                                      placeholder={`Escribe o dicta un comentario, observación o nota de cierre como ${actorDisplayName} (sin límite de palabras)...`}
                                      value={newLogInput}
                                      onChange={(e) => setNewLogInput(e.target.value)}
                                      className="flex-1 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 resize-y min-h-[54px]"
                                    />
                                    <button
                                      type="submit"
                                      disabled={!newLogInput.trim()}
                                      className="flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>Agregar Comentario</span>
                                    </button>
                                  </div>
                                </form>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={cardGridClass}>
          {sortedAndFilteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              role={effectiveRole}
              technicians={technicians}
              onUpdateStatus={handleAdminStatusChange}
              onAddLog={onAddLog}
              onViewDetail={(t) => setSelectedTaskForDetail(t)}
              onEditTask={onOpenEditTaskModal}
              onDeleteTask={onDeleteTask}
              onNotifyWhatsApp={onNotifyWhatsApp}
              onManageParts={onManageTaskParts}
              onRequestPause={onRequestPause}
              onCompleteSubTask={onCompleteSubTask}
              onReopenSubTask={onReopenSubTask}
              currentUserId={actorId}
              currentUserName={actorDisplayName}
            />
          ))}
        </div>
      )}

      {sortedAndFilteredTasks.length === 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-500 dark:text-slate-400 font-medium text-sm">
            No se encontraron tareas con los filtros seleccionados.
          </p>
        </div>
      )}

      {/* Coordinators Management Panel (Admin Only) */}
      {!isCoordinatorMode && onOpenCoordinatorModal && (
        <div className="bg-white/5 dark:bg-zinc-900/5 backdrop-blur-md p-3 sm:p-3.5 rounded-xl border border-emerald-500/25 dark:border-emerald-800/40 shadow-2xs transition-all">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsCoordinatorsCollapsed(!isCoordinatorsCollapsed)}
              className="flex items-center gap-2 text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 font-bold transition-colors cursor-pointer text-left"
              title={isCoordinatorsCollapsed ? 'Expandir coordinadores' : 'Plegar sección'}
            >
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
                <UserCheck className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-black">
                Coordinadores ({coordinators.length})
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300">
                {isCoordinatorsCollapsed ? (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                    <span>Ver</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <span className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md">
                    <span>Plegar</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCoordinatorModal()}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Agregar Coordinador</span>
            </button>
          </div>

          {!isCoordinatorsCollapsed && coordinators.length === 0 && (
            <div className="mt-3 pt-4 pb-3 border-t border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3 px-3 rounded-xl bg-slate-50/70 dark:bg-zinc-900/40">
              <div className="flex items-center gap-2.5 text-left">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-200">
                    No hay coordinadores registrados todavía
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Registra a tus coordinadores con su número de teléfono para que entren en su ventana y vean únicamente a sus propios técnicos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenCoordinatorModal()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-xs whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Crear Primer Coordinador</span>
              </button>
            </div>
          )}

          {!isCoordinatorsCollapsed && coordinators.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800">
              {coordinators.map((coord) => {
                const coordTechs = technicians.filter((t) => t.coordinatorId === coord.id);
                const coordTechIds = new Set(coordTechs.map((t) => t.id));
                const coordActiveTasks = tasks.filter(
                  (t) =>
                    !isTaskCompleted(t.status) &&
                    (t.coordinatorId === coord.id ||
                      (t.assignedToIds || []).some((id) => coordTechIds.has(id)) ||
                      (t.assignedTo ? coordTechIds.has(t.assignedTo) : false))
                ).length;

                return (
                  <div
                    key={coord.id}
                    className="bg-white/60 dark:bg-zinc-900/60 p-3 rounded-xl border border-slate-200 dark:border-zinc-800 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-2xs shrink-0"
                          style={{ backgroundColor: coord.avatarColor || '#10b981' }}
                        >
                          {(coord.name || 'C').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm truncate">
                            {coord.name}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                            @{coord.username}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                          coord.status === 'inactivo'
                            ? 'bg-slate-200 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {coord.status === 'inactivo' ? 'Inactivo' : 'Activo'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 space-y-0.5">
                      <div className="truncate">{coord.specialty || 'Coordinación de Taller'}</div>
                      {(coord.phone || coord.phoneHint) && (
                        <div className="flex items-center gap-1 truncate">
                          <Phone className="w-3 h-3 shrink-0" />
                          <span>{coord.phone || coord.phoneHint}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-zinc-800 text-[11px]">
                      <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-300 font-semibold tabular-nums">
                        <span>{coordTechs.length} técnicos</span>
                        <span>·</span>
                        <span>{coordActiveTasks} activas</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenCoordinatorModal(coord)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                          title={`Editar coordinador ${coord.name}`}
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteCoordinator && (
                          <button
                            type="button"
                            onClick={() => onDeleteCoordinator(coord.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title={`Eliminar coordinador ${coord.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Team Technicians Bar - Compact & Collapsible (Moved to the bottom) */}
      <div className="bg-white/5 dark:bg-zinc-900/5 backdrop-blur-md p-3 sm:p-3.5 rounded-xl border border-slate-200/20 dark:border-zinc-800/30 shadow-2xs transition-all">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsTechsCollapsed(!isTechsCollapsed)}
              className="flex items-center gap-2 text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 font-bold transition-colors cursor-pointer text-left"
              title={isTechsCollapsed ? 'Expandir equipo de técnicos' : 'Plegar sección'}
            >
              <div className="p-1.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-xs sm:text-sm font-black">
                {isCoordinatorMode ? `Mis Técnicos (${workshopTechs.length})` : `Equipo de Técnicos (${workshopTechs.length})`}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300">
                {isTechsCollapsed ? (
                  <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md">
                    <span>Ver</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </span>
                ) : (
                  <span className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md">
                    <span>Plegar</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </span>
                )}
              </span>
            </button>

            {/* Quick mini avatar strip when collapsed */}
            {isTechsCollapsed && (
              <div className="hidden sm:flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-zinc-800">
                {workshopTechs.slice(0, 5).map((tech) => (
                  <div
                    key={tech.id}
                    className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow-2xs"
                    style={{ backgroundColor: tech.avatarColor || '#3b82f6' }}
                    title={tech.name || 'Técnico'}
                  >
                    {(tech.name || 'T').charAt(0).toUpperCase()}
                  </div>
                ))}
                {workshopTechs.length > 5 && (
                  <span className="text-[10px] font-bold text-slate-400">+{workshopTechs.length - 5}</span>
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => onOpenTechnicianModal()}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/60 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Agregar</span>
          </button>
        </div>

        {!isTechsCollapsed && workshopTechs.length === 0 && (
          <div className="mt-3 pt-4 pb-3 border-t border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3 px-3 rounded-xl bg-slate-50/70 dark:bg-zinc-900/40">
            <div className="flex items-center gap-2.5 text-left">
              <div className="p-2 rounded-xl bg-slate-200/70 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-200">
                  {isCoordinatorMode
                    ? 'No tienes técnicos asignados todavía'
                    : 'No hay técnicos registrados todavía'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {isCoordinatorMode
                    ? 'Agrega técnicos a tu equipo o solicita al Administrador que te asigne técnicos existentes.'
                    : 'Agrega a los miembros de tu equipo para asignar órdenes de trabajo y accesos individuales.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenTechnicianModal()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Agregar Primer Técnico</span>
            </button>
          </div>
        )}

        {!isTechsCollapsed && workshopTechs.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-3.5 mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800">
            {workshopTechs.map((tech) => {
              const techTasks = tasks.filter((t) => isTaskAssignedToTech(t, tech.id));
              const activeCount = techTasks.filter((t) => t.status !== 'completado').length;
              const completedTodayCount = techTasks.filter((t) => isTaskCompletedToday(t)).length;
              const isPinVisible = !!showPins[tech.id];
              const techScheduleKey =
                resolveTechnicianScheduleKey(tech.id) || resolveTechnicianScheduleKey(tech.name);
              const techScheduleSummary = techScheduleKey
                ? getTechnicianWeeklyScheduleSummary(techScheduleKey)
                : null;

              return (
                <div
                  key={tech.id}
                  className="bg-white/5 dark:bg-zinc-800/10 backdrop-blur-xs p-3 sm:p-3.5 rounded-xl border border-slate-200/20 dark:border-zinc-700/20 flex flex-col justify-between gap-2.5 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-xs transition-all group"
                >
                  {/* Clickable Profile Info Header */}
                  <div
                    onClick={() => setSelectedTechForDetail(tech)}
                    className="flex items-center gap-2.5 cursor-pointer select-none"
                    title="Haz clic para ver tareas activas, horario semanal y labores hechas hoy"
                  >
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-black text-xs shadow-2xs shrink-0 ring-1 ring-white dark:ring-zinc-800 transition-transform group-hover:scale-105 overflow-hidden"
                      style={{ backgroundColor: tech.avatarColor || '#3b82f6' }}
                    >
                      {tech.avatarUrl ? (
                        <img src={tech.avatarUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        (tech.name || 'T').substring(0, 2).toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800 dark:text-zinc-100 text-xs sm:text-sm flex items-center justify-between gap-1">
                        <span className="truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {tech.name}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 transition-transform group-hover:translate-x-0.5 shrink-0" />
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {tech.specialty}
                      </div>
                      {!isCoordinatorMode && tech.coordinatorName && (
                        <div className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold max-w-full truncate">
                          <UserCheck className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{tech.coordinatorName}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Compact Automatic Weekly Schedule Strip */}
                  {techScheduleSummary && (
                    <div
                      onClick={() => setSelectedTechForDetail(tech)}
                      className="px-2 py-1.5 rounded-lg bg-indigo-500/10 dark:bg-indigo-950/35 border border-indigo-500/25 cursor-pointer space-y-0.5"
                      title={
                        techScheduleSummary.nextWeekLabel
                          ? `${techScheduleSummary.weekdayDaysPrefix}: ${techScheduleSummary.weekdayLabel}${techScheduleSummary.fridayLabel ? ` • ${techScheduleSummary.fridayLabel}` : ''} • ${techScheduleSummary.thisSaturdayLabel} • ${techScheduleSummary.nextWeekLabel}`
                          : `${techScheduleSummary.weekdayDaysPrefix}: ${techScheduleSummary.weekdayLabel}${techScheduleSummary.fridayLabel ? ` • ${techScheduleSummary.fridayLabel}` : ''} • ${techScheduleSummary.thisSaturdayLabel}`
                      }
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1 truncate">
                          <Clock className="w-2.5 h-2.5 shrink-0" />
                          <span>{techScheduleSummary.weekdayDaysPrefix}: {techScheduleSummary.weekdayLabel}</span>
                        </span>
                      </div>
                      {techScheduleSummary.fridayLabel && (
                        <div className="text-[9.5px] font-mono font-bold text-sky-700 dark:text-sky-300 truncate">
                          {techScheduleSummary.fridayLabel}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1 text-[9.5px]">
                        <span
                          className={`font-bold truncate ${
                            techScheduleSummary.worksThisSaturday
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {techScheduleSummary.thisSaturdayLabel}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Counters Row / Active Activity Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedTechForDetail(tech)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/15 dark:bg-zinc-900/20 backdrop-blur-xs border border-slate-200/40 dark:border-zinc-700/40 text-xs hover:border-indigo-400 dark:hover:border-indigo-500 transition-all cursor-pointer shadow-2xs group/btn"
                    title="Ver tareas del técnico y labores de hoy"
                  >
                    <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                      <Activity className="w-3 h-3 text-indigo-500 shrink-0" />
                      <span>{activeCount} {activeCount === 1 ? 'activa' : 'activas'}</span>
                    </span>

                    {completedTodayCount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black">
                        <Trophy className="w-3 h-3 shrink-0" />
                        <span>{completedTodayCount} hoy</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium">0 hoy</span>
                    )}
                  </button>

                  {/* Actions & Security Toolbar */}
                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-200/70 dark:border-zinc-700/50">
                    {/* Security status badge (PIN strictly hidden) */}
                    <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400 font-medium">
                      <ShieldCheck className="w-3 h-3 text-emerald-500" />
                      <span>Clave Privada</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* WhatsApp welcome credentials button */}
                      <button
                        type="button"
                        onClick={() => {
                          const msg = buildTechnicianGeneralWhatsAppMessage(tech);
                          openWhatsAppChat(tech.phone, msg);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                        title={`Enviar credenciales y enlace directo por WhatsApp a ${tech.name}`}
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                      </button>

                      {/* Move to last button */}
                      {onReorderTechnician && (
                        <button
                          type="button"
                          onClick={() => onReorderTechnician(tech.id, true)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                          title="Mover técnico al final de la lista"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        onClick={() => onOpenTechnicianModal(tech)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
                        title="Editar datos / cambiar PIN del técnico"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>

                      {onDeleteTechnician && (
                        <button
                          type="button"
                          id={`delete-tech-btn-${tech.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTechnician(tech.id);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-colors cursor-pointer"
                          title="Eliminar técnico"
                          aria-label={`Eliminar técnico ${tech.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dynamic Work Schedule Configuration Section (Admin Panel) */}
      <WorkScheduleSection
        sectionRef={workScheduleSectionRef}
        isCollapsed={isWorkScheduleCollapsed}
        onToggleCollapsed={() => setIsWorkScheduleCollapsed((prev) => !prev)}
        onScheduleSaved={(updated) => setWorkSchedule({ ...updated })}
      />

      {/* Technician Detail / Work Report Modal */}
      {selectedTechForDetail && (
        <TechnicianDetailModal
          isOpen={!!selectedTechForDetail}
          onClose={() => setSelectedTechForDetail(null)}
          technician={selectedTechForDetail}
          tasks={tasks}
          onUpdateTaskStatus={handleAdminStatusChange}
          onRequestPause={onRequestPause}
          onCompleteSubTask={onCompleteSubTask}
          onReopenSubTask={onReopenSubTask}
          onAddLog={onAddLog}
          onViewTaskDetail={(t) => setSelectedTaskForDetail(t)}
          onOpenEditTaskModal={onOpenEditTaskModal}
          onOpenCreateTaskModal={() => {
            setSelectedTechForDetail(null);
            onOpenCreateTaskModal();
          }}
          onFilterInMainView={(techId) => {
            setFilters((prev) => ({ ...prev, technicianId: techId }));
          }}
          onUpdateTechnicianStatus={onUpdateTechnicianStatus}
          onOpenEditTechnicianProfile={(tech) => {
            setSelectedTechForDetail(null);
            onOpenTechnicianModal(tech);
          }}
        />
      )}

      {/* Executive Report & Materials Modal */}
      {isReportModalOpen && (
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          tasks={tasks}
          technicians={technicians}
          initialViewMode={reportModalInitialTab}
          onUpdateTaskMaterials={onUpdateTaskMaterials}
          onOpenPartsReport={() => {
            setIsReportModalOpen(false);
            setIsPartsReportModalOpen(true);
          }}
        />
      )}

      {/* Parts Inventory & Stock Report Modal */}
      {isPartsReportModalOpen && (
        <PartsReportModal
          isOpen={isPartsReportModalOpen}
          onClose={() => setIsPartsReportModalOpen(false)}
          parts={parts}
          tasks={tasks}
          technicians={technicians}
          userRole={effectiveRole}
          onOpenPartsCatalog={onOpenPartsCatalogModal}
        />
      )}

      {/* Work Order Comprehensive Detail Modal */}
      {selectedTaskForDetail && (
        <TaskDetailModal
          isOpen={!!selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          task={tasks.find((t) => t.id === selectedTaskForDetail.id) || selectedTaskForDetail}
          technicians={technicians}
          currentRole={effectiveRole}
          currentUserName={actorDisplayName}
          onOpenEditTaskModal={onOpenEditTaskModal}
          onManageTaskParts={onManageTaskParts}
          onNotifyWhatsApp={onNotifyWhatsApp}
          onUpdateTaskStatus={handleAdminStatusChange}
          onRequestPause={onRequestPause}
          onCompleteSubTask={onCompleteSubTask}
          onReopenSubTask={onReopenSubTask}
          onAddLog={onAddLog}
          plateHistoryCount={
            selectedTaskForDetail.licensePlate
              ? plateCountsMap.get(normalizeLicensePlate(selectedTaskForDetail.licensePlate))?.total
              : undefined
          }
          onViewPlateHistory={(plate) => {
            setSelectedTaskForDetail(null);
            setPlateHistoryQuery(plate);
          }}
        />
      )}

      {/* Completed Tasks Archive Modal (Organized 1-click access) */}
      <CompletedTasksModal
        isOpen={isCompletedModalOpen}
        onClose={() => setIsCompletedModalOpen(false)}
        tasks={tasks}
        technicians={technicians}
        onUpdateTaskStatus={handleAdminStatusChange}
        onAddLog={onAddLog}
        onViewTaskDetail={(t) => setSelectedTaskForDetail(t)}
        onEditTask={onOpenEditTaskModal}
        onDeleteTask={onDeleteTask}
        onNotifyWhatsApp={onNotifyWhatsApp}
        onManageParts={onManageTaskParts}
        onViewPlateHistory={(plate) => {
          setIsCompletedModalOpen(false);
          setPlateHistoryQuery(plate);
        }}
      />

      {/* License Plate Order History Modal */}
      <PlateHistoryModal
        isOpen={plateHistoryQuery !== null}
        onClose={() => setPlateHistoryQuery(null)}
        initialPlate={plateHistoryQuery || ''}
        tasks={tasks}
        technicians={technicians}
        onSelectTask={(task) => {
          setPlateHistoryQuery(null);
          setSelectedTaskForDetail(task);
        }}
        onEditTask={(task) => {
          setPlateHistoryQuery(null);
          onOpenEditTaskModal(task);
        }}
        onUpdateTaskStatus={handleAdminStatusChange}
        onAddLog={onAddLog}
      />

      {/* Admin Visual Customization Modal */}
      <AdminCustomizationModal
        isOpen={isAdminCustomizationOpen}
        onClose={handleCloseAdminCustomization}
        settings={adminSettings}
        onSaveSettings={handleSaveAdminSettings}
      />

      {/* Admin WhatsApp Notifications Configuration Modal */}
      <AdminWhatsAppConfigModal
        isOpen={isWhatsAppConfigOpen}
        onClose={() => setIsWhatsAppConfigOpen(false)}
        activeAdmin={activeAdmin}
        onUpdateAdminPhone={onUpdateAdminPhone}
      />

      {/* Admin Order Completion Confirmation & Optional Comment Modal */}
      {taskForCompletionNote && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => {
            if (!isSubmittingCompletion) {
              setTaskForCompletionNote(null);
              setCompletionNoteText('');
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-zinc-900 border-2 border-emerald-500/70 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                    ¿Cerrar esta orden de trabajo?
                  </h3>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {taskForCompletionNote.licensePlate && (
                      <span className="font-mono text-xs font-black px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                        {taskForCompletionNote.licensePlate}
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">
                      {taskForCompletionNote.title}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={() => {
                  setTaskForCompletionNote(null);
                  setCompletionNoteText('');
                }}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                title="Cancelar y mantener abierta"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Prominent irreversible notice for Admin */}
            <div className="p-3.5 rounded-2xl bg-amber-500/12 dark:bg-amber-950/40 border border-amber-500/40 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                <p className="font-black">Cierre definitivo (solo lectura)</p>
                <p className="mt-0.5 opacity-95">
                  Una vez cerrada esta orden de trabajo, quedará bloqueada permanentemente: <strong>nadie (ni administrador ni técnico) podrá modificarla, agregar piezas ni editar notas</strong>.
                </p>
              </div>
            </div>

            {/* Admin Closing Comment / Report */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Comentario de cierre del Administrador (opcional):</span>
                </label>
                <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                  {completionNoteText.trim() ? completionNoteText.trim().split(/\s+/).length : 0} palabras • Sin límite
                </span>
              </div>

              {/* Quick 1-tap shortcut chips */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  '✅ Revisado y entregado al cliente OK',
                  '🔧 Trabajo finalizado y verificado por Administración',
                  '⚡ Pruebas eléctricas y funcionamiento OK',
                  '🛠️ Sustitución de componentes completada',
                  '📋 Orden cerrada administrativamente'
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setCompletionNoteText((prev) => (prev.trim() ? `${prev.trim()} • ${chip}` : chip));
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-300 dark:border-zinc-700 hover:border-emerald-500 shadow-2xs active:scale-95 transition-all cursor-pointer text-left"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <VoiceDictationButton
                variant="emerald"
                compact
                label="Dictar Comentario de Cierre por Audio"
                disabled={isSubmittingCompletion}
                onTranscript={(transcribed) => {
                  setCompletionNoteText((prev) =>
                    prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                  );
                }}
              />

              <textarea
                rows={3}
                value={completionNoteText}
                onChange={(e) => setCompletionNoteText(e.target.value)}
                placeholder="Opcional: escribe o dicta el comentario o resumen de cierre como Administrador (se guardará en la bitácora y en los reportes PDF/Excel)..."
                className="w-full bg-slate-50 dark:bg-zinc-800/80 rounded-2xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 border-2 border-emerald-400/70 dark:border-emerald-600 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 resize-y min-h-[80px] font-medium shadow-xs leading-relaxed"
              />
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Se firmará como: <strong className="text-emerald-700 dark:text-emerald-400">{actorDisplayName}</strong>
              </p>
            </div>

            {/* Clear Confirm / Cancel Actions */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={() => {
                  setTaskForCompletionNote(null);
                  setCompletionNoteText('');
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 text-xs font-extrabold disabled:opacity-50 transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>No, cancelar</span>
              </button>

              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={handleConfirmAdminCompletion}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isSubmittingCompletion
                    ? 'Cerrando orden...'
                    : completionNoteText.trim()
                    ? 'Sí, guardar comentario y cerrar orden'
                    : 'Sí, confirmar y cerrar orden'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
