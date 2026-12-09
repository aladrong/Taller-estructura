import {
  Task,
  TaskStatus,
  TaskPriority,
  Technician,
  UserRole,
  GlobalCloseStatus,
  PauseSession,
  TechnicianTimeBreakdownItem,
  TaskTeamTimeBreakdown,
  CANONICAL_TECHNICIAN_NAMES
} from '../types';

/**
 * Normalizes task IDs to canonical format
 */
export function normalizeTaskId(id?: string | null): string {
  if (!id) return '';
  const trimmed = String(id).trim();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) {
    return `task-${trimmed}`;
  }
  return trimmed;
}

/**
 * Normalizes vehicle license plate strings for comparison and deduplication
 */
export function normalizeLicensePlate(plate?: string | null): string {
  if (!plate) return '';
  return String(plate).toUpperCase().replace(/[\s\-_]/g, '').trim();
}

/**
 * Determines whether a task status represents a closed/completed state (normalizing Spanish/English variants).
 */
export function isTaskCompleted(status?: TaskStatus | string | null): boolean {
  const norm = (status || '').toLowerCase().trim();
  return (
    norm === 'completado' ||
    norm === 'completada' ||
    norm === 'completadas' ||
    norm === 'terminado' ||
    norm === 'terminada' ||
    norm === 'completed' ||
    norm === 'cerrado' ||
    norm === 'cerrada' ||
    norm === 'cancelado' ||
    norm === 'cancelada'
  );
}

export const WORK_HOURS_START = 6; // Default 6:00 AM
export const WORK_HOURS_END = 18; // Default 6:00 PM
export const WORK_HOURS_LABEL = '6:00 AM - 6:00 PM';
export const OFF_HOURS_PAUSE_CATEGORY = 'fuera_horario_laboral';
export const WORK_SCHEDULE_STORAGE_KEY = 'tallertv_work_schedule_v1';
export const WORK_SCHEDULE_CHANGED_EVENT = 'tallertv-work-schedule-changed';

export interface WorkScheduleConfig {
  startTime: string; // "HH:MM" 24-hour format, default "06:00"
  endTime: string;   // "HH:MM" 24-hour format, default "18:00"
  autoExcludeOffHours: boolean; // When true, intervals outside [startTime, endTime] are auto-excluded in calculations
}

export const DEFAULT_WORK_SCHEDULE: WorkScheduleConfig = {
  startTime: '06:00',
  endTime: '18:00',
  autoExcludeOffHours: true
};

let cachedWorkSchedule: WorkScheduleConfig | null = null;

/**
 * Parses an "HH:MM" time string into total minutes from midnight (0..1439).
 */
export function parseTimeToMinutes(timeStr?: string | null, fallbackMinutes = 360): number {
  if (!timeStr || typeof timeStr !== 'string') return fallbackMinutes;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallbackMinutes;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

/**
 * Normalizes an "HH:MM" string to zero-padded 24-hour format.
 */
export function normalizeTime24(timeStr?: string | null, fallback = '06:00'): string {
  const mins = parseTimeToMinutes(timeStr, -1);
  if (mins < 0) return fallback;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Formats an "HH:MM" 24-hour string into a human-friendly 12-hour label (e.g. "6:00 AM", "6:00 PM").
 */
export function formatTime24To12(timeStr?: string | null): string {
  const mins = parseTimeToMinutes(timeStr, 360);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Validates and normalizes a raw work schedule object.
 */
export function sanitizeWorkSchedule(raw?: Partial<WorkScheduleConfig> | null): WorkScheduleConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WORK_SCHEDULE };
  }
  return {
    startTime: normalizeTime24(raw.startTime, DEFAULT_WORK_SCHEDULE.startTime),
    endTime: normalizeTime24(raw.endTime, DEFAULT_WORK_SCHEDULE.endTime),
    autoExcludeOffHours: raw.autoExcludeOffHours === undefined ? true : Boolean(raw.autoExcludeOffHours)
  };
}

/**
 * Reads the currently active WorkScheduleConfig from memory / localStorage.
 */
export function getWorkScheduleConfig(): WorkScheduleConfig {
  if (cachedWorkSchedule) return cachedWorkSchedule;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(WORK_SCHEDULE_STORAGE_KEY);
      if (raw) {
        cachedWorkSchedule = sanitizeWorkSchedule(JSON.parse(raw));
        return cachedWorkSchedule;
      }
    } catch {
      // Fall back to defaults
    }
  }
  cachedWorkSchedule = { ...DEFAULT_WORK_SCHEDULE };
  return cachedWorkSchedule;
}

/**
 * Updates the active WorkScheduleConfig, persists to localStorage, and notifies all views.
 */
export function setWorkScheduleConfig(
  patch: Partial<WorkScheduleConfig>,
  options: { emit?: boolean; persistLocal?: boolean } = {}
): WorkScheduleConfig {
  const { emit = true, persistLocal = true } = options;
  const current = getWorkScheduleConfig();
  const next = sanitizeWorkSchedule({ ...current, ...patch });
  cachedWorkSchedule = next;

  if (persistLocal && typeof window !== 'undefined') {
    try {
      localStorage.setItem(WORK_SCHEDULE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  if (emit && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORK_SCHEDULE_CHANGED_EVENT, { detail: next }));
  }

  return next;
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === WORK_SCHEDULE_STORAGE_KEY) {
      cachedWorkSchedule = null;
      const updated = getWorkScheduleConfig();
      window.dispatchEvent(new CustomEvent(WORK_SCHEDULE_CHANGED_EVENT, { detail: updated }));
    }
  });
}

/**
 * Returns the formatted working hours range label (e.g. "6:00 AM - 6:00 PM").
 */
export function getWorkHoursLabel(schedule?: WorkScheduleConfig): string {
  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  return `${formatTime24To12(cfg.startTime)} - ${formatTime24To12(cfg.endTime)}`;
}

/**
 * Returns the formatted off-hours range label (e.g. "6:00 PM - 6:00 AM").
 */
export function getOffHoursLabel(schedule?: WorkScheduleConfig): string {
  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  return `${formatTime24To12(cfg.endTime)} - ${formatTime24To12(cfg.startTime)}`;
}

/**
 * Returns total working shift length in minutes (handles standard daytime & overnight shifts).
 */
export function getWorkScheduleDurationMinutes(schedule?: WorkScheduleConfig): number {
  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  const startMins = parseTimeToMinutes(cfg.startTime, 360);
  const endMins = parseTimeToMinutes(cfg.endTime, 1080);
  if (startMins === endMins) return 24 * 60;
  return startMins < endMins ? endMins - startMins : 24 * 60 - startMins + endMins;
}

/**
 * Returns the dynamic default reason text for "Fuera de Horario Laboral" pauses.
 */
export function getOffHoursDefaultReason(schedule?: WorkScheduleConfig): string {
  const label = getWorkHoursLabel(schedule);
  return `Fuera de horario laboral (Horario: ${label}). Horario de salida o técnico ausente; el tiempo de la orden queda pausado sin contabilizar.`;
}

/**
 * Checks if a pause category or reason corresponds to "Fuera de Horario Laboral".
 * Time spent in this pause is frozen and MUST NOT be counted in the work order's active or total process time.
 */
export function isOffHoursPause(category?: string | null, reason?: string | null): boolean {
  const cat = (category || '').toLowerCase().trim();
  if (cat === OFF_HOURS_PAUSE_CATEGORY || cat === 'fuera_horario') return true;
  const text = (reason || '').toLowerCase();
  return (
    text.includes('fuera de horario') ||
    text.includes('fuera horario laboral') ||
    text.includes('horario de salida') ||
    text.includes('fin de jornada')
  );
}

/**
 * Checks if the given Date (defaults to now) is outside the configured working schedule.
 * Supports automatic per-technician rotating schedules (including off-Saturdays & Sundays),
 * daytime shifts (e.g. 06:00 - 18:00), and overnight shifts (e.g. 20:00 - 06:00).
 */
export function isOutsideWorkHours(
  date: Date = new Date(),
  schedule?: WorkScheduleConfig | EffectiveTaskWorkSchedule
): boolean {
  if (
    schedule &&
    'isAutoTechSchedule' in schedule &&
    schedule.isAutoTechSchedule &&
    Array.isArray(schedule.techKeys) &&
    schedule.techKeys.length > 0
  ) {
    const currentMins = date.getHours() * 60 + date.getMinutes();
    for (const key of schedule.techKeys) {
      const win = getTechnicianDailyWorkWindow(key, date);
      if (!win) continue;
      const startMins = parseTimeToMinutes(win.startTime, 360);
      const endMins = parseTimeToMinutes(win.endTime, 1080);
      if (startMins === endMins) return false;
      if (startMins < endMins) {
        if (currentMins >= startMins && currentMins < endMins) return false;
      } else {
        if (currentMins >= startMins || currentMins < endMins) return false;
      }
    }
    return true;
  }

  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  const startMins = parseTimeToMinutes(cfg.startTime, 360);
  const endMins = parseTimeToMinutes(cfg.endTime, 1080);
  if (startMins === endMins) return false; // 24h continuous shift
  const currentMins = date.getHours() * 60 + date.getMinutes();
  if (startMins < endMins) {
    return currentMins < startMins || currentMins >= endMins;
  }
  // Overnight shift: working hours are [startMins..1440) U [0..endMins)
  return currentMins >= endMins && currentMins < startMins;
}

/**
 * Checks if the given Date is within `thresholdMinutes` before the configured end-of-shift time.
 */
export function isNearWorkDayClosing(
  date: Date = new Date(),
  thresholdMinutes = 15,
  schedule?: WorkScheduleConfig
): boolean {
  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  const startMins = parseTimeToMinutes(cfg.startTime, 360);
  const endMins = parseTimeToMinutes(cfg.endTime, 1080);
  if (startMins === endMins) return false;
  const currentMins = date.getHours() * 60 + date.getMinutes();
  const minsUntilEnd = (endMins - currentMins + 1440) % 1440;
  return minsUntilEnd > 0 && minsUntilEnd <= thresholdMinutes;
}

/**
 * Checks whether a task is currently paused specifically due to being outside working hours.
 */
export function isTaskOffHoursPaused(task?: Partial<Task> | null): boolean {
  if (!task || task.status !== 'pausado') return false;
  return isOffHoursPause(task.pauseCategory, task.pauseReason);
}

export type TechnicianScheduleKey =
  | 'fernando'
  | 'kevin'
  | 'alejandra'
  | 'jonathan'
  | 'marvin'
  | 'cristian'
  | 'geovanni'
  | 'alex';

// Anchor week: Monday Nov 23, 2026 -> Saturday Nov 28, 2026 (week parity = true)
// - Fernando: L-V 7:00 AM - 4:00 PM | Sáb alterno (Sáb 28 Nov SÍ)
// - Kevin: L-J 7:00 AM - 5:00 PM | Viernes 8:00 AM - 5:00 PM | Sábados y domingos libres
// - Alejandra: L-V 8:00 AM - 5:00 PM | Sáb alterno (Sáb 28 Nov NO)
// - Jonathan: L-V 8:00 AM - 4:00 PM | Todos los sábados 8:00 AM - 12:00 PM
// - Marvin & Cristian: Semana A (Sáb 28 Nov) 6:00 AM - 3:00 PM, Sáb NO | Semana B 9:00 AM - 6:00 PM, Sáb SÍ
// - Geovanni & Alex: Semana A (Sáb 28 Nov) 9:00 AM - 6:00 PM, Sáb SÍ | Semana B 6:00 AM - 3:00 PM, Sáb NO
const SCHEDULE_ANCHOR_MONDAY_UTC_MS = Date.UTC(2026, 10, 23);

const TECHNICIAN_SCHEDULE_DISPLAY_NAMES: Record<TechnicianScheduleKey, string> = {
  fernando: 'Fernando Rosales',
  kevin: 'Kevin Guardado',
  alejandra: 'Alejandra Rivera',
  jonathan: 'Jonathan Jimenez',
  marvin: 'Marvin Quintanilla',
  cristian: 'Cristian Urrutia',
  geovanni: 'Geovanni Herrera',
  alex: 'Alexander Sanchez'
};

export interface ScheduleWeekInfo {
  weekOffset: number;
  isAnchorWeekParity: boolean; // true = week of Sat Nov 28, 2026; false = alternating week (Sat Dec 5, 2026)
  mondayDate: Date;
  saturdayDate: Date;
  saturdayDateLabel: string;
}

export function getScheduleWeekInfo(date: Date = new Date()): ScheduleWeekInfo {
  const dayOfWeek = date.getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = (dayOfWeek + 6) % 7;
  const mondayUtcMs = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate() - offsetFromMonday);
  const weekOffset = Math.round((mondayUtcMs - SCHEDULE_ANCHOR_MONDAY_UTC_MS) / (7 * 86400000));
  const isAnchorWeekParity = ((weekOffset % 2) + 2) % 2 === 0;
  const mondayDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() - offsetFromMonday, 12, 0, 0, 0);
  const saturdayDate = new Date(date.getFullYear(), date.getMonth(), date.getDate() - offsetFromMonday + 5, 12, 0, 0, 0);
  const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const saturdayDateLabel = `Sáb ${saturdayDate.getDate()} ${monthNames[saturdayDate.getMonth()]}`;
  return {
    weekOffset,
    isAnchorWeekParity,
    mondayDate,
    saturdayDate,
    saturdayDateLabel
  };
}

/**
 * Maps a technician ID or display name to its automatic schedule profile key.
 */
export function resolveTechnicianScheduleKey(idOrName?: string | null): TechnicianScheduleKey | null {
  if (!idOrName) return null;
  const raw = String(idOrName).trim().toLowerCase();
  if (!raw || raw === 'unassigned' || raw === 'sin asignar') return null;

  if (raw === 'tech-6374') return 'fernando';
  if (raw === 'tech-1') return 'kevin';
  if (raw === 'tech-2') return 'alejandra';
  if (raw === 'tech-3') return 'jonathan';
  if (raw === 'tech-2778') return 'marvin';
  if (raw === 'tech-4') return 'cristian';
  if (raw === 'tech-2004') return 'geovanni';
  if (raw === 'tech-1543') return 'alex';

  const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (norm.includes('fernando') || norm.includes('rosales')) return 'fernando';
  if (norm.includes('kevin') || norm.includes('guardado')) return 'kevin';
  if (norm.includes('alejandra') || norm.includes('rivera')) return 'alejandra';
  if (norm.includes('jonathan') || norm.includes('jimenez')) return 'jonathan';
  if (norm.includes('marvin') || norm.includes('quintanilla')) return 'marvin';
  if (norm.includes('cristian') || norm.includes('christian') || norm.includes('urrutia')) return 'cristian';
  if (norm.includes('geovanni') || norm.includes('giovanni') || norm.includes('geovani') || norm.includes('herrera')) return 'geovanni';
  if (norm.includes('alexander') || /\balex\b/.test(norm) || norm.includes('sanchez')) return 'alex';

  return null;
}

/**
 * Extracts unique automatic technician schedule keys assigned to a task (by IDs and/or names).
 */
export function getTaskTechnicianScheduleKeys(task?: Partial<Task> | null): TechnicianScheduleKey[] {
  if (!task) return [];
  const keys: TechnicianScheduleKey[] = [];
  const addToken = (token?: string | null) => {
    const key = resolveTechnicianScheduleKey(token);
    if (key && !keys.includes(key)) keys.push(key);
  };

  if (Array.isArray(task.assignedToIds)) {
    task.assignedToIds.forEach(addToken);
  }
  if (task.assignedTo && task.assignedTo !== 'unassigned') {
    task.assignedTo.split(',').forEach(addToken);
  }
  if (task.assignedToName && task.assignedToName.toLowerCase() !== 'sin asignar') {
    task.assignedToName.split(',').forEach(addToken);
  }
  return keys;
}

/**
 * Returns the exact working window { startTime, endTime } for a technician on a specific local calendar date,
 * or null if the technician does not work on that day (Sundays, Kevin's Saturdays, alternating off-Saturdays).
 */
