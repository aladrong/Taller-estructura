export type UserRole = 'admin' | 'coordinador' | 'tecnico' | 'tv' | 'visor';

export type TaskStatus = 'pendiente' | 'en_proceso' | 'pausado' | 'completado';

export type TaskPriority = 'baja' | 'media' | 'alta' | 'urgente';

export interface ActivityLog {
  id: string;
  taskId: string;
  author: string;
  message: string;
  timestamp: string;
}

export interface UsedPart {
  id: string;
  partId?: string; // ID de referencia en el catálogo de piezas (opcional si es manual o de otra bodega)
  code: string; // Clave de producto / Código de parte (e.g. FLT-001 o EXT)
  name: string; // Nombre o descripción de la pieza
  quantity: number; // Cantidad utilizada
  unit?: string; // Unidad de medida (pza, pies, pie, yarda, metro, litro, galón, kit, etc.)
  notes?: string; // Observaciones opcionales (ej. instalada en rueda delantera)
  source?: 'internal' | 'external'; // 'internal' = bodega interna (descuenta stock), 'external' = otra bodega (no descuenta stock interno)
  warehouseName?: string; // Nombre de la otra bodega o proveedor externo cuando source === 'external'
  addedAt: string; // Timestamp ISO
  addedBy?: string; // Nombre del técnico o admin que la registró
}

export interface PauseSession {
  id: string;
  pausedAt: string; // Fecha y hora ISO cuando se pausó la tarea
  resumedAt?: string; // Fecha y hora ISO cuando se reanudó (undefined si la pausa sigue activa)
  durationSeconds?: number; // Duración exacta de esta pausa en segundos
  reason?: string; // Motivo de la pausa indicado por el técnico
  category?: string; // Categoría de la pausa
  author?: string; // Nombre del técnico o usuario que pausó
}

export interface PartStockEntry {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  category?: string;
  unit?: string;
  quantityAdded: number; // Cantidad nueva que ingresó (+N)
  previousStock: number; // Stock antes de este ingreso
  newStock: number; // Stock total resultante después del ingreso
  unitPrice?: number; // Precio unitario registrado en el momento del ingreso
  totalCost?: number; // Valor total de este ingreso (quantityAdded * unitPrice)
  entryType: 'new_part' | 'restock' | 'initial_stock'; // Tipo de movimiento de entrada
  note?: string; // Observación opcional (proveedor, factura, ingreso rápido, etc.)
  addedBy?: string; // Usuario que registró el ingreso
  enteredAt: string; // Fecha y hora ISO exacta del ingreso
}

