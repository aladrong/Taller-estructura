import React, { useState } from 'react';
import { Task, Technician, TaskStatus, TaskPriority } from '../types';
import {
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  formatDateShort,
  formatTimeOnly,
  isOverdue,
  getElapsedTime,
  getTaskTotalProcessSeconds,
  getTaskTechnicianActiveWorkSeconds,
  getTaskTechnicianCompletedIso,
  getTaskAssignedTechIds,
  formatSecondsToTime,
  isTaskCompleted,
  isTaskCompletedToday,
  getTaskCompletionTime,
  isTaskAssignedToTech,
  getTaskCollaborationStatus,
  resolveTechnicianScheduleKey,
  getTechnicianWeeklyScheduleSummary,
  getWorkHoursLabel,
  buildOvertimeReportData,
  getTaskOvertimeInfo
} from '../utils/formatters';
import {
  X,
  User,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Play,
  Pause,
  RotateCcw,
  MessageSquare,
  Send,
  Car,
  Calendar,
  CalendarClock,
  Layers,
  Search,
  Filter,
  Trophy,
  Activity,
  PlusCircle,
  ExternalLink,
  Edit,
  Key,
  Eye,
  EyeOff,
  Phone,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  RefreshCw,
  Moon,
  Lock
} from 'lucide-react';

interface TechnicianDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  technician: Technician | null;
  tasks: Task[];
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onRequestPause?: (task: Task) => void;
  onCompleteSubTask?: (taskId: string, techId?: string) => void;
  onReopenSubTask?: (taskId: string, techId?: string) => void;
  onAddLog: (taskId: string, author: string, message: string) => void;
  onViewTaskDetail?: (task: Task) => void;
  onOpenEditTaskModal: (task: Task) => void;
  onOpenCreateTaskModal: () => void;
  onFilterInMainView?: (techId: string) => void;
  onUpdateTechnicianStatus?: (techId: string, status: 'disponible' | 'en_trabajo' | 'fuera_servicio') => void;
  onOpenEditTechnicianProfile?: (tech: Technician) => void;
}

