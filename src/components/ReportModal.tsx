import React, { useState, useMemo, useEffect } from 'react';
import { Task, Technician, TaskPriority, TaskStatus } from '../types';
import {
  formatFullDateTime,
  formatDateOnly,
  formatTimeOnly,
  getTaskCreationIso,
  getTaskStartedIso,
  getTaskCompletedIso,
  getTaskSlaTiming,
  getTaskAssignedNames,
  getTaskActiveWorkSeconds,
  getTaskTotalProcessSeconds,
  formatSecondsToTime,
  getPlatePriorityStyle,
  getPriorityInfo,
  getTaskPauseSeconds,
  getTaskPauseInfo,
  getTaskTechnicianComments,
  getTaskOvertimeInfo,
  buildOvertimeReportData,
  getTaskTechnicianActiveWorkSeconds,
  getTaskTeamTimeBreakdown,
  isTaskCompleted
} from '../utils/formatters';
import {
  exportTasksToExcel,
  printExecutiveReport,
  exportOvertimeReportToExcel,
  printOvertimeReport,
  ReportSortOption,
  REPORT_SORT_LABELS,
  sortTasksForReport
} from '../utils/exportUtils';
import {
  X,
  FileSpreadsheet,
  Printer,
  Calendar,
  Filter,
  User,
  Users,
  Car,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Package,
  Search,
  ChevronDown,
  RefreshCw,
  Edit3,
  Check,
  TrendingUp,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  PauseCircle,
  MessageSquare,
  Boxes,
  Wrench,
  Eye,
  Moon
} from 'lucide-react';
import { TaskDetailModal } from './TaskDetailModal';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  technicians: Technician[];
  onUpdateTaskMaterials?: (taskId: string, materialsUsed: string) => Promise<void>;
  onOpenPartsReport?: () => void;
  initialViewMode?: 'orders' | 'team' | 'overtime';
}

