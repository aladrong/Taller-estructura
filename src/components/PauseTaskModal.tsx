import React, { useState, useEffect } from 'react';
import {
  X,
  Pause,
  AlertTriangle,
  Clock,
  CloudRain,
  ShoppingCart,
  Truck,
  Hourglass,
  Wrench,
  Coffee,
  HelpCircle,
  Car,
  CheckCircle2,
  History,
  Moon
} from 'lucide-react';
import { Task } from '../types';
import {
  getTaskPauseInfo,
  OFF_HOURS_PAUSE_CATEGORY,
  getWorkHoursLabel,
  getOffHoursDefaultReason,
  getWorkScheduleConfig,
  formatTime24To12,
  isOutsideWorkHours,
  isNearWorkDayClosing
} from '../utils/formatters';

interface PauseTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  currentUserName?: string;
  onConfirmPause: (taskId: string, pauseReason: string, pauseCategory?: string) => Promise<void> | void;
  initialReason?: string;
  initialCategory?: string;
}

interface PauseReasonOption {
  id: string;
  category: string;
  label: string;
  badge: string;
  icon: React.ElementType;
  colorClass: string;
  bgClass: string;
  description: string;
  defaultText: string;
  excludesTime?: boolean;
}

export const OFF_HOURS_DEFAULT_REASON = getOffHoursDefaultReason();

function buildPauseOptions(workHoursLabel: string, offHoursDefaultReason: string): PauseReasonOption[] {
  return [
  {
    id: OFF_HOURS_PAUSE_CATEGORY,
    category: OFF_HOURS_PAUSE_CATEGORY,
    label: `Fuera de Horario Laboral (${workHoursLabel})`,
    badge: '🌙 No cuenta tiempo',
    icon: Moon,
    colorClass: 'text-indigo-300 border-indigo-500/60 hover:border-indigo-400',
    bgClass: 'bg-indigo-950/50 hover:bg-indigo-950/75',
    description: 'Horario de salida o técnico no disponible. Pausa la orden sin contar tiempo hasta reanudar.',
    defaultText: offHoursDefaultReason,
    excludesTime: true
  },
  {
    id: 'falta_pieza',
    category: 'falta_pieza',
    label: 'Falta de Refacción / Comprar Pieza',
    badge: '🛒 Refacciones',
    icon: ShoppingCart,
    colorClass: 'text-amber-400 border-amber-500/40 hover:border-amber-400',
    bgClass: 'bg-amber-950/30 hover:bg-amber-950/50',
    description: 'No hay stock en almacén; el técnico debe salir a adquirir la pieza.',
    defaultText: 'Falta de refacción en stock: Salida a comprar la pieza necesaria para la reparación.'
  },
  {
    id: 'clima_lluvia',
    category: 'clima_lluvia',
    label: 'Clima Adverso / Lluvia Intensa',
    badge: '🌧️ Clima',
    icon: CloudRain,
    colorClass: 'text-sky-400 border-sky-500/40 hover:border-sky-400',
    bgClass: 'bg-sky-950/30 hover:bg-sky-950/50',
    description: 'Lluvia torrencial o mal tiempo que retrasa el traslado o impide trabajo.',
    defaultText: 'Clima adverso: Lluvia intensa que dificulta el traslado o acceso a la ubicación.'
  },
  {
    id: 'traslado',
    category: 'traslado',
    label: 'Traslado / Desplazamiento a Ubicación',
    badge: '🚗 Traslado',
    icon: Truck,
    colorClass: 'text-cyan-400 border-cyan-500/40 hover:border-cyan-400',
    bgClass: 'bg-cyan-950/30 hover:bg-cyan-950/50',
    description: 'En camino hacia el domicilio del cliente, taller foráneo o auxilio vial.',
    defaultText: 'Desplazamiento: En traslado hacia la ubicación para atender el vehículo.'
  },
  {
    id: 'espera_cliente',
    category: 'espera_cliente',
    label: 'Espera de Autorización del Cliente',
    badge: '⏳ Cliente',
    icon: Hourglass,
    colorClass: 'text-purple-400 border-purple-500/40 hover:border-purple-400',
    bgClass: 'bg-purple-950/30 hover:bg-purple-950/50',
    description: 'En espera de aprobación de presupuesto, diagnóstico o llaves del cliente.',
    defaultText: 'En espera de respuesta o autorización del cliente para proceder.'
  },
  {
    id: 'herramienta',
    category: 'herramienta',
    label: 'Herramienta o Equipo Técnico en Uso',
    badge: '🔧 Taller',
    icon: Wrench,
    colorClass: 'text-orange-400 border-orange-500/40 hover:border-orange-400',
    bgClass: 'bg-orange-950/30 hover:bg-orange-950/50',
    description: 'Elevador, escáner automotriz o herramienta especializada temporalmente ocupada.',
    defaultText: 'En espera de disponibilidad de herramienta o equipo técnico del taller.'
  },
  {
    id: 'comida_descanso',
    category: 'comida_descanso',
    label: 'Hora de Comida / Pausa Operativa',
    badge: '🍽️ Receso',
    icon: Coffee,
    colorClass: 'text-emerald-400 border-emerald-500/40 hover:border-emerald-400',
    bgClass: 'bg-emerald-950/30 hover:bg-emerald-950/50',
    description: 'Horario programado de alimentos o pausa oficial del taller.',
    defaultText: 'Pausa operativa programada: Horario de comida / receso del técnico.'
  },
  {
    id: 'otro',
    category: 'otro',
    label: 'Otro Motivo Externo',
    badge: '✍️ Otro',
    icon: HelpCircle,
    colorClass: 'text-slate-300 border-slate-600 hover:border-slate-400',
    bgClass: 'bg-slate-800/40 hover:bg-slate-800/60',
    description: 'Causa imprevista que se detallará textualmente en el recuadro inferior.',
    defaultText: ''
  }
  ];
}

