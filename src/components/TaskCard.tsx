import React, { useState } from 'react';
import { Task, UserRole, TaskStatus, ActivityLog, Technician } from '../types';
import {
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  formatDateShort,
  formatTimeOnly,
  formatSecondsToTime,
  isOverdue,
  getTaskAssignedTechs,
  getTaskAssignedNames,
  isTaskUnassigned,
  isTaskPendingAssignment,
  getTaskElapsedTime,
  getTaskCollaborationStatus,
  getTaskTotalProcessSeconds,
  getTaskActiveWorkSeconds,
  getTaskPauseInfo,
  getTaskTechnicianComments,
  OFF_HOURS_PAUSE_CATEGORY,
  getEffectiveTaskWorkSchedule,
  isOutsideWorkHours,
  isTaskCompleted,
  getOffHoursDefaultReason,
  getTaskTeamTimeBreakdown
} from '../utils/formatters';
import { Clock, User, Users, Calendar, MessageSquare, Play, Pause, CheckCircle2, RotateCcw, AlertTriangle, Edit3, Trash2, Send, Tag, Car, UserX, Timer, ShieldAlert, MessageCircle, Package, Lock, History, ChevronDown, ChevronUp, Moon, Eye } from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';

interface TaskCardProps {
  task: Task;
  role: UserRole;
  technicians: Technician[];
  onUpdateStatus: (taskId: string, newStatus: TaskStatus) => void;
  onAddLog: (taskId: string, author: string, message: string) => void;
  onViewDetail?: (task: Task) => void;
  onEditTask?: (task: Task) => void;
  onDeleteTask?: (taskId: string) => void;
  onNotifyWhatsApp?: (task: Task) => void;
  onManageParts?: (task: Task) => void;
  onRequestPause?: (task: Task, defaultReason?: string, defaultCategory?: string) => void;
  onCompleteSubTask?: (taskId: string, techId?: string) => void;
  onReopenSubTask?: (taskId: string, techId?: string) => void;
  currentUserId?: string;
  currentUserName?: string;
  isTvView?: boolean;
  isHighlighted?: boolean;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  role,
  technicians,
  onUpdateStatus,
  onAddLog,
  onViewDetail,
  onEditTask,
  onDeleteTask,
  onNotifyWhatsApp,
  onManageParts,
  onRequestPause,
  onCompleteSubTask,
  onReopenSubTask,
  currentUserId,
  currentUserName = 'Técnico',
  isTvView = false,
  isHighlighted = false
}) => {
  const isTech = role === 'tecnico';
  const isAdminOrCoord = role === 'admin' || role === 'coordinador';
  const canUseNoteHelpers = isTech || isAdminOrCoord;
  const isOrderClosed = isTaskCompleted(task.status);
  const [showLogs, setShowLogs] = useState(false);
  const [newLogMessage, setNewLogMessage] = useState('');
  const [isSubmittingLog, setIsSubmittingLog] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [newCommentMessage, setNewCommentMessage] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [showPauseHistory, setShowPauseHistory] = useState(false);

  const statusInfo = getStatusInfo(task.status);
  const priorityInfo = getPriorityInfo(task.priority);
  const plateStyle = getPlatePriorityStyle(task.priority);
  const overdue = isOverdue(task.endDate, task.status, task);
  const elapsedTimeStr = getTaskElapsedTime(task);

  const totalProcessSecs = getTaskTotalProcessSeconds(task);
  const totalProcessStr = formatSecondsToTime(totalProcessSecs);
  const activeWorkSecs = getTaskActiveWorkSeconds(task);
  const activeWorkStr = formatSecondsToTime(activeWorkSecs);
  const pauseInfo = getTaskPauseInfo(task);
  const effectiveSchedule = getEffectiveTaskWorkSchedule(task);
  const workHoursLabel = effectiveSchedule.label;
  const offHoursLabel = effectiveSchedule.offHoursLabel;
  const isOutsideTaskScheduleNow =
    !isTaskCompleted(task.status) &&
    !effectiveSchedule.includeOffHours &&
    isOutsideWorkHours(new Date(), effectiveSchedule);

  const currentPauseSecs = task.pausedAt ? Math.max(0, Math.floor((Date.now() - new Date(task.pausedAt).getTime()) / 1000)) : 0;
  const currentPauseStr = formatSecondsToTime(currentPauseSecs);
  const formattedPausedAtHour = task.pausedAt ? formatTimeOnly(task.pausedAt) : '';

  const assignedTechs = getTaskAssignedTechs(task, technicians);
  const assignedNames = getTaskAssignedNames(task, technicians);
  const unassigned = isTaskUnassigned(task);
  const isPendingAssignment = isTaskPendingAssignment(task);
  const collab = getTaskCollaborationStatus(task, technicians, currentUserId, role);
  const teamTimeBreakdown = collab.isMultiTech ? getTaskTeamTimeBreakdown(task, technicians) : null;
  const techComments = getTaskTechnicianComments(task);

  const handleSendLog = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOrderClosed) return;
    const message = newLogMessage.trim();
    if (!message) return;
    setIsSubmittingLog(true);
    setNewLogMessage('');
    try {
      await onAddLog(task.id, currentUserName, message);
    } catch (err) {
      console.error('Failed to submit log:', err);
    } finally {
      setIsSubmittingLog(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOrderClosed) return;
    const message = newCommentMessage.trim();
    if (!message) return;
    setIsSubmittingComment(true);
    setNewCommentMessage('');
    try {
      await onAddLog(task.id, currentUserName, message);
    } catch (err) {
      console.error('Failed to submit technician comment:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  return (
    <div
      id={`task-card-${task.id}`}
      className={`group relative rounded-2xl transition-all duration-200 border border-t-2 ${
        isHighlighted
          ? 'ring-2 ring-emerald-500 dark:ring-emerald-400 shadow-xl shadow-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/20'
          : pauseInfo.isOffHoursPaused
          ? 'bg-indigo-500/5 dark:bg-indigo-950/25 border-indigo-500/40 border-t-indigo-500 shadow-indigo-500/10'
          : overdue
          ? 'bg-rose-500/5 dark:bg-rose-950/20 border-rose-500/40 border-t-rose-500 shadow-rose-500/10'
          : task.status === 'pausado'
          ? 'bg-amber-500/5 dark:bg-amber-950/20 border-amber-500/40 border-t-amber-500 shadow-amber-500/10'
          : isPendingAssignment
          ? 'bg-amber-500/[0.03] dark:bg-amber-950/20 border-amber-400/50 border-t-amber-400 shadow-amber-500/10'
          : 'bg-white/75 dark:bg-zinc-900/75 backdrop-blur-md border-slate-200/80 dark:border-zinc-800/80 shadow-xs hover:shadow-md'
      } ${statusInfo.cardBorder} p-3.5 sm:p-5 flex flex-col justify-between`}
    >
      {/* WhatsApp Selected Indicator */}
      {isHighlighted && (
        <div className="flex items-center gap-1.5 text-xs font-black text-emerald-800 dark:text-emerald-300 mb-3 bg-emerald-500/20 dark:bg-emerald-500/25 px-3 py-1.5 rounded-xl border border-emerald-500/40 w-fit animate-fadeIn">
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-500/30" />
          <span>🎯 Orden Asignada vía WhatsApp</span>
        </div>
      )}

      {/* Overdue Alert Strip if late */}
      {overdue && !isHighlighted && (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 mb-3 bg-rose-500/10 px-3 py-1 rounded-lg border border-rose-500/20 w-fit">
          <AlertTriangle className="w-3.5 h-3.5 animate-bounce" />
          <span>¡Fuera de plazo! Excedió fecha de entrega</span>
        </div>
      )}

      {/* Unassigned Warning Strip for Admin reminder */}
      {isPendingAssignment && (
        <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300 mb-3 bg-amber-500/15 px-3 py-1.5 rounded-xl border border-amber-500/40 w-full animate-badge-pulse shadow-2xs">
          <div className="flex items-center gap-1.5">
            <UserX className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-bounce" />
            <span>⚠️ Tarea sin asignar • Requiere técnico</span>
          </div>
          {isAdminOrCoord && !isOrderClosed && onEditTask && (
            <button
              onClick={() => onEditTask(task)}
              className="text-[11px] font-black uppercase tracking-wider bg-amber-500 hover:bg-amber-600 text-white px-2 py-0.5 rounded-md cursor-pointer transition-colors shadow-2xs"
            >
              Asignar Ahora
            </button>
          )}
        </div>
      )}

      {/* 1. PLACA DEL VEHÍCULO (Color según Prioridad; Parpadea si no ha sido asignada) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5 pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
        <div
          className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-2xl border-3 font-mono font-black text-xl sm:text-2xl md:text-3xl shadow-md tracking-widest max-w-full break-all ${plateStyle?.badgeBg || 'bg-slate-100'} ${
            isPendingAssignment ? 'animate-plate-blink ring-4 ring-amber-500/70 dark:ring-amber-400' : ''
          }`}
          title={isPendingAssignment ? 'Vehículo sin técnico asignado (¡Parpadeo de recordatorio!)' : undefined}
        >
          <Car className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 ${plateStyle?.carIcon || 'text-slate-800'}`} />
          <span className="break-all">{task.licensePlate || `P-${task.id.slice(-4).toUpperCase()}`}</span>
          {isPendingAssignment && (
            <span className="relative flex h-3 w-3 shrink-0 ml-1" title="Alerta: Sin Asignar">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500 border border-white"></span>
            </span>
          )}
        </div>

        {/* Card Header Actions (View Details + Admin/Coordinator Actions) */}
        {!isTvView && (onViewDetail || isAdminOrCoord) && (
          <div className="flex items-center gap-1.5 shrink-0 ml-auto flex-wrap">
            {onViewDetail && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewDetail(task);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 dark:bg-zinc-800 dark:hover:bg-indigo-950/60 text-slate-700 hover:text-indigo-700 dark:text-zinc-200 dark:hover:text-indigo-300 border border-slate-200 dark:border-zinc-700 hover:border-indigo-300 dark:hover:border-indigo-700 text-xs font-black shadow-2xs transition-all cursor-pointer active:scale-95"
                title="Ver todos los detalles de la tarea"
              >
                <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Ver Detalles</span>
              </button>
            )}
            {isAdminOrCoord && !isOrderClosed && onEditTask && (
              <button
                type="button"
                onClick={() => onEditTask(task)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs hover:shadow transition-all cursor-pointer hover:scale-105 active:scale-95"
                title="Editar orden de trabajo"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
            )}
            {isAdminOrCoord && onDeleteTask && (
              <button
                type="button"
                id={`card-delete-task-btn-${task.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteTask(task.id);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900/60 transition-all cursor-pointer active:scale-90 focus:outline-none focus:ring-2 focus:ring-rose-400/40"
                title="Eliminar tarea"
                aria-label="Eliminar orden de trabajo"
              >
                <Trash2 className="w-4 h-4 transition-transform hover:scale-110" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2. DESCRIPCIÓN DEL TRABAJO / TÍTULO (Parpadea si no ha sido asignada) */}
      <div className="mb-3 space-y-1.5 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            onClick={isAdminOrCoord && !isOrderClosed && onEditTask ? () => onEditTask(task) : undefined}
            className={`text-base sm:text-lg font-black leading-snug tracking-tight break-words ${
              isAdminOrCoord && !isOrderClosed ? 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors' : ''
            } ${
              isPendingAssignment
                ? 'animate-title-blink text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            }`}
            title={isAdminOrCoord && !isOrderClosed ? 'Haz clic para editar la orden' : (isPendingAssignment ? 'Tarea pendiente de asignar' : undefined)}
          >
            {task.title}
          </h3>
          {isPendingAssignment && (
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 px-2 py-0.5 rounded-md animate-badge-pulse shadow-2xs">
              <UserX className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-bounce" />
              <span>Sin Asignar</span>
            </span>
          )}
        </div>
        {task.description && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
            {task.description}
          </p>
        )}
      </div>

      {/* 3. ESTATUS Y BADGES */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {/* Status Badge */}
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusInfo?.badgeBg || 'bg-slate-100'} shadow-2xs`}
        >
          <span className={`w-2 h-2 rounded-full ${statusInfo?.dotBg || 'bg-slate-400'}`} />
          {statusInfo?.label || 'Estado'}
        </span>

        {/* Priority Badge */}
        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium border ${priorityInfo?.badgeBg || 'bg-slate-100'}`}>
          {priorityInfo?.label || 'Prioridad'}
        </span>

        {/* Category Tag */}
        <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700/60">
          <Tag className="w-3 h-3 text-slate-400" />
          {task.category}
        </span>

        {/* Total Process Time Badge (Only counts assigned working hours; off-hours omitted) */}
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-black border shadow-2xs ${
            task.status === 'completado'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : pauseInfo.isOffHoursPaused || isOutsideTaskScheduleNow
              ? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-200 border-indigo-500/40'
              : task.status === 'pausado'
              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/40 animate-pulse'
              : task.status === 'en_proceso'
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
              : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
          }`}
          title={
            effectiveSchedule.includeOffHours
              ? 'Horario continuo 24h autorizado por Admin (suma todas las horas)'
              : `Solo suma horas dentro del horario laboral asignado (${workHoursLabel}). Las horas fuera de horario (${offHoursLabel}) se omiten.`
          }
        >
          {pauseInfo.isOffHoursPaused || isOutsideTaskScheduleNow ? (
            <Moon className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300" />
          ) : (
            <Timer className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
          )}
          <span>
            Proceso Total: {totalProcessStr}
            {pauseInfo.isOffHoursPaused || isOutsideTaskScheduleNow ? ' (Fuera de horario)' : ''}
          </span>
        </span>

        {effectiveSchedule.isCustom && (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
              effectiveSchedule.includeOffHours
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35'
                : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
            }`}
            title="Horario laboral específico asignado por el Administrador a esta orden"
          >
            <Clock className="w-3 h-3" />
            <span>{effectiveSchedule.includeOffHours ? 'Turno 24h' : effectiveSchedule.label}</span>
          </span>
        )}
      </div>

      {/* 3.01 DESGLOSE ACTIVO / PAUSA / FUERA DE HORARIO */}
      {(pauseInfo.pauseSeconds > 0 || pauseInfo.offHoursPauseSeconds > 0 || task.status === 'pausado') && (
        <div className="flex flex-wrap items-center gap-2 mb-3 text-xs font-mono">
          <span
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 font-bold"
            title="Tiempo de trabajo activo efectivo con herramienta"
          >
            <span>🛠️ Trabajo Activo: {activeWorkStr}</span>
          </span>
          {(pauseInfo.pauseSeconds > 0 || (task.status === 'pausado' && !pauseInfo.isOffHoursPaused)) && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-bold"
              title="Tiempo en pausas operativas durante horario laboral"
            >
              <Pause className="w-2.5 h-2.5 fill-current" />
              <span>
                Pausas Operativas: {pauseInfo.formattedTime} ({pauseInfo.countablePauseCount || 1}{' '}
                {(pauseInfo.countablePauseCount || 1) === 1 ? 'pausa' : 'pausas'})
              </span>
            </span>
          )}
          {(pauseInfo.offHoursPauseSeconds > 0 || pauseInfo.isOffHoursPaused) && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700/70 font-bold"
              title={`Tiempo en pausa fuera de horario laboral (${workHoursLabel}) — NO se contabiliza en la orden`}
            >
              <Moon className="w-3 h-3 text-indigo-500 dark:text-indigo-300" />
              <span>Fuera de Horario: {pauseInfo.formattedOffHoursTime} (No contado)</span>
            </span>
          )}
        </div>
      )}

      {/* 3.1 CALLOUT DESTACADO: TRABAJO PAUSADO (FUERA DE HORARIO LABORAL vs PAUSA OPERATIVA) */}
      {task.status === 'pausado' && (
        <div
          className={`mb-3.5 p-3.5 rounded-2xl border-2 shadow-md ${
            pauseInfo.isOffHoursPaused
              ? 'bg-gradient-to-r from-indigo-500/15 via-slate-500/10 to-indigo-500/15 dark:from-indigo-950/60 dark:via-slate-900/60 dark:to-indigo-950/60 border-indigo-500/50 dark:border-indigo-400/60'
              : 'bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-amber-950/40 border-amber-500/50 dark:border-amber-500/60'
          }`}
        >
          {/* Header Callout */}
          <div
            className={`flex items-center justify-between gap-2 pb-2 border-b ${
              pauseInfo.isOffHoursPaused ? 'border-indigo-500/30' : 'border-amber-500/30'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`p-1.5 rounded-lg font-black shadow-xs ${
                  pauseInfo.isOffHoursPaused
                    ? 'bg-indigo-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {pauseInfo.isOffHoursPaused ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5 fill-current" />
                )}
              </span>
              <div>
                <span
                  className={`text-xs font-black uppercase tracking-wider block ${
                    pauseInfo.isOffHoursPaused
                      ? 'text-indigo-900 dark:text-indigo-200'
                      : 'text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {pauseInfo.isOffHoursPaused
                    ? `Fuera de Horario Laboral (${workHoursLabel})`
                    : 'Trabajo en Pausa Temporal'}
                </span>
                {formattedPausedAtHour && (
                  <span
                    className={`text-[10px] font-semibold ${
                      pauseInfo.isOffHoursPaused
                        ? 'text-indigo-800 dark:text-indigo-300'
                        : 'text-amber-800 dark:text-amber-400'
                    }`}
                  >
                    Pausado a las: <strong>{formattedPausedAtHour}</strong>
                    {pauseInfo.isOffHoursPaused ? ' • Cronómetro detenido (No cuenta tiempo)' : ''}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdateStatus(task.id, 'en_proceso');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md cursor-pointer active:scale-95 transition-all shrink-0"
              title="Reanudar trabajo y continuar cronómetro de proceso"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Reanudar Trabajo</span>
            </button>
          </div>

          {/* Time Metrics Grid within Paused State */}
          {pauseInfo.isOffHoursPaused ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 my-2.5 p-2 rounded-xl bg-indigo-50/75 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/60 text-[11px]">
              <div>
                <span className="text-[10px] text-indigo-800/80 dark:text-indigo-300 block uppercase font-bold">
                  Pausa fuera de horario:
                </span>
                <strong className="font-mono text-indigo-950 dark:text-indigo-100 font-bold">
                  {currentPauseStr} <span className="text-[9px] font-sans font-extrabold opacity-80">(No contado)</span>
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-indigo-800/80 dark:text-indigo-300 block uppercase font-bold">
                  Trabajo activo congelado:
                </span>
                <strong className="font-mono text-cyan-800 dark:text-cyan-300 font-bold">{activeWorkStr}</strong>
              </div>
              <div>
                <span className="text-[10px] text-indigo-800/80 dark:text-indigo-300 block uppercase font-bold">
                  Proceso Total (detenido):
                </span>
                <strong className="font-mono text-indigo-950 dark:text-white font-black">{totalProcessStr}</strong>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 my-2.5 p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/60 border border-amber-200/60 dark:border-amber-900/40 text-[11px]">
              <div>
                <span className="text-[10px] text-amber-800/80 dark:text-amber-400 block uppercase font-bold">Esta pausa actual:</span>
                <strong className="font-mono text-amber-950 dark:text-amber-100 font-bold">{currentPauseStr}</strong>
              </div>
              <div>
                <span className="text-[10px] text-amber-800/80 dark:text-amber-400 block uppercase font-bold">Total pausas operativas:</span>
                <strong className="font-mono text-amber-950 dark:text-amber-100 font-bold">
                  {pauseInfo.formattedTime} ({pauseInfo.countablePauseCount || 1}{' '}
                  {(pauseInfo.countablePauseCount || 1) === 1 ? 'pausa' : 'pausas'})
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-amber-800/80 dark:text-amber-400 block uppercase font-bold">Proceso Total acumulado:</span>
                <strong className="font-mono text-cyan-800 dark:text-cyan-300 font-black">{totalProcessStr}</strong>
              </div>
            </div>
          )}

          {/* Reason Section */}
          <div className="text-xs">
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <span
                className={`text-[10px] font-black uppercase tracking-wide ${
                  pauseInfo.isOffHoursPaused
                    ? 'text-indigo-800 dark:text-indigo-300'
                    : 'text-amber-800 dark:text-amber-400'
                }`}
              >
                Motivo del técnico:
              </span>
              {onRequestPause && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestPause(task);
                  }}
                  className={`text-[10px] font-bold underline cursor-pointer ${
                    pauseInfo.isOffHoursPaused
                      ? 'text-indigo-700 dark:text-indigo-300 hover:text-indigo-900 dark:hover:text-indigo-100 decoration-indigo-500/50'
                      : 'text-amber-700 dark:text-amber-300 hover:text-amber-900 dark:hover:text-amber-100 decoration-amber-500/50'
                  }`}
                  title="Modificar motivo o detalles de la pausa"
                >
                  Editar motivo
                </button>
              )}
            </div>
            <p
              className={`text-xs font-bold leading-snug break-words ${
                pauseInfo.isOffHoursPaused
                  ? 'text-slate-800 dark:text-indigo-100'
                  : 'text-slate-800 dark:text-amber-100'
              }`}
            >
              {task.pauseReason ||
                (pauseInfo.isOffHoursPaused
                  ? getOffHoursDefaultReason()
                  : 'Pausa temporal del trabajo por causas externas.')}
            </p>
          </div>

          {/* Previous Pause History Toggle if task has multiple pauses */}
          {pauseInfo.sessions && pauseInfo.sessions.length > 1 && (
            <div className={`mt-2.5 pt-2 border-t ${pauseInfo.isOffHoursPaused ? 'border-indigo-500/20' : 'border-amber-500/20'}`}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPauseHistory(!showPauseHistory);
                }}
                className={`text-[10px] font-bold flex items-center gap-1 hover:underline cursor-pointer ${
                  pauseInfo.isOffHoursPaused ? 'text-indigo-800 dark:text-indigo-300' : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                <History className={`w-3 h-3 ${pauseInfo.isOffHoursPaused ? 'text-indigo-500' : 'text-amber-500'}`} />
                <span>Ver historial de las {pauseInfo.sessions.length} pausas de esta orden</span>
                {showPauseHistory ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              {showPauseHistory && (
                <div className="mt-1.5 space-y-1 max-h-32 overflow-y-auto pr-1">
                  {pauseInfo.sessions.map((s, sIdx) => (
                    <div
                      key={s.id || sIdx}
                      className={`p-1.5 rounded-lg text-[10px] flex items-center justify-between gap-2 ${
                        s.isOffHours
                          ? 'bg-indigo-100/70 dark:bg-indigo-900/40'
                          : 'bg-amber-100/70 dark:bg-amber-900/40'
                      }`}
                    >
                      <span className={`font-bold ${s.isOffHours ? 'text-indigo-900 dark:text-indigo-200' : 'text-amber-900 dark:text-amber-200'}`}>
                        {s.isOffHours ? '🌙 ' : ''}#{sIdx + 1}: {s.formattedPausedTime} ({s.formattedDuration})
                        {s.isOffHours ? ' [No contado]' : ''}
                      </span>
                      <span
                        className={`truncate max-w-[140px] ${s.isOffHours ? 'text-indigo-800/80 dark:text-indigo-300' : 'text-amber-800/80 dark:text-amber-300'}`}
                        title={s.reason}
                      >
                        {s.reason || 'Sin motivo'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={`mt-2 text-[10px] italic ${
              pauseInfo.isOffHoursPaused
                ? 'text-indigo-800/85 dark:text-indigo-300/90 font-semibold'
                : 'text-amber-800/80 dark:text-amber-400/80'
            }`}
          >
            {pauseInfo.isOffHoursPaused
              ? `Horario laboral: ${workHoursLabel}. El tiempo fuera de horario laboral NO se cuenta en la orden de trabajo hasta que el técnico reanude labores.`
              : 'El tiempo de esta pausa operativa se registra en el tiempo de proceso de la tarea.'}
          </div>
        </div>
      )}

      {/* 4. TIEMPO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400 p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800/80 mb-3">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>Inicio: <strong className="text-slate-700 dark:text-slate-300">{formatDateShort(task.startDate)}</strong></span>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>Fin: <strong className={overdue ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-700 dark:text-slate-300'}>{formatDateShort(task.endDate)}</strong></span>
        </div>
      </div>

      {/* 5. TODO LO DEMÁS (Técnicos Asignados) */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 mb-3 bg-slate-50/60 dark:bg-zinc-800/30 p-2 rounded-xl border border-slate-100 dark:border-zinc-800/80">
        <div className="flex items-center gap-1.5 min-w-0">
          {unassigned ? (
            <UserX className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : assignedTechs.length > 1 ? (
            <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          ) : (
            <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          )}
          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {unassigned ? (
              <span className={`text-amber-600 dark:text-amber-400 font-black ${isPendingAssignment ? 'animate-badge-pulse inline-flex items-center gap-1' : ''}`}>
                <span>Sin Asignar (Pendiente)</span>
                {isPendingAssignment && <span className="text-[10px] bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/40">⚠️ Asignar</span>}
              </span>
            ) : assignedTechs.length > 1 ? (
              <span>
                Técnicos ({assignedTechs.length}):{' '}
                <strong className="text-indigo-600 dark:text-indigo-400">{assignedNames}</strong>
              </span>
            ) : (
              <span>
                Técnico:{' '}
                <strong className="text-indigo-600 dark:text-indigo-400">{assignedNames}</strong>
              </span>
            )}
          </span>
        </div>

        {/* Avatars Stack & WhatsApp Button */}
        {assignedTechs.length > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdminOrCoord && onNotifyWhatsApp && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNotifyWhatsApp(task);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60 font-bold text-[10px] transition-colors cursor-pointer"
                title="Notificar por WhatsApp con enlace directo y clave"
              >
                <MessageCircle className="w-3 h-3 text-emerald-500 fill-emerald-500/20" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>
            )}
            <div className="flex items-center -space-x-1.5 shrink-0">
              {assignedTechs.map((tech) => (
                <div
                  key={tech.id}
                  title={`${tech.name} (${tech.specialty})`}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-black text-white ring-1 ring-white dark:ring-zinc-900 shadow-xs overflow-hidden"
                  style={{ backgroundColor: tech.avatarColor || '#4f46e5' }}
                >
                  {tech.avatarUrl ? (
                    <img src={tech.avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    tech.name.charAt(0).toUpperCase()
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Materiales y Piezas Utilizadas */}
      {(task.usedParts && task.usedParts.length > 0) || task.materialsUsed ? (
        <div className="mb-3 px-3 py-2 rounded-xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-500/30 flex flex-col gap-1.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-bold text-amber-950 dark:text-amber-300 block text-[10px] uppercase tracking-wider">
                Piezas y Materiales Utilizados:
              </span>
            </div>
            {onManageParts && !isOrderClosed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onManageParts(task);
                }}
                className="text-[10px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                + Modificar
              </button>
            )}
          </div>

          {task.usedParts && task.usedParts.length > 0 ? (
            <div className="flex flex-col gap-1.5 mt-1">
              {task.usedParts.map((p, pIdx) => {
                const isExternal = p.source === 'external';
                return (
                  <div
                    key={p.id || pIdx}
                    className={`flex items-start justify-between gap-2 p-1.5 rounded-lg text-xs shadow-2xs border ${
                      isExternal
                        ? 'bg-cyan-950/80 dark:bg-cyan-950/60 text-cyan-300 border-cyan-500/40'
                        : 'bg-slate-900/90 dark:bg-zinc-950 text-amber-400 border-amber-500/30'
                    }`}
                    title={`${p.name} - Cantidad: ${p.quantity} ${p.unit || 'pza'}${isExternal ? ` (${p.warehouseName || 'Otra Bodega'})` : ''}${p.notes ? ` (${p.notes})` : ''}`}
                  >
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      <span
                        className={`font-mono text-[10px] font-black px-1.5 py-0.5 rounded border shrink-0 mt-0.5 ${
                          isExternal
                            ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40 font-sans'
                            : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        }`}
                      >
                        {isExternal ? (p.warehouseName || 'Otra Bodega') : `[${p.code}]`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="text-slate-100 font-semibold text-[11px] break-words leading-tight block">
                          {p.name}
                        </span>
                        {p.notes && (
                          <span className="text-[10px] text-slate-400 dark:text-zinc-400 block mt-0.5 italic break-words">
                            {p.notes}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold px-2 py-0.5 rounded text-[11px] shrink-0 border ${
                        isExternal
                          ? 'text-cyan-200 bg-cyan-500/20 border-cyan-400/30'
                          : 'text-amber-300 bg-amber-500/15 border-amber-500/20'
                      }`}
                    >
                      x{p.quantity} {p.unit || 'pza'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-slate-700 dark:text-zinc-300 text-[11px] whitespace-pre-line break-words">
              {task.materialsUsed}
            </p>
          )}
        </div>
      ) : onManageParts && !isOrderClosed ? (
        <div className="mb-3 flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-zinc-800/40 border border-dashed border-slate-200 dark:border-zinc-700/60 text-xs">
          <span className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-slate-400" />
            Sin piezas registradas
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onManageParts(task);
            }}
            className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:text-amber-500 flex items-center gap-1 cursor-pointer"
          >
            <span>+ Registrar Piezas</span>
          </button>
        </div>
      ) : null}

      {/* Collaborative Multi-technician Status Panel */}
      {collab.isMultiTech && (
        <div className="mb-3 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 text-xs">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5 text-[11px]">
              <Users className="w-3.5 h-3.5 text-indigo-500" />
              <span>Colaboración Multitécnico</span>
            </span>
            <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
              {collab.completedCount}/{collab.totalAssignedCount} Completados
            </span>
          </div>

          {/* List of assigned technicians and their individual progress + individual time */}
          <div className="flex flex-wrap gap-1.5">
            {assignedTechs.map((tech) => {
              const isDone = (task.completedTechIds || []).includes(tech.id);
              const isMe = tech.id === currentUserId;
              const techItem = teamTimeBreakdown?.items.find((it) => it.techId === tech.id);
              const individualTimeLabel = techItem?.activeWorkFormatted;
              const canToggleThisTech =
                !isTvView &&
                !isOrderClosed &&
                Boolean(onCompleteSubTask || onReopenSubTask) &&
                (isAdminOrCoord || (role === 'tecnico' && isMe));

              if (canToggleThisTech) {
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
                    title={
                      isDone
                        ? `Reabrir sub-tarea de ${tech.name} (Tiempo registrado: ${individualTimeLabel || '0m'})`
                        : `Marcar sub-tarea de ${tech.name} como completada (Tiempo actual: ${individualTimeLabel || '0m'})`
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                      isDone
                        ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                        : 'bg-amber-50 hover:bg-cyan-50 dark:bg-amber-950/40 dark:hover:bg-cyan-950/50 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:border-cyan-400'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <Clock className="w-3 h-3 text-amber-500 animate-pulse" />}
                    <span>{tech.name}{isMe ? ' (Tú)' : ''}</span>
                    {individualTimeLabel && (
                      <span className="font-mono tabular-nums font-black px-1 py-0.2 rounded bg-black/5 dark:bg-white/10">
                        {individualTimeLabel}
                      </span>
                    )}
                    <span className="text-[9px] opacity-80 font-bold">[{isDone ? 'Lista • Reabrir' : 'Completar'}]</span>
                  </button>
                );
              }

              return (
                <span
                  key={tech.id}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                    isDone
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                  }`}
                >
                  {isDone ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <Clock className="w-3 h-3 text-amber-500 animate-pulse" />}
                  <span>{tech.name}{isMe ? ' (Tú)' : ''}</span>
                  {individualTimeLabel && (
                    <span className="font-mono tabular-nums font-black px-1 py-0.2 rounded bg-black/5 dark:bg-white/10">
                      {individualTimeLabel}
                    </span>
                  )}
                  <span className="text-[9px] opacity-75">[{isDone ? 'Listo' : 'Activo'}]</span>
                </span>
              );
            })}
          </div>

          {/* Apartado separado: Tiempo Total Global al cierre global */}
          {teamTimeBreakdown && (
            <div className="mt-2 pt-2 border-t border-slate-200/80 dark:border-zinc-700/70 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
              <span className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                <Timer className="w-3 h-3 text-indigo-500 shrink-0" />
                <span>Tiempo Total Global ({teamTimeBreakdown.isGloballyClosed ? 'Cierre global' : 'Abierta'}):</span>
              </span>
              <span className="font-mono tabular-nums font-black text-slate-800 dark:text-zinc-100">
                Activo {teamTimeBreakdown.globalActiveFormatted}
                <span className="mx-1 text-slate-400">·</span>
                Proceso {teamTimeBreakdown.globalProcessFormatted}
              </span>
            </div>
          )}

          {isAdminOrCoord && !isTvView && !isOrderClosed && (onCompleteSubTask || onReopenSubTask) && (
            <p className="mt-1.5 text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
              Toca el nombre de cualquier técnico arriba para completar o reabrir su sub-tarea individual.
            </p>
          )}

          {/* Alert if global close is locked for this user */}
          {!collab.canCloseGlobal && !isOrderClosed && (
            <p className="mt-2 text-[10px] text-amber-700 dark:text-amber-400 font-medium flex items-center gap-1 leading-tight bg-amber-500/10 p-1.5 rounded-lg border border-amber-500/20">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Cierre global bloqueado: aún hay otros técnicos activos. Solo puedes completar tu sub-tarea individual.</span>
            </p>
          )}

          {/* Banner if this technician is the last one authorized to close globally */}
          {collab.canCloseGlobal && role === 'tecnico' && !isOrderClosed && (
            <p className="mt-2 text-[10px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1 leading-tight bg-emerald-500/10 p-1.5 rounded-lg border border-emerald-500/20">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>¡Eres el último técnico activo! Tienes habilitado el botón para Cerrar la Orden Global para todos.</span>
            </p>
          )}

          {/* Direct Group Assignment Technician Comments Shortcut */}
          {!isTvView && (
            <div className="mt-2.5 pt-2 border-t border-slate-200/80 dark:border-zinc-700/80 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Comentarios del equipo ({techComments.length})
                </span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowComments(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-2xs transition-all cursor-pointer active:scale-95"
              >
                <MessageCircle className="w-3 h-3" />
                <span>{isOrderClosed ? 'Ver Comentarios' : 'Agregar / Ver Comentarios'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Progress Bar for Visual clarity */}
      <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden mb-3">
        <div
          className={`h-full transition-all duration-500 rounded-full ${
            task.status === 'completado'
              ? 'w-full bg-emerald-500'
              : task.status === 'en_proceso'
              ? 'w-1/2 bg-cyan-500 animate-pulse'
              : task.status === 'pausado'
              ? 'w-1/2 bg-amber-500'
              : 'w-1/12 bg-amber-500'
          }`}
        />
      </div>

      {/* Interactive Controls & Log Toggle (Hidden in pure TV view unless interacted) */}
      {!isTvView && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          
          {/* Quick Status Buttons for Tech / Admin */}
          <div className="flex flex-wrap items-center gap-1.5">
            {task.status !== 'pendiente' && !isOrderClosed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateStatus(task.id, 'pendiente');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors cursor-pointer active:scale-95"
                title="Marcar como Pendiente"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Pendiente</span>
              </button>
            )}

            {task.status !== 'en_proceso' && !isOrderClosed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateStatus(task.id, 'en_proceso');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 transition-colors cursor-pointer active:scale-95"
                title={task.status === 'pausado' ? 'Reanudar Trabajo' : 'Iniciar Trabajo'}
              >
                <Play className="w-3 h-3" />
                <span>{task.status === 'pausado' ? 'Reanudar' : 'En Proceso'}</span>
              </button>
            )}

            {/* Pause Button (available whenever active: pendiente or en_proceso) */}
            {!isOrderClosed && task.status !== 'pausado' && (
              <>
                <button
                  type="button"
                  id={`task-pause-btn-${task.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onRequestPause) {
                      onRequestPause(task);
                    } else {
                      onUpdateStatus(task.id, 'pausado');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/40 transition-colors shadow-2xs cursor-pointer active:scale-95"
                  title="Pausar trabajo y especificar motivo"
                >
                  <Pause className="w-3 h-3 fill-current" />
                  <span>Pausar</span>
                </button>

                {onRequestPause && (
                  <button
                    type="button"
                    id={`task-offhours-pause-btn-${task.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestPause(task, getOffHoursDefaultReason(), OFF_HOURS_PAUSE_CATEGORY);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 transition-colors shadow-2xs cursor-pointer active:scale-95"
                    title={`Pausar por Fuera de Horario Laboral (${workHoursLabel}) sin contabilizar tiempo`}
                  >
                    <Moon className="w-3 h-3" />
                    <span>Fuera de Horario</span>
                  </button>
                )}
              </>
            )}

            {/* Multi-Technician Individual Sub-Task Button */}
            {!isOrderClosed && collab.isMultiTech && role === 'tecnico' && (
              !collab.hasCompletedIndividual ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onCompleteSubTask) {
                      onCompleteSubTask(task.id, currentUserId);
                    } else {
                      onUpdateStatus(task.id, 'completado');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs transition-colors cursor-pointer active:scale-95"
                  title="Marcar tu intervención/sub-tarea individual como completada"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Completar Mi Sub-tarea</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-700">
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                    <span>Mi Sub-tarea: Lista</span>
                  </span>
                  {onReopenSubTask && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReopenSubTask(task.id, currentUserId);
                      }}
                      className="text-[10px] text-slate-500 dark:text-zinc-400 hover:text-amber-600 underline cursor-pointer ml-1"
                      title="Reabrir mi sub-tarea individual para continuar trabajando"
                    >
                      Reabrir
                    </button>
                  )}
                </div>
              )
            )}

            {/* Global Close Button (Strictly restricted to Last Technician or Admin) */}
            {!isOrderClosed && (
              collab.canCloseGlobal ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateStatus(task.id, 'completado');
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-xs ${
                    collab.isMultiTech
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-500/40'
                      : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}
                  title={
                    collab.isMultiTech
                      ? 'Cerrar Orden Global Definitiva (Para todos los técnicos)'
                      : 'Marcar Tarea Completada'
                  }
                >
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{collab.isMultiTech ? '🏁 Cerrar Orden Global' : 'Completar'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-zinc-800/80 text-slate-400 dark:text-zinc-500 border border-slate-200 dark:border-zinc-700 cursor-not-allowed opacity-60"
                  title={collab.restrictionReason || 'Cierre global restringido hasta que todos los técnicos concluyan'}
                >
                  <Lock className="w-3 h-3" />
                  <span>Cerrar Orden Global</span>
                </button>
              )
            )}

            {/* Closed Info Badge if task is closed */}
            {isOrderClosed && (
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                title="Orden cerrada definitivamente. Modo solo lectura: nadie puede modificarla ni agregar piezas."
              >
                <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {task.closedByName ? `Cerrada por ${task.closedByName}` : 'Orden Completada'} • Solo Lectura (Bloqueada)
                </span>
              </div>
            )}

            {/* Manage Parts Button */}
            {onManageParts && !isOrderClosed && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onManageParts(task);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
                title="Registrar o consultar piezas utilizadas para esta orden"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Piezas {task.usedParts && task.usedParts.length > 0 ? `(${task.usedParts.length})` : ''}</span>
              </button>
            )}
          </div>

          {/* Action Buttons: Notas y Comentarios de Técnico (Prominent & Full Width Friendly) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full mt-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowLogs(!showLogs);
              }}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer shadow-xs active:scale-95 w-full ${
                showLogs
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm ring-2 ring-indigo-400/40'
                  : 'bg-white hover:bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 border-slate-300 dark:border-zinc-700'
              }`}
              title={showLogs ? 'Ocultar notas' : 'Ver y escribir notas'}
            >
              <MessageSquare className={`w-4 h-4 ${showLogs ? 'text-white' : 'text-indigo-500 dark:text-indigo-400'}`} />
              <span>Notas {task.logs && task.logs.length > 0 ? `(${task.logs.length})` : ''}</span>
              {showLogs ? <ChevronUp className="w-4 h-4 ml-auto sm:ml-0.5" /> : <ChevronDown className="w-4 h-4 ml-auto sm:ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowComments(!showComments);
              }}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer shadow-xs active:scale-95 w-full ${
                showComments
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-400/40'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700/80'
              }`}
              title={showComments ? 'Ocultar comentarios' : 'Ver y agregar comentarios (técnicos o administrador)'}
            >
              <Edit3 className={`w-4 h-4 ${showComments ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`} />
              <span>Comentarios ({techComments.length})</span>
              {showComments ? <ChevronUp className="w-4 h-4 ml-auto sm:ml-0.5" /> : <ChevronDown className="w-4 h-4 ml-auto sm:ml-0.5" />}
            </button>
          </div>
        </div>
      )}

      {/* APARTADO: NOTAS DE LA ORDEN */}
      {showLogs && !isTvView && (
        <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-800 space-y-3.5 rounded-2xl p-4 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-zinc-800 transition-all animate-fadeIn">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-xs shrink-0">
                <MessageSquare className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                <span>Notas de la Orden</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                  {task.logs?.length || 0}
                </span>
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowLogs(false)}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 p-1 shrink-0"
              title="Cerrar notas"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>

          {isOrderClosed ? (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Orden cerrada: modo solo lectura. Nadie puede agregar o editar notas.</span>
            </div>
          ) : (
            <>
              {/* Quick step helper chips for technicians and admin */}
              {canUseNoteHelpers && (
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400 block">
                    Atajos de pasos (toca para insertar):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      '• Paso 1: Diagnóstico inicial y escaneo',
                      '• Paso 2: Desmontaje y revisión física',
                      '• Paso 3: Pruebas eléctricas y voltajes',
                      '• Paso 4: Reparación y cambio de piezas',
                      '• Paso 5: Armado y pruebas finales OK'
                    ].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => {
                          setNewLogMessage((prev) => {
                            const trimmed = prev.trim();
                            if (!trimmed) return `${chip}:\n`;
                            return `${trimmed}\n\n${chip}:\n`;
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 hover:text-indigo-600 dark:hover:text-indigo-300 border border-slate-300 dark:border-zinc-700 hover:border-indigo-400 shadow-2xs active:scale-95 transition-all cursor-pointer text-left"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Form to add note */}
              <form onSubmit={handleSendLog} className="space-y-2 pt-0.5">
                {canUseNoteHelpers && (
                  <VoiceDictationButton
                    variant="indigo"
                    compact
                    label="Dictar Nota por Audio"
                    disabled={isSubmittingLog}
                    onTranscript={(transcribed) => {
                      setNewLogMessage((prev) =>
                        prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                      );
                    }}
                  />
                )}
                <div className="relative">
                  <textarea
                    rows={canUseNoteHelpers ? 3 : 2}
                    placeholder="Escribe o dicta por audio notas, avances o comentarios de cierre (sin límite de palabras)..."
                    value={newLogMessage}
                    onChange={(e) => setNewLogMessage(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 border border-slate-300 dark:border-zinc-700 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 shadow-xs font-medium resize-y min-h-[75px] leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                      Firmarás como: <strong>{currentUserName}</strong>
                    </span>
                    {canUseNoteHelpers && (
                      <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-100 dark:bg-indigo-900/60 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800">
                        {newLogMessage.trim() ? newLogMessage.trim().split(/\s+/).length : 0} palabras • Sin límite
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingLog || !newLogMessage.trim()}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Guardar Nota</span>
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Historical logs list */}
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1 text-xs pt-1">
            {task.logs && task.logs.length > 0 ? (
              task.logs.map((log) => (
                <div
                  key={log.id}
                  className="bg-white dark:bg-zinc-800/90 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-700/80 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-1 text-[10px]">
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{log.author}</span>
                    <span className="font-mono text-[9px]">{formatDateShort(log.timestamp)}</span>
                  </div>
                  <p className="text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap font-medium">{log.message}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 dark:text-zinc-500 italic text-center py-2">
                No hay notas registradas.
              </p>
            )}
          </div>
        </div>
      )}
      {/* APARTADO: COMENTARIOS DE TÉCNICO (Visible en órdenes individuales y grupales) */}
      {showComments && !isTvView && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-4 pt-3.5 space-y-3.5 rounded-2xl p-4 bg-emerald-50/60 dark:bg-emerald-950/20 border-2 border-emerald-400/50 dark:border-emerald-700/60 transition-all animate-fadeIn"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-xs shrink-0">
                <Edit3 className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-200">
                Comentarios de la Orden ({techComments.length})
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowComments(false)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 p-1 shrink-0 cursor-pointer"
              title="Cerrar comentarios"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>

          {isOrderClosed ? (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Orden cerrada: modo solo lectura. Nadie puede agregar o editar comentarios.</span>
            </div>
          ) : (
            <>
              <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/90 leading-relaxed">
                {collab.isMultiTech
                  ? 'Asignación grupal: técnicos y administrador pueden agregar comentarios paso a paso o notas de cierre con su nombre y sin límite de palabras.'
                  : 'Técnicos y administrador pueden registrar avances, diagnósticos, pruebas o comentarios de cierre sin límite de palabras.'}
              </p>

              {/* Form to add unlimited comment */}
              <form onSubmit={handleSendComment} className="space-y-2">
                <VoiceDictationButton
                  variant="emerald"
                  label="Dictar Comentario por Audio"
                  disabled={isSubmittingComment}
                  onTranscript={(transcribed) => {
                    setNewCommentMessage((prev) =>
                      prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                    );
                  }}
                />
                <textarea
                  rows={3}
                  placeholder="Escribe o dicta por audio comentarios, avances o notas de cierre (sin límite de palabras)..."
                  value={newCommentMessage}
                  onChange={(e) => setNewCommentMessage(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 border border-emerald-300 dark:border-emerald-700/80 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 shadow-xs font-medium resize-y min-h-[85px] leading-relaxed"
                />

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] text-slate-600 dark:text-zinc-300">
                      Firmarás como: <strong>{currentUserName}</strong>
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                      {newCommentMessage.trim() ? newCommentMessage.trim().split(/\s+/).length : 0} palabras • Sin límite
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingComment || !newCommentMessage.trim()}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmittingComment ? 'Guardando...' : 'Agregar Comentario'}</span>
                  </button>
                </div>
              </form>
            </>
          )}

          {/* Historical Technician Comments list */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs pt-1">
            {techComments.length > 0 ? (
              techComments.map((c) => (
                <div
                  key={c.id}
                  className="bg-white dark:bg-zinc-900/90 p-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 mb-1 text-[10px]">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                      <User className="w-3 h-3" />
                      <span>{c.author}</span>
                    </span>
                    <span className="font-mono text-[9px]">{c.formattedDate}</span>
                  </div>
                  <p className="text-slate-800 dark:text-zinc-200 leading-relaxed whitespace-pre-wrap font-medium">{c.message}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 dark:text-zinc-400 italic text-center py-2">
                Aún no hay comentarios registrados en esta orden.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
