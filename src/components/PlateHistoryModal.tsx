import React, { useState, useMemo, useEffect } from 'react';
import { Task, Technician, TaskStatus } from '../types';
import {
  normalizeLicensePlate,
  formatDateShort,
  formatFullDateTime,
  formatSecondsToTime,
  getTaskActiveWorkSeconds,
  getTaskTotalProcessSeconds,
  getTaskAssignedNames,
  getStatusInfo,
  getPriorityInfo,
  getPlatePriorityStyle,
  isTaskCompleted
} from '../utils/formatters';
import {
  X,
  History,
  Search,
  Car,
  CheckCircle2,
  Clock,
  Pause,
  Activity,
  Package,
  MessageSquare,
  Eye,
  Edit,
  ArrowUpDown,
  FileText,
  Lock
} from 'lucide-react';

interface PlateHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPlate?: string;
  tasks: Task[];
  technicians: Technician[];
  onSelectTask?: (task: Task) => void;
  onEditTask?: (task: Task) => void;
  onUpdateTaskStatus?: (taskId: string, newStatus: TaskStatus) => void;
  onAddLog?: (taskId: string, author: string, message: string) => void;
}

export const PlateHistoryModal: React.FC<PlateHistoryModalProps> = ({
  isOpen,
  onClose,
  initialPlate = '',
  tasks,
  technicians,
  onSelectTask,
  onEditTask,
  onUpdateTaskStatus,
  onAddLog
}) => {
  const [plateQuery, setPlateQuery] = useState(initialPlate);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest'>('recent');

  useEffect(() => {
    if (isOpen) {
      setPlateQuery(initialPlate || '');
      setStatusFilter('all');
    }
  }, [isOpen, initialPlate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Deduplicate tasks strictly by ID (never by plate)
  const uniqueTasks = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) {
      if (!t || !t.id) continue;
      map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [tasks]);

  // Build directory of all vehicle plates present across active & completed tasks
  const plateDirectory = useMemo(() => {
    const dir = new Map<
      string,
      {
        normPlate: string;
        displayPlate: string;
        total: number;
        completed: number;
        active: number;
        lastActivity: number;
      }
    >();

    for (const t of uniqueTasks) {
      const raw = (t.licensePlate || '').trim();
      if (!raw) continue;
      const norm = normalizeLicensePlate(raw);
      if (!norm) continue;

      const isDone = isTaskCompleted(t.status);
      const ts = new Date(t.completedAt || t.updatedAt || t.createdAt || 0).getTime();

      const existing = dir.get(norm);
      if (!existing) {
        dir.set(norm, {
          normPlate: norm,
          displayPlate: raw.toUpperCase(),
          total: 1,
          completed: isDone ? 1 : 0,
          active: isDone ? 0 : 1,
          lastActivity: ts
        });
      } else {
        existing.total += 1;
        if (isDone) existing.completed += 1;
        else existing.active += 1;
        if (ts > existing.lastActivity) {
          existing.lastActivity = ts;
          existing.displayPlate = raw.toUpperCase();
        }
      }
    }

    return Array.from(dir.values()).sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return b.lastActivity - a.lastActivity;
    });
  }, [uniqueTasks]);

  const normalizedQuery = normalizeLicensePlate(plateQuery);

  // Tasks matching the queried plate (either exact normalized match or partial plate match)
  const matchingPlateTasks = useMemo(() => {
    if (!normalizedQuery) return [];

    // Prefer exact normalized plate match if any exist, otherwise include partial plate matches
    const exactMatches = uniqueTasks.filter(
      (t) => normalizeLicensePlate(t.licensePlate) === normalizedQuery
    );

    const baseMatches =
      exactMatches.length > 0
        ? exactMatches
        : uniqueTasks.filter((t) =>
            normalizeLicensePlate(t.licensePlate).includes(normalizedQuery)
          );

    return baseMatches
      .filter((t) => {
        const isDone = isTaskCompleted(t.status);
        if (statusFilter === 'completed') return isDone;
        if (statusFilter === 'active') return !isDone;
        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
        return sortOrder === 'recent' ? timeB - timeA : timeA - timeB;
      });
  }, [uniqueTasks, normalizedQuery, statusFilter, sortOrder]);

  // All tasks for the current plate query (ignoring statusFilter) for accurate KPI totals
  const allMatchingUnfiltered = useMemo(() => {
    if (!normalizedQuery) return [];
    const exactMatches = uniqueTasks.filter(
      (t) => normalizeLicensePlate(t.licensePlate) === normalizedQuery
    );
    return exactMatches.length > 0
      ? exactMatches
      : uniqueTasks.filter((t) =>
          normalizeLicensePlate(t.licensePlate).includes(normalizedQuery)
        );
  }, [uniqueTasks, normalizedQuery]);

  const kpis = useMemo(() => {
    let total = allMatchingUnfiltered.length;
    let completed = 0;
    let active = 0;
    let totalSeconds = 0;
    let totalPartsUnits = 0;

    for (const t of allMatchingUnfiltered) {
      const isDone = isTaskCompleted(t.status);
      if (isDone) completed += 1;
      else active += 1;

      const activeSec = getTaskActiveWorkSeconds(t);
      const procSec = getTaskTotalProcessSeconds(t);
      totalSeconds += activeSec > 0 ? activeSec : procSec;

      if (Array.isArray(t.usedParts)) {
        for (const p of t.usedParts) {
          totalPartsUnits += Number(p.quantity) || 1;
        }
      }
    }

    return {
      total,
      completed,
      active,
      totalSeconds,
      totalPartsUnits
    };
  }, [allMatchingUnfiltered]);

  const distinctMatchedPlates = useMemo(() => {
    const set = new Set<string>();
    for (const t of allMatchingUnfiltered) {
      if (t.licensePlate) set.add(normalizeLicensePlate(t.licensePlate));
    }
    return Array.from(set);
  }, [allMatchingUnfiltered]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden text-slate-800 dark:text-zinc-100"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plate-history-title"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-zinc-900 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Historial de Vehículo y Placas
              </div>
              <h2
                id="plate-history-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate"
              >
                {normalizedQuery && distinctMatchedPlates.length === 1
                  ? `Historial Completo · Placa ${allMatchingUnfiltered[0]?.licensePlate?.toUpperCase() || plateQuery.toUpperCase()}`
                  : 'Consultar Historial de Órdenes por Placa'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Cerrar historial (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Quick Plate Directory Bar */}
        <div className="p-4 border-b border-slate-200 dark:border-zinc-800 bg-slate-50/40 dark:bg-zinc-950/30 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Car className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Escribe una placa o código (ej: P-382-910, 115234, UNIDAD-04)..."
                value={plateQuery}
                onChange={(e) => setPlateQuery(e.target.value)}
                autoFocus
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-10 pr-9 py-2.5 text-sm font-mono font-bold uppercase tracking-wider text-slate-900 dark:text-white placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:border-indigo-500"
              />
              {plateQuery && (
                <button
                  type="button"
                  onClick={() => setPlateQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                  title="Limpiar búsqueda de placa"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {normalizedQuery && (
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center bg-slate-200/70 dark:bg-zinc-800 p-0.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                      statusFilter === 'all'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Todas ({kpis.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('active')}
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                      statusFilter === 'active'
                        ? 'bg-white dark:bg-zinc-900 text-cyan-600 dark:text-cyan-400 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Activas ({kpis.active})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('completed')}
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                      statusFilter === 'completed'
                        ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Terminadas ({kpis.completed})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSortOrder((prev) => (prev === 'recent' ? 'oldest' : 'recent'))}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                  title="Cambiar orden cronológico"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <span>{sortOrder === 'recent' ? 'Recientes 1º' : 'Antiguas 1º'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Vehicle Plate Directory */}
          {plateDirectory.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 shrink-0 mr-1">
                Placas registradas ({plateDirectory.length}):
              </span>
              {plateDirectory.slice(0, 20).map((entry) => {
                const isSelected = normalizedQuery === entry.normPlate;
                return (
                  <button
                    key={entry.normPlate}
                    type="button"
                    onClick={() => setPlateQuery(entry.displayPlate)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : entry.total > 1
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-300/80 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-950/50'
                        : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
                    }`}
                    title={`${entry.total} órdenes (${entry.active} activas, ${entry.completed} terminadas)`}
                  >
                    <span>{entry.displayPlate}</span>
                    <span
                      className={`tabular-nums px-1 rounded text-[10px] ${
                        isSelected
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-100 dark:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {entry.total}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Summary KPI Strip (only when query has results) */}
        {normalizedQuery && allMatchingUnfiltered.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-zinc-800 divide-x divide-y sm:divide-y-0 divide-slate-200 dark:divide-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
            <div className="px-4 py-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Total Histórico
              </div>
              <div className="text-lg font-mono font-black tabular-nums text-slate-900 dark:text-white mt-0.5">
                {kpis.total} {kpis.total === 1 ? 'orden' : 'órdenes'}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Activas / Terminadas
              </div>
              <div className="text-lg font-mono font-black tabular-nums mt-0.5 flex items-center gap-2">
                <span className="text-cyan-600 dark:text-cyan-400">{kpis.active}</span>
                <span className="text-slate-300 dark:text-zinc-600">/</span>
                <span className="text-emerald-600 dark:text-emerald-400">{kpis.completed}</span>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Tiempo Acumulado
              </div>
              <div className="text-lg font-mono font-black tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
                {formatSecondsToTime(kpis.totalSeconds)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                Repuestos Registrados
              </div>
              <div className="text-lg font-mono font-black tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                {kpis.totalPartsUnits} unid.
              </div>
            </div>
          </div>
        )}

        {/* Body: Order Timeline */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-slate-50/50 dark:bg-zinc-950/20">
          {!normalizedQuery ? (
            <div className="py-12 text-center space-y-3">
              <Car className="w-10 h-10 mx-auto text-slate-300 dark:text-zinc-600" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-700 dark:text-zinc-300">
                  Selecciona una placa arriba o escribe un número de placa para ver su historial
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                  Cada orden creada para un mismo vehículo se guarda de forma independiente sin reemplazar órdenes anteriores terminadas o activas.
                </p>
              </div>
            </div>
          ) : matchingPlateTasks.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Search className="w-9 h-9 mx-auto text-slate-300 dark:text-zinc-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-zinc-300">
                {allMatchingUnfiltered.length > 0
                  ? 'No hay órdenes en este estado para la placa consultada.'
                  : `No se encontraron órdenes registradas con la placa "${plateQuery.toUpperCase()}".`}
              </p>
              {statusFilter !== 'all' && allMatchingUnfiltered.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Mostrar todas las órdenes ({allMatchingUnfiltered.length})
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {matchingPlateTasks.map((task, idx) => {
                const statusInfo = getStatusInfo(task.status);
                const priorityInfo = getPriorityInfo(task.priority);
                const plateStyle = getPlatePriorityStyle(task.priority);
                const assignedNames = getTaskAssignedNames(task, technicians) || 'Sin Asignar';
                const activeSecs = getTaskActiveWorkSeconds(task);
                const totalSecs = getTaskTotalProcessSeconds(task);
                const effectiveSecs = activeSecs > 0 ? activeSecs : totalSecs;
                const logsCount = task.logs?.length || 0;
                const latestLog = logsCount > 0 ? task.logs![logsCount - 1] : null;
                const usedPartsCount = Array.isArray(task.usedParts) ? task.usedParts.length : 0;
                const isDone = isTaskCompleted(task.status);
                const orderNum =
                  sortOrder === 'recent' ? matchingPlateTasks.length - idx : idx + 1;

                return (
                  <div
                    key={task.id}
                    className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-4 hover:border-indigo-300 dark:hover:border-indigo-700/70 transition-colors"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      {/* Left Content */}
                      <div className="space-y-2 min-w-0 flex-1">
                        {/* Top metadata row */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-[11px] font-bold text-slate-400 dark:text-zinc-500 tabular-nums">
                            Orden #{orderNum}
                          </span>
                          <span className="text-slate-300 dark:text-zinc-700">·</span>
                          {task.licensePlate && (
                            <>
                              <span
                                className={`font-mono font-bold text-[11px] px-2 py-0.5 rounded border ${plateStyle?.badgeBg || 'bg-slate-100'}`}
                              >
                                {task.licensePlate.toUpperCase()}
                              </span>
                              <span className="text-slate-300 dark:text-zinc-700">·</span>
                            </>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 font-bold px-2 py-0.5 rounded-md border text-[11px] ${
                              task.status === 'pendiente'
                                ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                : task.status === 'en_proceso'
                                ? 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30'
                                : task.status === 'pausado'
                                ? 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                            }`}
                          >
                            {task.status === 'pendiente' && <Clock className="w-3 h-3" />}
                            {task.status === 'en_proceso' && <Activity className="w-3 h-3" />}
                            {task.status === 'pausado' && <Pause className="w-3 h-3" />}
                            {isDone && <CheckCircle2 className="w-3 h-3" />}
                            <span>{statusInfo.label}</span>
                          </span>
                          <span className="text-slate-300 dark:text-zinc-700">·</span>
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            Prioridad {priorityInfo.label}
                          </span>
                          <span className="text-slate-300 dark:text-zinc-700">·</span>
                          <span className="font-mono text-[11px] text-slate-400 dark:text-zinc-500">
                            ID {task.id.slice(-8).toUpperCase()}
                          </span>
                        </div>

                        {/* Title & Description */}
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {task.title}
                          </h3>
                          {task.description && (
                            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 line-clamp-2">
                              {task.description}
                            </p>
                          )}
                        </div>

                        {/* Dates, Technicians, Time */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          <span>
                            Creada:{' '}
                            <strong className="text-slate-700 dark:text-zinc-200">
                              {formatDateShort(task.createdAt)}
                            </strong>
                          </span>
                          {task.completedAt && (
                            <>
                              <span>·</span>
                              <span>
                                Terminada:{' '}
                                <strong className="text-emerald-600 dark:text-emerald-400">
                                  {formatFullDateTime(task.completedAt)}
                                </strong>
                              </span>
                            </>
                          )}
                          <span>·</span>
                          <span>
                            Técnico(s):{' '}
                            <strong className="text-slate-700 dark:text-zinc-200">
                              {assignedNames}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>
                            Tiempo:{' '}
                            <strong className="font-mono text-slate-700 dark:text-zinc-200">
                              {formatSecondsToTime(effectiveSecs)}
                            </strong>
                          </span>
                        </div>

                        {/* Parts & Latest Technician Note */}
                        {(usedPartsCount > 0 || task.materialsUsed || latestLog) && (
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 space-y-1.5 text-xs">
                            {(usedPartsCount > 0 || task.materialsUsed) && (
                              <div className="flex items-start gap-1.5 text-slate-600 dark:text-zinc-300">
                                <Package className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <span className="line-clamp-1">
                                  {usedPartsCount > 0
                                    ? task.usedParts!
                                        .map((p) => `${p.quantity}x ${p.name}`)
                                        .join(', ')
                                    : task.materialsUsed}
                                </span>
                              </div>
                            )}

                            {latestLog && (
                              <div className="flex items-start gap-1.5 text-slate-600 dark:text-zinc-400">
                                <MessageSquare className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                                <span className="line-clamp-2">
                                  <strong className="text-slate-700 dark:text-zinc-200">
                                    {latestLog.author}:
                                  </strong>{' '}
                                  {latestLog.message}
                                  {logsCount > 1 && (
                                    <span className="ml-1.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                      (+{logsCount - 1} {logsCount - 1 === 1 ? 'nota más' : 'notas más'})
                                    </span>
                                  )}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Right Actions */}
                      <div className="flex flex-wrap md:flex-col items-center md:items-end gap-1.5 shrink-0 pt-1 md:pt-0">
                        {onSelectTask && (
                          <button
                            type="button"
                            onClick={() => onSelectTask(task)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Ver Detalle</span>
                          </button>
                        )}
                        {!isDone && onEditTask && (
                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        )}
                        {isDone && (
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 text-[11px] font-bold"
                            title="Orden cerrada • Solo lectura (Nadie puede modificar)"
                          >
                            <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Cerrada • Solo lectura</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>
              {normalizedQuery
                ? `Mostrando ${matchingPlateTasks.length} de ${kpis.total} órdenes registradas para esta búsqueda.`
                : `${plateDirectory.length} placas con historial guardado en la base de datos.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-white font-bold transition-colors cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
