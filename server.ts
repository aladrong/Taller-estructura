import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

function createGeminiClient(apiVersion = 'v1beta'): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function normalizeAudioMimeType(rawMime?: string): string {
  const base = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (!base || !base.startsWith('audio/')) {
    return 'audio/webm';
  }
  if (base === 'audio/mpeg') return 'audio/mp3';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  if (base === 'audio/x-m4a') return 'audio/mp4';
  return base;
}

function normalizeServerTaskId(id?: string | null): string {
  if (!id) return '';
  const trimmed = String(id).trim();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) return `task-${trimmed}`;
  return trimmed;
}

function isServerTaskClosed(task?: Partial<Task> | null): boolean {
  return Boolean(task && (task.status === 'completado' || (task.status as string) === 'cancelado'));
}

interface ActivityLog {
  id: string;
  taskId: string;
  author: string;
  message: string;
  timestamp: string;
}

interface Task {
  id: string;
  licensePlate?: string;
  title: string;
  description: string;
  status: 'pendiente' | 'en_proceso' | 'pausado' | 'completado';
  priority: 'baja' | 'media' | 'alta' | 'urgente';
  assignedTo?: string; // Primary ID or comma separated IDs (empty or 'unassigned' if unassigned)
  assignedToIds?: string[]; // Array of technician IDs
  assignedToName?: string;
  category: string; // e.g., 'Mantenimiento', 'Soporte WiFi', 'Instalación', 'Reparación'
  location: string; // e.g., 'Oficina 302', 'Laboratorio A', 'Planta Baja'
  startDate: string; // ISO string
  endDate: string; // ISO string
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  pausedAt?: string;
  totalWorkSeconds?: number;
  lastResumedAt?: string;
  pauseReason?: string;
  pauseCategory?: string;
  totalPauseSeconds?: number;
  pauseCount?: number;
  pauseSessions?: {
    id: string;
    pausedAt: string;
    resumedAt?: string;
    durationSeconds?: number;
    reason?: string;
    category?: string;
    pausedBy?: string;
    resumedBy?: string;
  }[];
  completedTechIds?: string[];
  techCompletedAt?: Record<string, string>;
  closedByTechId?: string;
  closedByName?: string;
  usedParts?: UsedPart[];
  materialsUsed?: string;
  workScheduleStart?: string;
  workScheduleEnd?: string;
  includeOffHours?: boolean;
  coordinatorId?: string;
  coordinatorName?: string;
  adminId?: string;
  adminName?: string;
  logs: ActivityLog[];
}

interface UsedPart {
  id: string;
  partId?: string;
  code: string;
  name: string;
  quantity: number;
  unit?: string;
  notes?: string;
  source?: 'internal' | 'external';
  warehouseName?: string;
  addedAt: string;
  addedBy?: string;
}

interface PartStockEntry {
  id: string;
  partId: string;
  partCode: string;
  partName: string;
  category?: string;
  unit?: string;
  quantityAdded: number;
  previousStock: number;
  newStock: number;
  unitPrice?: number;
  totalCost?: number;
  entryType: 'new_part' | 'restock' | 'initial_stock';
  note?: string;
  addedBy?: string;
  enteredAt: string;
}

interface Part {
  id: string;
  code: string;
  name: string;
  category: string;
  stock: number;
  unit: string;
  price?: number;
  priceUpdatedAt?: string;
  description?: string;
  isDuplicateCode?: boolean;
  primaryPartCode?: string;
  primaryPartId?: string;
  lastStockAddedAt?: string;
  lastStockAddedQty?: number;
  stockHistory?: PartStockEntry[];
  createdAt: string;
  updatedAt: string;
}

interface Technician {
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
  phone?: string;
  pin?: string;
  order?: number;
  removeAvatar?: boolean;
  coordinatorId?: string;
  coordinatorName?: string;
  adminId?: string;
  adminName?: string;
}

interface AdminRecord {
  id: string;
  name: string;
  roleLabel: string;
  phone: string;
  avatarColor: string;
  createdAt: string;
  updatedAt: string;
}

