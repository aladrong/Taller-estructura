import { Task, Technician, AdminUser } from '../types';
import { formatDateShort, getWorkingDurationMsInRange } from './formatters';
import { doc, setDoc } from 'firebase/firestore';
import {
  db,
  sanitizeForFirestore,
  isFirestoreWritePaused,
  executeFirestoreWrite
} from '../services/firebase';

function persistWhatsAppSettingToCloud(patch: Record<string, any>) {
  if (isFirestoreWritePaused()) return;
  try {
    executeFirestoreWrite(() =>
      setDoc(
        doc(db, 'system', 'whatsapp_settings'),
        sanitizeForFirestore({ ...patch, updatedAt: new Date().toISOString() }),
        { merge: true }
      )
    ).catch(() => {});
  } catch {}
}

/**
 * Returns the current application base URL safely.
 * CRITICAL: Converts private development URLs (ais-dev-*) to public shared URLs (ais-pre-*).
 * Development URLs (ais-dev-*) are restricted to authenticated AI Studio container sessions,
 * causing 403 Forbidden errors when opened on a technician's mobile phone or external device.
 */
export function getAppBaseUrl(): string {
  if (typeof window !== 'undefined') {
    let origin = window.location.origin;
    if (origin.includes('ais-dev-')) {
      origin = origin.replace('ais-dev-', 'ais-pre-');
    }
    const pathname = window.location.pathname || '';
    return `${origin}${pathname}`.replace(/\/+$/, '');
  }
  return '';
}

/**
 * Strips formatting characters (spaces, dashes, parentheses) from a phone number.
 * WhatsApp requires digits with country code (e.g. 50376078434 or 5215512345678).
 * Automatically adds El Salvador country code (503) if an 8-digit local phone is provided.
 */
export function cleanPhoneNumber(phone?: string): string {
  if (!phone) return '';
  // Remove all non-digits
  let digitsOnly = phone.replace(/\D/g, '');
  // If exactly 8 digits (standard El Salvador mobile/landline like 76078434), prefix with 503
  if (digitsOnly.length === 8) {
    digitsOnly = `503${digitsOnly}`;
  }
  return digitsOnly;
}

/**
 * Compares two phone numbers reliably regardless of formatting or country code prefix (+503 / 503).
 */
export function doPhoneNumbersMatch(phoneA?: string, phoneB?: string): boolean {
  const cleanA = cleanPhoneNumber(phoneA);
  const cleanB = cleanPhoneNumber(phoneB);
  if (!cleanA || !cleanB || cleanA.length < 8 || cleanB.length < 8) return false;
  if (cleanA === cleanB) return true;
  // Compare last 8 digits to handle local vs international formats cleanly
  return cleanA.slice(-8) === cleanB.slice(-8);
}

/**
 * Default Administrator WhatsApp notification recipient: Donato (77004603 / +503 7700-4603)
 */
export const DEFAULT_ADMIN_WHATSAPP_PHONE = '50377004603';
export const DEFAULT_ADMIN_NAME = 'Donato';

/**
 * Resolves the Administrator WhatsApp number from explicit candidates, stored config, or optional fallback.
 */
export function getAdminWhatsAppPhone(
  preferredCandidates?: Array<string | undefined | null>,
  fallbackPhone = ''
): string {
  if (Array.isArray(preferredCandidates)) {
    for (const candidate of preferredCandidates) {
      const cleaned = cleanPhoneNumber(candidate || '');
      if (cleaned.length >= 8) {
        return cleaned;
      }
    }
  }
  if (typeof window !== 'undefined') {
    const stored = cleanPhoneNumber(localStorage.getItem('tallertv_admin_whatsapp_phone') || '');
    if (stored.length >= 8) {
      return stored;
    }
  }
  const cleanFallback = cleanPhoneNumber(fallbackPhone);
  return cleanFallback.length >= 8 ? cleanFallback : '';
}

export function setAdminWhatsAppPhone(phone?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned = cleanPhoneNumber(phone || '');
    if (cleaned.length >= 8) {
      localStorage.setItem('tallertv_admin_whatsapp_phone', cleaned);
      persistWhatsAppSettingToCloud({ adminPhone: cleaned });
    } else {
      localStorage.removeItem('tallertv_admin_whatsapp_phone');
    }
  } catch (e) {}
}

export function isAutoNotifyAdminOnCompletionEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = localStorage.getItem('tallertv_auto_notify_admin_completed');
  if (stored === null) return true; // Enabled by default
  return stored === 'true';
}

export function setAutoNotifyAdminOnCompletionEnabled(enabled: boolean, adminPhone?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const cleanedPhone = cleanPhoneNumber(adminPhone || '');
    localStorage.setItem('tallertv_auto_notify_admin_completed', enabled ? 'true' : 'false');
    if (cleanedPhone.length >= 8) {
      localStorage.setItem('tallertv_admin_whatsapp_phone', cleanedPhone);
    }
    persistWhatsAppSettingToCloud({
      autoNotifyAdminOnCompletion: enabled,
      ...(cleanedPhone.length >= 8 ? { adminPhone: cleanedPhone } : {})
    });
    window.dispatchEvent(
      new CustomEvent('tallertv-whatsapp-settings-changed', {
        detail: { autoNotifyAdminOnCompletion: enabled, adminPhone: cleanedPhone }
      })
    );
  } catch (e) {}
}

