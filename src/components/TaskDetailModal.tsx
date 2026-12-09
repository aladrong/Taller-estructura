import React, { useState, useEffect, useMemo } from 'react';
import { Task, Technician, TaskStatus, TaskPriority, UserRole } from '../types';
import {
  formatFullDateTime,
  formatDateShort,
  formatTimeOnly,
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  getTaskAssignedTechs,
  getTaskAssignedNames,
  getTaskActiveWorkSeconds,
  getTaskTotalProcessSeconds,
  getTaskPauseInfo,
  getTaskPauseSessions,
  getTaskSlaTiming,
  getTaskCreationIso,
  getTaskStartedIso,
  getTaskCompletedIso,
  isTaskCompleted,
  formatSecondsToTime,
  getTaskCollaborationStatus,
  isOffHoursPause,
  OFF_HOURS_PAUSE_CATEGORY,
  getWorkHoursLabel,
  getEffectiveTaskWorkSchedule,
  isOutsideWorkHours,
  getOffHoursDefaultReason,
  getTaskOvertimeInfo,
  getTaskTeamTimeBreakdown,
  WORK_SCHEDULE_CHANGED_EVENT
} from '../utils/formatters';
import {
  X,
  Car,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Play,
  Pause,
  Timer,
  User,
  Users,
  Shield,
  Package,
  MessageSquare,
  Edit,
  Send,
  MessageCircle,
  Activity,
  Trophy,
  Tag,
  Hash,
  FileText,
  Info,
  MapPin,
  Check,
  AlertCircle,
  Search,
  History,
  RotateCcw,
  Lock,
  Moon,
  Eye
} from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';