export const PauseTaskModal: React.FC<PauseTaskModalProps> = ({
  isOpen,
  onClose,
  task,
  currentUserName,
  onConfirmPause,
  initialReason,
  initialCategory
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('falta_pieza');
  const [reasonDetails, setReasonDetails] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const schedule = getWorkScheduleConfig();
  const workHoursLabel = getWorkHoursLabel(schedule);
  const offHoursDefaultReason = getOffHoursDefaultReason(schedule);
  const pauseOptions = buildPauseOptions(workHoursLabel, offHoursDefaultReason);

  useEffect(() => {
    if (task && isOpen) {
      const now = new Date();
      const activeSchedule = getWorkScheduleConfig();
      const activeLabel = getWorkHoursLabel(activeSchedule);
      const activeOffDefault = getOffHoursDefaultReason(activeSchedule);
      const activeOptions = buildPauseOptions(activeLabel, activeOffDefault);

      const isNearOrAfterClosing =
        isOutsideWorkHours(now, activeSchedule) || isNearWorkDayClosing(now, 15, activeSchedule);
      const fallbackCat = isNearOrAfterClosing ? OFF_HOURS_PAUSE_CATEGORY : 'falta_pieza';
      const resolvedCat = initialCategory || task.pauseCategory || fallbackCat;
      setSelectedCategory(resolvedCat);

      if (initialReason) {
        setReasonDetails(initialReason);
      } else if (task.pauseReason && !initialCategory) {
        setReasonDetails(task.pauseReason);
      } else {
        const defaultOpt = activeOptions.find((o) => o.id === resolvedCat);
        setReasonDetails(defaultOpt ? defaultOpt.defaultText : '');
      }
      setError('');
    }
  }, [task?.id, isOpen, initialReason, initialCategory]);

  if (!isOpen || !task) return null;

  const pauseInfo = getTaskPauseInfo(task);
  const currentTime = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true });
  const nextPauseNumber = (task.pauseCount || 0) + (task.status === 'pausado' ? 0 : 1);
  const isOffHoursSelected = selectedCategory === OFF_HOURS_PAUSE_CATEGORY;
  const outsideScheduleNow = isOutsideWorkHours(new Date(), schedule);

  const handleSelectOption = (opt: PauseReasonOption) => {
    setSelectedCategory(opt.category);
    if (!reasonDetails || pauseOptions.some((o) => o.defaultText === reasonDetails)) {
      setReasonDetails(opt.defaultText);
    }
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalReason = reasonDetails.trim();
    if (!finalReason) {
      setError('Por favor especifica el motivo o causa por la que se pausa el trabajo.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onConfirmPause(task.id, finalReason, selectedCategory);
      onClose();
    } catch (err) {
      console.error('Error confirming pause:', err);
      setError('No se pudo registrar la pausa. Intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="pause-task-modal-backdrop"
      className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/95 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center ${
                isOffHoursSelected
                  ? 'bg-indigo-500/20 border-indigo-400/40 text-indigo-300'
                  : 'bg-amber-500/15 border-amber-500/30 text-amber-400'
              }`}
            >
              {isOffHoursSelected ? <Moon className="w-5 h-5" /> : <Pause className="w-5 h-5 fill-current" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-white">
                  Pausar Orden de Trabajo
                </h3>
                <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-800 text-amber-400 border border-amber-500/30">
                  {task.licensePlate || `ID: ${task.id.slice(-6)}`}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/35">
                  <Clock className="w-3 h-3" />
                  <span>Horario Laboral: {workHoursLabel}</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Especifica si es pausa operativa o por fuera de horario laboral ({workHoursLabel}).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cancelar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Task Summary Banner */}
        <div className="px-5 py-3 bg-slate-800/50 border-b border-slate-800 flex items-center justify-between gap-2 text-xs flex-wrap">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-slate-400" />
            <span className="font-semibold text-slate-200">{task.title}</span>
          </div>
          {currentUserName && (
            <span className="text-[11px] text-slate-400 font-medium">
              Técnico responsable: <strong className="text-amber-300">{currentUserName}</strong>
            </span>
          )}
        </div>

        {/* Body Form */}
        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Dynamic Explanation Alert: Off-hours (frozen/non-counting) vs Operational pause */}
          {isOffHoursSelected ? (
            <div className="p-3.5 rounded-xl bg-indigo-500/15 border border-indigo-400/40 text-indigo-200 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
                  <span className="font-bold text-white">
                    Pausa Fuera de Horario Laboral a las {currentTime}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-200 font-mono text-[10px] font-black border border-indigo-400/40">
                  ⏱️ Tiempo Detenido (No Contabilizado)
                </span>
              </div>
              <p className="leading-relaxed text-indigo-100/90 text-[11px]">
                El horario laboral del taller es de <strong>{workHoursLabel}</strong>. Mientras esta orden permanezca pausada por <strong>Fuera de Horario Laboral</strong>, el cronómetro queda completamente congelado y <strong>este tiempo NO se contará</strong> en el tiempo activo ni en el proceso total hasta que el técnico regrese y reanude la orden.
                {outsideScheduleNow && (
                  <span className="block mt-1 text-indigo-300 font-bold">
                    🌙 Actualmente estás fuera del horario laboral ({workHoursLabel}); esta opción fue seleccionada automáticamente.
                  </span>
                )}
              </p>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-bold text-white">
                    Registrando Pausa N° {nextPauseNumber} a las {currentTime}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-black border border-amber-500/30">
                  Pausa #{nextPauseNumber}
                </span>
              </div>
              <p className="leading-relaxed text-amber-200/90 text-[11px]">
                Puedes pausar la orden <strong>cuantas veces sea necesario</strong>. Si es por salida o fuera del horario laboral (<strong>{workHoursLabel}</strong>), elige <strong>"Fuera de Horario Laboral"</strong> para que el tiempo no se contabilice.
              </p>
            </div>
          )}

          {/* Previous Pause History if exists */}
          {pauseInfo.sessions && pauseInfo.sessions.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-300 font-bold flex-wrap gap-1.5">
                <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-amber-400">
                  <History className="w-3.5 h-3.5 text-amber-400" />
                  <span>Historial de pausas ({pauseInfo.sessions.length}):</span>
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[11px] text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-500/30">
                    Operativas: {pauseInfo.formattedTime}
                  </span>
                  {pauseInfo.offHoursPauseSeconds > 0 && (
                    <span className="font-mono text-[11px] text-indigo-300 bg-indigo-950/70 px-2 py-0.5 rounded border border-indigo-500/40">
                      🌙 Fuera horario: {pauseInfo.formattedOffHoursTime} (No contado)
                    </span>
                  )}
                </div>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {pauseInfo.sessions.map((s, idx) => (
                  <div key={s.id || idx} className="p-2 rounded-lg bg-slate-900/90 border border-slate-700/70 text-[11px] flex flex-col gap-0.5">
                    <div className="flex items-center justify-between font-bold text-slate-200 gap-2 flex-wrap">
                      <span className={s.isOffHours ? 'text-indigo-300' : 'text-amber-400'}>
                        {s.isOffHours ? '🌙 ' : ''}Pausa #{idx + 1} ({s.formattedDuration})
                        {s.isOffHours && (
                          <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-indigo-500/25 text-indigo-200 border border-indigo-400/30">
                            No contabilizado
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-slate-400 text-[10px]">
                        {s.formattedPausedTime} {s.resumedAt ? `→ ${s.formattedResumedTime}` : '(En curso)'}
                      </span>
                    </div>
                    {s.reason && (
                      <p className="text-slate-400 italic text-[10px]">{s.reason}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Option Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-2 uppercase tracking-wider">
              1. Selecciona el Motivo Principal de la Pausa *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pauseOptions.map((opt) => {
                const IconComponent = opt.icon;
                const isSelected = selectedCategory === opt.category;
                const isOffOpt = Boolean(opt.excludesTime);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectOption(opt)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? isOffOpt
                          ? 'bg-indigo-500/25 border-indigo-400 ring-2 ring-indigo-400/50 shadow-md'
                          : 'bg-amber-500/20 border-amber-500 ring-2 ring-amber-500/40 shadow-md'
                        : `${opt.bgClass} ${opt.colorClass} border-slate-700/80`
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        isSelected
                          ? isOffOpt
                            ? 'bg-indigo-500 text-white font-bold'
                            : 'bg-amber-500 text-slate-950 font-bold'
                          : isOffOpt
                          ? 'bg-indigo-900/80 text-indigo-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-xs font-bold leading-tight ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                          {opt.label}
                        </span>
                        {isSelected && (
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isOffOpt ? 'text-indigo-300' : 'text-amber-400'}`} />
                        )}
                      </div>
                      {isOffOpt && (
                        <span className="inline-block mt-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-200 border border-indigo-400/40">
                          ⏱️ No cuenta tiempo de orden
                        </span>
                      )}
                      <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                        {opt.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detailed Justification Textarea */}
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
              2. Detalle o Justificación del Técnico *
            </label>
            <textarea
              id="pause-reason-details-input"
              rows={3}
              value={reasonDetails}
              onChange={(e) => {
                setReasonDetails(e.target.value);
                setError('');
              }}
              placeholder={`Ejemplo: Fuera de horario laboral (${formatTime24To12(schedule.endTime)}), se reanuda mañana a las ${formatTime24To12(schedule.startTime)} / Se requiere comprar bomba de agua...`}
              className="w-full bg-slate-800/80 border border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 leading-relaxed"
              required
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Este motivo se mostrará en el tablero del taller, en las pantallas TV y quedará registrado con fecha y hora en la bitácora.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-800 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancelar (Continuar Trabajando)
            </button>
            <button
              type="submit"
              id="confirm-pause-task-btn"
              disabled={isSubmitting}
              className={`px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2 ${
                isOffHoursSelected
                  ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {isOffHoursSelected ? <Moon className="w-4 h-4" /> : <Pause className="w-4 h-4 fill-current" />}
              <span>
                {isSubmitting
                  ? 'Guardando pausa...'
                  : isOffHoursSelected
                  ? 'Pausar Fuera de Horario (No Contar Tiempo)'
                  : 'Confirmar Pausa con este Motivo'}
              </span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
