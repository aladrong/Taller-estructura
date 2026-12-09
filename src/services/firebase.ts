import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  collection,
  doc,
  getDocs,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  writeBatch,
  arrayUnion,
  FieldValue
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Task, Technician, Coordinator, BroadcastMessage, Part } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | null;
    email: string | null;
    emailVerified: boolean | null;
    isAnonymous: boolean | null;
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null
    }
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Initialize Firebase App
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

const firestoreDbId =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== '(default)'
    ? firebaseConfig.firestoreDatabaseId
    : undefined;

// Initialize Firestore with ignoreUndefinedProperties enabled to prevent crashes on undefined fields
let firestoreInstance;
try {
  firestoreInstance = initializeFirestore(app, { ignoreUndefinedProperties: true }, firestoreDbId);
} catch {
  firestoreInstance = firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);
}

export const db = firestoreInstance;

export const tasksCollection = collection(db, 'tasks');
export const techsCollection = collection(db, 'technicians');
export const partsCollection = collection(db, 'parts');
export const machinesCollection = collection(db, 'machines');
export const machineMaintenancesCollection = collection(db, 'machine_maintenances');
export const machineLogsCollection = collection(db, 'machine_logs');
export const systemCollection = collection(db, 'system');

/**
 * Validate Firestore connectivity on app boot using getDocFromServer
 */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'system', 'connection_health'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection check: client is offline. Please verify Firebase configuration.');
    }
    return false;
  }
}

if (typeof window !== 'undefined') {
  testFirestoreConnection().catch(() => {});
}

/**
 * Utility to strip undefined properties recursively and clamp oversized data-URI fields
 * before sending documents to Firestore (keeps documents well under Firestore's 1MB limit).
 */
export function sanitizeForFirestore<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (data instanceof FieldValue || typeof (data as any)?._methodName === 'string') {
    return data;
  }
  if (Array.isArray(data)) {
    return data
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, val] of Object.entries(data as Record<string, any>)) {
      if (val !== undefined) {
        if (
          typeof val === 'string' &&
          (key === 'customBgUrl' || key === 'avatarUrl' || key === 'photoUrl') &&
          val.length > 750000
        ) {
          console.warn(`Field "${key}" exceeds safe Firestore doc size (${val.length} chars); omitting oversized inline image.`);
          continue;
        }
        cleaned[key] = sanitizeForFirestore(val);
      }
    }
    return cleaned as T;
  }
  return data;
}

const QUOTA_PAUSED_STORAGE_KEY = 'tallertv_firestore_quota_paused_utc_day';
const TRANSIENT_WRITE_COOLDOWN_MS = 45_000;
let sessionQuotaPausedUtcDay: string | null = null;
let transientWriteCooldownUntil = 0;
let hasNotifiedQuotaPausedInSession = false;

function getCurrentUtcDay(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isQuotaExhaustedError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof error === 'object' && error !== null ? (error as any).code : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('Quota limit exceeded') ||
    msg.includes('Free daily write units') ||
    msg.includes('Quota exceeded')
  );
}

export function isTransientWriteCooldownActive(): boolean {
  return Date.now() < transientWriteCooldownUntil;
}

export function isFirestoreWritePaused(): boolean {
  if (isTransientWriteCooldownActive()) return true;
  const todayUtc = getCurrentUtcDay();
  if (sessionQuotaPausedUtcDay === todayUtc) return true;
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(QUOTA_PAUSED_STORAGE_KEY);
      if (stored === todayUtc) {
        sessionQuotaPausedUtcDay = todayUtc;
        return true;
      }
      if (stored && stored !== todayUtc) {
        localStorage.removeItem(QUOTA_PAUSED_STORAGE_KEY);
      }
    } catch {}
  }
  return false;
}

export function markFirestoreQuotaExhausted(error?: unknown): void {
  const todayUtc = getCurrentUtcDay();
  sessionQuotaPausedUtcDay = todayUtc;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(QUOTA_PAUSED_STORAGE_KEY, todayUtc);
    } catch {}
    if (!hasNotifiedQuotaPausedInSession) {
      hasNotifiedQuotaPausedInSession = true;
      window.dispatchEvent(
        new CustomEvent('tallertv-firestore-quota-paused', {
          detail: {
            utcDay: todayUtc,
            message: error instanceof Error ? error.message : String(error || 'Quota exceeded')
          }
        })
      );
    }
  }
}

export function clearFirestoreQuotaPause(): void {
  sessionQuotaPausedUtcDay = null;
  transientWriteCooldownUntil = 0;
  consecutiveWriteTimeouts = 0;
  hasNotifiedQuotaPausedInSession = false;
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(QUOTA_PAUSED_STORAGE_KEY);
    } catch {}
  }
}

export class FirestoreQuotaPausedError extends Error {
  constructor(message = 'Firestore write quota paused for today') {
    super(message);
    this.name = 'FirestoreQuotaPausedError';
  }
}

/**
 * Wraps any Firestore write operation with:
 * 1. Pre-check of daily quota pause or short transient restart cooldown.
 * 2. Bounded timeout guard: keeps Firestore reads/onSnapshot ALWAYS alive (never calls disableNetwork)
 *    and uses a short 45s in-memory cooldown on repeated timeouts so restarts recover automatically.
 */
let consecutiveWriteTimeouts = 0;