interface TaskDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  technicians: Technician[];
  currentRole?: UserRole;
  currentUserId?: string;
  currentUserName?: string;
  isDirectWhatsAppOrder?: boolean;
  onOpenEditTaskModal?: (task: Task) => void;
  onManageTaskParts?: (task: Task) => void;
  onNotifyWhatsApp?: (task: Task) => void;
  onUpdateTaskStatus?: (taskId: string, newStatus: TaskStatus) => void;
  onRequestPause?: (task: Task, defaultReason?: string, defaultCategory?: string) => void;
  onCompleteSubTask?: (taskId: string, techId?: string) => void;
  onReopenSubTask?: (taskId: string, techId?: string) => void;
  onAddLog?: (taskId: string, author: string, message: string) => void;
  onViewPlateHistory?: (plate: string) => void;
  plateHistoryCount?: number;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  isOpen,
  onClose,
  task,
  technicians,
  currentRole = 'admin' as UserRole,
  currentUserId,
  currentUserName,
  isDirectWhatsAppOrder = false,
  onOpenEditTaskModal,
  onManageTaskParts,
  onNotifyWhatsApp,
  onUpdateTaskStatus,
  onRequestPause,
  onCompleteSubTask,
  onReopenSubTask,
  onAddLog,
  onViewPlateHistory,
  plateHistoryCount
}) => {
  const [newLogInput, setNewLogInput] = useState('');
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'info' | 'parts' | 'pauses' | 'logs'>('info');
  const [, setTimeTick] = useState(0);

  // Live refresh every 30s while modal is open on an active order, plus immediate refresh on schedule change
  useEffect(() => {
    if (!isOpen) return;
    const onScheduleChange = () => setTimeTick((n) => n + 1);
    window.addEventListener(WORK_SCHEDULE_CHANGED_EVENT, onScheduleChange);
    const interval =
      task && !isTaskCompleted(task.status)
        ? setInterval(() => setTimeTick((n) => n + 1), 30000)
        : null;
    return () => {
      window.removeEventListener(WORK_SCHEDULE_CHANGED_EVENT, onScheduleChange);
      if (interval) clearInterval(interval);
    };
  }, [isOpen, task?.id, task?.status]);

  // Reset search query when switching tasks or closing modal
  useEffect(() => {
    setLogSearchQuery('');
  }, [isOpen, task?.id]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const normalizeSearchText = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  const allLogs = task?.logs || [];

  const filteredLogs = useMemo(() => {
    const query = normalizeSearchText(logSearchQuery.trim());
    if (!query) return allLogs;
    return allLogs.filter((log) => {
      const author = normalizeSearchText(log.author || 'Técnico');
      const message = normalizeSearchText(log.message || '');
      const formattedDate = normalizeSearchText(
        log.timestamp ? formatFullDateTime(log.timestamp) : ''
      );
      return (
        author.includes(query) ||
        message.includes(query) ||
        formattedDate.includes(query)
      );
    });
  }, [allLogs, logSearchQuery]);

  const renderHighlightedText = (text: string, query: string): React.ReactNode => {
    const trimmed = query.trim();
    if (!trimmed) return text;
    const normQuery = normalizeSearchText(trimmed);
    if (!normQuery) return text;

    let normStr = '';
    const normToOrigIndex: number[] = [];
    for (let i = 0; i < text.length; i++) {
      const normChar = normalizeSearchText(text[i]);
      for (let j = 0; j < normChar.length; j++) {
        normStr += normChar[j];
        normToOrigIndex.push(i);
      }
    }

    if (normStr.indexOf(normQuery) === -1) return text;

    const nodes: React.ReactNode[] = [];
    let cursorNorm = 0;
    let cursorOrig = 0;
    let keyIdx = 0;

    while (cursorNorm < normStr.length) {
      const found = normStr.indexOf(normQuery, cursorNorm);
      if (found === -1) {
        nodes.push(text.slice(cursorOrig));
        break;
      }
      const origStart = normToOrigIndex[found];
      const endNorm = found + normQuery.length - 1;
      const origEnd = (normToOrigIndex[endNorm] ?? origStart) + 1;

      if (origStart > cursorOrig) {
        nodes.push(text.slice(cursorOrig, origStart));
      }
      nodes.push(
        <mark
          key={keyIdx++}
          className="bg-amber-200/90 dark:bg-amber-500/35 text-slate-900 dark:text-amber-100 rounded px-0.5 font-semibold"
        >
          {text.slice(origStart, origEnd)}
        </mark>
      );
      cursorOrig = origEnd;
      cursorNorm = found + normQuery.length;
    }

    return nodes;
  };

  if (!isOpen || !task) return null;

  const plateStyle = getPlatePriorityStyle(task.priority);
  const statusInfo = getStatusInfo(task.status);
  const priorityInfo = getPriorityInfo(task.priority);
  const sla = getTaskSlaTiming(task);
  const assignedTechs = getTaskAssignedTechs(task, technicians);
  const assignedNames = getTaskAssignedNames(task, technicians);
  const activeWorkSecs = getTaskActiveWorkSeconds(task);
  const totalProcessSecs = getTaskTotalProcessSeconds(task);
  const pauseInfo = getTaskPauseInfo(task);
  const effectiveSchedule = getEffectiveTaskWorkSchedule(task);
  const isOutsideTaskScheduleNow =
    !isTaskCompleted(task.status) &&
    !effectiveSchedule.includeOffHours &&
    isOutsideWorkHours(new Date(), effectiveSchedule);
  const pauseSessions = getTaskPauseSessions(task);
  const createdIso = getTaskCreationIso(task);
  const startedIso = getTaskStartedIso(task);
  const completedIso = getTaskCompletedIso(task);
  const isAdminOrCoord = currentRole === 'admin' || currentRole === 'coordinador';
  const canViewOvertime = isAdminOrCoord;
  const overtimeInfo = canViewOvertime ? getTaskOvertimeInfo(task, technicians) : null;
  const collaboration = getTaskCollaborationStatus(
    task,
    technicians,
    currentUserId || (isAdminOrCoord ? 'admin' : ''),
    currentRole
  );
  const teamTimeBreakdown = getTaskTeamTimeBreakdown(task, technicians);

  const taskIdDisplay = task.id.length > 8 ? `#${task.id.slice(0, 8).toUpperCase()}` : `#${task.id.toUpperCase()}`;
  const isReadOnlyViewer = currentRole === 'visor';
  const isOrderClosed = isTaskCompleted(task.status);

  const handleAddLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOrderClosed || isReadOnlyViewer) return;
    if (!newLogInput.trim() || !onAddLog) return;
    const authorName =
      currentUserName ||
      (currentRole === 'admin' ? 'Administrador' : currentRole === 'coordinador' ? 'Coordinador' : 'Técnico');
    onAddLog(task.id, authorName, newLogInput.trim());
    setNewLogInput('');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-zinc-100 animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-title"
        onClick={(e) => e.stopPropagation()}
      >
        {isDirectWhatsAppOrder && (
          <div className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 text-white text-xs font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageCircle className="w-4 h-4 shrink-0 fill-white/25" />
              <span className="truncate">
                Orden abierta directo desde WhatsApp {currentUserName ? `— Perfil verificado: ${currentUserName}` : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-black shrink-0 transition-colors cursor-pointer"
            >
              Ver todas mis órdenes
            </button>
          </div>
        )}

        {/* =========================================================================
            HEADER: Identificación, Placa, Estado, Prioridad y Botón de Cerrar
           ========================================================================= */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* Placa distintiva */}
              <div
                className={`inline-flex items-center gap-1.5 font-mono font-black text-sm px-3 py-1 rounded-lg border-2 shadow-xs tracking-wider ${plateStyle?.badgeBg || 'bg-slate-100'}`}
              >
                <Car className={`w-4 h-4 shrink-0 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                <span>{task.licensePlate || 'SIN PLACA'}</span>
              </div>

              {task.licensePlate && onViewPlateHistory && (
                <button
                  type="button"
                  onClick={() => onViewPlateHistory(task.licensePlate!)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold transition-colors cursor-pointer"
                  title="Ver todas las órdenes históricas de esta placa"
                >
                  <History className="w-3.5 h-3.5" />
                  <span>
                    Historial de Placa
                    {plateHistoryCount && plateHistoryCount > 1 ? ` (${plateHistoryCount})` : ''}
                  </span>
                </button>
              )}

              {/* ID de la Orden */}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-200/80 dark:bg-zinc-800 font-mono text-xs font-bold text-slate-700 dark:text-zinc-300">
                <Hash className="w-3 h-3 text-slate-400" />
                <span>{taskIdDisplay}</span>
              </span>

              {/* Estado */}
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black shadow-2xs border ${
                  task.status === 'pendiente'
                    ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40'
                    : task.status === 'en_proceso'
                    ? 'bg-cyan-100 text-cyan-900 border-cyan-300 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40'
                    : task.status === 'pausado'
                    ? 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-500/20 dark:text-orange-300 dark:border-orange-500/40'
                    : 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                }`}
              >
                {task.status === 'pendiente' && <Clock className="w-3.5 h-3.5" />}
                {task.status === 'en_proceso' && <Activity className="w-3.5 h-3.5 animate-pulse" />}
                {task.status === 'pausado' && <Pause className="w-3.5 h-3.5" />}
                {task.status === 'completado' && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{statusInfo.label}</span>
              </span>

              {/* Prioridad */}
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border ${priorityInfo.badgeBg}`}>
                <Tag className="w-3 h-3" />
                <span>{priorityInfo.label}</span>
              </span>

              {/* Categoría */}
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {task.category || 'Mantenimiento General'}
              </span>

              {/* Badge de Horas Extras si se cerró fuera de horario (Solo Admin) */}
              {canViewOvertime && overtimeInfo?.hasOvertime && (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35 text-xs font-black font-mono"
                  title={overtimeInfo.overtimeReason}
                >
                  <Moon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>+{overtimeInfo.overtimeFormatted} Horas Extras</span>
                </span>
              )}
            </div>

            {/* Título de la orden */}
            <h2 id="task-detail-title" className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight">
              {task.title}
            </h2>
          </div>

          {/* Botón cerrar */}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Cerrar ventana de detalles (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* =========================================================================
            KPI CARDS: Tiempos de Trabajo, Pausas, Proceso y SLA
           ========================================================================= */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 sm:p-5 bg-slate-100/50 dark:bg-zinc-800/30 border-b border-slate-200 dark:border-zinc-800">
          {/* Tiempo activo */}
          <div className="bg-white dark:bg-zinc-800/80 p-3 rounded-xl border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 text-xs font-semibold mb-1">
              <span>{teamTimeBreakdown.isMultiTech ? 'Trabajo Activo Global' : 'Trabajo Activo'}</span>
              <Timer className="w-3.5 h-3.5 text-cyan-500" />
            </div>
            <div className="text-base sm:text-lg font-mono tabular-nums font-black text-cyan-600 dark:text-cyan-400">
              {formatSecondsToTime(activeWorkSecs)}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {startedIso
                ? teamTimeBreakdown.isMultiTech
                  ? `Hasta cierre global • ${Math.round(activeWorkSecs / 60)} min`
                  : `${Math.round(activeWorkSecs / 60)} min efectivos (sin pausas)`
                : 'Sin iniciar en proceso'}
            </div>
          </div>

          {/* Tiempo en pausa */}
          <div className="bg-white dark:bg-zinc-800/80 p-3 rounded-xl border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 text-xs font-semibold mb-1">
              <span>Pausas Operativas</span>
              <Pause className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="text-base sm:text-lg font-mono font-black text-amber-600 dark:text-amber-400">
              {pauseInfo.formattedTime}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {pauseInfo.offHoursPauseSeconds > 0
                ? `🌙 +${pauseInfo.formattedOffHoursTime} fuera horario (no contado)`
                : `${pauseInfo.countablePauseCount} ${pauseInfo.countablePauseCount === 1 ? 'pausa registrada' : 'pausas registradas'}`}
            </div>
          </div>

          {/* Tiempo total de proceso */}
          <div className="bg-white dark:bg-zinc-800/80 p-3 rounded-xl border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 text-xs font-semibold mb-1">
              <span>{teamTimeBreakdown.isMultiTech ? 'Proceso Total Global' : 'Proceso Total'}</span>
              {pauseInfo.isOffHoursPaused || isOutsideTaskScheduleNow ? (
                <Moon className="w-3.5 h-3.5 text-indigo-500" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-indigo-500" />
              )}
            </div>
            <div className="text-base sm:text-lg font-mono tabular-nums font-black text-slate-800 dark:text-zinc-100">
              {formatSecondsToTime(totalProcessSecs)}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {canViewOvertime && overtimeInfo?.hasOvertime
                ? `⏱️ +${overtimeInfo.overtimeFormatted} horas extras (${overtimeInfo.overtimeDecimalHours.toFixed(2)}h)`
                : effectiveSchedule.includeOffHours
                ? 'Horario continuo 24h (autorizado)'
                : isOutsideTaskScheduleNow || pauseInfo.isOffHoursPaused
                ? `🌙 Fuera horario (${effectiveSchedule.label}) • Sin sumar`
                : `Solo horario: ${effectiveSchedule.label}`}
            </div>
          </div>

          {/* Cumplimiento SLA */}
          <div className="bg-white dark:bg-zinc-800/80 p-3 rounded-xl border border-slate-200/80 dark:border-zinc-700/60 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 text-xs font-semibold mb-1">
              <span>Puntualidad SLA</span>
              {sla.isOutOfTime ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              )}
            </div>
            <div
              className={`text-sm sm:text-base font-bold ${
                sla.isOutOfTime ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {sla.statusLabel}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5 truncate" title={sla.diffFormatted}>
              {sla.diffFormatted}
            </div>
          </div>
        </div>

        {/* =========================================================================
            NAVIGATION TABS
           ========================================================================= */}
        <div className="flex items-center gap-1 px-4 sm:px-5 pt-3 border-b border-slate-200 dark:border-zinc-800 overflow-x-auto text-xs font-bold">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('info');
            }}
            className={`pb-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'info'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Detalles y Equipo</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('parts');
            }}
            className={`pb-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'parts'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Piezas y Repuestos</span>
            {task.usedParts && task.usedParts.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-black">
                {task.usedParts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('pauses');
            }}
            className={`pb-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'pauses'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Registro de Pausas</span>
            {pauseSessions.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-[10px] font-black">
                {pauseSessions.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveTab('logs');
            }}
            className={`pb-2.5 px-3 border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'logs'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Notas y Comentarios</span>
            {task.logs && task.logs.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-[10px] font-black">
                {task.logs.length}
              </span>
            )}
          </button>
        </div>

        {/* =========================================================================
            TAB CONTENT: SCROLLABLE
           ========================================================================= */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: DETALLES Y EQUIPO */}
          {activeTab === 'info' && (
            <div className="space-y-6">
              {/* Descripción */}
              <div className="bg-slate-50 dark:bg-zinc-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-zinc-700/60">
                <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Descripción del Trabajo / Instrucciones</span>
                </h3>
                {task.description ? (
                  <p className="text-sm text-slate-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                    {task.description}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-zinc-500 italic">
                    Sin descripción detallada registrada para esta orden.
                  </p>
                )}
                {task.location && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-zinc-700/60 flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                    <span>Ubicación / Bahía: <strong>{task.location}</strong></span>
                  </div>
                )}
              </div>

              {/* Desglose dedicado para órdenes en equipo: Tiempo Individual vs Tiempo Total Global */}
              {teamTimeBreakdown.isMultiTech && (
                <div className="rounded-xl border border-indigo-200/90 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black text-indigo-800 dark:text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Timer className="w-4 h-4 text-indigo-500" />
                      <span>Tiempos en Equipo: Individual vs. Cierre Global</span>
                    </h3>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-white dark:bg-zinc-800 border border-indigo-200 dark:border-indigo-800/70 text-indigo-700 dark:text-indigo-300">
                      {collaboration.completedCount}/{collaboration.totalAssignedCount} sub-tareas finalizadas
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Apartado 1: Tiempo individual por técnico */}
                    <div className="bg-white dark:bg-zinc-900/80 rounded-xl border border-slate-200 dark:border-zinc-700/70 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
                        <span className="text-[11px] font-black uppercase tracking-wide text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-cyan-500" />
                          <span>Tiempo Individual por Técnico</span>
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                          Se detiene al terminar su parte
                        </span>
                      </div>

                      <div className="space-y-2">
                        {teamTimeBreakdown.items.map((item) => (
                          <div
                            key={item.techId}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-zinc-800/70 border border-slate-200/70 dark:border-zinc-700/60"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className="w-6 h-6 rounded-md flex items-center justify-center text-white font-black text-[10px] shrink-0"
                                style={{ backgroundColor: item.avatarColor || '#3b82f6' }}
                              >
                                {(item.techName || 'T').substring(0, 2).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-800 dark:text-zinc-100 truncate">
                                  {item.techName}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                                  {item.isCompleted
                                    ? item.completedAtIso
                                      ? `Finalizó su sub-tarea • ${formatTimeOnly(item.completedAtIso)}`
                                      : 'Sub-tarea finalizada'
                                    : task.status === 'pausado'
                                    ? 'En pausa'
                                    : task.status === 'en_proceso'
                                    ? 'Trabajando (reloj activo)'
                                    : 'Pendiente'}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`text-sm font-mono tabular-nums font-black ${
                                  item.isCompleted
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-cyan-600 dark:text-cyan-400'
                                }`}
                              >
                                {item.activeWorkFormatted}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-zinc-500 font-mono tabular-nums">
                                Proceso: {item.processFormatted}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-500 dark:text-zinc-400">
                          Suma de tiempos individuales:
                        </span>
                        <span className="font-mono tabular-nums font-black text-slate-800 dark:text-zinc-100">
                          {teamTimeBreakdown.sumIndividualActiveFormatted}
                        </span>
                      </div>
                    </div>

                    {/* Apartado 2: Tiempo Total Global (hasta cierre global) */}
                    <div className="bg-white dark:bg-zinc-900/80 rounded-xl border border-indigo-200 dark:border-indigo-800/60 p-3.5 flex flex-col justify-between space-y-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-2">
                          <span className="text-[11px] font-black uppercase tracking-wide text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Tiempo Total Global de la Orden</span>
                          </span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                              teamTimeBreakdown.isGloballyClosed
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                            }`}
                          >
                            {teamTimeBreakdown.isGloballyClosed ? 'Cerrada Globalmente' : 'Abierta'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/50">
                            <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">
                              Trabajo Activo Global
                            </div>
                            <div className="text-base font-mono tabular-nums font-black text-indigo-900 dark:text-white mt-0.5">
                              {teamTimeBreakdown.globalActiveFormatted}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                              Sin pausas operativas
                            </div>
                          </div>

                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/70 border border-slate-200/80 dark:border-zinc-700/60">
                            <div className="text-[10px] font-bold text-slate-600 dark:text-zinc-300 uppercase">
                              Proceso Total Global
                            </div>
                            <div className="text-base font-mono tabular-nums font-black text-slate-900 dark:text-white mt-0.5">
                              {teamTimeBreakdown.globalProcessFormatted}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                              Inicio a cierre global
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 text-[11px] text-slate-600 dark:text-zinc-300 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500 dark:text-zinc-400">Cierre global:</span>
                          <span className="font-bold text-slate-800 dark:text-zinc-100">
                            {teamTimeBreakdown.isGloballyClosed && teamTimeBreakdown.globalCompletedAtIso
                              ? formatFullDateTime(teamTimeBreakdown.globalCompletedAtIso)
                              : 'Aún en curso (sigue contando)'}
                          </span>
                        </div>
                        {task.closedByName && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-zinc-400">Cerrada por:</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-300">{task.closedByName}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Grid 2 Columnas: Técnicos Asignados y Cronología */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Técnicos Asignados */}
                <div className="bg-slate-50 dark:bg-zinc-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-zinc-700/60 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Técnicos Asignados ({assignedTechs.length})</span>
                      </span>
                      {collaboration.isMultiTech && (
                        <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full">
                          Colaborativa ({collaboration.completedCount}/{collaboration.totalAssignedCount})
                        </span>
                      )}
                    </h3>

                    {assignedTechs.length > 0 ? (
                      <div className="space-y-2">
                        {assignedTechs.map((tech) => {
                          const isTechDone = task.completedTechIds?.includes(tech.id);
                          const techTimeItem = teamTimeBreakdown.items.find((it) => it.techId === tech.id);
                          return (
                            <div
                              key={tech.id}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700/70"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-xs shrink-0 shadow-2xs"
                                  style={{ backgroundColor: tech.avatarColor || '#3b82f6' }}
                                >
                                  {(tech.name || 'T').substring(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800 dark:text-zinc-100 truncate">
                                    {tech.name}
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                                    {tech.specialty || 'Técnico General'} {tech.phone ? `• ${tech.phone}` : ''}
                                  </div>
                                  {teamTimeBreakdown.isMultiTech && techTimeItem && (
                                    <div className="text-[10px] font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
                                      Su tiempo: {techTimeItem.activeWorkFormatted}
                                      {techTimeItem.isCompleted && techTimeItem.completedAtIso
                                        ? ` (fin ${formatTimeOnly(techTimeItem.completedAtIso)})`
                                        : ''}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {isTechDone ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black">
                                    <Check className="w-3 h-3" />
                                    <span>Finalizado</span>
                                  </span>
                                ) : task.status === 'en_proceso' ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 text-[10px] font-bold">
                                    <Activity className="w-3 h-3" />
                                    <span>En curso</span>
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400">Asignado</span>
                                )}

                                {!isReadOnlyViewer &&
                                  collaboration.isMultiTech &&
                                  task.status !== 'completado' &&
                                  (isAdminOrCoord || tech.id === currentUserId) &&
                                  (onCompleteSubTask || onReopenSubTask) && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isTechDone
                                          ? onReopenSubTask?.(task.id, tech.id)
                                          : onCompleteSubTask?.(task.id, tech.id)
                                      }
                                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                                        isTechDone
                                          ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                          : 'bg-cyan-600 hover:bg-cyan-700 text-white'
                                      }`}
                                      title={
                                        isTechDone
                                          ? `Reabrir sub-tarea de ${tech.name}`
                                          : `Marcar sub-tarea de ${tech.name} como completada`
                                      }
                                    >
                                      {isTechDone ? 'Reabrir' : 'Completar Sub-tarea'}
                                    </button>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                        <span>⚠️ Esta orden no tiene ningún técnico asignado actualmente.</span>
                      </div>
                    )}
                  </div>

                  {task.closedByName && (
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-zinc-700/60 text-[11px] text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Cierre global realizado por: <strong>{task.closedByName}</strong></span>
                    </div>
                  )}
                </div>

                {/* Cronología y Fechas */}
                <div className="bg-slate-50 dark:bg-zinc-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-zinc-700/60">
                  <h3 className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Cronología y Tiempos de Registro</span>
                  </h3>

                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-zinc-700/50">
                      <span className="text-slate-500 dark:text-zinc-400">Fecha de Creación:</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        {createdIso ? formatFullDateTime(createdIso) : 'No registrada'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-zinc-700/50">
                      <span className="text-slate-500 dark:text-zinc-400">Inicio Programado:</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        {task.startDate ? formatFullDateTime(task.startDate) : 'No especificado'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-zinc-700/50">
                      <span className="text-slate-500 dark:text-zinc-400">Primer Inicio Real:</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-200">
                        {startedIso ? formatFullDateTime(startedIso) : 'Aún no iniciado'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-zinc-700/50">
                      <span className="text-slate-500 dark:text-zinc-400">Límite Estimado (SLA):</span>
                      <span className={`font-bold ${sla.isOutOfTime ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-zinc-200'}`}>
                        {task.endDate ? formatFullDateTime(task.endDate) : 'No especificado'}
                      </span>
                    </div>

                    <div
                      className={`flex items-center justify-between ${
                        !isReadOnlyViewer ? 'pb-2 border-b border-slate-200/70 dark:border-zinc-700/50' : ''
                      }`}
                    >
                      <span className="text-slate-500 dark:text-zinc-400">Finalización / Entrega:</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-200">
                        {completedIso
                          ? formatFullDateTime(completedIso)
                          : isTaskCompleted(task.status)
                          ? 'Completado'
                          : 'En proceso / Pendiente'}
                      </span>
                    </div>

                    {!isReadOnlyViewer && (
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-slate-500 dark:text-zinc-400">Horario Laboral Aplicado:</span>
                        <div className="text-right">
                          <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 block">
                            {effectiveSchedule.includeOffHours
                              ? 'Continuo 24h (incl. noche)'
                              : `${effectiveSchedule.label}${
                                  effectiveSchedule.isCustom
                                    ? ' (Manual)'
                                    : effectiveSchedule.isAutoTechSchedule
                                    ? ' (Auto)'
                                    : ''
                                }`}
                          </span>
                          {effectiveSchedule.isAutoTechSchedule && effectiveSchedule.saturdayNote && (
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 block mt-0.5">
                              {effectiveSchedule.saturdayNote}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {canViewOvertime && overtimeInfo?.hasOvertime && (
                      <div className="pt-2.5 mt-2 border-t border-amber-200 dark:border-amber-800/60">
                        <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-700/60 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <Moon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>Horas Extras Registradas</span>
                            </span>
                            <span className="font-mono text-xs font-black text-amber-700 dark:text-amber-300">
                              +{overtimeInfo.overtimeFormatted} ({overtimeInfo.overtimeDecimalHours.toFixed(2)}h)
                            </span>
                          </div>
                          <div className="space-y-1">
                            {overtimeInfo.entries.map((otEntry, otIdx) => (
                              <div
                                key={`${otEntry.techId}-${otIdx}`}
                                className="flex items-center justify-between gap-2 text-[10.5px] text-amber-900/90 dark:text-amber-200/90"
                              >
                                <span className="truncate">
                                  <strong>{otEntry.techName}</strong>: {otEntry.overtimeReason}
                                </span>
                                <span className="font-mono font-bold shrink-0">
                                  +{otEntry.overtimeFormatted}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PIEZAS Y REPUESTOS */}
          {activeTab === 'parts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Package className="w-4 h-4 text-amber-500" />
                    <span>Piezas y Repuestos Utilizados</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Refacciones, consumibles y materiales descontados de inventario para este servicio.
                  </p>
                </div>

                {!isReadOnlyViewer && !isOrderClosed && onManageTaskParts && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onManageTaskParts(task);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Gestionar / Agregar Repuestos</span>
                  </button>
                )}
              </div>

              {task.usedParts && task.usedParts.length > 0 ? (
                <div className="border border-slate-200 dark:border-zinc-700/80 rounded-xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-300 font-bold border-b border-slate-200 dark:border-zinc-700">
                      <tr>
                        <th className="py-2.5 px-3">Código / Origen</th>
                        <th className="py-2.5 px-3">Nombre / Descripción</th>
                        <th className="py-2.5 px-3 text-center">Cantidad</th>
                        <th className="py-2.5 px-3">Observaciones / Notas</th>
                        <th className="py-2.5 px-3">Registrado Por</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {task.usedParts.map((p, idx) => {
                        const isExternal = p.source === 'external';
                        return (
                          <tr key={p.id || idx} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40">
                            <td className="py-2.5 px-3">
                              {isExternal ? (
                                <div className="flex flex-col gap-0.5">
                                  <span className="inline-flex w-fit px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-black">
                                    {p.warehouseName || 'Otra Bodega'}
                                  </span>
                                  {p.code && p.code !== 'EXT' && (
                                    <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400">
                                      {p.code}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                  {p.code || 'S/C'}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-zinc-100">
                              {p.name}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-extrabold text-slate-900 dark:text-white">
                              {p.quantity} {p.unit || 'pza'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-400">
                              {p.notes || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400">
                              {p.addedBy || 'Técnico'} {p.addedAt ? `(${formatDateShort(p.addedAt)})` : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : task.materialsUsed ? (
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-slate-800 dark:text-zinc-200 text-xs">
                  <span className="font-bold block mb-1 text-amber-700 dark:text-amber-400">Notas de materiales libres:</span>
                  <p className="whitespace-pre-wrap">{task.materialsUsed}</p>
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 text-slate-400 dark:text-zinc-500 text-xs">
                  <Package className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-zinc-600" />
                  <p className="font-bold">No hay piezas ni repuestos registrados en esta orden</p>
                  <p className="text-[11px] mt-0.5">
                    {isReadOnlyViewer || isOrderClosed
                      ? 'Esta orden es de solo lectura; no se han registrado repuestos en esta orden.'
                      : 'Puedes registrarlos con clave de producto desde el catálogo.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: REGISTRO DE PAUSAS */}
          {activeTab === 'pauses' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Pause className="w-4 h-4 text-amber-500" />
                    <span>Historial Detallado de Pausas ({pauseSessions.length})</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Registro de momentos en que el trabajo fue detenido por espera de repuestos, traslados o contingencias.
                  </p>
                </div>

                {!isReadOnlyViewer && !isOrderClosed && task.status === 'pausado' && onRequestPause && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestPause(task);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Editar Pausa Activa</span>
                  </button>
                )}
              </div>

              {pauseSessions.length > 0 ? (
                <div className="space-y-2.5">
                  {pauseSessions.map((session, idx) => {
                    const isOngoing = !session.resumedAt && task.status === 'pausado';
                    const isOffHours = isOffHoursPause(session.category, session.reason);
                    return (
                      <div
                        key={session.id || idx}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                          isOffHours
                            ? 'bg-indigo-500/10 border-indigo-500/35'
                            : isOngoing
                            ? 'bg-amber-500/10 border-amber-500/30'
                            : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700/80 shadow-2xs'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                              {isOffHours && <Moon className="w-3.5 h-3.5 text-indigo-500" />}
                              <span>Pausa #{idx + 1}</span>
                            </span>
                            {isOffHours && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-black text-[10px] border border-indigo-500/30">
                                🌙 Fuera de Horario ({getWorkHoursLabel()}) • No contabilizado
                              </span>
                            )}
                            {isOngoing ? (
                              <span
                                className={`px-2 py-0.5 rounded-md font-black text-[10px] ${
                                  isOffHours
                                    ? 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300'
                                    : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 animate-pulse'
                                }`}
                              >
                                {isOffHours ? '⏱️ Reloj Detenido' : '⏸️ En Curso'}
                              </span>
                            ) : (
                              <span className="font-mono font-bold text-slate-700 dark:text-zinc-300 text-[11px]">
                                Duración: {formatSecondsToTime(session.durationSeconds || 0)}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-zinc-300">
                            <strong>Motivo:</strong> {session.reason || 'Sin motivo especificado'}
                          </p>
                        </div>

                        <div className="text-[11px] text-slate-400 dark:text-zinc-500 sm:text-right shrink-0">
                          <div>Inicio: {formatFullDateTime(session.pausedAt)}</div>
                          {session.resumedAt && <div>Reanudado: {formatFullDateTime(session.resumedAt)}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 text-slate-400 dark:text-zinc-500 text-xs">
                  <Clock className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-zinc-600" />
                  <p className="font-bold">Esta orden de trabajo no ha tenido pausas</p>
                  <p className="text-[11px] mt-0.5">El tiempo de trabajo ha transcurrido de manera continua.</p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BITÁCORA Y COMENTARIOS */}
          {activeTab === 'logs' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-indigo-500" />
                  <span>Notas y Comentarios ({task.logs?.length || 0})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Registro cronológico de comentarios de técnicos y del administrador, actualizaciones y notas de cierre (sin límite de palabras).
                </p>
              </div>

              {/* Formulario para agregar avance o comentario */}
              {!isReadOnlyViewer && isOrderClosed ? (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Orden cerrada: modo solo lectura. Nadie (ni administrador ni técnico) puede agregar o editar notas.</span>
                </div>
              ) : !isReadOnlyViewer && onAddLog ? (
                <form onSubmit={handleAddLogSubmit} className="space-y-2">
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
                  <textarea
                    rows={3}
                    placeholder="Escribe o dicta por audio un comentario, avance o nota de cierre (técnico o administrador, sin límite de palabras)..."
                    value={newLogInput}
                    onChange={(e) => setNewLogInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:focus:ring-indigo-400 resize-y min-h-[70px]"
                  />
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Firmarás como:{' '}
                      <strong className="text-indigo-600 dark:text-indigo-400">
                        {currentUserName || (currentRole === 'admin' ? 'Administrador' : currentRole === 'coordinador' ? 'Coordinador' : 'Técnico')}
                      </strong>
                    </span>
                    <button
                      type="submit"
                      disabled={!newLogInput.trim()}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Guardar Comentario / Nota</span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Barra de búsqueda en bitácora */}
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-zinc-800/70 border border-slate-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-indigo-500 dark:focus-within:ring-indigo-400 transition-all">
                <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
                <input
                  type="text"
                  value={logSearchQuery}
                  onChange={(e) => setLogSearchQuery(e.target.value)}
                  placeholder="Buscar en notas, autor o cambios de estado..."
                  aria-label="Buscar en bitácora de actividad"
                  className="w-full bg-transparent text-xs text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                {logSearchQuery.trim() && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                      {filteredLogs.length} de {allLogs.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLogSearchQuery('')}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-700/70 transition-colors cursor-pointer"
                      title="Limpiar búsqueda"
                      aria-label="Limpiar búsqueda"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Lista de notas */}
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {allLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-zinc-500 italic text-center py-6">
                    No hay notas registradas en la bitácora aún.
                  </p>
                ) : filteredLogs.length > 0 ? (
                  filteredLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700/80 text-xs shadow-2xs"
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {renderHighlightedText(log.author || 'Técnico', logSearchQuery)}
                        </span>
                        <span className="text-slate-400 dark:text-zinc-500">
                          {renderHighlightedText(formatFullDateTime(log.timestamp), logSearchQuery)}
                        </span>
                      </div>
                      <p className="text-slate-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
                        {renderHighlightedText(log.message || '', logSearchQuery)}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center bg-slate-50 dark:bg-zinc-800/40 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 text-xs space-y-2">
                    <Search className="w-6 h-6 mx-auto text-slate-300 dark:text-zinc-600" />
                    <p className="text-slate-500 dark:text-zinc-400">
                      No se encontraron registros que coincidan con{' '}
                      <span className="font-bold text-slate-700 dark:text-zinc-200">
                        "{logSearchQuery.trim()}"
                      </span>
                      .
                    </p>
                    <button
                      type="button"
                      onClick={() => setLogSearchQuery('')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      Limpiar búsqueda
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* =========================================================================
            FOOTER: ACCIONES RÁPIDAS
           ========================================================================= */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold transition-all cursor-pointer"
          >
            {currentRole === 'tecnico' || isDirectWhatsAppOrder ? '← Ver Todas Mis Órdenes' : 'Cerrar'}
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {isReadOnlyViewer ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Modo solo visualización</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-zinc-400 font-medium">Sin permisos de edición</span>
              </div>
            ) : (
              <>
            {isOrderClosed && (
              <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Orden Cerrada • Solo Lectura (Nadie puede modificar)</span>
              </div>
            )}

            {onUpdateTaskStatus && task.status !== 'pendiente' && !isOrderClosed && (
              <button
                type="button"
                onClick={() => onUpdateTaskStatus(task.id, 'pendiente')}
                className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Pendiente</span>
              </button>
            )}

            {onUpdateTaskStatus && task.status !== 'en_proceso' && !isOrderClosed && (
              <button
                type="button"
                onClick={() => onUpdateTaskStatus(task.id, 'en_proceso')}
                className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{task.status === 'pausado' ? 'Reanudar' : 'En Proceso'}</span>
              </button>
            )}

            {!isOrderClosed && task.status !== 'pausado' && (onRequestPause || onUpdateTaskStatus) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (onRequestPause) {
                      onClose();
                      onRequestPause(task);
                    } else {
                      onUpdateTaskStatus?.(task.id, 'pausado');
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                >
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pausar</span>
                </button>
                {onRequestPause && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestPause(task, getOffHoursDefaultReason(), OFF_HOURS_PAUSE_CATEGORY);
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                    title={`Pausar por Fuera de Horario Laboral (${getWorkHoursLabel()}) sin contabilizar tiempo`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Fuera de Horario</span>
                  </button>
                )}
              </>
            )}

            {currentRole === 'tecnico' && collaboration.isMultiTech && !isOrderClosed && (
              !collaboration.hasCompletedIndividual ? (
                onCompleteSubTask && (
                  <button
                    type="button"
                    onClick={() => onCompleteSubTask(task.id, currentUserId)}
                    className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Completar Mi Sub-tarea</span>
                  </button>
                )
              ) : (
                onReopenSubTask && (
                  <button
                    type="button"
                    onClick={() => onReopenSubTask(task.id, currentUserId)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reabrir Sub-tarea</span>
                  </button>
                )
              )
            )}

            {onUpdateTaskStatus && !isOrderClosed && collaboration.canCloseGlobal && (
              <button
                type="button"
                onClick={() => onUpdateTaskStatus(task.id, 'completado')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{collaboration.isMultiTech ? 'Cerrar Global' : 'Completar'}</span>
              </button>
            )}

            {isAdminOrCoord && onNotifyWhatsApp && assignedTechs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNotifyWhatsApp(task);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                title="Compartir o notificar esta orden por WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}

            {onManageTaskParts && !isOrderClosed && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onManageTaskParts(task);
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
                title="Gestionar piezas y repuestos utilizados"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Repuestos</span>
              </button>
            )}

            {onOpenEditTaskModal && !isOrderClosed && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEditTaskModal(task);
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-xs hover:shadow active:scale-95"
                title="Editar todos los campos de la orden"
              >
                <Edit className="w-3.5 h-3.5" />
                <span>Editar Orden de Trabajo</span>
              </button>
            )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