/**
 * Prolonged Pause Alert Settings (default: enabled, 24 hours threshold)
 */
export const DEFAULT_LONG_PAUSE_THRESHOLD_HOURS = 24;

export function isAutoNotifyLongPauseEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = localStorage.getItem('tallertv_auto_notify_long_pause');
  if (stored === null) return true; // Enabled by default
  return stored === 'true';
}

export function setAutoNotifyLongPauseEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('tallertv_auto_notify_long_pause', enabled ? 'true' : 'false');
    persistWhatsAppSettingToCloud({
      autoNotifyLongPause: enabled,
      longPauseThresholdHours: getLongPauseThresholdHours()
    });
    window.dispatchEvent(
      new CustomEvent('tallertv-whatsapp-settings-changed', {
        detail: { autoNotifyLongPause: enabled }
      })
    );
  } catch (e) {}
}

export function getLongPauseThresholdHours(): number {
  if (typeof window === 'undefined') return DEFAULT_LONG_PAUSE_THRESHOLD_HOURS;
  const raw = localStorage.getItem('tallertv_long_pause_threshold_hours');
  const parsed = raw ? Number(raw) : NaN;
  if (!isNaN(parsed) && parsed >= 1 && parsed <= 168) {
    return parsed;
  }
  return DEFAULT_LONG_PAUSE_THRESHOLD_HOURS;
}

export function setLongPauseThresholdHours(hours: number): void {
  if (typeof window === 'undefined') return;
  const safeHours = Math.max(1, Math.min(168, Math.round(hours) || DEFAULT_LONG_PAUSE_THRESHOLD_HOURS));
  try {
    localStorage.setItem('tallertv_long_pause_threshold_hours', String(safeHours));
    persistWhatsAppSettingToCloud({
      longPauseThresholdHours: safeHours,
      autoNotifyLongPause: isAutoNotifyLongPauseEnabled()
    });
    window.dispatchEvent(
      new CustomEvent('tallertv-whatsapp-settings-changed', {
        detail: { longPauseThresholdHours: safeHours }
      })
    );
  } catch (e) {}
}

/**
 * Formats a pause duration in milliseconds into human-readable Spanish (e.g. "26h 15m" or "1 día y 4h").
 */