export function getTechnicianDailyWorkWindow(
  techKey: TechnicianScheduleKey,
  date: Date
): { startTime: string; endTime: string } | null {
  const dayOfWeek = date.getDay(); // 0=Sun, 1=Mon..5=Fri, 6=Sat
  if (dayOfWeek === 0) return null; // Domingos no se trabaja

  const { isAnchorWeekParity } = getScheduleWeekInfo(date);
  const isFriday = dayOfWeek === 5;
  const isSaturday = dayOfWeek === 6;

  switch (techKey) {
    case 'fernando':
      if (isSaturday) {
        // Viene un sábado sí y uno no (Sáb 28 Nov SÍ viene)
        return isAnchorWeekParity ? { startTime: '07:00', endTime: '16:00' } : null;
      }
      return { startTime: '07:00', endTime: '16:00' };

    case 'kevin':
      if (isSaturday) return null; // Sábados y domingos libres
      if (isFriday) return { startTime: '08:00', endTime: '17:00' }; // Viernes 8:00 AM - 5:00 PM
      return { startTime: '07:00', endTime: '17:00' }; // Lunes a Jueves 7:00 AM - 5:00 PM

    case 'alejandra':
      if (isSaturday) {
        // Trabaja un sábado sí y uno no (Sáb 28 Nov NO viene)
        return !isAnchorWeekParity ? { startTime: '08:00', endTime: '17:00' } : null;
      }
      return { startTime: '08:00', endTime: '17:00' };

    case 'jonathan':
      if (isSaturday) {
        // Viene todos los sábados de 8:00 AM a 12:00 PM
        return { startTime: '08:00', endTime: '12:00' };
      }
      return { startTime: '08:00', endTime: '16:00' };

    case 'marvin':
    case 'cristian':
      // Semana A (Sáb 28 Nov): 6:00 AM - 3:00 PM y Sáb NO viene
      // Semana B (otra semana): 9:00 AM - 6:00 PM y Sáb SÍ viene
      if (isAnchorWeekParity) {
        if (isSaturday) return null;
        return { startTime: '06:00', endTime: '15:00' };
      }
      return { startTime: '09:00', endTime: '18:00' };

    case 'geovanni':
    case 'alex':
      // Semana A (Sáb 28 Nov): 9:00 AM - 6:00 PM y Sáb SÍ vienen
      // Semana B (otra semana): 6:00 AM - 3:00 PM y Sáb NO vienen
      if (isAnchorWeekParity) {
        return { startTime: '09:00', endTime: '18:00' };
      }
      if (isSaturday) return null;
      return { startTime: '06:00', endTime: '15:00' };

    default:
      return null;
  }
}

export interface TechnicianWeeklyScheduleSummary {
  key: TechnicianScheduleKey;
  displayName: string;
  weekdayStart: string;
  weekdayEnd: string;
  weekdayDaysPrefix: string;
  weekdayLabel: string;
  fridayLabel?: string;
  worksThisSaturday: boolean;
  thisSaturdayDateLabel: string;
  thisSaturdayLabel: string;
  saturdayRuleLabel: string;
  isRotatingPair: boolean;
  nextWeekLabel?: string;
  worksToday: boolean;
  todayLabel: string;
}

/**
 * Returns a complete weekly summary for a technician's automatic schedule (for UI display in TaskModal, etc.).
 */
export function getTechnicianWeeklyScheduleSummary(
  techKey: TechnicianScheduleKey,
  date: Date = new Date()
): TechnicianWeeklyScheduleSummary {
  const weekInfo = getScheduleWeekInfo(date);
  const weekdayWin = getTechnicianDailyWorkWindow(techKey, weekInfo.mondayDate) || {
    startTime: '06:00',
    endTime: '18:00'
  };
  const fridayDate = new Date(
    weekInfo.mondayDate.getFullYear(),
    weekInfo.mondayDate.getMonth(),
    weekInfo.mondayDate.getDate() + 4,
    12,
    0,
    0,
    0
  );
  const fridayWin = getTechnicianDailyWorkWindow(techKey, fridayDate);
  const satWin = getTechnicianDailyWorkWindow(techKey, weekInfo.saturdayDate);
  const todayWin = getTechnicianDailyWorkWindow(techKey, date);

  const nextMonday = new Date(
    weekInfo.mondayDate.getFullYear(),
    weekInfo.mondayDate.getMonth(),
    weekInfo.mondayDate.getDate() + 7,
    12,
    0,
    0,
    0
  );
  const nextSaturday = new Date(
    weekInfo.saturdayDate.getFullYear(),
    weekInfo.saturdayDate.getMonth(),
    weekInfo.saturdayDate.getDate() + 7,
    12,
    0,
    0,
    0
  );
  const nextWeekdayWin = getTechnicianDailyWorkWindow(techKey, nextMonday);
  const nextSatWin = getTechnicianDailyWorkWindow(techKey, nextSaturday);

  const hasDifferentFriday = Boolean(
    fridayWin &&
      (fridayWin.startTime !== weekdayWin.startTime || fridayWin.endTime !== weekdayWin.endTime)
  );
  const weekdayDaysPrefix = hasDifferentFriday ? 'L-J' : 'L-V';
  const weekdayLabel = `${formatTime24To12(weekdayWin.startTime)} - ${formatTime24To12(weekdayWin.endTime)}`;
  const fridayLabel =
    hasDifferentFriday && fridayWin
      ? `Vie: ${formatTime24To12(fridayWin.startTime)} - ${formatTime24To12(fridayWin.endTime)}`
      : undefined;
  const worksThisSaturday = Boolean(satWin);
  const isRotatingPair =
    techKey === 'marvin' || techKey === 'cristian' || techKey === 'geovanni' || techKey === 'alex';

  let saturdayRuleLabel = 'Sábado alterno';
  if (techKey === 'kevin') {
    saturdayRuleLabel = 'Sábados y domingos libres';
  } else if (techKey === 'jonathan') {
    saturdayRuleLabel = 'Todos los sábados (8:00 AM - 12:00 PM)';
  }

  let thisSaturdayLabel: string;
  if (techKey === 'kevin') {
    thisSaturdayLabel = 'Sáb y Dom: Libres';
  } else if (satWin) {
    thisSaturdayLabel = `${weekInfo.saturdayDateLabel}: SÍ (${formatTime24To12(satWin.startTime)} - ${formatTime24To12(satWin.endTime)})`;
  } else {
    thisSaturdayLabel = `${weekInfo.saturdayDateLabel}: NO viene`;
  }

  let nextWeekLabel: string | undefined;
  if (isRotatingPair && nextWeekdayWin) {
    const nextRange = `${formatTime24To12(nextWeekdayWin.startTime)} - ${formatTime24To12(nextWeekdayWin.endTime)}`;
    nextWeekLabel = `Próx. semana rota a ${nextRange} (${nextSatWin ? 'Sáb SÍ' : 'Sáb NO'})`;
  } else if (techKey === 'fernando' || techKey === 'alejandra') {
    nextWeekLabel = nextSatWin ? 'Próx. sábado: SÍ viene' : 'Próx. sábado: NO viene';
  }

  return {
    key: techKey,
    displayName: TECHNICIAN_SCHEDULE_DISPLAY_NAMES[techKey],
    weekdayStart: weekdayWin.startTime,
    weekdayEnd: weekdayWin.endTime,
    weekdayDaysPrefix,
    weekdayLabel,
    fridayLabel,
    worksThisSaturday,
    thisSaturdayDateLabel: weekInfo.saturdayDateLabel,
    thisSaturdayLabel,
    saturdayRuleLabel,
    isRotatingPair,
    nextWeekLabel,
    worksToday: Boolean(todayWin),
    todayLabel: todayWin
      ? `${formatTime24To12(todayWin.startTime)} - ${formatTime24To12(todayWin.endTime)}`
      : 'Día libre'
  };
}

export interface EffectiveTaskWorkSchedule extends WorkScheduleConfig {
  isCustom: boolean;
  isAutoTechSchedule: boolean;
  includeOffHours: boolean;
  isOffDayToday: boolean;
  techKeys: TechnicianScheduleKey[];
  label: string;
  offHoursLabel: string;
  saturdayNote?: string;
}

/**
 * Resolves the effective working schedule for a specific work order.
 * - If admin enabled `includeOffHours` (24h / authorized off-hours work): counts all hours.
 * - If admin assigned a manual custom schedule (`workScheduleStart` & `workScheduleEnd`):
 *   ONLY counts hours within that shift; outside hours are treated as if they do not exist.
 * - Otherwise, if assigned to technician(s) with automatic schedules (Fernando, Kevin, Alejandra,
 *   Jonathan, Marvin/Cristian, Geovanni/Alex): applies their exact day-by-day shift, alternating
 *   Saturdays, Sunday exclusion, and automatic weekly shift rotation for pairs.
 * - Otherwise (unassigned / other): uses the workshop default schedule (6:00 AM - 6:00 PM) and
 *   ALWAYS excludes off-hours (6:00 PM - 6:00 AM) automatically.
 */