type PeriodPreset = 'all' | 'today' | 'this_week' | 'this_month' | 'last_30_days' | 'custom';
type SlaFilter = 'all' | 'on_time' | 'out_of_time';

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  tasks,
  technicians,
  onUpdateTaskMaterials,
  onOpenPartsReport,
  initialViewMode = 'orders'
}) => {
  // Active report tab ('orders' | 'team' | 'overtime')
  const [viewMode, setViewMode] = useState<'orders' | 'team' | 'overtime'>(initialViewMode);

  useEffect(() => {
    if (isOpen) {
      setViewMode(initialViewMode);
    }
  }, [isOpen, initialViewMode]);

  // Filter states
  const [selectedTechId, setSelectedTechId] = useState<string>('all');
  const [plateQuery, setPlateQuery] = useState<string>('');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('all');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [slaFilter, setSlaFilter] = useState<SlaFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [onlyWithPause, setOnlyWithPause] = useState<boolean>(false);
  const [onlyWithMaterials, setOnlyWithMaterials] = useState<boolean>(false);

  // Sorting & Display states
  const [sortBy, setSortBy] = useState<ReportSortOption>('status_flow');
  const [expandedCommentTaskId, setExpandedCommentTaskId] = useState<string | null>(null);
  const [selectedTaskForDetail, setSelectedTaskForDetail] = useState<Task | null>(null);

  // Material notes inline edit state
  const [editingMaterialTaskId, setEditingMaterialTaskId] = useState<string | null>(null);
  const [editingMaterialText, setEditingMaterialText] = useState<string>('');
  const [isSavingMaterial, setIsSavingMaterial] = useState<boolean>(false);

  // Base scope filtered by Technician, Plate/Title, and Period (keeps KPI button counts visible when switching KPI filters)
  const baseScopedTasks = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);

    return tasks.filter((task) => {
      // 1. Filter by Technician
      if (selectedTechId !== 'all') {
        const assignedIds = task.assignedToIds || (task.assignedTo ? [task.assignedTo] : []);
        if (selectedTechId === 'unassigned') {
          const hasAssigned =
            assignedIds.length > 0 || (task.assignedTo && task.assignedTo !== 'unassigned');
          if (hasAssigned) return false;
        } else {
          if (!assignedIds.includes(selectedTechId)) return false;
        }
      }

      // 2. Filter by License Plate or Title Search
      if (plateQuery.trim()) {
        const q = plateQuery.trim().toLowerCase();
        const plate = (task.licensePlate || '').toLowerCase();
        const title = (task.title || '').toLowerCase();
        if (!plate.includes(q) && !title.includes(q)) return false;
      }

      // 3. Filter by Time Period
      if (periodPreset !== 'all') {
        const taskDateStr = task.startDate || task.createdAt;
        if (!taskDateStr) return false;
        const taskDate = new Date(taskDateStr);
        if (isNaN(taskDate.getTime())) return false;

        if (periodPreset === 'today') {
          if (taskDate.toDateString() !== todayStr) return false;
        } else if (periodPreset === 'this_week') {
          if (taskDate < startOfWeek) return false;
        } else if (periodPreset === 'this_month') {
          if (
            taskDate.getMonth() !== now.getMonth() ||
            taskDate.getFullYear() !== now.getFullYear()
          ) {
            return false;
          }
        } else if (periodPreset === 'last_30_days') {
          const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          if (taskDate < thirtyDaysAgo) return false;
        } else if (periodPreset === 'custom') {
          if (customStartDate) {
            const start = new Date(customStartDate + 'T00:00:00');
            if (taskDate < start) return false;
          }
          if (customEndDate) {
            const end = new Date(customEndDate + 'T23:59:59');
            if (taskDate > end) return false;
          }
        }
      }

      return true;
    });
  }, [
    tasks,
    selectedTechId,
    plateQuery,
    periodPreset,
    customStartDate,
    customEndDate
  ]);

  // Compute filtered tasks list (applies KPI quick-filter buttons + status/SLA filters + sorting)
  const filteredTasks = useMemo(() => {
    const filtered = baseScopedTasks.filter((task) => {
      // 4. Filter by SLA Punctuality
      if (slaFilter !== 'all') {
        const sla = getTaskSlaTiming(task);
        if (slaFilter === 'on_time' && sla.isOutOfTime) return false;
        if (slaFilter === 'out_of_time' && !sla.isOutOfTime) return false;
      }

      // 5. Filter by Status
      if (statusFilter !== 'all') {
        if (task.status !== statusFilter) return false;
      }

      // 6. Filter by Pauses (KPI Button)
      if (onlyWithPause) {
        const hasPause = getTaskPauseSeconds(task) > 0 || task.status === 'pausado';
        if (!hasPause) return false;
      }

      // 7. Filter by Materials / Used Parts (KPI Button)
      if (onlyWithMaterials) {
        const hasMaterials =
          (task.usedParts && task.usedParts.length > 0) ||
          (task.materialsUsed && task.materialsUsed.trim().length > 0);
        if (!hasMaterials) return false;
      }

      return true;
    });

    return sortTasksForReport(filtered, sortBy, technicians);
  }, [
    baseScopedTasks,
    slaFilter,
    statusFilter,
    onlyWithPause,
    onlyWithMaterials,
    sortBy,
    technicians
  ]);

  // Aggregate KPI summary stats from baseScopedTasks so all 7 KPI buttons keep visible counts while toggling
  const stats = useMemo(() => {
    const total = baseScopedTasks.length;
    const completed = baseScopedTasks.filter((t) => t.status === 'completado').length;
    const inProcess = baseScopedTasks.filter((t) => t.status === 'en_proceso').length;
    const paused = baseScopedTasks.filter((t) => t.status === 'pausado').length;
    const pending = baseScopedTasks.filter((t) => t.status === 'pendiente').length;

    const onTimeCount = baseScopedTasks.filter(
      (t) => t.status === 'completado' && !getTaskSlaTiming(t).isOutOfTime
    ).length;
    const onTimeRate = completed > 0 ? Math.round((onTimeCount / completed) * 100) : 100;

    let totalWorkSecs = 0;
    let completedWithWorkCount = 0;
    let totalPauseSecs = 0;
    let pausedTasksCount = 0;
    const isSingleTechSelected = selectedTechId !== 'all' && selectedTechId !== 'unassigned';
    const selectedTechObj = isSingleTechSelected
      ? technicians.find((tech) => tech.id === selectedTechId)
      : undefined;

    baseScopedTasks.forEach((t) => {
      const wSecs = isSingleTechSelected
        ? getTaskTechnicianActiveWorkSeconds(t, selectedTechId, selectedTechObj?.name)
        : getTaskActiveWorkSeconds(t);
      totalWorkSecs += wSecs;
      const isDoneForScope = isSingleTechSelected
        ? t.status === 'completado' || (t.completedTechIds || []).includes(selectedTechId)
        : t.status === 'completado';
      if (isDoneForScope && wSecs > 0) {
        completedWithWorkCount++;
      }

      const pSecs = getTaskPauseSeconds(t);
      totalPauseSecs += pSecs;
      if (pSecs > 0 || t.status === 'pausado') {
        pausedTasksCount++;
      }
    });

    const avgWorkSecs = completedWithWorkCount > 0 ? Math.round(totalWorkSecs / completedWithWorkCount) : 0;
    const tasksWithMaterials = baseScopedTasks.filter(
      (t) => (t.usedParts && t.usedParts.length > 0) || (t.materialsUsed && t.materialsUsed.trim().length > 0)
    ).length;

    return {
      total,
      completed,
      inProcess,
      paused,
      pending,
      onTimeRate,
      totalPauseSecs,
      totalPauseFormatted: formatSecondsToTime(totalPauseSecs),
      pausedTasksCount,
      tasksWithPause: pausedTasksCount,
      avgWorkFormatted: formatSecondsToTime(avgWorkSecs),
      tasksWithMaterials
    };
  }, [baseScopedTasks, selectedTechId, technicians]);

  // Overtime scoped tasks (evaluates period against completion date so payroll periods match exact closing day)
  const overtimeScopedTasks = useMemo(() => {
    const now = new Date();
    const todayStr = now.toDateString();
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);

    return tasks.filter((task) => {
      if (selectedTechId !== 'all') {
        const assignedIds = task.assignedToIds || (task.assignedTo ? [task.assignedTo] : []);
        if (selectedTechId === 'unassigned') {
          const hasAssigned =
            assignedIds.length > 0 || (task.assignedTo && task.assignedTo !== 'unassigned');
          if (hasAssigned) return false;
        } else {
          if (!assignedIds.includes(selectedTechId)) return false;
        }
      }

      if (plateQuery.trim()) {
        const q = plateQuery.trim().toLowerCase();
        const plate = (task.licensePlate || '').toLowerCase();
        const title = (task.title || '').toLowerCase();
        if (!plate.includes(q) && !title.includes(q)) return false;
      }

      if (periodPreset !== 'all') {
        const refDateStr = getTaskCompletedIso(task) || task.startDate || task.createdAt;
        if (!refDateStr) return false;
        const refDate = new Date(refDateStr);
        if (isNaN(refDate.getTime())) return false;

        if (periodPreset === 'today') {
          if (refDate.toDateString() !== todayStr) return false;
        } else if (periodPreset === 'this_week') {
          if (refDate < startOfWeek) return false;
        } else if (periodPreset === 'this_month') {
          if (refDate.getMonth() !== now.getMonth() || refDate.getFullYear() !== now.getFullYear()) {
            return false;
          }
        } else if (periodPreset === 'last_30_days') {
          const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          if (refDate < thirtyDaysAgo) return false;
        } else if (periodPreset === 'custom') {
          if (customStartDate) {
            const start = new Date(customStartDate + 'T00:00:00');
            if (refDate < start) return false;
          }
          if (customEndDate) {
            const end = new Date(customEndDate + 'T23:59:59');
            if (refDate > end) return false;
          }
        }
      }

      return true;
    });
  }, [tasks, selectedTechId, plateQuery, periodPreset, customStartDate, customEndDate]);

  const overtimeData = useMemo(
    () => buildOvertimeReportData(overtimeScopedTasks, technicians, selectedTechId),
    [overtimeScopedTasks, technicians, selectedTechId]
  );

  // Team orders report data (individual time per technician vs global total closing time)
  const teamReportData = useMemo(() => {
    const entries = filteredTasks
      .map((task) => ({ task, breakdown: getTaskTeamTimeBreakdown(task, technicians) }))
      .filter((entry) => entry.breakdown.isMultiTech);

    let totalGlobalActiveSecs = 0;
    let totalGlobalProcessSecs = 0;
    let totalSumIndividualSecs = 0;
    let closedCount = 0;
    const byTechMap = new Map<
      string,
      {
        techId: string;
        techName: string;
        avatarColor?: string;
        ordersCount: number;
        completedSubTasks: number;
        totalActiveSecs: number;
      }
    >();

    entries.forEach(({ breakdown }) => {
      totalGlobalActiveSecs += breakdown.globalActiveSeconds;
      totalGlobalProcessSecs += breakdown.globalProcessSeconds;
      totalSumIndividualSecs += breakdown.sumIndividualActiveSeconds;
      if (breakdown.isGloballyClosed) closedCount++;

      breakdown.items.forEach((item) => {
        const current = byTechMap.get(item.techId) || {
          techId: item.techId,
          techName: item.techName,
          avatarColor: item.avatarColor,
          ordersCount: 0,
          completedSubTasks: 0,
          totalActiveSecs: 0
        };
        current.ordersCount += 1;
        if (item.isCompleted) current.completedSubTasks += 1;
        current.totalActiveSecs += item.activeWorkSeconds;
        byTechMap.set(item.techId, current);
      });
    });

    const byTechnician = Array.from(byTechMap.values()).sort(
      (a, b) => b.totalActiveSecs - a.totalActiveSecs
    );

    return {
      entries,
      totalOrders: entries.length,
      closedCount,
      openCount: entries.length - closedCount,
      totalGlobalActiveFormatted: formatSecondsToTime(totalGlobalActiveSecs),
      totalGlobalProcessFormatted: formatSecondsToTime(totalGlobalProcessSecs),
      totalSumIndividualFormatted: formatSecondsToTime(totalSumIndividualSecs),
      byTechnician
    };
  }, [filteredTasks, technicians]);

  // Handle Excel Export (.xlsx)
  const handleExportExcel = () => {
    const filterSub = getFilterSubtitle();
    if (viewMode === 'overtime') {
      exportOvertimeReportToExcel(overtimeScopedTasks, technicians, filterSub, selectedTechId);
      return;
    }
    const targetTasks = viewMode === 'team' ? teamReportData.entries.map((e) => e.task) : filteredTasks;
    exportTasksToExcel(
      targetTasks,
      technicians,
      viewMode === 'team' ? 'Reporte_Tiempos_Equipo' : 'Reporte_Taller',
      viewMode === 'team' ? `Órdenes en Equipo | ${filterSub}` : filterSub,
      REPORT_SORT_LABELS[sortBy]
    );
  };

  // Handle Printable Executive Report / PDF
  const handlePrintDoc = () => {
    const filterSub = getFilterSubtitle();
    if (viewMode === 'overtime') {
      printOvertimeReport(overtimeScopedTasks, technicians, filterSub, selectedTechId);
      return;
    }
    const targetTasks = viewMode === 'team' ? teamReportData.entries.map((e) => e.task) : filteredTasks;
    printExecutiveReport(
      targetTasks,
      technicians,
      viewMode === 'team' ? `Reporte de Tiempos en Equipo | ${filterSub}` : filterSub
    );
  };

  // Generate readable description of active filters
  const getFilterSubtitle = (): string => {
    const parts: string[] = [];
    if (selectedTechId !== 'all') {
      const tech = technicians.find((t) => t.id === selectedTechId);
      parts.push(`Técnico: ${tech ? tech.name : 'Sin Asignar'}`);
    }
    if (plateQuery.trim()) {
      parts.push(`Placa/Búsqueda: "${plateQuery.trim()}"`);
    }
    if (periodPreset === 'today') parts.push('Periodo: Hoy');
    else if (periodPreset === 'this_week') parts.push('Periodo: Esta Semana');
    else if (periodPreset === 'this_month') parts.push('Periodo: Este Mes');
    else if (periodPreset === 'last_30_days') parts.push('Periodo: Últimos 30 días');
    else if (periodPreset === 'custom' && (customStartDate || customEndDate)) {
      parts.push(`Periodo: ${customStartDate || 'inicio'} al ${customEndDate || 'fin'}`);
    } else {
      parts.push('Periodo: Historial Completo');
    }
    if (slaFilter === 'on_time') parts.push('SLA: A tiempo');
    if (slaFilter === 'out_of_time') parts.push('SLA: Fuera de plazo');
    if (statusFilter !== 'all') parts.push(`Estado: ${statusFilter}`);
    if (onlyWithPause) parts.push('Solo con pausas');
    if (onlyWithMaterials) parts.push('Solo con materiales/piezas');

    return parts.join(' | ') || 'Todas las órdenes';
  };

  // Save inline material edit
  const handleStartEditMaterial = (task: Task) => {
    if (isTaskCompleted(task.status)) return;
    setEditingMaterialTaskId(task.id);
    setEditingMaterialText(task.materialsUsed || '');
  };

  const handleSaveMaterial = async (taskId: string) => {
    if (!onUpdateTaskMaterials) return;
    const target = tasks.find((t) => t.id === taskId);
    if (target && isTaskCompleted(target.status)) return;
    try {
      setIsSavingMaterial(true);
      await onUpdateTaskMaterials(taskId, editingMaterialText);
      setEditingMaterialTaskId(null);
    } catch (err) {
      console.error('Error updating task materials:', err);
    } finally {
      setIsSavingMaterial(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="w-full max-w-7xl max-h-[94vh] flex flex-col bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
        {/* APARTADO 1: HEADER */}
        <div className="relative px-6 py-4 pr-14 border-b border-slate-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Cerrar ventana de reportes"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl border flex items-center justify-center shadow-xs shrink-0 ${
                viewMode === 'overtime'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                  : viewMode === 'team'
                  ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                  : 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
              }`}
            >
              {viewMode === 'overtime' ? (
                <Moon className="w-5 h-5" />
              ) : viewMode === 'team' ? (
                <Users className="w-5 h-5" />
              ) : (
                <FileSpreadsheet className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  {viewMode === 'overtime'
                    ? 'Reporte Oficial de Horas Extras'
                    : viewMode === 'team'
                    ? 'Reporte de Tiempos en Equipo (Individual vs. Global)'
                    : 'Reporte General de Órdenes de Trabajo'}
                </h2>
                {viewMode === 'overtime' ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {overtimeData.totalOvertimeFormatted} ({overtimeData.totalOvertimeDecimalHours.toFixed(2)}h)
                  </span>
                ) : viewMode === 'team' ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                    {teamReportData.totalOrders} órdenes en equipo
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/20">
                    {filteredTasks.length} órdenes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {viewMode === 'overtime'
                  ? 'Conteo activo desde el jueves 26 de noviembre de 2026 • Solo suma cuando el técnico cierra la orden fuera de su horario laboral.'
                  : viewMode === 'team'
                  ? 'Tiempo individual contabilizado por cada técnico al finalizar su sub-tarea, separado del tiempo total global hasta el cierre final.'
                  : 'Bitácora de tiempos individuales y globales, suma acumulada de pausas, piezas instaladas y comentarios (técnicos y administrador).'}
              </p>
            </div>
          </div>

          {/* Action Buttons: Export to Excel / CSV / Doc and Close */}
          <div className="flex items-center gap-2 flex-wrap self-end lg:self-auto">
            {onOpenPartsReport && (
              <button
                type="button"
                id="open-parts-report-from-report-modal"
                onClick={() => {
                  onClose();
                  onOpenPartsReport();
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                title="Abrir Reporte e Inventario de Piezas y Repuestos"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Reporte de Piezas / Stock</span>
              </button>
            )}

            <button
              type="button"
              id="export-excel-btn"
              onClick={handleExportExcel}
              disabled={
                viewMode === 'overtime'
                  ? overtimeData.entries.length === 0
                  : viewMode === 'team'
                  ? teamReportData.totalOrders === 0
                  : filteredTasks.length === 0
              }
              className={`px-3.5 py-2 rounded-xl active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:pointer-events-none ${
                viewMode === 'overtime'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
              title={
                viewMode === 'overtime'
                  ? 'Descargar Reporte de Horas Extras en Excel (.xlsx)'
                  : viewMode === 'team'
                  ? 'Descargar Reporte de Tiempos en Equipo en Excel (.xlsx)'
                  : 'Descargar libro de Microsoft Excel (.xlsx)'
              }
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>
                {viewMode === 'overtime'
                  ? 'Excel Horas Extras'
                  : viewMode === 'team'
                  ? 'Excel Equipo (.XLSX)'
                  : 'Excel (.XLSX)'}
              </span>
            </button>

            <button
              type="button"
              id="print-report-btn"
              onClick={handlePrintDoc}
              disabled={
                viewMode === 'overtime'
                  ? overtimeData.entries.length === 0
                  : viewMode === 'team'
                  ? teamReportData.totalOrders === 0
                  : filteredTasks.length === 0
              }
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:pointer-events-none"
              title="Generar vista ejecutiva para imprimir o guardar en PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                {viewMode === 'overtime'
                  ? 'Imprimir / PDF Extras'
                  : viewMode === 'team'
                  ? 'Imprimir / PDF Equipo'
                  : 'Imprimir / PDF'}
              </span>
            </button>
          </div>
        </div>

        {/* BARRA DE PESTAÑAS: ÓRDENES DE TRABAJO vs TIEMPOS EN EQUIPO vs HORAS EXTRAS */}
        <div className="px-6 pt-2.5 pb-0 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-2 shrink-0 overflow-x-auto">
          <button
            type="button"
            id="report-tab-orders"
            onClick={() => setViewMode('orders')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'orders'
                ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Órdenes de Trabajo</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
              {filteredTasks.length}
            </span>
          </button>

          <button
            type="button"
            id="report-tab-team"
            onClick={() => setViewMode('team')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'team'
                ? 'border-cyan-600 text-cyan-700 dark:text-cyan-400 dark:border-cyan-400'
                : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <Users className="w-4 h-4 text-cyan-500" />
            <span>Tiempos en Equipo</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                teamReportData.totalOrders > 0
                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
              }`}
            >
              {teamReportData.totalOrders}
            </span>
          </button>

          <button
            type="button"
            id="report-tab-overtime"
            onClick={() => setViewMode('overtime')}
            className={`px-4 py-2.5 text-xs font-black border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
              viewMode === 'overtime'
                ? 'border-amber-500 text-amber-700 dark:text-amber-400 dark:border-amber-400'
                : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <Moon className="w-4 h-4 text-amber-500" />
            <span>Reporte de Horas Extras</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                overtimeData.entries.length > 0
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
              }`}
            >
              {overtimeData.entries.length > 0
                ? `${overtimeData.entries.length} • ${overtimeData.totalOvertimeFormatted}`
                : '0'}
            </span>
          </button>
        </div>

        {/* APARTADO 2: FILTROS DE SELECCIÓN */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 shrink-0 space-y-3">
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              viewMode === 'overtime' ? 'lg:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-6'
            } gap-3 text-xs`}
          >
            {/* Filter: Technician */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-indigo-500" />
                <span>Filtrar por Técnico</span>
              </label>
              <select
                value={selectedTechId}
                onChange={(e) => setSelectedTechId(e.target.value)}
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-2xs"
              >
                <option value="all">👨‍🔧 Todos los técnicos</option>
                <option value="unassigned">🚫 Sin asignar (Pendientes)</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.role || 'Técnico'})
                  </option>
                ))}
              </select>
            </div>

            {/* Filter: Placa / Vehículo */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                <Car className="w-3.5 h-3.5 text-indigo-500" />
                <span>Buscar por Placa / Tarea</span>
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Ej: P-123456 o frenos..."
                  value={plateQuery}
                  onChange={(e) => setPlateQuery(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 shadow-2xs"
                />
              </div>
            </div>

            {/* Filter: Period Preset */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                <span>Periodo de Tiempo</span>
              </label>
              <select
                value={periodPreset}
                onChange={(e) => setPeriodPreset(e.target.value as PeriodPreset)}
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-2xs"
              >
                <option value="today">📅 Hoy</option>
                <option value="this_week">🗓️ Esta Semana</option>
                <option value="this_month">📊 Este Mes</option>
                <option value="last_30_days">⏳ Últimos 30 días</option>
                <option value="all">🌐 Todo el Historial</option>
                <option value="custom">✏️ Rango Personalizado...</option>
              </select>
            </div>

            {viewMode === 'orders' && (
              <>
                {/* Filter: Puntualidad / SLA */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Cumplimiento de Tiempo</span>
                  </label>
                  <select
                    value={slaFilter}
                    onChange={(e) => setSlaFilter(e.target.value as SlaFilter)}
                    className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                  >
                    <option value="all">Todos los tiempos</option>
                    <option value="on_time">✅ Solo a tiempo (SLA Cumplido)</option>
                    <option value="out_of_time">❌ Solo fuera de tiempo (Con retraso)</option>
                  </select>
                </div>

                {/* Filter: Estado */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1 flex items-center gap-1">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Estado de Tarea</span>
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                  >
                    <option value="all">Todos los estados</option>
                    <option value="completado">Completadas</option>
                    <option value="en_proceso">En Proceso</option>
                    <option value="pausado">Pausadas</option>
                    <option value="pendiente">Pendientes</option>
                  </select>
                </div>

                {/* Filter & Export Sorter: Ordenar por */}
                <div>
                  <label className="block text-[11px] font-bold text-indigo-700 dark:text-indigo-400 mb-1 flex items-center gap-1">
                    <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Ordenar Reporte por</span>
                  </label>
                  <select
                    id="report-sort-selector"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ReportSortOption)}
                    className="w-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-300 dark:border-indigo-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-indigo-950 dark:text-indigo-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer shadow-2xs"
                  >
                    <option value="status_flow">🚦 Estado (En Proceso &gt; Pendiente &gt; Pausado &gt; Completado)</option>
                    <option value="date_desc">🕒 Creación (Más recientes primero)</option>
                    <option value="date_asc">📅 Creación (Más antiguas primero)</option>
                    <option value="plate_asc">🚗 Placa / Vehículo (A - Z)</option>
                    <option value="priority_desc">⚠️ Prioridad (Urgente &gt; Alta &gt; Media &gt; Baja)</option>
                    <option value="sla_risk">⏱️ Cumplimiento SLA (Fuera de tiempo primero)</option>
                    <option value="time_desc">⌛ Tiempo Invertido (Mayor a menor)</option>
                    <option value="pause_desc">⏸️ Tiempo en Pausa (Mayor a menor)</option>
                    <option value="tech_asc">👨‍🔧 Técnico Asignado (A - Z)</option>
                  </select>
                </div>
              </>
            )}
          </div>

          {/* Row 2: Custom Date Range Picker (shown when custom is selected) */}
          {periodPreset === 'custom' && (
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs animate-in fade-in">
              <span className="font-bold text-indigo-900 dark:text-indigo-200 shrink-0">
                Seleccionar fechas exactas:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-slate-600 dark:text-zinc-400">Desde:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg px-2 py-0.5 text-xs text-slate-800 dark:text-zinc-200 font-mono"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-slate-600 dark:text-zinc-400">Hasta:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg px-2 py-0.5 text-xs text-slate-800 dark:text-zinc-200 font-mono"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {viewMode === 'overtime' ? (
          <>
            {/* KPIs DE HORAS EXTRAS */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                    <Moon className="w-3.5 h-3.5" />
                    <span>Total Horas Extras</span>
                  </span>
                  <p className="text-xl font-black font-mono text-amber-800 dark:text-amber-300 mt-1">
                    {overtimeData.totalOvertimeFormatted}
                  </p>
                  <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80 font-medium">
                    Tiempo acumulado fuera de turno
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Total Decimal (Planilla)</span>
                  </span>
                  <p className="text-xl font-black font-mono text-indigo-800 dark:text-indigo-300 mt-1">
                    {overtimeData.totalOvertimeDecimalHours.toFixed(2)}{' '}
                    <span className="text-xs font-bold">hrs</span>
                  </p>
                  <span className="text-[10px] text-indigo-700/80 dark:text-indigo-400/80 font-medium">
                    Formato decimal listo para nómina
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700/80 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Técnicos con Extras</span>
                  </span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {overtimeData.byTechnician.length}
                  </p>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-medium">
                    Con cierres fuera de su horario
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700/80 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Órdenes Fuera de Horario</span>
                  </span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {overtimeData.overtimeTasksCount}
                  </p>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-medium">
                    {overtimeData.entries.length} registros por técnico
                  </span>
                </div>
              </div>
            </div>

            {/* CUERPO DEL REPORTE DE HORAS EXTRAS */}
            <div className="flex-1 overflow-auto px-6 py-4 bg-slate-100/60 dark:bg-zinc-950/60 space-y-5">
              {overtimeData.entries.length === 0 ? (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-12 text-center shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto mb-3 border border-amber-500/20">
                    <Moon className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-white">
                    No hay horas extras registradas en este periodo
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-lg mx-auto leading-relaxed">
                    El conteo de horas extras inicia en cero desde hoy jueves 26 de noviembre de 2026. Solo se sumarán cuando el técnico cierre directamente una orden fuera de su horario laboral (después de su hora de salida, antes de su entrada o en día libre).
                  </p>
                </div>
              ) : (
                <>
                  {/* 1. RESUMEN ACUMULADO POR TÉCNICO */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-amber-500" />
                        <span>Resumen Acumulado por Técnico (clic para filtrar)</span>
                      </h3>
                      {selectedTechId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedTechId('all')}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Ver todos los técnicos
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {overtimeData.byTechnician.map((techSummary) => {
                        const isSelected = selectedTechId === techSummary.techId;
                        const matchedTech = technicians.find((t) => t.id === techSummary.techId);
                        return (
                          <button
                            key={techSummary.techId}
                            type="button"
                            onClick={() =>
                              setSelectedTechId(isSelected ? 'all' : techSummary.techId)
                            }
                            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                              isSelected
                                ? 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-400 shadow-sm'
                                : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 hover:border-amber-400 dark:hover:border-amber-500/60 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-black text-[11px] shrink-0"
                                  style={{
                                    backgroundColor: matchedTech?.avatarColor || '#d97706'
                                  }}
                                >
                                  {(techSummary.techName || 'T').substring(0, 2).toUpperCase()}
                                </div>
                                <span
                                  className={`text-xs font-black truncate ${
                                    isSelected ? 'text-white' : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {techSummary.techName}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                  isSelected
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                {techSummary.ordersCount}{' '}
                                {techSummary.ordersCount === 1 ? 'orden' : 'órdenes'}
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-baseline justify-between gap-2">
                              <span
                                className={`text-lg font-black font-mono ${
                                  isSelected
                                    ? 'text-white'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {techSummary.totalOvertimeFormatted}
                              </span>
                              <span
                                className={`text-xs font-mono font-bold ${
                                  isSelected
                                    ? 'text-amber-100'
                                    : 'text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {techSummary.totalOvertimeDecimalHours.toFixed(2)} hrs
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. TABLA DETALLADA DE CIERRES FUERA DE HORARIO */}
                  <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900 flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                        Detalle Cronológico de Cierres Fuera de Horario ({overtimeData.entries.length})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Haz clic en cualquier fila para inspeccionar la orden
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider border-b border-slate-800">
                            <th className="px-3 py-3 text-center w-10">#</th>
                            <th className="px-3.5 py-3 whitespace-nowrap">Fecha Cierre</th>
                            <th className="px-3.5 py-3">Técnico</th>
                            <th className="px-3.5 py-3">Placa</th>
                            <th className="px-3.5 py-3 min-w-[180px]">Orden de Trabajo</th>
                            <th className="px-3.5 py-3 whitespace-nowrap">Horario Normal</th>
                            <th className="px-3.5 py-3 whitespace-nowrap">Tramo Extra</th>
                            <th className="px-3.5 py-3">Motivo</th>
                            <th className="px-3.5 py-3 text-right whitespace-nowrap">Horas Extras</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                          {overtimeData.entries.map((entry, idx) => {
                            const linkedTask = tasks.find((t) => t.id === entry.taskId) || null;
                            return (
                              <tr
                                key={`${entry.taskId}-${entry.techId}-${idx}`}
                                onClick={() => linkedTask && setSelectedTaskForDetail(linkedTask)}
                                className={`transition-colors ${
                                  linkedTask
                                    ? 'hover:bg-amber-50/60 dark:hover:bg-amber-950/20 cursor-pointer'
                                    : ''
                                }`}
                              >
                                <td className="px-3 py-3 text-center font-bold text-slate-400">
                                  {idx + 1}
                                </td>
                                <td className="px-3.5 py-3 whitespace-nowrap">
                                  <div className="font-bold text-slate-800 dark:text-zinc-200">
                                    {formatDateOnly(entry.completedAt)}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                                    Cierre: {formatTimeOnly(entry.completedAt)}
                                  </div>
                                </td>
                                <td className="px-3.5 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                  {entry.techName}
                                </td>
                                <td className="px-3.5 py-3 font-mono font-black whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200">
                                    <Car className="w-3 h-3 text-slate-500" />
                                    {entry.licensePlate || 'S/P'}
                                  </span>
                                </td>
                                <td className="px-3.5 py-3 font-semibold text-slate-800 dark:text-zinc-200">
                                  {entry.taskTitle}
                                </td>
                                <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-zinc-300">
                                  {entry.normalScheduleLabel}
                                </td>
                                <td className="px-3.5 py-3 whitespace-nowrap font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                                  {formatTimeOnly(entry.overtimeStartIso)} →{' '}
                                  {formatTimeOnly(entry.overtimeEndIso)}
                                </td>
                                <td className="px-3.5 py-3">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                      entry.overtimeType === 'off_day'
                                        ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30'
                                        : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30'
                                    }`}
                                  >
                                    {entry.overtimeReason}
                                  </span>
                                </td>
                                <td className="px-3.5 py-3 text-right whitespace-nowrap">
                                  <div className="font-mono font-black text-sm text-amber-700 dark:text-amber-400">
                                    +{entry.overtimeFormatted}
                                  </div>
                                  <div className="text-[10px] font-mono font-bold text-slate-500 dark:text-zinc-400">
                                    {entry.overtimeDecimalHours.toFixed(2)} hrs
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : viewMode === 'team' ? (
          <>
            {/* KPIs DE ÓRDENES EN EQUIPO */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-cyan-700 dark:text-cyan-400 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>Órdenes en Equipo</span>
                  </span>
                  <p className="text-xl font-black text-cyan-800 dark:text-cyan-300 mt-1">
                    {teamReportData.totalOrders}
                  </p>
                  <span className="text-[10px] text-cyan-700/80 dark:text-cyan-400/80 font-medium">
                    {teamReportData.closedCount} cerradas globalmente • {teamReportData.openCount} abiertas
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    <span>Suma Tiempos Individuales</span>
                  </span>
                  <p className="text-xl font-black font-mono tabular-nums text-emerald-800 dark:text-emerald-300 mt-1">
                    {teamReportData.totalSumIndividualFormatted}
                  </p>
                  <span className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 font-medium">
                    Esfuerzo individual sumado por técnico
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Tiempo Activo Global</span>
                  </span>
                  <p className="text-xl font-black font-mono tabular-nums text-indigo-800 dark:text-indigo-300 mt-1">
                    {teamReportData.totalGlobalActiveFormatted}
                  </p>
                  <span className="text-[10px] text-indigo-700/80 dark:text-indigo-400/80 font-medium">
                    Medido hasta cierre global (sin pausas)
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700/80 shadow-2xs">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Proceso Total Global</span>
                  </span>
                  <p className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                    {teamReportData.totalGlobalProcessFormatted}
                  </p>
                  <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-medium">
                    Duración global acumulada de las órdenes
                  </span>
                </div>
              </div>
            </div>

            {/* CUERPO DEL REPORTE DE TIEMPOS EN EQUIPO */}
            <div className="flex-1 overflow-auto px-6 py-4 bg-slate-100/60 dark:bg-zinc-950/60 space-y-5">
              {teamReportData.totalOrders === 0 ? (
                <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 p-12 text-center shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-500 flex items-center justify-center mx-auto mb-3 border border-cyan-500/20">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800 dark:text-white">
                    No hay órdenes en equipo con los filtros seleccionados
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-lg mx-auto leading-relaxed">
                    Cuando una orden tenga 2 o más técnicos asignados, aquí aparecerá el tiempo individual de cada técnico al terminar su sub-tarea separado del tiempo total global al cerrar la orden.
                  </p>
                </div>
              ) : (
                <>
                  {/* 1. RESUMEN INDIVIDUAL POR TÉCNICO EN ÓRDENES EN EQUIPO */}
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-cyan-500" />
                        <span>Tiempo Individual Acumulado por Técnico en Equipo (clic para filtrar)</span>
                      </h3>
                      {selectedTechId !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedTechId('all')}
                          className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Ver todos los técnicos
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {teamReportData.byTechnician.map((techStat) => {
                        const isSelected = selectedTechId === techStat.techId;
                        return (
                          <button
                            key={techStat.techId}
                            type="button"
                            onClick={() => setSelectedTechId(isSelected ? 'all' : techStat.techId)}
                            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                              isSelected
                                ? 'bg-cyan-600 text-white border-cyan-600 ring-2 ring-cyan-400 shadow-sm'
                                : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 hover:border-cyan-400 dark:hover:border-cyan-500/60 shadow-2xs'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <div
                                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-black text-[11px] shrink-0"
                                  style={{ backgroundColor: techStat.avatarColor || '#0891b2' }}
                                >
                                  {(techStat.techName || 'T').substring(0, 2).toUpperCase()}
                                </div>
                                <span
                                  className={`text-xs font-black truncate ${
                                    isSelected ? 'text-white' : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {techStat.techName}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                  isSelected
                                    ? 'bg-white/20 text-white'
                                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                {techStat.ordersCount} {techStat.ordersCount === 1 ? 'orden' : 'órdenes'}
                              </span>
                            </div>
                            <div className="mt-2.5 flex items-baseline justify-between gap-2">
                              <span
                                className={`text-lg font-black font-mono tabular-nums ${
                                  isSelected ? 'text-white' : 'text-cyan-700 dark:text-cyan-400'
                                }`}
                              >
                                {formatSecondsToTime(techStat.totalActiveSecs)}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  isSelected ? 'text-cyan-100' : 'text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {techStat.completedSubTasks}/{techStat.ordersCount} sub-tareas listas
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. TABLA DETALLADA: INDIVIDUAL POR TÉCNICO VS TIEMPO TOTAL GLOBAL */}
                  <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                        Desglose por Orden en Equipo ({teamReportData.totalOrders})
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Haz clic en cualquier fila para ver la orden completa
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider border-b border-slate-800">
                            <th className="px-3 py-3 text-center w-12"># / Ver</th>
                            <th className="px-3.5 py-3 whitespace-nowrap">Placa</th>
                            <th className="px-3.5 py-3 min-w-[200px]">Orden de Trabajo</th>
                            <th className="px-3.5 py-3 min-w-[290px]">
                              <span className="text-cyan-300">Tiempo Individual por Técnico</span>
                            </th>
                            <th className="px-3.5 py-3 whitespace-nowrap text-center">Suma Individual</th>
                            <th className="px-3.5 py-3 min-w-[210px]">
                              <span className="text-indigo-300">Tiempo Total Global (Cierre Global)</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                          {teamReportData.entries.map(({ task, breakdown }, idx) => {
                            const plateStyle = getPlatePriorityStyle(task.priority);
                            return (
                              <tr
                                key={task.id}
                                onClick={() => setSelectedTaskForDetail(task)}
                                className="hover:bg-cyan-50/50 dark:hover:bg-cyan-950/20 transition-colors cursor-pointer group"
                              >
                                <td className="px-3 py-3 text-center align-top">
                                  <div className="text-[11px] font-bold text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                    {idx + 1}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedTaskForDetail(task);
                                    }}
                                    className="mt-1 inline-flex items-center justify-center p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                                    title="Ver detalles completos"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                </td>

                                <td className="px-3.5 py-3 font-mono font-black align-top whitespace-nowrap">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs ${plateStyle?.badgeBg || 'bg-slate-100'} ${plateStyle?.borderClass || 'border-slate-300'}`}
                                  >
                                    <Car className="w-3 h-3 shrink-0" />
                                    <span>{task.licensePlate || 'S/P'}</span>
                                  </span>
                                </td>

                                <td className="px-3.5 py-3 align-top">
                                  <div className="font-bold text-slate-900 dark:text-white leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                                    {task.title}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                                      {task.category || 'Mantenimiento General'}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                        task.status === 'completado'
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                          : task.status === 'en_proceso'
                                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                                          : task.status === 'pausado'
                                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                          : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                                      }`}
                                    >
                                      {(task.status || 'pendiente').replace('_', ' ')}
                                    </span>
                                  </div>
                                </td>

                                {/* Apartado 1: Tiempo Individual por Técnico */}
                                <td className="px-3.5 py-3 align-top">
                                  <div className="space-y-1.5">
                                    {breakdown.items.map((item) => (
                                      <div
                                        key={item.techId}
                                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
                                          item.isCompleted
                                            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                                            : 'bg-cyan-50/60 dark:bg-cyan-950/25 border-cyan-200 dark:border-cyan-800/50'
                                        }`}
                                      >
                                        <div className="min-w-0">
                                          <div className="font-bold text-slate-800 dark:text-zinc-100 truncate">
                                            {item.techName}
                                          </div>
                                          <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                                            {item.isCompleted
                                              ? item.completedAtIso
                                                ? `Sub-tarea finalizada • ${formatTimeOnly(item.completedAtIso)}`
                                                : 'Sub-tarea finalizada'
                                              : task.status === 'pausado'
                                              ? 'Pausada'
                                              : 'Trabajando (reloj activo)'}
                                          </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                          <div
                                            className={`font-mono tabular-nums font-black text-xs ${
                                              item.isCompleted
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-cyan-700 dark:text-cyan-400'
                                            }`}
                                          >
                                            {item.activeWorkFormatted}
                                          </div>
                                          <div className="text-[9px] font-mono tabular-nums text-slate-400 dark:text-zinc-500">
                                            Proc: {item.processFormatted}
                                          </div>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </td>

                                {/* Suma Individual */}
                                <td className="px-3.5 py-3 text-center align-top whitespace-nowrap">
                                  <div className="font-mono tabular-nums font-black text-sm text-slate-800 dark:text-zinc-100">
                                    {breakdown.sumIndividualActiveFormatted}
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                                    {breakdown.items.length} técnicos
                                  </div>
                                </td>

                                {/* Apartado 2: Tiempo Total Global (al Cierre Global) */}
                                <td className="px-3.5 py-3 align-top">
                                  <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/60 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
                                        Activo Global:
                                      </span>
                                      <span className="font-mono tabular-nums font-black text-sm text-indigo-900 dark:text-white">
                                        {breakdown.globalActiveFormatted}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                      <span className="text-slate-600 dark:text-zinc-400">Proceso Global:</span>
                                      <span className="font-mono tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                                        {breakdown.globalProcessFormatted}
                                      </span>
                                    </div>
                                    <div className="pt-1 border-t border-indigo-200/70 dark:border-indigo-800/50 text-[10px] text-slate-600 dark:text-zinc-400">
                                      {breakdown.isGloballyClosed && breakdown.globalCompletedAtIso
                                        ? `Cierre global: ${formatFullDateTime(breakdown.globalCompletedAtIso)}`
                                        : 'Abierta (sigue contando hasta cierre global)'}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <>
        {/* APARTADO 3: TARJETAS DE MÉTRICAS / KPIS INTERACTIVAS */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {/* 1. Total Filtradas — Restablece filtros rápidos de KPIs */}
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSlaFilter('all');
                setOnlyWithPause(false);
                setOnlyWithMaterials(false);
                if (sortBy === 'pause_desc' || sortBy === 'time_desc' || sortBy === 'sla_risk') {
                  setSortBy('status_flow');
                }
              }}
              aria-pressed={statusFilter === 'all' && slaFilter === 'all' && !onlyWithPause && !onlyWithMaterials}
              title="Mostrar todas las órdenes del reporte (quitar filtros rápidos)"
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                statusFilter === 'all' && slaFilter === 'all' && !onlyWithPause && !onlyWithMaterials
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white ring-2 ring-slate-400/60 shadow-sm'
                  : 'bg-slate-50 dark:bg-zinc-800/80 border-slate-200/80 dark:border-zinc-700/80 hover:border-slate-400 dark:hover:border-zinc-500 hover:bg-slate-100/80 dark:hover:bg-zinc-800'
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${
                statusFilter === 'all' && slaFilter === 'all' && !onlyWithPause && !onlyWithMaterials
                  ? 'text-slate-300 dark:text-slate-600'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}>
                Total Filtradas
              </span>
              <p className={`text-lg font-black mt-0.5 ${
                statusFilter === 'all' && slaFilter === 'all' && !onlyWithPause && !onlyWithMaterials
                  ? 'text-white dark:text-slate-900'
                  : 'text-slate-900 dark:text-white'
              }`}>
                {stats.total}{' '}
                <span className={`text-xs font-normal ${
                  statusFilter === 'all' && slaFilter === 'all' && !onlyWithPause && !onlyWithMaterials
                    ? 'text-slate-300 dark:text-slate-600'
                    : 'text-slate-500'
                }`}>
                  tareas
                </span>
              </p>
              {filteredTasks.length !== stats.total && (
                <span className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 mt-0.5">
                  Viendo {filteredTasks.length} • Ver todas
                </span>
              )}
            </button>

            {/* 2. Completadas — Filtra por órdenes completadas */}
            <button
              type="button"
              onClick={() => {
                const next = statusFilter === 'completado' ? 'all' : 'completado';
                setStatusFilter(next);
                if (next === 'completado') {
                  setOnlyWithPause(false);
                }
              }}
              aria-pressed={statusFilter === 'completado'}
              title={statusFilter === 'completado' ? 'Quitar filtro de Completadas' : 'Filtrar solo órdenes Completadas'}
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                statusFilter === 'completado'
                  ? 'bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-400 shadow-sm'
                  : 'bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/20 hover:border-emerald-500/40'
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${
                statusFilter === 'completado' ? 'text-emerald-100' : 'text-emerald-700 dark:text-emerald-400'
              }`}>
                Completadas
              </span>
              <p className={`text-lg font-black mt-0.5 ${
                statusFilter === 'completado' ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
              }`}>
                {stats.completed}
              </p>
              {statusFilter === 'completado' && (
                <span className="block text-[10px] font-bold text-emerald-100 mt-0.5">
                  Filtro activo ✓
                </span>
              )}
            </button>

            {/* 3. En Proceso — Filtra por órdenes en proceso */}
            <button
              type="button"
              onClick={() => {
                const next = statusFilter === 'en_proceso' ? 'all' : 'en_proceso';
                setStatusFilter(next);
                if (next === 'en_proceso') {
                  setOnlyWithPause(false);
                }
              }}
              aria-pressed={statusFilter === 'en_proceso'}
              title={statusFilter === 'en_proceso' ? 'Quitar filtro de En Proceso' : 'Filtrar solo órdenes En Proceso'}
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                statusFilter === 'en_proceso'
                  ? 'bg-sky-600 text-white border-sky-600 ring-2 ring-sky-400 shadow-sm'
                  : 'bg-sky-500/10 border-sky-500/20 hover:bg-sky-500/20 hover:border-sky-500/40'
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${
                statusFilter === 'en_proceso' ? 'text-sky-100' : 'text-sky-700 dark:text-sky-400'
              }`}>
                En Proceso
              </span>
              <p className={`text-lg font-black mt-0.5 ${
                statusFilter === 'en_proceso' ? 'text-white' : 'text-sky-700 dark:text-sky-400'
              }`}>
                {stats.inProcess}
              </p>
              {statusFilter === 'en_proceso' && (
                <span className="block text-[10px] font-bold text-sky-100 mt-0.5">
                  Filtro activo ✓
                </span>
              )}
            </button>

            {/* 4. Tiempo Pausa Total — Filtra órdenes con pausas y ordena por mayor tiempo en pausa */}
            <button
              type="button"
              onClick={() => {
                const next = !onlyWithPause;
                setOnlyWithPause(next);
                if (next) {
                  setStatusFilter('all');
                  setSortBy('pause_desc');
                } else if (sortBy === 'pause_desc') {
                  setSortBy('status_flow');
                }
              }}
              aria-pressed={onlyWithPause}
              title={onlyWithPause ? 'Quitar filtro de pausas' : 'Filtrar órdenes con pausas y ordenar de mayor a menor'}
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                onlyWithPause
                  ? 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-400 shadow-sm'
                  : 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20 hover:border-amber-500/40'
              }`}
            >
              <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                onlyWithPause ? 'text-amber-100' : 'text-amber-700 dark:text-amber-400'
              }`}>
                <PauseCircle className={`w-3.5 h-3.5 shrink-0 ${onlyWithPause ? 'text-white' : 'text-amber-500'}`} />
                <span>Tiempo Pausa Total</span>
              </span>
              <p className={`text-lg font-black mt-0.5 font-mono ${
                onlyWithPause ? 'text-white' : 'text-amber-700 dark:text-amber-400'
              }`}>
                {stats.totalPauseFormatted}
              </p>
              <span className={`block text-[10px] font-medium ${
                onlyWithPause ? 'text-amber-100 font-bold' : 'text-amber-600 dark:text-amber-400/80'
              }`}>
                {onlyWithPause
                  ? 'Solo con pausas ✓'
                  : stats.paused > 0
                  ? `${stats.paused} activas`
                  : `${stats.tasksWithPause} órdenes con pausas`}
              </span>
            </button>

            {/* 5. Puntualidad SLA — Alterna entre A tiempo, Fuera de plazo y Todos */}
            <button
              type="button"
              onClick={() => {
                if (slaFilter === 'all') {
                  setSlaFilter('on_time');
                } else if (slaFilter === 'on_time') {
                  setSlaFilter('out_of_time');
                  setSortBy('sla_risk');
                } else {
                  setSlaFilter('all');
                  if (sortBy === 'sla_risk') setSortBy('status_flow');
                }
              }}
              aria-pressed={slaFilter !== 'all'}
              title={
                slaFilter === 'all'
                  ? 'Filtrar órdenes a tiempo (clic de nuevo para ver retrasadas)'
                  : slaFilter === 'on_time'
                  ? 'Mostrando a tiempo — clic para ver fuera de plazo'
                  : 'Mostrando fuera de plazo — clic para ver todas'
              }
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                slaFilter === 'on_time'
                  ? 'bg-indigo-600 text-white border-indigo-600 ring-2 ring-indigo-400 shadow-sm'
                  : slaFilter === 'out_of_time'
                  ? 'bg-rose-600 text-white border-rose-600 ring-2 ring-rose-400 shadow-sm'
                  : 'bg-indigo-500/10 border-indigo-500/20 hover:bg-indigo-500/20 hover:border-indigo-500/40'
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${
                slaFilter !== 'all' ? 'text-white/85' : 'text-indigo-700 dark:text-indigo-400'
              }`}>
                Puntualidad SLA
              </span>
              <p className={`text-lg font-black mt-0.5 ${
                slaFilter !== 'all' ? 'text-white' : 'text-indigo-700 dark:text-indigo-400'
              }`}>
                {stats.onTimeRate}% <span className="text-xs font-medium">a tiempo</span>
              </p>
              {slaFilter !== 'all' && (
                <span className="block text-[10px] font-bold text-white/90 mt-0.5">
                  {slaFilter === 'on_time' ? 'Solo a tiempo ✓' : 'Fuera de plazo ⚠'}
                </span>
              )}
            </button>

            {/* 6. Tiempo Promedio — Ordena por mayor tiempo invertido */}
            <button
              type="button"
              onClick={() => {
                setSortBy((prev) => (prev === 'time_desc' ? 'status_flow' : 'time_desc'));
              }}
              aria-pressed={sortBy === 'time_desc'}
              title={sortBy === 'time_desc' ? 'Restablecer orden por estado' : 'Ordenar reporte por mayor tiempo invertido'}
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] ${
                sortBy === 'time_desc'
                  ? 'bg-slate-800 dark:bg-indigo-600 text-white border-slate-800 dark:border-indigo-500 ring-2 ring-indigo-400 shadow-sm'
                  : 'bg-slate-50 dark:bg-zinc-800/80 border-slate-200/80 dark:border-zinc-700/80 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-slate-100/80 dark:hover:bg-zinc-800'
              }`}
            >
              <span className={`block text-[10px] font-bold uppercase tracking-wider ${
                sortBy === 'time_desc' ? 'text-slate-200 dark:text-indigo-100' : 'text-slate-500 dark:text-zinc-400'
              }`}>
                Tiempo Promedio
              </span>
              <p className={`text-lg font-black mt-0.5 ${
                sortBy === 'time_desc' ? 'text-white' : 'text-slate-900 dark:text-white'
              }`}>
                {stats.avgWorkFormatted}
              </p>
              {sortBy === 'time_desc' && (
                <span className="block text-[10px] font-bold text-cyan-300 dark:text-indigo-100 mt-0.5">
                  Mayor tiempo ↓
                </span>
              )}
            </button>

            {/* 7. Con Materiales — Filtra solo órdenes con piezas o materiales registrados */}
            <button
              type="button"
              onClick={() => {
                setOnlyWithMaterials((prev) => !prev);
              }}
              aria-pressed={onlyWithMaterials}
              title={onlyWithMaterials ? 'Quitar filtro de materiales/piezas' : 'Filtrar solo órdenes que tienen piezas o materiales registrados'}
              className={`p-3 rounded-2xl text-left border shadow-2xs transition-all cursor-pointer select-none active:scale-[0.98] group ${
                onlyWithMaterials
                  ? 'bg-purple-600 text-white border-purple-600 ring-2 ring-purple-400 shadow-sm'
                  : 'bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20 hover:border-purple-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${
                  onlyWithMaterials ? 'text-purple-100' : 'text-purple-700 dark:text-purple-400'
                }`}>
                  Con Materiales
                </span>
                <span className={`text-[10px] font-bold ${
                  onlyWithMaterials ? 'text-white' : 'text-purple-600 dark:text-purple-400 group-hover:underline'
                }`}>
                  {onlyWithMaterials ? 'Activo ✓' : 'Filtrar'}
                </span>
              </div>
              <p className={`text-lg font-black mt-0.5 ${
                onlyWithMaterials ? 'text-white' : 'text-purple-700 dark:text-purple-400'
              }`}>
                {stats.tasksWithMaterials}{' '}
                <span className={`text-xs font-medium ${
                  onlyWithMaterials ? 'text-purple-100' : 'text-slate-500'
                }`}>
                  registros
                </span>
              </p>
            </button>
          </div>
        </div>

        {/* APARTADO 4: TABLA INTERACTIVA DE ÓRDENES */}
        <div className="flex-1 overflow-auto px-6 py-4 bg-slate-100/60 dark:bg-zinc-950/60">
          {/* Banner de búsqueda activa por placa con recordatorio de inspección de orden */}
          {plateQuery.trim() && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs">
              <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                <Car className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>
                  Historial para la placa <strong>"{plateQuery.toUpperCase()}"</strong> ({filteredTasks.length} {filteredTasks.length === 1 ? 'orden' : 'órdenes'}).
                  <span className="hidden sm:inline text-indigo-700 dark:text-indigo-300 ml-1.5 font-normal">
                    👉 <em>Haz clic sobre cualquier orden para revisar sus detalles, bitácora y repuestos antes de exportar.</em>
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPlateQuery('')}
                className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 text-[11px] font-bold underline cursor-pointer"
              >
                Limpiar filtro de placa
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 text-white text-[11px] font-bold uppercase tracking-wider select-none border-b border-slate-800">
                    <th className="px-3 py-3 w-14 text-center text-slate-400" title="Haz clic en cualquier fila o ícono para ver detalles"># / Ver</th>
                    <th className="px-3.5 py-3">Placa / Vehículo</th>
                    <th className="px-3.5 py-3 min-w-[180px]">Orden de Trabajo</th>
                    <th className="px-3.5 py-3 min-w-[140px]">Técnico(s)</th>
                    <th
                      onClick={() => setSortBy('priority_desc')}
                      className="px-3.5 py-3 cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Ordenar por prioridad"
                    >
                      <div className="flex items-center gap-1">
                        <span>Prioridad</span>
                        {sortBy === 'priority_desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => setSortBy('status_flow')}
                      className="px-3.5 py-3 cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Ordenar por flujo operativo"
                    >
                      <div className="flex items-center gap-1">
                        <span>Estado</span>
                        {sortBy === 'status_flow' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => setSortBy(sortBy === 'date_desc' ? 'date_asc' : 'date_desc')}
                      className="px-3.5 py-3 min-w-[120px] cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Alternar orden por fecha de creación"
                    >
                      <div className="flex items-center gap-1">
                        <span>Creación</span>
                        {sortBy === 'date_desc' || sortBy === 'date_asc' ? (
                          <span className="text-emerald-400 text-[10px] font-bold">{sortBy === 'date_desc' ? '↓' : '↑'}</span>
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th className="px-3.5 py-3 min-w-[120px]">Inicio Proceso</th>
                    <th className="px-3.5 py-3 min-w-[185px]">
                      <div className="flex items-center gap-1 text-cyan-300">
                        <Users className="w-3.5 h-3.5" />
                        <span>T. Individual Técnico</span>
                      </div>
                    </th>
                    <th
                      onClick={() => setSortBy('time_desc')}
                      className="px-3.5 py-3 min-w-[130px] cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Ordenar por tiempo total global"
                    >
                      <div className="flex items-center gap-1">
                        <span>T. Total Global</span>
                        {sortBy === 'time_desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th
                      onClick={() => setSortBy(sortBy === 'pause_desc' ? 'status_flow' : 'pause_desc')}
                      className="px-3.5 py-3 min-w-[130px] cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Ordenar por tiempo en pausa (mayor a menor)"
                    >
                      <div className="flex items-center gap-1">
                        <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                        <span>T. Pausa</span>
                        {sortBy === 'pause_desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    <th className="px-3.5 py-3 min-w-[120px]">Finalización</th>
                    <th
                      onClick={() => setSortBy('sla_risk')}
                      className="px-3.5 py-3 min-w-[120px] cursor-pointer hover:bg-slate-800 transition-colors"
                      title="Mostrar órdenes fuera de plazo primero"
                    >
                      <div className="flex items-center gap-1">
                        <span>SLA</span>
                        {sortBy === 'sla_risk' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-60" />
                        )}
                      </div>
                    </th>
                    {/* SEPARATED COLUMN 1: PIEZAS Y REFACCIONES */}
                    <th className="px-3.5 py-3 min-w-[220px]">
                      <div className="flex items-center gap-1.5 text-emerald-400">
                        <Boxes className="w-3.5 h-3.5" />
                        <span>Piezas Utilizadas</span>
                      </div>
                    </th>
                    {/* COLUMNA FINAL: COMENTARIOS (TÉCNICOS Y ADMIN) */}
                    <th className="px-3.5 py-3 min-w-[270px]">
                      <div className="flex items-center gap-1.5 text-indigo-400">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Comentarios (Técnicos / Admin)</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td colSpan={15} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                        <div className="max-w-md mx-auto flex flex-col items-center">
                          <Package className="w-10 h-10 text-slate-300 dark:text-zinc-600 mb-2" />
                          <p className="font-bold text-slate-700 dark:text-zinc-300">
                            No se encontraron tareas con los filtros seleccionados
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                            Intenta cambiar el periodo de fechas o seleccionar "Todos los técnicos".
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((task, index) => {
                      const sla = getTaskSlaTiming(task);
                      const priorityInfo = getPriorityInfo(task.priority);
                      const plateStyle = getPlatePriorityStyle(task.priority);
                      const assignedNames = getTaskAssignedNames(task, technicians);
                      const createdIso = getTaskCreationIso(task);
                      const startedIso = getTaskStartedIso(task);
                      const completedIso = getTaskCompletedIso(task);

                      const processSecs = getTaskTotalProcessSeconds(task);
                      const processFormatted = formatSecondsToTime(processSecs);

                      const activeSecs = getTaskActiveWorkSeconds(task);
                      const activeFormatted = formatSecondsToTime(activeSecs);

                      const pauseInfo = getTaskPauseInfo(task);
                      const techComments = getTaskTechnicianComments(task);
                      const overtimeInfo = getTaskOvertimeInfo(task, technicians);
                      const teamBreakdown = getTaskTeamTimeBreakdown(task, technicians);

                      return (
                        <tr
                          key={task.id}
                          onClick={() => setSelectedTaskForDetail(task)}
                          className="hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 transition-colors cursor-pointer group select-text"
                          title="Haz clic para ver la bitácora y detalles de esta orden"
                        >
                          {/* 1. N° / Ver Detalle */}
                          <td className="px-3 py-3 text-center align-top">
                            <div className="text-[11px] font-bold text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                              {index + 1}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTaskForDetail(task);
                              }}
                              className="mt-1 inline-flex items-center justify-center p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                              title="Ver detalles completos de la orden"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </td>

                          {/* 2. Placa */}
                          <td className="px-3.5 py-3 font-mono font-black align-top whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs ${plateStyle?.badgeBg || 'bg-slate-100'} ${plateStyle?.borderClass || 'border-slate-300'}`}
                            >
                              <Car className="w-3 h-3 shrink-0" />
                              <span>{task.licensePlate || 'S/P'}</span>
                            </span>
                          </td>

                          {/* 3. Título & Categoría */}
                          <td className="px-3.5 py-3 align-top">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-tight">
                                {task.title}
                              </div>
                              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60 px-1.5 py-0.5 rounded-md opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                <Eye className="w-3 h-3" /> Ver
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              {task.category || 'Mantenimiento General'}
                            </div>
                          </td>

                          {/* 4. Técnico(s) */}
                          <td className="px-3.5 py-3 text-slate-800 dark:text-zinc-200 font-medium align-top">
                            <div className="flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[140px]">{assignedNames}</span>
                            </div>
                          </td>

                          {/* 5. Prioridad */}
                          <td className="px-3.5 py-3 align-top whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${priorityInfo?.badgeBg || 'bg-slate-100'}`}
                            >
                              {priorityInfo?.label || task.priority || 'Normal'}
                            </span>
                          </td>

                          {/* 6. Estado */}
                          <td className="px-3.5 py-3 align-top whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                task.status === 'completado'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : task.status === 'en_proceso'
                                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                                  : task.status === 'pausado'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                  : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                              }`}
                            >
                              {(task.status || 'pendiente').replace('_', ' ')}
                            </span>
                          </td>

                          {/* 7. Creación */}
                          <td className="px-3.5 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap align-top">
                            <div className="font-medium text-slate-800 dark:text-zinc-200">
                              {formatTimeOnly(createdIso)}
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                              {formatDateOnly(createdIso)}
                            </div>
                          </td>

                          {/* 8. Inicio en Proceso */}
                          <td className="px-3.5 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap align-top">
                            {startedIso ? (
                              <>
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {formatTimeOnly(startedIso)}
                                </div>
                                <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                                  {formatDateOnly(startedIso)}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">No iniciado</span>
                            )}
                          </td>

                          {/* 9. Tiempo Individual por Técnico (Separado del Tiempo Total Global) */}
                          <td className="px-3.5 py-3 align-top">
                            {teamBreakdown.isMultiTech ? (
                              <div className="space-y-1 min-w-[175px]">
                                {teamBreakdown.items.map((item) => (
                                  <div
                                    key={item.techId}
                                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md border text-[10px] ${
                                      item.isCompleted
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60'
                                        : 'bg-cyan-50/60 dark:bg-cyan-950/25 border-cyan-200/80 dark:border-cyan-800/50'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <span className="block truncate max-w-[95px] font-bold text-slate-800 dark:text-zinc-200">
                                        {item.techName}
                                      </span>
                                      {item.isCompleted && item.completedAtIso && (
                                        <span className="block text-[9px] text-emerald-700 dark:text-emerald-400">
                                          Fin {formatTimeOnly(item.completedAtIso)}
                                        </span>
                                      )}
                                    </div>
                                    <span
                                      className={`font-mono tabular-nums font-black shrink-0 ${
                                        item.isCompleted
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-cyan-700 dark:text-cyan-400'
                                      }`}
                                    >
                                      {item.activeWorkFormatted} {item.isCompleted ? '✓' : '●'}
                                    </span>
                                  </div>
                                ))}
                                <div className="flex items-center justify-between text-[9px] text-slate-500 dark:text-zinc-400 pt-0.5 px-1">
                                  <span>Suma individual:</span>
                                  <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-zinc-300">
                                    {teamBreakdown.sumIndividualActiveFormatted}
                                  </span>
                                </div>
                              </div>
                            ) : teamBreakdown.items.length === 1 ? (
                              <div className="text-[11px]">
                                <div className="font-mono tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                                  {teamBreakdown.items[0].activeWorkFormatted}
                                </div>
                                <div className="text-[10px] text-slate-400 dark:text-zinc-500 truncate max-w-[140px]">
                                  {teamBreakdown.items[0].techName}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400 italic">Sin asignar</span>
                            )}
                          </td>

                          {/* 10. Tiempo Total Global (Hasta el cierre global de la orden) */}
                          <td className="px-3.5 py-3 align-top whitespace-nowrap">
                            <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1 font-mono tabular-nums text-sm">
                              <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span>{processFormatted}</span>
                            </div>
                            {pauseInfo.pauseSeconds > 0 ? (
                              <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                                  Activo: {activeFormatted}
                                </span>
                                <span className="mx-1 text-slate-300">|</span>
                                <span className="text-amber-600 dark:text-amber-400 font-medium">Pausa: {pauseInfo.formattedTime}</span>
                              </div>
                            ) : teamBreakdown.isMultiTech ? (
                              <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                                {teamBreakdown.isGloballyClosed ? 'Cierre global' : 'Global en curso'}
                              </div>
                            ) : task.status === 'pausado' ? (
                              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                (Pausado ahora)
                              </span>
                            ) : task.status === 'en_proceso' ? (
                              <span className="text-[10px] text-sky-600 dark:text-sky-400 font-medium">
                                (En curso)
                              </span>
                            ) : null}
                          </td>

                          {/* 10. Tiempo en Pausa (Con Registro de Hora, Duración y Motivo de Cada Pausa) */}
                          <td className="px-3.5 py-3 align-top min-w-[170px]">
                            {pauseInfo.pauseSeconds > 0 || pauseInfo.isCurrentlyPaused ? (
                              <div className="space-y-1.5">
                                <div
                                  className={`font-black flex items-center gap-1 font-mono text-xs ${
                                    pauseInfo.isCurrentlyPaused
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-800 dark:text-zinc-200'
                                  }`}
                                >
                                  <PauseCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                  <span>{pauseInfo.formattedTime}</span>
                                  <span className="text-[10px] font-normal text-slate-500 ml-1">
                                    ({pauseInfo.pauseCount} {pauseInfo.pauseCount === 1 ? 'pausa' : 'pausas'})
                                  </span>
                                </div>

                                {/* Desglose detallado de cada pausa individual con su hora de inicio */}
                                {pauseInfo.sessions && pauseInfo.sessions.length > 0 && (
                                  <div className="space-y-1 mt-1">
                                    {pauseInfo.sessions.map((session, sIdx) => (
                                      <div
                                        key={session.id || sIdx}
                                        className="p-1.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[10px]"
                                      >
                                        <div className="flex items-center justify-between gap-1 font-bold text-amber-900 dark:text-amber-200">
                                          <span className="flex items-center gap-1">
                                            <span>⏸️ Pausa #{sIdx + 1}</span>
                                            <span className="font-mono text-amber-700 dark:text-amber-300">({session.formattedDuration})</span>
                                          </span>
                                          <span className="font-mono text-[9px] text-amber-600 dark:text-amber-400">
                                            {session.formattedPausedTime}
                                          </span>
                                        </div>
                                        {session.reason && (
                                          <div className="text-[9px] text-slate-600 dark:text-zinc-400 italic mt-0.5 truncate max-w-[190px]" title={session.reason}>
                                            {session.reason}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-300 dark:text-zinc-600 text-[11px]">—</span>
                            )}
                          </td>

                          {/* 11. Finalización */}
                          <td className="px-3.5 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap align-top">
                            {completedIso ? (
                              <>
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {formatTimeOnly(completedIso)}
                                </div>
                                <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                                  {formatDateOnly(completedIso)}
                                </div>
                                {overtimeInfo.hasOvertime && (
                                  <span
                                    className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[10px] font-black font-mono"
                                    title={overtimeInfo.overtimeReason}
                                  >
                                    <Moon className="w-2.5 h-2.5 shrink-0" />
                                    <span>+{overtimeInfo.overtimeFormatted} Extra</span>
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300">
                                En curso
                              </span>
                            )}
                          </td>

                          {/* 12. SLA / Puntualidad */}
                          <td className="px-3.5 py-3 whitespace-nowrap align-top">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] ${sla?.badgeBg || 'bg-slate-100'} ${sla?.badgeText || 'text-slate-600'}`}
                            >
                              {sla.isOutOfTime ? (
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3 shrink-0" />
                              )}
                              <span>{sla.statusLabel}</span>
                            </span>
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              {sla.diffFormatted}
                            </div>
                          </td>

                          {/* 13. SEPARATED COLUMN: PIEZAS Y REFACCIONES UTILIZADAS */}
                          <td className="px-3.5 py-3 align-top min-w-[210px]">
                            {task.usedParts && Array.isArray(task.usedParts) && task.usedParts.length > 0 ? (
                              <div className="space-y-1.5">
                                {task.usedParts.map((p, pIdx) => (
                                  <div
                                    key={p.id || pIdx}
                                    className="p-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-bold text-slate-900 dark:text-white truncate">
                                        {p.name}
                                      </span>
                                      <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 shrink-0">
                                        x{p.quantity} {p.unit || 'pza'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                      <span className="font-mono bg-slate-200/80 dark:bg-zinc-700 px-1 rounded text-[9px]">
                                        {p.code || 'S/C'}
                                      </span>
                                      {p.notes && <span className="truncate italic">({p.notes})</span>}
                                    </div>
                                  </div>
                                ))}
                                {task.materialsUsed && (
                                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 italic mt-1">
                                    Nota extra: {task.materialsUsed}
                                  </div>
                                )}
                              </div>
                            ) : task.materialsUsed ? (
                              <div className="p-2 rounded-lg bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700 text-[11px] text-slate-800 dark:text-zinc-200 whitespace-pre-line leading-relaxed">
                                {task.materialsUsed}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-zinc-500 italic text-[11px]">
                                Sin piezas registradas
                              </span>
                            )}
                          </td>

                          {/* 14. SEPARATED COLUMN: COMENTARIOS */}
                          <td className="px-3.5 py-3 align-top min-w-[260px] max-w-[380px]">
                            {techComments.length > 0 ? (
                              <div className="space-y-2">
                                {(expandedCommentTaskId === task.id ? techComments : techComments.slice(-2)).map((c, cIdx) => (
                                  <div
                                    key={c.id || cIdx}
                                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/90 border border-slate-200/90 dark:border-zinc-700/80 text-[11px] shadow-2xs"
                                  >
                                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-zinc-400 mb-1">
                                      <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
                                        <User className="w-2.5 h-2.5" />
                                        <span>{c.author}</span>
                                      </span>
                                      <span className="text-slate-400 font-mono text-[9px]">{c.formattedDate}</span>
                                    </div>
                                    <div className="text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap font-medium">
                                      {c.message}
                                    </div>
                                  </div>
                                ))}
                                {techComments.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedCommentTaskId(expandedCommentTaskId === task.id ? null : task.id);
                                    }}
                                    className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 cursor-pointer bg-indigo-50 dark:bg-indigo-950/50 px-2 py-1 rounded-md border border-indigo-200/50 dark:border-indigo-800/50"
                                  >
                                    {expandedCommentTaskId === task.id ? (
                                      <span>▲ Ver menos notas</span>
                                    ) : (
                                      <span>▼ Ver todas las {techComments.length} notas y pasos</span>
                                    )}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-zinc-500 italic text-[11px]">
                                Sin comentarios aún
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
          </>
        )}

        {/* APARTADO 5: FOOTER */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
          {viewMode === 'overtime' ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <span>
                  Mostrando <strong>{overtimeData.entries.length}</strong> registros de horas extras en{' '}
                  <strong>{overtimeData.overtimeTasksCount}</strong> órdenes.
                </span>
                <span className="text-slate-300 dark:text-zinc-700">|</span>
                <span className="text-amber-700 dark:text-amber-400 font-bold font-mono">
                  Total Planilla: {overtimeData.totalOvertimeFormatted} ({overtimeData.totalOvertimeDecimalHours.toFixed(2)} hrs)
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-600 dark:text-zinc-400">
                  📊 <strong>Excel Horas Extras (.XLSX)</strong>: Incluye Resumen por Técnico y Detalle Cronológico para RR.HH.
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span>Visualizando <strong>{filteredTasks.length}</strong> de <strong>{tasks.length}</strong> órdenes registradas.</span>
                <span className="text-slate-300 dark:text-zinc-700">|</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-semibold">Criterio: {REPORT_SORT_LABELS[sortBy]}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-600 dark:text-zinc-400">
                  📊 <strong>Excel (.XLSX) profesional ordenado</strong>: Hojas dedicadas para Resumen Ejecutivo, Órdenes, Técnicos y Refacciones.
                </span>
              </div>
            </>
          )}
        </div>

        </div>
      </div>

      {/* MODAL DE DETALLE DE LA ORDEN DE TRABAJO */}
      {selectedTaskForDetail && (
        <TaskDetailModal
          isOpen={!!selectedTaskForDetail}
          onClose={() => setSelectedTaskForDetail(null)}
          task={selectedTaskForDetail}
          technicians={technicians}
          currentRole="admin"
        />
      )}
    </>
  );
};