export function formatLongPauseDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMins = Math.floor(safeMs / (1000 * 60));
  const totalHours = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (totalHours < 24) {
    return remMins > 0 ? `${totalHours}h ${remMins}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  if (remHours > 0) {
    return `${days} ${days === 1 ? 'día' : 'días'} y ${remHours}h (${totalHours}h total)`;
  }
  return `${days} ${days === 1 ? 'día' : 'días'} (${totalHours}h total)`;
}

/**
 * Unique key for a specific pause session on a task so alerts trigger once per prolonged pause session.
 */
export function getLongPauseSessionKey(taskId: string, pausedAt?: string): string {
  return `${taskId}::${pausedAt || 'unknown'}`;
}

export interface LongPauseAlertRecord {
  adminSentAt?: number;
  techSentAt?: Record<string, number>;
  snoozedUntil?: number;
  autoTriggeredAt?: number;
}

const LONG_PAUSE_RECORDS_STORAGE_KEY = 'tallertv_long_pause_alert_records_v1';

export function getLongPauseAlertRecords(): Record<string, LongPauseAlertRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LONG_PAUSE_RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function updateLongPauseAlertRecord(
  sessionKey: string,
  updater: (prev: LongPauseAlertRecord) => LongPauseAlertRecord
): LongPauseAlertRecord {
  const records = getLongPauseAlertRecords();
  const next = updater(records[sessionKey] || {});
  records[sessionKey] = next;
  // Prune old records beyond 150 entries
  const keys = Object.keys(records);
  if (keys.length > 150) {
    keys.slice(0, keys.length - 150).forEach((k) => delete records[k]);
  }
  try {
    localStorage.setItem(LONG_PAUSE_RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {}
  return next;
}

export function buildLongPauseAdminWhatsAppMessage(
  task: Partial<Task>,
  pausedDurationText: string,
  pausedByName: string,
  pauseReason?: string,
  assignedTechNames?: string
): string {
  const plateStr = task.licensePlate ? task.licensePlate.toUpperCase() : 'N/A';
  const titleStr = task.title || 'Orden de Trabajo';
  const pausedAtStr = task.pausedAt ? formatDateShort(task.pausedAt) : 'N/A';
  const reasonStr = (pauseReason || task.pauseReason || 'No especificado').trim();
  const appLink = getAppBaseUrl();

  return `⚠️ *ALERTA: ORDEN EN PAUSA PROLONGADA*

🚗 *Vehículo / Placa*: ${plateStr}
📋 *Trabajo*: ${titleStr}
⏱️ *Tiempo en pausa*: ${pausedDurationText}
📅 *Pausada desde*: ${pausedAtStr}
👤 *Pausada por*: ${pausedByName}
${assignedTechNames ? `🔧 *Técnico(s) asignado(s)*: ${assignedTechNames}\n` : ''}📝 *Motivo de pausa*: ${reasonStr}

📲 *Revisar en el sistema*:
${appLink}`;
}

export function buildLongPauseTechWhatsAppMessage(
  task: Partial<Task>,
  tech: Technician,
  pausedDurationText: string,
  pausedByName: string,
  pauseReason?: string,
  options?: { includePinInLink?: boolean; appUrl?: string }
): string {
  const plateStr = task.licensePlate ? task.licensePlate.toUpperCase() : 'N/A';
  const titleStr = task.title || 'Orden de Trabajo';
  const pausedAtStr = task.pausedAt ? formatDateShort(task.pausedAt) : 'N/A';
  const reasonStr = (pauseReason || task.pauseReason || 'No especificado').trim();
  const deepLink = getTechnicianDeepLink(tech, options?.includePinInLink !== false, options?.appUrl, task.id);

  return `⚠️ *RECORDATORIO: ORDEN EN PAUSA PROLONGADA*

👤 *Técnico*: ${tech.name}
🚗 *Vehículo / Placa*: ${plateStr}
📋 *Trabajo*: ${titleStr}
⏱️ *Tiempo en pausa*: ${pausedDurationText}
📅 *Pausada desde*: ${pausedAtStr}
⏸️ *Dejada en pausa por*: ${pausedByName}
📝 *Motivo*: ${reasonStr}

Por favor verifica el estado de esta orden para reanudarla o actualizar al Administrador.

📲 *Abrir orden directamente*:
${deepLink}`;
}

export interface ProlongedPauseTechRecipient {
  tech: Technician;
  phone: string;
  cleanPhone: string;
  message: string;
  isPauser: boolean;
}

export interface ProlongedPauseAlertItem {
  task: Task;
  sessionKey: string;
  pausedAt: string;
  pausedDurationMs: number;
  pausedDurationText: string;
  pausedByName: string;
  pauseReason: string;
  adminPhone: string;
  adminMessage: string;
  techRecipients: ProlongedPauseTechRecipient[];
}

/**
 * Evaluates all tasks currently in 'pausado' status that have exceeded the prolonged pause threshold (default 24h)
 * and builds ready-to-send WhatsApp alert payloads for both the Administrator and the responsible technician(s).
 */
export function getProlongedPausedTasks(
  tasks: Task[],
  technicians: Technician[],
  thresholdHours = getLongPauseThresholdHours(),
  nowMs = Date.now(),
  admins: AdminUser[] = [],
  fallbackAdminPhone = ''
): ProlongedPauseAlertItem[] {
  const thresholdMs = Math.max(1, thresholdHours) * 3600 * 1000;
  const items: ProlongedPauseAlertItem[] = [];

  for (const task of tasks) {
    if (!task || task.status !== 'pausado') continue;
    const ownerAdmin = task.adminId ? admins.find((a) => a.id === task.adminId) : undefined;
    const adminPhone = getAdminWhatsAppPhone([ownerAdmin?.phone, fallbackAdminPhone]);

    // Determine effective pause start timestamp
    const sessions = Array.isArray(task.pauseSessions) ? task.pauseSessions : [];
    const activeSession = [...sessions].reverse().find((s) => s && !s.resumedAt) || sessions[sessions.length - 1];
    const pausedAtIso = task.pausedAt || activeSession?.pausedAt || task.updatedAt;
    if (!pausedAtIso) continue;

    const pausedAtMs = new Date(pausedAtIso).getTime();
    if (isNaN(pausedAtMs)) continue;

    const elapsedMs = nowMs - pausedAtMs;
    if (elapsedMs < thresholdMs) continue;

    const pausedByRaw =
      (activeSession as any)?.author ||
      (activeSession as any)?.pausedBy ||
      '';
    const pauseReason = (task.pauseReason || activeSession?.reason || 'Sin motivo especificado').trim();
    const pausedDurationText = formatLongPauseDuration(elapsedMs);

    // Resolve assigned technicians for this work order
    const assignedIds = new Set<string>();
    if (Array.isArray(task.assignedToIds)) {
      task.assignedToIds.forEach((id) => {
        if (id && id !== 'unassigned') assignedIds.add(String(id).trim());
      });
    }
    if (task.assignedTo && task.assignedTo !== 'unassigned') {
      String(task.assignedTo)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((id) => assignedIds.add(id));
    }

    const assignedTechs = technicians.filter((t) => assignedIds.has(t.id));

    // Match the technician who actually paused the task (by author name)
    const normPausedBy = pausedByRaw.trim().toLowerCase();
    const pauserTech = normPausedBy
      ? technicians.find(
          (t) =>
            t.name.trim().toLowerCase() === normPausedBy ||
            t.name.trim().toLowerCase().includes(normPausedBy) ||
            normPausedBy.includes(t.name.trim().toLowerCase())
        )
      : undefined;

    // Merge pauser + assigned technicians, putting the technician who paused it FIRST
    const mergedTechMap = new Map<string, { tech: Technician; isPauser: boolean }>();
    if (pauserTech) {
      mergedTechMap.set(pauserTech.id, { tech: pauserTech, isPauser: true });
    }
    for (const tech of assignedTechs) {
      if (!mergedTechMap.has(tech.id)) {
        const isImplicitPauser =
          !pauserTech &&
          assignedTechs.length === 1 &&
          (!normPausedBy || normPausedBy === 'técnico' || normPausedBy === 'tecnico');
        mergedTechMap.set(tech.id, { tech, isPauser: isImplicitPauser });
      }
    }

    const pausedByName =
      pausedByRaw.trim() ||
      pauserTech?.name ||
      (assignedTechs.length === 1 ? assignedTechs[0].name : task.assignedToName || 'Técnico');

    const assignedTechNames =
      assignedTechs.length > 0
        ? assignedTechs.map((t) => t.name).join(', ')
        : task.assignedToName || '';

    const adminMessage = buildLongPauseAdminWhatsAppMessage(
      { ...task, pausedAt: pausedAtIso },
      pausedDurationText,
      pausedByName,
      pauseReason,
      assignedTechNames
    );

    const techRecipients: ProlongedPauseTechRecipient[] = Array.from(mergedTechMap.values()).map(
      ({ tech, isPauser }) => {
        const cleaned = cleanPhoneNumber(tech.phone);
        return {
          tech,
          phone: tech.phone || '',
          cleanPhone: cleaned,
          isPauser,
          message: buildLongPauseTechWhatsAppMessage(
            { ...task, pausedAt: pausedAtIso },
            tech,
            pausedDurationText,
            pausedByName,
            pauseReason
          )
        };
      }
    );

    items.push({
      task,
      sessionKey: getLongPauseSessionKey(task.id, pausedAtIso),
      pausedAt: pausedAtIso,
      pausedDurationMs: elapsedMs,
      pausedDurationText,
      pausedByName,
      pauseReason,
      adminPhone,
      adminMessage,
      techRecipients
    });
  }

  // Sort by longest paused first
  items.sort((a, b) => b.pausedDurationMs - a.pausedDurationMs);
  return items;
}

export interface ServerWhatsAppStatus {
  configured: boolean;
  provider: 'meta' | 'twilio' | null;
}

export async function fetchServerWhatsAppStatus(): Promise<ServerWhatsAppStatus> {
  try {
    const res = await fetch('/api/whatsapp/status');
    if (!res.ok) return { configured: false, provider: null };
    const data = await res.json();
    return {
      configured: Boolean(data?.configured),
      provider: data?.provider || null
    };
  } catch {
    return { configured: false, provider: null };
  }
}

export async function sendServerAutoWhatsAppMessage(
  phone: string,
  message: string
): Promise<{ sent: boolean; configured: boolean; provider?: string; error?: string }> {
  try {
    const res = await fetch('/api/whatsapp/send-auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: cleanPhoneNumber(phone), message })
    });
    const data = await res.json().catch(() => ({}));
    return {
      sent: Boolean(res.ok && data?.sent),
      configured: Boolean(data?.configured),
      provider: data?.provider,
      error: data?.error
    };
  } catch (err: any) {
    return { sent: false, configured: false, error: err?.message || 'Error de conexión' };
  }
}

/**
 * Formats the expected working duration between start and end dates,
 * strictly excluding non-working hours (nights, Sundays, off-Saturdays)
 * according to the task, technician, or global workshop working schedule.
 */
export function formatExpectedWorkDuration(
  startDate?: string,
  endDate?: string,
  createdAt?: string,
  task?: Partial<Task> | null
): string {
  const effectiveStart = startDate || createdAt;
  if (!effectiveStart && !endDate) return '';
  const start = effectiveStart ? new Date(effectiveStart).getTime() : Date.now();
  const end = endDate ? new Date(endDate).getTime() : 0;
  if (isNaN(start) || isNaN(end) || end <= start) return '';

  const workingMs = getWorkingDurationMsInRange(start, end, task);
  if (workingMs <= 0) {
    return '0 min (fuera de horario laboral)';
  }

  const totalMins = Math.floor(workingMs / (1000 * 60));
  if (totalMins <= 0) {
    return '1 min';
  }
  const totalHours = Math.floor(totalMins / 60);
  const remainingMins = totalMins % 60;

  if (totalHours < 1) {
    return `${totalMins} min`;
  }
  if (remainingMins === 0) {
    return `${totalHours} ${totalHours === 1 ? 'hora' : 'horas'}`;
  }
  return `${totalHours}h ${remainingMins}m`;
}

/**
 * Builds a concise WhatsApp notification for Administrator Ernesto Durán (76078434)
 * when a technician completes a work order.
 * Compact, unified format without task ID, divider bars, or redundant blank lines.
 */
export function buildTaskCompletedAdminWhatsAppMessage(
  task: Partial<Task>,
  completedByAuthor?: string
): string {
  const plateStr = task.licensePlate ? task.licensePlate.toUpperCase() : 'N/A';
  const titleStr = task.title || 'Orden de Trabajo';
  const techAuthor = completedByAuthor || task.assignedToName || 'Técnico';

  return `✅ *ORDEN FINALIZADA*
👤 *Técnico*: ${techAuthor}
📋 *Trabajo*: ${titleStr}
🚗 *Vehículo / Placa*: ${plateStr}
${task.description ? `📝 *Observaciones*: ${task.description.trim()}\n` : ''}💡 *Disponible para nueva asignación*`;
}

/**
 * Builds a direct access URL for a technician.
 * Includes ?role=tecnico&strict=true&tech=TECH_ID&phone=PHONE and optionally &pin=PIN and &task=TASK_ID for instant 1-click access.
 */
export function getTechnicianDeepLink(
  tech: Technician,
  includePin = true,
  originUrl?: string,
  taskId?: string
): string {
  let baseUrl = originUrl || getAppBaseUrl();
  if (baseUrl.includes('?')) {
    baseUrl = baseUrl.split('?')[0];
  }
  if (baseUrl.includes('#')) {
    baseUrl = baseUrl.split('#')[0];
  }
  baseUrl = baseUrl.replace(/\/+$/, '');

  const params = new URLSearchParams();
  params.set('role', 'tecnico');
  params.set('strict', 'true');
  params.set('tech', tech.id);

  const cleanPhone = cleanPhoneNumber(tech.phone);
  if (cleanPhone) {
    params.set('phone', cleanPhone);
  }

  const effectivePin = tech.pin || tech.password;
  if (includePin && effectivePin) {
    params.set('pin', effectivePin);
  }

  if (taskId) {
    params.set('task', taskId);
  }

  return `${baseUrl}?${params.toString()}`;
}

/**
 * Builds the URL pointing strictly to the Technician Role Login screen.
 * Technicians land on the login screen to enter their username and password/PIN.
 * When strict=true, technicians cannot access or switch to admin mode.
 */
export function getTechnicianLoginUrl(originUrl?: string, taskId?: string): string {
  let base = originUrl || getAppBaseUrl();
  // Strip any existing query params (e.g. ?role=admin) and hashes to guarantee clean technician login
  if (base.includes('?')) {
    base = base.split('?')[0];
  }
  if (base.includes('#')) {
    base = base.split('#')[0];
  }
  base = base.replace(/\/+$/, '');

  const params = new URLSearchParams();
  params.set('role', 'tecnico');
  params.set('strict', 'true');
  if (taskId) {
    params.set('task', taskId);
  }
  return `${base}?${params.toString()}`;
}

/**
 * Helper kept for compatibility; returns false because Admins (Donato & Juan) are managed separately.
 */
export function isErnestoDuranAdmin(_tech?: Partial<Technician> | null): boolean {
  return false;
}

/**
 * Helper that returns the formatted urgency line for WhatsApp task messages.
 */
function formatWhatsAppUrgencyLine(priority?: Task['priority'] | string | null): string {
  const norm = (priority || '').toLowerCase().trim();
  const isUrgent = norm === 'urgente' || norm === 'urgent';
  return isUrgent ? '🚨 *Urgencia*: URGENTE 🔥' : '📌 *Urgencia*: No urgente';
}

/**
 * Builds a concise, professional WhatsApp notification message for an assigned task.
 * Formatted strictly as requested:
 * - "nueva orden de trabajo"
 * - Does NOT say "asignacion grupal", says "Asignado a: [Nombre]"
 * - Includes urgency status (URGENTE / No urgente), NO task ID, NO category
 * - NO username / password, ONLY the direct link
 */
export function buildTaskWhatsAppMessage(
  task: Partial<Task>,
  tech: Technician,
  options?: { includePinInLink?: boolean; appUrl?: string }
): string {
  const includePin = options?.includePinInLink !== false;
  const deepLink = getTechnicianDeepLink(tech, includePin, options?.appUrl, task.id);
  const plateStr = task.licensePlate ? task.licensePlate.toUpperCase() : 'N/A';
  const durationScheduleTask: Partial<Task> = {
    ...task,
    assignedToIds: task.assignedToIds?.length ? task.assignedToIds : [tech.id],
    assignedToName: task.assignedToName || tech.name
  };
  const durationStr = formatExpectedWorkDuration(task.startDate, task.endDate, task.createdAt, durationScheduleTask);
  const urgencyLine = formatWhatsAppUrgencyLine(task.priority);

  return `🔔 *NUEVA ORDEN DE TRABAJO*

👤 *Asignado a*: ${tech.name}
📋 *Trabajo*: ${task.title || 'Orden de Trabajo'}
🚗 *Vehículo / Placa*: ${plateStr}
${urgencyLine}
${durationStr ? `⏱️ *Tiempo disponible*: ${durationStr}\n` : ''}${task.description ? `📝 *Observaciones*: ${task.description}\n` : ''}
📲 *Enlace de la orden*:
${deepLink}`;
}

/**
 * Builds a general access message for a technician.
 * Uses the short, clean format without task IDs, priority, username, or credentials.
 */
export function buildTechnicianGeneralWhatsAppMessage(
  tech: Technician,
  options?: { includePinInLink?: boolean; appUrl?: string }
): string {
  const includePin = options?.includePinInLink !== false;
  const deepLink = getTechnicianDeepLink(tech, includePin, options?.appUrl);

  return `🔔 *PANEL DE CONTROL DE TÉCNICO*

👤 *Asignado a*: ${tech.name}

📲 *Enlace directo al panel*:
${deepLink}`;
}

/**
 * Default WhatsApp group name for team notifications.
 */
export const DEFAULT_WHATSAPP_GROUP_NAME = 'grupo electricistas';

/**
 * Gets the stored group name from localStorage or returns default.
 */
export function getStoredGroupName(): string {
  if (typeof window === 'undefined') return DEFAULT_WHATSAPP_GROUP_NAME;
  const stored = localStorage.getItem('tallertv_whatsapp_group_name');
  if (!stored || stored === 'Grupo Eléctrica') {
    return DEFAULT_WHATSAPP_GROUP_NAME;
  }
  return stored;
}

/**
 * Saves the group name in localStorage.
 */
export function setStoredGroupName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = name.trim() || DEFAULT_WHATSAPP_GROUP_NAME;
    localStorage.setItem('tallertv_whatsapp_group_name', clean);
    persistWhatsAppSettingToCloud({ groupName: clean });
  } catch (e) {}
}

/**
 * Gets the stored group invite link (e.g. https://chat.whatsapp.com/...)
 */
export function getStoredGroupLink(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem('tallertv_whatsapp_group_link') || '';
}

/**
 * Saves the group invite link in localStorage and Firestore.
 */
export function setStoredGroupLink(link: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = link.trim();
    localStorage.setItem('tallertv_whatsapp_group_link', clean);
    persistWhatsAppSettingToCloud({ groupLink: clean });
  } catch (e) {}
}

/**
 * Builds a structured, high-visibility WhatsApp message intended for the workshop WhatsApp group (e.g. "Grupo Eléctrica"),
 * allowing everyone on the team to see the new task at once in a single message without needing individual 1-by-1 messages.
 */
/**
 * Builds a concise, high-visibility WhatsApp message for the workshop WhatsApp group.
 * Strictly adheres to group privacy:
 * - NO username, NO password, NO PIN in text or link
 * - "Asignados a: [Nombres de los técnicos asignados]" (or "Asignado a:" if only 1)
 * - Includes urgency status (URGENTE / No urgente), NO task ID, NO category
 * - Clean login access link (no credentials embedded)
 */
export function buildGroupTaskWhatsAppMessage(
  task: Partial<Task>,
  assignedTechs: Technician[] = [],
  options?: { groupName?: string; appUrl?: string }
): string {
  const baseUrl = options?.appUrl || getAppBaseUrl();
  const technicianLoginUrl = getTechnicianLoginUrl(baseUrl, task.id);
  const plateStr = task.licensePlate ? task.licensePlate.toUpperCase() : 'N/A';
  const durationScheduleTask: Partial<Task> = {
    ...task,
    assignedToIds: task.assignedToIds?.length ? task.assignedToIds : assignedTechs.map((t) => t.id),
    assignedToName: task.assignedToName || assignedTechs.map((t) => t.name).join(', ')
  };
  const durationStr = formatExpectedWorkDuration(task.startDate, task.endDate, task.createdAt, durationScheduleTask);
  const urgencyLine = formatWhatsAppUrgencyLine(task.priority);

  // Assigned technicians including Ernesto Durán
  const validTechs = assignedTechs || [];

  let techNamesStr = '';
  if (validTechs.length > 0) {
    techNamesStr = validTechs.map((t) => t.name).join(', ');
  } else if (task.assignedToName && task.assignedToName !== 'Sin Asignar') {
    techNamesStr = task.assignedToName;
  }

  const assignmentLabel = validTechs.length > 1 ? '👥 *Asignados a*' : '👤 *Asignado a*';
  const assignmentText = techNamesStr || 'Equipo técnico';

  // In a shared group chat, ALWAYS use neutral link with task ID (no phone/tech/PIN embedded)
  // so every teammate verifies their own phone number and opens ONLY their own profile + this order.
  const accessUrl = technicianLoginUrl;

  return `🔔 *NUEVA ORDEN DE TRABAJO*
👥 *ASIGNACIÓN GRUPAL*

${assignmentLabel}: ${assignmentText}
📋 *Trabajo*: ${task.title || 'Orden de Trabajo'}
🚗 *Vehículo / Placa*: ${plateStr}
${urgencyLine}
${durationStr ? `⏱️ *Tiempo disponible*: ${durationStr}\n` : ''}${task.description ? `📝 *Observaciones*: ${task.description}\n` : ''}
📲 *Enlace de acceso directo*:
${accessUrl}`;
}

export interface WhatsAppDispatchResult {
  opened: boolean;
  url: string;
  fallbackUrl: string;
  mode: WhatsAppClientMode;
}

/**
 * Builds universal HTTPS WhatsApp URL (works on both mobile native app and PC browsers).
 */
export function buildUniversalWhatsAppUrl(phone?: string, text?: string): string {
  const cleanPhone = cleanPhoneNumber(phone);
  const encodedText = encodeURIComponent(text || '');
  if (cleanPhone) {
    return `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`;
  }
  return `https://api.whatsapp.com/send?text=${encodedText}`;
}