export function getEffectiveTaskWorkSchedule(
  task?: Partial<Task> | null,
  referenceDate: Date = new Date()
): EffectiveTaskWorkSchedule {
  const globalCfg = getWorkScheduleConfig();

  if (task?.includeOffHours) {
    return {
      startTime: '00:00',
      endTime: '00:00',
      autoExcludeOffHours: false,
      isCustom: true,
      isAutoTechSchedule: false,
      includeOffHours: true,
      isOffDayToday: false,
      techKeys: [],
      label: 'Continuo 24h',
      offHoursLabel: 'Ninguno'
    };
  }

  const hasCustomStart = Boolean(
    task?.workScheduleStart && parseTimeToMinutes(task.workScheduleStart, -1) >= 0
  );
  const hasCustomEnd = Boolean(
    task?.workScheduleEnd && parseTimeToMinutes(task.workScheduleEnd, -1) >= 0
  );

  if (hasCustomStart && hasCustomEnd) {
    const startTime = normalizeTime24(task!.workScheduleStart, globalCfg.startTime);
    const endTime = normalizeTime24(task!.workScheduleEnd, globalCfg.endTime);
    const is24h = startTime === endTime;
    const cfg: WorkScheduleConfig = {
      startTime,
      endTime,
      autoExcludeOffHours: !is24h
    };
    return {
      ...cfg,
      isCustom: true,
      isAutoTechSchedule: false,
      includeOffHours: is24h,
      isOffDayToday: false,
      techKeys: [],
      label: is24h ? 'Continuo 24h' : getWorkHoursLabel(cfg),
      offHoursLabel: is24h ? 'Ninguno' : getOffHoursLabel(cfg)
    };
  }

  const techKeys = getTaskTechnicianScheduleKeys(task);
  if (techKeys.length > 0) {
    const weekInfo = getScheduleWeekInfo(referenceDate);
    const todayWindows = techKeys
      .map((k) => getTechnicianDailyWorkWindow(k, referenceDate))
      .filter((w): w is { startTime: string; endTime: string } => Boolean(w));
    const weekdayWindows = techKeys
      .map((k) => getTechnicianDailyWorkWindow(k, weekInfo.mondayDate))
      .filter((w): w is { startTime: string; endTime: string } => Boolean(w));
    const saturdayWindows = techKeys
      .map((k) => getTechnicianDailyWorkWindow(k, weekInfo.saturdayDate))
      .filter((w): w is { startTime: string; endTime: string } => Boolean(w));

    const unionBounds = (wins: Array<{ startTime: string; endTime: string }>) => {
      const minStart = Math.min(...wins.map((w) => parseTimeToMinutes(w.startTime, 360)));
      const maxEnd = Math.max(...wins.map((w) => parseTimeToMinutes(w.endTime, 1080)));
      const toHHMM = (mins: number) =>
        `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      return { startTime: toHHMM(minStart), endTime: toHHMM(maxEnd) };
    };

    const isOffDayToday = todayWindows.length === 0;
    const displayBounds =
      todayWindows.length > 0
        ? unionBounds(todayWindows)
        : weekdayWindows.length > 0
        ? unionBounds(weekdayWindows)
        : { startTime: globalCfg.startTime, endTime: globalCfg.endTime };

    const cfg: WorkScheduleConfig = {
      startTime: displayBounds.startTime,
      endTime: displayBounds.endTime,
      autoExcludeOffHours: true
    };

    const saturdayNote =
      saturdayWindows.length > 0
        ? `${weekInfo.saturdayDateLabel}: SÍ (${getWorkHoursLabel({
            ...unionBounds(saturdayWindows),
            autoExcludeOffHours: true
          })})`
        : `${weekInfo.saturdayDateLabel}: NO viene`;

    return {
      ...cfg,
      isCustom: false,
      isAutoTechSchedule: true,
      includeOffHours: false,
      isOffDayToday,
      techKeys,
      label: isOffDayToday ? `Día libre (${getWorkHoursLabel(cfg)})` : getWorkHoursLabel(cfg),
      offHoursLabel: isOffDayToday ? 'Día no laboral' : getOffHoursLabel(cfg),
      saturdayNote
    };
  }

  const isGlobal24h = globalCfg.startTime === globalCfg.endTime;
  const cfg: WorkScheduleConfig = {
    startTime: globalCfg.startTime,
    endTime: globalCfg.endTime,
    autoExcludeOffHours: !isGlobal24h
  };
  return {
    ...cfg,
    isCustom: false,
    isAutoTechSchedule: false,
    includeOffHours: isGlobal24h,
    isOffDayToday: false,
    techKeys: [],
    label: isGlobal24h ? 'Continuo 24h' : getWorkHoursLabel(cfg),
    offHoursLabel: isGlobal24h ? 'Ninguno' : getOffHoursLabel(cfg)
  };
}

/**
 * Robust deduplication of tasks list ensuring no duplicated or copied work orders
 * strictly by canonical task ID.
 * NOTE: Multiple distinct work orders CAN share the same vehicle license plate
 * (e.g., recurring visits), so we NEVER collapse or overwrite tasks by license plate.
 */
export function deduplicateTasks<T extends Partial<Task>>(tasksList: T[]): T[] {
  const byId = new Map<string, T>();

  for (const t of tasksList) {
    if (!t || !t.id) continue;
    const canId = normalizeTaskId(t.id);

    if (byId.has(canId)) {
      const existing = byId.get(canId)!;
      const timeExisting = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const timeNew = new Date(t.updatedAt || t.createdAt || 0).getTime();

      const isCandidateAssigned =
        (t.assignedTo && t.assignedTo !== 'unassigned') ||
        (t.assignedToIds && t.assignedToIds.length > 0);
      const isExistingAssigned =
        (existing.assignedTo && existing.assignedTo !== 'unassigned') ||
        (existing.assignedToIds && existing.assignedToIds.length > 0);

      const candidateCompleted = isTaskCompleted(t.status);
      const existingCompleted = isTaskCompleted(existing.status);

      let useIncomingAsPrimary = timeNew > timeExisting;
      if (timeNew === timeExisting) {
        const isCandidateProgressed =
          ((t.status === 'en_proceso' || candidateCompleted) && existing.status === 'pendiente') ||
          (candidateCompleted && !existingCompleted);
        useIncomingAsPrimary = isCandidateProgressed || (isCandidateAssigned && !isExistingAssigned);
      }

      const primary = useIncomingAsPrimary ? t : existing;
      const secondary = useIncomingAsPrimary ? existing : t;

      const mergedLogs = [...(secondary.logs || []), ...(primary.logs || [])].filter(
        (log, idx, arr) =>
          log && arr.findIndex((l) => (l?.id && log.id ? l.id === log.id : l === log)) === idx
      );

      // Respect explicit completedTechIds on primary (including empty array when sub-tasks are reopened)
      const resolvedCompletedTechIds = Array.isArray(primary.completedTechIds)
        ? primary.completedTechIds
        : secondary.completedTechIds;

      const updated: T = {
        ...secondary,
        ...primary,
        id: existing.id || t.id || canId,
        logs: mergedLogs,
        ...(Array.isArray(resolvedCompletedTechIds) ? { completedTechIds: resolvedCompletedTechIds } : {}),
        usedParts:
          Array.isArray(primary.usedParts) && primary.usedParts.length > 0
            ? primary.usedParts
            : secondary.usedParts,
        pauseSessions:
          Array.isArray(primary.pauseSessions) && primary.pauseSessions.length > 0
            ? primary.pauseSessions
            : secondary.pauseSessions,
        updatedAt: primary.updatedAt || secondary.updatedAt || new Date().toISOString()
      };

      // Never allow {...secondary, ...primary} to resurrect stale pause or completion metadata
      if (!isTaskCompleted(updated.status)) {
        delete (updated as any).completedAt;
        delete (updated as any).closedByTechId;
        delete (updated as any).closedByName;
      }
      if (updated.status === 'pendiente' || updated.status === 'en_proceso') {
        delete (updated as any).pausedAt;
        delete (updated as any).pauseReason;
        delete (updated as any).pauseCategory;
      }
      if (updated.status === 'pendiente') {
        delete (updated as any).lastResumedAt;
      }

      byId.set(canId, updated);
    } else {
      byId.set(canId, t);
    }
  }

  return Array.from(byId.values());
}

export function formatDateShort(dateString?: string): string {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch (e) {
    return dateString;
  }
}

export function formatTimeOnly(dateString?: string): string {
  if (!dateString) return '-';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch (e) {
    return dateString;
  }
}

export function isOverdue(
  endDateString?: string | null,
  currentStatus?: TaskStatus | string | null,
  task?: Partial<Task> | null
): boolean {
  if (!endDateString) return false;
  if (isTaskCompleted(currentStatus)) return false;
  if (task && isTaskOffHoursPaused(task)) return false;
  const end = new Date(endDateString).getTime();
  if (isNaN(end)) return false;
  const offHoursMs = task ? getTaskOffHoursPauseSeconds(task) * 1000 : 0;
  return Date.now() > end + offHoursMs;
}

export interface StatusInfo {
  label: string;
  badgeBg: string;
  dotBg: string;
  cardBorder: string;
  iconColor: string;
  hex: string;
  barColor: string;
}

export function getStatusInfo(status?: TaskStatus | string | null): StatusInfo {
  const norm = (status || '').toLowerCase().trim();
  switch (norm) {
    case 'completado':
    case 'completada':
    case 'completadas':
    case 'terminado':
    case 'terminada':
    case 'completed':
      return {
        label: 'Completado',
        badgeBg: 'bg-lime-500/20 text-lime-800 dark:text-lime-300 border-lime-500/40',
        dotBg: 'bg-lime-400',
        cardBorder: 'hover:border-lime-500/50 border-t-lime-400',
        iconColor: 'text-lime-400',
        hex: '#a3e635',
        barColor: 'bg-lime-400'
      };
    case 'en_proceso':
    case 'en proceso':
    case 'en-proceso':
    case 'in_progress':
    case 'in progress':
      return {
        label: 'En Proceso',
        badgeBg: 'bg-sky-400/20 text-sky-800 dark:text-sky-200 border-sky-400/40',
        dotBg: 'bg-sky-300 animate-pulse',
        cardBorder: 'hover:border-sky-400/50 border-t-sky-300',
        iconColor: 'text-sky-300',
        hex: '#38bdf8',
        barColor: 'bg-sky-300'
      };
    case 'pausado':
    case 'pausada':
    case 'paused':
      return {
        label: 'Pausado',
        badgeBg: 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40',
        dotBg: 'bg-amber-400',
        cardBorder: 'hover:border-amber-500/50 border-t-amber-400',
        iconColor: 'text-amber-400',
        hex: '#f59e0b',
        barColor: 'bg-amber-400'
      };
    case 'pendiente':
    case 'pending':
    default:
      return {
        label: 'Pendiente',
        badgeBg: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/40',
        dotBg: 'bg-yellow-400',
        cardBorder: 'hover:border-yellow-500/50 border-t-yellow-400',
        iconColor: 'text-yellow-400',
        hex: '#facc15',
        barColor: 'bg-yellow-400'
      };
  }
}

export interface PriorityInfo {
  label: string;
  badgeBg: string;
  icon: string;
}

export function getPriorityInfo(priority?: TaskPriority | string | null): PriorityInfo {
  const norm = (priority || '').toLowerCase().trim();
  switch (norm) {
    case 'urgente':
    case 'urgent':
      return {
        label: 'Urgente 🔥',
        badgeBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40 font-bold',
        icon: 'AlertTriangle'
      };
    case 'alta':
    case 'alto':
    case 'high':
      return {
        label: 'Alta',
        badgeBg: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30 font-semibold',
        icon: 'ArrowUpCircle'
      };
    case 'baja':
    case 'bajo':
    case 'low':
      return {
        label: 'Baja',
        badgeBg: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
        icon: 'ArrowDownCircle'
      };
    case 'media':
    case 'medio':
    case 'medium':
    default:
      return {
        label: 'Media',
        badgeBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border-indigo-500/20',
        icon: 'MinusCircle'
      };
  }
}

/**
 * Helper to get license plate background, border, and contrast colors based on task priority
 * - Baja: Verde (Green)
 * - Media: Amarillo (Yellow/Amber)
 * - Alta: Naranja (Orange)
 * - Urgente: Rojo (Red / Fiery alert)
 */
export interface PlatePriorityStyle {
  badgeBg: string;
  carIcon: string;
  dotColor: string;
  textColor: string;
  borderClass: string;
  label: string;
}

export function getPlatePriorityStyle(priority?: TaskPriority | string | null): PlatePriorityStyle {
  const norm = (priority || '').toLowerCase().trim();
  switch (norm) {
    case 'urgente':
    case 'urgent':
      return {
        badgeBg: 'bg-rose-600 text-white border-rose-800 dark:border-rose-900 shadow-rose-600/30 shadow-md',
        carIcon: 'text-white',
        dotColor: 'bg-white animate-ping',
        textColor: 'text-white',
        borderClass: 'border-rose-800 dark:border-rose-900',
        label: 'Urgente (Rojo)'
      };
    case 'alta':
    case 'alto':
    case 'high':
      return {
        badgeBg: 'bg-orange-500 text-white border-orange-700 dark:border-orange-800 shadow-orange-500/20 shadow-xs',
        carIcon: 'text-white',
        dotColor: 'bg-white',
        textColor: 'text-white',
        borderClass: 'border-orange-700 dark:border-orange-800',
        label: 'Alta (Naranja)'
      };
    case 'media':
    case 'medio':
    case 'medium':
      return {
        badgeBg: 'bg-amber-300 dark:bg-amber-400 text-slate-950 border-amber-600 dark:border-amber-700 shadow-amber-400/20 shadow-2xs',
        carIcon: 'text-slate-950',
        dotColor: 'bg-slate-950',
        textColor: 'text-slate-950',
        borderClass: 'border-amber-600 dark:border-amber-700',
        label: 'Media (Amarillo)'
      };
    case 'baja':
    case 'bajo':
    case 'low':
    default:
      return {
        badgeBg: 'bg-emerald-400 dark:bg-emerald-500 text-slate-950 border-emerald-600 dark:border-emerald-700 shadow-emerald-400/20 shadow-2xs',
        carIcon: 'text-slate-950',
        dotColor: 'bg-slate-950',
        textColor: 'text-slate-950',
        borderClass: 'border-emerald-600 dark:border-emerald-700',
        label: 'Baja (Verde)'
      };
  }
}

/**
 * Internal helper: returns true only when a log message represents entering 'en_proceso'
 * (never when leaving 'en_proceso' to 'completado', 'pausado', or 'pendiente').
 */
function isLogEnteringInProgress(message?: string | null): boolean {
  const lower = (message || '').toLowerCase();
  if (!lower) return false;
  if (/de\s+["']?en proceso["']?\s+a\s+["']?(completad|pausad|pendiente|cancelad)/i.test(lower)) {
    return false;
  }
  if (/a\s+["']?en proceso["']?/i.test(lower)) return true;
  if (lower.includes('trabajo reanudado') || lower.includes('reanudad')) return true;
  return false;
}

/**
 * Internal helper: merges overlapping [startMs, endMs] intervals and returns total duration in ms.
 */
function mergeAndSumIntervalsMs(intervals: Array<[number, number]>): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals]
    .filter(([s, e]) => !isNaN(s) && !isNaN(e) && e > s)
    .sort((a, b) => a[0] - b[0]);
  if (sorted.length === 0) return 0;

  let totalMs = 0;
  let [curStart, curEnd] = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const [nextStart, nextEnd] = sorted[i];
    if (nextStart <= curEnd) {
      if (nextEnd > curEnd) curEnd = nextEnd;
    } else {
      totalMs += curEnd - curStart;
      curStart = nextStart;
      curEnd = nextEnd;
    }
  }
  totalMs += curEnd - curStart;
  return totalMs;
}

/**
 * Merges overlapping [startMs, endMs] intervals into sorted disjoint intervals.
 */
function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  const valid = intervals.filter(([s, e]) => !isNaN(s) && !isNaN(e) && e > s);
  if (valid.length === 0) return [];
  const sorted = [...valid].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i++) {
    const [nextStart, nextEnd] = sorted[i];
    const last = merged[merged.length - 1];
    if (nextStart <= last[1]) {
      if (nextEnd > last[1]) last[1] = nextEnd;
    } else {
      merged.push([nextStart, nextEnd]);
    }
  }
  return merged;
}

/**
 * Subtracts a set of exclusion intervals from a set of source intervals.
 */
function subtractIntervals(
  source: Array<[number, number]>,
  exclusions: Array<[number, number]>
): Array<[number, number]> {
  const mergedSrc = mergeIntervals(source);
  if (mergedSrc.length === 0) return [];
  const mergedExcl = mergeIntervals(exclusions);
  if (mergedExcl.length === 0) return mergedSrc;

  const result: Array<[number, number]> = [];
  for (const [srcStart, srcEnd] of mergedSrc) {
    let cursor = srcStart;
    for (const [exStart, exEnd] of mergedExcl) {
      if (exEnd <= cursor) continue;
      if (exStart >= srcEnd) break;
      if (exStart > cursor) {
        result.push([cursor, Math.min(exStart, srcEnd)]);
      }
      cursor = Math.max(cursor, exEnd);
      if (cursor >= srcEnd) break;
    }
    if (cursor < srcEnd) {
      result.push([cursor, srcEnd]);
    }
  }
  return result;
}

/**
 * Computes all [startMs, endMs] off-hours intervals inside [rangeStartMs, rangeEndMs]
 * according to either automatic per-technician rotating schedules (including alternating
 * Saturdays, weekly pair swaps, and Sunday exclusions) or a fixed working schedule.
 */
export function getAutoOffHoursIntervalsInRange(
  rangeStartMs: number,
  rangeEndMs: number,
  schedule?: WorkScheduleConfig | EffectiveTaskWorkSchedule
): Array<[number, number]> {
  if (isNaN(rangeStartMs) || isNaN(rangeEndMs) || rangeEndMs <= rangeStartMs) return [];

  const isAutoTech = Boolean(
    schedule &&
      'isAutoTechSchedule' in schedule &&
      schedule.isAutoTechSchedule &&
      Array.isArray(schedule.techKeys) &&
      schedule.techKeys.length > 0
  );

  const startDate = new Date(rangeStartMs);
  const cursorDay = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate(), 0, 0, 0, 0);
  const MAX_DAYS = 3650; // Safety guard against malformed dates
  const intervals: Array<[number, number]> = [];

  if (isAutoTech) {
    const techKeys = (schedule as EffectiveTaskWorkSchedule).techKeys;

    for (let dayIdx = 0; dayIdx < MAX_DAYS; dayIdx++) {
      const dayStartMs = cursorDay.getTime();
      if (dayStartMs >= rangeEndMs) break;

      const nextDay = new Date(cursorDay.getFullYear(), cursorDay.getMonth(), cursorDay.getDate() + 1, 0, 0, 0, 0);
      const nextDayStartMs = nextDay.getTime();

      const sliceStart = Math.max(dayStartMs, rangeStartMs);
      const sliceEnd = Math.min(nextDayStartMs, rangeEndMs);

      if (sliceEnd > sliceStart) {
        const workingOnDay: Array<[number, number]> = [];
        for (const techKey of techKeys) {
          const win = getTechnicianDailyWorkWindow(techKey, cursorDay);
          if (!win) continue;
          const startMins = parseTimeToMinutes(win.startTime, 360);
          const endMins = parseTimeToMinutes(win.endTime, 1080);
          if (startMins === endMins) {
            workingOnDay.push([dayStartMs, nextDayStartMs]);
            continue;
          }
          const wStartMs = new Date(
            cursorDay.getFullYear(),
            cursorDay.getMonth(),
            cursorDay.getDate(),
            Math.floor(startMins / 60),
            startMins % 60,
            0,
            0
          ).getTime();
          const wEndMs = new Date(
            cursorDay.getFullYear(),
            cursorDay.getMonth(),
            cursorDay.getDate(),
            Math.floor(endMins / 60),
            endMins % 60,
            0,
            0
          ).getTime();
          if (startMins < endMins) {
            workingOnDay.push([wStartMs, wEndMs]);
          } else {
            workingOnDay.push([dayStartMs, wEndMs], [wStartMs, nextDayStartMs]);
          }
        }

        if (workingOnDay.length === 0) {
          // Non-working day (Sunday, Kevin's Saturday, or alternating off-Saturday): entire slice is off-hours
          intervals.push([sliceStart, sliceEnd]);
        } else {
          const offSlices = subtractIntervals([[sliceStart, sliceEnd]], workingOnDay);
          for (const seg of offSlices) {
            intervals.push(seg);
          }
        }
      }

      cursorDay.setDate(cursorDay.getDate() + 1);
    }

    return intervals;
  }

  const cfg = schedule ? sanitizeWorkSchedule(schedule) : getWorkScheduleConfig();
  const startMins = parseTimeToMinutes(cfg.startTime, 360);
  const endMins = parseTimeToMinutes(cfg.endTime, 1080);
  if (startMins === endMins) return []; // 24h continuous shift -> no off-hours

  for (let dayIdx = 0; dayIdx < MAX_DAYS; dayIdx++) {
    const dayStartMs = cursorDay.getTime();
    if (dayStartMs >= rangeEndMs) break;

    const nextDay = new Date(cursorDay.getFullYear(), cursorDay.getMonth(), cursorDay.getDate() + 1, 0, 0, 0, 0);
    const nextDayStartMs = nextDay.getTime();

    const startH = Math.floor(startMins / 60);
    const startM = startMins % 60;
    const endH = Math.floor(endMins / 60);
    const endM = endMins % 60;

    const shiftStartMs = new Date(cursorDay.getFullYear(), cursorDay.getMonth(), cursorDay.getDate(), startH, startM, 0, 0).getTime();
    const shiftEndMs = new Date(cursorDay.getFullYear(), cursorDay.getMonth(), cursorDay.getDate(), endH, endM, 0, 0).getTime();

    if (startMins < endMins) {
      // Standard daytime shift: off-hours are [00:00..shiftStart] and [shiftEnd..24:00]
      const beforeS = Math.max(dayStartMs, rangeStartMs);
      const beforeE = Math.min(shiftStartMs, rangeEndMs);
      if (beforeE > beforeS) intervals.push([beforeS, beforeE]);

      const afterS = Math.max(shiftEndMs, rangeStartMs);
      const afterE = Math.min(nextDayStartMs, rangeEndMs);
      if (afterE > afterS) intervals.push([afterS, afterE]);
    } else {
      // Overnight shift: off-hours are [shiftEnd..shiftStart]
      const offS = Math.max(shiftEndMs, rangeStartMs);
      const offE = Math.min(shiftStartMs, rangeEndMs);
      if (offE > offS) intervals.push([offS, offE]);
    }

    cursorDay.setDate(cursorDay.getDate() + 1);
  }

  return intervals;
}

/**
 * Computes total working milliseconds inside [rangeStartMs, rangeEndMs] according to the
 * task's effective working schedule (manual custom, automatic technician schedule, or global workshop default),
 * strictly excluding all non-working hours (nights, Sundays, alternating off-Saturdays) unless 24h mode is active.
 */
export function getWorkingDurationMsInRange(
  rangeStartMs: number,
  rangeEndMs: number,
  task?: Partial<Task> | null
): number {
  if (isNaN(rangeStartMs) || isNaN(rangeEndMs) || rangeEndMs <= rangeStartMs) return 0;

  const schedule = getEffectiveTaskWorkSchedule(task, new Date(rangeStartMs));
  if (!schedule.autoExcludeOffHours || schedule.includeOffHours) {
    return Math.max(0, rangeEndMs - rangeStartMs);
  }

  const autoOffIntervals = getAutoOffHoursIntervalsInRange(rangeStartMs, rangeEndMs, schedule);
  const offHoursMs = mergeAndSumIntervalsMs(autoOffIntervals);
  return Math.max(0, rangeEndMs - rangeStartMs - offHoursMs);
}

/**
 * Computes expected working milliseconds between scheduled start and end dates,
 * excluding non-working hours according to the task/technician/workshop schedule.
 */
export function getExpectedWorkingDurationMs(
  startDate?: string,
  endDate?: string,
  createdAt?: string,
  task?: Partial<Task> | null
): number {
  const effectiveStart = startDate || createdAt;
  if (!effectiveStart || !endDate) return 0;
  const startMs = new Date(effectiveStart).getTime();
  const endMs = new Date(endDate).getTime();
  if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) return 0;
  return getWorkingDurationMsInRange(startMs, endMs, task);
}

/**
 * Internal helper: extracts [startMs, endMs] pause intervals clamped to [rangeStartMs, rangeEndMs].
 * Only explicit pauses registered by the technician/admin are ever counted as pauses
 * (off-hours 6:00 PM - 6:00 AM are NEVER auto-subtracted unless explicitly paused).
 */
function getPauseIntervalsInRange(
  task: Partial<Task>,
  rangeStartMs: number,
  rangeEndMs: number,
  filter: 'all' | 'operational' | 'offHours'
): Array<[number, number]> {
  if (isNaN(rangeStartMs) || isNaN(rangeEndMs) || rangeEndMs <= rangeStartMs) return [];
  const sessions = getTaskPauseSessions(task);
  const completedIso = isTaskCompleted(task.status) ? getTaskCompletedIso(task) : null;
  const completedMs = completedIso ? new Date(completedIso).getTime() : NaN;
  const nowMs = Date.now();
  const intervals: Array<[number, number]> = [];

  for (const s of sessions) {
    const offHours = isOffHoursPause(s.category, s.reason);
    if (filter === 'offHours' && !offHours) continue;
    if (filter === 'operational' && offHours) continue;

    const sStart = new Date(s.pausedAt).getTime();
    if (isNaN(sStart)) continue;

    let sEnd: number;
    if (s.resumedAt) {
      sEnd = new Date(s.resumedAt).getTime();
    } else if (task.status === 'pausado') {
      sEnd = nowMs;
    } else if (s.durationSeconds && s.durationSeconds > 0) {
      sEnd = sStart + s.durationSeconds * 1000;
    } else if (!isNaN(completedMs) && completedMs >= sStart) {
      sEnd = completedMs;
    } else {
      continue;
    }

    if (isNaN(sEnd) || sEnd <= sStart) continue;
    const clampedStart = Math.max(sStart, rangeStartMs);
    const clampedEnd = Math.min(sEnd, rangeEndMs);
    if (clampedEnd > clampedStart) {
      intervals.push([clampedStart, clampedEnd]);
    }
  }

  return intervals;
}

/**
 * Internal helper: extracts any intervals after startedMs where a previously started task
 * was returned to 'pendiente' status, so active work does not tick while back in 'pendiente'.
 */
function getPendingIntervalsAfterStart(
  task: Partial<Task>,
  startedMs: number,
  rangeEndMs: number
): Array<[number, number]> {
  const intervals: Array<[number, number]> = [];
  const logs = [...(task.logs || [])]
    .filter((l) => l && l.timestamp)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  let pendingStartMs: number | null = null;
  for (const log of logs) {
    const tMs = new Date(log.timestamp).getTime();
    if (isNaN(tMs) || tMs < startedMs || tMs > rangeEndMs) continue;
    const lower = (log.message || '').toLowerCase();

    const movedToPending =
      /a\s+["']?pendiente["']?/i.test(lower) &&
      !/de\s+["']?pendiente["']?\s+a\s+["']?(en proceso|pausad|completad)/i.test(lower);
    const leftPending =
      isLogEnteringInProgress(log.message) ||
      lower.includes('pausad') ||
      lower.includes('completad') ||
      lower.includes('finaliz') ||
      lower.includes('terminad') ||
      lower.includes('cerrada');

    if (movedToPending) {
      if (pendingStartMs === null) pendingStartMs = tMs;
    } else if (leftPending && pendingStartMs !== null) {
      if (tMs > pendingStartMs) {
        intervals.push([pendingStartMs, tMs]);
      }
      pendingStartMs = null;
    }
  }

  if (task.status === 'pendiente') {
    const freezeFrom = pendingStartMs ?? (task.updatedAt ? new Date(task.updatedAt).getTime() : startedMs);
    if (!isNaN(freezeFrom) && rangeEndMs > freezeFrom) {
      intervals.push([Math.max(freezeFrom, startedMs), rangeEndMs]);
    }
  }

  return intervals;
}

/**
 * Calculates active work time in seconds ("Trabajo Activo"):
 * Strictly measures from the moment the technician put the task in 'en_proceso'
 * ("Primer Inicio Real") until completion (or current moment), SUBTRACTING ALL pauses
 * (both operational pauses and explicit "Fuera de Horario Laboral" pauses) and any
 * intervals returned to 'pendiente'.
 * If the task has never been put in 'en_proceso', returns 0.
 */
export function getTaskActiveWorkSeconds(task: Partial<Task>): number {
  const startedIso = getTaskStartedIso(task);
  if (!startedIso) return 0;

  const startMs = new Date(startedIso).getTime();
  if (isNaN(startMs)) return 0;

  let endMs: number;
  if (isTaskCompleted(task.status)) {
    const completedIso = getTaskCompletedIso(task);
    endMs = completedIso ? new Date(completedIso).getTime() : Date.now();
  } else {
    endMs = Date.now();
  }

  if (isNaN(endMs) || endMs <= startMs) return 0;

  const pauseIntervals = getPauseIntervalsInRange(task, startMs, endMs, 'all');
  const pendingIntervals = getPendingIntervalsAfterStart(task, startMs, endMs);
  const schedule = getEffectiveTaskWorkSchedule(task);
  const autoOffHoursIntervals = schedule.autoExcludeOffHours
    ? getAutoOffHoursIntervalsInRange(startMs, endMs, schedule)
    : [];
  const excludedMs = mergeAndSumIntervalsMs([
    ...pauseIntervals,
    ...pendingIntervals,
    ...autoOffHoursIntervals
  ]);

  return Math.max(0, Math.floor((endMs - startMs - excludedMs) / 1000));
}

export function formatSecondsToTime(totalSeconds: number): string {
  if (totalSeconds < 60) {
    const s = Math.max(0, Math.floor(totalSeconds));
    return s === 0 ? '0 min' : `${s}s`;
  }
  const totalMins = Math.floor(totalSeconds / 60);
  if (totalMins < 60) {
    return `${totalMins} min`;
  }
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) {
    return `${hours}h ${mins}m`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return `${days}d ${remHours}h`;
}

/**
 * Returns formatted active elapsed time for a Task, respecting pause state.
 */
export function getTaskElapsedTime(task: Task): string {
  const activeSecs = getTaskActiveWorkSeconds(task);
  if (task.status === 'pendiente' && activeSecs === 0) {
    return '0 min';
  }
  return formatSecondsToTime(activeSecs);
}

export function getElapsedTime(startDateString?: string, createdAtString?: string, task?: Partial<Task>): string {
  if (task && (task.status || task.totalWorkSeconds !== undefined)) {
    const activeSecs = getTaskActiveWorkSeconds(task);
    if (task.status === 'pendiente' && activeSecs === 0) return '0 min';
    return formatSecondsToTime(activeSecs);
  }
  const refDateStr = startDateString || createdAtString;
  if (!refDateStr) return '0 min';
  try {
    const start = new Date(refDateStr).getTime();
    if (isNaN(start)) return '-';
    const now = Date.now();
    const diffMs = Math.max(0, now - start);
    const diffMins = Math.floor(diffMs / (1000 * 60));

    if (diffMins < 1) return '< 1 min';
    if (diffMins < 60) return `${diffMins} min`;

    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    if (hours < 24) {
      return `${hours}h ${mins}m`;
    }

    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  } catch (e) {
    return '-';
  }
}

/**
 * Checks if a task was completed today (current calendar day)
 */
export function isTaskCompletedToday(task: Task): boolean {
  if (task.status !== 'completado') return false;
  const todayStr = new Date().toDateString();

  // 1. Check updatedAt
  if (task.updatedAt && new Date(task.updatedAt).toDateString() === todayStr) {
    return true;
  }

  // 2. Check logs for completion log today
  if (task.logs && task.logs.length > 0) {
    const completedLogToday = task.logs.some((log) => {
      if (!log.timestamp) return false;
      const logDate = new Date(log.timestamp).toDateString();
      if (logDate !== todayStr) return false;
      const msg = (log.message || '').toLowerCase();
      return msg.includes('completad') || msg.includes('finaliz') || msg.includes('terminad') || msg.includes('completó');
    });
    if (completedLogToday) return true;
  }

  // 3. Fallback: Check endDate if marked today
  if (task.endDate && new Date(task.endDate).toDateString() === todayStr) {
    return true;
  }

  return false;
}

/**
 * Formats the completion time of a completed task
 */
export function getTaskCompletionTime(task: Task): string {
  if (task.status !== 'completado') return '';
  
  const completionLog = [...(task.logs || [])].reverse().find((l) => {
    const msg = (l.message || '').toLowerCase();
    return msg.includes('completad') || msg.includes('finaliz') || msg.includes('terminad') || msg.includes('completó');
  });

  const targetDateStr = completionLog?.timestamp || task.updatedAt || task.endDate;
  if (!targetDateStr) return 'Hoy';

  try {
    const d = new Date(targetDateStr);
    if (isNaN(d.getTime())) return 'Hoy';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Hoy';
  }
}

/**
 * Gets array of assigned technician IDs for a task
 */
export function getTaskAssignedTechIds(task: Task): string[] {
  if (task.assignedToIds && Array.isArray(task.assignedToIds) && task.assignedToIds.length > 0) {
    return task.assignedToIds.filter(Boolean);
  }
  if (task.assignedTo && task.assignedTo !== 'unassigned' && task.assignedTo !== '') {
    return task.assignedTo.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Checks if a task is not assigned to any technician
 */
export function isTaskUnassigned(task: Task): boolean {
  const ids = getTaskAssignedTechIds(task);
  if (ids.length === 0) return true;
  if (!task.assignedTo || task.assignedTo === 'unassigned' || task.assignedTo.trim() === '') {
    if (!task.assignedToIds || task.assignedToIds.length === 0) return true;
  }
  return false;
}

/**
 * Checks if a task is pending assignment (unassigned and not completed).
 * Used to trigger blinking reminders on license plate and title for the admin.
 */
export function isTaskPendingAssignment(task: Task): boolean {
  if (task.status === 'completado') return false;
  return isTaskUnassigned(task);
}

/**
 * Resolves the full list of Technician objects assigned to a task
 */
export function getTaskAssignedTechs(task: Task, technicians: Technician[]): Technician[] {
  const ids = getTaskAssignedTechIds(task);
  if (ids.length === 0) return [];
  return technicians.filter((t) => ids.includes(t.id));
}

/**
 * Checks if a specific technician is assigned to a task
 */
export function isTaskAssignedToTech(task: Task, techId: string, technicians?: Technician[]): boolean {
  if (!techId || techId === 'all') return true;
  if (techId === 'unassigned') return isTaskUnassigned(task);
  const ids = getTaskAssignedTechIds(task);
  if (ids.includes(techId)) return true;
  if (task.assignedTo === techId) return true;
  if (technicians && technicians.length > 0) {
    const tech = technicians.find((t) => t.id === techId);
    if (tech) {
      const norm = (val?: string) =>
        (val || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
      const techNorm = norm(tech.name);
      const assignedNameNorm = norm(task.assignedToName);
      const assignedToNorm = norm(task.assignedTo);

      if (techNorm) {
        if (assignedNameNorm && assignedNameNorm.split(',').some((part) => part.trim() === techNorm || (techNorm.length >= 4 && part.trim().includes(techNorm)))) {
          return true;
        }
        if (assignedToNorm && (assignedToNorm === techNorm || assignedToNorm.split(',').some((part) => part.trim() === techNorm))) {
          return true;
        }
      }

      const techPhoneDigits = (tech.phone || '').replace(/\D/g, '');
      if (techPhoneDigits.length >= 8) {
        const last8 = techPhoneDigits.slice(-8);
        if (ids.some((id) => id.replace(/\D/g, '').endsWith(last8))) return true;
        if (task.assignedTo && task.assignedTo.replace(/\D/g, '').endsWith(last8)) return true;
      }
    }
  }
  return false;
}

/**
 * Returns formatted string of assigned technician names
 */
export function getTaskAssignedNames(task: Task, technicians: Technician[]): string {
  const assignedTechs = getTaskAssignedTechs(task, technicians);
  if (assignedTechs.length > 0) {
    return assignedTechs.map((t) => t.name).join(', ');
  }
  if (task.assignedToName && task.assignedToName !== 'Sin asignar' && task.assignedToName !== 'Sin Asignar') {
    return task.assignedToName;
  }
  return 'Sin Asignar';
}

/**
 * Formats an ISO date string to readable Date & Time: DD/MM/YYYY hh:mm AM/PM
 */
export function formatFullDateTime(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  } catch {
    return '-';
  }
}

/**
 * Formats an ISO date string to DD/MM/YYYY
 */
export function formatDateOnly(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

/**
 * Resolves the creation date/time string for a task
 */
export function getTaskCreationIso(task: Partial<Task>): string {
  return task.createdAt || task.startedAt || task.startDate || new Date().toISOString();
}

/**
 * Resolves the real start date/time ("Primer Inicio Real": when the technician first put the task in 'en_proceso').
 * Never falls back to scheduled 'startDate' on orders that were never started.
 */
export function getTaskStartedIso(task: Partial<Task>): string | null {
  if (task.startedAt && !isNaN(new Date(task.startedAt).getTime())) {
    return task.startedAt;
  }

  // Look chronologically in logs for the first time status changed TO 'en_proceso'
  const sortedLogs = [...(task.logs || [])]
    .filter((l) => l && l.timestamp && !isNaN(new Date(l.timestamp).getTime()))
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const startLog = sortedLogs.find((l) => isLogEnteringInProgress(l.message));
  if (startLog?.timestamp) return startLog.timestamp;

  // If task is currently 'en_proceso' or 'pausado' without an explicit startedAt or log (e.g. created directly in en_proceso)
  if (task.status === 'en_proceso' || task.status === 'pausado') {
    return task.lastResumedAt || task.createdAt || task.startDate || null;
  }

  // If completed without startedAt or an 'a "En Proceso"' log:
  // only treat as started if logs show it left 'En Proceso' or had pause sessions (created directly in en_proceso).
  if (isTaskCompleted(task.status)) {
    const hadInProgressEvidence =
      sortedLogs.some((l) => /de\s+["']?en proceso["']?/i.test(l.message || '') || /pausad|pausa/i.test(l.message || '')) ||
      (Array.isArray(task.pauseSessions) && task.pauseSessions.length > 0);
    if (hadInProgressEvidence) {
      return task.createdAt || task.startDate || null;
    }
  }

  return null;
}

/**
 * Resolves the completion date/time for a task
 */
export function getTaskCompletedIso(task: Partial<Task>): string | null {
  if (!isTaskCompleted(task.status)) return null;
  if (task.completedAt && !isNaN(new Date(task.completedAt).getTime())) {
    return task.completedAt;
  }

  // Search chronologically newest completion log
  const sortedLogs = [...(task.logs || [])]
    .filter((l) => l && l.timestamp && !isNaN(new Date(l.timestamp).getTime()))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const compLog = sortedLogs.find((l) => {
    const msg = (l.message || '').toLowerCase();
    return (
      msg.includes('completad') ||
      msg.includes('finaliz') ||
      msg.includes('terminad') ||
      msg.includes('completó') ||
      msg.includes('cerrada globalmente')
    );
  });
  if (compLog?.timestamp) return compLog.timestamp;

  return task.updatedAt || task.endDate || null;
}

export interface TaskSlaTiming {
  isCompleted: boolean;
  isOutOfTime: boolean;
  statusLabel: 'A tiempo' | 'Fuera de tiempo' | 'En plazo' | 'Vencida en curso' | 'Sin plazo';
  diffMinutes: number;
  diffFormatted: string;
  badgeBg: string;
  badgeText: string;
}

/**
 * Computes whether the task was completed on time or out of time (relative to estimated endDate),
 * or whether it is currently overdue.
 */
export function getTaskSlaTiming(task?: Partial<Task> | null): TaskSlaTiming {
  const normStatus = (task?.status || '').toLowerCase().trim();
  const isComp = normStatus === 'completado' || normStatus === 'completada' || normStatus === 'terminado' || normStatus === 'terminada';

  if (!task || !task.endDate) {
    return {
      isCompleted: isComp,
      isOutOfTime: false,
      statusLabel: 'Sin plazo',
      diffMinutes: 0,
      diffFormatted: 'Sin fecha fin',
      badgeBg: 'bg-slate-100 dark:bg-zinc-800',
      badgeText: 'text-slate-600 dark:text-zinc-400'
    };
  }

  const rawEndMs = new Date(task.endDate).getTime();
  if (isNaN(rawEndMs)) {
    return {
      isCompleted: isComp,
      isOutOfTime: false,
      statusLabel: 'Sin plazo',
      diffMinutes: 0,
      diffFormatted: 'Fecha inválida',
      badgeBg: 'bg-slate-100 dark:bg-zinc-800',
      badgeText: 'text-slate-600 dark:text-zinc-400'
    };
  }

  // Exclude "Fuera de Horario Laboral" (6PM-6AM) pause time so SLA clock freezes outside working hours
  const offHoursMs = getTaskOffHoursPauseSeconds(task) * 1000;
  const endMs = rawEndMs + offHoursMs;

  if (isComp) {
    const completedIso = getTaskCompletedIso(task as Task);
    const completedMs = completedIso ? new Date(completedIso).getTime() : Date.now();
    const diffMs = completedMs - endMs;

    if (diffMs <= 0) {
      // Completed on time or early! Measure remaining working hours saved (excluding non-working hours)
      const workingEarlyMs = getWorkingDurationMsInRange(completedMs, endMs, task);
      const earlyMins = Math.round(workingEarlyMs / 60000);
      const earlyFormatted =
        earlyMins >= 60
          ? `${Math.floor(earlyMins / 60)}h ${earlyMins % 60}m antes`
          : earlyMins > 0
          ? `${earlyMins}m antes`
          : 'Puntual';

      return {
        isCompleted: true,
        isOutOfTime: false,
        statusLabel: 'A tiempo',
        diffMinutes: -earlyMins,
        diffFormatted: earlyFormatted,
        badgeBg: 'bg-emerald-500/15 border-emerald-500/30 dark:bg-emerald-950/40',
        badgeText: 'text-emerald-700 dark:text-emerald-400 font-bold'
      };
    } else {
      // Completed out of time: measure working delay (excluding off-hours)
      const workingLateMs = getWorkingDurationMsInRange(endMs, completedMs, task);
      const lateMinsTotal = Math.round(workingLateMs / 60000);
      const lateHours = Math.floor(lateMinsTotal / 60);
      const lateMins = lateMinsTotal % 60;
      const lateFormatted =
        lateMinsTotal > 0
          ? lateHours > 0
            ? `+${lateHours}h ${lateMins}m retraso`
            : `+${lateMins}m retraso`
          : 'Fuera de plazo';

      return {
        isCompleted: true,
        isOutOfTime: true,
        statusLabel: 'Fuera de tiempo',
        diffMinutes: lateMinsTotal > 0 ? lateMinsTotal : Math.max(1, Math.round(diffMs / 60000)),
        diffFormatted: lateFormatted,
        badgeBg: 'bg-rose-500/15 border-rose-500/30 dark:bg-rose-950/40',
        badgeText: 'text-rose-700 dark:text-rose-400 font-bold'
      };
    }
  }

  // Not completed yet
  const nowMs = Date.now();
  const diffMs = nowMs - endMs;

  if (diffMs > 0) {
    // Currently overdue while in progress or pending
    const workingOverdueMs = getWorkingDurationMsInRange(endMs, nowMs, task);
    const overdueMinsTotal = Math.round(workingOverdueMs / 60000);
    const lateHours = Math.floor(overdueMinsTotal / 60);
    const lateMins = overdueMinsTotal % 60;
    const lateFormatted =
      overdueMinsTotal > 0
        ? lateHours > 0
          ? `+${lateHours}h ${lateMins}m vencida`
          : `+${lateMins}m vencida`
        : 'Plazo vencido';

    return {
      isCompleted: false,
      isOutOfTime: true,
      statusLabel: 'Vencida en curso',
      diffMinutes: overdueMinsTotal > 0 ? overdueMinsTotal : Math.max(1, Math.round(diffMs / 60000)),
      diffFormatted: lateFormatted,
      badgeBg: 'bg-amber-500/20 border-amber-500/40 dark:bg-amber-950/40',
      badgeText: 'text-amber-700 dark:text-amber-400 font-bold'
    };
  } else {
    // Within deadline: count only remaining working hours until endMs
    const workingRemMs = getWorkingDurationMsInRange(nowMs, endMs, task);
    const remMins = Math.round(workingRemMs / 60000);
    const remHours = Math.floor(remMins / 60);
    const remFormatted =
      remMins <= 0
        ? '0m laborables'
        : remHours > 0
        ? `Restan ${remHours}h ${remMins % 60}m`
        : `Restan ${remMins}m`;

    return {
      isCompleted: false,
      isOutOfTime: false,
      statusLabel: 'En plazo',
      diffMinutes: -remMins,
      diffFormatted: remFormatted,
      badgeBg: 'bg-sky-500/15 border-sky-500/30 dark:bg-sky-950/40',
      badgeText: 'text-sky-700 dark:text-sky-400 font-medium'
    };
  }
}

/**
 * Evaluates whether a user can perform the definitive Global Close on a Work Order (OT)
 * or if they must complete their individual sub-task.
 *
 * Rules:
 * 1. Admin can always close globally.
 * 2. If single technician (or unassigned), that technician can close globally.
 * 3. In multi-technician orders:
 *    - If there are other active technicians assigned (who have not completed their sub-task),
 *      the "Cerrar Orden Global" button is RESTRICTED/DISABLED for that technician.
 *    - The technician can only complete their individual sub-task.
 *    - Once the LAST technician completes their work (or all peers have finished),
 *      the "Cerrar Orden Global" button becomes enabled exclusively for that last technician.
 */
export function getTaskCollaborationStatus(
  task: Task,
  technicians: Technician[] = [],
  currentUserId?: string | null,
  role?: UserRole
): GlobalCloseStatus {
  const rawAssignedIds = getTaskAssignedTechIds(task);
  let assignedIds: string[];
  if (technicians.length > 0) {
    const validTechIdSet = new Set(technicians.map((t) => t.id));
    const resolved = new Set<string>();
    for (const token of rawAssignedIds) {
      if (validTechIdSet.has(token)) {
        resolved.add(token);
      } else {
        const byName = technicians.find((t) => t.name.toLowerCase().trim() === token.toLowerCase().trim());
        if (byName) resolved.add(byName.id);
      }
    }
    if (resolved.size === 0 && task.assignedToName && task.assignedToName !== 'Sin Asignar' && task.assignedToName !== 'Sin asignar') {
      const nameLower = task.assignedToName.toLowerCase();
      for (const tech of technicians) {
        if (nameLower.includes(tech.name.toLowerCase())) {
          resolved.add(tech.id);
        }
      }
    }
    assignedIds = Array.from(resolved);
  } else {
    assignedIds = rawAssignedIds;
  }
  const totalAssignedCount = assignedIds.length;
  const isMultiTech = totalAssignedCount > 1;
  const completedIds = Array.isArray(task.completedTechIds) ? task.completedTechIds : [];

  // Active technician IDs who haven't completed their sub-task
  const activeTechIds = assignedIds.filter((id) => !completedIds.includes(id));

  // Other active technicians (excluding current user)
  const otherActiveIds = currentUserId
    ? activeTechIds.filter((id) => id !== currentUserId)
    : activeTechIds;

  const otherActiveTechs = technicians.filter((t) => otherActiveIds.includes(t.id));
  const hasOtherActiveTechs = otherActiveIds.length > 0;

  const hasCompletedIndividual = currentUserId ? completedIds.includes(currentUserId) : false;

  // Is last technician:
  // - If single or unassigned: true
  // - If only 1 active technician remaining and it's the current user: true
  // - If 0 active technicians remaining (all sub-tasks already done): true
  const isLastTechnician =
    !isMultiTech ||
    (activeTechIds.length === 1 && activeTechIds[0] === currentUserId) ||
    activeTechIds.length === 0;

  const isAdmin = role === 'admin' || role === 'coordinador';
  const canCloseGlobal = isAdmin || (role === 'tecnico' && isLastTechnician);

  let restrictionReason: string | undefined;
  if (!canCloseGlobal) {
    const peerNames = otherActiveTechs.map((t) => t.name).join(', ') || 'compañeros asignados';
    restrictionReason = `Aún hay otros técnicos activos en esta orden (${peerNames}). Solo puedes completar tu sub-tarea individual. El cierre global está reservado para el último técnico o el Administrador.`;
  }

  const completedCount = completedIds.filter((id) => assignedIds.includes(id)).length;

  return {
    canCloseGlobal,
    isLastTechnician,
    hasOtherActiveTechs,
    otherActiveTechs,
    hasCompletedIndividual,
    completedCount,
    totalAssignedCount,
    restrictionReason,
    isMultiTech
  };
}

/**
 * Calculates total seconds spent in explicit "Fuera de Horario Laboral" manual pauses.
 * Automatic off-hours outside the technician's assigned schedule are omitted directly
 * from active/process time as if those hours do not exist.
 */
export function getTaskOffHoursPauseSeconds(task: Partial<Task>): number {
  const endMs = isTaskCompleted(task.status)
    ? new Date(getTaskCompletedIso(task) || task.completedAt || task.updatedAt || Date.now()).getTime()
    : Date.now();
  const safeEndMs = isNaN(endMs) ? Date.now() : endMs;
  const explicitIntervals = getPauseIntervalsInRange(task, 0, safeEndMs, 'offHours');
  return Math.max(0, Math.floor(mergeAndSumIntervalsMs(explicitIntervals) / 1000));
}

/**
 * Calculates total countable operational pause seconds for a task across all pause periods
 * (historical + current if paused), STRICTLY EXCLUDING "Fuera de Horario Laboral" pauses
 * and any time outside the task's assigned technician working schedule.
 */
export function getTaskPauseSeconds(task: Partial<Task>): number {
  const endMs = isTaskCompleted(task.status)
    ? new Date(getTaskCompletedIso(task) || task.completedAt || task.updatedAt || Date.now()).getTime()
    : Date.now();
  const safeEndMs = isNaN(endMs) ? Date.now() : endMs;
  let intervals = getPauseIntervalsInRange(task, 0, safeEndMs, 'operational');
  const schedule = getEffectiveTaskWorkSchedule(task);

  if (schedule.autoExcludeOffHours && intervals.length > 0) {
    const minStart = Math.min(...intervals.map(([s]) => s));
    const autoOff = getAutoOffHoursIntervalsInRange(minStart, safeEndMs, schedule);
    intervals = subtractIntervals(intervals, autoOff);
  }

  const mergedSecs = Math.max(0, Math.floor(mergeAndSumIntervalsMs(intervals) / 1000));
  if (mergedSecs > 0) return mergedSecs;

  // Fallback only if no pause sessions/logs exist at all on a legacy task with stored totalPauseSeconds
  const sessions = getTaskPauseSessions(task);
  if (sessions.length === 0 && (task.totalPauseSeconds || 0) > 0 && !isOffHoursPause(task.pauseCategory, task.pauseReason)) {
    return task.totalPauseSeconds || 0;
  }
  return 0;
}

/**
 * Calculates total process time ("Proceso Total") for a task:
 * Measures from the order's creation ("Fecha de Creación") until completion (or current moment),
 * counting ONLY hours inside the task's assigned technician working schedule (default 6:00 AM - 6:00 PM)
 * unless the Admin explicitly enabled off-hours / 24h work on this order.
 * Hours outside the assigned schedule are treated as if they do not exist.
 */
export function getTaskTotalProcessSeconds(task: Partial<Task>): number {
  const createdAnchor = task.createdAt || getTaskStartedIso(task) || task.startDate;
  if (!createdAnchor) return 0;

  let startMs = new Date(createdAnchor).getTime();
  if (isNaN(startMs)) return 0;

  // Guard against minor client/server clock skew where startedAt is earlier than createdAt
  const startedIso = getTaskStartedIso(task);
  if (startedIso) {
    const startedMs = new Date(startedIso).getTime();
    if (!isNaN(startedMs) && startedMs < startMs) {
      startMs = startedMs;
    }
  }

  let endMs: number;
  if (isTaskCompleted(task.status)) {
    const completedIso = getTaskCompletedIso(task);
    endMs = completedIso ? new Date(completedIso).getTime() : Date.now();
  } else {
    endMs = Date.now();
  }

  if (isNaN(endMs) || endMs <= startMs) return 0;

  // Exclude explicit "Fuera de Horario Laboral" pauses AND all off-hours outside the task's assigned schedule
  const offHoursIntervals = getPauseIntervalsInRange(task, startMs, endMs, 'offHours');
  const schedule = getEffectiveTaskWorkSchedule(task);
  const autoOffHoursIntervals = schedule.autoExcludeOffHours
    ? getAutoOffHoursIntervalsInRange(startMs, endMs, schedule)
    : [];
  const offHoursMs = mergeAndSumIntervalsMs([...offHoursIntervals, ...autoOffHoursIntervals]);

  return Math.max(0, Math.floor((endMs - startMs - offHoursMs) / 1000));
}

/**
 * Resolves the exact ISO timestamp when a specific technician completed their individual sub-task
 * on a work order.
 * - Returns null if the technician is still actively working (and the order is not globally closed).
 * - Preserves the technician's exact individual finish timestamp even after the order is globally closed later.
 * - Falls back to activity logs for historical multi-tech orders created before techCompletedAt existed.
 */
export function getTaskTechnicianCompletedIso(
  task: Partial<Task>,
  techId: string,
  techName?: string
): string | null {
  if (!techId) return isTaskCompleted(task.status) ? getTaskCompletedIso(task) : null;

  const isGlobalDone = isTaskCompleted(task.status);
  const completedIds = Array.isArray(task.completedTechIds) ? task.completedTechIds : [];
  const isTechMarkedDone = completedIds.includes(techId);

  if (!isTechMarkedDone && !isGlobalDone) {
    return null;
  }

  // 1. Explicit per-technician completion timestamp
  const explicitIso = task.techCompletedAt?.[techId];
  if (explicitIso) {
    const parsed = new Date(explicitIso).getTime();
    if (!isNaN(parsed)) {
      return explicitIso;
    }
  }

  // 2. Fallback: scan chronological logs for this technician's latest sub-task completion event
  const resolvedName = (techName || CANONICAL_TECHNICIAN_NAMES[techId] || '').trim().toLowerCase();
  const normalizedTarget = resolvedName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const firstWord = normalizedTarget.split(/\s+/)[0] || '';

  if (normalizedTarget && Array.isArray(task.logs) && task.logs.length > 0) {
    const chronoLogs = [...task.logs].sort(
      (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
    );
    let lastSubTaskCompletionIso: string | null = null;

    for (const log of chronoLogs) {
      if (!log?.timestamp) continue;
      const msgNorm = (log.message || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const authorNorm = (log.author || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      const mentionsTech =
        msgNorm.includes(normalizedTarget) ||
        authorNorm.includes(normalizedTarget) ||
        (firstWord.length >= 3 && (msgNorm.includes(firstWord) || authorNorm.includes(firstWord)));

      if (!mentionsTech) continue;

      if (msgNorm.includes('sub-tarea') && msgNorm.includes('reabierta')) {
        lastSubTaskCompletionIso = null;
      } else if (
        msgNorm.includes('sub-tarea') &&
        (msgNorm.includes('completo') || msgNorm.includes('completada') || msgNorm.includes('finalizo'))
      ) {
        lastSubTaskCompletionIso = log.timestamp;
      }
    }

    if (lastSubTaskCompletionIso) {
      return lastSubTaskCompletionIso;
    }
  }

  // 3. If globally completed and no earlier individual sub-task timestamp was recorded,
  //    this technician worked until the global close timestamp.
  if (isGlobalDone) {
    return getTaskCompletedIso(task);
  }

  return null;
}

/**
 * Computes individual active work seconds for a single technician on a work order.
 * - Stops counting the instant that technician completes their individual sub-task.
 * - Keeps ticking live if that technician has not finished yet (and the order is open).
 * - Excludes operational pauses, pending periods, and off-hours intervals within that technician's window.
 */
export function getTaskTechnicianActiveWorkSeconds(
  task: Partial<Task>,
  techId: string,
  techName?: string
): number {
  const startedIso = getTaskStartedIso(task);
  if (!startedIso) return 0;

  const startMs = new Date(startedIso).getTime();
  if (isNaN(startMs)) return 0;

  const techCompletedIso = getTaskTechnicianCompletedIso(task, techId, techName);
  let endMs: number;
  if (techCompletedIso) {
    endMs = new Date(techCompletedIso).getTime();
  } else if (isTaskCompleted(task.status)) {
    const globalCompIso = getTaskCompletedIso(task);
    endMs = globalCompIso ? new Date(globalCompIso).getTime() : Date.now();
  } else {
    endMs = Date.now();
  }

  if (isTaskCompleted(task.status)) {
    const globalCompIso = getTaskCompletedIso(task);
    const globalEndMs = globalCompIso ? new Date(globalCompIso).getTime() : NaN;
    if (!isNaN(globalEndMs) && endMs > globalEndMs) {
      endMs = globalEndMs;
    }
  }

  if (isNaN(endMs) || endMs <= startMs) return 0;

  const pauseIntervals = getPauseIntervalsInRange(task, startMs, endMs, 'all');
  const pendingIntervals = getPendingIntervalsAfterStart(task, startMs, endMs);

  // Respect explicit task-level schedule if set; otherwise apply this specific technician's own schedule
  const techScopedTask: Partial<Task> =
    !task.workScheduleStart && !task.workScheduleEnd && !task.includeOffHours
      ? {
          ...task,
          assignedTo: techId,
          assignedToIds: [techId],
          assignedToName: techName || CANONICAL_TECHNICIAN_NAMES[techId] || task.assignedToName
        }
      : task;

  const schedule = getEffectiveTaskWorkSchedule(techScopedTask);
  const autoOffHoursIntervals = schedule.autoExcludeOffHours
    ? getAutoOffHoursIntervalsInRange(startMs, endMs, schedule)
    : [];
  const excludedMs = mergeAndSumIntervalsMs([
    ...pauseIntervals,
    ...pendingIntervals,
    ...autoOffHoursIntervals
  ]);

  return Math.max(0, Math.floor((endMs - startMs - excludedMs) / 1000));
}

/**
 * Computes individual total process seconds for a single technician on a work order,
 * measured from order creation/start up to that technician's sub-task completion (or now if active),
 * excluding off-hours outside schedule.
 */
export function getTaskTechnicianTotalProcessSeconds(
  task: Partial<Task>,
  techId: string,
  techName?: string
): number {
  const createdAnchor = task.createdAt || getTaskStartedIso(task) || task.startDate;
  if (!createdAnchor) return 0;

  let startMs = new Date(createdAnchor).getTime();
  if (isNaN(startMs)) return 0;

  const startedIso = getTaskStartedIso(task);
  if (startedIso) {
    const startedMs = new Date(startedIso).getTime();
    if (!isNaN(startedMs) && startedMs < startMs) {
      startMs = startedMs;
    }
  }

  const techCompletedIso = getTaskTechnicianCompletedIso(task, techId, techName);
  let endMs: number;
  if (techCompletedIso) {
    endMs = new Date(techCompletedIso).getTime();
  } else if (isTaskCompleted(task.status)) {
    const globalCompIso = getTaskCompletedIso(task);
    endMs = globalCompIso ? new Date(globalCompIso).getTime() : Date.now();
  } else {
    endMs = Date.now();
  }

  if (isTaskCompleted(task.status)) {
    const globalCompIso = getTaskCompletedIso(task);
    const globalEndMs = globalCompIso ? new Date(globalCompIso).getTime() : NaN;
    if (!isNaN(globalEndMs) && endMs > globalEndMs) {
      endMs = globalEndMs;
    }
  }

  if (isNaN(endMs) || endMs <= startMs) return 0;

  const offHoursIntervals = getPauseIntervalsInRange(task, startMs, endMs, 'offHours');
  const techScopedTask: Partial<Task> =
    !task.workScheduleStart && !task.workScheduleEnd && !task.includeOffHours
      ? {
          ...task,
          assignedTo: techId,
          assignedToIds: [techId],
          assignedToName: techName || CANONICAL_TECHNICIAN_NAMES[techId] || task.assignedToName
        }
      : task;

  const schedule = getEffectiveTaskWorkSchedule(techScopedTask);
  const autoOffHoursIntervals = schedule.autoExcludeOffHours
    ? getAutoOffHoursIntervalsInRange(startMs, endMs, schedule)
    : [];
  const offHoursMs = mergeAndSumIntervalsMs([...offHoursIntervals, ...autoOffHoursIntervals]);

  return Math.max(0, Math.floor((endMs - startMs - offHoursMs) / 1000));
}

/**
 * Produces the complete team time breakdown for a work order:
 * - Individual time per assigned technician (frozen upon their individual sub-task completion)
 * - Separate Global Total Time (measured until global closure of the work order)
 */
export function getTaskTeamTimeBreakdown(
  task: Task,
  technicians: Technician[] = []
): TaskTeamTimeBreakdown {
  const assignedTechs = getTaskAssignedTechs(task, technicians);
  const completedIds = Array.isArray(task.completedTechIds) ? task.completedTechIds : [];
  const isGloballyClosed = isTaskCompleted(task.status);
  const globalCompletedAtIso = isGloballyClosed ? getTaskCompletedIso(task) : null;

  const items: TechnicianTimeBreakdownItem[] = assignedTechs.map((tech) => {
    const completedIndividually = completedIds.includes(tech.id);
    const isCompleted = isGloballyClosed || completedIndividually;
    const completedAtIso = getTaskTechnicianCompletedIso(task, tech.id, tech.name);
    const activeWorkSeconds = getTaskTechnicianActiveWorkSeconds(task, tech.id, tech.name);
    const processSeconds = getTaskTechnicianTotalProcessSeconds(task, tech.id, tech.name);

    return {
      techId: tech.id,
      techName: tech.name,
      avatarColor: tech.avatarColor,
      specialty: tech.specialty,
      isCompleted,
      completedIndividually,
      completedAtIso,
      activeWorkSeconds,
      activeWorkFormatted: formatSecondsToTime(activeWorkSeconds),
      processSeconds,
      processFormatted: formatSecondsToTime(processSeconds)
    };
  });

  const sumIndividualActiveSeconds = items.reduce((acc, item) => acc + item.activeWorkSeconds, 0);
  const globalActiveSeconds = getTaskActiveWorkSeconds(task);
  const globalProcessSeconds = getTaskTotalProcessSeconds(task);

  return {
    isMultiTech: assignedTechs.length > 1,
    items,
    sumIndividualActiveSeconds,
    sumIndividualActiveFormatted: formatSecondsToTime(sumIndividualActiveSeconds),
    globalActiveSeconds,
    globalActiveFormatted: formatSecondsToTime(globalActiveSeconds),
    globalProcessSeconds,
    globalProcessFormatted: formatSecondsToTime(globalProcessSeconds),
    isGloballyClosed,
    globalCompletedAtIso
  };
}

/**
 * Returns the complete detailed list of pause sessions for a task,
 * including exact hour when paused, duration in seconds, reason, and author.
 * Reconstructed from task.pauseSessions or chronological task.logs.
 */
export function getTaskPauseSessions(task: Partial<Task>): PauseSession[] {
  const completedIso = isTaskCompleted(task.status) ? getTaskCompletedIso(task) : null;
  const completedMs = completedIso ? new Date(completedIso).getTime() : NaN;

  if (task.pauseSessions && Array.isArray(task.pauseSessions) && task.pauseSessions.length > 0) {
    return task.pauseSessions.map((s, idx) => {
      const pMs = new Date(s.pausedAt).getTime();
      let durationSeconds = s.durationSeconds || 0;
      let resumedAt = s.resumedAt;

      if (resumedAt && !isNaN(pMs)) {
        const rMs = new Date(resumedAt).getTime();
        if (!isNaN(rMs) && rMs >= pMs) {
          durationSeconds = Math.max(0, Math.floor((rMs - pMs) / 1000));
        }
      } else if (!resumedAt && task.status === 'pausado' && !isNaN(pMs)) {
        durationSeconds = Math.max(0, Math.floor((Date.now() - pMs) / 1000));
      } else if (!resumedAt && isTaskCompleted(task.status) && !isNaN(pMs) && !isNaN(completedMs) && completedMs >= pMs) {
        if (!durationSeconds) {
          durationSeconds = Math.max(0, Math.floor((completedMs - pMs) / 1000));
        }
        resumedAt = completedIso || undefined;
      }

      return {
        ...s,
        id: s.id || `pause-${idx}`,
        resumedAt,
        durationSeconds
      };
    });
  }

  // Fallback: accurately parse from chronological logs
  const sessions: PauseSession[] = [];
  const logs = task.logs || [];
  const sortedLogs = [...logs]
    .filter((l) => l && l.timestamp)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  let activeSession: Partial<PauseSession> | null = null;
  for (let i = 0; i < sortedLogs.length; i++) {
    const log = sortedLogs[i];
    const msg = (log.message || '').trim();
    const lower = msg.toLowerCase();
    const timeMs = new Date(log.timestamp).getTime();
    if (isNaN(timeMs)) continue;

    const isPause =
      (lower.includes('pausad') || lower.includes('pausa')) &&
      !/de\s+["']?pausad/i.test(lower);
    const isResume =
      isLogEnteringInProgress(msg) ||
      /a\s+["']?pendiente["']?/i.test(lower) ||
      lower.includes('completad') ||
      lower.includes('finaliz') ||
      lower.includes('terminad') ||
      lower.includes('cerrada');

    if (isPause) {
      if (activeSession) {
        const prevDuration = Math.max(0, Math.floor((timeMs - new Date(activeSession.pausedAt!).getTime()) / 1000));
        sessions.push({
          id: activeSession.id || `pause-${sessions.length}`,
          pausedAt: activeSession.pausedAt!,
          resumedAt: log.timestamp,
          durationSeconds: prevDuration,
          reason: activeSession.reason,
          category: activeSession.category,
          author: activeSession.author
        });
      }

      let reason = '';
      const match = msg.match(/motivo:\s*(.+)/i);
      if (match && match[1]) {
        reason = match[1].trim();
      }
      const inferredOffHours = isOffHoursPause(undefined, msg) || isOffHoursPause(undefined, reason);

      activeSession = {
        id: `pause-${sessions.length + 1}`,
        pausedAt: log.timestamp,
        reason: reason || task.pauseReason || 'Pausa de trabajo',
        category: inferredOffHours ? OFF_HOURS_PAUSE_CATEGORY : task.pauseCategory,
        author: log.author || 'Técnico'
      };
    } else if (isResume && activeSession) {
      const durSecs = Math.max(0, Math.floor((timeMs - new Date(activeSession.pausedAt!).getTime()) / 1000));
      sessions.push({
        id: activeSession.id || `pause-${sessions.length + 1}`,
        pausedAt: activeSession.pausedAt!,
        resumedAt: log.timestamp,
        durationSeconds: durSecs,
        reason: activeSession.reason,
        category: activeSession.category,
        author: activeSession.author
      });
      activeSession = null;
    }
  }

  if (activeSession) {
    const pMs = new Date(activeSession.pausedAt!).getTime();
    if (task.status === 'pausado' && !isNaN(pMs)) {
      const currentLive = Math.max(0, Math.floor((Date.now() - pMs) / 1000));
      sessions.push({
        id: activeSession.id || `pause-${sessions.length + 1}`,
        pausedAt: activeSession.pausedAt!,
        durationSeconds: currentLive,
        reason: activeSession.reason,
        category: activeSession.category,
        author: activeSession.author
      });
    } else if (isTaskCompleted(task.status) && !isNaN(pMs) && !isNaN(completedMs) && completedMs >= pMs) {
      sessions.push({
        id: activeSession.id || `pause-${sessions.length + 1}`,
        pausedAt: activeSession.pausedAt!,
        resumedAt: completedIso || undefined,
        durationSeconds: Math.max(0, Math.floor((completedMs - pMs) / 1000)),
        reason: activeSession.reason,
        category: activeSession.category,
        author: activeSession.author
      });
    } else {
      sessions.push({
        id: activeSession.id || `pause-${sessions.length + 1}`,
        pausedAt: activeSession.pausedAt!,
        durationSeconds: 0,
        reason: activeSession.reason,
        category: activeSession.category,
        author: activeSession.author
      });
    }
  }

  if (sessions.length === 0 && (task.status === 'pausado' || (task.totalPauseSeconds && task.totalPauseSeconds > 0))) {
    const pDate = task.pausedAt || task.updatedAt || new Date().toISOString();
    const pMs = new Date(pDate).getTime();
    let pauseDur = task.totalPauseSeconds || 0;
    if (task.status === 'pausado' && !isNaN(pMs)) {
      pauseDur = Math.max(0, Math.floor((Date.now() - pMs) / 1000));
    }
    sessions.push({
      id: 'pause-1',
      pausedAt: pDate,
      durationSeconds: pauseDur,
      reason: task.pauseReason || 'Pausa registrada',
      category: task.pauseCategory,
      author: 'Técnico'
    });
  }

  return sessions;
}

export interface DetailedPauseSessionView extends PauseSession {
  formattedDuration: string;
  formattedPausedAt: string;
  formattedPausedTime: string;
  formattedResumedTime?: string;
  isOffHours: boolean;
}

export interface TaskPauseInfo {
  pauseSeconds: number;
  formattedTime: string;
  offHoursPauseSeconds: number;
  formattedOffHoursTime: string;
  isCurrentlyPaused: boolean;
  isOffHoursPaused: boolean;
  pauseReason?: string;
  pauseCategory?: string;
  pauseCount: number;
  countablePauseCount: number;
  offHoursPauseCount: number;
  sessions: DetailedPauseSessionView[];
}

export function getTaskPauseInfo(task: Partial<Task>): TaskPauseInfo {
  const pauseSeconds = getTaskPauseSeconds(task);
  const offHoursPauseSeconds = getTaskOffHoursPauseSeconds(task);
  const isCurrentlyPaused = task.status === 'pausado';
  const isOffHoursPaused = isTaskOffHoursPaused(task);
  let reason = task.pauseReason;

  const rawSessions = getTaskPauseSessions(task);
  const detailedSessions: DetailedPauseSessionView[] = rawSessions.map((s) => ({
    ...s,
    isOffHours: isOffHoursPause(s.category, s.reason),
    formattedDuration: formatSecondsToTime(s.durationSeconds || 0),
    formattedPausedAt: formatDateShort(s.pausedAt),
    formattedPausedTime: formatTimeOnly(s.pausedAt),
    formattedResumedTime: s.resumedAt ? formatTimeOnly(s.resumedAt) : undefined
  }));

  const offHoursPauseCount = detailedSessions.filter((s) => s.isOffHours).length;
  const countablePauseCount = detailedSessions.filter((s) => !s.isOffHours).length;

  const logs = task.logs || [];
  let detectedPauseCount = detailedSessions.length;
  if (task.pauseCount && task.pauseCount > detectedPauseCount) {
    detectedPauseCount = task.pauseCount;
  }
  if (detectedPauseCount === 0 && (isCurrentlyPaused || pauseSeconds > 0 || offHoursPauseSeconds > 0)) {
    detectedPauseCount = 1;
  }

  if (!reason && logs.length > 0) {
    const pauseLog = [...logs].reverse().find((l) => (l.message || '').toLowerCase().includes('paus'));
    if (pauseLog?.message) {
      const match = pauseLog.message.match(/motivo:\s*(.+)/i);
      if (match && match[1]) {
        reason = match[1].trim();
      }
    }
  }

  if (!reason && detailedSessions.length > 0) {
    const lastWithReason = [...detailedSessions].reverse().find((s) => s.reason);
    if (lastWithReason?.reason) {
      reason = lastWithReason.reason;
    }
  }

  return {
    pauseSeconds,
    formattedTime: formatSecondsToTime(pauseSeconds),
    offHoursPauseSeconds,
    formattedOffHoursTime: formatSecondsToTime(offHoursPauseSeconds),
    isCurrentlyPaused,
    isOffHoursPaused,
    pauseReason: reason,
    pauseCategory: task.pauseCategory,
    pauseCount: detectedPauseCount,
    countablePauseCount,
    offHoursPauseCount,
    sessions: detailedSessions
  };
}

/**
 * Formats detailed pause timeline for Excel and PDF exports
 */
export function formatDetailedPauseSessions(task: Partial<Task>): string {
  const sessions = getTaskPauseSessions(task);
  if (sessions.length === 0) return 'Sin pausas registradas';
  return sessions
    .map((s, idx) => {
      const timeStr = formatTimeOnly(s.pausedAt);
      const dateStr = formatDateShort(s.pausedAt);
      const durStr = formatSecondsToTime(s.durationSeconds || 0);
      const isOff = isOffHoursPause(s.category, s.reason);
      const offTag = isOff ? ' [Fuera de Horario Laboral • No contabilizado]' : '';
      const reasonStr = s.reason ? ` - ${s.reason}` : '';
      const stateStr = !s.resumedAt && task.status === 'pausado' ? ' (En curso)' : '';
      return `Pausa #${idx + 1}: ${timeStr} [${dateStr}] (${durStr})${stateStr}${offTag}${reasonStr}`;
    })
    .join('\r\n');
}

