import React, { useState, useMemo } from 'react';
import { Task, Technician, TaskPriority } from '../types';
import { TaskCard } from './TaskCard';
import { 
  X, 
  CheckCircle2, 
  Search, 
  Filter, 
  Calendar, 
  Clock, 
  Wrench, 
  UserCheck, 
  Car,
  Tag,
  ArrowUpDown,
  History,
  Eye,
  Lock
} from 'lucide-react';
import { getTaskAssignedNames, normalizeLicensePlate } from '../utils/formatters';

interface CompletedTasksModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  technicians: Technician[];
  onUpdateTaskStatus: (taskId: string, status: any) => void;
  onAddLog: (taskId: string, author: string, message: string) => void;
  onViewTaskDetail?: (task: Task) => void;
  onEditTask?: (task: Task) => void;
  onDeleteTask?: (taskId: string) => void;
  onNotifyWhatsApp?: (task: Task) => void;
  onManageParts?: (task: Task) => void;
  onViewPlateHistory?: (plate: string) => void;
}

export const CompletedTasksModal: React.FC<CompletedTasksModalProps> = ({
  isOpen,
  onClose,
  tasks,
  technicians,
  onUpdateTaskStatus,
  onAddLog,
  onViewTaskDetail,
  onEditTask,
  onDeleteTask,
  onNotifyWhatsApp,
  onManageParts,
  onViewPlateHistory
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTech, setSelectedTech] = useState('all');
  const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest'>('recent');

  const completedTasks = useMemo(() => {
    return tasks.filter((t) => t.status === 'completado' || (t.status as string) === 'cancelado');
  }, [tasks]);

  const filteredCompleted = useMemo(() => {
    return completedTasks.filter((t) => {
      // Tech filter
      if (selectedTech !== 'all') {
        const assignedIds = t.assignedToIds || (t.assignedTo ? [t.assignedTo] : []);
        if (!assignedIds.includes(selectedTech)) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const normQ = normalizeLicensePlate(searchQuery);
        const matchPlate =
          t.licensePlate?.toLowerCase().includes(q) ||
          (normQ.length > 0 && normalizeLicensePlate(t.licensePlate).includes(normQ));
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchDesc = t.description?.toLowerCase().includes(q);
        const matchTech = (t.assignedToName || getTaskAssignedNames(t, technicians)).toLowerCase().includes(q);
        const matchCategory = t.category?.toLowerCase().includes(q);
        if (!matchPlate && !matchTitle && !matchDesc && !matchTech && !matchCategory) return false;
      }

      return true;
    }).sort((a, b) => {
      const timeA = new Date(a.completedAt || a.updatedAt || a.createdAt).getTime();
      const timeB = new Date(b.completedAt || b.updatedAt || b.createdAt).getTime();
      return sortOrder === 'recent' ? timeB - timeA : timeA - timeB;
    });
  }, [completedTasks, selectedTech, searchQuery, sortOrder, technicians]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-zinc-900 w-full max-w-6xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 shadow-xs">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Archivo de Órdenes
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  {completedTasks.length} {completedTasks.length === 1 ? 'Terminada' : 'Terminadas'}
                </span>
              </div>
              <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white truncate">
                Órdenes de Trabajo Completadas
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Controls Bar */}
        <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/60 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 shrink-0">
          
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por placa, título, técnico o descripción..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Technician Filter */}
            <select
              value={selectedTech}
              onChange={(e) => setSelectedTech(e.target.value)}
              className="bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer focus:outline-none focus:border-emerald-500"
            >
              <option value="all">Todos los Técnicos</option>
              {technicians.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>

            {/* Sort Order */}
            <button
              type="button"
              onClick={() => setSortOrder(prev => prev === 'recent' ? 'oldest' : 'recent')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
              title="Cambiar orden cronológico"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <span>{sortOrder === 'recent' ? 'Más recientes' : 'Más antiguas'}</span>
            </button>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-200/80 dark:bg-zinc-800 p-0.5 rounded-xl border border-slate-200 dark:border-zinc-700">
              <button
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards' 
                    ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-xs' 
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Tarjetas
              </button>
              <button
                onClick={() => setViewMode('compact')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'compact' 
                    ? 'bg-white dark:bg-zinc-900 text-emerald-600 dark:text-emerald-400 shadow-xs' 
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Lista Compacta
              </button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {filteredCompleted.length === 0 ? (
            <div className="py-16 text-center text-slate-400 dark:text-zinc-500">
              <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-30 text-emerald-500" />
              <p className="text-sm font-semibold text-slate-600 dark:text-zinc-400">
                {searchQuery || selectedTech !== 'all' 
                  ? 'No se encontraron órdenes completadas con los filtros actuales.' 
                  : 'Aún no hay órdenes completadas en el sistema.'}
              </p>
              {(searchQuery || selectedTech !== 'all') && (
                <button
                  onClick={() => { setSearchQuery(''); setSelectedTech('all'); }}
                  className="mt-3 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCompleted.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  role="admin"
                  technicians={technicians}
                  onUpdateStatus={() => {}}
                  onAddLog={() => {}}
                  onViewDetail={onViewTaskDetail}
                  onDeleteTask={onDeleteTask}
                  onNotifyWhatsApp={onNotifyWhatsApp}
                  currentUserId="admin"
                  currentUserName="Administrador"
                />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800 bg-slate-50 dark:bg-zinc-900/40 rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden">
              {filteredCompleted.map((task) => {
                const assignedNames = task.assignedToName || getTaskAssignedNames(task, technicians);
                const completedDate = task.completedAt ? new Date(task.completedAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'Completada';

                return (
                  <div 
                    key={task.id} 
                    className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white dark:hover:bg-zinc-800/60 transition-colors"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {task.licensePlate && (
                          onViewPlateHistory ? (
                            <button
                              type="button"
                              onClick={() => onViewPlateHistory(task.licensePlate!)}
                              className="inline-flex items-center gap-1 font-mono text-xs font-black px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-400 border border-amber-500/30 transition-colors cursor-pointer"
                              title="Ver historial completo de órdenes de esta placa"
                            >
                              <span>{task.licensePlate}</span>
                              <History className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                              {task.licensePlate}
                            </span>
                          )
                        )}
                        <span
                          onClick={onViewTaskDetail ? () => onViewTaskDetail(task) : undefined}
                          className={`font-black text-sm text-slate-900 dark:text-white truncate ${
                            onViewTaskDetail ? 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors' : ''
                          }`}
                          title={onViewTaskDetail ? 'Ver todos los detalles de la tarea' : undefined}
                        >
                          {task.title}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          {completedDate}
                        </span>
                      </div>

                      {task.description && (
                        <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-1">
                          {task.description}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 dark:text-zinc-500">
                        <span>Técnico: <strong className="text-slate-700 dark:text-zinc-300">{assignedNames || 'Sin Asignar'}</strong></span>
                        <span>•</span>
                        <span>Categoría: <strong className="text-slate-700 dark:text-zinc-300">{task.category}</strong></span>
                        {task.closedByName && (
                          <>
                            <span>•</span>
                            <span>Cerrada por: <strong className="text-emerald-600 dark:text-emerald-400">{task.closedByName}</strong></span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Quick Detail, Edit or Reopen Actions */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center flex-wrap">
                      {onViewTaskDetail && (
                        <button
                          type="button"
                          onClick={() => onViewTaskDetail(task)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-2xs transition-colors cursor-pointer"
                          title="Ver todos los detalles de la tarea"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver Detalles</span>
                        </button>
                      )}
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 font-bold text-xs"
                        title="Orden cerrada • Solo lectura (Nadie puede modificar)"
                      >
                        <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Cerrada • Solo Lectura</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-100 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
          <span>Mostrando {filteredCompleted.length} de {completedTasks.length} órdenes finalizadas</span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-white font-bold transition-all cursor-pointer"
          >
            Cerrar Archivo
          </button>
        </div>
      </div>
    </div>
  );
};