/**
 * Dispatches a WhatsApp message to the workshop group (e.g. "Grupo Eléctrica").
 * - If a chat.whatsapp.com invite link is set, opens the group directly.
 * - Otherwise opens WhatsApp Web / App contact picker where the user can pick the group in 1 single click.
 */
export function openWhatsAppGroupChat(
  groupLink?: string,
  text?: string,
  mode: WhatsAppClientMode = 'web'
): WhatsAppDispatchResult {
  if (typeof window === 'undefined') {
    return { opened: false, url: '', fallbackUrl: '', mode };
  }
  if (mode === 'copy_only') {
    if (text) {
      try {
        navigator.clipboard.writeText(text);
      } catch (e) {}
    }
    return { opened: true, url: '', fallbackUrl: buildUniversalWhatsAppUrl('', text), mode };
  }

  const cleanGroupLink = (groupLink || getStoredGroupLink()).trim();

  // If a direct group invite link is provided (https://chat.whatsapp.com/XXXXX)
  if (cleanGroupLink.includes('chat.whatsapp.com/')) {
    if (text) {
      try {
        navigator.clipboard.writeText(text);
      } catch (e) {}
    }
    const win = window.open(cleanGroupLink, '_blank', 'noopener,noreferrer');
    return {
      opened: Boolean(win),
      url: cleanGroupLink,
      fallbackUrl: buildUniversalWhatsAppUrl('', text),
      mode
    };
  }

  // Direct WhatsApp Share (no specific phone number):
  // WhatsApp opens "Compartir con / Reenviar a..." where the user selects their existing group with 1 click
  return openWhatsAppChat('', text, mode);
}