export async function executeFirestoreWrite<T>(writeOp: () => Promise<T>, timeoutMs = 8000): Promise<T> {
  if (isFirestoreWritePaused()) {
    throw new FirestoreQuotaPausedError(
      isTransientWriteCooldownActive()
        ? 'Firestore temporary cooldown active; retry queued'
        : 'Firestore write quota paused for today'
    );
  }

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new Error('FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT'));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([writeOp(), timeoutPromise]);
    if (timerId) clearTimeout(timerId);
    consecutiveWriteTimeouts = 0;
    transientWriteCooldownUntil = 0;
    return result;
  } catch (err) {
    if (timerId) clearTimeout(timerId);
    const msg = err instanceof Error ? err.message : String(err);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

    if (isQuotaExhaustedError(err)) {
      markFirestoreQuotaExhausted(err);
    } else if (msg === 'FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT' && isOnline) {
      consecutiveWriteTimeouts += 1;
      if (consecutiveWriteTimeouts >= 2) {
        // Temporary Firestore restart/network hiccup: pause cloud writes for 45s without locking out the UTC day or killing reads
        transientWriteCooldownUntil = Date.now() + TRANSIENT_WRITE_COOLDOWN_MS;
        consecutiveWriteTimeouts = 0;
      }
    }
    throw err;
  }
}

/**
 * Record deleted entity IDs permanently so they are NEVER resurrected
 */
export async function recordDeletedTaskIdInFirestore(id: string): Promise<void> {
  if (isFirestoreWritePaused()) return;
  try {
    const tombstoneRef = doc(db, 'system', 'tombstones');
    await executeFirestoreWrite(() =>
      setDoc(
        tombstoneRef,
        {
          deletedTaskIds: arrayUnion(id),
          lastDeletedAt: new Date().toISOString()
        },
        { merge: true }
      )
    );
  } catch (err) {
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      return;
    }
    console.warn('Error recording tombstone in Firestore:', err);
  }
}

export async function getDeletedTaskIdsFromFirestore(): Promise<Set<string>> {
  try {
    const tombstoneRef = doc(db, 'system', 'tombstones');
    const snap = await Promise.race([
      getDoc(tombstoneRef),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500))
    ]);
    if (snap && snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.deletedTaskIds)) {
        return new Set<string>(data.deletedTaskIds);
      }
    }
  } catch (err) {
    console.warn('Error fetching tombstones from Firestore:', err);
  }
  return new Set<string>();
}

export async function recordDeletedTechIdInFirestore(id: string): Promise<void> {
  if (!id || isFirestoreWritePaused()) return;
  try {
    const tombstoneRef = doc(db, 'system', 'tombstones');
    await executeFirestoreWrite(() =>
      setDoc(
        tombstoneRef,
        {
          deletedTechIds: arrayUnion(id),
          lastDeletedAt: new Date().toISOString()
        },
        { merge: true }
      )
    );
  } catch (err) {
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      return;
    }
    console.warn('Error recording technician tombstone in Firestore:', err);
  }
}

export async function getDeletedTechIdsFromFirestore(): Promise<Set<string>> {
  try {
    const tombstoneRef = doc(db, 'system', 'tombstones');
    const snap = await Promise.race([
      getDoc(tombstoneRef),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500))
    ]);
    if (snap && snap.exists()) {
      const data = snap.data();
      if (Array.isArray(data?.deletedTechIds)) {
        return new Set<string>(data.deletedTechIds);
      }
    }
  } catch (err) {
    console.warn('Error fetching technician tombstones from Firestore:', err);
  }
  return new Set<string>();
}

const CLOUD_SEEDED_LOCAL_KEY = 'tallertv_cloud_seeded_verified_v1';

/**
 * Read-only boot check verifying whether Firestore already has seeded data.
 * CRITICAL: Never executes automatic writes on boot/reload and never hangs if Firestore is restarting.
 */
export async function seedInitialDataIfEmpty(_initialTasks: Task[], _initialTechs: Technician[], _initialParts?: Part[]) {
  if (isFirestoreWritePaused()) return;
  if (typeof window !== 'undefined') {
    try {
      if (localStorage.getItem(CLOUD_SEEDED_LOCAL_KEY) === '1') {
        return;
      }
    } catch {}
  }

  try {
    const metaRef = doc(db, 'system', 'metadata');
    const metaSnap = await Promise.race([
      getDoc(metaRef),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))
    ]);

    if (metaSnap && metaSnap.exists() && metaSnap.data()?.isInitialized) {
      try { localStorage.setItem(CLOUD_SEEDED_LOCAL_KEY, '1'); } catch {}
      return;
    }

    const [tasksSnap, techsSnap, partsSnap] = await Promise.race([
      Promise.all([
        getDocs(tasksCollection),
        getDocs(techsCollection),
        getDocs(partsCollection)
      ]),
      new Promise<[null, null, null]>((resolve) => setTimeout(() => resolve([null, null, null]), 3500))
    ]);

    if (
      (tasksSnap && !tasksSnap.empty) ||
      (techsSnap && !techsSnap.empty) ||
      (partsSnap && !partsSnap.empty)
    ) {
      try { localStorage.setItem(CLOUD_SEEDED_LOCAL_KEY, '1'); } catch {}
    }
  } catch (err) {
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      return;
    }
    console.warn('Firestore seeding check:', err);
  }
}