export interface Part {
  id: string;
  code: string; // Clave de producto única (e.g. "FLT-ACE-01")
  name: string; // Nombre de la pieza
  category: string; // Filtros, Frenos, Fluidos, Motor, Eléctrico, Industrial, etc.
  stock: number; // Cantidad disponible en almacén / inventario
  unit: string; // 'pza', 'pies', 'pie', 'yarda', 'metro', 'litro', 'galón', 'kit', 'par', etc.
  price?: number; // Precio unitario de la pieza
  priceUpdatedAt?: string; // Fecha/hora de última actualización del precio
  description?: string; // Detalles o compatibilidad
  isDuplicateCode?: boolean; // true si este código es un duplicado / código no usado de otra pieza activa
  primaryPartCode?: string; // Código principal activo que SÍ se utiliza para esta misma pieza
  primaryPartId?: string; // ID de la pieza principal activa (opcional)
  lastStockAddedAt?: string; // Fecha y hora ISO del último ingreso de stock
  lastStockAddedQty?: number; // Cantidad agregada en el último ingreso de stock
  stockHistory?: PartStockEntry[]; // Historial de ingresos de stock (más reciente primero, acotado)
  stockEntryNote?: string; // Nota transitoria opcional al registrar un ingreso
  stockEntryAuthor?: string; // Autor transitorio opcional al registrar un ingreso
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  licensePlate?: string; // Placa / Matrícula del Vehículo
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedTo?: string; // Primary ID or comma separated IDs (empty or 'unassigned' if unassigned)
  assignedToIds?: string[]; // Array of assigned technician IDs (empty array if unassigned)
  assignedToName?: string; // Names joined by comma or 'Sin Asignar'
  category: string;
  location?: string;
  startDate: string; // ISO or YYYY-MM-DDTHH:mm
  endDate: string;   // ISO or YYYY-MM-DDTHH:mm
  createdAt: string;
  updatedAt: string;
  startedAt?: string; // Fecha y hora ISO en que se inició / pasó a 'en_proceso'
  completedAt?: string; // Fecha y hora ISO en que se completó la tarea
  pausedAt?: string; // ISO timestamp when task was paused
  pauseReason?: string; // Motivo detallado de por qué se pausó la tarea (falta de refacción, lluvia/clima, etc.)
  pauseCategory?: string; // Categoría rápida del motivo (falta_pieza, clima_lluvia, traslado, etc.)
  totalWorkSeconds?: number; // Accumulated active work seconds while in_proceso (frozen while paused)
  totalPauseSeconds?: number; // Acumulación total exacta de segundos en pausa sumando todas las pausas de la orden
  pauseCount?: number; // Número de veces que el técnico ha pausado esta tarea
  pauseSessions?: PauseSession[]; // Registro detallado de cada pausa con hora de inicio, hora de reanudación, duración y motivo
  lastResumedAt?: string; // ISO timestamp when task was last started or resumed
  notifiedTechIds?: string[]; // Technician IDs already notified via WhatsApp
  whatsAppNotifiedAt?: string; // Timestamp of last WhatsApp notification dispatch
  usedParts?: UsedPart[]; // Desglose estructurado de piezas utilizadas con clave de producto
  materialsUsed?: string; // Notas o resumen de materiales / repuestos utilizados
  completedTechIds?: string[]; // IDs de técnicos asignados que han completado su intervención o sub-tarea individual
  techCompletedAt?: Record<string, string>; // Mapa techId -> timestamp ISO exacto en que ese técnico finalizó su sub-tarea
  closedByTechId?: string; // ID del último técnico o administrador que realizó el cierre global definitivo
  closedByName?: string; // Nombre del técnico o admin que cerró globalmente la OT
  workScheduleStart?: string; // Inicio del horario laboral asignado al técnico en esta OT ("HH:MM", ej. "06:00")
  workScheduleEnd?: string;   // Fin del horario laboral asignado al técnico en esta OT ("HH:MM", ej. "18:00")
  includeOffHours?: boolean;  // true si el admin habilitó explícitamente horario continuo 24h / trabajo fuera de horario
  coordinatorId?: string;     // ID del coordinador responsable (si fue creada o pertenece al equipo de un coordinador)
  coordinatorName?: string;   // Nombre del coordinador responsable
  adminId?: string;           // ID del administrador propietario (Donato o Juan)
  adminName?: string;         // Nombre del administrador propietario
  logs: ActivityLog[];
}

export interface TechnicianTimeBreakdownItem {
  techId: string;
  techName: string;
  avatarColor?: string;
  specialty?: string;
  isCompleted: boolean;
  completedIndividually: boolean;
  completedAtIso: string | null;
  activeWorkSeconds: number;
  activeWorkFormatted: string;
  processSeconds: number;
  processFormatted: string;
}

export interface TaskTeamTimeBreakdown {
  isMultiTech: boolean;
  items: TechnicianTimeBreakdownItem[];
  sumIndividualActiveSeconds: number;
  sumIndividualActiveFormatted: string;
  globalActiveSeconds: number;
  globalActiveFormatted: string;
  globalProcessSeconds: number;
  globalProcessFormatted: string;
  isGloballyClosed: boolean;
  globalCompletedAtIso: string | null;
}

export interface GlobalCloseStatus {
  canCloseGlobal: boolean; // Si este usuario tiene permitido presionar "Cerrar Orden Global"
  isLastTechnician: boolean; // Si es el último técnico activo restante en la orden
  hasOtherActiveTechs: boolean; // Si aún hay otros compañeros trabajando en la orden
  otherActiveTechs: Technician[]; // Lista de técnicos asignados que aún no completan su parte
  hasCompletedIndividual: boolean; // Si el técnico actual ya marcó su sub-tarea individual
  completedCount: number; // Cantidad de técnicos asignados que ya completaron
  totalAssignedCount: number; // Total de técnicos asignados
  restrictionReason?: string; // Mensaje explicativo si el cierre global está bloqueado
  isMultiTech: boolean; // Si la orden cuenta con más de 1 técnico asignado
}

export interface Technician {
  id: string;
  name: string;
  username?: string;
  password?: string;
  role: string;
  specialty: string;
  status: 'disponible' | 'en_trabajo' | 'fuera_servicio';
  avatarColor: string;
  avatarUrl?: string;
  themeColor?: string;
  bgTheme?: string;
  customBgUrl?: string;
  phone?: string;
  pin?: string;
  order?: number;
  removeAvatar?: boolean;
  coordinatorId?: string;
  coordinatorName?: string;
  adminId?: string;
  adminName?: string;
}