export interface TechnicianComment {
  id: string;
  author: string;
  message: string;
  timestamp: string;
  formattedDate: string;
}

/**
 * Extracts comments and notes written by technicians on a task,
 * excluding automated system status transition messages.
 */
export function getTaskTechnicianComments(task: Partial<Task>): TechnicianComment[] {
  const logs = task.logs || [];
  return logs
    .filter((l) => {
      if (!l || !l.message) return false;
      const msg = l.message.trim();
      if (!msg) return false;
      const lower = msg.toLowerCase();
      // Exclude automated system logs
      if (lower.startsWith('estado actualizado a')) return false;
      if (lower.startsWith('orden creada')) return false;
      if (lower.startsWith('▶️ trabajo reanudado')) return false;
      if (lower.startsWith('orden completada y cerrada')) return false;
      if (lower.startsWith('orden de trabajo cerrada globalmente')) return false;
      return true;
    })
    .map((l) => ({
      id: l.id || `${l.timestamp}-${Math.random()}`,
      author: l.author || 'Técnico',
      message: l.message,
      timestamp: l.timestamp,
      formattedDate: formatDateShort(l.timestamp)
    }));
}

/**
 * Formats structured used parts into a concise text list for display and exports
 */
export function formatUsedPartsSummary(task: Partial<Task>): string {
  if (task.usedParts && Array.isArray(task.usedParts) && task.usedParts.length > 0) {
    return task.usedParts
      .map((p) => `${p.quantity} ${p.unit || 'pza'} - ${p.name} (${p.code || 'S/C'})${p.notes ? ` [${p.notes}]` : ''}`)
      .join('; ');
  }
  if (task.materialsUsed && task.materialsUsed.trim()) {
    return task.materialsUsed.trim();
  }
  return '';
}