export const TechnicianDetailModal: React.FC<TechnicianDetailModalProps> = ({
  isOpen,
  onClose,
  technician,
  tasks,
  onUpdateTaskStatus,
  onRequestPause,
  onCompleteSubTask,
  onReopenSubTask,
  onAddLog,
  onViewTaskDetail,
  onOpenEditTaskModal,
  onOpenCreateTaskModal,
  onFilterInMainView,
  onUpdateTechnicianStatus,
  onOpenEditTechnicianProfile
}) => {
  const [activeTab, setActiveTab] = useState<'hoy' | 'activas' | 'todas'>('hoy');
  const [activeStatusFilter, setActiveStatusFilter] = useState<'all' | 'en_proceso' | 'pendiente'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [showPin, setShowPin] = useState(false);
  const [expandedLogTaskId, setExpandedLogTaskId] = useState<string | null>(null);
  const [logInputText, setLogInputText] = useState<string>('');

  if (!isOpen || !technician) return null;

  // Filter tasks belonging to this technician
  const techTasks = tasks.filter((t) => isTaskAssignedToTech(t, technician.id));
  
  // Specific subsets
  const completedTodayTasks = techTasks.filter((t) => isTaskCompletedToday(t));
  const inProgressTasks = techTasks.filter((t) => t.status === 'en_proceso');
  const pendingTasks = techTasks.filter((t) => t.status === 'pendiente');
  const activeTasks = techTasks.filter((t) => !isTaskCompleted(t.status));
  const displayedActiveTasks =
    activeStatusFilter === 'all'
      ? activeTasks
      : activeTasks.filter((t) => t.status === activeStatusFilter);
  const allCompletedTasks = techTasks.filter((t) => isTaskCompleted(t.status));
  const techOvertime = buildOvertimeReportData(techTasks, [technician], technician.id);

  // Filtered list for "Todas" tab
  const filteredAllTasks = techTasks.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchPlate = (t.licensePlate || '').toLowerCase().includes(q);
      const matchTitle = t.title.toLowerCase().includes(q);
      const matchDesc = (t.description || '').toLowerCase().includes(q);
      const matchCategory = (t.category || '').toLowerCase().includes(q);
      if (!matchPlate && !matchTitle && !matchDesc && !matchCategory) return false;
    }
    return true;
  });

  const handleAddLogSubmit = (taskId: string) => {
    if (!logInputText.trim()) return;
    const target = tasks.find((t) => t.id === taskId);
    if (target && isTaskCompleted(target.status)) return;
    onAddLog(taskId, 'Administración', logInputText.trim());
    setLogInputText('');
  };

  const getStatusBadge = (status: Technician['status']) => {
    switch (status) {
      case 'disponible':
        return {
          bg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500',
          label: 'Disponible'
        };
      case 'en_trabajo':
        return {
          bg: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/30',
          dot: 'bg-cyan-500 animate-pulse',
          label: 'En Trabajo'
        };
      case 'fuera_servicio':
      default:
        return {
          bg: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/30',
          dot: 'bg-zinc-400',
          label: 'Fuera de Servicio'
        };
    }
  };

  const currentStatusInfo = getStatusBadge(technician.status);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Ribbon with Technician Info */}
        <div className="p-5 sm:p-6 bg-gradient-to-b from-slate-50 to-white dark:from-zinc-800/80 dark:to-zinc-900 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            
            {/* Technician Profile Card */}
            <div className="flex items-center gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-md border-2 border-white dark:border-zinc-700 shrink-0 overflow-hidden"
                style={{ backgroundColor: technician.avatarColor || '#4f46e5' }}
              >
                {technician.avatarUrl ? (
                  <img src={technician.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  (technician.name || 'T').substring(0, 2).toUpperCase()
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                    {technician.name}
                  </h2>
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${currentStatusInfo.bg}`}>
                    <span className={`w-2 h-2 rounded-full ${currentStatusInfo.dot}`} />
                    {currentStatusInfo.label}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800/50">
                    {technician.specialty}
                  </span>
                  
                  {technician.phone && (
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {technician.phone}
                    </span>
                  )}

                  {/* Security Status Badge */}
                  <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-zinc-700 text-[11px] text-slate-700 dark:text-zinc-300">
                    <ShieldCheck className="w-3 h-3 text-emerald-500" />
                    <span>Clave Protegida</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Actions Header */}
            <div className="flex flex-wrap items-center gap-2">
              {onFilterInMainView && (
                <button
                  onClick={() => {
                    onFilterInMainView(technician.id);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold border border-slate-200 dark:border-zinc-700 transition-colors cursor-pointer"
                  title="Filtrar vista principal por este técnico"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Ver en Panel</span>
                </button>
              )}

              {onOpenEditTechnicianProfile && (
                <button
                  onClick={() => {
                    onOpenEditTechnicianProfile(technician);
                    onClose();
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 text-xs font-medium border border-slate-200 dark:border-zinc-700 transition-colors cursor-pointer"
                  title="Editar perfil del técnico"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              )}

              <button
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Horario Laboral Automático del Técnico */}
          {(() => {
            const scheduleKey =
              resolveTechnicianScheduleKey(technician.id) || resolveTechnicianScheduleKey(technician.name);
            const scheduleInfo = scheduleKey ? getTechnicianWeeklyScheduleSummary(scheduleKey) : null;
            const defaultWorkshopHours = getWorkHoursLabel();

            return (
              <div className="mt-4 p-3.5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/90 dark:border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 mt-0.5">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        Horario Laboral (Esta Semana)
                      </span>
                      {scheduleInfo?.isRotatingPair && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-[10px] font-bold">
                          <RefreshCw className="w-2.5 h-2.5" />
                          Rotación Semanal
                        </span>
                      )}
                    </div>

                    {scheduleInfo ? (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 text-slate-900 dark:text-white border border-indigo-200 dark:border-indigo-700/70">
                          {scheduleInfo.weekdayDaysPrefix}: {scheduleInfo.weekdayLabel}
                        </span>
                        {scheduleInfo.fridayLabel && (
                          <span className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
                            {scheduleInfo.fridayLabel}
                          </span>
                        )}
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-lg border ${
                            scheduleInfo.worksThisSaturday
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
                          }`}
                        >
                          {scheduleInfo.thisSaturdayLabel}
                        </span>
                        {!scheduleInfo.thisSaturdayLabel.includes('Dom') && (
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Dom: Libre
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="text-xs font-mono font-black px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 text-slate-900 dark:text-white border border-indigo-200 dark:border-indigo-700/70">
                          Estándar Taller: {defaultWorkshopHours}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {(scheduleInfo || techOvertime.entries.length > 0) && (
                  <div className="flex flex-col sm:items-end gap-1 text-[11px] shrink-0 pl-10 sm:pl-0">
                    {scheduleInfo && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold border ${
                          scheduleInfo.worksToday
                            ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                            : 'bg-slate-200/70 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-300 dark:border-zinc-700'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>Hoy: {scheduleInfo.todayLabel}</span>
                      </span>
                    )}
                    {scheduleInfo?.nextWeekLabel && (
                      <span className="text-[10.5px] font-medium text-indigo-800/85 dark:text-indigo-200/85 flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span>{scheduleInfo.nextWeekLabel}</span>
                      </span>
                    )}
                    {techOvertime.entries.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-mono font-black bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-[10.5px]">
                        <Moon className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span>
                          Horas Extras: {techOvertime.totalOvertimeFormatted} ({techOvertime.totalOvertimeDecimalHours.toFixed(2)}h • {techOvertime.entries.length})
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Quick Metrics Bar (Interactive Filter Buttons) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            {/* 1. Tareas Completadas HOY */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('hoy');
                setActiveStatusFilter('all');
              }}
              aria-pressed={activeTab === 'hoy'}
              title="Ver órdenes completadas hoy por este técnico"
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                activeTab === 'hoy'
                  ? 'bg-emerald-500/15 dark:bg-emerald-950/45 border-emerald-500 text-emerald-950 dark:text-emerald-100 ring-2 ring-emerald-500/40 shadow-sm'
                  : completedTodayTasks.length > 0
                  ? 'bg-emerald-500/10 dark:bg-emerald-950/30 border-emerald-500/40 text-emerald-950 dark:text-emerald-100 hover:border-emerald-500 hover:bg-emerald-500/15'
                  : 'bg-white dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700/60 text-slate-700 dark:text-zinc-300 hover:border-emerald-400 dark:hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-emerald-500" />
                  Hechas Hoy
                </span>
                <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                  {completedTodayTasks.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {completedTodayTasks.length === 1 ? '1 orden finalizada hoy' : `${completedTodayTasks.length} órdenes finalizadas hoy`}
              </p>
            </button>

            {/* 2. En Proceso */}
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'activas' && activeStatusFilter === 'en_proceso') {
                  setActiveStatusFilter('all');
                } else {
                  setActiveTab('activas');
                  setActiveStatusFilter('en_proceso');
                }
              }}
              aria-pressed={activeTab === 'activas' && activeStatusFilter === 'en_proceso'}
              title="Filtrar y ver órdenes En Proceso de este técnico"
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                activeTab === 'activas' && activeStatusFilter === 'en_proceso'
                  ? 'bg-cyan-500/15 dark:bg-cyan-950/45 border-cyan-500 ring-2 ring-cyan-500/40 shadow-sm'
                  : 'bg-white dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700/60 hover:border-cyan-400 dark:hover:border-cyan-500/60 hover:bg-cyan-50/40 dark:hover:bg-cyan-950/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-500 animate-pulse" />
                  En Proceso
                </span>
                <span className="text-xl font-black text-cyan-600 dark:text-cyan-400">
                  {inProgressTasks.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Laborando activamente
              </p>
            </button>

            {/* 3. Pendientes en cola */}
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'activas' && activeStatusFilter === 'pendiente') {
                  setActiveStatusFilter('all');
                } else {
                  setActiveTab('activas');
                  setActiveStatusFilter('pendiente');
                }
              }}
              aria-pressed={activeTab === 'activas' && activeStatusFilter === 'pendiente'}
              title="Filtrar y ver órdenes Pendientes en cola de este técnico"
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                activeTab === 'activas' && activeStatusFilter === 'pendiente'
                  ? 'bg-amber-500/15 dark:bg-amber-950/45 border-amber-500 ring-2 ring-amber-500/40 shadow-sm'
                  : 'bg-white dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700/60 hover:border-amber-400 dark:hover:border-amber-500/60 hover:bg-amber-50/40 dark:hover:bg-amber-950/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  Pendientes
                </span>
                <span className="text-xl font-black text-amber-600 dark:text-amber-400">
                  {pendingTasks.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                En cola de espera
              </p>
            </button>

            {/* 4. Total Histórico */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('todas');
                setStatusFilter('all');
                setSearchQuery('');
                setActiveStatusFilter('all');
              }}
              aria-pressed={activeTab === 'todas' && statusFilter === 'all'}
              title="Ver todas las órdenes asignadas a este técnico"
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] ${
                activeTab === 'todas' && statusFilter === 'all'
                  ? 'bg-indigo-500/15 dark:bg-indigo-950/45 border-indigo-500 ring-2 ring-indigo-500/40 shadow-sm'
                  : 'bg-white dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700/60 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-indigo-500" />
                  Total Asignadas
                </span>
                <span className="text-xl font-black text-slate-900 dark:text-white">
                  {techTasks.length}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {activeTasks.length} activas • {allCompletedTasks.length} completadas
              </p>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="px-5 sm:px-6 pt-3 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between bg-slate-50/50 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setActiveTab('hoy');
                setActiveStatusFilter('all');
              }}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'hoy'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <Trophy className="w-4 h-4 text-emerald-500" />
              <span>🏆 Hechas Hoy ({completedTodayTasks.length})</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('activas');
                setActiveStatusFilter('all');
              }}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'activas'
                  ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <Activity className="w-4 h-4 text-cyan-500" />
              <span>⚡ Tareas Activas ({activeTasks.length})</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('todas');
                setActiveStatusFilter('all');
              }}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'todas'
                  ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
            >
              <Layers className="w-4 h-4 text-indigo-500" />
              <span>📜 Todas ({techTasks.length})</span>
            </button>
          </div>

          <button
            onClick={onOpenCreateTaskModal}
            className="flex items-center gap-1.5 px-3 py-1.5 mb-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Asignar Tarea</span>
          </button>
        </div>

        {/* Tab Content Container */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          
          {/* TAB 1: HECHAS HOY (ESTE DÍA) */}
          {activeTab === 'hoy' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/20 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-800/40">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Reporte de Labores Finalizadas Hoy por {technician.name}
                  </span>
                </div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shadow-xs">
                  {completedTodayTasks.length} {completedTodayTasks.length === 1 ? 'completada' : 'completadas'}
                </span>
              </div>

              {completedTodayTasks.length === 0 ? (
                <div className="p-10 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-zinc-700">
                  <Trophy className="w-10 h-10 text-slate-300 dark:text-zinc-600 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-700 dark:text-zinc-300">
                    Aún no hay tareas completadas registradas hoy
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
                    Cuando el técnico marque una orden como <strong>Completada</strong> durante este día, aparecerá automáticamente aquí con su placa, hora de entrega y notas de bitácora.
                  </p>
                  {activeTasks.length > 0 && (
                    <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                      <span>Tiene {activeTasks.length} órdenes en curso actualmente</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {completedTodayTasks.map((task) => {
                    const plateStyle = getPlatePriorityStyle(task.priority);
                    const priorityInfo = getPriorityInfo(task.priority);
                    const completionTime = getTaskCompletionTime(task);
                    const isExpanded = expandedLogTaskId === task.id;

                    return (
                      <div
                        key={task.id}
                        className="bg-white dark:bg-zinc-800/70 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/50 shadow-xs space-y-3 hover:border-emerald-400 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          {/* Plate & Title */}
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className={`inline-flex items-start gap-1.5 px-2 py-1 rounded-lg border font-mono font-black text-xs shadow-2xs tracking-wide shrink-0 max-w-[130px] sm:max-w-[150px] whitespace-normal break-words leading-tight ${plateStyle?.badgeBg || 'bg-slate-100'}`}>
                              <Car className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                              <span className="break-words whitespace-normal leading-tight">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <h3
                                onClick={onViewTaskDetail ? () => onViewTaskDetail(task) : undefined}
                                className={`text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug break-words whitespace-normal ${
                                  onViewTaskDetail ? 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors' : ''
                                }`}
                                title={onViewTaskDetail ? 'Ver todos los detalles de la tarea' : undefined}
                              >
                                {task.title}
                              </h3>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                <span className="font-semibold">{task.category}</span>
                                <span>•</span>
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                  Terminada a las {completionTime}
                                </span>
                                {(() => {
                                  const isMultiTech = getTaskAssignedTechIds(task).length > 1;
                                  const indSecs = getTaskTechnicianActiveWorkSeconds(task, technician.id, technician.name);
                                  const globalSecs = getTaskTotalProcessSeconds(task);
                                  const indDoneIso = getTaskTechnicianCompletedIso(task, technician.id, technician.name);
                                  if (!isMultiTech) {
                                    return (
                                      <>
                                        <span>•</span>
                                        <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-zinc-300">
                                          Tiempo: {formatSecondsToTime(indSecs)}
                                        </span>
                                      </>
                                    );
                                  }
                                  return (
                                    <>
                                      <span>•</span>
                                      <span className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                                        Tiempo {technician.name}: {formatSecondsToTime(indSecs)}
                                        {indDoneIso ? ` (${formatTimeOnly(indDoneIso)})` : ''}
                                      </span>
                                      <span>•</span>
                                      <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                        Total global: {formatSecondsToTime(globalSecs)}
                                      </span>
                                    </>
                                  );
                                })()}
                                {(() => {
                                  const taskOt = getTaskOvertimeInfo(task, [technician]);
                                  if (!taskOt.hasOvertime) return null;
                                  return (
                                    <span
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-[10px] font-mono font-black"
                                      title={taskOt.overtimeReason}
                                    >
                                      <Moon className="w-3 h-3" />
                                      +{taskOt.overtimeFormatted} Extra
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex flex-wrap items-center gap-1.5 sm:justify-end shrink-0">
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${priorityInfo?.badgeBg || 'bg-slate-100'}`}>
                              {priorityInfo?.label || 'Prioridad'}
                            </span>

                            {onViewTaskDetail && (
                              <button
                                type="button"
                                onClick={() => onViewTaskDetail(task)}
                                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                                title="Ver todos los detalles de la tarea"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Ver Detalles</span>
                              </button>
                            )}
                            
                            <span
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700 text-[11px] font-bold"
                              title="Orden cerrada • Solo lectura"
                            >
                              <Lock className="w-3 h-3 text-emerald-500" />
                              <span>Solo Lectura</span>
                            </span>

                            <button
                              type="button"
                              onClick={() => setExpandedLogTaskId(isExpanded ? null : task.id)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-700/60 hover:bg-slate-200 text-slate-600 dark:text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                              <span>Bitácora ({task.logs?.length || 0})</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>

                        {task.description && (
                          <p className="text-xs text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-zinc-800">
                            {task.description}
                          </p>
                        )}

                        {/* Logs Accordion */}
                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-700/60 space-y-2">
                            <div className="max-h-36 overflow-y-auto space-y-1.5">
                              {(task.logs || []).length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No hay notas registradas.</p>
                              ) : (
                                task.logs.map((log) => (
                                  <div key={log.id} className="text-xs p-2 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                      <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.author}</span>
                                      <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <p className="text-slate-700 dark:text-zinc-300">{log.message}</p>
                                  </div>
                                ))
                              )}
                            </div>

                            {/* Closed Order Read-Only Notice */}
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-900/80 border border-slate-200 dark:border-zinc-700 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span>Orden cerrada • Solo lectura (Nadie puede agregar notas ni modificar)</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TAREAS ACTIVAS (EN PROCESO Y PENDIENTES) */}
          {activeTab === 'activas' && (
            <div className="space-y-4">
              <div
                className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border ${
                  activeStatusFilter === 'pendiente'
                    ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40'
                    : 'bg-sky-50 dark:bg-cyan-950/20 border-sky-200 dark:border-cyan-800/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Activity
                    className={`w-4 h-4 ${
                      activeStatusFilter === 'pendiente'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-cyan-600 dark:text-cyan-400'
                    }`}
                  />
                  <span
                    className={`text-xs font-bold ${
                      activeStatusFilter === 'pendiente'
                        ? 'text-amber-900 dark:text-amber-200'
                        : 'text-sky-900 dark:text-cyan-200'
                    }`}
                  >
                    {activeStatusFilter === 'en_proceso'
                      ? `Órdenes En Proceso de ${technician.name}`
                      : activeStatusFilter === 'pendiente'
                      ? `Órdenes Pendientes en Cola de ${technician.name}`
                      : `Órdenes Actualmente Asignadas a ${technician.name}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {activeStatusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setActiveStatusFilter('all')}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Ver todas las activas ({activeTasks.length})
                    </button>
                  )}
                  <span
                    className={`text-xs font-bold px-2.5 py-0.5 rounded-full text-white shadow-xs ${
                      activeStatusFilter === 'pendiente' ? 'bg-amber-500' : 'bg-cyan-600'
                    }`}
                  >
                    {displayedActiveTasks.length}{' '}
                    {activeStatusFilter === 'en_proceso'
                      ? 'en proceso'
                      : activeStatusFilter === 'pendiente'
                      ? 'pendientes'
                      : 'activas'}
                  </span>
                </div>
              </div>

              {displayedActiveTasks.length === 0 ? (
                <div className="p-10 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-zinc-700">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-700 dark:text-zinc-300">
                    {activeStatusFilter === 'en_proceso'
                      ? 'No tiene órdenes en proceso actualmente'
                      : activeStatusFilter === 'pendiente'
                      ? 'No tiene órdenes pendientes en cola'
                      : '¡El técnico está al día! No tiene tareas activas pendientes'}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
                    {activeStatusFilter !== 'all' && activeTasks.length > 0
                      ? `Tiene ${activeTasks.length} ${activeTasks.length === 1 ? 'otra orden activa' : 'otras órdenes activas'} en otro estado.`
                      : 'Puedes asignarle una nueva orden de trabajo con el botón superior.'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    {activeStatusFilter !== 'all' && activeTasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveStatusFilter('all')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-200 dark:bg-zinc-700 hover:bg-slate-300 dark:hover:bg-zinc-600 text-slate-800 dark:text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        <span>Mostrar todas las activas ({activeTasks.length})</span>
                      </button>
                    )}
                    <button
                      onClick={onOpenCreateTaskModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>Asignar Nueva Tarea a {technician.name}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedActiveTasks.map((task) => {
                    const plateStyle = getPlatePriorityStyle(task.priority);
                    const statusInfo = getStatusInfo(task.status);
                    const priorityInfo = getPriorityInfo(task.priority);
                    const overdue = isOverdue(task.endDate, task.status, task);
                    const isMultiTech = getTaskAssignedTechIds(task).length > 1;
                    const isSubTaskDone = (task.completedTechIds || []).includes(technician.id);
                    const indActiveTime = formatSecondsToTime(
                      getTaskTechnicianActiveWorkSeconds(task, technician.id, technician.name)
                    );
                    const elapsedTime = formatSecondsToTime(getTaskTotalProcessSeconds(task));
                    const isExpanded = expandedLogTaskId === task.id;

                    return (
                      <div
                        key={task.id}
                        className={`bg-white dark:bg-zinc-800/70 p-4 rounded-2xl border shadow-xs space-y-3 transition-all ${
                          task.priority === 'urgente'
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : task.status === 'en_proceso'
                            ? 'border-cyan-400 dark:border-cyan-500/50'
                            : 'border-slate-200 dark:border-zinc-700'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          {/* Plate & Title */}
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className={`inline-flex items-start gap-1.5 px-2 py-1 rounded-lg border font-mono font-black text-xs shadow-2xs tracking-wide shrink-0 max-w-[130px] sm:max-w-[150px] whitespace-normal break-words leading-tight ${plateStyle?.badgeBg || 'bg-slate-100'}`}>
                              <Car className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                              <span className="break-words whitespace-normal leading-tight">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h3
                                  onClick={onViewTaskDetail ? () => onViewTaskDetail(task) : undefined}
                                  className={`text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug break-words whitespace-normal ${
                                    onViewTaskDetail ? 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors' : ''
                                  }`}
                                  title={onViewTaskDetail ? 'Ver todos los detalles de la tarea' : undefined}
                                >
                                  {task.title}
                                </h3>
                                {task.priority === 'urgente' && (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-red-600 text-white animate-pulse shrink-0">
                                    🔥 Urgente
                                  </span>
                                )}
                              </div>
                              
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                <span className="font-semibold">{task.category}</span>
                                <span>•</span>
                                {isMultiTech ? (
                                  <>
                                    <span
                                      className={`flex items-center gap-1 font-mono tabular-nums font-bold ${
                                        isSubTaskDone
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-indigo-600 dark:text-indigo-400'
                                      }`}
                                    >
                                      <Clock className="w-3 h-3 shrink-0" />
                                      Su tiempo: {indActiveTime}
                                      {isSubTaskDone ? ' (Sub-tarea lista)' : ''}
                                    </span>
                                    <span>•</span>
                                    <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                      Total global: {elapsedTime}
                                    </span>
                                  </>
                                ) : (
                                  <span className="flex items-center gap-1 font-mono tabular-nums">
                                    <Clock className="w-3 h-3 text-cyan-500 shrink-0" />
                                    Transcurrido: {elapsedTime}
                                  </span>
                                )}
                                {overdue && (
                                  <span className="text-rose-500 font-bold flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    Fuera de Plazo
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Status & Priority Badges + Quick State Changers */}
                          <div className="flex flex-wrap items-center gap-1.5 sm:justify-end shrink-0 sm:max-w-[48%]">
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${statusInfo?.badgeBg || 'bg-slate-100'}`}>
                              {statusInfo?.label || 'Estado'}
                            </span>

                            {/* Quick Status Buttons */}
                            {task.status !== 'pendiente' && (
                              <button
                                type="button"
                                onClick={() => onUpdateTaskStatus(task.id, 'pendiente')}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition-colors cursor-pointer"
                                title="Marcar como Pendiente"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Pendiente</span>
                              </button>
                            )}

                            {task.status !== 'en_proceso' && (
                              <button
                                type="button"
                                onClick={() => onUpdateTaskStatus(task.id, 'en_proceso')}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                                title={task.status === 'pausado' ? 'Reanudar trabajo' : 'Iniciar trabajo'}
                              >
                                <Play className="w-3 h-3 fill-current" />
                                <span>{task.status === 'pausado' ? 'Reanudar' : 'Iniciar'}</span>
                              </button>
                            )}

                            {task.status !== 'completado' && task.status !== 'pausado' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (onRequestPause) {
                                    onRequestPause(task);
                                  } else {
                                    onUpdateTaskStatus(task.id, 'pausado');
                                  }
                                }}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-xs font-bold transition-colors cursor-pointer"
                                title="Pausar orden de trabajo"
                              >
                                <Pause className="w-3 h-3 fill-current" />
                                <span>Pausar</span>
                              </button>
                            )}

                            {task.status !== 'completado' && (() => {
                              const modalCollab = getTaskCollaborationStatus(task, [], technician.id, 'admin');
                              const isTechDone = (task.completedTechIds || []).includes(technician.id);
                              if (!modalCollab.isMultiTech) return null;
                              return isTechDone ? (
                                onReopenSubTask ? (
                                  <button
                                    type="button"
                                    onClick={() => onReopenSubTask(task.id, technician.id)}
                                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors cursor-pointer"
                                    title={`Reabrir sub-tarea de ${technician.name}`}
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Reabrir Sub-tarea</span>
                                  </button>
                                ) : null
                              ) : onCompleteSubTask ? (
                                <button
                                  type="button"
                                  onClick={() => onCompleteSubTask(task.id, technician.id)}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                                  title={`Completar sub-tarea individual de ${technician.name}`}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Completar Sub-tarea</span>
                                </button>
                              ) : null;
                            })()}

                            {task.status !== 'completado' && (
                              <button
                                type="button"
                                onClick={() => onUpdateTaskStatus(task.id, 'completado')}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                                title="Marcar orden como finalizada"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Completar</span>
                              </button>
                            )}

                            {onViewTaskDetail && (
                              <button
                                type="button"
                                onClick={() => onViewTaskDetail(task)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                                title="Ver todos los detalles de la tarea"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Ver Detalles</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => onOpenEditTaskModal(task)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                              title="Editar orden completa"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={() => setExpandedLogTaskId(isExpanded ? null : task.id)}
                              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-zinc-700/60 hover:bg-slate-200 text-slate-600 dark:text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                              <span>({task.logs?.length || 0})</span>
                              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>

                        {task.description && (
                          <p className="text-xs text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-zinc-800">
                            {task.description}
                          </p>
                        )}

                        {/* Logs Accordion */}
                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-700/60 space-y-2">
                            <div className="max-h-36 overflow-y-auto space-y-1.5">
                              {(task.logs || []).length === 0 ? (
                                <p className="text-xs text-slate-400 italic">No hay notas registradas aún.</p>
                              ) : (
                                task.logs.map((log) => (
                                  <div key={log.id} className="text-xs p-2 rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800">
                                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                                      <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.author}</span>
                                      <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    </div>
                                    <p className="text-slate-700 dark:text-zinc-300">{log.message}</p>
                                  </div>
                                ))
                              )}
                            </div>

                            {/* Add Log Form */}
                            <div className="flex items-center gap-1.5 pt-1">
                              <input
                                type="text"
                                placeholder="Escribir nota o avance..."
                                value={logInputText}
                                onChange={(e) => setLogInputText(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleAddLogSubmit(task.id)}
                                className="flex-1 bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                              />
                              <button
                                onClick={() => handleAddLogSubmit(task.id)}
                                className="p-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: TODAS LAS TAREAS / HISTORIAL */}
          {activeTab === 'todas' && (
            <div className="space-y-4">
              {/* Search & Status Filter */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar en historial..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
                  <button
                    onClick={() => setStatusFilter('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      statusFilter === 'all'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    Todos ({techTasks.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('en_proceso')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      statusFilter === 'en_proceso'
                        ? 'bg-cyan-600 text-white'
                        : 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300'
                    }`}
                  >
                    En Proceso ({inProgressTasks.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('pendiente')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      statusFilter === 'pendiente'
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    Pendientes ({pendingTasks.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('completado')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      statusFilter === 'completado'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    Completadas ({allCompletedTasks.length})
                  </button>
                </div>
              </div>

              {filteredAllTasks.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-2xl border border-slate-200 dark:border-zinc-700">
                  <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                    No se encontraron tareas con los filtros seleccionados.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAllTasks.map((task) => {
                    const plateStyle = getPlatePriorityStyle(task.priority);
                    const statusInfo = getStatusInfo(task.status);
                    const priorityInfo = getPriorityInfo(task.priority);
                    const isMultiTech = getTaskAssignedTechIds(task).length > 1;
                    const indActiveStr = formatSecondsToTime(
                      getTaskTechnicianActiveWorkSeconds(task, technician.id, technician.name)
                    );
                    const globalTotalStr = formatSecondsToTime(getTaskTotalProcessSeconds(task));

                    return (
                      <div
                        key={task.id}
                        className="bg-white dark:bg-zinc-800/60 p-3 rounded-xl border border-slate-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:border-slate-300 transition-all"
                      >
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <div className={`inline-flex items-start gap-1 px-2 py-0.5 rounded-lg border font-mono font-black text-[11px] shadow-2xs tracking-wide shrink-0 max-w-[115px] sm:max-w-[135px] whitespace-normal break-words leading-tight ${plateStyle?.badgeBg || 'bg-slate-100'}`}>
                            <Car className={`w-3 h-3 shrink-0 mt-0.5 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                            <span className="break-words whitespace-normal leading-tight">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <h4
                              onClick={onViewTaskDetail ? () => onViewTaskDetail(task) : undefined}
                              className={`text-xs font-bold text-slate-800 dark:text-zinc-200 leading-snug break-words whitespace-normal ${
                                onViewTaskDetail ? 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors' : ''
                              }`}
                              title={onViewTaskDetail ? 'Ver todos los detalles de la tarea' : undefined}
                            >
                              {task.title}
                            </h4>
                            <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              <span>{task.category}</span>
                              <span>•</span>
                              <span>{formatDateShort(task.startDate || task.createdAt)}</span>
                              <span>•</span>
                              {isMultiTech ? (
                                <>
                                  <span className="font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                                    Su tiempo: {indActiveStr}
                                  </span>
                                  <span>•</span>
                                  <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                    Global: {globalTotalStr}
                                  </span>
                                </>
                              ) : (
                                <span className="font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                                  Tiempo: {indActiveStr}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0 sm:justify-end">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${statusInfo?.badgeBg || 'bg-slate-100'}`}>
                            {statusInfo?.label || 'Estado'}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${priorityInfo?.badgeBg || 'bg-slate-100'}`}>
                            {priorityInfo?.label || 'Prioridad'}
                          </span>
                          {onViewTaskDetail && (
                            <button
                              type="button"
                              onClick={() => onViewTaskDetail(task)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                              title="Ver todos los detalles de la tarea"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Ver Detalles</span>
                            </button>
                          )}
                          {isTaskCompleted(task.status) ? (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700 text-[10px] font-bold"
                              title="Orden cerrada • Solo lectura"
                            >
                              <Lock className="w-3 h-3 text-emerald-500" />
                              <span>Solo Lectura</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onOpenEditTaskModal(task)}
                              className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-zinc-700 cursor-pointer"
                              title="Editar orden"
                            >
                              <Edit className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-zinc-900 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Sincronización en vivo de labores de {technician.name}</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-bold transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>

      </div>
    </div>
  );
};