export type WhatsAppClientMode = 'web' | 'desktop' | 'app' | 'copy_only';

/**
 * Detects if the current user agent / device is a mobile phone or tablet (Android, iPhone, iPad, etc.)
 */
export function isMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || navigator.vendor || (window as any).opera || '';
  const mobileRegex = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS|FxiOS/i;
  const isTouch = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1;
  const isNarrowScreen = window.innerWidth <= 850;
  return mobileRegex.test(ua) || (isTouch && isNarrowScreen);
}

/**
 * Returns the preferred WhatsApp client mode:
 * - On Mobile devices (cellphones/tablets): ALWAYS 'app' (opens native WhatsApp app directly without ever asking for WhatsApp Web).
 * - On Desktop/PC: returns the saved setting ('web', 'desktop', or 'copy_only') or defaults to 'web'.
 */
export function getPreferredWhatsAppClientMode(): WhatsAppClientMode {
  if (typeof window === 'undefined') return 'web';
  if (isMobileDevice()) {
    return 'app';
  }
  const saved = localStorage.getItem('tallertv_whatsapp_client_mode');
  if (saved === 'desktop' || saved === 'web' || saved === 'copy_only' || saved === 'app') {
    return saved;
  }
  return 'web';
}

/**
 * Resolves the effective client mode for automatic notifications (assignments & completions),
 * ensuring 'copy_only' never silently drops automatic dispatches.
 */