/**
 * Formats technician comments for export (Excel, CSV, Word, Print)
 */
export function formatTechnicianCommentsForExport(task: Partial<Task>): string {
  const comments = getTaskTechnicianComments(task);
  if (comments.length === 0) return 'Sin comentarios';
  return comments
    .map((c) => {
      const datePart = formatDateShort(c.timestamp);
      return `[${datePart}] ${c.author}: ${c.message}`;
    })
    .join('\n');
}

// =========================================================================
// CÁLCULO AUTOMÁTICO DE HORAS EXTRAS POR CIERRE FUERA DE HORARIO LABORAL
// =========================================================================

export type OvertimeReasonType = 'after_shift' | 'before_shift' | 'off_day';

export interface TaskTechnicianOvertimeEntry {
  taskId: string;
  licensePlate: string;
  taskTitle: string;
  techKey: TechnicianScheduleKey | 'default';
  techId: string;
  techName: string;
  completedAt: string;
  normalScheduleLabel: string;
  overtimeStartIso: string;
  overtimeEndIso: string;
  overtimeSeconds: number;
  overtimeDecimalHours: number;
  overtimeFormatted: string;
  overtimeType: OvertimeReasonType;
  overtimeReason: string;
}

export interface TaskOvertimeInfo {
  hasOvertime: boolean;
  overtimeSeconds: number;
  overtimeDecimalHours: number;
  overtimeFormatted: string;
  overtimeReason: string;
  normalScheduleLabel: string;
  completedAt?: string;
  entries: TaskTechnicianOvertimeEntry[];
}

