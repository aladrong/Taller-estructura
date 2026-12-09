import React, { useState, useMemo, useEffect } from 'react';
import { Task, Technician, TaskStatus, TaskPriority } from '../types';
import {
  formatDateShort,
  formatFullDateTime,
  formatSecondsToTime,
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  getTaskAssignedTechs,
  getTaskAssignedNames,
  getTaskActiveWorkSeconds,
  getTaskSlaTiming,
  getTaskCreationIso,
  getTaskCompletedIso,
  normalizeLicensePlate,
  isTaskCompleted,
  WORK_SCHEDULE_CHANGED_EVENT
} from '../utils/formatters';
import { TaskDetailModal } from './TaskDetailModal';
import { PlateHistoryModal } from './PlateHistoryModal';
import {
  Eye,
  Lock,
  Search,
  X,
  CheckCircle2,
  Activity,
  Clock,
  Pause,
  Layers,
  Car,
  Users,
  Timer,
  Package,
  MessageSquare,
  History,
  LayoutGrid,
  Table as TableIcon,
  ArrowUpDown,
  AlertTriangle,
  RotateCcw,
  Palette
} from 'lucide-react';

export type ViewerColorTheme = 'claro' | 'calido' | 'menta' | 'noche';

export interface ViewerThemeConfig {
  id: ViewerColorTheme;
  label: string;
  description: string;
  isDark: boolean;
  swatchBg: string;
  swatchAccent: string;
  pageBg: string;
  navbarClass: string;
  headerBorder: string;
  kickerText: string;
  kickerSubText: string;
  headingText: string;
  bodyText: string;
  mutedText: string;
  surface: string;
  cardSurface: string;
  inputSurface: string;
  segmentTrack: string;
  segmentActive: string;
  segmentInactive: string;
  secondaryBtn: string;
  tableHeader: string;
  tableDivider: string;
  tableRow: string;
  titleHover: string;
  actionBtn: string;
  linkAction: string;
  allActiveBtn: string;
  allInactiveBtn: string;
  footerDivider: string;
  pauseBox: string;
  emptyIconBox: string;
  resetPrimaryBtn: string;
}

