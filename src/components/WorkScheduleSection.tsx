import React, { useState, useEffect } from 'react';
import {
  Clock,
  Sun,
  Moon,
  Save,
  RotateCcw,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
  CalendarClock
} from 'lucide-react';
import {
  WorkScheduleConfig,
  DEFAULT_WORK_SCHEDULE,
  getWorkScheduleConfig,
  setWorkScheduleConfig,
  getWorkHoursLabel,
  getOffHoursLabel,
  getWorkScheduleDurationMinutes,
  formatTime24To12,
  parseTimeToMinutes,
  isOutsideWorkHours,
  WORK_SCHEDULE_CHANGED_EVENT
} from '../utils/formatters';
import { saveSystemSettingToCloud } from '../services/api';

interface WorkScheduleSectionProps {
  sectionRef?: React.RefObject<HTMLDivElement | null>;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onScheduleSaved?: (schedule: WorkScheduleConfig) => void;
}

const SCHEDULE_PRESETS: Array<{ label: string; startTime: string; endTime: string; desc: string }> = [
  { label: '6:00 AM – 6:00 PM', startTime: '06:00', endTime: '18:00', desc: 'Jornada estándar (12h)' },
  { label: '7:00 AM – 5:00 PM', startTime: '07:00', endTime: '17:00', desc: 'Jornada 10h' },
  { label: '7:00 AM – 6:00 PM', startTime: '07:00', endTime: '18:00', desc: 'Jornada 11h' },
  { label: '8:00 AM – 5:00 PM', startTime: '08:00', endTime: '17:00', desc: 'Oficina / Taller 9h' },
  { label: '8:00 AM – 6:00 PM', startTime: '08:00', endTime: '18:00', desc: 'Jornada 10h' }
];