export interface TechnicianOvertimeSummary {
  techId: string;
  techName: string;
  techKey: TechnicianScheduleKey | 'default';
  ordersCount: number;
  totalOvertimeSeconds: number;
  totalOvertimeDecimalHours: number;
  totalOvertimeFormatted: string;
  entries: TaskTechnicianOvertimeEntry[];
}

export interface OvertimeReportData {
  entries: TaskTechnicianOvertimeEntry[];
  byTechnician: TechnicianOvertimeSummary[];
  totalOvertimeSeconds: number;
  totalOvertimeDecimalHours: number;
  totalOvertimeFormatted: string;
  overtimeTasksCount: number;
}

function getNormalWorkWindowForOvertime(
  task: Partial<Task>,
  techKey: TechnicianScheduleKey | 'default',
  date: Date
): { startTime: string; endTime: string } | null {
  const hasManualStart = Boolean(
    task.workScheduleStart && parseTimeToMinutes(task.workScheduleStart, -1) >= 0
  );
  const hasManualEnd = Boolean(
    task.workScheduleEnd && parseTimeToMinutes(task.workScheduleEnd, -1) >= 0
  );

  if (hasManualStart && hasManualEnd) {
    const startTime = normalizeTime24(task.workScheduleStart, '06:00');
    const endTime = normalizeTime24(task.workScheduleEnd, '18:00');
    if (startTime !== endTime) {
      return { startTime, endTime };
    }
  }

  if (techKey !== 'default') {
    return getTechnicianDailyWorkWindow(techKey, date);
  }

  // Fallback for unassigned / non-rostered staff: Mon-Sat workshop hours, Sundays off
  if (date.getDay() === 0) return null;
  const globalCfg = getWorkScheduleConfig();
  if (globalCfg.startTime === globalCfg.endTime) {
    return { startTime: '06:00', endTime: '18:00' };
  }
  return { startTime: globalCfg.startTime, endTime: globalCfg.endTime };
}