export function getEffectiveAutoWhatsAppClientMode(): WhatsAppClientMode {
  if (isMobileDevice()) return 'app';
  const saved = getPreferredWhatsAppClientMode();
  return saved === 'copy_only' ? 'web' : saved;
}

/**
 * Builds the URL according to the chosen WhatsApp client mode:
 * - 'app' or Mobile: whatsapp://send?phone=...&text=...
 * - 'web': https://web.whatsapp.com/send?phone=...&text=...
 * - 'desktop': whatsapp://send?phone=...&text=...
 */
export function buildWhatsAppUrl(
  phone?: string,
  text?: string,
  mode: WhatsAppClientMode = 'web'
): string {
  const cleanPhone = cleanPhoneNumber(phone);
  const encodedText = encodeURIComponent(text || '');

  // If on mobile device or explicitly 'app' mode: use native mobile app deep link!
  if (mode === 'app' || isMobileDevice()) {
    if (cleanPhone) {
      return `whatsapp://send?phone=${cleanPhone}&text=${encodedText}`;
    }
    return `whatsapp://send?text=${encodedText}`;
  }

  if (mode === 'desktop') {
    if (cleanPhone) {
      return `whatsapp://send?phone=${cleanPhone}&text=${encodedText}`;
    }
    return `whatsapp://send?text=${encodedText}`;
  }

  if (mode === 'web') {
    if (cleanPhone) {
      return `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`;
    }
    return `https://web.whatsapp.com/send?text=${encodedText}`;
  }

  // fallback
  if (cleanPhone) {
    return `whatsapp://send?phone=${cleanPhone}&text=${encodedText}`;
  }
  return `whatsapp://send?text=${encodedText}`;
}

