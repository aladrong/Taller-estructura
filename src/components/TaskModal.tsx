import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Task, Technician, TaskStatus, TaskPriority } from '../types';
import {
  getPlatePriorityStyle,
  getTaskAssignedTechIds,
  normalizeLicensePlate,
  getWorkScheduleConfig,
  getWorkHoursLabel,
  getOffHoursLabel,
  formatTime24To12,
  normalizeTime24,
  parseTimeToMinutes,
  getEffectiveTaskWorkSchedule,
  getTaskTechnicianScheduleKeys,
  getTechnicianWeeklyScheduleSummary,
  isTaskCompleted,
  buildRecurringWorkOrderTemplates,
  buildRecurringDescriptions,
  normalizeTemplateText,
  RecurringWorkOrderTemplate,
  RecurringDescriptionOption
} from '../utils/formatters';
import { getStoredGroupName, setStoredGroupName, formatExpectedWorkDuration } from '../utils/whatsapp';
import { X, Calendar, Tag, User, Users, Clock, AlertCircle, Car, Check, UserX, MessageCircle, MessageSquare, Send, Radio, Package, History, Sun, Moon, CalendarClock, RefreshCw, Lock, Zap, ChevronDown, ChevronUp, RotateCcw, Search, MapPin, Globe } from 'lucide-react';
import { VoiceDictationButton } from './VoiceDictationButton';

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTask: (
    taskData: Partial<Task>,
    notifyWhatsApp?: boolean,
    notifyOptions?: { sendToGroup?: boolean; groupName?: string; adminComment?: string }
  ) => Promise<void>;
  taskToEdit?: Task | null;
  technicians: Technician[];
  existingTasks?: Task[];
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onSaveTask,
  taskToEdit,
  technicians,
  existingTasks = []
}) => {
  const [licensePlate, setLicensePlate] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('pendiente');
  const [priority, setPriority] = useState<TaskPriority>('media');
  const [assignedToIds, setAssignedToIds] = useState<string[]>([]);
  const [category, setCategory] = useState('Mantenimiento');
  const [materialsUsed, setMaterialsUsed] = useState('');
  const [adminComment, setAdminComment] = useState('');
  
  // Helper to format any date string into YYYY-MM-DDTHH:mm for datetime-local input
  const toDateTimeInputFormat = (dateVal?: string | Date) => {
    if (!dateVal) return '';
    try {
      const d = typeof dateVal === 'string' ? new Date(dateVal) : dateVal;
      if (isNaN(d.getTime())) return typeof dateVal === 'string' ? dateVal.slice(0, 16) : '';
      const tzOffset = d.getTimezoneOffset() * 60000;
      return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
    } catch {
      return typeof dateVal === 'string' ? dateVal.slice(0, 16) : '';
    }
  };

  const now = new Date();
  const defaultStart = toDateTimeInputFormat(now);
  const defaultEnd = toDateTimeInputFormat(new Date(now.getTime() + 8 * 3600 * 1000));

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [scheduleMode, setScheduleMode] = useState<'default' | 'custom' | '24h'>('default');
  const [workScheduleStart, setWorkScheduleStart] = useState(() => getWorkScheduleConfig().startTime);
  const [workScheduleEnd, setWorkScheduleEnd] = useState(() => getWorkScheduleConfig().endTime);
  const [notifyViaWhatsApp, setNotifyViaWhatsApp] = useState(true);
  const [notifyTarget, setNotifyTarget] = useState<'group' | 'individual'>('group');
  const [groupName, setGroupName] = useState(() => getStoredGroupName());
  const [isSaving, setIsSaving] = useState(false);
  const [isRecurringDropdownOpen, setIsRecurringDropdownOpen] = useState(false);
  const [isQuickDescDropdownOpen, setIsQuickDescDropdownOpen] = useState(false);
  const [recurringFilterQuery, setRecurringFilterQuery] = useState('');
  const [appliedTemplateKey, setAppliedTemplateKey] = useState<string | null>(null);
  const recurringDropdownRef = useRef<HTMLDivElement | null>(null);
  const quickDescDropdownRef = useRef<HTMLDivElement | null>(null);

  const recurringTemplates = useMemo(
    () => buildRecurringWorkOrderTemplates(existingTasks, licensePlate, { onlyRecurrent: true }),
    [existingTasks, licensePlate]
  );

  const recurringDescriptions = useMemo(
    () => buildRecurringDescriptions(existingTasks, title, licensePlate, { onlyRecurrent: true }),
    [existingTasks, title, licensePlate]
  );

  const filteredRecurringTemplates = useMemo(() => {
    const q = normalizeTemplateText(recurringFilterQuery);
    if (!q) return recurringTemplates;
    return recurringTemplates.filter(
      (tpl) =>
        normalizeTemplateText(tpl.title).includes(q) ||
        normalizeTemplateText(tpl.description).includes(q) ||
        normalizeTemplateText(tpl.category).includes(q)
    );
  }, [recurringTemplates, recurringFilterQuery]);

  const assistancePresets = useMemo(
    () => filteredRecurringTemplates.filter((t) => t.isPreset),
    [filteredRecurringTemplates]
  );

  const dbRecurringTemplates = useMemo(
    () => filteredRecurringTemplates.filter((t) => !t.isPreset),
    [filteredRecurringTemplates]
  );

  const dbRecurringCount = useMemo(
    () => recurringTemplates.filter((t) => !t.isPreset).length,
    [recurringTemplates]
  );

  const selectedRecurringTemplate = useMemo(() => {
    const normCurrentTitle = normalizeTemplateText(title);
    return (
      recurringTemplates.find(
        (tpl) =>
          tpl.key === appliedTemplateKey ||
          (normCurrentTitle.length >= 3 && tpl.key === normCurrentTitle)
      ) || null
    );
  }, [recurringTemplates, appliedTemplateKey, title]);

  useEffect(() => {
    if (!isRecurringDropdownOpen && !isQuickDescDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        isRecurringDropdownOpen &&
        recurringDropdownRef.current &&
        !recurringDropdownRef.current.contains(target)
      ) {
        setIsRecurringDropdownOpen(false);
      }
      if (
        isQuickDescDropdownOpen &&
        quickDescDropdownRef.current &&
        !quickDescDropdownRef.current.contains(target)
      ) {
        setIsQuickDescDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isRecurringDropdownOpen, isQuickDescDropdownOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setIsRecurringDropdownOpen(false);
    setIsQuickDescDropdownOpen(false);
    setRecurringFilterQuery('');
    setAppliedTemplateKey(null);

    if (taskToEdit) {
      setLicensePlate(taskToEdit.licensePlate || '');
      setTitle(taskToEdit.title || '');
      setDescription(taskToEdit.description || '');
      setStatus(taskToEdit.status || 'pendiente');
      setPriority(taskToEdit.priority || 'media');
      
      const initialIds = getTaskAssignedTechIds(taskToEdit);
      setAssignedToIds(initialIds);

      setCategory(
        taskToEdit.category === 'Soporte Técnico' ? 'Soporte Técnico' : 'Mantenimiento'
      );
      setMaterialsUsed(taskToEdit.materialsUsed || '');
      setAdminComment('');
      
      if (taskToEdit.startDate) {
        setStartDate(toDateTimeInputFormat(taskToEdit.startDate));
      } else {
        setStartDate(defaultStart);
      }
      if (taskToEdit.endDate) {
        setEndDate(toDateTimeInputFormat(taskToEdit.endDate));
      } else {
        setEndDate(defaultEnd);
      }

      const globalCfg = getWorkScheduleConfig();
      if (taskToEdit.includeOffHours) {
        setScheduleMode('24h');
        setWorkScheduleStart(globalCfg.startTime);
        setWorkScheduleEnd(globalCfg.endTime);
      } else if (
        taskToEdit.workScheduleStart &&
        taskToEdit.workScheduleEnd &&
        parseTimeToMinutes(taskToEdit.workScheduleStart, -1) >= 0 &&
        parseTimeToMinutes(taskToEdit.workScheduleEnd, -1) >= 0
      ) {
        setScheduleMode('custom');
        setWorkScheduleStart(normalizeTime24(taskToEdit.workScheduleStart, globalCfg.startTime));
        setWorkScheduleEnd(normalizeTime24(taskToEdit.workScheduleEnd, globalCfg.endTime));
      } else {
        setScheduleMode('default');
        setWorkScheduleStart(globalCfg.startTime);
        setWorkScheduleEnd(globalCfg.endTime);
      }
    } else {
      // Reset for new task (Default unassigned / empty so user can assign or leave unassigned)
      const globalCfg = getWorkScheduleConfig();
      setLicensePlate('');
      setTitle('');
      setDescription('');
      setStatus('pendiente');
      setPriority('media');
      setAssignedToIds([]);
      setCategory('Mantenimiento');
      setMaterialsUsed('');
      setAdminComment('');
      setStartDate(defaultStart);
      setEndDate(defaultEnd);
      setScheduleMode('default');
      setWorkScheduleStart(globalCfg.startTime);
      setWorkScheduleEnd(globalCfg.endTime);
      setGroupName(getStoredGroupName());
      setNotifyTarget('group');
      setNotifyViaWhatsApp(true);
    }
  }, [isOpen, taskToEdit?.id]);

  if (!isOpen) return null;

  const isOrderClosed = Boolean(taskToEdit && isTaskCompleted(taskToEdit.status));

  // Available technicians for assignment (including Ernesto Durán who is Admin & Technician)
  const availableTechs = technicians;

  const toggleTechnician = (techId: string) => {
    if (isOrderClosed) return;
    setAssignedToIds((prev) =>
      prev.includes(techId) ? prev.filter((id) => id !== techId) : [...prev, techId]
    );
  };

  const selectAllTechnicians = () => {
    if (isOrderClosed) return;
    setAssignedToIds(availableTechs.map((t) => t.id));
    setNotifyTarget('group');
    setNotifyViaWhatsApp(true);
  };

  const clearTechnicians = () => {
    if (isOrderClosed) return;
    setAssignedToIds([]);
  };

  const handleApplyRecurringTemplate = (tpl: RecurringWorkOrderTemplate) => {
    if (isOrderClosed) return;
    setTitle(tpl.title);
    if (tpl.description) {
      setDescription(tpl.description);
    }
    setCategory(tpl.category);
    setPriority(tpl.priority);
    if (!materialsUsed.trim() && tpl.materialsUsed) {
      setMaterialsUsed(tpl.materialsUsed);
    }
    setAppliedTemplateKey(tpl.key);
    setIsRecurringDropdownOpen(false);
  };

  const handleApplyQuickDescription = (opt: RecurringDescriptionOption) => {
    if (isOrderClosed) return;
    setDescription(opt.text);
    if (!title.trim() && opt.sampleTitle) {
      setTitle(opt.sampleTitle);
      setCategory(opt.category);
      setPriority(opt.priority);
    }
    setIsQuickDescDropdownOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isOrderClosed) return;
    if (!title.trim()) return;

    setIsSaving(true);

    const assignedTechs = availableTechs.filter((t) => assignedToIds.includes(t.id));
    const assignedToName =
      assignedTechs.length > 0
        ? assignedTechs.map((t) => t.name).join(', ')
        : 'Sin Asignar';

    const primaryAssignedTo = assignedToIds.length > 0 ? assignedToIds[0] : '';

    const isMultipleOrAll = assignedToIds.length > 1;
    const shouldSendToGroup = isMultipleOrAll && notifyTarget === 'group';

    // Persist customized group name
    if (groupName.trim()) {
      setStoredGroupName(groupName.trim());
    }

    const resolvedScheduleStart =
      scheduleMode === 'custom' ? normalizeTime24(workScheduleStart, '06:00') : '';
    const resolvedScheduleEnd =
      scheduleMode === 'custom' ? normalizeTime24(workScheduleEnd, '18:00') : '';
    const resolvedIncludeOffHours = scheduleMode === '24h';

    try {
      await onSaveTask({
        ...(taskToEdit ? { id: taskToEdit.id } : {}),
        licensePlate: licensePlate.trim(),
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        assignedTo: primaryAssignedTo,
        assignedToIds,
        assignedToName,
        category,
        materialsUsed: materialsUsed.trim(),
        startDate,
        endDate,
        workScheduleStart: resolvedScheduleStart,
        workScheduleEnd: resolvedScheduleEnd,
        includeOffHours: resolvedIncludeOffHours
      }, notifyViaWhatsApp && assignedToIds.length > 0, {
        sendToGroup: shouldSendToGroup,
        groupName: groupName.trim(),
        adminComment: adminComment.trim() || undefined
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden max-h-[90vh] flex flex-col">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-zinc-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isOrderClosed ? 'bg-emerald-500' : 'bg-indigo-500'}`} />
            {isOrderClosed ? 'Orden Cerrada (Solo Lectura)' : taskToEdit ? 'Editar Tarea' : 'Registrar Nueva Tarea'}
          </h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-sm">
          {isOrderClosed && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-start gap-2">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>Esta orden de trabajo ya fue cerrada y bloqueada en modo solo lectura. Nadie (ni administrador ni técnico) puede modificarla.</span>
            </div>
          )}
          <fieldset disabled={isOrderClosed} className="space-y-4 disabled:opacity-80">
          
          {/* License Plate / Custom Identifier - Optional with Dynamic Priority Color */}
          {(() => {
            const plateStyle = getPlatePriorityStyle(priority);
            return (
              <div className="bg-slate-50 dark:bg-zinc-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-zinc-700/80 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 uppercase tracking-wider">
                    <Car className="w-4 h-4 text-indigo-500" />
                    <span>Placa / Identificador / Código</span>
                    <span className="text-[11px] font-normal text-slate-400 dark:text-zinc-400 lowercase tracking-normal">(opcional)</span>
                  </label>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${plateStyle?.badgeBg || 'bg-slate-100'}`}>
                    Placa {plateStyle?.label || 'Baja (Verde)'}
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Ej: P-382-910, UNIDAD-04, SERVICIO-82, MESA-2, FOLIO-102..."
                    value={licensePlate}
                    onChange={(e) => setLicensePlate(e.target.value)}
                    className={`w-full rounded-xl px-3.5 py-2.5 font-mono font-bold text-base uppercase tracking-wider focus:outline-hidden border-2 shadow-xs transition-all ${
                      priority === 'urgente'
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100 border-rose-500 focus:border-rose-600'
                        : priority === 'alta'
                        ? 'bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-100 border-orange-500 focus:border-orange-600'
                        : priority === 'media'
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 border-amber-400 dark:border-amber-500 focus:border-amber-500'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 border-emerald-500 focus:border-emerald-600'
                    }`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  <strong>No es obligatorio.</strong> Puedes escribir una placa de vehículo, número de unidad, código o cualquier título identificador.
                </p>
                {!taskToEdit &&
                  normalizeLicensePlate(licensePlate).length >= 2 &&
                  (() => {
                    const normInput = normalizeLicensePlate(licensePlate);
                    const priorForPlate = existingTasks.filter(
                      (t) => normalizeLicensePlate(t.licensePlate) === normInput
                    );
                    if (priorForPlate.length === 0) return null;
                    const completedCount = priorForPlate.filter((t) => t.status === 'completado').length;
                    return (
                      <div className="flex items-start gap-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800/70 px-3 py-2 text-[11px] text-indigo-800 dark:text-indigo-200">
                        <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <span>
                          Esta placa ya tiene{' '}
                          <strong>
                            {priorForPlate.length} {priorForPlate.length === 1 ? 'orden previa' : 'órdenes previas'}
                          </strong>
                          {completedCount > 0 ? ` (${completedCount} terminada${completedCount === 1 ? '' : 's'})` : ''}.
                          {' '}Se agregará como una <strong>nueva orden independiente</strong> en el historial sin reemplazar ni borrar las anteriores.
                        </span>
                      </div>
                    );
                  })()}
              </div>
            );
          })()}

          {/* Recurring Work Orders & Assistance Dropdown (Asistencia Local / Internacional + DB Recurrentes) */}
          {!isOrderClosed && (
            <div ref={recurringDropdownRef} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Asistencia y Órdenes Recurrentes</span>
                </label>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                  {dbRecurringCount > 0
                    ? `Local / Internacional + ${dbRecurringCount} recurrente${dbRecurringCount === 1 ? '' : 's'}`
                    : 'Asistencia Local / Internacional'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsRecurringDropdownOpen((prev) => !prev)}
                aria-expanded={isRecurringDropdownOpen}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                  isRecurringDropdownOpen
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 ring-2 ring-indigo-500/20'
                    : selectedRecurringTemplate
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700 hover:border-indigo-400'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {selectedRecurringTemplate?.key === 'asistencia local' ? (
                    <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : selectedRecurringTemplate?.key === 'asistencia internacional' ? (
                    <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  ) : (
                    <Zap className="w-4 h-4 text-indigo-500 shrink-0" />
                  )}
                  <span
                    className={`truncate text-xs font-semibold ${
                      selectedRecurringTemplate
                        ? 'text-indigo-950 dark:text-indigo-100'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {selectedRecurringTemplate
                      ? selectedRecurringTemplate.title
                      : 'Seleccionar Asistencia Local, Internacional u Orden Recurrente...'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedRecurringTemplate && selectedRecurringTemplate.count > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300">
                      {selectedRecurringTemplate.count}x
                    </span>
                  )}
                  {isRecurringDropdownOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  )}
                </div>
              </button>

              {isRecurringDropdownOpen && (
                <div className="bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-800/80 rounded-xl shadow-lg overflow-hidden">
                  {recurringTemplates.length > 5 && (
                    <div className="p-2 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/80">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={recurringFilterQuery}
                          onChange={(e) => setRecurringFilterQuery(e.target.value)}
                          placeholder="Buscar asistencia u orden recurrente..."
                          className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800">
                    {/* Tipo de Asistencia */}
                    {assistancePresets.length > 0 && (
                      <div className="p-2 space-y-1">
                        <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Tipo de Asistencia
                        </div>
                        {assistancePresets.map((tpl) => {
                          const isSelected = selectedRecurringTemplate?.key === tpl.key;
                          const isLocal = tpl.key === 'asistencia local';
                          return (
                            <button
                              key={tpl.key}
                              type="button"
                              onClick={() => handleApplyRecurringTemplate(tpl)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-indigo-600 text-white'
                                  : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`p-1.5 rounded-lg shrink-0 ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : isLocal
                                      ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                                  }`}
                                >
                                  {isLocal ? (
                                    <MapPin className="w-3.5 h-3.5" />
                                  ) : (
                                    <Globe className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold truncate">{tpl.title}</div>
                                  <div
                                    className={`text-[11px] truncate ${
                                      isSelected
                                        ? 'text-indigo-100'
                                        : 'text-slate-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {tpl.description
                                      ? tpl.description
                                      : `${tpl.category} • Prioridad ${tpl.priority}`}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {tpl.count > 0 && (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      isSelected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                                    }`}
                                  >
                                    {tpl.count}x
                                  </span>
                                )}
                                {isSelected && <Check className="w-3.5 h-3.5" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Órdenes Recurrentes en BD (solo repetidas 2+ veces) */}
                    <div className="p-2 space-y-1">
                      <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                        Órdenes Recurrentes en BD ({dbRecurringTemplates.length})
                      </div>
                      {dbRecurringTemplates.length === 0 ? (
                        <p className="px-2.5 py-2 text-[11px] text-slate-500 dark:text-zinc-400">
                          {recurringFilterQuery.trim()
                            ? `No hay órdenes recurrentes que coincidan con "${recurringFilterQuery}".`
                            : 'Aún no hay órdenes repetidas en la base de datos (solo se listan las recurrentes de 2 o más veces).'}
                        </p>
                      ) : (
                        dbRecurringTemplates.map((tpl) => {
                          const isSelected = selectedRecurringTemplate?.key === tpl.key;
                          return (
                            <button
                              key={tpl.key}
                              type="button"
                              onClick={() => handleApplyRecurringTemplate(tpl)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                                isSelected
                                  ? 'bg-indigo-600 text-white'
                                  : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-semibold truncate">{tpl.title}</div>
                                {tpl.description && (
                                  <div
                                    className={`text-[11px] line-clamp-1 ${
                                      isSelected
                                        ? 'text-indigo-100'
                                        : 'text-slate-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {tpl.description}
                                  </div>
                                )}
                                <div
                                  className={`text-[10px] ${
                                    isSelected
                                      ? 'text-indigo-100'
                                      : 'text-slate-400 dark:text-zinc-500'
                                  }`}
                                >
                                  {tpl.category} • Prioridad {tpl.priority}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                {tpl.matchesCurrentPlate && (
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                      isSelected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                                    }`}
                                  >
                                    Placa
                                  </span>
                                )}
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                                  }`}
                                >
                                  {tpl.count}x
                                </span>
                                {isSelected && <Check className="w-3.5 h-3.5" />}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Título de la Tarea <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Revisión de Red WiFi o Mantenimiento de Pantallas"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (appliedTemplateKey) setAppliedTemplateKey(null);
              }}
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-medium"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Descripción Detallada
              </label>
              {!isOrderClosed && (
                <div className="flex items-center gap-1.5">
                  {description.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDescription('')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Limpiar</span>
                    </button>
                  )}
                  <VoiceDictationButton
                    compact
                    label="Dictar"
                    onTranscript={(transcribed) => {
                      setDescription((prev) => (prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed));
                    }}
                  />
                </div>
              )}
            </div>

            {!isOrderClosed && recurringDescriptions.length > 0 && (
              <div ref={quickDescDropdownRef} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setIsQuickDescDropdownOpen((prev) => !prev)}
                  aria-expanded={isQuickDescDropdownOpen}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all ${
                    isQuickDescDropdownOpen
                      ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-400 dark:border-amber-600'
                      : 'bg-slate-50 dark:bg-zinc-800/70 border-slate-200 dark:border-zinc-700 hover:border-indigo-400 dark:hover:border-indigo-600'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                      Descripciones recurrentes ({recurringDescriptions.length})
                    </span>
                  </span>
                  {isQuickDescDropdownOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  )}
                </button>

                {isQuickDescDropdownOpen && (
                  <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl shadow-lg max-h-56 overflow-y-auto p-1.5 space-y-1">
                    {recurringDescriptions.slice(0, 20).map((opt) => {
                      const isActive = normalizeTemplateText(description) === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleApplyQuickDescription(opt)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                            isActive
                              ? 'bg-indigo-600 text-white'
                              : opt.matchesCurrentTitle || opt.matchesCurrentPlate
                              ? 'bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40 text-slate-800 dark:text-slate-100'
                              : 'hover:bg-indigo-50/80 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-medium leading-snug line-clamp-2">
                              {opt.text}
                            </p>
                            {opt.sampleTitle && (
                              <span
                                className={`block text-[10px] truncate ${
                                  isActive
                                    ? 'text-indigo-100'
                                    : 'text-slate-400 dark:text-zinc-500'
                                }`}
                              >
                                Orden: {opt.sampleTitle}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            {(opt.matchesCurrentTitle || opt.matchesCurrentPlate) && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : 'bg-amber-200/80 dark:bg-amber-800/70 text-amber-900 dark:text-amber-100'
                                }`}
                              >
                                {opt.matchesCurrentTitle ? 'Sugerida' : 'Placa'}
                              </span>
                            )}
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300'
                              }`}
                            >
                              {opt.count}x
                            </span>
                            {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <textarea
              rows={3}
              placeholder="O escribe aquí una descripción personalizada para esta orden de trabajo..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500"
            />
          </div>

          {/* Materiales y Repuestos Utilizados */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-indigo-500" />
              <span>Materiales / Repuestos Utilizados (Notas)</span>
            </label>
            <textarea
              rows={2}
              placeholder="Escribe notas de los materiales o repuestos utilizados (ej: 4L Aceite sintético 5W30, Filtro de aceite, Pastillas de frenos)..."
              value={materialsUsed}
              onChange={(e) => setMaterialsUsed(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 text-xs"
            />
          </div>

          {/* Comentario del Administrador (opcional — útil al crear, editar o cerrar la orden) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-emerald-500" />
                <span>Comentario del Administrador (opcional)</span>
              </label>
              <VoiceDictationButton
                variant="emerald"
                compact
                label="Dictar Comentario"
                onTranscript={(transcribed) => {
                  setAdminComment((prev) => (prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed));
                }}
              />
            </div>
            <textarea
              rows={2}
              placeholder="Agrega un comentario, observación o nota de cierre firmada como Administrador (se guardará en la bitácora y reportes)..."
              value={adminComment}
              onChange={(e) => setAdminComment(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-emerald-300/70 dark:border-emerald-700/70 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-emerald-500 text-xs resize-y"
            />
          </div>

          {/* Status & Priority Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Estatus
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-medium"
              >
                <option value="pendiente">Pendiente (Amber)</option>
                <option value="en_proceso">En Proceso (Cyan/Blue)</option>
                <option value="pausado">Pausado (Tiempo detenido - Amarillo)</option>
                <option value="completado">Completado (Emerald)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Prioridad
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-medium"
              >
                <option value="baja">Baja</option>
                <option value="media">Media</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente 🔥</option>
              </select>
            </div>
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              Categoría del Trabajo
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 font-medium"
            >
              <option value="Mantenimiento">Mantenimiento</option>
              <option value="Soporte Técnico">Soporte Técnico</option>
            </select>
          </div>

          {/* Multiple Technician Assignment Section */}
          <div className="bg-slate-50 dark:bg-zinc-800/60 p-4 rounded-xl border border-slate-200 dark:border-zinc-700/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 uppercase tracking-wider">
                <Users className="w-4 h-4 text-indigo-500" />
                <span>Técnicos Asignados</span>
              </label>

              <div className="flex items-center gap-2">
                {assignedToIds.length > 0 ? (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    {assignedToIds.length} {assignedToIds.length === 1 ? 'técnico seleccionado' : 'técnicos seleccionados'}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                    <UserX className="w-3 h-3" />
                    Sin Asignar (Pendiente)
                  </span>
                )}
              </div>
            </div>

            {/* Quick Action Buttons: Unassigned / Select All */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={clearTechnicians}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold transition-all border ${
                  assignedToIds.length === 0
                    ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                    : 'bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-amber-400 hover:text-amber-600'
                }`}
              >
                <UserX className="w-3.5 h-3.5" />
                <span>🚫 No asignado (Asignar después)</span>
              </button>

              <button
                type="button"
                onClick={selectAllTechnicians}
                className="py-2 px-3 rounded-xl text-xs font-medium bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors shrink-0"
              >
                Asignar a todos
              </button>
            </div>

            {/* Technician Check Cards Grid */}
            {availableTechs.length === 0 ? (
              <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white/70 dark:bg-zinc-900/60 text-xs text-slate-500 dark:text-zinc-400 text-center">
                No hay técnicos registrados todavía. Puedes crear la orden como <strong>Sin Asignar</strong> o agregar técnicos desde el panel Administrador.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {availableTechs.map((tech) => {
                  const isSelected = assignedToIds.includes(tech.id);
                  return (
                    <div
                      key={tech.id}
                      onClick={() => toggleTechnician(tech.id)}
                      className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer select-none transition-all ${
                        isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-500 dark:border-indigo-500 shadow-xs ring-1 ring-indigo-500'
                          : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 hover:border-indigo-300 dark:hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-xs"
                          style={{ backgroundColor: tech.avatarColor || '#4f46e5' }}
                        >
                          {tech.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold truncate ${isSelected ? 'text-indigo-950 dark:text-indigo-100' : 'text-slate-800 dark:text-zinc-200'}`}>
                            {tech.name}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                            {tech.specialty}
                          </p>
                        </div>
                      </div>

                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-zinc-600 bg-slate-50 dark:bg-zinc-800'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              💡 Puedes marcar <strong>uno o varios técnicos</strong> para colaborar en la misma tarea, o seleccionar <strong>No asignado</strong> para asignarla posteriormente desde el panel.
            </p>
          </div>

          {/* Horario Laboral Asignado al Técnico (Automático con rotación semanal y sábados alternos) */}
          {(() => {
            const globalCfg = getWorkScheduleConfig();
            const defaultLabel = getWorkHoursLabel(globalCfg);
            const defaultOffLabel = getOffHoursLabel(globalCfg);
            const customLabel = `${formatTime24To12(workScheduleStart)} - ${formatTime24To12(workScheduleEnd)}`;
            const customStartMins = parseTimeToMinutes(workScheduleStart, 360);
            const customEndMins = parseTimeToMinutes(workScheduleEnd, 1080);
            const isCustomOvernight = customStartMins > customEndMins;
            const isCustom24h = customStartMins === customEndMins;

            const selectedTechObjs = availableTechs.filter((t) => assignedToIds.includes(t.id));
            const previewTaskForAuto: Partial<Task> = {
              assignedToIds,
              assignedToName: selectedTechObjs.map((t) => t.name).join(', ')
            };
            const autoTechKeys = getTaskTechnicianScheduleKeys(previewTaskForAuto);
            const autoTechSummaries = autoTechKeys.map((k) => getTechnicianWeeklyScheduleSummary(k));
            const autoEffective = getEffectiveTaskWorkSchedule(previewTaskForAuto);

            const presets = [
              { label: '6 AM – 3 PM', start: '06:00', end: '15:00' },
              { label: '7 AM – 4 PM', start: '07:00', end: '16:00' },
              { label: '7 AM – 5 PM', start: '07:00', end: '17:00' },
              { label: '8 AM – 5 PM', start: '08:00', end: '17:00' },
              { label: '9 AM – 6 PM', start: '09:00', end: '18:00' },
              { label: '6 PM – 6 AM (Nocturno)', start: '18:00', end: '06:00' }
            ];

            return (
              <div className="bg-indigo-50/60 dark:bg-indigo-950/25 p-4 rounded-xl border border-indigo-200/90 dark:border-indigo-800/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 uppercase tracking-wider">
                    <CalendarClock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Horario Laboral del Técnico</span>
                  </label>
                  <span className="text-[11px] font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200 border border-indigo-300/70 dark:border-indigo-700/70">
                    {scheduleMode === '24h'
                      ? 'Continuo 24h'
                      : scheduleMode === 'custom'
                      ? isCustom24h
                        ? 'Continuo 24h'
                        : `Manual • ${customLabel}`
                      : autoTechSummaries.length > 0
                      ? `Auto • ${autoEffective.label}`
                      : `Estándar • ${defaultLabel}`}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setScheduleMode('default')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      scheduleMode === 'default'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs ring-2 ring-indigo-400/40'
                        : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Automático</span>
                    </div>
                    <p className={`text-[10px] mt-0.5 leading-snug ${scheduleMode === 'default' ? 'text-indigo-100' : 'text-slate-500 dark:text-zinc-400'}`}>
                      {autoTechSummaries.length > 0
                        ? 'Aplica turno, rotación semanal y sábados del técnico.'
                        : `Según técnico asignado (base ${defaultLabel}).`}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleMode('custom')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      scheduleMode === 'custom'
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs ring-2 ring-indigo-400/40'
                        : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Horario Manual</span>
                    </div>
                    <p className={`text-[10px] mt-0.5 leading-snug ${scheduleMode === 'custom' ? 'text-indigo-100' : 'text-slate-500 dark:text-zinc-400'}`}>
                      Define un turno manual fijo para esta orden.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setScheduleMode('24h')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      scheduleMode === '24h'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-xs ring-2 ring-amber-400/40'
                        : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <Moon className="w-3.5 h-3.5 shrink-0" />
                      <span>Fuera de Horario</span>
                    </div>
                    <p className={`text-[10px] mt-0.5 leading-snug ${scheduleMode === '24h' ? 'text-slate-900/90' : 'text-slate-500 dark:text-zinc-400'}`}>
                      Autorizado 24h: suma noches, sábados y domingos.
                    </p>
                  </button>
                </div>

                {scheduleMode === 'default' && autoTechSummaries.length > 0 && (
                  <div className="pt-2 border-t border-indigo-200/80 dark:border-indigo-800/60 space-y-2 animate-fadeIn">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                        <Sun className="w-3 h-3" />
                        <span>Horario Automático Detectado (Esta Semana)</span>
                      </span>
                      {autoTechSummaries.length > 1 && (
                        <span className="text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                          Combinado: {autoEffective.label}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {autoTechSummaries.map((info) => (
                        <div
                          key={info.key}
                          className="bg-white/90 dark:bg-zinc-900/90 border border-indigo-200/80 dark:border-indigo-800/60 rounded-lg px-3 py-2 flex flex-col gap-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {info.displayName}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                {info.weekdayDaysPrefix}: {info.weekdayLabel}
                              </span>
                              {info.fridayLabel && (
                                <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                                  {info.fridayLabel}
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  info.worksThisSaturday
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
                                }`}
                              >
                                {info.thisSaturdayLabel}
                              </span>
                            </div>
                          </div>
                          {info.nextWeekLabel && (
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                              <RefreshCw className="w-2.5 h-2.5 text-indigo-500 shrink-0" />
                              <span>{info.nextWeekLabel}</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {scheduleMode === 'custom' && (
                  <div className="pt-2 border-t border-indigo-200/80 dark:border-indigo-800/60 space-y-2.5 animate-fadeIn">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                        Turnos rápidos:
                      </span>
                      {presets.map((p) => {
                        const active = workScheduleStart === p.start && workScheduleEnd === p.end;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setWorkScheduleStart(p.start);
                              setWorkScheduleEnd(p.end);
                            }}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-200 mb-1">
                          Hora de Entrada ({formatTime24To12(workScheduleStart)})
                        </label>
                        <input
                          type="time"
                          value={workScheduleStart}
                          onChange={(e) => setWorkScheduleStart(e.target.value || '06:00')}
                          className="w-full bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-zinc-200 mb-1">
                          Hora de Salida ({formatTime24To12(workScheduleEnd)})
                        </label>
                        <input
                          type="time"
                          value={workScheduleEnd}
                          onChange={(e) => setWorkScheduleEnd(e.target.value || '18:00')}
                          className="w-full bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80 leading-relaxed">
                  {scheduleMode === '24h' ? (
                    <>
                      <strong>Modo continuo 24h activado:</strong> el proceso total contará todas las horas corridas (incluyendo horario nocturno, sábados y domingos).
                    </>
                  ) : scheduleMode === 'custom' ? (
                    isCustom24h ? (
                      <>
                        <strong>Hora de entrada y salida iguales:</strong> se contará como turno continuo de 24 horas.
                      </>
                    ) : (
                      <>
                        <strong>{isCustomOvernight ? 'Turno nocturno manual:' : 'Solo horas manuales asignadas:'}</strong> el proceso total únicamente sumará entre{' '}
                        <strong className="font-mono">{customLabel}</strong>. Las horas fuera de este horario se omiten por completo.
                      </>
                    )
                  ) : autoTechSummaries.length > 0 ? (
                    <>
                      <strong>Cálculo automático activo:</strong> solo se suman las horas dentro del turno asignado de cada técnico (incluyendo rotación semanal de parejas y sábados alternos). Noches, domingos y sábados libres se omiten como si no existieran.
                    </>
                  ) : (
                    <>
                      <strong>Automático por técnico:</strong> selecciona un técnico arriba para aplicar su horario semanal y sábados alternos automáticamente. Sin técnico asignado se usa <strong className="font-mono">{defaultLabel}</strong> (no suma <strong className="font-mono">{defaultOffLabel}</strong>).
                    </>
                  )}
                </p>
              </div>
            );
          })()}

          {/* Start Date & End Date Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Fecha y Hora de Inicio
              </label>
              <input
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 text-xs font-medium cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Fecha y Hora de Finalización
              </label>
              <input
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-hidden focus:border-blue-500 text-xs font-medium cursor-pointer"
              />
            </div>
          </div>

          {/* Expected Work Duration Preview (working hours only unless 24h mode is active) */}
          {(() => {
            const selectedTechObjs = availableTechs.filter((t) => assignedToIds.includes(t.id));
            const previewTaskForDuration: Partial<Task> = {
              assignedToIds,
              assignedToName: selectedTechObjs.map((t) => t.name).join(', '),
              workScheduleStart: scheduleMode === 'custom' ? normalizeTime24(workScheduleStart, '06:00') : '',
              workScheduleEnd: scheduleMode === 'custom' ? normalizeTime24(workScheduleEnd, '18:00') : '',
              includeOffHours: scheduleMode === '24h'
            };
            const expectedDuration = formatExpectedWorkDuration(
              startDate,
              endDate,
              undefined,
              previewTaskForDuration
            );
            if (!expectedDuration) return null;
            const effectivePreviewSchedule = getEffectiveTaskWorkSchedule(
              previewTaskForDuration,
              startDate ? new Date(startDate) : new Date()
            );

            return (
              <div className="bg-amber-500/10 dark:bg-amber-950/30 p-3 rounded-xl border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs animate-fadeIn">
                <div className="min-w-0">
                  <span className="text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>Tiempo estipulado (horas laborales):</span>
                  </span>
                  <span className="block text-[10.5px] text-amber-700/85 dark:text-amber-300/80 mt-0.5 pl-5.5">
                    {scheduleMode === '24h'
                      ? 'Modo continuo 24h activo (incluye horario nocturno y fines de semana).'
                      : `Solo suma horas trabajadas (${effectivePreviewSchedule.label}); se omiten noches y días libres.`}
                  </span>
                </div>
                <span className="font-black text-amber-700 dark:text-amber-300 bg-amber-100/90 dark:bg-amber-900/50 px-2.5 py-1 rounded-md shadow-2xs shrink-0 self-end sm:self-center">
                  {expectedDuration}
                </span>
              </div>
            );
          })()}

          {/* WhatsApp Notification Toggle Option */}
          {assignedToIds.length > 0 && (
            <div className="bg-emerald-50/90 dark:bg-emerald-950/40 p-3.5 rounded-xl border border-emerald-300/80 dark:border-emerald-800 space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <MessageCircle className="w-4 h-4 fill-white text-emerald-600" />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="wa-notify-check" className="text-xs font-black text-slate-900 dark:text-zinc-100 cursor-pointer block">
                      Notificar por WhatsApp al guardar
                    </label>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      {assignedToIds.length >= 2
                        ? `Hay ${assignedToIds.length} técnicos implicados en el trabajo. Elige cómo deseas notificarlos:`
                        : 'Abre el chat directo de WhatsApp con los datos de la orden listos.'}
                    </p>
                  </div>
                </div>
                <input
                  id="wa-notify-check"
                  type="checkbox"
                  checked={notifyViaWhatsApp}
                  onChange={(e) => setNotifyViaWhatsApp(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0 accent-emerald-600"
                />
              </div>

              {/* Multiple Technicians (2 or more): Group vs Individual Selector */}
              {notifyViaWhatsApp && assignedToIds.length >= 2 && (
                <div className="pt-2.5 border-t border-emerald-200 dark:border-emerald-800/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Opciones de Envío ({assignedToIds.length} técnicos implicados)</span>
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      2 o más técnicos
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNotifyTarget('group')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        notifyTarget === 'group'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-400/50'
                          : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-emerald-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" />
                          <span>Enviar a {groupName || 'grupo electricistas'}</span>
                        </span>
                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${notifyTarget === 'group' ? 'bg-white/25 text-white' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'}`}>
                          Recomendado
                        </span>
                      </div>
                      <p className={`text-[10px] leading-snug ${notifyTarget === 'group' ? 'text-emerald-100' : 'text-slate-500 dark:text-zinc-400'}`}>
                        1 solo mensaje para que los {assignedToIds.length} técnicos lo vean de una sola vez en el grupo.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNotifyTarget('individual')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        notifyTarget === 'individual'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-400/50'
                          : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-emerald-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5" />
                          <span>Enviar individual (1 por 1)</span>
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${notifyTarget === 'individual' ? 'bg-white/25 text-white' : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'}`}>
                          Separado
                        </span>
                      </div>
                      <p className={`text-[10px] leading-snug ${notifyTarget === 'individual' ? 'text-emerald-100' : 'text-slate-500 dark:text-zinc-400'}`}>
                        Abre el chat de cada uno de los {assignedToIds.length} técnicos para enviar por separado.
                      </p>
                    </button>
                  </div>

                  {notifyTarget === 'group' && (
                    <div className="flex items-center gap-2 bg-white dark:bg-zinc-900 px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800/70 shadow-xs">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                        Grupo de WhatsApp:
                      </span>
                      <input
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="grupo electricistas"
                        className="bg-transparent text-xs font-black text-emerald-800 dark:text-emerald-300 focus:outline-none w-full"
                      />
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 whitespace-nowrap hidden sm:inline">
                        (Predeterminado: grupo electricistas)
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          </fieldset>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-xs transition-colors"
            >
              {isOrderClosed ? 'Cerrar' : 'Cancelar'}
            </button>
            {!isOrderClosed && (
              <button
                type="submit"
                disabled={isSaving || !title.trim()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-xs shadow-md transition-all active:scale-95"
              >
                {isSaving ? 'Guardando...' : taskToEdit ? 'Guardar Cambios' : 'Crear Tarea'}
              </button>
            )}
          </div>

        </form>
      </div>
    </div>
  );
};