function computeSingleTechOvertimeEntry(
  task: Partial<Task>,
  techId: string,
  techName: string,
  techKey: TechnicianScheduleKey | 'default',
  completedIso: string,
  completedDate: Date
): TaskTechnicianOvertimeEntry | null {
  const completedMs = completedDate.getTime();
  if (isNaN(completedMs)) return null;

  const dayStart = new Date(
    completedDate.getFullYear(),
    completedDate.getMonth(),
    completedDate.getDate(),
    0,
    0,
    0,
    0
  );
  const dayStartMs = dayStart.getTime();

  const startedIso = getTaskStartedIso(task) || task.createdAt || task.startDate;
  const startedMsRaw = startedIso ? new Date(startedIso).getTime() : NaN;
  const startedMs = !isNaN(startedMsRaw) && startedMsRaw <= completedMs ? startedMsRaw : completedMs;

  const normalWindow = getNormalWorkWindowForOvertime(task, techKey, completedDate);

  let overtimeStartMs: number | null = null;
  let overtimeType: OvertimeReasonType | null = null;
  let overtimeReason = '';
  let normalScheduleLabel = '';

  if (!normalWindow) {
    // Closed on a non-working day (Sunday, Kevin's Saturday, or alternating off-Saturday)
    overtimeType = 'off_day';
    const isSunday = completedDate.getDay() === 0;
    normalScheduleLabel = isSunday ? 'Domingo (Día libre)' : 'Sábado libre';
    overtimeReason = isSunday
      ? 'Cierre en domingo (día no laboral)'
      : 'Cierre en sábado no laboral';

    // Find the earliest activity on the closing day before completion
    const sameDayCandidates: number[] = [];
    if (startedMs >= dayStartMs && startedMs < completedMs) {
      sameDayCandidates.push(startedMs);
    }
    if (task.lastResumedAt) {
      const lr = new Date(task.lastResumedAt).getTime();
      if (!isNaN(lr) && lr >= dayStartMs && lr < completedMs) sameDayCandidates.push(lr);
    }
    if (task.createdAt) {
      const cr = new Date(task.createdAt).getTime();
      if (!isNaN(cr) && cr >= dayStartMs && cr < completedMs) sameDayCandidates.push(cr);
    }
    const sessions = getTaskPauseSessions(task);
    for (const s of sessions) {
      if (s.resumedAt) {
        const rMs = new Date(s.resumedAt).getTime();
        if (!isNaN(rMs) && rMs >= dayStartMs && rMs < completedMs) sameDayCandidates.push(rMs);
      }
    }
    for (const log of task.logs || []) {
      if (!log?.timestamp) continue;
      const lMs = new Date(log.timestamp).getTime();
      if (!isNaN(lMs) && lMs >= dayStartMs && lMs < completedMs) sameDayCandidates.push(lMs);
    }

    if (sameDayCandidates.length > 0) {
      overtimeStartMs = Math.min(...sameDayCandidates);
    } else if (startedMs < dayStartMs && completedMs - startedMs <= 14 * 3600 * 1000) {
      // Overnight work carried directly from the previous evening into early off-day morning
      const prevDay = new Date(
        completedDate.getFullYear(),
        completedDate.getMonth(),
        completedDate.getDate() - 1,
        12,
        0,
        0,
        0
      );
      const prevWin = getNormalWorkWindowForOvertime(task, techKey, prevDay);
      if (prevWin) {
        const prevEndMins = parseTimeToMinutes(prevWin.endTime, 1080);
        const prevShiftEndMs = new Date(
          prevDay.getFullYear(),
          prevDay.getMonth(),
          prevDay.getDate(),
          Math.floor(prevEndMins / 60),
          prevEndMins % 60,
          0,
          0
        ).getTime();
        overtimeStartMs = Math.max(prevShiftEndMs, startedMs);
      } else {
        overtimeStartMs = Math.max(dayStartMs, startedMs);
      }
    } else {
      // Closed on day off without a recorded start/resume on that same day: flag for review with 0s
      overtimeStartMs = completedMs;
    }
  } else {
    const startMins = parseTimeToMinutes(normalWindow.startTime, 360);
    const endMins = parseTimeToMinutes(normalWindow.endTime, 1080);
    if (startMins === endMins) return null;

    normalScheduleLabel = `${formatTime24To12(normalWindow.startTime)} - ${formatTime24To12(normalWindow.endTime)}`;

    const shiftStartMs = new Date(
      completedDate.getFullYear(),
      completedDate.getMonth(),
      completedDate.getDate(),
      Math.floor(startMins / 60),
      startMins % 60,
      0,
      0
    ).getTime();
    const shiftEndMs = new Date(
      completedDate.getFullYear(),
      completedDate.getMonth(),
      completedDate.getDate(),
      Math.floor(endMins / 60),
      endMins % 60,
      0,
      0
    ).getTime();

    if (startMins < endMins) {
      if (completedMs > shiftEndMs) {
        overtimeType = 'after_shift';
        overtimeStartMs = Math.max(shiftEndMs, startedMs);
        overtimeReason = `Cierre después de salida (${formatTime24To12(normalWindow.endTime)})`;
      } else if (completedMs < shiftStartMs) {
        overtimeType = 'before_shift';
        overtimeReason = `Cierre antes de entrada (${formatTime24To12(normalWindow.startTime)})`;
        if (startedMs < dayStartMs && completedMs - startedMs <= 14 * 3600 * 1000) {
          const prevDay = new Date(
            completedDate.getFullYear(),
            completedDate.getMonth(),
            completedDate.getDate() - 1,
            12,
            0,
            0,
            0
          );
          const prevWin = getNormalWorkWindowForOvertime(task, techKey, prevDay);
          if (prevWin) {
            const prevEndMins = parseTimeToMinutes(prevWin.endTime, 1080);
            const prevShiftEndMs = new Date(
              prevDay.getFullYear(),
              prevDay.getMonth(),
              prevDay.getDate(),
              Math.floor(prevEndMins / 60),
              prevEndMins % 60,
              0,
              0
            ).getTime();
            overtimeStartMs = Math.max(prevShiftEndMs, startedMs);
          } else {
            overtimeStartMs = Math.max(dayStartMs, startedMs);
          }
        } else {
          overtimeStartMs = Math.max(dayStartMs, startedMs);
        }
      } else {
        return null; // Closed within normal working hours
      }
    } else {
      // Overnight shift: off-hours are [shiftEndMs..shiftStartMs]
      if (completedMs > shiftEndMs && completedMs < shiftStartMs) {
        overtimeType = 'after_shift';
        overtimeStartMs = Math.max(shiftEndMs, startedMs);
        overtimeReason = `Cierre después de salida (${formatTime24To12(normalWindow.endTime)})`;
      } else {
        return null;
      }
    }
  }

  if (overtimeStartMs === null || !overtimeType) return null;

  const clampedStart = Math.min(overtimeStartMs, completedMs);
  const pauseIntervals = getPauseIntervalsInRange(task, clampedStart, completedMs, 'all');
  const pausedMs = mergeAndSumIntervalsMs(pauseIntervals);
  const overtimeSeconds = Math.max(0, Math.floor((completedMs - clampedStart - pausedMs) / 1000));

  // Ignore trivial <60s grace period right at shift boundary (keep off_day closures always visible)
  if (overtimeType !== 'off_day' && overtimeSeconds < 60) {
    return null;
  }

  const overtimeDecimalHours = Math.round((overtimeSeconds / 3600) * 100) / 100;

  return {
    taskId: task.id || '',
    licensePlate: task.licensePlate || '',
    taskTitle: task.title || 'Orden de Trabajo',
    techKey,
    techId,
    techName,
    completedAt: completedIso,
    normalScheduleLabel,
    overtimeStartIso: new Date(clampedStart).toISOString(),
    overtimeEndIso: completedIso,
    overtimeSeconds,
    overtimeDecimalHours,
    overtimeFormatted: overtimeSeconds > 0 ? formatSecondsToTime(overtimeSeconds) : 'Día libre',
    overtimeType,
    overtimeReason
  };
}

// Corte oficial de inicio del conteo de horas extras: Jueves 26 de noviembre de 2026 (desde ahora).
// Todas las órdenes cerradas antes de esta fecha/hora quedan en 0 horas extras.
export const OVERTIME_TRACKING_START_ISO = '2026-11-26T17:36:00.000Z';
export const OVERTIME_TRACKING_START_LABEL = 'jueves 26 de noviembre de 2026';
const OVERTIME_TRACKING_START_MS = new Date(OVERTIME_TRACKING_START_ISO).getTime();

function isAdminActorLabel(value?: string | null): boolean {
  const norm = (value || '').trim().toLowerCase();
  if (!norm) return false;
  return (
    norm === 'admin' ||
    norm === 'administrador' ||
    norm.startsWith('admin ') ||
    norm.startsWith('admin(') ||
    norm.startsWith('administrador ')
  );
}

/**
 * Resolves the technician who closed the work order.
 * Returns null if the order was closed by an Administrator or has no valid technician closer,
 * because overtime ONLY counts when a technician closes the order outside their working hours.
 */
function resolveClosingTechnicianForOvertime(
  task: Partial<Task>,
  technicians: Technician[] = []
): { techId: string; techName: string; techKey: TechnicianScheduleKey | 'default' } | null {
  const rawId = (task.closedByTechId || '').trim();
  const rawName = (task.closedByName || '').trim();

  if (isAdminActorLabel(rawId) || isAdminActorLabel(rawName)) {
    return null;
  }

  let closerId = rawId && rawId.toLowerCase() !== 'all' && rawId.toLowerCase() !== 'unassigned' && rawId.toLowerCase() !== 'default' ? rawId : '';
  let closerName = rawName && rawName.toLowerCase() !== 'sin asignar' && rawName.toLowerCase() !== 'taller' && rawName.toLowerCase() !== 'sistema' ? rawName : '';

  // Fallback to the latest completion log author only if closedBy fields were not yet populated
  if (!closerId && !closerName) {
    const logs = Array.isArray(task.logs) ? task.logs : [];
    for (let i = logs.length - 1; i >= 0; i--) {
      const msg = (logs[i]?.message || '').toLowerCase();
      if (
        msg.includes('orden completada') ||
        msg.includes('cerrada globalmente') ||
        msg.includes('estado actualizado a "completado"')
      ) {
        const author = (logs[i]?.author || '').trim();
        if (!author || isAdminActorLabel(author) || author.toLowerCase() === 'sistema') {
          return null;
        }
        closerName = author;
        break;
      }
    }
  }

  if (!closerId && !closerName) {
    return null;
  }

  const matchedTech = technicians.find(
    (t) =>
      (closerId && t.id === closerId) ||
      (closerName && t.name.toLowerCase().trim() === closerName.toLowerCase())
  );

  const resolvedId = matchedTech?.id || closerId || closerName;
  const resolvedName = matchedTech?.name || closerName || resolvedId;
  const resolvedKey =
    resolveTechnicianScheduleKey(resolvedId) ||
    resolveTechnicianScheduleKey(resolvedName) ||
    'default';

  const displayName =
    resolvedName && resolvedName.toLowerCase() !== 'técnico'
      ? resolvedName
      : resolvedKey !== 'default'
      ? TECHNICIAN_SCHEDULE_DISPLAY_NAMES[resolvedKey]
      : resolvedName;

  return {
    techId: resolvedId,
    techName: displayName,
    techKey: resolvedKey
  };
}

/**
 * Evaluates whether a completed work order was closed by a technician (from OVERTIME_TRACKING_START_ISO onward)
 * outside their personal working hours and calculates the resulting overtime ("Horas Extras").
 */
export function getTaskOvertimeInfo(
  task: Partial<Task>,
  technicians: Technician[] = []
): TaskOvertimeInfo {
  const empty: TaskOvertimeInfo = {
    hasOvertime: false,
    overtimeSeconds: 0,
    overtimeDecimalHours: 0,
    overtimeFormatted: '0 min',
    overtimeReason: '',
    normalScheduleLabel: '',
    entries: []
  };

  if (!task || !isTaskCompleted(task.status)) return empty;

  const completedIso = getTaskCompletedIso(task);
  if (!completedIso) return empty;
  const completedDate = new Date(completedIso);
  const completedMs = completedDate.getTime();
  if (isNaN(completedMs)) return empty;

  // Regla oficial: conteo en cero para cierres anteriores al jueves 26 de noviembre de 2026
  if (completedMs < OVERTIME_TRACKING_START_MS) {
    return empty;
  }

  // Regla oficial: solo suma horas extras cuando un TÉCNICO cierra la orden fuera de su horario laboral
  const closingTech = resolveClosingTechnicianForOvertime(task, technicians);
  if (!closingTech) {
    return empty;
  }

  const entry = computeSingleTechOvertimeEntry(
    task,
    closingTech.techId,
    closingTech.techName,
    closingTech.techKey,
    completedIso,
    completedDate
  );

  if (!entry) return empty;

  return {
    hasOvertime: true,
    overtimeSeconds: entry.overtimeSeconds,
    overtimeDecimalHours: entry.overtimeDecimalHours,
    overtimeFormatted: entry.overtimeFormatted,
    overtimeReason: entry.overtimeReason,
    normalScheduleLabel: entry.normalScheduleLabel,
    completedAt: completedIso,
    entries: [entry]
  };
}

/**
 * Builds aggregated overtime report data across a list of tasks (per-entry log + per-technician totals).
 */