export const VIEWER_THEMES: Record<ViewerColorTheme, ViewerThemeConfig> = {
  claro: {
    id: 'claro',
    label: 'Claro',
    description: 'Fondo azul cielo muy suave y alto contraste para lectura cómoda',
    isDark: false,
    swatchBg: '#F3F7FB',
    swatchAccent: '#0284C7',
    pageBg: 'bg-[#F3F7FB] text-slate-900',
    navbarClass: 'bg-white/95 border-sky-200/80 shadow-xs',
    headerBorder: 'border-sky-200/80',
    kickerText: 'text-sky-700',
    kickerSubText: 'text-slate-600',
    headingText: 'text-slate-900',
    bodyText: 'text-slate-700',
    mutedText: 'text-slate-600',
    surface: 'bg-white border-slate-200/90 shadow-2xs',
    cardSurface: 'bg-white border-slate-200/90 hover:border-sky-400 shadow-2xs',
    inputSurface:
      'bg-slate-50/90 border-slate-300/80 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-sky-500',
    segmentTrack: 'bg-sky-50/90 border-sky-200/80',
    segmentActive: 'bg-white text-sky-900 shadow-xs',
    segmentInactive: 'text-slate-600 hover:text-slate-900',
    secondaryBtn: 'bg-white border-sky-200 hover:bg-sky-50 text-sky-900',
    tableHeader: 'bg-sky-50/90 border-sky-200/80 text-slate-700',
    tableDivider: 'divide-slate-200/75',
    tableRow: 'odd:bg-white even:bg-slate-50/60 hover:bg-sky-50/80',
    titleHover: 'group-hover:text-sky-700',
    actionBtn:
      'bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-600 hover:border-sky-600 hover:text-white',
    linkAction: 'text-sky-700 hover:text-sky-900',
    allActiveBtn: 'bg-sky-700 text-white border-sky-700 shadow-xs',
    allInactiveBtn:
      'bg-white text-slate-800 border-slate-200 hover:border-sky-300 hover:bg-sky-50/50',
    footerDivider: 'border-slate-200/80',
    pauseBox: 'text-orange-900 bg-orange-50 border border-orange-200/90',
    emptyIconBox: 'bg-sky-50 text-sky-600 border border-sky-100',
    resetPrimaryBtn: 'bg-sky-700 hover:bg-sky-800 text-white'
  },
  calido: {
    id: 'calido',
    label: 'Cálido',
    description: 'Tono papel marfil cálido que reduce el cansancio visual',
    isDark: false,
    swatchBg: '#F8F3EA',
    swatchAccent: '#B45309',
    pageBg: 'bg-[#F8F3EA] text-stone-900',
    navbarClass: 'bg-[#FFFDF9]/95 border-[#E5DAC8] shadow-xs',
    headerBorder: 'border-[#E5DAC8]',
    kickerText: 'text-amber-800',
    kickerSubText: 'text-stone-600',
    headingText: 'text-stone-900',
    bodyText: 'text-stone-700',
    mutedText: 'text-stone-600',
    surface: 'bg-[#FFFDF9] border-[#E5DAC8] shadow-2xs',
    cardSurface: 'bg-[#FFFDF9] border-[#E5DAC8] hover:border-amber-500/80 shadow-2xs',
    inputSurface:
      'bg-[#FBF8F2] border-[#DDD0BC] text-stone-900 placeholder:text-stone-500 focus:bg-white focus:border-amber-600',
    segmentTrack: 'bg-[#F1E9DC] border-[#E2D6C3]',
    segmentActive: 'bg-[#FFFDF9] text-stone-900 shadow-xs',
    segmentInactive: 'text-stone-600 hover:text-stone-900',
    secondaryBtn: 'bg-[#FFFDF9] border-[#DDD0BC] hover:bg-amber-50 text-stone-800',
    tableHeader: 'bg-[#F3ECE0] border-[#E2D6C3] text-stone-700',
    tableDivider: 'divide-[#EAE1D3]',
    tableRow: 'odd:bg-[#FFFDF9] even:bg-[#FAF6EE]/80 hover:bg-amber-50/80',
    titleHover: 'group-hover:text-amber-800',
    actionBtn:
      'bg-amber-50 border border-amber-200 text-amber-900 hover:bg-amber-700 hover:border-amber-700 hover:text-white',
    linkAction: 'text-amber-800 hover:text-amber-950',
    allActiveBtn: 'bg-amber-700 text-white border-amber-700 shadow-xs',
    allInactiveBtn:
      'bg-[#FFFDF9] text-stone-800 border-[#E2D6C3] hover:border-amber-400 hover:bg-amber-50/60',
    footerDivider: 'border-[#EAE1D3]',
    pauseBox: 'text-orange-900 bg-orange-50 border border-orange-200',
    emptyIconBox: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    resetPrimaryBtn: 'bg-amber-700 hover:bg-amber-800 text-white'
  },
  menta: {
    id: 'menta',
    label: 'Menta',
    description: 'Paleta verde menta fresca y serena con texto nítido',
    isDark: false,
    swatchBg: '#EEF7F4',
    swatchAccent: '#0F766E',
    pageBg: 'bg-[#EEF7F4] text-slate-900',
    navbarClass: 'bg-white/95 border-teal-200/80 shadow-xs',
    headerBorder: 'border-teal-200/80',
    kickerText: 'text-teal-700',
    kickerSubText: 'text-slate-600',
    headingText: 'text-slate-900',
    bodyText: 'text-slate-700',
    mutedText: 'text-slate-600',
    surface: 'bg-white border-teal-200/80 shadow-2xs',
    cardSurface: 'bg-white border-teal-200/80 hover:border-teal-500 shadow-2xs',
    inputSurface:
      'bg-teal-50/50 border-teal-200/90 text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-teal-600',
    segmentTrack: 'bg-teal-50 border-teal-200/80',
    segmentActive: 'bg-white text-teal-950 shadow-xs',
    segmentInactive: 'text-slate-600 hover:text-teal-950',
    secondaryBtn: 'bg-white border-teal-200 hover:bg-teal-50 text-teal-900',
    tableHeader: 'bg-teal-50/90 border-teal-200/80 text-teal-950',
    tableDivider: 'divide-teal-100',
    tableRow: 'odd:bg-white even:bg-teal-50/35 hover:bg-teal-50/85',
    titleHover: 'group-hover:text-teal-700',
    actionBtn:
      'bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-600 hover:border-teal-600 hover:text-white',
    linkAction: 'text-teal-700 hover:text-teal-900',
    allActiveBtn: 'bg-teal-700 text-white border-teal-700 shadow-xs',
    allInactiveBtn:
      'bg-white text-slate-800 border-teal-200/80 hover:border-teal-400 hover:bg-teal-50/60',
    footerDivider: 'border-teal-100',
    pauseBox: 'text-orange-900 bg-orange-50 border border-orange-200',
    emptyIconBox: 'bg-teal-50 text-teal-700 border border-teal-200/80',
    resetPrimaryBtn: 'bg-teal-700 hover:bg-teal-800 text-white'
  },
  noche: {
    id: 'noche',
    label: 'Noche Suave',
    description: 'Azul pizarra suave con letras claras de alta legibilidad',
    isDark: true,
    swatchBg: '#162032',
    swatchAccent: '#38BDF8',
    pageBg: 'bg-[#162032] text-slate-100',
    navbarClass: 'bg-[#1C293F]/95 border-[#314566] shadow-xs',
    headerBorder: 'border-[#314566]',
    kickerText: 'text-sky-300',
    kickerSubText: 'text-slate-300',
    headingText: 'text-slate-50',
    bodyText: 'text-slate-200',
    mutedText: 'text-slate-300',
    surface: 'bg-[#1E2C43] border-[#314566]',
    cardSurface: 'bg-[#1E2C43] border-[#314566] hover:border-sky-400/70',
    inputSurface:
      'bg-[#162235] border-[#354B6E] text-slate-100 placeholder:text-slate-400 focus:border-sky-400',
    segmentTrack: 'bg-[#162235] border-[#314566]',
    segmentActive: 'bg-[#2A3D5C] text-white shadow-xs',
    segmentInactive: 'text-slate-300 hover:text-white',
    secondaryBtn: 'bg-[#243550] border-[#364D73] hover:bg-[#2C4061] text-slate-100',
    tableHeader: 'bg-[#243550] border-[#344A6E] text-slate-200',
    tableDivider: 'divide-[#2B3E5E]',
    tableRow: 'odd:bg-[#1E2C43] even:bg-[#22324B]/80 hover:bg-[#2B3F60]',
    titleHover: 'group-hover:text-sky-300',
    actionBtn:
      'bg-sky-500/15 border border-sky-400/35 text-sky-200 hover:bg-sky-500 hover:border-sky-500 hover:text-slate-950',
    linkAction: 'text-sky-300 hover:text-sky-200',
    allActiveBtn: 'bg-sky-400 text-slate-950 border-sky-300 shadow-xs',
    allInactiveBtn:
      'bg-[#1E2C43] text-slate-100 border-[#314566] hover:border-sky-400/60 hover:bg-[#243550]',
    footerDivider: 'border-[#2E4161]',
    pauseBox: 'text-orange-200 bg-orange-950/50 border border-orange-500/35',
    emptyIconBox: 'bg-[#243550] text-sky-300 border border-[#364D73]',
    resetPrimaryBtn: 'bg-sky-400 hover:bg-sky-300 text-slate-950'
  }
};