/**
 * Reusable window target name.
 */
export const WHATSAPP_WEB_WINDOW_NAME = 'tallertv_whatsapp_web_session';
export const WHATSAPP_APP_WINDOW_NAME = 'tallertv_whatsapp_app_session';

/**
 * In-memory reference to the active WhatsApp window.
 */
let activeWhatsAppWindow: Window | null = null;

export function isWhatsAppWindowOpen(): boolean {
  try {
    return !!(activeWhatsAppWindow && !activeWhatsAppWindow.closed);
  } catch (e) {
    return false;
  }
}

export function closeWhatsAppWindow(): void {
  try {
    if (activeWhatsAppWindow && !activeWhatsAppWindow.closed) {
      activeWhatsAppWindow.close();
    }
  } catch (e) {}
  activeWhatsAppWindow = null;
}

/**
 * Safely triggers opening WhatsApp and returns { opened, url, fallbackUrl, mode }.
 * Handles mobile iframes (via https://api.whatsapp.com/send in _blank),
 * top-level mobile (via whatsapp://send), desktop WhatsApp app, and desktop WhatsApp Web.
 */
export function openWhatsAppChat(
  phone?: string,
  text?: string,
  mode?: WhatsAppClientMode
): WhatsAppDispatchResult {
  if (typeof window === 'undefined') {
    return { opened: false, url: '', fallbackUrl: '', mode: mode || 'web' };
  }

  const effectiveMode: WhatsAppClientMode = isMobileDevice()
    ? 'app'
    : mode || getPreferredWhatsAppClientMode();
  const cleanPhone = cleanPhoneNumber(phone);
  const universalUrl = buildUniversalWhatsAppUrl(cleanPhone, text);

  // 0. Copy only mode: do not open any window or tab
  if (effectiveMode === 'copy_only') {
    if (text) {
      try {
        navigator.clipboard.writeText(text);
      } catch (e) {}
    }
    return { opened: true, url: universalUrl, fallbackUrl: universalUrl, mode: effectiveMode };
  }

  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  // 1. Mobile Phone / Tablet OR 'app' mode
  if (isMobileDevice() || effectiveMode === 'app') {
    const encodedText = encodeURIComponent(text || '');
    const nativeAppUrl = cleanPhone
      ? `whatsapp://send?phone=${cleanPhone}&text=${encodedText}`
      : `whatsapp://send?text=${encodedText}`;

    // Inside an iframe (such as embedded preview), custom schemes like whatsapp:// on the iframe fail;
    // opening universal https://api.whatsapp.com/send in a new tab reliably launches the WhatsApp app!
    if (isInIframe) {
      const win = window.open(universalUrl, '_blank', 'noopener,noreferrer');
      if (win) {
        activeWhatsAppWindow = win;
        return { opened: true, url: universalUrl, fallbackUrl: universalUrl, mode: effectiveMode };
      }
      // Try native top-level link click as secondary attempt
      try {
        const link = document.createElement('a');
        link.href = universalUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          try {
            if (link.parentNode) link.parentNode.removeChild(link);
          } catch {}
        }, 500);
      } catch {}
      return { opened: false, url: universalUrl, fallbackUrl: universalUrl, mode: effectiveMode };
    }

    // Top-level mobile browser: trigger whatsapp:// natively
    try {
      const link = document.createElement('a');
      link.href = nativeAppUrl;
      link.target = '_top';
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        try {
          if (link.parentNode) link.parentNode.removeChild(link);
        } catch {}
      }, 500);
      return { opened: true, url: nativeAppUrl, fallbackUrl: universalUrl, mode: effectiveMode };
    } catch (e) {
      try {
        window.location.href = nativeAppUrl;
        return { opened: true, url: nativeAppUrl, fallbackUrl: universalUrl, mode: effectiveMode };
      } catch {
        return { opened: false, url: universalUrl, fallbackUrl: universalUrl, mode: effectiveMode };
      }
    }
  }

  // 2. Desktop PC App mode
  if (effectiveMode === 'desktop') {
    const desktopUrl = buildWhatsAppUrl(phone, text, 'desktop');
    try {
      const link = document.createElement('a');
      link.href = desktopUrl;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        try {
          if (link.parentNode) link.parentNode.removeChild(link);
        } catch (e) {}
      }, 400);
      return { opened: true, url: desktopUrl, fallbackUrl: universalUrl, mode: effectiveMode };
    } catch {
      return { opened: false, url: desktopUrl, fallbackUrl: universalUrl, mode: effectiveMode };
    }
  }

  // 3. Web mode (Desktop PC browser): open WhatsApp Web directly with phone & text
  const webUrl = buildWhatsAppUrl(phone, text, 'web');
  try {
    const win = window.open(webUrl, WHATSAPP_WEB_WINDOW_NAME);
    if (win) {
      activeWhatsAppWindow = win;
      try {
        win.focus();
      } catch {}
      return { opened: true, url: webUrl, fallbackUrl: universalUrl, mode: effectiveMode };
    }
  } catch (e) {
    console.warn('window.open WhatsApp Web failed:', e);
  }

  return { opened: false, url: webUrl, fallbackUrl: universalUrl, mode: effectiveMode };
}