export interface AdminUser {
  id: string;
  name: string;
  roleLabel: string;
  phone: string;
  hasPhone?: boolean;
  phoneHint?: string;
  avatarColor: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coordinator {
  id: string;
  name: string;
  username: string;
  specialty?: string;
  phone?: string;
  hasPhone?: boolean;
  phoneHint?: string;
  status: 'activo' | 'inactivo';
  avatarColor: string;
  avatarUrl?: string;
  hasPassword?: boolean;
  password?: string;
  adminId?: string;
  adminName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BroadcastMessage {
  id: string;
  message: string;
  type: 'info' | 'warning' | 'urgent';
  createdAt: string;
  durationSeconds: number;
}

export interface FilterState {
  search: string;
  status: string; // 'all' or TaskStatus
  technicianId: string; // 'all' or specific ID
  priority: string; // 'all' or TaskPriority
  category: string;
}

export type AlarmSoundType =
  | 'christmas_jingle'
  | 'christmas_bells'
  | 'christmas_carol'
  | 'siren'
  | 'dingdong'
  | 'chime'
  | 'digital'
  | 'radar';

export interface TVSettings {
  mode: 'board' | 'carousel' | 'rows' | 'grid5';
  carouselIntervalSeconds: number;
  fontSize: 'normal' | 'large' | 'xlarge';
  soundAlerts: boolean;
  soundType?: AlarmSoundType;
  voiceAlerts?: boolean;
  voiceOnNewTask?: boolean;
  highlightOverdue: boolean;
}

export function isFernandoRosalesUser(techId?: string | null, techName?: string | null): boolean {
  if (techId === 'tech-6374') return true;
  const combined = `${techId || ''} ${techName || ''}`.toLowerCase();
  return combined.includes('fernando') && combined.includes('rosales');
}

export const CANONICAL_TECHNICIAN_NAMES: Record<string, string> = {
  'tech-1': 'Kevin Guardado',
  'tech-2': 'Alejandra Rivera',
  'tech-3': 'Jonathan Jimenez',
  'tech-4': 'Cristian Urrutia',
  'tech-1543': 'Alexander Sanchez',
  'tech-2004': 'Geovanni Herrera',
  'tech-2778': 'Marvin Quintanilla',
  'tech-6374': 'Fernando Rosales',
  'tech-8167': 'Ernesto Duran'
};

export const CANONICAL_USERNAME_NAMES: Record<string, string> = {
  'kevin.g': 'Kevin Guardado',
  'kevin': 'Kevin Guardado',
  'alejandra.r': 'Alejandra Rivera',
  'alejandra': 'Alejandra Rivera',
  'jonathan.j': 'Jonathan Jimenez',
  'jonathan': 'Jonathan Jimenez',
  'cristian.u': 'Cristian Urrutia',
  'cristian': 'Cristian Urrutia',
  'alexander.s': 'Alexander Sanchez',
  'alexander': 'Alexander Sanchez',
  'geovanni.h': 'Geovanni Herrera',
  'geovanni': 'Geovanni Herrera',
  'marvin.q': 'Marvin Quintanilla',
  'marvin': 'Marvin Quintanilla',
  'fernando.r': 'Fernando Rosales',
  'fernando': 'Fernando Rosales',
  'ernesto.d': 'Ernesto Duran',
  'ernesto': 'Ernesto Duran'
};

export function resolveTechnicianName(tech?: Partial<Technician> | null, fallbackId?: string): string {
  const id = tech?.id || fallbackId || '';
  const username = (tech?.username || '').toLowerCase().trim();
  const rawName = (tech?.name || '').trim();

  const isGeneric = !rawName ||
    rawName.toLowerCase() === 'nuevo técnico' ||
    rawName.toLowerCase() === 'nuevo tecnico' ||
    rawName.toLowerCase() === 'técnico' ||
    rawName.toLowerCase() === 'tecnico';

  if (isGeneric || (id === 'tech-4' && rawName.toLowerCase().includes('nuevo'))) {
    if (id && CANONICAL_TECHNICIAN_NAMES[id]) {
      return CANONICAL_TECHNICIAN_NAMES[id];
    }
    if (username && CANONICAL_USERNAME_NAMES[username]) {
      return CANONICAL_USERNAME_NAMES[username];
    }
    if (id === 'tech-4') {
      return 'Cristian Urrutia';
    }
  }

  return rawName || (id ? CANONICAL_TECHNICIAN_NAMES[id] : '') || (id === 'tech-4' ? 'Cristian Urrutia' : 'Técnico');
}

export function filterPartsForUser(
  parts: Part[],
  role: UserRole,
  techId?: string | null,
  techName?: string | null
): Part[] {
  if (role === 'admin' || role === 'coordinador' || role === 'tv' || role === 'visor') {
    return parts;
  }
  const isFernando = isFernandoRosalesUser(techId, techName);
  if (isFernando) {
    return parts.filter((p) => (p.category || '').trim().toLowerCase() === 'industrial');
  }
  return parts.filter((p) => (p.category || '').trim().toLowerCase() !== 'industrial');
}

// =========================================================================
// MANTENIMIENTO DE MÁQUINAS Y EQUIPOS INDUSTRIALES / TALLER
// =========================================================================

export type MachineMaintenanceFrequency = 'semanal' | 'mensual' | 'trimestral' | 'anual';

export type MachineStatus = 'operativa' | 'en_mantenimiento' | 'fuera_servicio' | 'atencion_requerida';

export type MaintenanceStatus = 'programado' | 'en_proceso' | 'completado' | 'vencido';

export interface MachineChecklistItem {
  id: string;
  text: string;
  completed?: boolean;
  isDone?: boolean;
}

export interface Machine {
  id: string;
  name: string; // Ej. "Elevador Hidráulico #1 (Bahía 1)", "Compresor de Aire Tornillo 50HP"
  code: string; // Ej. "MAQ-ELV-01", "MAQ-CMP-01", "MAQ-TRN-01"
  category: string; // Elevadores, Compresores & Neumática, Torno & Mecanizado, Soldadura, etc.
  location: string; // Bahía 1, Área de Neumática, Taller Industrial, etc.
  brand?: string;
  model?: string;
  serialNumber?: string;
  status: MachineStatus;
  notes?: string;
  photoUrl?: string;
  lastMaintenanceDate?: string;
  nextMaintenanceDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MachineMaintenance {
  id: string;
  machineId: string;
  machineName: string;
  machineCode: string;
  title: string; // Ej. "Inspección semanal de niveles de aceite y filtros"
  description?: string;
  frequency: MachineMaintenanceFrequency; // semanal, mensual, trimestral, anual
  priority: TaskPriority; // baja, media, alta, urgente
  status: MaintenanceStatus; // programado, en_proceso, completado, vencido
  scheduledDate: string; // Fecha programada (YYYY-MM-DD o ISO)
  estimatedHours?: number;
  assignedTechId: string; // ID del técnico responsable (Kevin, Alejandra, Fernando)
  assignedTechName: string;
  checklist?: MachineChecklistItem[];
  completedAt?: string;
  completedByTechId?: string;
  completedByTechName?: string;
  completionNotes?: string;
  usedParts?: {
    partId?: string;
    code: string;
    name: string;
    quantity: number;
    unit?: string;
  }[];
  nextDueDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MachineMaintenanceLog {
  id: string;
  maintenanceId: string;
  machineId: string;
  machineName: string;
  machineCode: string;
  title: string;
  frequency: MachineMaintenanceFrequency;
  completedAt: string;
  technicianId: string;
  technicianName: string;
  completionNotes?: string;
  checklistSummary?: string;
  usedParts?: {
    code: string;
    name: string;
    quantity: number;
    unit?: string;
  }[];
  createdAt: string;
}

/**
 * Verifica si el usuario actual tiene autorización para ver y gestionar el mantenimiento de máquinas.
 * Autorizados: Administrador ('admin') y únicamente los técnicos Kevin, Alejandra y Fernando.
 */
export function isMachineMaintenanceAuthorizedUser(
  role: UserRole,
  techId?: string | null,
  techName?: string | null,
  techUsername?: string | null
): boolean {
  if (role === 'admin' || role === 'coordinador') return true;
  if (role !== 'tecnico') return false;

  const id = (techId || '').toLowerCase().trim();
  const name = (techName || '').toLowerCase().trim();
  const user = (techUsername || '').toLowerCase().trim();

  // Kevin (tech-1, username kevin, o nombre que contenga kevin)
  const isKevin = id === 'tech-1' || user === 'kevin' || name.includes('kevin');
  // Alejandra (tech-2, username alejandra, o nombre que contenga alejandra)
  const isAlejandra = id === 'tech-2' || user === 'alejandra' || name.includes('alejandra') || name.includes('ale');
  // Fernando (tech-6374, username fernando, o nombre que contenga fernando)
  const isFernando = id === 'tech-6374' || user === 'fernando' || name.includes('fernando') || name.includes('rosales');

  return isKevin || isAlejandra || isFernando;
}

export const FREQUENCY_LABELS: Record<MachineMaintenanceFrequency, string> = {
  semanal: 'Semanal (Cada 7 días)',
  mensual: 'Mensual (Cada 30 días)',
  trimestral: 'Trimestral (Cada 3 meses)',
  anual: 'Anual (Cada 12 meses)'
};

export const FREQUENCY_SHORT_LABELS: Record<MachineMaintenanceFrequency, string> = {
  semanal: 'Semanal',
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  anual: 'Anual'
};