export const VIEWER_THEME_LIST: ViewerThemeConfig[] = [
  VIEWER_THEMES.claro,
  VIEWER_THEMES.calido,
  VIEWER_THEMES.menta,
  VIEWER_THEMES.noche
];

interface ViewerViewProps {
  tasks: Task[];
  technicians: Technician[];
  theme?: ViewerColorTheme;
  onChangeTheme?: (theme: ViewerColorTheme) => void;
}

type ViewerStatusFilter = 'all' | TaskStatus;
type ViewerSortOption = 'recent' | 'oldest' | 'priority' | 'plate' | 'deadline';
type ViewerLayoutMode = 'table' | 'cards';

const PRIORITY_WEIGHT: Record<string, number> = {
  urgente: 4,
  alta: 3,
  media: 2,
  baja: 1
};

export const ViewerView: React.FC<ViewerViewProps> = ({
  tasks,
  technicians,
  theme = 'claro',
  onChangeTheme
}) => {
  const [statusFilter, setStatusFilter] = useState<ViewerStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [techFilter, setTechFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [sortBy, setSortBy] = useState<ViewerSortOption>('recent');
  const [layoutMode, setLayoutMode] = useState<ViewerLayoutMode>('table');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [plateHistoryTarget, setPlateHistoryTarget] = useState<string | null>(null);
  const [, setTimeTick] = useState(0);

  const palette = VIEWER_THEMES[theme] || VIEWER_THEMES.claro;
  const isNight = palette.isDark;

  // Refresh live work timers every 30s so displayed durations stay accurate
  useEffect(() => {
    const onScheduleChange = () => setTimeTick((n) => n + 1);
    window.addEventListener(WORK_SCHEDULE_CHANGED_EVENT, onScheduleChange);
    const interval = setInterval(() => setTimeTick((n) => n + 1), 30000);
    return () => {
      window.removeEventListener(WORK_SCHEDULE_CHANGED_EVENT, onScheduleChange);
      clearInterval(interval);
    };
  }, []);

  const selectedTask = useMemo(
    () => (selectedTaskId ? tasks.find((t) => t.id === selectedTaskId) || null : null),
    [tasks, selectedTaskId]
  );

  // Count historical orders per normalized license plate
  const plateCountsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      const norm = normalizeLicensePlate(t.licensePlate);
      if (norm) {
        map.set(norm, (map.get(norm) || 0) + 1);
      }
    }
    return map;
  }, [tasks]);

  // Status counts across all work orders
  const statusCounts = useMemo(() => {
    let en_proceso = 0;
    let pendiente = 0;
    let pausado = 0;
    let completado = 0;

    for (const t of tasks) {
      if (t.status === 'en_proceso') en_proceso++;
      else if (t.status === 'pausado') pausado++;
      else if (isTaskCompleted(t.status)) completado++;
      else pendiente++;
    }

    return {
      all: tasks.length,
      en_proceso,
      pendiente,
      pausado,
      completado
    };
  }, [tasks]);

  const normalizeText = (value?: string) =>
    (value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const filteredTasks = useMemo(() => {
    const query = normalizeText(searchQuery.trim());

    const list = tasks.filter((task) => {
      // Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'completado') {
          if (!isTaskCompleted(task.status)) return false;
        } else if (task.status !== statusFilter) {
          return false;
        }
      }

      // Priority filter
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }

      // Technician filter
      if (techFilter !== 'all') {
        const assignedTechs = getTaskAssignedTechs(task, technicians);
        if (techFilter === 'unassigned') {
          if (assignedTechs.length > 0) return false;
        } else if (!assignedTechs.some((t) => t.id === techFilter)) {
          return false;
        }
      }

      // Free-text search
      if (query) {
        const assignedNames = getTaskAssignedNames(task, technicians);
        const haystack = normalizeText(
          `${task.licensePlate || ''} ${task.title || ''} ${task.description || ''} ${task.category || ''} ${task.location || ''} ${task.id || ''} ${assignedNames}`
        );
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') {
        return (
          new Date(getTaskCreationIso(a) || 0).getTime() -
          new Date(getTaskCreationIso(b) || 0).getTime()
        );
      }
      if (sortBy === 'priority') {
        const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        if (diff !== 0) return diff;
        return (
          new Date(getTaskCreationIso(b) || 0).getTime() -
          new Date(getTaskCreationIso(a) || 0).getTime()
        );
      }
      if (sortBy === 'plate') {
        return (a.licensePlate || 'ZZZZ').localeCompare(b.licensePlate || 'ZZZZ', 'es');
      }
      if (sortBy === 'deadline') {
        return new Date(a.endDate || 0).getTime() - new Date(b.endDate || 0).getTime();
      }
      // Default: 'recent' (for completed view, sort by completion date first)
      if (statusFilter === 'completado') {
        const compA = new Date(getTaskCompletedIso(a) || a.updatedAt || a.createdAt || 0).getTime();
        const compB = new Date(getTaskCompletedIso(b) || b.updatedAt || b.createdAt || 0).getTime();
        return compB - compA;
      }
      return (
        new Date(getTaskCreationIso(b) || 0).getTime() -
        new Date(getTaskCreationIso(a) || 0).getTime()
      );
    });
  }, [tasks, technicians, statusFilter, searchQuery, techFilter, priorityFilter, sortBy]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    techFilter !== 'all' ||
    priorityFilter !== 'all';

  const resetFilters = () => {
    setStatusFilter('all');
    setSearchQuery('');
    setTechFilter('all');
    setPriorityFilter('all');
  };

  const statusButtons: Array<{
    key: ViewerStatusFilter;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    activeClass: string;
    inactiveClass: string;
    iconColor: string;
    countColor: string;
  }> = [
    {
      key: 'all',
      label: 'Todas',
      count: statusCounts.all,
      icon: Layers,
      activeClass: palette.allActiveBtn,
      inactiveClass: palette.allInactiveBtn,
      iconColor: isNight ? 'text-sky-300' : 'text-slate-600',
      countColor: isNight ? 'text-slate-50' : 'text-slate-900'
    },
    {
      key: 'en_proceso',
      label: 'En Proceso',
      count: statusCounts.en_proceso,
      icon: Activity,
      activeClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
      inactiveClass: isNight
        ? 'bg-[#1D314D] text-sky-100 border-sky-500/35 hover:border-sky-400/70'
        : 'bg-sky-50/90 text-sky-950 border-sky-200/90 hover:border-sky-400 hover:bg-sky-100/75',
      iconColor: isNight ? 'text-sky-300' : 'text-sky-700',
      countColor: isNight ? 'text-sky-200' : 'text-sky-900'
    },
    {
      key: 'pendiente',
      label: 'Pendientes',
      count: statusCounts.pendiente,
      icon: Clock,
      activeClass: 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs',
      inactiveClass: isNight
        ? 'bg-[#2C2C3C] text-amber-100 border-amber-400/35 hover:border-amber-300/70'
        : 'bg-amber-50/95 text-amber-950 border-amber-200/90 hover:border-amber-400 hover:bg-amber-100/75',
      iconColor: isNight ? 'text-amber-300' : 'text-amber-700',
      countColor: isNight ? 'text-amber-200' : 'text-amber-950'
    },
    {
      key: 'pausado',
      label: 'Pausadas',
      count: statusCounts.pausado,
      icon: Pause,
      activeClass: 'bg-orange-600 text-white border-orange-600 shadow-xs',
      inactiveClass: isNight
        ? 'bg-[#31283B] text-orange-100 border-orange-400/35 hover:border-orange-300/70'
        : 'bg-orange-50/95 text-orange-950 border-orange-200/90 hover:border-orange-400 hover:bg-orange-100/75',
      iconColor: isNight ? 'text-orange-300' : 'text-orange-700',
      countColor: isNight ? 'text-orange-200' : 'text-orange-950'
    },
    {
      key: 'completado',
      label: 'Completadas',
      count: statusCounts.completado,
      icon: CheckCircle2,
      activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
      inactiveClass: isNight
        ? 'bg-[#19333E] text-emerald-100 border-emerald-400/35 hover:border-emerald-300/70'
        : 'bg-emerald-50/90 text-emerald-950 border-emerald-200/90 hover:border-emerald-400 hover:bg-emerald-100/75',
      iconColor: isNight ? 'text-emerald-300' : 'text-emerald-700',
      countColor: isNight ? 'text-emerald-200' : 'text-emerald-950'
    }
  ];

  const getStatusTextColor = (status: TaskStatus) => {
    if (status === 'en_proceso') return isNight ? 'text-sky-300' : 'text-sky-700';
    if (status === 'pausado') return isNight ? 'text-orange-300' : 'text-orange-700';
    if (isTaskCompleted(status)) return isNight ? 'text-emerald-300' : 'text-emerald-700';
    return isNight ? 'text-amber-300' : 'text-amber-800';
  };

  const getPriorityTextColor = (priority: TaskPriority) => {
    if (priority === 'urgente')
      return isNight ? 'text-rose-300 font-bold' : 'text-rose-700 font-bold';
    if (priority === 'alta')
      return isNight ? 'text-orange-300 font-semibold' : 'text-orange-700 font-semibold';
    if (priority === 'baja')
      return isNight ? 'text-emerald-300 font-medium' : 'text-emerald-700 font-medium';
    return isNight ? 'text-slate-200 font-medium' : 'text-slate-700 font-medium';
  };

  return (
    <div className="space-y-5">
      {/* Top Page Header */}
      <div
        className={`flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b ${palette.headerBorder}`}
      >
        <div className="space-y-1">
          <div className={`flex flex-wrap items-center gap-2 text-xs font-semibold ${palette.kickerText}`}>
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span>Modo Solo Visualización</span>
            <span aria-hidden="true">·</span>
            <span className={`inline-flex items-center gap-1 font-medium ${palette.kickerSubText}`}>
              <Lock className="w-3 h-3" />
              <span>Sin permisos de edición</span>
            </span>
          </div>
          <h2
            className={`text-xl sm:text-2xl font-extrabold tracking-tight text-balance ${palette.headingText}`}
          >
            Consulta de Órdenes de Trabajo
          </h2>
          <p className={`text-xs sm:text-sm max-w-2xl leading-relaxed ${palette.mutedText}`}>
            Visualiza las órdenes completadas, en proceso, pendientes o pausadas en tiempo real. Haz clic en cualquier orden para ver su detalle completo, repuestos y bitácora.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {/* Pleasant Reading Palette Picker */}
          {onChangeTheme && (
            <div
              className={`inline-flex items-center gap-1 p-1 rounded-lg border ${palette.segmentTrack}`}
              role="group"
              aria-label="Seleccionar paleta de colores de lectura"
            >
              <span
                className={`hidden sm:inline-flex items-center gap-1 pl-2 pr-1 text-[11px] font-semibold ${palette.mutedText}`}
                title="Elige un tono cómodo para leer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Tono</span>
              </span>
              {VIEWER_THEME_LIST.map((option) => {
                const isSelected = option.id === theme;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onChangeTheme(option.id)}
                    title={option.description}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected ? palette.segmentActive : palette.segmentInactive
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${option.swatchBg} 50%, ${option.swatchAccent} 50%)`
                      }}
                    />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => setPlateHistoryTarget('')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${palette.secondaryBtn}`}
          >
            <History className={`w-4 h-4 ${palette.kickerText}`} />
            <span>Historial por Placa</span>
          </button>

          {/* View Mode Segmented Switch */}
          <div
            className={`inline-flex items-center p-1 rounded-lg border ${palette.segmentTrack}`}
            role="group"
            aria-label="Cambiar vista de órdenes"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layoutMode === 'table' ? palette.segmentActive : palette.segmentInactive
              }`}
              title="Vista de tabla"
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Tabla</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                layoutMode === 'cards' ? palette.segmentActive : palette.segmentInactive
              }`}
              title="Vista de tarjetas"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Tarjetas</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary Interactive Status Filter Buttons */}
      <div
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
        role="tablist"
        aria-label="Filtrar órdenes por estado"
      >
        {statusButtons.map((btn) => {
          const Icon = btn.icon;
          const isActive = statusFilter === btn.key;
          return (
            <button
              key={btn.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setStatusFilter(btn.key)}
              className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-left transition-all duration-150 cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isActive ? btn.activeClass : btn.inactiveClass
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-current' : btn.iconColor}`} />
                <span className="text-xs sm:text-sm font-bold whitespace-nowrap truncate">
                  {btn.label}
                </span>
              </div>
              <span
                className={`font-mono tabular-nums text-sm sm:text-base font-extrabold shrink-0 ${
                  isActive ? 'text-current' : btn.countColor
                }`}
              >
                {btn.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search, Secondary Filters & Sort Bar */}
      <div
        className={`flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 p-3 rounded-xl border ${palette.surface}`}
      >
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Search
            className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${palette.mutedText}`}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por placa, título, técnico, categoría o número de orden..."
            aria-label="Buscar órdenes de trabajo"
            className={`w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-lg border focus:outline-none transition-colors ${palette.inputSurface}`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer ${palette.mutedText} hover:opacity-80`}
              aria-label="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Selects */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <select
            value={techFilter}
            onChange={(e) => setTechFilter(e.target.value)}
            aria-label="Filtrar por técnico"
            className={`flex-1 sm:flex-none px-3 py-2 text-xs font-medium rounded-lg border focus:outline-none cursor-pointer ${palette.inputSurface}`}
          >
            <option value="all">Todos los técnicos</option>
            <option value="unassigned">Sin asignar</option>
            {technicians.map((tech) => (
              <option key={tech.id} value={tech.id}>
                {tech.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            aria-label="Filtrar por prioridad"
            className={`flex-1 sm:flex-none px-3 py-2 text-xs font-medium rounded-lg border focus:outline-none cursor-pointer ${palette.inputSurface}`}
          >
            <option value="all">Todas las prioridades</option>
            <option value="urgente">Urgente</option>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>

          <div className="relative flex-1 sm:flex-none">
            <ArrowUpDown
              className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${palette.mutedText}`}
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ViewerSortOption)}
              aria-label="Ordenar resultados"
              className={`w-full pl-8 pr-3 py-2 text-xs font-medium rounded-lg border focus:outline-none cursor-pointer ${palette.inputSurface}`}
            >
              <option value="recent">Más recientes primero</option>
              <option value="oldest">Más antiguas primero</option>
              <option value="priority">Mayor prioridad</option>
              <option value="plate">Placa (A - Z)</option>
              <option value="deadline">Fecha límite (SLA)</option>
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${palette.secondaryBtn}`}
              title="Restablecer filtros"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Results Summary Line */}
      <div className={`flex items-center justify-between text-xs px-0.5 ${palette.mutedText}`}>
        <span>
          Mostrando{' '}
          <strong className={`font-mono tabular-nums ${palette.headingText}`}>
            {filteredTasks.length}
          </strong>{' '}
          de{' '}
          <strong className={`font-mono tabular-nums ${palette.headingText}`}>
            {tasks.length}
          </strong>{' '}
          {tasks.length === 1 ? 'orden de trabajo' : 'órdenes de trabajo'}
        </span>
        <span className={`hidden sm:inline ${palette.mutedText}`}>
          Haz clic en cualquier orden para abrir su vista de detalle
        </span>
      </div>

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <div className={`border rounded-xl p-12 text-center space-y-3 ${palette.surface}`}>
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto ${palette.emptyIconBox}`}
          >
            <Eye className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className={`text-sm sm:text-base font-bold ${palette.headingText}`}>
              No se encontraron órdenes de trabajo
            </h3>
            <p className={`text-xs sm:text-sm max-w-md mx-auto ${palette.mutedText}`}>
              {hasActiveFilters
                ? 'No hay órdenes que coincidan con el estado o los criterios de búsqueda seleccionados.'
                : 'Aún no hay órdenes registradas en el sistema. Aparecerán aquí automáticamente cuando se registren.'}
            </p>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${palette.resetPrimaryBtn}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ver todas las órdenes</span>
            </button>
          )}
        </div>
      ) : layoutMode === 'table' ? (
        /* High-Readability Read-Only Table View */
        <div className={`border rounded-xl overflow-hidden ${palette.surface}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b text-xs font-bold ${palette.tableHeader}`}>
                  <th className="py-3.5 px-4 whitespace-nowrap">Placa</th>
                  <th className="py-3.5 px-4">Orden de Trabajo</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Prioridad</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Técnico(s)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Tiempo Activo</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Fechas</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-right">Consulta</th>
                </tr>
              </thead>
              <tbody className={`divide-y text-xs sm:text-sm ${palette.tableDivider}`}>
                {filteredTasks.map((task) => {
                  const plateStyle = getPlatePriorityStyle(task.priority);
                  const statusInfo = getStatusInfo(task.status);
                  const priorityInfo = getPriorityInfo(task.priority);
                  const assignedNames = getTaskAssignedNames(task, technicians);
                  const activeSecs = getTaskActiveWorkSeconds(task);
                  const sla = getTaskSlaTiming(task);
                  const createdIso = getTaskCreationIso(task);
                  const completedIso = getTaskCompletedIso(task);
                  const partsCount = task.usedParts?.length || 0;
                  const logsCount = task.logs?.length || 0;

                  return (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`transition-colors cursor-pointer group ${palette.tableRow}`}
                    >
                      {/* Placa */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div
                          className={`inline-flex items-center gap-1.5 font-mono font-extrabold text-xs px-2.5 py-1 rounded-md border tracking-wider ${plateStyle.badgeBg}`}
                        >
                          <Car className={`w-3.5 h-3.5 shrink-0 ${plateStyle.carIcon}`} />
                          <span>{task.licensePlate || 'SIN PLACA'}</span>
                        </div>
                      </td>

                      {/* Orden / Título + Metadata limpia */}
                      <td className="py-3.5 px-4 align-top max-w-md">
                        <div
                          className={`font-bold transition-colors leading-snug ${palette.headingText} ${palette.titleHover}`}
                        >
                          {task.title}
                        </div>
                        {task.description && (
                          <p className={`text-xs line-clamp-1 mt-0.5 ${palette.bodyText}`}>
                            {task.description}
                          </p>
                        )}
                        <div
                          className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium mt-1 ${palette.mutedText}`}
                        >
                          <span>{task.category || 'General'}</span>
                          {task.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{task.location}</span>
                            </>
                          )}
                          {partsCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {partsCount} {partsCount === 1 ? 'repuesto' : 'repuestos'}
                              </span>
                            </>
                          )}
                          {logsCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {logsCount} {logsCount === 1 ? 'nota' : 'notas'}
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      {/* Estado */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${getStatusTextColor(task.status)}`}
                        >
                          {task.status === 'pendiente' && <Clock className="w-3.5 h-3.5 shrink-0" />}
                          {task.status === 'en_proceso' && (
                            <Activity className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {task.status === 'pausado' && <Pause className="w-3.5 h-3.5 shrink-0" />}
                          {isTaskCompleted(task.status) && (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{statusInfo.label}</span>
                        </div>
                        {task.status === 'pausado' && task.pauseReason && (
                          <div
                            className={`text-[11px] max-w-[190px] truncate mt-0.5 ${palette.mutedText}`}
                            title={task.pauseReason}
                          >
                            {task.pauseReason}
                          </div>
                        )}
                        {sla.isOutOfTime && !isTaskCompleted(task.status) && (
                          <div
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold mt-0.5 ${
                              isNight ? 'text-rose-300' : 'text-rose-700'
                            }`}
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Fuera de plazo</span>
                          </div>
                        )}
                      </td>

                      {/* Prioridad */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap text-xs">
                        <span className={getPriorityTextColor(task.priority)}>
                          {priorityInfo.label.replace(' 🔥', '')}
                        </span>
                      </td>

                      {/* Técnico(s) */}
                      <td className={`py-3.5 px-4 align-top text-xs max-w-[180px] ${palette.bodyText}`}>
                        <div className="truncate font-semibold" title={assignedNames}>
                          {assignedNames}
                        </div>
                      </td>

                      {/* Tiempo activo */}
                      <td
                        className={`py-3.5 px-4 align-top text-right whitespace-nowrap font-mono tabular-nums text-xs font-bold ${palette.headingText}`}
                      >
                        {formatSecondsToTime(activeSecs)}
                      </td>

                      {/* Fechas */}
                      <td
                        className={`py-3.5 px-4 align-top whitespace-nowrap text-xs tabular-nums ${palette.mutedText}`}
                      >
                        <div>Creada: {createdIso ? formatDateShort(createdIso) : '—'}</div>
                        {completedIso ? (
                          <div
                            className={`font-semibold ${
                              isNight ? 'text-emerald-300' : 'text-emerald-700'
                            }`}
                          >
                            Fin: {formatDateShort(completedIso)}
                          </div>
                        ) : task.endDate ? (
                          <div>Límite: {formatDateShort(task.endDate)}</div>
                        ) : null}
                      </td>

                      {/* Acción solo lectura */}
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTaskId(task.id);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${palette.actionBtn}`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver detalle</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Clean Read-Only Cards Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTasks.map((task) => {
            const plateStyle = getPlatePriorityStyle(task.priority);
            const statusInfo = getStatusInfo(task.status);
            const priorityInfo = getPriorityInfo(task.priority);
            const assignedNames = getTaskAssignedNames(task, technicians);
            const activeSecs = getTaskActiveWorkSeconds(task);
            const sla = getTaskSlaTiming(task);
            const createdIso = getTaskCreationIso(task);
            const completedIso = getTaskCompletedIso(task);
            const partsCount = task.usedParts?.length || 0;
            const logsCount = task.logs?.length || 0;

            return (
              <article
                key={task.id}
                onClick={() => setSelectedTaskId(task.id)}
                className={`border rounded-xl p-4 flex flex-col justify-between gap-3.5 transition-colors cursor-pointer group ${palette.cardSurface}`}
              >
                <div className="space-y-2.5">
                  {/* Card Top Row: Plate + Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center gap-1.5 font-mono font-extrabold text-xs px-2.5 py-1 rounded-md border tracking-wider ${plateStyle.badgeBg}`}
                    >
                      <Car className={`w-3.5 h-3.5 shrink-0 ${plateStyle.carIcon}`} />
                      <span>{task.licensePlate || 'SIN PLACA'}</span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${getStatusTextColor(task.status)}`}
                    >
                      {task.status === 'pendiente' && <Clock className="w-3.5 h-3.5 shrink-0" />}
                      {task.status === 'en_proceso' && (
                        <Activity className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {task.status === 'pausado' && <Pause className="w-3.5 h-3.5 shrink-0" />}
                      {isTaskCompleted(task.status) && (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{statusInfo.label}</span>
                    </div>
                  </div>

                  {/* Title & Description */}
                  <div>
                    <h3
                      className={`text-sm sm:text-base font-bold transition-colors leading-snug line-clamp-2 ${palette.headingText} ${palette.titleHover}`}
                    >
                      {task.title}
                    </h3>
                    {task.description && (
                      <p className={`text-xs line-clamp-2 mt-1 leading-relaxed ${palette.bodyText}`}>
                        {task.description}
                      </p>
                    )}
                  </div>

                  {/* Clean Unboxed Metadata */}
                  <div
                    className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${palette.mutedText}`}
                  >
                    <span className={getPriorityTextColor(task.priority)}>
                      Prioridad {priorityInfo.label.replace(' 🔥', '')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{task.category || 'General'}</span>
                    {sla.isOutOfTime && !isTaskCompleted(task.status) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${isNight ? 'text-rose-300' : 'text-rose-700'}`}
                        >
                          Fuera de plazo
                        </span>
                      </>
                    )}
                  </div>

                  {task.status === 'pausado' && task.pauseReason && (
                    <p
                      className={`text-xs px-2.5 py-1.5 rounded-lg line-clamp-2 ${palette.pauseBox}`}
                    >
                      Motivo de pausa: {task.pauseReason}
                    </p>
                  )}
                </div>

                {/* Card Footer: Technicians, Time, Date & Read-only View Button */}
                <div className={`pt-3 border-t space-y-2.5 ${palette.footerDivider}`}>
                  <div
                    className={`flex items-center justify-between gap-2 text-xs ${palette.bodyText}`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Users className={`w-3.5 h-3.5 shrink-0 ${palette.mutedText}`} />
                      <span className="truncate font-semibold" title={assignedNames}>
                        {assignedNames}
                      </span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 font-mono tabular-nums font-bold shrink-0 ${palette.headingText}`}
                    >
                      <Timer className={`w-3.5 h-3.5 ${palette.mutedText}`} />
                      <span>{formatSecondsToTime(activeSecs)}</span>
                    </div>
                  </div>

                  <div
                    className={`flex items-center justify-between gap-2 text-[11px] ${palette.mutedText}`}
                  >
                    <div className="flex items-center gap-2 min-w-0 tabular-nums">
                      <span className="truncate">
                        {completedIso
                          ? `Completada ${formatFullDateTime(completedIso)}`
                          : createdIso
                          ? `Creada ${formatDateShort(createdIso)}`
                          : 'Sin fecha'}
                      </span>
                      {partsCount > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 shrink-0"
                          title="Repuestos registrados"
                        >
                          <Package className="w-3 h-3" />
                          {partsCount}
                        </span>
                      )}
                      {logsCount > 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 shrink-0"
                          title="Notas en bitácora"
                        >
                          <MessageSquare className="w-3 h-3" />
                          {logsCount}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTaskId(task.id);
                      }}
                      className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer ${palette.linkAction}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver detalle</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Strict Read-Only Task Detail Modal (NO edit/status/parts/log callbacks passed) */}
      <TaskDetailModal
        isOpen={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        task={selectedTask}
        technicians={technicians}
        currentRole="visor"
        onViewPlateHistory={(plate) => {
          setSelectedTaskId(null);
          setPlateHistoryTarget(plate);
        }}
        plateHistoryCount={
          selectedTask?.licensePlate
            ? plateCountsMap.get(normalizeLicensePlate(selectedTask.licensePlate)) || 0
            : 0
        }
      />

      {/* Strict Read-Only Plate History Modal (NO edit/reopen/log callbacks passed) */}
      <PlateHistoryModal
        isOpen={plateHistoryTarget !== null}
        onClose={() => setPlateHistoryTarget(null)}
        initialPlate={plateHistoryTarget || ''}
        tasks={tasks}
        technicians={technicians}
        onSelectTask={(task) => {
          setPlateHistoryTarget(null);
          setSelectedTaskId(task.id);
        }}
      />
    </div>
  );
};