interface SanitizedAdmin {
  id: string;
  name: string;
  roleLabel: string;
  phone: string;
  hasPhone: boolean;
  phoneHint: string;
  avatarColor: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredCoordinator {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  specialty?: string;
  phone?: string;
  status: 'activo' | 'inactivo';
  avatarColor: string;
  avatarUrl?: string;
  adminId?: string;
  adminName?: string;
  createdAt: string;
  updatedAt: string;
}

interface SanitizedCoordinator {
  id: string;
  name: string;
  username: string;
  specialty?: string;
  phone?: string;
  hasPhone: boolean;
  phoneHint: string;
  status: 'activo' | 'inactivo';
  avatarColor: string;
  avatarUrl?: string;
  hasPassword: boolean;
  adminId?: string;
  adminName?: string;
  createdAt: string;
  updatedAt: string;
}

interface BroadcastMessage {
  id: string;
  message: string;
  type: 'info' | 'warning' | 'urgent';
  createdAt: string;
  durationSeconds: number;
}

const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  (fs.existsSync(path.join(process.cwd(), 'dist', 'index.html')) &&
    process.argv.some((arg) => arg.endsWith('server.cjs')));

function resolvePort(isProduction: boolean): number {
  const portFlagIndex = process.argv.indexOf('--port');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const parsed = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  if (isProduction) {
    const envPort = Number(process.env.PORT);
    if (Number.isFinite(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

const PORT = resolvePort(IS_PRODUCTION);
const DB_FILE = path.join(process.cwd(), 'data_db.json');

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

// Helper to seed initial data
const initialTechnicians: Technician[] = [];

const now = new Date();
const todayISO = now.toISOString().split('T')[0];
const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
const tomorrowISO = tomorrow.toISOString().split('T')[0];

const initialTasks: Task[] = [];

const DEFAULT_ADMINS_BLUEPRINT: Array<Pick<AdminRecord, 'id' | 'name' | 'roleLabel' | 'phone' | 'avatarColor'>> = [
  {
    id: 'admin-donato',
    name: 'Donato',
    roleLabel: 'Administrador de Estructura',
    phone: '77004603',
    avatarColor: '#4f46e5'
  },
  {
    id: 'admin-juan',
    name: 'Juan',
    roleLabel: 'Administrador',
    phone: '',
    avatarColor: '#0ea5e9'
  }
];

// In-Memory Database + File Sync
let dbData = {
  admins: [] as AdminRecord[],
  tasks: initialTasks,
  technicians: initialTechnicians,
  coordinators: [] as StoredCoordinator[],
  broadcasts: [] as BroadcastMessage[],
  parts: [] as Part[],
  deletedTaskIds: [] as string[],
  deletedTechIds: [] as string[],
  sessionSecret: ''
};

function normalizeLookupText(val?: string | null): string {
  return String(val || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cleanPhoneDigits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 8 ? digits.slice(-8) : digits;
}

function hashCoordinatorPassword(rawPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(rawPassword, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyCoordinatorPassword(rawPassword: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const expectedBuf = Buffer.from(keyHex, 'hex');
    const actualBuf = crypto.scryptSync(rawPassword, salt, 64);
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  } catch {
    return false;
  }
}

function ensureDefaultAdmins(): boolean {
  const existingMap = new Map<string, AdminRecord>();
  for (const a of Array.isArray(dbData.admins) ? dbData.admins : []) {
    if (a?.id) existingMap.set(a.id, a);
  }
  const nowIso = new Date().toISOString();
  let changed = !Array.isArray(dbData.admins) || dbData.admins.length !== DEFAULT_ADMINS_BLUEPRINT.length;
  const normalized: AdminRecord[] = DEFAULT_ADMINS_BLUEPRINT.map((bp) => {
    const existing = existingMap.get(bp.id);
    if (!existing) {
      changed = true;
      return {
        ...bp,
        createdAt: nowIso,
        updatedAt: nowIso
      };
    }
    const nextPhone = existing.phone !== undefined ? existing.phone : bp.phone;
    if (
      existing.name !== bp.name ||
      existing.roleLabel !== bp.roleLabel ||
      existing.avatarColor !== bp.avatarColor
    ) {
      changed = true;
    }
    return {
      id: bp.id,
      name: bp.name,
      roleLabel: bp.roleLabel,
      phone: nextPhone,
      avatarColor: bp.avatarColor,
      createdAt: existing.createdAt || nowIso,
      updatedAt: existing.updatedAt || nowIso
    };
  });
  dbData.admins = normalized;
  return changed;
}

function sanitizeAdmin(a: AdminRecord, includePhone = false): SanitizedAdmin {
  const digits = cleanPhoneDigits(a.phone);
  const hasPhone = digits.length >= 8;
  return {
    id: a.id,
    name: a.name,
    roleLabel: a.roleLabel,
    phone: includePhone ? (a.phone || '') : '',
    hasPhone,
    phoneHint: hasPhone ? `••••${digits.slice(-2)}` : '',
    avatarColor: a.avatarColor || '#4f46e5',
    createdAt: a.createdAt,
    updatedAt: a.updatedAt
  };
}

function sanitizeCoordinator(c: StoredCoordinator, includePhone = false): SanitizedCoordinator {
  const digits = cleanPhoneDigits(c.phone);
  const hasPhone = digits.length >= 8;
  return {
    id: c.id,
    name: c.name,
    username: c.username,
    specialty: c.specialty || 'Coordinación de Taller',
    phone: includePhone ? (c.phone || '') : '',
    hasPhone,
    phoneHint: hasPhone ? `••••${digits.slice(-2)}` : '',
    status: c.status === 'inactivo' ? 'inactivo' : 'activo',
    avatarColor: c.avatarColor || '#0ea5e9',
    ...(c.avatarUrl ? { avatarUrl: c.avatarUrl } : {}),
    hasPassword: Boolean(c.passwordHash),
    ...(c.adminId ? { adminId: c.adminId } : {}),
    ...(c.adminName ? { adminName: c.adminName } : {}),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt
  };
}

interface AdminSessionEntry {
  token: string;
  adminId: string;
  adminName: string;
  expiresAt: number;
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, AdminSessionEntry>();

interface CoordinatorSessionEntry {
  token: string;
  coordinatorId: string;
  coordinatorName: string;
  expiresAt: number;
}

const COORDINATOR_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const coordinatorSessions = new Map<string, CoordinatorSessionEntry>();
const revokedSessionTokens = new Set<string>();
const coordInvalidatedBefore = new Map<string, number>();

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!dbData.sessionSecret || dbData.sessionSecret.length < 32) {
    dbData.sessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return dbData.sessionSecret;
}

interface SignedSessionPayload {
  kind: 'admin' | 'coord';
  id: string;
  name: string;
  iat: number;
  exp: number;
}

function issueSignedSessionToken(
  kind: 'admin' | 'coord',
  id: string,
  name: string,
  ttlMs: number
): { token: string; expiresAt: number } {
  const nowMs = Date.now();
  const expiresAt = nowMs + ttlMs;
  const payload: SignedSessionPayload = { kind, id, name, iat: nowMs, exp: expiresAt };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt };
}

function verifySignedSessionToken(
  token: string,
  expectedKind: 'admin' | 'coord'
): SignedSessionPayload | null {
  if (!token || revokedSessionTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  try {
    const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (!parsed || parsed.kind !== expectedKind || !parsed.id || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getAdminSessionFromReq(req: Request): AdminSessionEntry | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || revokedSessionTokens.has(token)) return null;

  let session = adminSessions.get(token);
  if (!session) {
    const verified = verifySignedSessionToken(token, 'admin');
    if (verified) {
      session = {
        token,
        adminId: verified.id,
        adminName: verified.name,
        expiresAt: verified.exp
      };
      adminSessions.set(token, session);
    }
  }
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(token);
    return null;
  }
  const activeAdmin = dbData.admins.find((a) => a.id === session.adminId);
  if (!activeAdmin) {
    adminSessions.delete(token);
    return null;
  }
  session.adminName = activeAdmin.name;
  return session;
}

function getCoordinatorSessionFromReq(req: Request): CoordinatorSessionEntry | null {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || revokedSessionTokens.has(token)) return null;

  let session = coordinatorSessions.get(token);
  let issuedAt = 0;
  const verified = verifySignedSessionToken(token, 'coord');
  if (verified) {
    issuedAt = verified.iat || 0;
    if (!session) {
      session = {
        token,
        coordinatorId: verified.id,
        coordinatorName: verified.name,
        expiresAt: verified.exp
      };
      coordinatorSessions.set(token, session);
    }
  }
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    coordinatorSessions.delete(token);
    return null;
  }
  const invalidatedAt = coordInvalidatedBefore.get(session.coordinatorId) || 0;
  if (issuedAt > 0 && issuedAt < invalidatedAt) {
    coordinatorSessions.delete(token);
    return null;
  }
  const activeCoord = dbData.coordinators.find((c) => c.id === session.coordinatorId && c.status !== 'inactivo');
  if (!activeCoord) {
    coordinatorSessions.delete(token);
    return null;
  }
  session.coordinatorName = activeCoord.name;
  return session;
}

function getCoordinatorTechIdsSet(coordinatorId: string): Set<string> {
  return new Set(
    dbData.technicians
      .filter((t) => t.coordinatorId === coordinatorId)
      .map((t) => t.id)
  );
}

function getAdminTechIdsSet(adminId: string): Set<string> {
  const adminCoordIds = new Set(
    dbData.coordinators.filter((c) => c.adminId === adminId).map((c) => c.id)
  );
  return new Set(
    dbData.technicians
      .filter((t) => t.adminId === adminId || (t.coordinatorId && adminCoordIds.has(t.coordinatorId)))
      .map((t) => t.id)
  );
}

function isTechnicianOwnedByAdmin(tech: Technician, adminId: string): boolean {
  if (tech.adminId === adminId) return true;
  if (tech.coordinatorId) {
    const coord = dbData.coordinators.find((c) => c.id === tech.coordinatorId);
    if (coord?.adminId === adminId) return true;
  }
  return false;
}

function isTaskOwnedByCoordinator(task: Task, coordinatorId: string): boolean {
  if (task.coordinatorId === coordinatorId) return true;
  const techIds = getCoordinatorTechIdsSet(coordinatorId);
  if (techIds.size === 0) return false;
  const assigned = new Set<string>(Array.isArray(task.assignedToIds) ? task.assignedToIds : []);
  if (task.assignedTo && task.assignedTo !== 'unassigned') {
    String(task.assignedTo)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((id) => assigned.add(id));
  }
  for (const id of assigned) {
    if (techIds.has(id)) return true;
  }
  return false;
}

function isTaskOwnedByAdmin(task: Task, adminId: string): boolean {
  if (task.adminId === adminId) return true;
  if (task.coordinatorId) {
    const coord = dbData.coordinators.find((c) => c.id === task.coordinatorId);
    if (coord?.adminId === adminId) return true;
  }
  const techIds = getAdminTechIdsSet(adminId);
  if (techIds.size === 0) return false;
  const assigned = new Set<string>(Array.isArray(task.assignedToIds) ? task.assignedToIds : []);
  if (task.assignedTo && task.assignedTo !== 'unassigned') {
    String(task.assignedTo)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((id) => assigned.add(id));
  }
  for (const id of assigned) {
    if (techIds.has(id)) return true;
  }
  return false;
}

function resolveTaskOwnerAdmin(task: Task): AdminRecord | undefined {
  if (task.adminId) {
    const direct = dbData.admins.find((a) => a.id === task.adminId);
    if (direct) return direct;
  }
  if (task.coordinatorId) {
    const coord = dbData.coordinators.find((c) => c.id === task.coordinatorId);
    if (coord?.adminId) {
      const viaCoord = dbData.admins.find((a) => a.id === coord.adminId);
      if (viaCoord) return viaCoord;
    }
  }
  const assigned = new Set<string>(Array.isArray(task.assignedToIds) ? task.assignedToIds : []);
  if (task.assignedTo && task.assignedTo !== 'unassigned') {
    String(task.assignedTo)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((id) => assigned.add(id));
  }
  for (const tid of assigned) {
    const tech = dbData.technicians.find((t) => t.id === tid);
    if (tech?.adminId) {
      const viaTech = dbData.admins.find((a) => a.id === tech.adminId);
      if (viaTech) return viaTech;
    }
  }
  return undefined;
}

// Load DB from file if exists
try {
  if (fs.existsSync(DB_FILE)) {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    dbData = {
      ...parsed,
      admins: Array.isArray(parsed.admins) ? parsed.admins : [],
      coordinators: Array.isArray(parsed.coordinators) ? parsed.coordinators : [],
      deletedTaskIds: Array.isArray(parsed.deletedTaskIds) ? parsed.deletedTaskIds : [],
      deletedTechIds: Array.isArray(parsed.deletedTechIds) ? parsed.deletedTechIds : [],
      sessionSecret: typeof parsed.sessionSecret === 'string' && parsed.sessionSecret.length >= 32
        ? parsed.sessionSecret
        : crypto.randomBytes(32).toString('hex')
    };
    const adminsInitialized = ensureDefaultAdmins();
    if (!Array.isArray(dbData.parts)) {
      dbData.parts = [];
    }
    // Filter out any previously deleted tasks using canonical IDs
    if (Array.isArray(dbData.tasks) && dbData.deletedTaskIds.length > 0) {
      dbData.tasks = dbData.tasks.filter(
        (t) =>
          t?.id &&
          !dbData.deletedTaskIds.some(
            (d) => d === t.id || normalizeServerTaskId(d) === normalizeServerTaskId(t.id)
          )
      );
    }
    
    if (!Array.isArray(dbData.technicians)) {
      dbData.technicians = [];
    }
    if (dbData.deletedTechIds.length > 0) {
      const deletedTechSet = new Set(dbData.deletedTechIds);
      dbData.technicians = dbData.technicians.filter((t) => t?.id && !deletedTechSet.has(t.id));
    }
    // Ensure all technicians have valid names and valid PIN
    const defaultPins = ['1234', '2345', '3456', '4567', '5678', '6789'];
    let modified = adminsInitialized || !parsed.sessionSecret;
    dbData.technicians = dbData.technicians.map((t, index) => {
      let updated = { ...t };
      const canonical = CANONICAL_TECHNICIAN_NAMES[updated.id];
      if (canonical && (!updated.name || updated.name === 'Nuevo Técnico' || updated.name === 'Nuevo Tecnico' || (updated.id === 'tech-4' && updated.name.toLowerCase().includes('nuevo')))) {
        updated.name = canonical;
        modified = true;
      }
      if (!updated.pin) {
        modified = true;
        updated.pin = defaultPins[index % defaultPins.length];
      }
      return updated;
    });
    if (modified) saveDb();
  } else {
    dbData.sessionSecret = crypto.randomBytes(32).toString('hex');
    ensureDefaultAdmins();
    fs.writeFileSync(DB_FILE, JSON.stringify(dbData, null, 2));
  }
} catch (e) {
  console.error('Error reading DB file:', e);
  if (!dbData.sessionSecret) {
    dbData.sessionSecret = crypto.randomBytes(32).toString('hex');
  }
  ensureDefaultAdmins();
}

function saveDb() {
  try {
    ensureDefaultAdmins();
    const serialized = JSON.stringify(dbData, null, 2);
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, serialized);
    fs.renameSync(tmpFile, DB_FILE);
  } catch (e) {
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(dbData, null, 2));
    } catch (fallbackErr) {
      console.error('Error writing DB file:', fallbackErr || e);
    }
  }
}

// SSE Clients List
interface SseClient {
  id: string;
  res: Response;
}
let sseClients: SseClient[] = [];

function broadcastSseEvent(eventType: string, payload: any) {
  const dataString = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  sseClients = sseClients.filter((client) => {
    try {
      client.res.write(dataString);
      return true;
    } catch (err) {
      console.error(`Error sending SSE to client ${client.id}:`, err);
      return false;
    }
  });
}

// Heartbeat every 15 seconds to prevent Smart TV browsers and proxies from dropping SSE connections
setInterval(() => {
  sseClients = sseClients.filter((client) => {
    try {
      client.res.write(`: heartbeat ${Date.now()}\n\n`);
      return true;
    } catch {
      return false;
    }
  });
}, 15000);

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '25mb' }));

  // Disable caching for all API endpoints to guarantee real-time updates on TV browsers
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
  });

  // --- API ROUTES ---
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Server-side audio transcription endpoint powered by gemini-3.5-transcribe (v1beta/v1alpha) with active multimodal fallback
  app.post('/api/transcribe-audio', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error: 'Falta configurar GEMINI_API_KEY en el servidor (Settings > Secrets) para transcribir audio.'
        });
        return;
      }

      const { audioBase64, mimeType } = req.body || {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'No se recibió contenido de audio válido para transcribir.' });
        return;
      }

      const cleanBase64 = audioBase64.includes('base64,')
        ? audioBase64.split('base64,')[1].trim()
        : audioBase64.trim();

      if (!cleanBase64) {
        res.status(400).json({ error: 'El audio grabado está vacío.' });
        return;
      }

      const cleanMimeType = normalizeAudioMimeType(
        typeof mimeType === 'string' ? mimeType : undefined
      );

      const audioPart = {
        inlineData: {
          mimeType: cleanMimeType,
          data: cleanBase64
        }
      };

      const promptText =
        'Transcribe este audio grabado por un técnico en un taller eléctrico automotriz e industrial al español claro y bien puntuado. Conserva exactamente todos los términos técnicos, piezas, códigos de falla, placas, mediciones y pasos realizados. Devuelve únicamente el texto transcrito sin comentarios extra ni comillas.';

      const transcriptionCandidates: Array<{ model: string; apiVersion: string }> = [
        { model: 'gemini-3.5-transcribe', apiVersion: 'v1beta' },
        { model: 'gemini-3.5-transcribe', apiVersion: 'v1alpha' },
        { model: 'gemini-4-hydrogen', apiVersion: 'v1beta' },
        { model: 'gemini-4-hydrogen', apiVersion: 'v1' }
      ];

      let lastErr: unknown = null;
      for (const candidate of transcriptionCandidates) {
        const ai = createGeminiClient(candidate.apiVersion);
        if (!ai) break;

        let shouldTryNextCandidate = false;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const response = await ai.models.generateContent({
              model: candidate.model,
              contents: {
                parts: [audioPart, { text: promptText }]
              }
            });

            const text = (response.text || '').trim();
            if (!text) {
              res.status(422).json({
                error: 'No se detectó voz clara en el audio. Intenta grabar más cerca del micrófono.'
              });
              return;
            }

            res.json({ text, model: candidate.model });
            return;
          } catch (err: any) {
            lastErr = err;
            const status = Number(err?.status || err?.code || 0);
            const errMsg = String(err?.message || err || '');
            const isNotFoundOrUnsupported =
              status === 404 ||
              errMsg.includes('NOT_FOUND') ||
              errMsg.includes('is not found') ||
              errMsg.includes('not supported for generateContent');

            if (isNotFoundOrUnsupported) {
              shouldTryNextCandidate = true;
              break;
            }

            if (attempt === 0 && (status === 429 || status === 503 || status === 500)) {
              await new Promise((r) => setTimeout(r, 800));
              continue;
            }
            break;
          }
        }

        if (!shouldTryNextCandidate) {
          break;
        }
      }

      const rawMessage =
        lastErr instanceof Error
          ? lastErr.message
          : 'No se pudo completar la transcripción del audio.';
      const friendlyMessage =
        rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')
          ? 'La clave de Gemini no es válida o no tiene permisos. Verifica tu clave en Settings > Secrets.'
          : rawMessage;
      console.error('Error in /api/transcribe-audio:', lastErr);
      res.status(502).json({ error: friendlyMessage });
    } catch (err: any) {
      console.error('Unexpected error in /api/transcribe-audio:', err);
      res.status(500).json({
        error: err?.message || 'Error interno al procesar la transcripción de audio.'
      });
    }
  });

  // SSE Stream endpoint for real-time live updates
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    const clientId = `client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newClient: SseClient = { id: clientId, res };
    sseClients.push(newClient);

    // Send initial ping & confirmation
    res.write(`event: connected\ndata: ${JSON.stringify({ clientId, message: 'Conectado a la red de eventos en tiempo real' })}\n\n`);

    // Immediately push current active broadcast and sync status to newly connected TV screen or browser
    const now = Date.now();
    const activeBroadcast = dbData.broadcasts.find((b) => {
      if (b.durationSeconds === 0 || b.durationSeconds === -1) return true;
      const createdTime = new Date(b.createdAt).getTime();
      const durationMs = (b.durationSeconds !== undefined ? b.durationSeconds : 300) * 1000;
      return (now - createdTime) < durationMs;
    });

    res.write(`event: init_sync\ndata: ${JSON.stringify({ admins: dbData.admins.map((a) => sanitizeAdmin(a, false)), tasks: dbData.tasks.filter((t) => !dbData.deletedTaskIds.some((d) => d === t.id || normalizeServerTaskId(d) === normalizeServerTaskId(t.id))), technicians: dbData.technicians, coordinators: dbData.coordinators.map((c) => sanitizeCoordinator(c, false)), parts: dbData.parts, activeBroadcast: activeBroadcast || null })}\n\n`);

    if (activeBroadcast) {
      res.write(`event: tv_broadcast\ndata: ${JSON.stringify(activeBroadcast)}\n\n`);
    }

    req.on('close', () => {
      sseClients = sseClients.filter((c) => c.id !== clientId);
    });
  });

  // Tasks API
  app.get('/api/tasks', (req: Request, res: Response) => {
    res.json(dbData.tasks.filter((t) => !dbData.deletedTaskIds.some((d) => d === t.id || normalizeServerTaskId(d) === normalizeServerTaskId(t.id))));
  });

  app.get('/api/tasks/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const normReqId = normalizeServerTaskId(id);
    if (dbData.deletedTaskIds.some((d) => d === id || normalizeServerTaskId(d) === normReqId)) {
      res.status(404).json({ error: 'La orden ha sido eliminada' });
      return;
    }
    const found = dbData.tasks.find((t) => {
      if (t.id === id) return true;
      if (normalizeServerTaskId(t.id) === normReqId) return true;
      if (t.id.replace(/^task-/, '') === id.replace(/^task-/, '')) return true;
      return false;
    });
    if (!found) {
      res.status(404).json({ error: 'Orden no encontrada' });
      return;
    }
    res.json(found);
  });

  // Active Broadcast endpoint for TV real-time polling and initial load
  app.get('/api/broadcast/active', (req: Request, res: Response) => {
    const now = Date.now();
    const activeBroadcast = dbData.broadcasts.find((b) => {
      if (b.durationSeconds === 0 || b.durationSeconds === -1) return true;
      const createdTime = new Date(b.createdAt).getTime();
      const durationMs = (b.durationSeconds !== undefined ? b.durationSeconds : 300) * 1000;
      return (now - createdTime) < durationMs;
    });
    res.json({ broadcast: activeBroadcast || null });
  });

  app.get('/api/broadcast', (req: Request, res: Response) => {
    res.json(dbData.broadcasts);
  });

  app.post('/api/tasks', (req: Request, res: Response) => {
    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    const taskInput = req.body;
    
    // Resolve multiple technician assignments
    let assignedToIds: string[] = [];
    if (Array.isArray(taskInput.assignedToIds)) {
      assignedToIds = taskInput.assignedToIds.filter(Boolean);
    } else if (taskInput.assignedTo && taskInput.assignedTo !== 'unassigned' && taskInput.assignedTo !== '') {
      assignedToIds = String(taskInput.assignedTo).split(',').map((s: string) => s.trim()).filter(Boolean);
    }

    if (coordSession) {
      const allowedTechIds = getCoordinatorTechIdsSet(coordSession.coordinatorId);
      assignedToIds = assignedToIds.filter((id) => allowedTechIds.has(id));
    } else if (adminSession) {
      const allowedAdminTechIds = getAdminTechIdsSet(adminSession.adminId);
      assignedToIds = assignedToIds.filter((id) => allowedAdminTechIds.has(id));
    }

    const assignedTechNames = assignedToIds
      .map((id: string) => dbData.technicians.find((t) => t.id === id)?.name)
      .filter(Boolean);

    const assignedToName = assignedTechNames.length > 0
      ? assignedTechNames.join(', ')
      : (taskInput.assignedToName && taskInput.assignedToName !== 'Sin asignar' ? taskInput.assignedToName : 'Sin Asignar');

    const primaryAssignedTo = assignedToIds.length > 0 ? assignedToIds[0] : '';
    const taskId = taskInput.id || `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Check if an existing task matches strictly by canonical ID (NEVER overwrite distinct orders sharing a license plate)
    const existingIndex = dbData.tasks.findIndex((t) => {
      if (t.id === taskId) return true;
      if (t.id.replace(/^task-/, '') === taskId.replace(/^task-/, '')) return true;
      return false;
    });

    const targetId = existingIndex !== -1 ? dbData.tasks[existingIndex].id : taskId;
    const existingTask = existingIndex !== -1 ? dbData.tasks[existingIndex] : null;

    if (existingTask && coordSession && !isTaskOwnedByCoordinator(existingTask, coordSession.coordinatorId)) {
      res.status(403).json({
        error: 'No tienes permiso para modificar órdenes de otro coordinador.'
      });
      return;
    }

    if (
      existingTask &&
      adminSession &&
      (existingTask.adminId || existingTask.coordinatorId || (existingTask.assignedToIds || []).length > 0) &&
      !isTaskOwnedByAdmin(existingTask, adminSession.adminId)
    ) {
      res.status(403).json({
        error: 'No tienes permiso para modificar órdenes de otro administrador.'
      });
      return;
    }

    if (existingTask && isServerTaskClosed(existingTask)) {
      res.status(403).json({
        error: 'Esta orden de trabajo ya fue cerrada. Nadie puede modificarla ni agregar piezas.'
      });
      return;
    }

    const incomingLogs = Array.isArray(taskInput.logs) && taskInput.logs.length > 0 ? taskInput.logs : null;

    const ownerCoordRecord = coordSession
      ? dbData.coordinators.find((c) => c.id === coordSession.coordinatorId)
      : taskInput.coordinatorId
      ? dbData.coordinators.find((c) => c.id === taskInput.coordinatorId)
      : undefined;

    if (adminSession && taskInput.coordinatorId && ownerCoordRecord && ownerCoordRecord.adminId && ownerCoordRecord.adminId !== adminSession.adminId) {
      res.status(403).json({ error: 'Ese coordinador pertenece a otro administrador.' });
      return;
    }

    const resolvedAdminId = adminSession
      ? adminSession.adminId
      : coordSession
      ? (ownerCoordRecord?.adminId || existingTask?.adminId || undefined)
      : (existingTask?.adminId || (taskInput.adminId && dbData.admins.some((a) => a.id === taskInput.adminId) ? taskInput.adminId : undefined));
    const resolvedAdminName = resolvedAdminId
      ? (dbData.admins.find((a) => a.id === resolvedAdminId)?.name || existingTask?.adminName || taskInput.adminName)
      : undefined;

    const newTask: Task = {
      id: targetId,
      licensePlate: taskInput.licensePlate !== undefined ? taskInput.licensePlate : (existingTask?.licensePlate || ''),
      title: taskInput.title || existingTask?.title || 'Nueva Tarea',
      description: taskInput.description !== undefined ? taskInput.description : (existingTask?.description || ''),
      status: taskInput.status || existingTask?.status || 'pendiente',
      priority: taskInput.priority || existingTask?.priority || 'media',
      assignedTo: Array.isArray(taskInput.assignedToIds)
        ? primaryAssignedTo
        : (primaryAssignedTo || (existingTask?.assignedTo || '')),
      assignedToIds: Array.isArray(taskInput.assignedToIds)
        ? assignedToIds
        : (assignedToIds.length > 0 ? assignedToIds : (existingTask?.assignedToIds || [])),
      assignedToName: Array.isArray(taskInput.assignedToIds) && assignedToIds.length === 0
        ? 'Sin Asignar'
        : (assignedToName || (existingTask?.assignedToName || 'Sin Asignar')),
      category: taskInput.category || existingTask?.category || 'Mantenimiento',
      location: taskInput.location || existingTask?.location || 'General',
      startDate: taskInput.startDate || existingTask?.startDate || new Date().toISOString(),
      endDate: taskInput.endDate || existingTask?.endDate || new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
      createdAt: existingTask?.createdAt || taskInput.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      startedAt: taskInput.startedAt || (taskInput.status === 'en_proceso' ? (existingTask?.startedAt || new Date().toISOString()) : existingTask?.startedAt),
      lastResumedAt: taskInput.status === 'en_proceso' ? (taskInput.lastResumedAt || existingTask?.lastResumedAt || new Date().toISOString()) : existingTask?.lastResumedAt,
      completedAt: taskInput.completedAt || (taskInput.status === 'completado' ? (existingTask?.completedAt || new Date().toISOString()) : existingTask?.completedAt),
      materialsUsed: taskInput.materialsUsed !== undefined ? taskInput.materialsUsed : (existingTask?.materialsUsed || ''),
      workScheduleStart: taskInput.workScheduleStart !== undefined ? taskInput.workScheduleStart : (existingTask?.workScheduleStart || ''),
      workScheduleEnd: taskInput.workScheduleEnd !== undefined ? taskInput.workScheduleEnd : (existingTask?.workScheduleEnd || ''),
      includeOffHours: taskInput.includeOffHours !== undefined ? Boolean(taskInput.includeOffHours) : Boolean(existingTask?.includeOffHours),
      ...(coordSession
        ? {
            coordinatorId: coordSession.coordinatorId,
            coordinatorName: coordSession.coordinatorName
          }
        : taskInput.coordinatorId !== undefined
        ? {
            coordinatorId: taskInput.coordinatorId || undefined,
            coordinatorName: taskInput.coordinatorName || undefined
          }
        : existingTask?.coordinatorId
        ? {
            coordinatorId: existingTask.coordinatorId,
            coordinatorName: existingTask.coordinatorName
          }
        : {}),
      ...(resolvedAdminId
        ? {
            adminId: resolvedAdminId,
            adminName: resolvedAdminName
          }
        : {}),
      logs: existingTask
        ? [
            ...(existingTask.logs || []),
            {
              id: `log-${Date.now()}`,
              taskId: targetId,
              author: taskInput.createdBy || 'Admin',
              message: assignedToIds.length > 0
                ? `Orden de trabajo actualizada y asignada a ${assignedToName}.`
                : `Orden de trabajo actualizada en el sistema.`,
              timestamp: new Date().toISOString()
            }
          ]
        : (incomingLogs || [
            {
              id: `log-${Date.now()}`,
              taskId: targetId,
              author: taskInput.createdBy || 'Admin',
              message: assignedToIds.length > 0 
                ? `Tarea registrada y asignada a ${assignedToName}.`
                : 'Tarea registrada en el sistema (Sin asignar).',
              timestamp: new Date().toISOString()
            }
          ])
    };

    // Remove from deleted list if re-created
    dbData.deletedTaskIds = dbData.deletedTaskIds.filter((dId) => dId !== newTask.id && dId !== targetId);

    if (existingIndex !== -1) {
      dbData.tasks[existingIndex] = { ...dbData.tasks[existingIndex], ...newTask };
      saveDb();
      broadcastSseEvent('task_updated', {
        task: dbData.tasks[existingIndex],
        previousStatus: existingTask?.status || 'pendiente',
        actionUser: taskInput.createdBy || 'Admin'
      });
      res.status(200).json(dbData.tasks[existingIndex]);
      return;
    } else {
      dbData.tasks.unshift(newTask);
      saveDb();
      broadcastSseEvent('task_created', { task: newTask, actionUser: taskInput.createdBy || 'Admin' });
      res.status(201).json(newTask);
      return;
    }
  });

  app.put('/api/tasks/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const normReqId = normalizeServerTaskId(id);
    const updateData = req.body;

    if (dbData.deletedTaskIds.some((d) => d === id || normalizeServerTaskId(d) === normReqId)) {
      res.status(404).json({ error: 'La tarea ha sido eliminada permanentemente' });
      return;
    }

    let taskIndex = dbData.tasks.findIndex((t) => {
      if (t.id === id) return true;
      if (normalizeServerTaskId(t.id) === normReqId) return true;
      if (t.id.replace(/^task-/, '') === id.replace(/^task-/, '')) return true;
      return false;
    });
    if (taskIndex === -1) {
      const placeholderTask: Task = {
        id: normReqId || id,
        licensePlate: updateData.licensePlate || '',
        title: updateData.title || 'Orden de Trabajo',
        description: updateData.description || '',
        status: updateData.status || 'pendiente',
        priority: updateData.priority || 'media',
        assignedTo: updateData.assignedTo || '',
        assignedToIds: Array.isArray(updateData.assignedToIds) ? updateData.assignedToIds : [],
        assignedToName: updateData.assignedToName || 'Sin Asignar',
        category: updateData.category || 'Mantenimiento',
        location: updateData.location || 'General',
        startDate: updateData.startDate || new Date().toISOString(),
        endDate: updateData.endDate || new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        createdAt: updateData.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...(updateData.materialsUsed !== undefined ? { materialsUsed: updateData.materialsUsed } : {}),
        ...(Array.isArray(updateData.usedParts) ? { usedParts: updateData.usedParts } : {}),
        ...(Array.isArray(updateData.completedTechIds) ? { completedTechIds: updateData.completedTechIds } : {}),
        ...(updateData.techCompletedAt && typeof updateData.techCompletedAt === 'object' ? { techCompletedAt: updateData.techCompletedAt } : {}),
        ...(Array.isArray(updateData.pauseSessions) ? { pauseSessions: updateData.pauseSessions } : {}),
        ...(updateData.pauseCount !== undefined ? { pauseCount: updateData.pauseCount } : {}),
        ...(updateData.totalWorkSeconds !== undefined ? { totalWorkSeconds: updateData.totalWorkSeconds } : {}),
        ...(updateData.totalPauseSeconds !== undefined ? { totalPauseSeconds: updateData.totalPauseSeconds } : {}),
        ...(updateData.startedAt ? { startedAt: updateData.startedAt } : {}),
        ...(updateData.completedAt ? { completedAt: updateData.completedAt } : {}),
        ...(updateData.closedByTechId ? { closedByTechId: updateData.closedByTechId } : {}),
        ...(updateData.closedByName ? { closedByName: updateData.closedByName } : {}),
        ...(updateData.workScheduleStart !== undefined ? { workScheduleStart: updateData.workScheduleStart } : {}),
        ...(updateData.workScheduleEnd !== undefined ? { workScheduleEnd: updateData.workScheduleEnd } : {}),
        ...(updateData.includeOffHours !== undefined ? { includeOffHours: Boolean(updateData.includeOffHours) } : {}),
        logs: Array.isArray(updateData.logs) ? updateData.logs : []
      };
      dbData.tasks.push(placeholderTask);
      taskIndex = dbData.tasks.length - 1;
    }

    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    const currentTask = dbData.tasks[taskIndex];
    if (coordSession && !isTaskOwnedByCoordinator(currentTask, coordSession.coordinatorId)) {
      res.status(403).json({
        error: 'No tienes permiso para modificar órdenes de otro coordinador.'
      });
      return;
    }
    if (
      adminSession &&
      (currentTask.adminId || currentTask.coordinatorId || (currentTask.assignedToIds || []).length > 0) &&
      !isTaskOwnedByAdmin(currentTask, adminSession.adminId)
    ) {
      res.status(403).json({
        error: 'No tienes permiso para modificar órdenes de otro administrador.'
      });
      return;
    }
    if (isServerTaskClosed(currentTask)) {
      res.status(403).json({
        error: 'Esta orden de trabajo ya fue cerrada. Nadie puede modificarla ni agregar piezas.'
      });
      return;
    }

    // Resolve multiple tech ids
    let assignedToIds: string[] = currentTask.assignedToIds || (currentTask.assignedTo && currentTask.assignedTo !== 'unassigned' ? [currentTask.assignedTo] : []);
    if (updateData.assignedToIds !== undefined) {
      if (Array.isArray(updateData.assignedToIds)) {
        assignedToIds = updateData.assignedToIds.filter(Boolean);
      }
    } else if (updateData.assignedTo !== undefined) {
      if (!updateData.assignedTo || updateData.assignedTo === 'unassigned') {
        assignedToIds = [];
      } else {
        assignedToIds = String(updateData.assignedTo).split(',').map((s: string) => s.trim()).filter(Boolean);
      }
    }
    if (coordSession) {
      const allowedTechIds = getCoordinatorTechIdsSet(coordSession.coordinatorId);
      assignedToIds = assignedToIds.filter((tid) => allowedTechIds.has(tid));
    } else if (adminSession) {
      const allowedAdminTechIds = getAdminTechIdsSet(adminSession.adminId);
      assignedToIds = assignedToIds.filter((tid) => allowedAdminTechIds.has(tid));
    }

    let assignedToName = updateData.assignedToName;
    if (!assignedToName || assignedToName === 'Sin asignar') {
      if (assignedToIds.length > 0) {
        const names = assignedToIds
          .map((id) => dbData.technicians.find((t) => t.id === id)?.name)
          .filter(Boolean);
        assignedToName = names.length > 0 ? names.join(', ') : (currentTask.assignedToName || 'Sin Asignar');
      } else {
        assignedToName = currentTask.assignedToName || 'Sin Asignar';
      }
    }

    // Status & Work Time calculation logic
    let totalWorkSeconds = currentTask.totalWorkSeconds || 0;
    let pausedAt = currentTask.pausedAt;
    let lastResumedAt = currentTask.lastResumedAt;
    const newStatus = updateData.status || currentTask.status;

    if (updateData.status && updateData.status !== currentTask.status) {
      const prevStatus = currentTask.status;

      // If we were active 'en_proceso', accumulate elapsed work seconds
      if (prevStatus === 'en_proceso') {
        const anchor = currentTask.lastResumedAt || currentTask.startedAt || currentTask.createdAt;
        if (anchor) {
          const anchorMs = new Date(anchor).getTime();
          if (!isNaN(anchorMs)) {
            const elapsed = Math.max(0, Math.floor((Date.now() - anchorMs) / 1000));
            totalWorkSeconds += elapsed;
          }
        }
      }

      if (newStatus === 'pausado') {
        pausedAt = new Date().toISOString();
        lastResumedAt = undefined;
      } else if (newStatus === 'en_proceso') {
        lastResumedAt = new Date().toISOString();
        pausedAt = undefined;
        if (!currentTask.startedAt && !updateData.startedAt) {
          updateData.startedAt = new Date().toISOString();
        }
        if (!currentTask.startDate) {
          updateData.startDate = new Date().toISOString();
        }
      } else if (newStatus === 'completado') {
        pausedAt = undefined;
        lastResumedAt = undefined;
        if (!currentTask.completedAt && !updateData.completedAt) {
          updateData.completedAt = new Date().toISOString();
        }
      } else if (newStatus === 'pendiente') {
        pausedAt = undefined;
        lastResumedAt = undefined;
      }
    }

    let nextPauseSessions = Array.isArray(updateData.pauseSessions)
      ? updateData.pauseSessions
      : Array.isArray(currentTask.pauseSessions)
      ? [...currentTask.pauseSessions]
      : undefined;

    if (!Array.isArray(updateData.pauseSessions) && updateData.status && updateData.status !== currentTask.status) {
      const transitionIso = new Date().toISOString();
      if (currentTask.status === 'pausado' && nextPauseSessions && nextPauseSessions.length > 0) {
        const lastIdx = nextPauseSessions.length - 1;
        if (!nextPauseSessions[lastIdx].resumedAt) {
          const pStart = new Date(nextPauseSessions[lastIdx].pausedAt).getTime();
          const dur = isNaN(pStart) ? 0 : Math.max(0, Math.floor((Date.now() - pStart) / 1000));
          nextPauseSessions[lastIdx] = {
            ...nextPauseSessions[lastIdx],
            resumedAt: transitionIso,
            durationSeconds: dur
          };
        }
      }
      if (newStatus === 'pausado') {
        nextPauseSessions = [
          ...(nextPauseSessions || []),
          {
            id: `pause-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            pausedAt: pausedAt || transitionIso,
            reason: updateData.pauseReason || currentTask.pauseReason || 'Pausado por técnico',
            category: updateData.pauseCategory || currentTask.pauseCategory,
            author: updateData.updatedBy || 'Técnico'
          }
        ];
      }
    }

    if (
      currentTask.status === 'pausado' &&
      newStatus === 'pausado' &&
      nextPauseSessions &&
      nextPauseSessions.length > 0 &&
      (updateData.pauseReason !== undefined || updateData.pauseCategory !== undefined)
    ) {
      const lastIdx = nextPauseSessions.length - 1;
      if (!nextPauseSessions[lastIdx].resumedAt) {
        nextPauseSessions[lastIdx] = {
          ...nextPauseSessions[lastIdx],
          reason: updateData.pauseReason ?? nextPauseSessions[lastIdx].reason,
          category: updateData.pauseCategory ?? nextPauseSessions[lastIdx].category
        };
      }
    }

    const mergedLogsMap = new Map<string, ActivityLog>();
    (Array.isArray(currentTask.logs) ? currentTask.logs : []).forEach((l) => {
      if (l && l.id) mergedLogsMap.set(l.id, l);
    });
    (Array.isArray(updateData.logs) ? updateData.logs : []).forEach((l: ActivityLog) => {
      if (l && l.id) mergedLogsMap.set(l.id, l);
    });
    const mergedTaskLogs = Array.from(mergedLogsMap.values()).sort(
      (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
    );

    const updatedTask: Task = {
      ...currentTask,
      ...updateData,
      ...(currentTask.adminId
        ? { adminId: currentTask.adminId, adminName: currentTask.adminName }
        : adminSession
        ? { adminId: adminSession.adminId, adminName: adminSession.adminName }
        : {}),
      ...(nextPauseSessions !== undefined ? { pauseSessions: nextPauseSessions } : {}),
      ...(updateData.techCompletedAt && typeof updateData.techCompletedAt === 'object'
        ? { techCompletedAt: { ...updateData.techCompletedAt } }
        : currentTask.techCompletedAt
        ? { techCompletedAt: { ...currentTask.techCompletedAt } }
        : {}),
      assignedTo: assignedToIds.length > 0 ? assignedToIds[0] : '',
      assignedToIds: assignedToIds,
      assignedToName: assignedToName,
      totalWorkSeconds,
      pausedAt,
      lastResumedAt,
      pauseReason: newStatus === 'pausado' ? (updateData.pauseReason || currentTask.pauseReason) : ((newStatus === 'en_proceso' || newStatus === 'pendiente') ? undefined : (updateData.pauseReason !== undefined ? updateData.pauseReason : currentTask.pauseReason)),
      pauseCategory: newStatus === 'pausado' ? (updateData.pauseCategory || currentTask.pauseCategory) : ((newStatus === 'en_proceso' || newStatus === 'pendiente') ? undefined : (updateData.pauseCategory !== undefined ? updateData.pauseCategory : currentTask.pauseCategory)),
      logs: mergedTaskLogs,
      updatedAt: new Date().toISOString()
    };

    delete (updatedTask as any).extraLogs;
    delete (updatedTask as any).closingNote;
    delete (updatedTask as any).closingNoteAuthor;

    if (newStatus !== 'completado') {
      delete updatedTask.completedAt;
      delete updatedTask.closedByTechId;
      delete updatedTask.closedByName;
    }
    if (newStatus === 'en_proceso' || newStatus === 'pendiente') {
      delete updatedTask.pausedAt;
      delete updatedTask.pauseReason;
      delete updatedTask.pauseCategory;
    }
    if (newStatus === 'pendiente') {
      delete updatedTask.lastResumedAt;
    }
    // Strip any explicit null optional fields passed by client
    (['completedAt', 'closedByTechId', 'closedByName', 'pausedAt', 'pauseReason', 'pauseCategory', 'lastResumedAt'] as const).forEach((key) => {
      if ((updatedTask as any)[key] === null) {
        delete (updatedTask as any)[key];
      }
    });

    // Log status change automatically only if status modified AND client didn't already include the transition log
    if (updateData.status && updateData.status !== currentTask.status) {
      const lastClientLog = Array.isArray(updateData.logs) && updateData.logs.length > 0
        ? updateData.logs[updateData.logs.length - 1]
        : null;
      const clientAlreadyLoggedRecent =
        lastClientLog &&
        lastClientLog.timestamp &&
        Date.now() - new Date(lastClientLog.timestamp).getTime() < 15000 &&
        /completad|cerrada|pausad|reanudad|estado actualizado/i.test(String(lastClientLog.message || ''));

      if (!clientAlreadyLoggedRecent) {
        const statusLabels: Record<string, string> = {
          pendiente: 'Pendiente',
          en_proceso: 'En Proceso',
          pausado: 'Pausado',
          completado: 'Completado'
        };

        let customLogNote = '';
        if (updateData.status === 'pausado') {
          customLogNote = updateData.pauseReason
            ? ` • Motivo de pausa: "${updateData.pauseReason}"`
            : ' (Tiempo de trabajo en pausa).';
        } else if (currentTask.status === 'pausado' && updateData.status === 'en_proceso') {
          customLogNote = ' (Trabajo reanudado, cronómetro en marcha).';
        }

        updatedTask.logs.push({
          id: `log-${Date.now()}`,
          taskId: currentTask.id,
          author: updateData.updatedBy || 'Usuario',
          message: `Estado actualizado de "${statusLabels[currentTask.status] || currentTask.status}" a "${statusLabels[updateData.status] || updateData.status}"${customLogNote}`,
          timestamp: new Date().toISOString()
        });
      }
    }

    dbData.tasks[taskIndex] = updatedTask;
    saveDb();

    broadcastSseEvent('task_updated', {
      task: updatedTask,
      previousStatus: currentTask.status,
      actionUser: updateData.updatedBy || 'Usuario'
    });

    res.json(updatedTask);
  });

  app.delete('/api/tasks/:id', (req: Request, res: Response) => {
    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    const { id } = req.params;
    const normReqId = normalizeServerTaskId(id);
    const taskIndex = dbData.tasks.findIndex(
      (t) => t.id === id || normalizeServerTaskId(t.id) === normReqId || t.id.replace(/^task-/, '') === id.replace(/^task-/, '')
    );
    if (taskIndex !== -1 && coordSession && !isTaskOwnedByCoordinator(dbData.tasks[taskIndex], coordSession.coordinatorId)) {
      res.status(403).json({ error: 'No tienes permiso para eliminar órdenes de otro coordinador.' });
      return;
    }
    if (
      taskIndex !== -1 &&
      adminSession &&
      (dbData.tasks[taskIndex].adminId || dbData.tasks[taskIndex].coordinatorId || (dbData.tasks[taskIndex].assignedToIds || []).length > 0) &&
      !isTaskOwnedByAdmin(dbData.tasks[taskIndex], adminSession.adminId)
    ) {
      res.status(403).json({ error: 'No tienes permiso para eliminar órdenes de otro administrador.' });
      return;
    }
    if (!dbData.deletedTaskIds.includes(id)) {
      dbData.deletedTaskIds.push(id);
    }
    if (normReqId && !dbData.deletedTaskIds.includes(normReqId)) {
      dbData.deletedTaskIds.push(normReqId);
    }
    let title = 'Orden de trabajo';
    if (taskIndex !== -1) {
      const taskToDelete = dbData.tasks[taskIndex];
      title = taskToDelete.title;

      // If the task had parts registered from stock, restore those quantities back to the parts catalog
      if (Array.isArray(taskToDelete.usedParts) && taskToDelete.usedParts.length > 0) {
        let partsRestored = false;
        for (const up of taskToDelete.usedParts) {
          if (up.source === 'external') continue;
          const code = (up.code || '').trim().toUpperCase();
          const pIdx = dbData.parts.findIndex(
            (p) => (up.partId && p.id === up.partId) || (p.code && p.code.trim().toUpperCase() === code)
          );
          if (pIdx !== -1) {
            dbData.parts[pIdx].stock = Number(dbData.parts[pIdx].stock || 0) + Number(up.quantity || 0);
            dbData.parts[pIdx].updatedAt = new Date().toISOString();
            partsRestored = true;
          }
        }
        if (partsRestored) {
          saveDb();
          broadcastSseEvent('parts_updated', { parts: dbData.parts });
        }
      }
    }
    dbData.tasks = dbData.tasks.filter(
      (t) => t.id !== id && normalizeServerTaskId(t.id) !== normReqId && t.id.replace(/^task-/, '') !== id.replace(/^task-/, '')
    );
    saveDb();

    broadcastSseEvent('task_deleted', { taskId: id, taskTitle: title });
    res.json({ message: 'Tarea eliminada exitosamente', id });
  });

  // Task Activity Log endpoint
  app.post('/api/tasks/:id/logs', (req: Request, res: Response) => {
    const { id } = req.params;
    const normReqId = normalizeServerTaskId(id);
    if (dbData.deletedTaskIds.some((d) => d === id || normalizeServerTaskId(d) === normReqId)) {
      res.status(404).json({ error: 'La tarea ha sido eliminada permanentemente' });
      return;
    }
    const { author, message, id: clientLogId, timestamp: clientTimestamp } = req.body;

    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    let task = dbData.tasks.find((t) => t.id === id || normalizeServerTaskId(t.id) === normReqId || t.id.replace(/^task-/, '') === id.replace(/^task-/, ''));
    if (task && coordSession && !isTaskOwnedByCoordinator(task, coordSession.coordinatorId)) {
      res.status(403).json({
        error: 'No tienes permiso para agregar notas a órdenes de otro coordinador.'
      });
      return;
    }
    if (
      task &&
      adminSession &&
      (task.adminId || task.coordinatorId || (task.assignedToIds || []).length > 0) &&
      !isTaskOwnedByAdmin(task, adminSession.adminId)
    ) {
      res.status(403).json({
        error: 'No tienes permiso para agregar notas a órdenes de otro administrador.'
      });
      return;
    }
    if (task && isServerTaskClosed(task)) {
      res.status(403).json({
        error: 'Esta orden de trabajo ya está cerrada. No se pueden agregar nuevas notas ni comentarios.'
      });
      return;
    }
    if (!task) {
      task = {
        id,
        licensePlate: '',
        title: 'Orden de Trabajo',
        description: '',
        status: 'en_proceso',
        priority: 'media',
        assignedTo: '',
        assignedToIds: [],
        assignedToName: 'Sin Asignar',
        category: 'Mantenimiento',
        location: 'General',
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        logs: []
      };
      dbData.tasks.push(task);
    }

    const newLog: ActivityLog = {
      id: clientLogId || `log-${Date.now()}`,
      taskId: id,
      author: author || 'Técnico',
      message: message || '',
      timestamp: clientTimestamp || new Date().toISOString()
    };

    if (!Array.isArray(task.logs)) {
      task.logs = [];
    }
    if (!task.logs.some((l) => l.id === newLog.id)) {
      task.logs.push(newLog);
    }
    task.updatedAt = new Date().toISOString();
    saveDb();

    broadcastSseEvent('log_added', { taskId: id, log: newLog, taskTitle: task.title });

    res.status(201).json(newLog);
  });

  // Technicians API
  app.get('/api/technicians', (req: Request, res: Response) => {
    const sanitized = dbData.technicians.map((t) => {
      const canonical = CANONICAL_TECHNICIAN_NAMES[t.id];
      if (canonical && (!t.name || t.name === 'Nuevo Técnico' || t.name === 'Nuevo Tecnico' || (t.id === 'tech-4' && t.name.toLowerCase().includes('nuevo')))) {
        return { ...t, name: canonical };
      }
      return t;
    });
    res.json(sanitized);
  });

  app.post('/api/technicians', (req: Request, res: Response) => {
    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    const techData = req.body;
    if (techData.id) {
      // Update or Upsert (preserves newly created technicians even after server restart)
      const idx = dbData.technicians.findIndex((t) => t.id === techData.id);
      const currentTech = idx !== -1 ? (dbData.technicians[idx] as any) : {};
      if (coordSession && idx !== -1 && currentTech.coordinatorId !== coordSession.coordinatorId) {
        res.status(403).json({ error: 'No tienes permiso para editar técnicos de otro coordinador.' });
        return;
      }
      if (
        adminSession &&
        idx !== -1 &&
        (currentTech.adminId || currentTech.coordinatorId) &&
        !isTechnicianOwnedByAdmin(currentTech, adminSession.adminId)
      ) {
        res.status(403).json({ error: 'No tienes permiso para editar técnicos de otro administrador.' });
        return;
      }
      if (idx === -1 && !adminSession && !coordSession) {
        res.status(401).json({ error: 'Debes iniciar sesión como Administrador o Coordinador para registrar técnicos.' });
        return;
      }
      if (adminSession && techData.coordinatorId) {
        const targetCoord = dbData.coordinators.find((c) => c.id === techData.coordinatorId);
        if (targetCoord && targetCoord.adminId && targetCoord.adminId !== adminSession.adminId) {
          res.status(403).json({ error: 'Ese coordinador pertenece a otro administrador.' });
          return;
        }
      }
      const canonical = CANONICAL_TECHNICIAN_NAMES[techData.id];
      const effectivePin = techData.pin || techData.password || currentTech.pin || Math.floor(1000 + Math.random() * 9000).toString();
      const effectivePass = techData.password || techData.pin || currentTech.password;
      let effectiveName = techData.name;
      if (!effectiveName || effectiveName === 'Nuevo Técnico' || effectiveName === 'Nuevo Tecnico' || (techData.id === 'tech-4' && effectiveName.toLowerCase().includes('nuevo'))) {
        effectiveName = canonical || currentTech.name || 'Nuevo Técnico';
      }
      const isRemovingAvatar = techData.removeAvatar === true || techData.avatarUrl === '' || techData.avatarUrl === null;
      const coordOwnerRecord = coordSession
        ? dbData.coordinators.find((c) => c.id === coordSession.coordinatorId)
        : undefined;
      const resolvedAdminId = adminSession
        ? adminSession.adminId
        : coordSession
        ? (coordOwnerRecord?.adminId || currentTech.adminId)
        : currentTech.adminId;
      const resolvedAdminName = resolvedAdminId
        ? (dbData.admins.find((a) => a.id === resolvedAdminId)?.name || currentTech.adminName || coordOwnerRecord?.adminName)
        : undefined;

      const mergedTech: Technician = {
        role: 'Técnico',
        specialty: 'General',
        status: 'disponible',
        avatarColor: '#3b82f6',
        phone: '',
        ...currentTech,
        ...techData,
        id: techData.id,
        name: effectiveName,
        pin: effectivePin,
        ...(effectivePass ? { password: effectivePass } : {}),
        ...(coordSession
          ? { coordinatorId: coordSession.coordinatorId, coordinatorName: coordSession.coordinatorName }
          : {}),
        ...(resolvedAdminId
          ? { adminId: resolvedAdminId, adminName: resolvedAdminName }
          : {})
      };
      if (!adminSession && !coordSession) {
        // Technician self-update (theme/avatar): preserve original ownership fields
        if (currentTech.coordinatorId) {
          mergedTech.coordinatorId = currentTech.coordinatorId;
          mergedTech.coordinatorName = currentTech.coordinatorName;
        } else {
          delete mergedTech.coordinatorId;
          delete mergedTech.coordinatorName;
        }
        if (currentTech.adminId) {
          mergedTech.adminId = currentTech.adminId;
          mergedTech.adminName = currentTech.adminName;
        } else {
          delete mergedTech.adminId;
          delete mergedTech.adminName;
        }
      }
      if (mergedTech.coordinatorId === '') {
        delete mergedTech.coordinatorId;
        delete mergedTech.coordinatorName;
      } else if (mergedTech.coordinatorId && !mergedTech.coordinatorName) {
        const owner = dbData.coordinators.find((c) => c.id === mergedTech.coordinatorId);
        if (owner) mergedTech.coordinatorName = owner.name;
      }
      if (isRemovingAvatar) {
        delete mergedTech.avatarUrl;
      }
      if (idx !== -1) {
        dbData.technicians[idx] = mergedTech;
      } else {
        dbData.technicians.push(mergedTech);
      }
      dbData.deletedTechIds = dbData.deletedTechIds.filter((d) => d !== mergedTech.id);
    } else {
      // Create
      if (!adminSession && !coordSession) {
        res.status(401).json({ error: 'Debes iniciar sesión como Administrador o Coordinador para crear técnicos.' });
        return;
      }
      if (adminSession && techData.coordinatorId) {
        const targetCoord = dbData.coordinators.find((c) => c.id === techData.coordinatorId);
        if (targetCoord && targetCoord.adminId && targetCoord.adminId !== adminSession.adminId) {
          res.status(403).json({ error: 'Ese coordinador pertenece a otro administrador.' });
          return;
        }
      }
      const generatedPin = techData.pin || Math.floor(1000 + Math.random() * 9000).toString();
      const ownerCoordId = coordSession ? coordSession.coordinatorId : (techData.coordinatorId || undefined);
      const coordRecord = ownerCoordId ? dbData.coordinators.find((c) => c.id === ownerCoordId) : undefined;
      const ownerCoordName = coordSession
        ? coordSession.coordinatorName
        : (coordRecord?.name || techData.coordinatorName || undefined);
      const ownerAdminId = adminSession
        ? adminSession.adminId
        : (coordRecord?.adminId || undefined);
      const ownerAdminName = ownerAdminId
        ? (dbData.admins.find((a) => a.id === ownerAdminId)?.name || coordRecord?.adminName)
        : undefined;
      const newTech: Technician = {
        id: `tech-${Date.now().toString().slice(-4)}`,
        name: techData.name || 'Nuevo Técnico',
        username: techData.username || undefined,
        role: techData.role || 'Técnico',
        specialty: techData.specialty || 'General',
        status: techData.status || 'disponible',
        avatarColor: techData.avatarColor || '#3b82f6',
        phone: techData.phone || '',
        pin: generatedPin,
        ...(techData.password ? { password: techData.password } : {}),
        ...(ownerCoordId ? { coordinatorId: ownerCoordId, coordinatorName: ownerCoordName } : {}),
        ...(ownerAdminId ? { adminId: ownerAdminId, adminName: ownerAdminName } : {})
      };
      dbData.technicians.push(newTech);
      dbData.deletedTechIds = dbData.deletedTechIds.filter((d) => d !== newTech.id);
    }
    saveDb();
    broadcastSseEvent('technicians_updated', {
      technicians: dbData.technicians,
      deletedTechIds: dbData.deletedTechIds
    });
    res.json(dbData.technicians);
  });

  app.get('/api/technicians/tombstones', (_req: Request, res: Response) => {
    res.json({ deletedTechIds: dbData.deletedTechIds || [] });
  });

  app.delete('/api/technicians/:id', (req: Request, res: Response) => {
    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    if (!coordSession && !adminSession) {
      res.status(401).json({ error: 'Debes iniciar sesión como Administrador o Coordinador para eliminar técnicos.' });
      return;
    }
    const { id } = req.params;
    const idx = dbData.technicians.findIndex((t) => t.id === id);
    if (idx !== -1) {
      const targetTech = dbData.technicians[idx];
      if (coordSession && targetTech.coordinatorId !== coordSession.coordinatorId) {
        res.status(403).json({ error: 'No tienes permiso para eliminar técnicos de otro coordinador.' });
        return;
      }
      if (adminSession && (targetTech.adminId || targetTech.coordinatorId) && !isTechnicianOwnedByAdmin(targetTech, adminSession.adminId)) {
        res.status(403).json({ error: 'No tienes permiso para eliminar técnicos de otro administrador.' });
        return;
      }
      dbData.technicians.splice(idx, 1);
    }
    if (id && !dbData.deletedTechIds.includes(id)) {
      dbData.deletedTechIds.push(id);
    }
    saveDb();
    broadcastSseEvent('technicians_updated', {
      technicians: dbData.technicians,
      deletedTechIds: dbData.deletedTechIds
    });
    res.json({ message: 'Técnico eliminado exitosamente', id });
  });

  // =========================================================================
  // ADMINISTRATORS DIRECTORY & PHONE-ONLY AUTH API (Donato & Juan)
  // =========================================================================
  app.get('/api/admins', (_req: Request, res: Response) => {
    ensureDefaultAdmins();
    res.json(dbData.admins.map((a) => sanitizeAdmin(a, false)));
  });

  app.get('/api/admins/me', (req: Request, res: Response) => {
    const session = getAdminSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Sesión de administrador no válida o expirada.' });
      return;
    }
    const admin = dbData.admins.find((a) => a.id === session.adminId);
    if (!admin) {
      res.status(401).json({ error: 'Administrador no encontrado.' });
      return;
    }
    res.json({ admin: sanitizeAdmin(admin, true) });
  });

  app.post('/api/admins/login', (req: Request, res: Response) => {
    ensureDefaultAdmins();
    const rawPhone = String((req.body || {}).phone || '').trim();
    const digits = cleanPhoneDigits(rawPhone);
    if (digits.length < 8) {
      res.status(400).json({ error: 'Ingresa tu número de teléfono completo (8 dígitos).' });
      return;
    }

    const matchedAdmin = dbData.admins.find((a) => {
      const storedDigits = cleanPhoneDigits(a.phone);
      return storedDigits.length >= 8 && storedDigits === digits;
    });

    if (!matchedAdmin) {
      res.status(401).json({
        error: 'Número no reconocido. Ingresa el teléfono de Donato o Juan.'
      });
      return;
    }

    const issued = issueSignedSessionToken('admin', matchedAdmin.id, matchedAdmin.name, ADMIN_SESSION_TTL_MS);
    adminSessions.set(issued.token, {
      token: issued.token,
      adminId: matchedAdmin.id,
      adminName: matchedAdmin.name,
      expiresAt: issued.expiresAt
    });

    res.json({
      admin: sanitizeAdmin(matchedAdmin, true),
      token: issued.token
    });
  });

  app.post('/api/admins/setup-phone', (req: Request, res: Response) => {
    ensureDefaultAdmins();
    const { adminId, phone } = req.body || {};
    const targetIdx = dbData.admins.findIndex((a) => a.id === String(adminId || '').trim());
    if (targetIdx === -1) {
      res.status(404).json({ error: 'Administrador no encontrado.' });
      return;
    }

    const target = dbData.admins[targetIdx];
    if (cleanPhoneDigits(target.phone).length >= 8) {
      res.status(403).json({
        error: `${target.name} ya tiene un teléfono registrado. Inicia sesión ingresando su número.`
      });
      return;
    }

    const cleanInput = String(phone || '').trim();
    const digits = cleanPhoneDigits(cleanInput);
    if (digits.length < 8) {
      res.status(400).json({ error: 'Ingresa un número de teléfono válido de al menos 8 dígitos.' });
      return;
    }

    const duplicate = dbData.admins.find(
      (a) => a.id !== target.id && cleanPhoneDigits(a.phone) === digits
    );
    if (duplicate) {
      res.status(409).json({
        error: `Ese número ya pertenece a ${duplicate.name}. Usa un número distinto.`
      });
      return;
    }

    const nowIso = new Date().toISOString();
    dbData.admins[targetIdx] = {
      ...target,
      phone: cleanInput,
      updatedAt: nowIso
    };
    saveDb();

    const issued = issueSignedSessionToken('admin', target.id, target.name, ADMIN_SESSION_TTL_MS);
    adminSessions.set(issued.token, {
      token: issued.token,
      adminId: target.id,
      adminName: target.name,
      expiresAt: issued.expiresAt
    });

    broadcastSseEvent('admins_updated', {
      admins: dbData.admins.map((a) => sanitizeAdmin(a, false))
    });

    res.json({
      admin: sanitizeAdmin(dbData.admins[targetIdx], true),
      token: issued.token
    });
  });

  app.put('/api/admins/me/phone', (req: Request, res: Response) => {
    const session = getAdminSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Debes iniciar sesión como Administrador para cambiar tu teléfono.' });
      return;
    }
    const cleanInput = String((req.body || {}).phone || '').trim();
    const digits = cleanPhoneDigits(cleanInput);
    if (digits.length < 8) {
      res.status(400).json({ error: 'Ingresa un número de teléfono válido de al menos 8 dígitos.' });
      return;
    }

    const idx = dbData.admins.findIndex((a) => a.id === session.adminId);
    if (idx === -1) {
      res.status(404).json({ error: 'Administrador no encontrado.' });
      return;
    }

    const duplicate = dbData.admins.find(
      (a) => a.id !== session.adminId && cleanPhoneDigits(a.phone) === digits
    );
    if (duplicate) {
      res.status(409).json({
        error: `Ese número ya pertenece a ${duplicate.name}. Cada administrador debe usar un teléfono distinto.`
      });
      return;
    }

    dbData.admins[idx] = {
      ...dbData.admins[idx],
      phone: cleanInput,
      updatedAt: new Date().toISOString()
    };
    saveDb();

    broadcastSseEvent('admins_updated', {
      admins: dbData.admins.map((a) => sanitizeAdmin(a, false))
    });

    res.json({ admin: sanitizeAdmin(dbData.admins[idx], true) });
  });

  app.post('/api/admins/logout', (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        adminSessions.delete(token);
        revokedSessionTokens.add(token);
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/tasks/:id/admin-contact', (req: Request, res: Response) => {
    const { id } = req.params;
    const normReqId = normalizeServerTaskId(id);
    const task = dbData.tasks.find(
      (t) => t.id === id || normalizeServerTaskId(t.id) === normReqId || t.id.replace(/^task-/, '') === id.replace(/^task-/, '')
    );
    if (!task) {
      res.status(404).json({ error: 'Orden no encontrada.' });
      return;
    }
    const adminSession = getAdminSessionFromReq(req);
    const coordSession = getCoordinatorSessionFromReq(req);
    const techIdQuery = String(req.query.techId || '').trim();
    const isTechAssigned = Boolean(
      techIdQuery &&
      ((Array.isArray(task.assignedToIds) && task.assignedToIds.includes(techIdQuery)) ||
        (task.assignedTo && String(task.assignedTo).split(',').map((s) => s.trim()).includes(techIdQuery)))
    );
    if (!adminSession && !coordSession && !isTechAssigned) {
      res.status(403).json({ error: 'No autorizado para consultar el contacto de esta orden.' });
      return;
    }
    const ownerAdmin = resolveTaskOwnerAdmin(task);
    if (!ownerAdmin) {
      res.json({ adminId: '', adminName: '', phone: '' });
      return;
    }
    res.json({
      adminId: ownerAdmin.id,
      adminName: ownerAdmin.name,
      phone: ownerAdmin.phone || ''
    });
  });

  // Coordinators Directory & Auth API
  app.get('/api/coordinators', (req: Request, res: Response) => {
    const adminSession = getAdminSessionFromReq(req);
    const coordSession = getCoordinatorSessionFromReq(req);
    const allCoords = dbData.coordinators || [];
    if (adminSession) {
      res.json(
        allCoords
          .filter((c) => !c.adminId || c.adminId === adminSession.adminId)
          .map((c) => sanitizeCoordinator(c, true))
      );
      return;
    }
    if (coordSession) {
      res.json(allCoords.map((c) => sanitizeCoordinator(c, c.id === coordSession.coordinatorId)));
      return;
    }
    res.json(allCoords.map((c) => sanitizeCoordinator(c, false)));
  });

  app.get('/api/coordinators/me', (req: Request, res: Response) => {
    const session = getCoordinatorSessionFromReq(req);
    if (!session) {
      res.status(401).json({ error: 'Sesión de coordinador no válida o expirada.' });
      return;
    }
    const coord = dbData.coordinators.find((c) => c.id === session.coordinatorId);
    if (!coord || coord.status === 'inactivo') {
      res.status(401).json({ error: 'El coordinador ya no está activo.' });
      return;
    }
    res.json({ coordinator: sanitizeCoordinator(coord, true) });
  });

  app.post('/api/coordinators/login-phone', (req: Request, res: Response) => {
    const { phone } = req.body || {};
    const digitsQuery = cleanPhoneDigits(phone);

    if (digitsQuery.length < 8) {
      res.status(400).json({ error: 'Ingresa un número de teléfono válido (al menos 8 dígitos).' });
      return;
    }

    const matchedCoord = (dbData.coordinators || []).find(
      (c) => cleanPhoneDigits(c.phone) === digitsQuery
    );

    if (!matchedCoord) {
      res.status(401).json({ error: 'No encontramos ningún coordinador registrado con ese número de teléfono.' });
      return;
    }

    if (matchedCoord.status === 'inactivo') {
      res.status(403).json({ error: 'Esta cuenta de coordinador se encuentra desactivada. Contacta al Administrador.' });
      return;
    }

    const issued = issueSignedSessionToken('coord', matchedCoord.id, matchedCoord.name, COORDINATOR_SESSION_TTL_MS);
    coordinatorSessions.set(issued.token, {
      token: issued.token,
      coordinatorId: matchedCoord.id,
      coordinatorName: matchedCoord.name,
      expiresAt: issued.expiresAt
    });

    res.json({
      coordinator: sanitizeCoordinator(matchedCoord, true),
      token: issued.token
    });
  });

  app.post('/api/coordinators/login', (req: Request, res: Response) => {
    const { identifier, password, phone } = req.body || {};
    const cleanPhone = String(phone || '').trim();
    const cleanId = String(identifier || '').trim();
    const cleanPass = String(password || '').trim();

    if (cleanPhone && !cleanId && !cleanPass) {
      const digitsQuery = cleanPhoneDigits(cleanPhone);
      if (digitsQuery.length < 8) {
        res.status(400).json({ error: 'Ingresa un número de teléfono válido (al menos 8 dígitos).' });
        return;
      }
      const phoneCoord = (dbData.coordinators || []).find(
        (c) => cleanPhoneDigits(c.phone) === digitsQuery
      );
      if (!phoneCoord) {
        res.status(401).json({ error: 'No encontramos ningún coordinador registrado con ese número de teléfono.' });
        return;
      }
      if (phoneCoord.status === 'inactivo') {
        res.status(403).json({ error: 'Esta cuenta de coordinador se encuentra desactivada. Contacta al Administrador.' });
        return;
      }
      const issued = issueSignedSessionToken('coord', phoneCoord.id, phoneCoord.name, COORDINATOR_SESSION_TTL_MS);
      coordinatorSessions.set(issued.token, {
        token: issued.token,
        coordinatorId: phoneCoord.id,
        coordinatorName: phoneCoord.name,
        expiresAt: issued.expiresAt
      });
      res.json({
        coordinator: sanitizeCoordinator(phoneCoord, true),
        token: issued.token
      });
      return;
    }

    if (!cleanId || !cleanPass) {
      res.status(400).json({ error: 'Ingresa tu usuario y contraseña, o entra directo con tu número en "Por Teléfono".' });
      return;
    }

    const normQuery = normalizeLookupText(cleanId);
    const digitsQuery = cleanPhoneDigits(cleanId);

    const matchedCoord = (dbData.coordinators || []).find((c) => {
      if (normalizeLookupText(c.username) === normQuery) return true;
      if (normalizeLookupText(c.name) === normQuery) return true;
      if (c.id.toLowerCase() === cleanId.toLowerCase()) return true;
      if (digitsQuery.length >= 8 && cleanPhoneDigits(c.phone) === digitsQuery) return true;
      return false;
    });

    if (!matchedCoord) {
      res.status(401).json({ error: 'Usuario de coordinador no encontrado. Verifica tus datos.' });
      return;
    }

    if (matchedCoord.status === 'inactivo') {
      res.status(403).json({ error: 'Esta cuenta de coordinador se encuentra desactivada. Contacta al Administrador.' });
      return;
    }

    if (!matchedCoord.passwordHash) {
      res.status(401).json({ error: `${matchedCoord.name} entra con su número de teléfono. Cambia a la pestaña "Por Teléfono" para ingresar.` });
      return;
    }

    if (!verifyCoordinatorPassword(cleanPass, matchedCoord.passwordHash)) {
      res.status(401).json({ error: `Contraseña incorrecta para ${matchedCoord.name}.` });
      return;
    }

    const issued = issueSignedSessionToken('coord', matchedCoord.id, matchedCoord.name, COORDINATOR_SESSION_TTL_MS);
    coordinatorSessions.set(issued.token, {
      token: issued.token,
      coordinatorId: matchedCoord.id,
      coordinatorName: matchedCoord.name,
      expiresAt: issued.expiresAt
    });

    res.json({
      coordinator: sanitizeCoordinator(matchedCoord, true),
      token: issued.token
    });
  });

  app.post('/api/coordinators/logout', (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        coordinatorSessions.delete(token);
        revokedSessionTokens.add(token);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/coordinators', (req: Request, res: Response) => {
    if (getCoordinatorSessionFromReq(req)) {
      res.status(403).json({ error: 'Solo el Administrador puede registrar o modificar coordinadores.' });
      return;
    }
    const adminSession = getAdminSessionFromReq(req);
    if (!adminSession) {
      res.status(401).json({ error: 'Debes iniciar sesión como Administrador (Donato o Juan) para gestionar coordinadores.' });
      return;
    }
    const payload = req.body || {};
    const name = String(payload.name || '').trim();
    const rawUsername = String(payload.username || '').trim().toLowerCase().replace(/\s+/g, '');
    const rawPassword = typeof payload.password === 'string' ? payload.password.trim() : '';
    const hasPhoneField = payload.phone !== undefined;
    const rawPhone = hasPhoneField ? String(payload.phone || '').trim() : '';

    if (!name) {
      res.status(400).json({ error: 'El nombre completo del coordinador es obligatorio.' });
      return;
    }

    const derivedUsername =
      rawUsername ||
      normalizeLookupText(name)
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '');

    if (!derivedUsername || derivedUsername.length < 2) {
      res.status(400).json({ error: 'Ingresa un usuario válido para el coordinador.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const coordId = payload.id ? String(payload.id).trim() : '';
    const existingIdx = coordId ? dbData.coordinators.findIndex((c) => c.id === coordId) : -1;

    const duplicateUser = dbData.coordinators.find(
      (c) => normalizeLookupText(c.username) === normalizeLookupText(derivedUsername) && c.id !== coordId
    );
    if (duplicateUser) {
      res.status(409).json({ error: `El usuario "${derivedUsername}" ya está en uso por otro coordinador.` });
      return;
    }

    if (hasPhoneField && rawPhone.length > 0 && cleanPhoneDigits(rawPhone).length < 8) {
      res.status(400).json({ error: 'El número de teléfono debe tener al menos 8 dígitos.' });
      return;
    }

    const effectivePhoneDigits = hasPhoneField
      ? cleanPhoneDigits(rawPhone)
      : existingIdx !== -1
      ? cleanPhoneDigits(dbData.coordinators[existingIdx].phone)
      : '';

    if (effectivePhoneDigits.length >= 8) {
      const duplicatePhone = dbData.coordinators.find(
        (c) => cleanPhoneDigits(c.phone) === effectivePhoneDigits && c.id !== coordId
      );
      if (duplicatePhone) {
        res.status(409).json({
          error: `Ese número de teléfono ya está registrado para el coordinador ${duplicatePhone.name}.`
        });
        return;
      }
    }

    if (rawPassword && rawPassword.length < 4) {
      res.status(400).json({ error: 'Si ingresas una contraseña, debe tener al menos 4 caracteres.' });
      return;
    }

    if (existingIdx === -1) {
      if (effectivePhoneDigits.length < 8 && rawPassword.length < 4) {
        res.status(400).json({
          error: 'Ingresa un número de teléfono (mínimo 8 dígitos) o una contraseña (mínimo 4 caracteres) para que el coordinador pueda ingresar.'
        });
        return;
      }
      const newCoord: StoredCoordinator = {
        id: coordId || `coord-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex')}`,
        name,
        username: derivedUsername,
        passwordHash: rawPassword ? hashCoordinatorPassword(rawPassword) : '',
        specialty: String(payload.specialty || 'Coordinación de Taller').trim(),
        phone: rawPhone,
        status: payload.status === 'inactivo' ? 'inactivo' : 'activo',
        avatarColor: String(payload.avatarColor || '#0ea5e9'),
        ...(payload.avatarUrl ? { avatarUrl: String(payload.avatarUrl) } : {}),
        adminId: adminSession.adminId,
        adminName: adminSession.adminName,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      dbData.coordinators.push(newCoord);
      saveDb();
      const publicSanitizedList = dbData.coordinators.map((c) => sanitizeCoordinator(c, false));
      const adminSanitizedList = dbData.coordinators
        .filter((c) => !c.adminId || c.adminId === adminSession.adminId)
        .map((c) => sanitizeCoordinator(c, true));
      broadcastSseEvent('coordinators_updated', { coordinators: publicSanitizedList });
      res.status(201).json({
        coordinator: sanitizeCoordinator(newCoord, true),
        coordinators: adminSanitizedList
      });
      return;
    }

    const existing = dbData.coordinators[existingIdx];
    if (existing.adminId && existing.adminId !== adminSession.adminId) {
      res.status(403).json({ error: 'No tienes permiso para modificar coordinadores de otro administrador.' });
      return;
    }

    const nextPasswordHash = rawPassword ? hashCoordinatorPassword(rawPassword) : existing.passwordHash;
    if (effectivePhoneDigits.length < 8 && !nextPasswordHash) {
      res.status(400).json({
        error: 'El coordinador debe conservar un número de teléfono válido (mínimo 8 dígitos) o una contraseña configurada.'
      });
      return;
    }

    const updatedCoord: StoredCoordinator = {
      ...existing,
      name,
      username: derivedUsername,
      passwordHash: nextPasswordHash,
      specialty: payload.specialty !== undefined ? String(payload.specialty).trim() : existing.specialty,
      phone: hasPhoneField ? rawPhone : existing.phone,
      status: payload.status === 'inactivo' ? 'inactivo' : 'activo',
      avatarColor: payload.avatarColor || existing.avatarColor,
      adminId: existing.adminId || adminSession.adminId,
      adminName: existing.adminName || adminSession.adminName,
      updatedAt: nowIso
    };
    if (payload.avatarUrl === '' || payload.avatarUrl === null) {
      delete updatedCoord.avatarUrl;
    } else if (payload.avatarUrl) {
      updatedCoord.avatarUrl = String(payload.avatarUrl);
    }

    dbData.coordinators[existingIdx] = updatedCoord;

    // Update cached coordinatorName on technicians belonging to this coordinator
    let techsUpdated = false;
    dbData.technicians = dbData.technicians.map((t) => {
      if (t.coordinatorId === updatedCoord.id) {
        if (t.coordinatorName !== updatedCoord.name || t.adminId !== updatedCoord.adminId) {
          techsUpdated = true;
          return {
            ...t,
            coordinatorName: updatedCoord.name,
            adminId: updatedCoord.adminId,
            adminName: updatedCoord.adminName
          };
        }
      }
      return t;
    });

    if (updatedCoord.status === 'inactivo') {
      coordInvalidatedBefore.set(updatedCoord.id, Date.now());
      for (const [tok, sess] of coordinatorSessions.entries()) {
        if (sess.coordinatorId === updatedCoord.id) {
          coordinatorSessions.delete(tok);
          revokedSessionTokens.add(tok);
        }
      }
    }

    saveDb();
    const publicSanitizedList = dbData.coordinators.map((c) => sanitizeCoordinator(c, false));
    const adminSanitizedList = dbData.coordinators
      .filter((c) => !c.adminId || c.adminId === adminSession.adminId)
      .map((c) => sanitizeCoordinator(c, true));
    broadcastSseEvent('coordinators_updated', { coordinators: publicSanitizedList });
    if (techsUpdated) {
      broadcastSseEvent('technicians_updated', { technicians: dbData.technicians });
    }
    res.json({
      coordinator: sanitizeCoordinator(updatedCoord, true),
      coordinators: adminSanitizedList
    });
  });

  app.delete('/api/coordinators/:id', (req: Request, res: Response) => {
    if (getCoordinatorSessionFromReq(req)) {
      res.status(403).json({ error: 'Solo el Administrador puede eliminar coordinadores.' });
      return;
    }
    const adminSession = getAdminSessionFromReq(req);
    if (!adminSession) {
      res.status(401).json({ error: 'Debes iniciar sesión como Administrador para eliminar coordinadores.' });
      return;
    }
    const { id } = req.params;
    const idx = dbData.coordinators.findIndex((c) => c.id === id);
    if (idx !== -1) {
      const targetCoord = dbData.coordinators[idx];
      if (targetCoord.adminId && targetCoord.adminId !== adminSession.adminId) {
        res.status(403).json({ error: 'No tienes permiso para eliminar coordinadores de otro administrador.' });
        return;
      }
      dbData.coordinators.splice(idx, 1);
      coordInvalidatedBefore.set(id, Date.now());
      for (const [tok, sess] of coordinatorSessions.entries()) {
        if (sess.coordinatorId === id) {
          coordinatorSessions.delete(tok);
          revokedSessionTokens.add(tok);
        }
      }
      let techsUpdated = false;
      dbData.technicians = dbData.technicians.map((t) => {
        if (t.coordinatorId === id) {
          techsUpdated = true;
          const next = { ...t };
          delete next.coordinatorId;
          delete next.coordinatorName;
          return next;
        }
        return t;
      });
      saveDb();
      if (techsUpdated) {
        broadcastSseEvent('technicians_updated', { technicians: dbData.technicians });
      }
    }
    const publicSanitizedList = dbData.coordinators.map((c) => sanitizeCoordinator(c, false));
    const adminSanitizedList = dbData.coordinators
      .filter((c) => !c.adminId || c.adminId === adminSession.adminId)
      .map((c) => sanitizeCoordinator(c, true));
    broadcastSseEvent('coordinators_updated', { coordinators: publicSanitizedList });
    res.json({ message: 'Coordinador eliminado exitosamente', id, coordinators: adminSanitizedList });
  });

  // Parts / Repuestos Catalog API
  app.get('/api/parts', (req: Request, res: Response) => {
    res.json(dbData.parts || []);
  });

  app.post('/api/parts', (req: Request, res: Response) => {
    const partData = req.body;
    if (!partData.name || !partData.code) {
      res.status(400).json({ error: 'La clave de producto y el nombre son obligatorios' });
      return;
    }

    const now = new Date().toISOString();
    let updatedPart: Part;

    if (partData.id) {
      const idx = dbData.parts.findIndex((p) => p.id === partData.id);
      if (idx !== -1) {
        updatedPart = {
          ...dbData.parts[idx],
          ...partData,
          updatedAt: now
        };
        dbData.parts[idx] = updatedPart;
      } else {
        updatedPart = {
          id: partData.id,
          code: String(partData.code).trim().toUpperCase(),
          name: String(partData.name).trim(),
          category: partData.category || 'General',
          stock: Number(partData.stock !== undefined ? partData.stock : 0),
          unit: partData.unit || 'pza',
          ...(partData.price !== undefined && partData.price !== null ? { price: Number(partData.price) } : {}),
          ...(partData.priceUpdatedAt ? { priceUpdatedAt: String(partData.priceUpdatedAt) } : {}),
          description: partData.description || '',
          isDuplicateCode: Boolean(partData.isDuplicateCode),
          primaryPartCode: partData.isDuplicateCode ? String(partData.primaryPartCode || '').trim().toUpperCase() : '',
          primaryPartId: partData.isDuplicateCode ? String(partData.primaryPartId || '').trim() : '',
          ...(partData.lastStockAddedAt ? { lastStockAddedAt: String(partData.lastStockAddedAt) } : {}),
          ...(partData.lastStockAddedQty !== undefined ? { lastStockAddedQty: Number(partData.lastStockAddedQty) } : {}),
          stockHistory: Array.isArray(partData.stockHistory) ? partData.stockHistory.slice(0, 60) : [],
          createdAt: partData.createdAt || now,
          updatedAt: now
        };
        dbData.parts.push(updatedPart);
      }
    } else {
      updatedPart = {
        id: `part-${Date.now().toString().slice(-6)}`,
        code: String(partData.code).trim().toUpperCase(),
        name: String(partData.name).trim(),
        category: partData.category || 'General',
        stock: Number(partData.stock !== undefined ? partData.stock : 0),
        unit: partData.unit || 'pza',
        ...(partData.price !== undefined && partData.price !== null ? { price: Number(partData.price) } : {}),
        ...(partData.priceUpdatedAt ? { priceUpdatedAt: String(partData.priceUpdatedAt) } : {}),
        description: partData.description || '',
        isDuplicateCode: Boolean(partData.isDuplicateCode),
        primaryPartCode: partData.isDuplicateCode ? String(partData.primaryPartCode || '').trim().toUpperCase() : '',
        primaryPartId: partData.isDuplicateCode ? String(partData.primaryPartId || '').trim() : '',
        ...(partData.lastStockAddedAt ? { lastStockAddedAt: String(partData.lastStockAddedAt) } : {}),
        ...(partData.lastStockAddedQty !== undefined ? { lastStockAddedQty: Number(partData.lastStockAddedQty) } : {}),
        stockHistory: Array.isArray(partData.stockHistory) ? partData.stockHistory.slice(0, 60) : [],
        createdAt: partData.createdAt || now,
        updatedAt: now
      };
      dbData.parts.push(updatedPart);
    }

    saveDb();
    broadcastSseEvent('parts_updated', { parts: dbData.parts, part: updatedPart });
    res.json(updatedPart);
  });

  app.delete('/api/parts/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const targetId = decodeURIComponent(id).trim();
    const found = dbData.parts.find(
      (p) => p.id === id || p.id === targetId || (p.code && p.code.toUpperCase() === targetId.toUpperCase())
    );
    const deletedCode = found ? found.code : '';
    const initialCount = dbData.parts.length;
    dbData.parts = dbData.parts.filter(
      (p) => p.id !== id && p.id !== targetId && (found ? p.code.toUpperCase() !== found.code.toUpperCase() : true)
    );
    if (dbData.parts.length !== initialCount) {
      saveDb();
    }
    broadcastSseEvent('parts_updated', { parts: dbData.parts, deletedId: id, deletedCode });
    res.json({ message: 'Pieza eliminada exitosamente', id, deletedCode });
  });

  app.post('/api/parts/reset-all-stock', (req: Request, res: Response) => {
    const now = new Date().toISOString();
    dbData.parts = dbData.parts.map((p) => ({
      ...p,
      stock: 0,
      updatedAt: now
    }));
    saveDb();
    broadcastSseEvent('parts_updated', { parts: dbData.parts });
    res.json({ message: 'Stock de todas las piezas reiniciado a 0 exitosamente', count: dbData.parts.length });
  });


  // Register / update used parts on a specific work order (task)
  app.put('/api/tasks/:id/used-parts', (req: Request, res: Response) => {
    const { id } = req.params;
    const { usedParts, authorName } = req.body;

    const normReqId = normalizeServerTaskId(id);
    const taskIndex = dbData.tasks.findIndex(
      (t) => t.id === id || normalizeServerTaskId(t.id) === normReqId || t.id.replace(/^task-/, '') === id.replace(/^task-/, '')
    );
    if (taskIndex === -1) {
      res.status(404).json({ error: 'Tarea no encontrada' });
      return;
    }

    const coordSession = getCoordinatorSessionFromReq(req);
    const adminSession = coordSession ? null : getAdminSessionFromReq(req);
    const currentTask = dbData.tasks[taskIndex];
    if (coordSession && !isTaskOwnedByCoordinator(currentTask, coordSession.coordinatorId)) {
      res.status(403).json({
        error: 'No tienes permiso para modificar piezas en órdenes de otro coordinador.'
      });
      return;
    }
    if (
      adminSession &&
      (currentTask.adminId || currentTask.coordinatorId || (currentTask.assignedToIds || []).length > 0) &&
      !isTaskOwnedByAdmin(currentTask, adminSession.adminId)
    ) {
      res.status(403).json({
        error: 'No tienes permiso para modificar piezas en órdenes de otro administrador.'
      });
      return;
    }
    if (isServerTaskClosed(currentTask)) {
      res.status(403).json({
        error: 'Esta orden de trabajo ya fue cerrada. Nadie puede agregar, quitar o modificar piezas.'
      });
      return;
    }
    const partsList: UsedPart[] = Array.isArray(usedParts) ? usedParts : [];
    const previousParts: UsedPart[] = Array.isArray(currentTask.usedParts) ? currentTask.usedParts : [];

    // Calculate delta for each part between previously assigned parts and newly assigned parts:
    // delta > 0 means the technician took more parts from general stock (subtract from stock)
    // delta < 0 means parts were removed from this order (add back to stock)
    const deltas = new Map<string, { code: string; partId?: string; delta: number }>();

    for (const p of previousParts) {
      if (p.source === 'external') continue;
      const code = (p.code || '').trim().toUpperCase();
      if (code) {
        const existing = deltas.get(code);
        if (existing) {
          existing.delta -= Number(p.quantity || 0);
        } else {
          deltas.set(code, { code, partId: p.partId, delta: -Number(p.quantity || 0) });
        }
      }
    }

    for (const p of partsList) {
      if (p.source === 'external') continue;
      const code = (p.code || '').trim().toUpperCase();
      if (code) {
        const existing = deltas.get(code);
        if (existing) {
          existing.delta += Number(p.quantity || 0);
        } else {
          deltas.set(code, { code, partId: p.partId, delta: Number(p.quantity || 0) });
        }
      }
    }

    const stockAlerts: string[] = [];
    let partsModified = false;

    deltas.forEach((item) => {
      if (item.delta === 0) return;
      const partIdx = dbData.parts.findIndex(
        (p) => (item.partId && p.id === item.partId) || (p.code && p.code.trim().toUpperCase() === item.code)
      );

      if (partIdx !== -1) {
        const catPart = dbData.parts[partIdx];
        const oldStock = Number(catPart.stock !== undefined ? catPart.stock : 0);
        // Deduct delta from general stock:
        const newStock = Math.max(0, oldStock - item.delta);
        catPart.stock = newStock;
        catPart.updatedAt = new Date().toISOString();
        partsModified = true;

        if (newStock === 0 && oldStock > 0) {
          stockAlerts.push(`¡La pieza [${catPart.code}] "${catPart.name}" ha llegado a 0 existencias en almacén!`);
        }
      }
    });

    if (partsModified) {
      saveDb();
      broadcastSseEvent('parts_updated', { parts: dbData.parts });
    }

    // Format readable materialsUsed summary string
    let summary = '';
    if (partsList.length > 0) {
      summary = partsList
        .map((p) => {
          if (p.source === 'external') {
            const wh = p.warehouseName ? `Otra Bodega: ${p.warehouseName}` : 'Otra Bodega';
            const codeTag = p.code && p.code !== 'EXT' ? `[${p.code}] ` : '';
            return `[${wh}] ${codeTag}${p.name} (x${p.quantity} ${p.unit || 'pza'})`;
          }
          return `[${p.code}] ${p.name} (x${p.quantity} ${p.unit || 'pza'})`;
        })
        .join(', ');
    }

    const updatedTask: Task = {
      ...currentTask,
      usedParts: partsList,
      materialsUsed: summary || currentTask.materialsUsed || '',
      updatedAt: new Date().toISOString()
    };

    // Add log entry detailing parts updated and if any reached 0
    const logUser = authorName || 'Técnico';
    const internalList = partsList.filter((p) => p.source !== 'external');
    const externalList = partsList.filter((p) => p.source === 'external');
    const logSegments: string[] = [];
    if (internalList.length > 0) {
      logSegments.push(
        `Bodega interna (${internalList.length}): ${internalList
          .map((p) => `[${p.code}] ${p.name} x${p.quantity}`)
          .join('; ')}`
      );
    }
    if (externalList.length > 0) {
      logSegments.push(
        `Otras piezas / otra bodega (${externalList.length}): ${externalList
          .map((p) => `${p.name} x${p.quantity}${p.warehouseName ? ` (${p.warehouseName})` : ''}`)
          .join('; ')}`
      );
    }
    let logMessage =
      logSegments.length > 0
        ? `Piezas registradas — ${logSegments.join(' | ')}`
        : 'Se actualizaron las piezas registradas en la orden de trabajo.';

    if (stockAlerts.length > 0) {
      logMessage += ` | ⚠️ ALERTA: ${stockAlerts.join(' - ')}`;
    }

    updatedTask.logs.push({
      id: `log-${Date.now()}`,
      taskId: id,
      author: logUser,
      message: logMessage,
      timestamp: new Date().toISOString()
    });

    dbData.tasks[taskIndex] = updatedTask;
    saveDb();

    broadcastSseEvent('task_updated', {
      task: updatedTask,
      previousStatus: currentTask.status,
      actionUser: logUser
    });

    res.json({ task: updatedTask, parts: dbData.parts, stockAlerts });
  });

  // Broadcast Alert message for TV
  app.post('/api/broadcast', (req: Request, res: Response) => {
    const { message, type, durationSeconds } = req.body;
    const dur = durationSeconds !== undefined ? Number(durationSeconds) : 300;
    const alertMsg: BroadcastMessage = {
      id: `bc-${Date.now()}`,
      message: message || 'Anuncio importante',
      type: type || 'urgent',
      createdAt: new Date().toISOString(),
      durationSeconds: dur
    };

    dbData.broadcasts.unshift(alertMsg);
    // keep max 20
    if (dbData.broadcasts.length > 20) dbData.broadcasts.pop();
    saveDb();

    broadcastSseEvent('tv_broadcast', alertMsg);

    res.status(201).json(alertMsg);
  });

  // Clear all active TV broadcasts
  app.delete('/api/broadcast/active', (req: Request, res: Response) => {
    dbData.broadcasts = [];
    saveDb();
    broadcastSseEvent('tv_broadcast_cleared', {});
    res.json({ message: 'Todos los anuncios fueron retirados de las pantallas TV' });
  });

  app.delete('/api/broadcast/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    dbData.broadcasts = dbData.broadcasts.filter((b) => b.id !== id);
    saveDb();
    broadcastSseEvent('tv_broadcast_cleared', { id });
    res.json({ message: 'Anuncio eliminado', id });
  });

  // Full backup snapshot sync endpoint to keep data_db.json 100% in sync with Firestore
  app.post('/api/sync-backup', (req: Request, res: Response) => {
    try {
      const { tasks, technicians, parts, coordinators, deletedTaskIds, deletedTechIds } = req.body || {};

      if (Array.isArray(deletedTaskIds)) {
        const mergedDeleted = new Set<string>([...dbData.deletedTaskIds]);
        for (const dId of deletedTaskIds) {
          if (dId) {
            mergedDeleted.add(dId);
            const norm = normalizeServerTaskId(dId);
            if (norm) mergedDeleted.add(norm);
          }
        }
        dbData.deletedTaskIds = Array.from(mergedDeleted);
      }

      if (Array.isArray(deletedTechIds)) {
        const mergedDeletedTechs = new Set<string>([...(dbData.deletedTechIds || [])]);
        for (const tid of deletedTechIds) {
          if (tid) mergedDeletedTechs.add(String(tid));
        }
        dbData.deletedTechIds = Array.from(mergedDeletedTechs);
      }

      const isServerDeleted = (tid?: string) => {
        if (!tid) return false;
        const norm = normalizeServerTaskId(tid);
        return dbData.deletedTaskIds.some((d) => d === tid || normalizeServerTaskId(d) === norm);
      };

      const deletedTechSet = new Set<string>(dbData.deletedTechIds || []);

      if (Array.isArray(tasks)) {
        const taskMap = new Map<string, Task>();
        for (const t of dbData.tasks) {
          if (t?.id && !isServerDeleted(t.id)) {
            taskMap.set(normalizeServerTaskId(t.id), t);
          }
        }
        for (const incoming of tasks) {
          if (!incoming?.id || isServerDeleted(incoming.id)) continue;
          const canId = normalizeServerTaskId(incoming.id);
          const existing = taskMap.get(canId);
          if (!existing) {
            taskMap.set(canId, { ...incoming, id: canId });
          } else if (isServerTaskClosed(existing)) {
            taskMap.set(canId, existing);
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const incomingTime = new Date(incoming.updatedAt || incoming.createdAt || 0).getTime();
            const mergedLogsMap = new Map<string, ActivityLog>();
            [...(existing.logs || []), ...(incoming.logs || [])].forEach((l) => {
              if (l && l.id) mergedLogsMap.set(l.id, l);
            });
            const mergedLogs = Array.from(mergedLogsMap.values()).sort(
              (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
            );
            taskMap.set(canId, {
              ...(incomingTime >= existingTime ? existing : incoming),
              ...(incomingTime >= existingTime ? incoming : existing),
              id: existing.id || canId,
              logs: mergedLogs
            });
          }
        }
        dbData.tasks = Array.from(taskMap.values());
      }

      if (Array.isArray(technicians) && technicians.length > 0) {
        const techMap = new Map<string, Technician>();
        for (const t of dbData.technicians) {
          if (t?.id && !deletedTechSet.has(t.id)) techMap.set(t.id, t);
        }
        for (const incoming of technicians) {
          if (!incoming?.id || deletedTechSet.has(incoming.id)) continue;
          const existing = techMap.get(incoming.id);
          techMap.set(incoming.id, existing ? { ...incoming, ...existing, ...incoming, adminId: existing.adminId || incoming.adminId, adminName: existing.adminName || incoming.adminName, coordinatorId: incoming.coordinatorId !== undefined ? incoming.coordinatorId : existing.coordinatorId, coordinatorName: incoming.coordinatorName !== undefined ? incoming.coordinatorName : existing.coordinatorName } : incoming);
        }
        dbData.technicians = Array.from(techMap.values());
      }

      if (Array.isArray(coordinators) && coordinators.length > 0) {
        const coordMap = new Map<string, StoredCoordinator>();
        for (const c of dbData.coordinators) {
          if (c?.id) coordMap.set(c.id, c);
        }
        for (const incoming of coordinators) {
          if (!incoming?.id) continue;
          const existing = coordMap.get(incoming.id);
          if (!existing) {
            coordMap.set(incoming.id, {
              id: String(incoming.id),
              name: String(incoming.name || 'Coordinador'),
              username: String(incoming.username || normalizeLookupText(incoming.name || 'coord')),
              passwordHash: '',
              specialty: incoming.specialty || 'Coordinación de Taller',
              phone: String(incoming.phone || ''),
              status: incoming.status === 'inactivo' ? 'inactivo' : 'activo',
              avatarColor: String(incoming.avatarColor || '#0ea5e9'),
              ...(incoming.avatarUrl ? { avatarUrl: String(incoming.avatarUrl) } : {}),
              ...(incoming.adminId ? { adminId: String(incoming.adminId) } : {}),
              ...(incoming.adminName ? { adminName: String(incoming.adminName) } : {}),
              createdAt: String(incoming.createdAt || new Date().toISOString()),
              updatedAt: String(incoming.updatedAt || new Date().toISOString())
            });
          }
        }
        dbData.coordinators = Array.from(coordMap.values());
      }

      if (Array.isArray(parts)) {
        const partMap = new Map<string, Part>();
        for (const p of dbData.parts) {
          if (p?.id) partMap.set(p.id, p);
        }
        for (const incoming of parts) {
          if (!incoming?.id) continue;
          const existing = partMap.get(incoming.id);
          if (!existing) {
            partMap.set(incoming.id, incoming);
          } else {
            const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const incomingTime = new Date(incoming.updatedAt || incoming.createdAt || 0).getTime();
            partMap.set(incoming.id, incomingTime >= existingTime ? incoming : existing);
          }
        }
        dbData.parts = Array.from(partMap.values());
      }

      saveDb();
      res.json({
        ok: true,
        tasksCount: dbData.tasks.length,
        techniciansCount: dbData.technicians.length,
        coordinatorsCount: dbData.coordinators.length,
        partsCount: dbData.parts.length
      });
    } catch (err) {
      console.error('Error in /api/sync-backup:', err);
      res.status(500).json({ error: 'No se pudo respaldar en data_db.json' });
    }
  });

  // =========================================================================
  // SERVER-SIDE AUTOMATIC WHATSAPP DELIVERY (Meta Cloud API or Twilio API)
  // =========================================================================
  const getServerWhatsAppProvider = (): 'meta' | 'twilio' | null => {
    if (process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
      return 'meta';
    }
    if (
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_WHATSAPP_FROM
    ) {
      return 'twilio';
    }
    return null;
  };

  const cleanServerPhone = (raw?: string): string => {
    if (!raw) return '';
    let digits = String(raw).replace(/\D/g, '');
    if (digits.length === 8) digits = `503${digits}`;
    return digits;
  };

  const dispatchServerWhatsApp = async (
    rawPhone: string,
    rawMessage: string
  ): Promise<{ sent: boolean; configured: boolean; provider?: 'meta' | 'twilio'; error?: string }> => {
    const provider = getServerWhatsAppProvider();
    if (!provider) {
      return { sent: false, configured: false };
    }

    const phone = cleanServerPhone(rawPhone);
    const message = String(rawMessage || '').trim().slice(0, 4000);
    if (!phone || phone.length < 8 || !message) {
      return { sent: false, configured: true, provider, error: 'Teléfono o mensaje inválido' };
    }

    try {
      if (provider === 'meta') {
        const token = process.env.WHATSAPP_CLOUD_TOKEN!;
        const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
        const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: phone,
            type: 'text',
            text: { preview_url: true, body: message }
          })
        });
        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          return { sent: false, configured: true, provider, error: `Meta API ${resp.status}: ${errText.slice(0, 200)}` };
        }
        return { sent: true, configured: true, provider };
      }

      // Twilio WhatsApp API
      const sid = process.env.TWILIO_ACCOUNT_SID!;
      const auth = process.env.TWILIO_AUTH_TOKEN!;
      const from = process.env.TWILIO_WHATSAPP_FROM!;
      const bodyParams = new URLSearchParams({
        From: from.startsWith('whatsapp:') ? from : `whatsapp:+${cleanServerPhone(from)}`,
        To: `whatsapp:+${phone}`,
        Body: message
      });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${auth}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: bodyParams.toString()
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return { sent: false, configured: true, provider, error: `Twilio API ${resp.status}: ${errText.slice(0, 200)}` };
      }
      return { sent: true, configured: true, provider };
    } catch (err: any) {
      return { sent: false, configured: true, provider, error: err?.message || 'Error de red' };
    }
  };

  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    const provider = getServerWhatsAppProvider();
    res.json({ configured: Boolean(provider), provider });
  });

  app.post('/api/whatsapp/send-auto', async (req: Request, res: Response) => {
    const { phone, message } = req.body || {};
    const result = await dispatchServerWhatsApp(String(phone || ''), String(message || ''));
    if (!result.configured) {
      return res.status(200).json(result);
    }
    if (!result.sent) {
      return res.status(502).json(result);
    }
    return res.json(result);
  });

  // Server-side background watcher for 24h+ paused tasks (runs silently when Meta/Twilio API credentials exist)
  const serverSentLongPauseKeys = new Set<string>();
  setInterval(async () => {
    if (!getServerWhatsAppProvider()) return;
    const thresholdMs = 24 * 3600 * 1000;
    const nowMs = Date.now();

    for (const task of dbData.tasks) {
      if (!task || task.status !== 'pausado') continue;
      const sessions = Array.isArray(task.pauseSessions) ? task.pauseSessions : [];
      const activeSession = [...sessions].reverse().find((s) => s && !s.resumedAt) || sessions[sessions.length - 1];
      const pausedAtIso = task.pausedAt || activeSession?.pausedAt || task.updatedAt;
      if (!pausedAtIso) continue;
      const pausedAtMs = new Date(pausedAtIso).getTime();
      if (isNaN(pausedAtMs) || nowMs - pausedAtMs < thresholdMs) continue;

      const sessionKey = `${task.id}::${pausedAtIso}`;
      if (serverSentLongPauseKeys.has(sessionKey)) continue;
      serverSentLongPauseKeys.add(sessionKey);

      const hoursPaused = Math.floor((nowMs - pausedAtMs) / (3600 * 1000));
      const plate = (task.licensePlate || 'N/A').toUpperCase();
      const pausedBy = (activeSession as any)?.author || (activeSession as any)?.pausedBy || task.assignedToName || 'Técnico';
      const reason = task.pauseReason || activeSession?.reason || 'Sin motivo especificado';

      const ownerAdmin = resolveTaskOwnerAdmin(task);
      const adminPhone = ownerAdmin?.phone ? cleanServerPhone(ownerAdmin.phone) : '';
      if (adminPhone && adminPhone.length >= 8) {
        const adminMsg = `⚠️ *ALERTA AUTOMÁTICA: ORDEN EN PAUSA ≥ 24H*\n\n🚗 *Vehículo / Placa*: ${plate}\n📋 *Trabajo*: ${task.title}\n⏱️ *Tiempo en pausa*: ${hoursPaused}h\n👤 *Pausada por*: ${pausedBy}\n📝 *Motivo*: ${reason}`;
        await dispatchServerWhatsApp(adminPhone, adminMsg);
      }

      const assignedIds = new Set<string>(task.assignedToIds || []);
      if (task.assignedTo && task.assignedTo !== 'unassigned') {
        task.assignedTo.split(',').map((s) => s.trim()).filter(Boolean).forEach((id) => assignedIds.add(id));
      }
      const targetTechs = dbData.technicians.filter(
        (t) => assignedIds.has(t.id) && t.phone && (!adminPhone || cleanServerPhone(t.phone) !== adminPhone)
      );
      for (const tech of targetTechs) {
        const techMsg = `⚠️ *RECORDATORIO AUTOMÁTICO: ORDEN EN PAUSA ≥ 24H*\n\n👤 *Técnico*: ${tech.name}\n🚗 *Vehículo / Placa*: ${plate}\n📋 *Trabajo*: ${task.title}\n⏱️ *Tiempo en pausa*: ${hoursPaused}h\n📝 *Motivo*: ${reason}\n\nPor favor verifica esta orden para reanudarla o reportar su avance al Administrador.`;
        await dispatchServerWhatsApp(tech.phone!, techMsg);
      }
    }
  }, 5 * 60 * 1000);

  // VITE MIDDLEWARE OR STATIC SERVE
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const indexPath = path.join(distPath, 'index.html');
      try {
        let html = fs.readFileSync(indexPath, 'utf-8');
        const pathToken = (req.path || '').replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
        const rawQueryRole = req.query.role ?? req.query.view ?? req.query.mode ?? '';
        const queryRole = String(Array.isArray(rawQueryRole) ? rawQueryRole[0] : rawQueryRole).toLowerCase();
        const isVisorReq =
          ['visor', 'viewer', 'consulta', 'visualizacion', 'lectura', 'solo-vista', 'readonly'].includes(pathToken) ||
          ['visor', 'viewer', 'consulta', 'visualizacion', 'lectura', 'solo-vista', 'readonly'].includes(queryRole);
        const isCoordReq =
          ['coordinador', 'coordinator', 'coord'].includes(pathToken) ||
          ['coordinador', 'coordinator', 'coord'].includes(queryRole);
        if (isVisorReq) {
          const bootScript = '<script>window.__INITIAL_APP_ROLE__={role:"visor",strict:true};</script>';
          html = html.replace('</head>', `${bootScript}</head>`);
        } else if (isCoordReq) {
          const bootScript = '<script>window.__INITIAL_APP_ROLE__={role:"coordinador",strict:true};</script>';
          html = html.replace('</head>', `${bootScript}</head>`);
        }
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.type('html').send(html);
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