export function buildOvertimeReportData(
  tasks: Task[],
  technicians: Technician[] = [],
  filterTechId?: string
): OvertimeReportData {
  const entries: TaskTechnicianOvertimeEntry[] = [];
  const overtimeTaskIds = new Set<string>();

  for (const task of tasks) {
    const info = getTaskOvertimeInfo(task, technicians);
    if (!info.hasOvertime) continue;

    for (const entry of info.entries) {
      if (filterTechId && filterTechId !== 'all' && filterTechId !== 'unassigned') {
        const filterKey = resolveTechnicianScheduleKey(filterTechId);
        const matchesId = entry.techId === filterTechId;
        const matchesKey = Boolean(filterKey && entry.techKey === filterKey);
        if (!matchesId && !matchesKey) continue;
      }
      entries.push(entry);
      if (task.id) overtimeTaskIds.add(task.id);
    }
  }

  // Sort entries newest closing timestamp first
  entries.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

  const byTechMap = new Map<string, TechnicianOvertimeSummary>();
  for (const entry of entries) {
    const groupKey = entry.techKey !== 'default' ? entry.techKey : entry.techId;
    const existing = byTechMap.get(groupKey);
    if (existing) {
      existing.ordersCount += 1;
      existing.totalOvertimeSeconds += entry.overtimeSeconds;
      existing.entries.push(entry);
    } else {
      byTechMap.set(groupKey, {
        techId: entry.techId,
        techName: entry.techName,
        techKey: entry.techKey,
        ordersCount: 1,
        totalOvertimeSeconds: entry.overtimeSeconds,
        totalOvertimeDecimalHours: 0,
        totalOvertimeFormatted: '',
        entries: [entry]
      });
    }
  }

  const byTechnician = Array.from(byTechMap.values())
    .map((s) => ({
      ...s,
      totalOvertimeDecimalHours: Math.round((s.totalOvertimeSeconds / 3600) * 100) / 100,
      totalOvertimeFormatted:
        s.totalOvertimeSeconds > 0 ? formatSecondsToTime(s.totalOvertimeSeconds) : 'Día libre'
    }))
    .sort((a, b) => b.totalOvertimeSeconds - a.totalOvertimeSeconds || b.ordersCount - a.ordersCount);

  const totalOvertimeSeconds = entries.reduce((sum, e) => sum + e.overtimeSeconds, 0);
  const totalOvertimeDecimalHours = Math.round((totalOvertimeSeconds / 3600) * 100) / 100;

  return {
    entries,
    byTechnician,
    totalOvertimeSeconds,
    totalOvertimeDecimalHours,
    totalOvertimeFormatted: formatSecondsToTime(totalOvertimeSeconds),
    overtimeTasksCount: overtimeTaskIds.size
  };
}

export interface RecurringWorkOrderTemplate {
  key: string;
  title: string;
  description: string;
  category: 'Mantenimiento' | 'Soporte Técnico';
  priority: TaskPriority;
  materialsUsed?: string;
  count: number;
  isRecurrent: boolean;
  isPreset?: boolean;
  lastUsedAt: string;
  matchesCurrentPlate: boolean;
  descriptionVariants: Array<{ text: string; count: number }>;
}

export interface RecurringDescriptionOption {
  key: string;
  text: string;
  count: number;
  isRecurrent: boolean;
  sampleTitle: string;
  category: 'Mantenimiento' | 'Soporte Técnico';
  priority: TaskPriority;
  matchesCurrentTitle: boolean;
  matchesCurrentPlate: boolean;
  lastUsedAt: string;
}

/**
 * Normalizes a title or description string for grouping recurring entries across casing, accents, and spacing.
 */
export function normalizeTemplateText(text?: string | null): string {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const BUILTIN_ASSISTANCE_PRESETS: Array<{
  key: string;
  title: string;
  category: 'Mantenimiento' | 'Soporte Técnico';
  priority: TaskPriority;
}> = [
  {
    key: 'asistencia local',
    title: 'Asistencia Local',
    category: 'Soporte Técnico',
    priority: 'media'
  },
  {
    key: 'asistencia internacional',
    title: 'Asistencia Internacional',
    category: 'Soporte Técnico',
    priority: 'alta'
  }
];

/**
 * Mines recurring work orders directly from the existing tasks database,
 * grouping by normalized title and returning only recurrent entries (count >= 2)
 * alongside the built-in Asistencia Local and Asistencia Internacional presets.
 */
export function buildRecurringWorkOrderTemplates(
  tasks: Task[],
  currentPlate?: string,
  options?: { onlyRecurrent?: boolean }
): RecurringWorkOrderTemplate[] {
  const onlyRecurrent = options?.onlyRecurrent !== false;
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const normPlateQuery = normalizeLicensePlate(currentPlate);

  interface GroupAcc {
    key: string;
    titles: Map<string, { raw: string; count: number; latestMs: number }>;
    descriptions: Map<string, { raw: string; count: number; latestMs: number }>;
    categories: Map<'Mantenimiento' | 'Soporte Técnico', number>;
    priorities: Map<TaskPriority, number>;
    materials: Map<string, { raw: string; count: number; latestMs: number }>;
    plates: Set<string>;
    count: number;
    latestMs: number;
    lastUsedAt: string;
  }

  const groups = new Map<string, GroupAcc>();

  for (const t of safeTasks) {
    const rawTitle = String(t?.title || '').trim().replace(/\s+/g, ' ');
    const key = normalizeTemplateText(rawTitle);
    if (!key || key.length < 3) continue;

    const tsIso = t.createdAt || t.updatedAt || '';
    const tsMs = tsIso ? new Date(tsIso).getTime() : 0;
    const safeMs = isNaN(tsMs) ? 0 : tsMs;

    let acc = groups.get(key);
    if (!acc) {
      acc = {
        key,
        titles: new Map(),
        descriptions: new Map(),
        categories: new Map(),
        priorities: new Map(),
        materials: new Map(),
        plates: new Set(),
        count: 0,
        latestMs: 0,
        lastUsedAt: tsIso
      };
      groups.set(key, acc);
    }

    acc.count += 1;
    if (safeMs >= acc.latestMs) {
      acc.latestMs = safeMs;
      if (tsIso) acc.lastUsedAt = tsIso;
    }

    const titleEntry = acc.titles.get(rawTitle) || { raw: rawTitle, count: 0, latestMs: 0 };
    titleEntry.count += 1;
    if (safeMs >= titleEntry.latestMs) titleEntry.latestMs = safeMs;
    acc.titles.set(rawTitle, titleEntry);

    const rawDesc = String(t.description || '').trim();
    const normDesc = normalizeTemplateText(rawDesc);
    if (normDesc.length >= 4) {
      const descEntry = acc.descriptions.get(normDesc) || { raw: rawDesc, count: 0, latestMs: 0 };
      descEntry.count += 1;
      if (safeMs >= descEntry.latestMs) {
        descEntry.latestMs = safeMs;
        descEntry.raw = rawDesc;
      }
      acc.descriptions.set(normDesc, descEntry);
    }

    const cat: 'Mantenimiento' | 'Soporte Técnico' =
      t.category === 'Soporte Técnico' ? 'Soporte Técnico' : 'Mantenimiento';
    acc.categories.set(cat, (acc.categories.get(cat) || 0) + 1);

    const prio: TaskPriority =
      t.priority === 'urgente' || t.priority === 'alta' || t.priority === 'baja' ? t.priority : 'media';
    acc.priorities.set(prio, (acc.priorities.get(prio) || 0) + 1);

    const rawMats = String(t.materialsUsed || '').trim();
    const normMats = normalizeTemplateText(rawMats);
    if (normMats.length >= 3) {
      const matEntry = acc.materials.get(normMats) || { raw: rawMats, count: 0, latestMs: 0 };
      matEntry.count += 1;
      if (safeMs >= matEntry.latestMs) {
        matEntry.latestMs = safeMs;
        matEntry.raw = rawMats;
      }
      acc.materials.set(normMats, matEntry);
    }

    const np = normalizeLicensePlate(t.licensePlate);
    if (np) acc.plates.add(np);
  }

  const pickTopCategory = (map: Map<'Mantenimiento' | 'Soporte Técnico', number>) => {
    let best: 'Mantenimiento' | 'Soporte Técnico' = 'Mantenimiento';
    let bestCount = -1;
    map.forEach((c, k) => {
      if (c > bestCount) {
        bestCount = c;
        best = k;
      }
    });
    return best;
  };

  const pickTopPriority = (map: Map<TaskPriority, number>) => {
    let best: TaskPriority = 'media';
    let bestCount = -1;
    map.forEach((c, k) => {
      if (c > bestCount) {
        bestCount = c;
        best = k;
      }
    });
    return best;
  };

  const presetKeys = new Set(BUILTIN_ASSISTANCE_PRESETS.map((p) => p.key));
  const result: RecurringWorkOrderTemplate[] = [];

  for (const preset of BUILTIN_ASSISTANCE_PRESETS) {
    const acc = groups.get(preset.key);
    if (acc) {
      const sortedDescs = Array.from(acc.descriptions.values()).sort(
        (a, b) => b.count - a.count || b.latestMs - a.latestMs
      );
      const sortedMats = Array.from(acc.materials.values()).sort(
        (a, b) => b.count - a.count || b.latestMs - a.latestMs
      );
      result.push({
        key: preset.key,
        title: preset.title,
        description: sortedDescs[0]?.raw || '',
        category: pickTopCategory(acc.categories),
        priority: pickTopPriority(acc.priorities),
        materialsUsed: sortedMats[0]?.raw || undefined,
        count: acc.count,
        isRecurrent: acc.count >= 2,
        isPreset: true,
        lastUsedAt: acc.lastUsedAt,
        matchesCurrentPlate: Boolean(normPlateQuery.length >= 2 && acc.plates.has(normPlateQuery)),
        descriptionVariants: sortedDescs.slice(0, 4).map((d) => ({ text: d.raw, count: d.count }))
      });
    } else {
      result.push({
        key: preset.key,
        title: preset.title,
        description: '',
        category: preset.category,
        priority: preset.priority,
        count: 0,
        isRecurrent: false,
        isPreset: true,
        lastUsedAt: '',
        matchesCurrentPlate: false,
        descriptionVariants: []
      });
    }
  }

  const dbTemplates: RecurringWorkOrderTemplate[] = [];
  groups.forEach((acc) => {
    if (presetKeys.has(acc.key)) return;
    const isRecurrent = acc.count >= 2;
    if (onlyRecurrent && !isRecurrent) return;

    const sortedTitles = Array.from(acc.titles.values()).sort(
      (a, b) => b.count - a.count || b.latestMs - a.latestMs
    );
    const sortedDescs = Array.from(acc.descriptions.values()).sort(
      (a, b) => b.count - a.count || b.latestMs - a.latestMs
    );
    const sortedMats = Array.from(acc.materials.values()).sort(
      (a, b) => b.count - a.count || b.latestMs - a.latestMs
    );

    const bestTitle = sortedTitles[0]?.raw || '';
    const bestDesc = sortedDescs[0]?.raw || '';
    const matchesCurrentPlate = Boolean(normPlateQuery.length >= 2 && acc.plates.has(normPlateQuery));

    dbTemplates.push({
      key: acc.key,
      title: bestTitle,
      description: bestDesc,
      category: pickTopCategory(acc.categories),
      priority: pickTopPriority(acc.priorities),
      materialsUsed: sortedMats[0]?.raw || undefined,
      count: acc.count,
      isRecurrent,
      isPreset: false,
      lastUsedAt: acc.lastUsedAt,
      matchesCurrentPlate,
      descriptionVariants: sortedDescs.slice(0, 4).map((d) => ({ text: d.raw, count: d.count }))
    });
  });

  dbTemplates.sort((a, b) => {
    if (a.matchesCurrentPlate !== b.matchesCurrentPlate) return a.matchesCurrentPlate ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    const hasDescDiff = (b.description ? 1 : 0) - (a.description ? 1 : 0);
    if (hasDescDiff !== 0) return hasDescDiff;
    return new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime();
  });

  return [...result, ...dbTemplates];
}

/**
 * Mines recurring descriptions directly from existing tasks in the database,
 * returning only recurrent descriptions (count >= 2) by default, prioritized by
 * match with the current title/license plate and highest frequency.
 */
export function buildRecurringDescriptions(
  tasks: Task[],
  currentTitle?: string,
  currentPlate?: string,
  options?: { onlyRecurrent?: boolean }
): RecurringDescriptionOption[] {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];
  const onlyRecurrent = options?.onlyRecurrent !== false;

  const normCurrentTitle = normalizeTemplateText(currentTitle);
  const normCurrentPlate = normalizeLicensePlate(currentPlate);

  interface DescAcc {
    key: string;
    rawText: string;
    count: number;
    latestMs: number;
    lastUsedAt: string;
    titles: Map<string, { raw: string; count: number }>;
    categories: Map<'Mantenimiento' | 'Soporte Técnico', number>;
    priorities: Map<TaskPriority, number>;
    matchesCurrentTitle: boolean;
    matchesCurrentPlate: boolean;
  }

  const groups = new Map<string, DescAcc>();

  for (const t of tasks) {
    const rawDesc = String(t?.description || '').trim();
    const key = normalizeTemplateText(rawDesc);
    if (!key || key.length < 4) continue;

    const tsIso = t.createdAt || t.updatedAt || '';
    const tsMs = tsIso ? new Date(tsIso).getTime() : 0;
    const safeMs = isNaN(tsMs) ? 0 : tsMs;

    let acc = groups.get(key);
    if (!acc) {
      acc = {
        key,
        rawText: rawDesc,
        count: 0,
        latestMs: 0,
        lastUsedAt: tsIso,
        titles: new Map(),
        categories: new Map(),
        priorities: new Map(),
        matchesCurrentTitle: false,
        matchesCurrentPlate: false
      };
      groups.set(key, acc);
    }

    acc.count += 1;
    if (safeMs >= acc.latestMs) {
      acc.latestMs = safeMs;
      acc.rawText = rawDesc;
      if (tsIso) acc.lastUsedAt = tsIso;
    }

    const rawTitle = String(t.title || '').trim().replace(/\s+/g, ' ');
    const normTaskTitle = normalizeTemplateText(rawTitle);
    if (rawTitle) {
      const tEntry = acc.titles.get(rawTitle) || { raw: rawTitle, count: 0 };
      tEntry.count += 1;
      acc.titles.set(rawTitle, tEntry);
    }

    if (
      normCurrentTitle.length >= 3 &&
      normTaskTitle &&
      (normTaskTitle === normCurrentTitle ||
        normTaskTitle.includes(normCurrentTitle) ||
        normCurrentTitle.includes(normTaskTitle))
    ) {
      acc.matchesCurrentTitle = true;
    }

    if (normCurrentPlate.length >= 2 && normalizeLicensePlate(t.licensePlate) === normCurrentPlate) {
      acc.matchesCurrentPlate = true;
    }

    const cat: 'Mantenimiento' | 'Soporte Técnico' =
      t.category === 'Soporte Técnico' ? 'Soporte Técnico' : 'Mantenimiento';
    acc.categories.set(cat, (acc.categories.get(cat) || 0) + 1);

    const prio: TaskPriority =
      t.priority === 'urgente' || t.priority === 'alta' || t.priority === 'baja' ? t.priority : 'media';
    acc.priorities.set(prio, (acc.priorities.get(prio) || 0) + 1);
  }

  const optionsList: RecurringDescriptionOption[] = [];
  groups.forEach((acc) => {
    const isRecurrent = acc.count >= 2;
    if (onlyRecurrent && !isRecurrent) return;

    const topTitle = Array.from(acc.titles.values()).sort((a, b) => b.count - a.count)[0]?.raw || '';
    let topCategory: 'Mantenimiento' | 'Soporte Técnico' = 'Mantenimiento';
    let topCatCount = -1;
    acc.categories.forEach((c, k) => {
      if (c > topCatCount) {
        topCatCount = c;
        topCategory = k;
      }
    });
    let topPriority: TaskPriority = 'media';
    let topPrioCount = -1;
    acc.priorities.forEach((c, k) => {
      if (c > topPrioCount) {
        topPrioCount = c;
        topPriority = k;
      }
    });

    optionsList.push({
      key: acc.key,
      text: acc.rawText,
      count: acc.count,
      isRecurrent,
      sampleTitle: topTitle,
      category: topCategory,
      priority: topPriority,
      matchesCurrentTitle: acc.matchesCurrentTitle,
      matchesCurrentPlate: acc.matchesCurrentPlate,
      lastUsedAt: acc.lastUsedAt
    });
  });

  optionsList.sort((a, b) => {
    if (a.matchesCurrentTitle !== b.matchesCurrentTitle) return a.matchesCurrentTitle ? -1 : 1;
    if (a.matchesCurrentPlate !== b.matchesCurrentPlate) return a.matchesCurrentPlate ? -1 : 1;
    if (b.count !== a.count) return b.count - a.count;
    return new Date(b.lastUsedAt || 0).getTime() - new Date(a.lastUsedAt || 0).getTime();
  });

  return optionsList;
}