export const WorkScheduleSection: React.FC<WorkScheduleSectionProps> = ({
  sectionRef,
  isCollapsed,
  onToggleCollapsed,
  onScheduleSaved
}) => {
  const [savedSchedule, setSavedSchedule] = useState<WorkScheduleConfig>(() => getWorkScheduleConfig());
  const [draftStart, setDraftStart] = useState<string>(() => getWorkScheduleConfig().startTime);
  const [draftEnd, setDraftEnd] = useState<string>(() => getWorkScheduleConfig().endTime);
  const [draftAutoExclude, setDraftAutoExclude] = useState<boolean>(
    () => getWorkScheduleConfig().autoExcludeOffHours
  );
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Sync draft when schedule updates externally (e.g. Firestore hydration or another tab)
  useEffect(() => {
    const syncSchedule = () => {
      const latest = getWorkScheduleConfig();
      setSavedSchedule(latest);
      setDraftStart(latest.startTime);
      setDraftEnd(latest.endTime);
      setDraftAutoExclude(latest.autoExcludeOffHours);
    };
    window.addEventListener(WORK_SCHEDULE_CHANGED_EVENT, syncSchedule);
    window.addEventListener('tallertv-cloud-settings-hydrated', syncSchedule);
    return () => {
      window.removeEventListener(WORK_SCHEDULE_CHANGED_EVENT, syncSchedule);
      window.removeEventListener('tallertv-cloud-settings-hydrated', syncSchedule);
    };
  }, []);

  const draftSchedule: WorkScheduleConfig = {
    startTime: draftStart,
    endTime: draftEnd,
    autoExcludeOffHours: draftAutoExclude
  };

  const hasUnsavedChanges =
    draftStart !== savedSchedule.startTime ||
    draftEnd !== savedSchedule.endTime ||
    draftAutoExclude !== savedSchedule.autoExcludeOffHours;

  const isDefaultSchedule =
    draftStart === DEFAULT_WORK_SCHEDULE.startTime &&
    draftEnd === DEFAULT_WORK_SCHEDULE.endTime &&
    draftAutoExclude === DEFAULT_WORK_SCHEDULE.autoExcludeOffHours;

  const workMins = getWorkScheduleDurationMinutes(draftSchedule);
  const offMins = 24 * 60 - workMins;
  const formatHoursMins = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  };

  const activeWorkLabel = getWorkHoursLabel(savedSchedule);
  const draftWorkLabel = getWorkHoursLabel(draftSchedule);
  const draftOffLabel = getOffHoursLabel(draftSchedule);
  const currentlyOutside = isOutsideWorkHours(new Date(), savedSchedule);

  // Visual 24h timeline bar coordinates
  const startMin = parseTimeToMinutes(draftStart, 360);
  const endMin = parseTimeToMinutes(draftEnd, 1080);
  const isOvernight = startMin > endMin;
  const is24h = startMin === endMin;
  const startPct = (startMin / 1440) * 100;
  const endPct = (endMin / 1440) * 100;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated = setWorkScheduleConfig(draftSchedule, { emit: true, persistLocal: true });
      setSavedSchedule(updated);
      await saveSystemSettingToCloud('work_schedule', updated);
      setJustSaved(true);
      onScheduleSaved?.(updated);
      setTimeout(() => setJustSaved(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefault = async () => {
    setDraftStart(DEFAULT_WORK_SCHEDULE.startTime);
    setDraftEnd(DEFAULT_WORK_SCHEDULE.endTime);
    setDraftAutoExclude(DEFAULT_WORK_SCHEDULE.autoExcludeOffHours);
    setIsSaving(true);
    try {
      const updated = setWorkScheduleConfig(DEFAULT_WORK_SCHEDULE, { emit: true, persistLocal: true });
      setSavedSchedule(updated);
      await saveSystemSettingToCloud('work_schedule', updated);
      setJustSaved(true);
      onScheduleSaved?.(updated);
      setTimeout(() => setJustSaved(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      ref={sectionRef}
      id="admin-work-schedule-section"
      className="bg-white/80 dark:bg-zinc-900/75 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 shadow-xs transition-all"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="flex flex-wrap items-center gap-2.5 text-left cursor-pointer group"
          title={isCollapsed ? 'Expandir configuración de jornada laboral' : 'Plegar sección'}
        >
          <div className="p-2 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-500/20">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                Horario de Jornada Laboral
              </span>
              <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                {activeWorkLabel}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                  currentlyOutside
                    ? 'bg-slate-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300/60 dark:border-indigo-700/60'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-700/60'
                }`}
              >
                {currentlyOutside ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
                <span>{currentlyOutside ? 'Ahora: Fuera de jornada' : 'Ahora: En jornada'}</span>
              </span>
              {savedSchedule.autoExcludeOffHours && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-descuento activo</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Ajusta las horas de inicio y fin de labores para recalcular dinámicamente tiempos activos y pausas.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleCollapsed}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <span>{isCollapsed ? 'Configurar Horario' : 'Ocultar'}</span>
          {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Collapsible Configuration Content */}
      {!isCollapsed && (
        <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-zinc-800 space-y-4">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mr-1">
              Horarios rápidos:
            </span>
            {SCHEDULE_PRESETS.map((preset) => {
              const isSelected = draftStart === preset.startTime && draftEnd === preset.endTime;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setDraftStart(preset.startTime);
                    setDraftEnd(preset.endTime);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-slate-50 hover:bg-indigo-50 dark:bg-zinc-800 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700'
                  }`}
                  title={preset.desc}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Start & End Time Inputs + Shift Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Start Time */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 space-y-1.5">
              <label
                htmlFor="work-schedule-start-input"
                className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-zinc-200"
              >
                <span className="flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Inicio de Jornada</span>
                </span>
                <span className="font-mono text-[11px] font-black text-indigo-600 dark:text-indigo-400">
                  {formatTime24To12(draftStart)}
                </span>
              </label>
              <input
                id="work-schedule-start-input"
                type="time"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value || DEFAULT_WORK_SCHEDULE.startTime)}
                className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                Hora de apertura del taller (por defecto 6:00 AM).
              </p>
            </div>

            {/* End Time */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 space-y-1.5">
              <label
                htmlFor="work-schedule-end-input"
                className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-zinc-200"
              >
                <span className="flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Fin de Jornada</span>
                </span>
                <span className="font-mono text-[11px] font-black text-indigo-600 dark:text-indigo-400">
                  {formatTime24To12(draftEnd)}
                </span>
              </label>
              <input
                id="work-schedule-end-input"
                type="time"
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value || DEFAULT_WORK_SCHEDULE.endTime)}
                className="w-full bg-white dark:bg-zinc-900 border border-slate-300 dark:border-zinc-700 rounded-xl px-3 py-2 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                Hora de cierre del taller (por defecto 6:00 PM).
              </p>
            </div>

            {/* Live Shift Summary Card */}
            <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 flex flex-col justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900 dark:text-indigo-200">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Resumen de Turno</span>
                  </span>
                  <span className="font-mono font-black">{formatHoursMins(workMins)} laborables</span>
                </div>
                <div className="text-xs font-mono font-black text-slate-900 dark:text-white">
                  {is24h ? 'Turno continuo 24 horas' : draftWorkLabel}
                </div>
                {!is24h && (
                  <div className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                    Fuera de horario: <strong className="font-mono">{draftOffLabel}</strong> ({formatHoursMins(offMins)})
                  </div>
                )}
              </div>

              {/* 24h Visual Bar */}
              <div className="space-y-1">
                <div className="relative h-2.5 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                  {is24h ? (
                    <div className="absolute inset-0 bg-emerald-500" />
                  ) : !isOvernight ? (
                    <div
                      className="absolute top-0 bottom-0 bg-gradient-to-r from-amber-400 via-emerald-500 to-indigo-500 rounded-full"
                      style={{ left: `${startPct}%`, width: `${Math.max(1, endPct - startPct)}%` }}
                    />
                  ) : (
                    <>
                      <div
                        className="absolute top-0 bottom-0 bg-indigo-500"
                        style={{ left: `${startPct}%`, right: '0%' }}
                      />
                      <div
                        className="absolute top-0 bottom-0 bg-indigo-500"
                        style={{ left: '0%', width: `${endPct}%` }}
                      />
                    </>
                  )}
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 dark:text-zinc-500">
                  <span>12 AM</span>
                  <span>6 AM</span>
                  <span>12 PM</span>
                  <span>6 PM</span>
                  <span>12 AM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Calculation Mode Selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setDraftAutoExclude(false)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                !draftAutoExclude
                  ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/35 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  Solo pausas manuales de Fuera de Horario
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    !draftAutoExclude
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {!draftAutoExclude ? 'Activo' : 'Estándar'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                No se descuenta tiempo fuera de jornada hasta que el técnico marque pausa por{' '}
                <strong>Fuera de Horario Laboral</strong>. El horario configurado guía las alertas, sugerencias automáticas al pausar y etiquetas.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDraftAutoExclude(true)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                draftAutoExclude
                  ? 'border-cyan-500 bg-cyan-50/60 dark:bg-cyan-950/30 ring-2 ring-cyan-500/20'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  Descuento automático fuera de jornada
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    draftAutoExclude
                      ? 'bg-cyan-600 text-white'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {draftAutoExclude ? 'Activo' : 'Opcional'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                Excluye automáticamente todo tiempo que caiga en{' '}
                <strong className="font-mono">{draftOffLabel}</strong> tanto en <strong>Proceso Total</strong> como en{' '}
                <strong>Trabajo Activo</strong>, sin duplicar pausas manuales.
              </p>
            </button>
          </div>

          {/* Info & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
              <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                Al guardar, todas las órdenes activas y completadas se recalculan al instante y la configuración se sincroniza en la nube para todo el taller.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
              {justSaved && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guardado</span>
                </span>
              )}

              {!isDefaultSchedule && (
                <button
                  type="button"
                  onClick={handleResetDefault}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  title="Volver a la jornada estándar de 6:00 AM a 6:00 PM"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restablecer 6AM–6PM</span>
                </button>
              )}

              <button
                type="button"
                id="save-work-schedule-btn"
                onClick={handleSave}
                disabled={isSaving || !hasUnsavedChanges}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:pointer-events-none text-white text-xs font-black shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Guardando...' : 'Guardar Jornada'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
