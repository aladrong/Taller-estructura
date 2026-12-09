import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDoc,
  writeBatch,
  deleteField,
  enableNetwork
} from 'firebase/firestore';
import {
  db,
  tasksCollection,
  techsCollection,
  partsCollection,
  machinesCollection,
  machineMaintenancesCollection,
  machineLogsCollection,
  systemCollection,
  seedInitialDataIfEmpty,
  sanitizeForFirestore,
  recordDeletedTaskIdInFirestore,
  getDeletedTaskIdsFromFirestore,
  recordDeletedTechIdInFirestore,
  getDeletedTechIdsFromFirestore,
  OperationType,
  buildFirestoreErrorInfo,
  isFirestoreWritePaused,
  isQuotaExhaustedError,
  markFirestoreQuotaExhausted,
  clearFirestoreQuotaPause,
  executeFirestoreWrite,
  FirestoreQuotaPausedError
} from './firebase';
import {
  Task,
  ActivityLog,
  Technician,
  AdminUser,
  Coordinator,
  BroadcastMessage,
  TaskStatus,
  TaskPriority,
  AlarmSoundType,
  UserRole,
  Part,
  UsedPart,
  PauseSession,
  Machine,
  MachineMaintenance,
  MachineMaintenanceLog,
  MachineMaintenanceFrequency,
  MachineChecklistItem,
  CANONICAL_TECHNICIAN_NAMES
} from '../types';
import {
  deduplicateTasks,
  isTaskCompleted,
  normalizeTaskId,
  isOffHoursPause,
  getWorkScheduleConfig,
  setWorkScheduleConfig,
  WORK_SCHEDULE_STORAGE_KEY,
  WorkScheduleConfig
} from '../utils/formatters';
import initialDatabaseData from '../../data_db.json';
import {
  DEFAULT_MACHINES,
  DEFAULT_MACHINE_MAINTENANCES,
  DEFAULT_MAINTENANCE_LOGS
} from './machineData';

export {
  DEFAULT_MACHINES,
  DEFAULT_MACHINE_MAINTENANCES,
  DEFAULT_MAINTENANCE_LOGS
};


export interface SSECallbacks {
  onTaskCreated?: (task: Task) => void;
  onTaskUpdated?: (task: Task, previousStatus?: TaskStatus) => void;
  onTasksUpdated?: (tasks: Task[]) => void;
  onTaskDeleted?: (taskId: string, taskTitle: string) => void;
  onLogAdded?: (taskId: string, log: any) => void;
  onTechniciansUpdated?: (techs: Technician[]) => void;
  onAdminsUpdated?: (admins: AdminUser[]) => void;
  onCoordinatorsUpdated?: (coordinators: Coordinator[]) => void;
  onPartsUpdated?: (parts: Part[]) => void;
  onTVBroadcast?: (broadcast: BroadcastMessage) => void;
  onTVBroadcastCleared?: () => void;
  onInitSync?: (data: { admins?: AdminUser[]; tasks: Task[]; technicians: Technician[]; coordinators?: Coordinator[]; parts?: Part[]; activeBroadcast: BroadcastMessage | null }) => void;
  onConnectionChange?: (connected: boolean) => void;
}

let sharedAudioContext: AudioContext | null = null;

export function getOrCreateAudioContext(): AudioContext | null {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioContextClass();
    }
    if (sharedAudioContext.state === 'suspended') {
      sharedAudioContext.resume().catch(() => {});
    }
    return sharedAudioContext;
  } catch (e) {
    return null;
  }
}

export function unlockAudioContext(): boolean {
  try {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
      return true;
    }
    return ctx ? ctx.state === 'running' : false;
  } catch (e) {
    return false;
  }
}

export const DEFAULT_TV_ALARM_SOUND: AlarmSoundType = 'christmas_jingle';
export const TV_CHRISTMAS_SEASON_VERSION = '2026_v2';

export function isChristmasAlarmSound(soundType?: AlarmSoundType | string | null): boolean {
  return (
    soundType === 'christmas_jingle' ||
    soundType === 'christmas_bells' ||
    soundType === 'christmas_carol'
  );
}

let activeSoundRole: UserRole = 'admin';
let activeAlarmMasterGain: GainNode | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let lastAutoAlarmAt = 0;

export function setActiveSoundRole(role: UserRole) {
  activeSoundRole = role;
}

function isCurrentlyTvRole(): boolean {
  if (activeSoundRole === 'tv') return true;
  if (typeof window !== 'undefined') {
    const search = (window.location.search || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();
    const pathname = (window.location.pathname || '').toLowerCase();
    if (
      search.includes('role=tv') ||
      search.includes('view=tv') ||
      search.includes('mode=tv') ||
      hash.includes('role=tv') ||
      hash === '#tv' ||
      pathname === '/tv'
    ) {
      return true;
    }
  }
  return false;
}

function getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.25);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

function stopPreviousTvAlarm(ctx: AudioContext, now: number) {
  if (!activeAlarmMasterGain) return;
  try {
    activeAlarmMasterGain.gain.cancelScheduledValues(now);
    activeAlarmMasterGain.gain.setValueAtTime(
      Math.max(activeAlarmMasterGain.gain.value, 0.001),
      now
    );
    activeAlarmMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
  } catch {
    // Ignore audio context state errors
  }
  activeAlarmMasterGain = null;
}

function playChristmasBellNote(
  ctx: AudioContext,
  destination: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume = 0.34
) {
  // Dual slightly-detuned warm celesta / glockenspiel lead for rich holiday chorus
  [-0.0018, 0.0018].forEach((detuneRatio) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * (1 + detuneRatio), startTime);
    osc.connect(gain);
    gain.connect(destination);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume * 0.55, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  });

  // Bright music-box bell overtone (2x)
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, startTime);
  osc2.connect(gain2);
  gain2.connect(destination);

  gain2.gain.setValueAtTime(0.0001, startTime);
  gain2.gain.linearRampToValueAtTime(volume * 0.32, startTime + 0.006);
  gain2.gain.exponentialRampToValueAtTime(0.0005, startTime + duration * 0.55);

  osc2.start(startTime);
  osc2.stop(startTime + duration * 0.58 + 0.02);

  // Subtle tubular bell strike shimmer (3x)
  const osc3 = ctx.createOscillator();
  const gain3 = ctx.createGain();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 3, startTime);
  osc3.connect(gain3);
  gain3.connect(destination);

  gain3.gain.setValueAtTime(0.0001, startTime);
  gain3.gain.linearRampToValueAtTime(volume * 0.12, startTime + 0.004);
  gain3.gain.exponentialRampToValueAtTime(0.0004, startTime + Math.min(duration * 0.28, 0.18));

  osc3.start(startTime);
  osc3.stop(startTime + Math.min(duration * 0.32, 0.2));
}

function playWarmHolidayChord(
  ctx: AudioContext,
  destination: AudioNode,
  freqs: number[],
  startTime: number,
  duration: number,
  volume = 0.11
) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1450, startTime);
  lp.connect(destination);

  freqs.forEach((freq) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.connect(gain);
    gain.connect(lp);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  });
}

function playRealSleighBells(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  volume = 0.22
) {
  // Authentic sleigh-bell shaker using band-pass filtered noise + crisp metallic bell jingles
  try {
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = getOrCreateNoiseBuffer(ctx);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4800, startTime);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(7800, startTime);
    bp.Q.setValueAtTime(1.8, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, startTime);
    noiseGain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.13);

    noiseSource.connect(hp);
    hp.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(destination);

    noiseSource.start(startTime);
    noiseSource.stop(startTime + 0.145);
  } catch {
    // Fallback if noise buffer unavailable
  }

  // Tiny shimmering jingle-bell metallic resonance
  [3951.07, 5274.04].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = startTime + idx * 0.012;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(gain);
    gain.connect(destination);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume * 0.22, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.11);

    osc.start(t);
    osc.stop(t + 0.13);
  });
}

function scheduleTvAlarmNotes(
  ctx: AudioContext,
  soundType: AlarmSoundType,
  isUrgent: boolean
) {
  const now = ctx.currentTime + 0.04;
  stopPreviousTvAlarm(ctx, now);

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-16, now);
  compressor.knee.setValueAtTime(18, now);
  compressor.ratio.setValueAtTime(4, now);
  compressor.attack.setValueAtTime(0.005, now);
  compressor.release.setValueAtTime(0.15, now);
  compressor.connect(ctx.destination);

  const masterGain = ctx.createGain();
  masterGain.connect(compressor);
  masterGain.gain.setValueAtTime(isUrgent ? 0.56 : 0.46, now);
  activeAlarmMasterGain = masterGain;

  if (soundType === 'christmas_jingle') {
    // 🎄 Jingle Bells (Navidad) — Coro completo con acordes cálidos y cascabeles reales
    const step = isUrgent ? 0.155 : 0.185;
    const melody: Array<{ freq: number; beat: number; len: number }> = [
      // Bar 1: Jin-gle bells
      { freq: 659.25, beat: 0, len: 0.9 },     // E5
      { freq: 659.25, beat: 1, len: 0.9 },     // E5
      { freq: 659.25, beat: 2, len: 1.9 },     // E5
      // Bar 2: Jin-gle bells
      { freq: 659.25, beat: 4, len: 0.9 },     // E5
      { freq: 659.25, beat: 5, len: 0.9 },     // E5
      { freq: 659.25, beat: 6, len: 1.9 },     // E5
      // Bar 3: Jin-gle all the way
      { freq: 659.25, beat: 8, len: 0.9 },     // E5
      { freq: 783.99, beat: 9, len: 0.9 },     // G5
      { freq: 523.25, beat: 10, len: 1.4 },    // C5
      { freq: 587.33, beat: 11.4, len: 0.6 },  // D5
      { freq: 659.25, beat: 12, len: 3.4 },    // E5
      // Bar 4: Oh what fun it is to ride
      { freq: 698.46, beat: 16, len: 0.9 },    // F5
      { freq: 698.46, beat: 17, len: 0.9 },    // F5
      { freq: 698.46, beat: 18, len: 1.3 },    // F5
      { freq: 698.46, beat: 19.3, len: 0.7 },  // F5
      { freq: 698.46, beat: 20, len: 0.9 },    // F5
      { freq: 659.25, beat: 21, len: 0.9 },    // E5
      { freq: 659.25, beat: 22, len: 0.9 },    // E5
      { freq: 659.25, beat: 23, len: 0.9 },    // E5
      // Bar 5: In a one-horse open sleigh!
      { freq: 783.99, beat: 24, len: 0.9 },    // G5
      { freq: 783.99, beat: 25, len: 0.9 },    // G5
      { freq: 698.46, beat: 26, len: 0.9 },    // F5
      { freq: 587.33, beat: 27, len: 0.9 },    // D5
      { freq: 523.25, beat: 28, len: 3.6 }     // C5 (resolved!)
    ];

    // Warm holiday chord progression (C -> C -> C -> F -> C -> G7 -> C)
    const chords: Array<{ freqs: number[]; beat: number; len: number }> = [
      { freqs: [261.63, 329.63, 392.0], beat: 0, len: 4 },       // C
      { freqs: [261.63, 329.63, 392.0], beat: 4, len: 4 },       // C
      { freqs: [261.63, 329.63, 392.0], beat: 8, len: 8 },       // C
      { freqs: [349.23, 440.0, 523.25], beat: 16, len: 4 },      // F
      { freqs: [261.63, 329.63, 392.0], beat: 20, len: 4 },      // C
      { freqs: [246.94, 293.66, 392.0], beat: 24, len: 4 },      // G7
      { freqs: [261.63, 329.63, 392.0, 523.25], beat: 28, len: 4.2 } // C finale
    ];

    chords.forEach((c) => {
      playWarmHolidayChord(ctx, masterGain, c.freqs, now + c.beat * step, c.len * step * 1.05, 0.11);
    });

    melody.forEach((n) => {
      const t = now + n.beat * step;
      const dur = Math.max(0.28, n.len * step * 1.45);
      playChristmasBellNote(ctx, masterGain, n.freq, t, dur, isUrgent ? 0.42 : 0.36);
    });

    // Rhythmic authentic sleigh bells ("cascabeles") on every beat
    for (let b = 0; b <= 28; b += 2) {
      playRealSleighBells(ctx, masterGain, now + b * step, b % 4 === 0 ? 0.24 : 0.15);
    }
    // Sparkling finale arpeggio
    const finaleTime = now + 28 * step;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      playChristmasBellNote(ctx, masterGain, freq, finaleTime + i * 0.045, 0.95, 0.22);
    });
  } else if (soundType === 'christmas_bells') {
    // 🔔 Campanas Navideñas — "We Wish You a Merry Christmas" completo con acordes y cascabeles
    const step = isUrgent ? 0.15 : 0.185;
    const melody: Array<{ freq: number; beat: number; len: number }> = [
      { freq: 587.33, beat: 0, len: 1.0 },     // D5
      { freq: 783.99, beat: 1, len: 1.0 },     // G5
      { freq: 783.99, beat: 2, len: 0.5 },     // G5
      { freq: 880.0, beat: 2.5, len: 0.5 },    // A5
      { freq: 783.99, beat: 3.0, len: 0.5 },   // G5
      { freq: 739.99, beat: 3.5, len: 0.5 },   // F#5
      { freq: 659.25, beat: 4.0, len: 1.0 },   // E5
      { freq: 659.25, beat: 5.0, len: 1.0 },   // E5
      { freq: 659.25, beat: 6.0, len: 1.0 },   // E5
      { freq: 880.0, beat: 7.0, len: 1.0 },    // A5
      { freq: 880.0, beat: 8.0, len: 0.5 },    // A5
      { freq: 987.77, beat: 8.5, len: 0.5 },   // B5
      { freq: 880.0, beat: 9.0, len: 0.5 },    // A5
      { freq: 783.99, beat: 9.5, len: 0.5 },   // G5
      { freq: 739.99, beat: 10.0, len: 1.0 },  // F#5
      { freq: 587.33, beat: 11.0, len: 1.0 },  // D5
      { freq: 587.33, beat: 12.0, len: 1.0 },  // D5
      { freq: 987.77, beat: 13.0, len: 1.0 },  // B5
      { freq: 987.77, beat: 14.0, len: 0.5 },  // B5
      { freq: 1046.5, beat: 14.5, len: 0.5 },  // C6
      { freq: 987.77, beat: 15.0, len: 0.5 },  // B5
      { freq: 880.0, beat: 15.5, len: 0.5 },   // A5
      { freq: 783.99, beat: 16.0, len: 1.0 },  // G5
      { freq: 659.25, beat: 17.0, len: 1.0 },  // E5
      { freq: 587.33, beat: 18.0, len: 0.5 },  // D5
      { freq: 587.33, beat: 18.5, len: 0.5 },  // D5
      { freq: 659.25, beat: 19.0, len: 1.0 },  // E5
      { freq: 880.0, beat: 20.0, len: 1.0 },   // A5
      { freq: 739.99, beat: 21.0, len: 1.0 },  // F#5
      { freq: 783.99, beat: 22.0, len: 3.4 }   // G5 (finale!)
    ];

    const chords: Array<{ freqs: number[]; beat: number; len: number }> = [
      { freqs: [196.0, 293.66, 392.0], beat: 1, len: 3 },       // G
      { freqs: [261.63, 329.63, 392.0], beat: 4, len: 3 },      // C
      { freqs: [220.0, 277.18, 329.63], beat: 7, len: 3 },      // A
      { freqs: [293.66, 369.99, 440.0], beat: 10, len: 3 },     // D
      { freqs: [246.94, 293.66, 392.0], beat: 13, len: 3 },     // G/B
      { freqs: [261.63, 329.63, 392.0], beat: 16, len: 3 },     // C
      { freqs: [293.66, 369.99, 440.0], beat: 19, len: 3 },     // D7
      { freqs: [196.0, 293.66, 392.0, 493.88], beat: 22, len: 4 } // G finale
    ];

    chords.forEach((c) => {
      playWarmHolidayChord(ctx, masterGain, c.freqs, now + c.beat * step, c.len * step * 1.08, 0.11);
    });

    melody.forEach((n) => {
      const t = now + n.beat * step;
      const dur = Math.max(0.28, n.len * step * 1.5);
      playChristmasBellNote(ctx, masterGain, n.freq, t, dur, isUrgent ? 0.4 : 0.35);
    });

    for (let b = 1; b <= 22; b += 3) {
      playRealSleighBells(ctx, masterGain, now + b * step, 0.22);
    }
  } else if (soundType === 'christmas_carol') {
    // ⭐ Villancico Festivo — "Deck the Halls" (Fa-la-la-la-la) con caja de música y cascabeles
    const step = isUrgent ? 0.15 : 0.18;
    const melody: Array<{ freq: number; beat: number; len: number }> = [
      { freq: 783.99, beat: 0, len: 1.5 },     // G5
      { freq: 698.46, beat: 1.5, len: 0.5 },   // F5
      { freq: 659.25, beat: 2.0, len: 1.0 },   // E5
      { freq: 587.33, beat: 3.0, len: 1.0 },   // D5
      { freq: 523.25, beat: 4.0, len: 1.0 },   // C5
      { freq: 587.33, beat: 5.0, len: 1.0 },   // D5
      { freq: 659.25, beat: 6.0, len: 1.0 },   // E5
      { freq: 523.25, beat: 7.0, len: 1.0 },   // C5
      // Fa-la-la-la-la, la-la-la-la!
      { freq: 587.33, beat: 8.0, len: 0.5 },   // D5
      { freq: 659.25, beat: 8.5, len: 0.5 },   // E5
      { freq: 698.46, beat: 9.0, len: 0.5 },   // F5
      { freq: 587.33, beat: 9.5, len: 0.5 },   // D5
      { freq: 659.25, beat: 10.0, len: 1.5 },  // E5
      { freq: 587.33, beat: 11.5, len: 0.5 },  // D5
      { freq: 523.25, beat: 12.0, len: 1.0 },  // C5
      { freq: 493.88, beat: 13.0, len: 1.0 },  // B4
      { freq: 523.25, beat: 14.0, len: 3.4 }   // C5 (finale)
    ];

    const chords: Array<{ freqs: number[]; beat: number; len: number }> = [
      { freqs: [261.63, 329.63, 392.0], beat: 0, len: 4 },       // C
      { freqs: [261.63, 329.63, 392.0], beat: 4, len: 4 },       // C
      { freqs: [293.66, 349.23, 440.0], beat: 8, len: 2 },       // Dm/G7
      { freqs: [261.63, 329.63, 392.0], beat: 10, len: 2 },      // C
      { freqs: [246.94, 293.66, 392.0], beat: 12, len: 2 },      // G7
      { freqs: [261.63, 329.63, 392.0, 523.25], beat: 14, len: 4 } // C finale
    ];

    chords.forEach((c) => {
      playWarmHolidayChord(ctx, masterGain, c.freqs, now + c.beat * step, c.len * step * 1.1, 0.11);
    });

    melody.forEach((n) => {
      const t = now + n.beat * step;
      const dur = Math.max(0.28, n.len * step * 1.5);
      playChristmasBellNote(ctx, masterGain, n.freq, t, dur, isUrgent ? 0.4 : 0.35);
    });

    for (let b = 0; b <= 14; b += 2) {
      playRealSleighBells(ctx, masterGain, now + b * step, b % 4 === 0 ? 0.23 : 0.14);
    }
  } else if (soundType === 'siren' || isUrgent) {
    // 🚨 Sirena de Taller / Alarma Industrial (Dos tonos potentes oscilantes)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isUrgent ? 'sawtooth' : 'triangle';
    osc.connect(gain);
    gain.connect(masterGain);

    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(659.25, now + 0.18);
    osc.frequency.setValueAtTime(987.77, now + 0.36);
    osc.frequency.setValueAtTime(659.25, now + 0.54);
    osc.frequency.setValueAtTime(1046.5, now + 0.72);
    osc.frequency.setValueAtTime(783.99, now + 0.9);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.setValueAtTime(0.35, now + 0.36);
    gain.gain.setValueAtTime(0.4, now + 0.72);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.start(now);
    osc.stop(now + 1.2);
  } else if (soundType === 'dingdong') {
    // 🔔 Campana Sonora Ding-Dong (Armónicos ricos)
    [587.33, 440.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.35);
      osc.connect(gain);
      gain.connect(masterGain);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.setValueAtTime(0.35, now + idx * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.35 + 0.85);

      osc.start(now + idx * 0.35);
      osc.stop(now + idx * 0.35 + 0.85);
    });
  } else if (soundType === 'chime') {
    // 🎶 Chime Melódico Ascendente (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      osc.connect(gain);
      gain.connect(masterGain);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.setValueAtTime(0.3, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.6);

      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.6);
    });
  } else if (soundType === 'digital') {
    // ⚡ Beep Digital Triple
    [0, 0.15, 0.3].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1046.5, now + delay);
      osc.connect(gain);
      gain.connect(masterGain);

      gain.gain.setValueAtTime(0.18, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.1);

      osc.start(now + delay);
      osc.stop(now + delay + 0.1);
    });
  } else if (soundType === 'radar') {
    // 📡 Pulso Radar / Sonar
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1318.51, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.6);
    osc.connect(gain);
    gain.connect(masterGain);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    osc.start(now);
    osc.stop(now + 0.7);
  }
}

// Audio synthesizer for TV alarms and alert chimes (using Web Audio API)
export function playTvAlarmSound(
  soundType: AlarmSoundType = DEFAULT_TV_ALARM_SOUND,
  isUrgent = false,
  isManualPreview = false
) {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const nowMs = Date.now();
    if (!isManualPreview && nowMs - lastAutoAlarmAt < 750) {
      return;
    }
    if (!isManualPreview) {
      lastAutoAlarmAt = nowMs;
    }

    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          scheduleTvAlarmNotes(ctx, soundType, isUrgent);
        })
        .catch(() => {});
      return;
    }

    scheduleTvAlarmNotes(ctx, soundType, isUrgent);
  } catch (err) {
    // Audio Context blocked until user interaction
  }
}

export function playNotificationSound(type: 'created' | 'completed' | 'urgent' | 'broadcast' = 'created') {
  if (isCurrentlyTvRole()) {
    try {
      if (typeof window !== 'undefined' && localStorage.getItem('tv_sound_alerts') === 'false') {
        return;
      }
      const savedSound =
        (typeof window !== 'undefined'
          ? (localStorage.getItem('tv_sound_type') as AlarmSoundType | null)
          : null) || DEFAULT_TV_ALARM_SOUND;

      // Always play the exact same active Christmas tone for ALL notifications in TV mode
      const tvNotificationSound: AlarmSoundType = isChristmasAlarmSound(savedSound)
        ? savedSound
        : DEFAULT_TV_ALARM_SOUND;

      playTvAlarmSound(tvNotificationSound, type === 'urgent');
      return;
    } catch {
      playTvAlarmSound(DEFAULT_TV_ALARM_SOUND, type === 'urgent');
      return;
    }
  }

  if (type === 'created') {
    playTvAlarmSound('dingdong', false);
  } else if (type === 'urgent') {
    playTvAlarmSound('siren', true);
  } else if (type === 'completed') {
    playTvAlarmSound('chime', false);
  } else {
    playTvAlarmSound('siren', false);
  }
}

// LocalStorage keys for resilient offline/reconnect sync
const CACHE_TASKS_KEY = 'workshop_tasks_cache';
const CACHE_TECHS_KEY = 'workshop_techs_cache';
const CACHE_COORDINATORS_KEY = 'workshop_coordinators_cache';
const CACHE_PARTS_KEY = 'workshop_parts_cache';
const CACHE_BROADCAST_KEY = 'workshop_bc_cache';
const DELETED_TASKS_KEY = 'workshop_deleted_tasks';
const DELETED_TECHS_KEY = 'workshop_deleted_techs';
const PENDING_SYNC_KEY = 'tallertv_pending_cloud_sync_v1';
const CLEAN_SLATE_HISTORY_VERSION = '2026_12_08_clean_v1';
const CLEAN_SLATE_LOCAL_KEY = 'tallertv_history_purged_version';
const CLEAN_SLATE_LOCAL_CACHE_CLEARED_KEY = 'tallertv_history_local_cleared_version';
const FRESH_DB_LOCAL_RESET_KEY = 'tallertv_fresh_db_reset_2026_12_09';

function purgeLocalHistoryCachesIfNeeded(): void {
  if (typeof window === 'undefined') return;
  try {
    // Nunca borrar datos guardados por el usuario (técnicos, coordinadores, órdenes o piezas) en ningún navegador ni origen
    if (localStorage.getItem(FRESH_DB_LOCAL_RESET_KEY) !== 'done') {
      localStorage.setItem(CLEAN_SLATE_LOCAL_CACHE_CLEARED_KEY, CLEAN_SLATE_HISTORY_VERSION);
      localStorage.setItem(CLEAN_SLATE_LOCAL_KEY, CLEAN_SLATE_HISTORY_VERSION);
      localStorage.setItem(FRESH_DB_LOCAL_RESET_KEY, 'done');
    }
  } catch {}
}

purgeLocalHistoryCachesIfNeeded();

function getStoredDeletedTaskIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_TASKS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
}

function saveStoredDeletedTaskIds(ids: Set<string>) {
  try {
    localStorage.setItem(DELETED_TASKS_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

const localDeletedTaskIds: Set<string> = getStoredDeletedTaskIds();

function getStoredDeletedTechIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_TECHS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr.map((x) => String(x)));
    }
  } catch {}
  return new Set();
}

function saveStoredDeletedTechIds(ids: Set<string>) {
  try {
    localStorage.setItem(DELETED_TECHS_KEY, JSON.stringify(Array.from(ids)));
  } catch {}
}

const localDeletedTechIds: Set<string> = getStoredDeletedTechIds();

interface PendingSyncState {
  taskIds: string[];
  techIds: string[];
  partIds: string[];
  machineIds: string[];
  maintIds: string[];
  logIds: string[];
  systemDocs: string[];
}

function getPendingSyncState(): PendingSyncState {
  if (typeof window === 'undefined') {
    return { taskIds: [], techIds: [], partIds: [], machineIds: [], maintIds: [], logIds: [], systemDocs: [] };
  }
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        taskIds: Array.isArray(parsed.taskIds) ? parsed.taskIds : [],
        techIds: Array.isArray(parsed.techIds) ? parsed.techIds : [],
        partIds: Array.isArray(parsed.partIds) ? parsed.partIds : [],
        machineIds: Array.isArray(parsed.machineIds) ? parsed.machineIds : [],
        maintIds: Array.isArray(parsed.maintIds) ? parsed.maintIds : [],
        logIds: Array.isArray(parsed.logIds) ? parsed.logIds : [],
        systemDocs: Array.isArray(parsed.systemDocs) ? parsed.systemDocs : []
      };
    }
  } catch {}
  return { taskIds: [], techIds: [], partIds: [], machineIds: [], maintIds: [], logIds: [], systemDocs: [] };
}

function savePendingSyncState(state: PendingSyncState) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(state));
  } catch {}
}

function markPendingSync(bucket: keyof PendingSyncState, id: string) {
  if (!id) return;
  const state = getPendingSyncState();
  if (!state[bucket].includes(id)) {
    state[bucket].push(id);
    savePendingSyncState(state);
  }
}

function clearPendingSync(bucket: keyof PendingSyncState, id: string) {
  if (!id) return;
  const state = getPendingSyncState();
  if (state[bucket].includes(id)) {
    state[bucket] = state[bucket].filter((item) => item !== id);
    savePendingSyncState(state);
  }
}

export function getPendingSyncCount(): number {
  const s = getPendingSyncState();
  return (
    s.taskIds.length +
    s.techIds.length +
    s.partIds.length +
    s.machineIds.length +
    s.maintIds.length +
    s.logIds.length +
    s.systemDocs.length
  );
}

export function isTaskPendingCloudSync(taskId: string): boolean {
  if (!taskId) return false;
  const canId = normalizeTaskId(taskId);
  const state = getPendingSyncState();
  return state.taskIds.some((id) => id === taskId || normalizeTaskId(id) === canId);
}

const firestoreDocIdMap = new Map<string, string>();

/**
 * Merges two versions of the same Task without ever losing logs, completedTechIds, or newer fields.
 */
function mergeTasksSafely(base: Task, incoming: Task): Task {
  const timeBase = new Date(base.updatedAt || base.createdAt || 0).getTime();
  const timeIncoming = new Date(incoming.updatedAt || incoming.createdAt || 0).getTime();
  const baseDone = isTaskCompleted(base.status);
  const incomingDone = isTaskCompleted(incoming.status);

  let preferIncoming = timeIncoming > timeBase;
  if (timeIncoming === timeBase) {
    preferIncoming = incomingDone && !baseDone ? true : !baseDone || incomingDone;
  }

  const newer = preferIncoming ? incoming : base;
  const older = preferIncoming ? base : incoming;

  const logMap = new Map<string, any>();
  for (const log of [...(older.logs || []), ...(newer.logs || [])]) {
    if (!log) continue;
    const key = log.id || `${log.timestamp}_${log.author}_${(log.message || '').slice(0, 40)}`;
    logMap.set(key, log);
  }
  const mergedLogs = Array.from(logMap.values()).sort(
    (a, b) => new Date(a.timestamp || 0).getTime() - new Date(b.timestamp || 0).getTime()
  );

  // Respect explicit completedTechIds on newer version (never re-add reopened sub-tasks via blind union)
  const mergedCompletedTechIds = Array.isArray(newer.completedTechIds)
    ? newer.completedTechIds
    : older.completedTechIds;

  const mergedTechCompletedAt =
    newer.techCompletedAt && typeof newer.techCompletedAt === 'object'
      ? { ...newer.techCompletedAt }
      : older.techCompletedAt && typeof older.techCompletedAt === 'object'
      ? { ...older.techCompletedAt }
      : undefined;

  const merged: Task = {
    ...older,
    ...newer,
    logs: mergedLogs,
    ...(Array.isArray(mergedCompletedTechIds) ? { completedTechIds: mergedCompletedTechIds } : {}),
    ...(mergedTechCompletedAt !== undefined ? { techCompletedAt: mergedTechCompletedAt } : {}),
    usedParts:
      Array.isArray(newer.usedParts) && newer.usedParts.length > 0
        ? newer.usedParts
        : older.usedParts,
    pauseSessions:
      Array.isArray(newer.pauseSessions) && newer.pauseSessions.length > 0
        ? newer.pauseSessions
        : older.pauseSessions
  };

  if (!isTaskCompleted(merged.status)) {
    delete merged.completedAt;
    delete merged.closedByTechId;
    delete merged.closedByName;
  }
  if (merged.status === 'en_proceso' || merged.status === 'pendiente') {
    delete merged.pausedAt;
    delete merged.pauseReason;
    delete merged.pauseCategory;
  }
  if (merged.status === 'pendiente') {
    delete merged.lastResumedAt;
  }

  return merged;
}

export function isTaskDeleted(id: string): boolean {
  if (!id) return false;
  return localDeletedTaskIds.has(id) || localDeletedTaskIds.has(normalizeTaskId(id));
}

export function recordTaskDeletedLocally(id: string) {
  if (!id) return;
  localDeletedTaskIds.add(id);
  const canonical = normalizeTaskId(id);
  if (canonical) localDeletedTaskIds.add(canonical);
  saveStoredDeletedTaskIds(localDeletedTaskIds);
}

export function restoreTaskDeletedLocally(id: string) {
  if (!id) return;
  localDeletedTaskIds.delete(id);
  const canonical = normalizeTaskId(id);
  if (canonical) localDeletedTaskIds.delete(canonical);
  saveStoredDeletedTaskIds(localDeletedTaskIds);
}

export function isTechDeleted(id: string): boolean {
  if (!id) return false;
  return localDeletedTechIds.has(id);
}

export function recordTechDeletedLocally(id: string) {
  if (!id) return;
  localDeletedTechIds.add(id);
  saveStoredDeletedTechIds(localDeletedTechIds);
}

export function restoreTechDeletedLocally(id: string) {
  if (!id) return;
  if (localDeletedTechIds.delete(id)) {
    saveStoredDeletedTechIds(localDeletedTechIds);
  }
}

async function syncTombstonesFromCloud() {
  try {
    const [cloudDeletedTasks, cloudDeletedTechs, expressTechTombstones] = await Promise.all([
      getDeletedTaskIdsFromFirestore().catch(() => new Set<string>()),
      getDeletedTechIdsFromFirestore().catch(() => new Set<string>()),
      fetch(`/api/technicians/tombstones?_t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    ]);

    let tasksChanged = false;
    cloudDeletedTasks.forEach((id) => {
      if (id && !localDeletedTaskIds.has(id)) {
        localDeletedTaskIds.add(id);
        tasksChanged = true;
      }
    });
    if (tasksChanged) {
      saveStoredDeletedTaskIds(localDeletedTaskIds);
    }

    let techsChanged = false;
    cloudDeletedTechs.forEach((id) => {
      if (id && !localDeletedTechIds.has(id)) {
        localDeletedTechIds.add(id);
        techsChanged = true;
      }
    });
    if (Array.isArray(expressTechTombstones?.deletedTechIds)) {
      for (const id of expressTechTombstones.deletedTechIds) {
        if (id && !localDeletedTechIds.has(String(id))) {
          localDeletedTechIds.add(String(id));
          techsChanged = true;
        }
      }
    }
    if (techsChanged) {
      saveStoredDeletedTechIds(localDeletedTechIds);
    }
  } catch {}
}

function getLocalCachedTasks(): Task[] {
  try {
    const raw = localStorage.getItem(CACHE_TASKS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((t) => t?.id && !isTaskDeleted(t.id));
      }
    }
  } catch {}
  const filtered = ((initialDatabaseData.tasks as Task[]) || []).filter(
    (t) => t?.id && !isTaskDeleted(t.id)
  );
  return filtered;
}

function saveLocalCachedTasks(tasks: Task[]) {
  try {
    const filtered = deduplicateTasks(tasks.filter((t) => t?.id && !isTaskDeleted(t.id)));
    localStorage.setItem(CACHE_TASKS_KEY, JSON.stringify(filtered));
  } catch {}
}

export function sanitizeTechnicianRecord(t: Technician): Technician {
  const canonicalName = CANONICAL_TECHNICIAN_NAMES[t.id] || (t.id === 'tech-4' ? 'Cristian Urrutia' : null);
  const isGeneric = !t.name || 
    t.name === 'Nuevo Técnico' || 
    t.name === 'Nuevo Tecnico' || 
    t.name === 'Técnico' || 
    (t.id === 'tech-4' && t.name.toLowerCase().includes('nuevo'));
  if (isGeneric && canonicalName) {
    return { ...t, name: canonicalName };
  }
  return t;
}

function getLocalCachedTechs(): Technician[] {
  let list: Technician[] = [];
  let hasExplicitCache = false;
  try {
    const raw = localStorage.getItem(CACHE_TECHS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        hasExplicitCache = true;
        list = parsed;
      }
    }
  } catch {}
  if (!hasExplicitCache) {
    list = ((initialDatabaseData.technicians as Technician[]) || []).map((t) => ({ ...t }));
  }

  let modified = false;
  const sanitized = list
    .filter((t) => t?.id && !isTechDeleted(t.id))
    .map((t) => {
      const cleaned = sanitizeTechnicianRecord(t);
      if (cleaned.name !== t.name) modified = true;
      return cleaned;
    });

  if (modified || sanitized.length !== list.length) {
    saveLocalCachedTechs(sanitized);
  }
  return sanitized;
}

function saveLocalCachedTechs(techs: Technician[]) {
  try {
    const sanitized = techs
      .filter((t) => t?.id && !isTechDeleted(t.id))
      .map(sanitizeTechnicianRecord);
    localStorage.setItem(CACHE_TECHS_KEY, JSON.stringify(sanitized));
  } catch {}
}

let activeCoordinatorToken: string | null = null;
let activeAdminToken: string | null = null;

export function setCoordinatorSessionToken(token: string | null) {
  activeCoordinatorToken = token || null;
}

export function setAdminSessionToken(token: string | null) {
  activeAdminToken = token || null;
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (activeCoordinatorToken) {
    headers.Authorization = `Bearer ${activeCoordinatorToken}`;
  } else if (activeAdminToken) {
    headers.Authorization = `Bearer ${activeAdminToken}`;
  }
  return headers;
}

function sanitizeAdminClient(raw: any): AdminUser {
  const nowIso = new Date().toISOString();
  return {
    id: String(raw?.id || ''),
    name: String(raw?.name || 'Administrador'),
    roleLabel: String(raw?.roleLabel || 'Administrador'),
    phone: String(raw?.phone || ''),
    hasPhone: Boolean(raw?.hasPhone ?? String(raw?.phone || '').replace(/\D/g, '').length >= 8),
    phoneHint: String(raw?.phoneHint || ''),
    avatarColor: String(raw?.avatarColor || '#4f46e5'),
    createdAt: String(raw?.createdAt || nowIso),
    updatedAt: String(raw?.updatedAt || nowIso)
  };
}

function sanitizeCoordinatorClient(raw: any): Coordinator {
  const nowIso = new Date().toISOString();
  const rawPhone = String(raw?.phone || '');
  const phoneDigits = rawPhone.replace(/\D/g, '');
  const hasPhone = Boolean(raw?.hasPhone ?? phoneDigits.length >= 8);
  return {
    id: String(raw?.id || ''),
    name: String(raw?.name || 'Coordinador'),
    username: String(raw?.username || ''),
    specialty: String(raw?.specialty || 'Coordinación de Taller'),
    phone: rawPhone,
    hasPhone,
    phoneHint: String(raw?.phoneHint || (hasPhone && phoneDigits.length >= 8 ? `••••${phoneDigits.slice(-2)}` : '')),
    status: raw?.status === 'inactivo' ? 'inactivo' : 'activo',
    avatarColor: String(raw?.avatarColor || '#0ea5e9'),
    ...(raw?.avatarUrl ? { avatarUrl: String(raw.avatarUrl) } : {}),
    hasPassword: Boolean(raw?.hasPassword ?? false),
    ...(raw?.adminId ? { adminId: String(raw.adminId) } : {}),
    ...(raw?.adminName ? { adminName: String(raw.adminName) } : {}),
    createdAt: String(raw?.createdAt || nowIso),
    updatedAt: String(raw?.updatedAt || nowIso)
  };
}

function getLocalCachedCoordinators(): Coordinator[] {
  try {
    const raw = localStorage.getItem(CACHE_COORDINATORS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((c) => c?.id).map(sanitizeCoordinatorClient);
      }
    }
  } catch {}
  return [];
}

function saveLocalCachedCoordinators(coords: Coordinator[]) {
  try {
    const cleaned = coords.filter((c) => c?.id).map(sanitizeCoordinatorClient);
    localStorage.setItem(CACHE_COORDINATORS_KEY, JSON.stringify(cleaned));
  } catch {}
}

function getLocalCachedParts(): Part[] {
  try {
    const raw = localStorage.getItem(CACHE_PARTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return ((initialDatabaseData as any).parts as Part[]) || [];
}

function saveLocalCachedParts(parts: Part[]) {
  try {
    localStorage.setItem(CACHE_PARTS_KEY, JSON.stringify(parts));
  } catch {}
}

let isInitializedWithCloud = false;

// Ensure cloud Firestore is seeded with existing tasks, mechanics & parts ONLY on first run
async function ensureCloudSeeded() {
  if (isInitializedWithCloud) return;
  isInitializedWithCloud = true;
  try {
    await syncTombstonesFromCloud();
    const initialTasks = getLocalCachedTasks();
    const initialTechs = getLocalCachedTechs();
    const initialParts = getLocalCachedParts();
    await seedInitialDataIfEmpty(initialTasks, initialTechs, initialParts);
  } catch (e) {
    console.warn('Cloud seeding check:', e);
  }
}

export function generateUniqueTaskId(): string {
  let id = '';
  let attempts = 0;
  do {
    const rand = Math.random().toString(36).slice(2, 6);
    id = `task-${Date.now()}-${rand}`;
    attempts += 1;
  } while (isTaskDeleted(id) && attempts < 10);
  return id;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), ms);
      })
    ]);
  } catch {
    return fallback;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function fetchExpressTasksSafe(): Promise<Task[]> {
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    const res = await fetch(`/api/tasks?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Pragma': 'no-cache', 'Cache-Control': 'no-cache' },
      ...(controller ? { signal: controller.signal } : {})
    });
    if (timer) clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.filter((t: Task) => t?.id && !isTaskDeleted(t.id));
      }
    }
  } catch {}
  return [];
}

let hasAttemptedEmptyCloudRehydrate = false;

let cleanSlateCompletedInMemory = false;

export async function ensureCleanSlateHistoryOnce(): Promise<void> {
  if (cleanSlateCompletedInMemory) return;
  purgeLocalHistoryCachesIfNeeded();
  cleanSlateCompletedInMemory = true;
}

// REST & Firestore Cloud Fetch
export async function fetchTasks(): Promise<Task[]> {
  try {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    await withTimeout(ensureCloudSeeded().catch(() => {}), 3000, undefined);
    await withTimeout(syncTombstonesFromCloud().catch(() => {}), 3000, undefined);

    // Fetch BOTH Firestore (bounded) and Express /api/tasks in parallel so updates saved via Express
    // or during Firestore restarts ALWAYS synchronize across Admin, Technician, and TV dashboards.
    const [snapshot, expressTasks] = await Promise.all([
      withTimeout(getDocs(tasksCollection).catch(() => null), 5000, null),
      fetchExpressTasksSafe()
    ]);

    const tasksMap = new Map<string, Task>();

    if (snapshot) {
      snapshot.forEach((d) => {
        const task = d.data() as Task;
        const docId = d.id; // Document ID in Firestore
        const dataId = task.id;

        if (isTaskDeleted(docId) || (dataId && isTaskDeleted(dataId))) {
          return;
        }

        const effectiveId = dataId || docId;
        const canonical = normalizeTaskId(effectiveId);
        firestoreDocIdMap.set(canonical, docId);

        const taskObj: Task = {
          ...task,
          id: effectiveId
        };

        const existingInMap = tasksMap.get(canonical);
        if (!existingInMap) {
          tasksMap.set(canonical, taskObj);
        } else {
          tasksMap.set(canonical, mergeTasksSafely(existingInMap, taskObj));
        }
      });
    }

    // If Firestore returned completely empty (e.g. after DB reset) while Express holds active tasks,
    // queue non-deleted Express tasks once per session for automatic background cloud recovery.
    if (snapshot && snapshot.empty && !snapshot.metadata.fromCache && expressTasks.length > 0 && !hasAttemptedEmptyCloudRehydrate) {
      hasAttemptedEmptyCloudRehydrate = true;
      for (const et of expressTasks) {
        if (et?.id && !isTaskDeleted(et.id)) {
          markPendingSync('taskIds', normalizeTaskId(et.id));
        }
      }
    }

    for (const expressTask of expressTasks) {
      if (!expressTask?.id || isTaskDeleted(expressTask.id)) continue;
      const canonical = normalizeTaskId(expressTask.id);
      const existingInMap = tasksMap.get(canonical);
      if (!existingInMap) {
        tasksMap.set(canonical, expressTask);
      } else {
        tasksMap.set(canonical, mergeTasksSafely(existingInMap, expressTask));
      }
    }

    const pending = getPendingSyncState();
    const cachedTasks = getLocalCachedTasks();

    for (const localTask of cachedTasks) {
      if (!localTask?.id || isTaskDeleted(localTask.id)) continue;
      const canonical = normalizeTaskId(localTask.id);
      const cloudTask = tasksMap.get(canonical);

      if (!cloudTask) {
        const restoredTask: Task = { ...localTask, id: canonical };
        tasksMap.set(canonical, restoredTask);
      } else {
        const localTime = new Date(localTask.updatedAt || localTask.createdAt || 0).getTime();
        const cloudTime = new Date(cloudTask.updatedAt || cloudTask.createdAt || 0).getTime();
        const cloudLogIds = new Set((cloudTask.logs || []).map((l) => l.id));
        const hasMissingLocalLogs = (localTask.logs || []).some((l) => l?.id && !cloudLogIds.has(l.id));
        const isPendingLocal = pending.taskIds.some((pid) => pid === localTask.id || normalizeTaskId(pid) === canonical);

        if (isPendingLocal || localTime > cloudTime || hasMissingLocalLogs) {
          const merged = mergeTasksSafely(cloudTask, { ...localTask, id: cloudTask.id });
          tasksMap.set(canonical, merged);
        }
      }
    }

    const tasks = deduplicateTasks(Array.from(tasksMap.values()));
    tasks.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    saveLocalCachedTasks(tasks);
    return tasks;
  } catch (cloudErr) {
    // Fallback to Express backend merged with local cache (never drop non-deleted cached tasks)
    const cachedTasks = getLocalCachedTasks();
    const expressTasks = await fetchExpressTasksSafe();
    if (expressTasks.length > 0) {
      const merged = deduplicateTasks(
        [...cachedTasks, ...expressTasks].filter((t: Task) => t?.id && !isTaskDeleted(t.id))
      );
      merged.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      saveLocalCachedTasks(merged);
      return merged;
    }
    return cachedTasks;
  }
}

/**
 * Targeted lookup for a single task by ID across Firestore, Express /api/tasks/:id, and local cache.
 * Used when a technician opens a WhatsApp direct link (?task=...) before background list polling finishes.
 */
export async function fetchTaskById(taskId: string): Promise<Task | null> {
  if (!taskId) return null;
  await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
  const canonical = normalizeTaskId(taskId);
  if (isTaskDeleted(taskId) || isTaskDeleted(canonical)) return null;

  await withTimeout(syncTombstonesFromCloud().catch(() => {}), 2500, undefined);
  if (isTaskDeleted(taskId) || isTaskDeleted(canonical)) return null;

  const targetDocId = firestoreDocIdMap.get(canonical) || canonical;
  const docCandidates = Array.from(new Set([targetDocId, canonical, taskId].filter(Boolean)));

  const expressPromise = (async (): Promise<Task | null> => {
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(canonical)}?_t=${Date.now()}`, {
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.id && !isTaskDeleted(data.id)) return data as Task;
      }
      if (taskId !== canonical) {
        const resAlt = await fetch(`/api/tasks/${encodeURIComponent(taskId)}?_t=${Date.now()}`, {
          cache: 'no-store'
        });
        if (resAlt.ok) {
          const dataAlt = await resAlt.json();
          if (dataAlt?.id && !isTaskDeleted(dataAlt.id)) return dataAlt as Task;
        }
      }
    } catch {}
    return null;
  })();

  const firestorePromise = withTimeout(
    (async (): Promise<Task | null> => {
      for (const docIdCandidate of docCandidates) {
        try {
          const snap = await getDoc(doc(db, 'tasks', docIdCandidate));
          if (snap.exists()) {
            const data = snap.data() as Task;
            const effId = data.id || snap.id;
            if (!isTaskDeleted(effId) && !isTaskDeleted(snap.id)) {
              firestoreDocIdMap.set(normalizeTaskId(effId), snap.id);
              return { ...data, id: effId };
            }
          }
        } catch {}
      }
      return null;
    })(),
    4000,
    null
  );

  const [expressResult, firestoreResult] = await Promise.all([expressPromise, firestorePromise]);

  let resolved: Task | null = null;
  if (firestoreResult && expressResult) {
    resolved = mergeTasksSafely(firestoreResult, expressResult);
  } else {
    resolved = firestoreResult || expressResult || null;
  }

  if (resolved) {
    const latest = getLocalCachedTasks();
    const canResolved = normalizeTaskId(resolved.id);
    const exists = latest.some((t) => normalizeTaskId(t.id) === canResolved);
    const updatedList = exists
      ? latest.map((t) => (normalizeTaskId(t.id) === canResolved ? mergeTasksSafely(t, resolved!) : t))
      : [resolved, ...latest];
    saveLocalCachedTasks(deduplicateTasks(updatedList));
    return resolved;
  }

  const localMatch = getLocalCachedTasks().find(
    (t) =>
      !isTaskDeleted(t.id) &&
      (t.id.toLowerCase() === taskId.toLowerCase() || normalizeTaskId(t.id).toLowerCase() === canonical.toLowerCase())
  );
  return localMatch || null;
}

export async function createTask(taskData: Partial<Task> & { createdBy?: string }): Promise<Task> {
  const current = getLocalCachedTasks();

  // Only update in place if caller explicitly passed an existing task ID.
  // NEVER collapse by licensePlate so multiple work orders for the same vehicle are preserved!
  const existing = taskData.id
    ? current.find((t) => normalizeTaskId(t.id) === normalizeTaskId(taskData.id))
    : undefined;

  if (existing) {
    return updateTask(existing.id, { ...taskData, id: existing.id }, existing);
  }

  const newId = taskData.id ? normalizeTaskId(taskData.id) : generateUniqueTaskId();
  if (isTaskDeleted(newId)) {
    restoreTaskDeletedLocally(newId);
  }

  const nowIso = new Date().toISOString();
  const newTask: Task = {
    id: newId,
    licensePlate: taskData.licensePlate || '',
    title: taskData.title || 'Nueva Tarea',
    description: taskData.description || '',
    status: taskData.status || 'pendiente',
    priority: taskData.priority || 'media',
    assignedTo: taskData.assignedTo || '',
    assignedToIds: taskData.assignedToIds || [],
    assignedToName: taskData.assignedToName || 'Sin Asignar',
    category: taskData.category || 'Mantenimiento',
    location: taskData.location || '',
    startDate: taskData.startDate || nowIso,
    endDate: taskData.endDate || new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
    createdAt: taskData.createdAt || nowIso,
    updatedAt: nowIso,
    startedAt: taskData.startedAt || (taskData.status === 'en_proceso' ? nowIso : undefined),
    lastResumedAt: taskData.status === 'en_proceso' ? (taskData.lastResumedAt || nowIso) : undefined,
    completedAt: taskData.completedAt || (taskData.status === 'completado' ? nowIso : undefined),
    materialsUsed: taskData.materialsUsed || '',
    workScheduleStart: taskData.workScheduleStart || '',
    workScheduleEnd: taskData.workScheduleEnd || '',
    includeOffHours: Boolean(taskData.includeOffHours),
    ...(taskData.coordinatorId ? { coordinatorId: taskData.coordinatorId } : {}),
    ...(taskData.coordinatorName ? { coordinatorName: taskData.coordinatorName } : {}),
    ...(taskData.adminId ? { adminId: taskData.adminId } : {}),
    ...(taskData.adminName ? { adminName: taskData.adminName } : {}),
    logs:
      Array.isArray(taskData.logs) && taskData.logs.length > 0
        ? taskData.logs
        : [
            {
              id: `log-${Date.now()}`,
              taskId: newId,
              author: taskData.createdBy || 'Admin',
              message: 'Tarea registrada en la nube.',
              timestamp: nowIso
            }
          ]
  };

  // 1. Protect immediately in pending sync & localStorage BEFORE any network await
  // so 3s polling or onSnapshot can NEVER drop this newly created order!
  markPendingSync('taskIds', newTask.id);
  saveLocalCachedTasks([newTask, ...current.filter((t) => normalizeTaskId(t.id) !== normalizeTaskId(newTask.id))]);

  // 2 & 3. Dispatch BOTH Express backend (with keepalive so app-switching to WhatsApp cannot abort)
  // AND Cloud Firestore concurrently so mobile technicians see the new order immediately.
  const expressCreatePromise = (async () => {
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(newTask),
        keepalive: true
      });
      if (res.ok) {
        const serverCreated = await res.json();
        if (serverCreated && serverCreated.id && normalizeTaskId(serverCreated.id) === normalizeTaskId(newTask.id)) {
          Object.assign(newTask, mergeTasksSafely(newTask, serverCreated));
        }
      }
    } catch (err) {
      console.warn('Backend save error:', err);
    }
  })();

  const firestoreCreatePromise = (async () => {
    if (isFirestoreWritePaused()) {
      markPendingSync('taskIds', newTask.id);
      return;
    }
    try {
      const docRef = doc(db, 'tasks', newTask.id);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(newTask), { merge: true }));
      clearPendingSync('taskIds', newTask.id);
    } catch (cloudErr) {
      markPendingSync('taskIds', newTask.id);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore write error (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.WRITE, `tasks/${newTask.id}`));
      }
    }
  })();

  await Promise.allSettled([
    expressCreatePromise,
    Promise.race([firestoreCreatePromise, new Promise<void>((r) => setTimeout(r, 3500))])
  ]);

  // Re-save local cache with any merged server fields
  const latestCurrent = getLocalCachedTasks();
  saveLocalCachedTasks([newTask, ...latestCurrent.filter((t) => normalizeTaskId(t.id) !== normalizeTaskId(newTask.id))]);

  return newTask;
}

export async function updateTask(
  id: string,
  updateData: Partial<Task> & { updatedBy?: string; extraLogs?: ActivityLog[] },
  existingTaskFallback?: Task
): Promise<Task> {
  const canonicalId = normalizeTaskId(id);
  const current = getLocalCachedTasks();
  let existing =
    existingTaskFallback ||
    current.find((t) => normalizeTaskId(t.id) === canonicalId || t.id === id);

  // If not found in local cache or fallback, attempt bounded lookup from Firestore and Express
  if (!existing) {
    const [fsExisting, expExisting] = await Promise.all([
      withTimeout(
        (async () => {
          try {
            const docRef = doc(db, 'tasks', canonicalId);
            const snap = await getDoc(docRef);
            return snap.exists() ? (snap.data() as Task) : undefined;
          } catch {
            return undefined;
          }
        })(),
        2500,
        undefined
      ),
      withTimeout(
        (async () => {
          try {
            const res = await fetch(`/api/tasks/${encodeURIComponent(canonicalId)}?_t=${Date.now()}`, { cache: 'no-store' });
            return res.ok ? ((await res.json()) as Task) : undefined;
          } catch {
            return undefined;
          }
        })(),
        2500,
        undefined
      )
    ]);
    existing = fsExisting && expExisting ? mergeTasksSafely(fsExisting, expExisting) : (fsExisting || expExisting);
  }

  if (existing && isTaskCompleted(existing.status)) {
    clearPendingSync('taskIds', id);
    clearPendingSync('taskIds', canonicalId);
    throw new Error('Esta orden de trabajo ya fue cerrada. Nadie puede modificarla ni agregar piezas.');
  }

  const { extraLogs: rawExtraLogs, ...cleanUpdateData } = updateData;
  const statusChanged = cleanUpdateData.status && existing && cleanUpdateData.status !== existing.status;
  const targetStatus = updateData.status || existing?.status || 'pendiente';
  let totalWorkSeconds = existing?.totalWorkSeconds || 0;
  let totalPauseSeconds = existing?.totalPauseSeconds || 0;
  let pauseCount = existing?.pauseCount || 0;
  let pauseSessions: PauseSession[] = existing?.pauseSessions ? [...existing.pauseSessions] : [];
  let pausedAt = existing?.pausedAt;
  let lastResumedAt = existing?.lastResumedAt;
  let startedAt = existing?.startedAt || updateData.startedAt;
  let completedAt = targetStatus === 'completado' ? (updateData.completedAt || existing?.completedAt) : undefined;
  let closedByTechId = targetStatus === 'completado' ? (updateData.closedByTechId ?? existing?.closedByTechId) : undefined;
  let closedByName = targetStatus === 'completado' ? (updateData.closedByName ?? existing?.closedByName) : undefined;

  if (statusChanged && existing) {
    if (existing.status === 'en_proceso') {
      const anchor = existing.lastResumedAt || existing.startedAt || existing.createdAt;
      if (anchor) {
        const anchorMs = new Date(anchor).getTime();
        if (!isNaN(anchorMs)) {
          const elapsed = Math.max(0, Math.floor((Date.now() - anchorMs) / 1000));
          totalWorkSeconds += elapsed;
        }
      }
    }

    if (existing.status === 'pausado') {
      const wasOffHours = isOffHoursPause(existing.pauseCategory, existing.pauseReason);
      const pauseAnchor = existing.pausedAt || existing.updatedAt;
      if (pauseAnchor && !wasOffHours) {
        const pauseMs = new Date(pauseAnchor).getTime();
        if (!isNaN(pauseMs)) {
          const elapsedPause = Math.max(0, Math.floor((Date.now() - pauseMs) / 1000));
          totalPauseSeconds += elapsedPause;
        }
      }
    }

    if (updateData.status === 'pausado') {
      pausedAt = new Date().toISOString();
      lastResumedAt = undefined;
      completedAt = undefined;
      closedByTechId = undefined;
      closedByName = undefined;
      pauseCount += 1;
      const sessionReason = updateData.pauseReason || existing?.pauseReason || 'Pausado por técnico';
      const sessionCategory = updateData.pauseCategory || existing?.pauseCategory;
      pauseSessions.push({
        id: `pause-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        pausedAt,
        reason: sessionReason,
        category: sessionCategory,
        author: updateData.updatedBy || updateData.closedByName || 'Técnico'
      });
    } else if (updateData.status === 'en_proceso') {
      lastResumedAt = new Date().toISOString();
      pausedAt = undefined;
      completedAt = undefined;
      closedByTechId = undefined;
      closedByName = undefined;
      if (!startedAt) startedAt = new Date().toISOString();

      if (pauseSessions.length > 0) {
        const lastIdx = pauseSessions.length - 1;
        if (!pauseSessions[lastIdx].resumedAt) {
          const pStart = new Date(pauseSessions[lastIdx].pausedAt).getTime();
          const dur = isNaN(pStart) ? 0 : Math.max(0, Math.floor((Date.now() - pStart) / 1000));
          pauseSessions[lastIdx] = {
            ...pauseSessions[lastIdx],
            resumedAt: lastResumedAt,
            durationSeconds: dur
          };
        }
      }
    } else if (updateData.status === 'completado') {
      pausedAt = undefined;
      lastResumedAt = undefined;
      if (!completedAt) completedAt = new Date().toISOString();

      if (pauseSessions.length > 0) {
        const lastIdx = pauseSessions.length - 1;
        if (!pauseSessions[lastIdx].resumedAt) {
          const pStart = new Date(pauseSessions[lastIdx].pausedAt).getTime();
          const dur = isNaN(pStart) ? 0 : Math.max(0, Math.floor((Date.now() - pStart) / 1000));
          pauseSessions[lastIdx] = {
            ...pauseSessions[lastIdx],
            resumedAt: completedAt,
            durationSeconds: dur
          };
        }
      }
    } else if (updateData.status === 'pendiente') {
      const pendingNowIso = new Date().toISOString();
      if (pauseSessions.length > 0) {
        const lastIdx = pauseSessions.length - 1;
        if (!pauseSessions[lastIdx].resumedAt) {
          const pStart = new Date(pauseSessions[lastIdx].pausedAt).getTime();
          const dur = isNaN(pStart) ? 0 : Math.max(0, Math.floor((Date.now() - pStart) / 1000));
          pauseSessions[lastIdx] = {
            ...pauseSessions[lastIdx],
            resumedAt: pendingNowIso,
            durationSeconds: dur
          };
        }
      }
      pausedAt = undefined;
      lastResumedAt = undefined;
      completedAt = undefined;
      closedByTechId = undefined;
      closedByName = undefined;
    }
  } else if (existing && existing.status === 'pausado' && targetStatus === 'pausado') {
    // Editing reason/category of an ongoing pause: update the active open session without creating a duplicate
    if (pauseSessions.length > 0) {
      const lastIdx = pauseSessions.length - 1;
      if (!pauseSessions[lastIdx].resumedAt) {
        pauseSessions[lastIdx] = {
          ...pauseSessions[lastIdx],
          reason: updateData.pauseReason ?? pauseSessions[lastIdx].reason,
          category: updateData.pauseCategory ?? pauseSessions[lastIdx].category
        };
      }
    }
  }

  const pauseReason = targetStatus === 'pausado'
    ? (updateData.pauseReason || existing?.pauseReason)
    : (targetStatus === 'en_proceso' || targetStatus === 'pendiente'
        ? undefined
        : (updateData.pauseReason !== undefined ? updateData.pauseReason : existing?.pauseReason));

  const pauseCategory = targetStatus === 'pausado'
    ? (updateData.pauseCategory || existing?.pauseCategory)
    : (targetStatus === 'en_proceso' || targetStatus === 'pendiente'
        ? undefined
        : (updateData.pauseCategory !== undefined ? updateData.pauseCategory : existing?.pauseCategory));

  const computedFields: Partial<Task> = {
    ...(statusChanged
      ? {
          totalWorkSeconds,
          totalPauseSeconds,
          pauseCount,
          pauseSessions,
          pausedAt,
          lastResumedAt,
          startedAt,
          completedAt,
          closedByTechId,
          closedByName,
          pauseReason,
          pauseCategory
        }
      : {}),
    ...(startedAt && !existing?.startedAt ? { startedAt } : {}),
    ...(targetStatus === 'completado' && completedAt ? { completedAt } : {})
  };

  const nowUpdateIso = new Date().toISOString();
  const updated: Task = existing
    ? { ...existing, ...cleanUpdateData, ...computedFields, updatedAt: nowUpdateIso }
    : ({
        id,
        licensePlate: updateData.licensePlate || '',
        title: updateData.title || 'Orden de Trabajo',
        description: updateData.description || '',
        status: updateData.status || 'pendiente',
        priority: updateData.priority || 'media',
        assignedTo: updateData.assignedTo || '',
        assignedToIds: updateData.assignedToIds || [],
        assignedToName: updateData.assignedToName || 'Sin Asignar',
        category: updateData.category || 'Mantenimiento',
        location: updateData.location || 'General',
        startDate: updateData.startDate || nowUpdateIso,
        endDate: updateData.endDate || new Date(Date.now() + 8 * 3600 * 1000).toISOString(),
        createdAt: nowUpdateIso,
        logs: [],
        ...cleanUpdateData,
        ...computedFields,
        updatedAt: nowUpdateIso
      } as Task);

  if (updated.status !== 'completado') {
    delete updated.completedAt;
    delete updated.closedByTechId;
    delete updated.closedByName;
  }
  if (updated.status === 'en_proceso' || updated.status === 'pendiente') {
    delete updated.pausedAt;
    delete updated.pauseReason;
    delete updated.pauseCategory;
  }
  if (updated.status === 'pendiente') {
    delete updated.lastResumedAt;
  }

  // If status changed and logs not already including this status change, append a log
  if (statusChanged && cleanUpdateData.status) {
    const statusLabels: Record<string, string> = {
      pendiente: 'Pendiente',
      en_proceso: 'En Proceso',
      pausado: 'Pausado',
      completado: 'Completado'
    };
    let logMessage = `Estado actualizado a "${statusLabels[cleanUpdateData.status] || cleanUpdateData.status}"`;
    if (cleanUpdateData.status === 'pausado' && cleanUpdateData.pauseReason) {
      logMessage = `⏸️ Trabajo pausado. Motivo: ${cleanUpdateData.pauseReason}`;
    } else if (cleanUpdateData.status === 'en_proceso' && existing?.status === 'pausado') {
      logMessage = `▶️ Trabajo reanudado por ${cleanUpdateData.updatedBy || 'Técnico'}`;
    }
    const newLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      taskId: id,
      author: cleanUpdateData.updatedBy || 'Usuario',
      message: logMessage,
      timestamp: new Date().toISOString()
    };
    updated.logs = [...(updated.logs || []), newLog];
  }

  if (Array.isArray(rawExtraLogs) && rawExtraLogs.length > 0) {
    const existingLogIds = new Set((updated.logs || []).map((l) => l.id));
    const uniqueExtras = rawExtraLogs.filter((l) => l && l.id && !existingLogIds.has(l.id));
    if (uniqueExtras.length > 0) {
      updated.logs = [...(updated.logs || []), ...uniqueExtras];
    }
  }

  // 1. Protect immediately in pending sync & localStorage BEFORE any network await
  markPendingSync('taskIds', canonicalId);
  const preLatest = getLocalCachedTasks();
  const hasPreExisting = preLatest.some((t) => normalizeTaskId(t.id) === canonicalId);
  saveLocalCachedTasks(
    hasPreExisting
      ? preLatest.map((t) => (normalizeTaskId(t.id) === canonicalId ? updated : t))
      : [updated, ...preLatest]
  );

  // 2 & 3. Dispatch Express backend (with complete task snapshot so a server restart NEVER overwrites with blank placeholders)
  // AND Cloud Firestore update concurrently.
  const expressUpdatePromise = (async () => {
    try {
      const restBody: Record<string, any> = {
        id: updated.id,
        licensePlate: updated.licensePlate ?? '',
        title: updated.title || 'Orden de Trabajo',
        description: updated.description ?? '',
        status: updated.status || 'pendiente',
        priority: updated.priority || 'media',
        assignedTo: updated.assignedTo ?? '',
        assignedToIds: Array.isArray(updated.assignedToIds) ? updated.assignedToIds : [],
        assignedToName: updated.assignedToName || 'Sin Asignar',
        category: updated.category || 'Mantenimiento',
        location: updated.location ?? '',
        startDate: updated.startDate,
        endDate: updated.endDate,
        createdAt: updated.createdAt,
        materialsUsed: updated.materialsUsed ?? '',
        workScheduleStart: updated.workScheduleStart ?? '',
        workScheduleEnd: updated.workScheduleEnd ?? '',
        includeOffHours: Boolean(updated.includeOffHours),
        ...(Array.isArray(updated.usedParts) ? { usedParts: updated.usedParts } : {}),
        ...(Array.isArray(updated.completedTechIds) ? { completedTechIds: updated.completedTechIds } : {}),
        ...(updated.techCompletedAt && typeof updated.techCompletedAt === 'object' ? { techCompletedAt: updated.techCompletedAt } : {}),
        ...(updated.startedAt ? { startedAt: updated.startedAt } : {}),
        ...(updated.totalWorkSeconds !== undefined ? { totalWorkSeconds: updated.totalWorkSeconds } : {}),
        ...(updated.totalPauseSeconds !== undefined ? { totalPauseSeconds: updated.totalPauseSeconds } : {}),
        ...(updated.pauseCount !== undefined ? { pauseCount: updated.pauseCount } : {}),
        ...(Array.isArray(updated.pauseSessions) ? { pauseSessions: updated.pauseSessions } : {}),
        ...cleanUpdateData,
        ...computedFields,
        logs: updated.logs
      };
      if (updated.status !== 'completado') {
        restBody.completedAt = null;
        restBody.closedByTechId = null;
        restBody.closedByName = null;
      }
      if (updated.status === 'en_proceso' || updated.status === 'pendiente') {
        restBody.pausedAt = null;
        restBody.pauseReason = null;
        restBody.pauseCategory = null;
      }
      if (updated.status === 'pendiente') {
        restBody.lastResumedAt = null;
      }
      const res = await fetch(`/api/tasks/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(restBody),
        keepalive: true
      });
      if (res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        const msg = String(errData?.error || '');
        if (!msg || msg.toLowerCase().includes('cerrada')) {
          clearPendingSync('taskIds', id);
          clearPendingSync('taskIds', canonicalId);
          throw new Error('ORDER_CLOSED_IMMUTABLE');
        }
        throw new Error(msg);
      }
      if (res.ok) {
        const serverUpdated = await res.json();
        if (serverUpdated && serverUpdated.id && normalizeTaskId(serverUpdated.id) === canonicalId) {
          const merged = mergeTasksSafely(updated, serverUpdated);
          Object.assign(updated, merged);
          if (updated.status !== 'completado') {
            delete updated.completedAt;
            delete updated.closedByTechId;
            delete updated.closedByName;
          }
          if (updated.status === 'en_proceso' || updated.status === 'pendiente') {
            delete updated.pausedAt;
            delete updated.pauseReason;
            delete updated.pauseCategory;
          }
          if (updated.status === 'pendiente') {
            delete updated.lastResumedAt;
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && (err.message === 'ORDER_CLOSED_IMMUTABLE' || err.message.includes('permiso'))) {
        throw err;
      }
      console.warn('Backend update error:', err);
    }
  })();

  const firestoreUpdatePromise = (async () => {
    const targetDocId = firestoreDocIdMap.get(canonicalId) || existing?.id || id;
    if (isFirestoreWritePaused()) {
      markPendingSync('taskIds', canonicalId);
      return;
    }
    try {
      const docRef = doc(db, 'tasks', targetDocId);
      const firestorePayload: Record<string, any> = {
        id: updated.id || targetDocId,
        ...cleanUpdateData,
        ...computedFields,
        logs: updated.logs,
        updatedAt: updated.updatedAt || new Date().toISOString()
      };
      if (updated.status !== 'completado') {
        firestorePayload.completedAt = deleteField();
        firestorePayload.closedByTechId = deleteField();
        firestorePayload.closedByName = deleteField();
      }
      if (updated.status === 'en_proceso' || updated.status === 'pendiente') {
        firestorePayload.pausedAt = deleteField();
        firestorePayload.pauseReason = deleteField();
        firestorePayload.pauseCategory = deleteField();
      }
      if (updated.status === 'pendiente') {
        firestorePayload.lastResumedAt = deleteField();
      }
      // Include full critical fields so restarted/reset Firestore docs receive complete data
      if (updated.licensePlate !== undefined) firestorePayload.licensePlate = updated.licensePlate;
      if (updated.title) firestorePayload.title = updated.title;
      if (updated.description !== undefined) firestorePayload.description = updated.description;
      if (updated.priority) firestorePayload.priority = updated.priority;
      if (updated.category) firestorePayload.category = updated.category;
      if (updated.location !== undefined) firestorePayload.location = updated.location;
      if (updated.startDate) firestorePayload.startDate = updated.startDate;
      if (updated.endDate) firestorePayload.endDate = updated.endDate;
      if (updated.createdAt) firestorePayload.createdAt = updated.createdAt;
      if (updated.assignedTo !== undefined) firestorePayload.assignedTo = updated.assignedTo;
      if (Array.isArray(updated.assignedToIds)) firestorePayload.assignedToIds = updated.assignedToIds;
      if (updated.assignedToName) firestorePayload.assignedToName = updated.assignedToName;
      if (Array.isArray(updated.completedTechIds)) firestorePayload.completedTechIds = updated.completedTechIds;
      if (updated.techCompletedAt && typeof updated.techCompletedAt === 'object') {
        firestorePayload.techCompletedAt = updated.techCompletedAt;
      }
      if (Array.isArray(updated.usedParts)) firestorePayload.usedParts = updated.usedParts;
      if (updated.materialsUsed !== undefined) firestorePayload.materialsUsed = updated.materialsUsed;
      if (updated.coordinatorId !== undefined) firestorePayload.coordinatorId = updated.coordinatorId;
      if (updated.coordinatorName !== undefined) firestorePayload.coordinatorName = updated.coordinatorName;
      if (updated.adminId !== undefined) firestorePayload.adminId = updated.adminId;
      if (updated.adminName !== undefined) firestorePayload.adminName = updated.adminName;

      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(firestorePayload), { merge: true }));
      clearPendingSync('taskIds', id);
      clearPendingSync('taskIds', canonicalId);
    } catch (cloudErr) {
      markPendingSync('taskIds', canonicalId);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore update error (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.UPDATE, `tasks/${targetDocId}`));
      }
    }
  })();

  await Promise.allSettled([
    expressUpdatePromise,
    Promise.race([firestoreUpdatePromise, new Promise<void>((r) => setTimeout(r, 3500))])
  ]);

  // Re-save local cache after backend merge
  const latest = getLocalCachedTasks();
  const hasExisting = latest.some((t) => normalizeTaskId(t.id) === canonicalId);
  saveLocalCachedTasks(
    hasExisting
      ? latest.map((t) => (normalizeTaskId(t.id) === canonicalId ? updated : t))
      : [updated, ...latest]
  );

  return updated;
}

export async function deleteTask(id: string): Promise<void> {
  const current = getLocalCachedTasks();
  const taskToDelete = current.find((t) => t.id === id);

  // If task had used parts, restore those quantities to general stock
  if (taskToDelete && Array.isArray(taskToDelete.usedParts) && taskToDelete.usedParts.length > 0) {
    const currentParts = getLocalCachedParts();
    let partsModified = false;
    const updatedParts = currentParts.map((p) => {
      const used = taskToDelete.usedParts?.find(
        (up) =>
          up.source !== 'external' &&
          ((up.partId && up.partId === p.id) ||
            (up.code && p.code && up.code.trim().toUpperCase() === p.code.trim().toUpperCase()))
      );
      if (used && used.quantity > 0) {
        partsModified = true;
        const restoredStock = Number(p.stock !== undefined ? p.stock : 0) + Number(used.quantity);
        const updatedPart = { ...p, stock: restoredStock, updatedAt: new Date().toISOString() };
        if (!isFirestoreWritePaused()) {
          try {
            const partRef = doc(db, 'parts', p.id);
            executeFirestoreWrite(() => setDoc(partRef, sanitizeForFirestore(updatedPart), { merge: true })).catch(() => {
              markPendingSync('partIds', p.id);
            });
          } catch {}
        } else {
          markPendingSync('partIds', p.id);
        }
        return updatedPart;
      }
      return p;
    });

    if (partsModified) {
      saveLocalCachedParts(updatedParts);
    }
  }

  // 1. Mark as permanently deleted locally
  recordTaskDeletedLocally(id);

  // 2. Delete from Cloud Firestore
  if (!isFirestoreWritePaused()) {
    try {
      const docRef = doc(db, 'tasks', id);
      await executeFirestoreWrite(() => deleteDoc(docRef));
    } catch (cloudErr) {
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore delete error:', cloudErr);
      }
    }
  }

  // 3. Mark in Cloud Firestore persistent tombstones
  try {
    await recordDeletedTaskIdInFirestore(id);
  } catch (cloudErr) {
    console.warn('Firestore tombstone record error:', cloudErr);
  }

  // 4. Delete on Express backend
  try {
    await fetch(`/api/tasks/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
  } catch (err) {}

  // 5. Update local cache
  saveLocalCachedTasks(current.filter((t) => t.id !== id));
}

export async function addTaskLog(taskId: string, author: string, message: string, existingLog?: any): Promise<any> {
  const canonicalId = normalizeTaskId(taskId);
  const preCurrent = getLocalCachedTasks();
  const cachedTask = preCurrent.find((t) => normalizeTaskId(t.id) === canonicalId || t.id === taskId);
  if (cachedTask && isTaskCompleted(cachedTask.status)) {
    throw new Error('Esta orden de trabajo ya está cerrada. No se pueden agregar nuevas notas ni comentarios.');
  }

  const newLog = existingLog || {
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    taskId,
    author: author || 'Usuario',
    message: message || '',
    timestamp: new Date().toISOString()
  };

  // 1. Update local cache IMMEDIATELY first (canonical match) so status/completedAt are preserved
  saveLocalCachedTasks(
    preCurrent.map((t) =>
      normalizeTaskId(t.id) === canonicalId
        ? { ...t, logs: [...(t.logs || []).filter((l) => l.id !== newLog.id), newLog], updatedAt: new Date().toISOString() }
        : t
    )
  );
  const cachedAfterLog = getLocalCachedTasks().find((t) => normalizeTaskId(t.id) === canonicalId);

  // 2. Backend update (keeps Express & SSE listeners synchronized immediately)
  try {
    const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/logs`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        author: newLog.author,
        message: newLog.message,
        id: newLog.id,
        timestamp: newLog.timestamp
      })
    });
    if (res.status === 403) {
      throw new Error('ORDER_CLOSED_IMMUTABLE');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'ORDER_CLOSED_IMMUTABLE') {
      saveLocalCachedTasks(preCurrent);
      throw err;
    }
  }

  // 3. Update in Cloud Firestore (block if Firestore doc is already closed)
  const targetDocId = firestoreDocIdMap.get(canonicalId) || taskId;
  if (isFirestoreWritePaused()) {
    markPendingSync('taskIds', canonicalId);
  } else {
    try {
      const docRef = doc(db, 'tasks', targetDocId);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const taskData = snap.data() as Task;
        if (isTaskCompleted(taskData.status)) {
          saveLocalCachedTasks(preCurrent);
          throw new Error('ORDER_CLOSED_IMMUTABLE');
        }
        const currentLogs = Array.isArray(taskData.logs) ? taskData.logs : [];
        const logs = [...currentLogs.filter((l) => l.id !== newLog.id), newLog];
        const updatePayload: Record<string, any> = { logs, updatedAt: new Date().toISOString() };
        await executeFirestoreWrite(() => updateDoc(docRef, sanitizeForFirestore(updatePayload)));
      } else if (cachedAfterLog) {
        const logs = [...(cachedAfterLog.logs || []).filter((l) => l.id !== newLog.id), newLog];
        await executeFirestoreWrite(() =>
          setDoc(docRef, sanitizeForFirestore({ ...cachedAfterLog, logs, updatedAt: new Date().toISOString() }), { merge: true })
        );
      } else {
        await executeFirestoreWrite(() =>
          setDoc(docRef, sanitizeForFirestore({ id: taskId, logs: [newLog], updatedAt: new Date().toISOString() }), { merge: true })
        );
      }
      clearPendingSync('taskIds', taskId);
      clearPendingSync('taskIds', canonicalId);
    } catch (cloudErr) {
      if (cloudErr instanceof Error && cloudErr.message === 'ORDER_CLOSED_IMMUTABLE') {
        throw cloudErr;
      }
      markPendingSync('taskIds', canonicalId);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore addTaskLog error (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.UPDATE, `tasks/${targetDocId}`));
      }
    }
  }

  return newLog;
}

export async function fetchTechnicians(): Promise<Technician[]> {
  const sortTechs = (list: Technician[]) => {
    list.sort((a, b) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      const indexA = (initialDatabaseData.technicians as any[]).findIndex((t) => t.id === a.id);
      const indexB = (initialDatabaseData.technicians as any[]).findIndex((t) => t.id === b.id);
      if (indexA !== -1 && indexB !== -1) return indexA - indexB;
      return a.name.localeCompare(b.name);
    });
    return list;
  };

  try {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    await withTimeout(ensureCloudSeeded().catch(() => {}), 3000, undefined);
    await withTimeout(syncTombstonesFromCloud().catch(() => {}), 2500, undefined);

    let expressRespondedOk = false;
    const fetchExpressTechs = async (): Promise<Technician[]> => {
      try {
        const res = await fetch(`/api/technicians?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Pragma': 'no-cache', 'Cache-Control': 'no-cache' }
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            expressRespondedOk = true;
            return data.map((t: any) => sanitizeTechnicianRecord(t));
          }
        }
      } catch {}
      return [];
    };

    const [snapshot, expressTechs] = await Promise.all([
      withTimeout(getDocs(techsCollection).catch(() => null), 4500, null),
      fetchExpressTechs()
    ]);

    const techMap = new Map<string, Technician>();
    for (const et of expressTechs) {
      if (et?.id && !isTechDeleted(et.id)) techMap.set(et.id, et);
    }

    if (snapshot && !snapshot.empty) {
      snapshot.forEach((d) => {
        const raw = d.data() as Technician;
        const effectiveId = raw?.id || d.id;
        if (!effectiveId || isTechDeleted(effectiveId) || isTechDeleted(d.id)) return;
        const t = sanitizeTechnicianRecord({ ...raw, id: effectiveId });
        const existing = techMap.get(t.id);
        techMap.set(
          t.id,
          existing
            ? {
                ...existing,
                ...t,
                adminId: t.adminId || existing.adminId,
                adminName: t.adminName || existing.adminName,
                coordinatorId: t.coordinatorId !== undefined ? t.coordinatorId : existing.coordinatorId,
                coordinatorName: t.coordinatorName !== undefined ? t.coordinatorName : existing.coordinatorName
              }
            : t
        );
      });
    }

    // Preserve any non-deleted local cached technicians so an empty Express restart or offline window never drops saved items
    const cachedTechs = getLocalCachedTechs();
    for (const lt of cachedTechs) {
      if (!lt?.id || isTechDeleted(lt.id)) continue;
      if (!techMap.has(lt.id)) {
        techMap.set(lt.id, lt);
      }
    }

    const techs = sortTechs(Array.from(techMap.values()).map((t) => sanitizeTechnicianRecord(t)));

    // Rehydrate Express automatically if Firestore/cache has technicians that Express lost on restart
    if (expressRespondedOk && techs.length > expressTechs.length) {
      fetch('/api/sync-backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          technicians: techs,
          deletedTechIds: Array.from(localDeletedTechIds)
        })
      }).catch(() => {});
    }

    if (techs.length > 0 || (snapshot && !snapshot.metadata.fromCache)) {
      saveLocalCachedTechs(techs);
      return techs;
    }
  } catch (cloudErr) {
    console.warn('fetchTechnicians fallback:', cloudErr);
  }
  return getLocalCachedTechs();
}

export async function saveTechnician(tech: Partial<Technician>): Promise<Technician[]> {
  const current = getLocalCachedTechs();
  const techId = tech.id || `tech-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 4)}`;
  restoreTechDeletedLocally(techId);
  const existingTech = current.find((t) => t.id === techId);
  const canonicalName = CANONICAL_TECHNICIAN_NAMES[techId] || (techId === 'tech-4' ? 'Cristian Urrutia' : null);

  let effectiveName = tech.name || existingTech?.name;
  if (!effectiveName || effectiveName === 'Nuevo Técnico' || effectiveName === 'Nuevo Tecnico' || (techId === 'tech-4' && effectiveName.toLowerCase().includes('nuevo'))) {
    effectiveName = canonicalName || existingTech?.name || 'Nuevo Técnico';
  }

  const isRemovingAvatar = tech.removeAvatar === true || tech.avatarUrl === '' || tech.avatarUrl === null;
  const isClearingCoordinator = tech.coordinatorId === '';

  const newOrUpdatedTech: Technician = {
    role: tech.role || existingTech?.role || 'Técnico',
    specialty: tech.specialty || existingTech?.specialty || 'General',
    status: tech.status || existingTech?.status || 'disponible',
    avatarColor: tech.avatarColor || existingTech?.avatarColor || '#3b82f6',
    phone: tech.phone || existingTech?.phone || '',
    pin: tech.pin || existingTech?.pin || '1234',
    ...(existingTech || {}),
    ...tech,
    id: techId,
    name: effectiveName
  };

  if (isRemovingAvatar) {
    delete (newOrUpdatedTech as any).avatarUrl;
  }
  if (isClearingCoordinator) {
    delete newOrUpdatedTech.coordinatorId;
    delete newOrUpdatedTech.coordinatorName;
  }

  // 1. Update localCache immediately so reload/polling never loses the newly created/edited technician
  let preUpdated: Technician[];
  if (current.some((t) => t.id === techId)) {
    preUpdated = current.map((t) => {
      if (t.id !== techId) return t;
      const item: Technician = { ...t, ...newOrUpdatedTech };
      if (isRemovingAvatar) delete item.avatarUrl;
      if (isClearingCoordinator) {
        delete item.coordinatorId;
        delete item.coordinatorName;
      }
      return item;
    });
  } else {
    const cleanNew = { ...newOrUpdatedTech };
    if (isRemovingAvatar) delete cleanNew.avatarUrl;
    if (isClearingCoordinator) {
      delete cleanNew.coordinatorId;
      delete cleanNew.coordinatorName;
    }
    preUpdated = [...current, cleanNew];
  }
  saveLocalCachedTechs(preUpdated);

  // 2. Cloud Firestore (authoritative persistent cloud storage)
  if (isFirestoreWritePaused()) {
    markPendingSync('techIds', techId);
  } else {
    try {
      const docRef = doc(db, 'technicians', techId);
      const sanitized = sanitizeForFirestore(newOrUpdatedTech) as Record<string, any>;
      if (isRemovingAvatar) {
        delete sanitized.avatarUrl;
        sanitized.avatarUrl = deleteField();
      }
      if (isClearingCoordinator) {
        sanitized.coordinatorId = deleteField();
        sanitized.coordinatorName = deleteField();
      }
      if (isRemovingAvatar || isClearingCoordinator) {
        await executeFirestoreWrite(() =>
          updateDoc(docRef, sanitized).catch(async (err) => {
            if (isQuotaExhaustedError(err)) throw err;
            await setDoc(docRef, sanitized, { merge: true });
          })
        );
      } else {
        await executeFirestoreWrite(() => setDoc(docRef, sanitized, { merge: true }));
      }
      clearPendingSync('techIds', techId);
    } catch (cloudErr) {
      markPendingSync('techIds', techId);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore technician save (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.WRITE, `technicians/${techId}`));
      }
    }
  }

  // 3. Backend Express sync (mirror & validate permissions)
  let serverSavedTech: Technician | null = null;
  try {
    const res = await fetch('/api/technicians', {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...newOrUpdatedTech,
        ...(isClearingCoordinator ? { coordinatorId: '', coordinatorName: '' } : {}),
        avatarUrl: isRemovingAvatar ? '' : (newOrUpdatedTech.avatarUrl || ''),
        removeAvatar: isRemovingAvatar
      })
    });
    if (res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'No tienes permiso para modificar este técnico.');
    }
    if (res.status === 401) {
      // Si el técnico ya existía (ej. personalización hecha por el técnico tras reinicio del server),
      // rehidratamos en /api/sync-backup para no perder el cambio ni fallar con 401.
      if (existingTech && !activeAdminToken && !activeCoordinatorToken) {
        fetch('/api/sync-backup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ technicians: preUpdated })
        }).catch(() => {});
      } else {
        // Incluso si el server rechazó el token, Firestore y localStorage ya resguardaron al técnico;
        // informamos al caller que re-ingrese sesión solo si intentó crear sin sesión válida.
        const errData = await res.json().catch(() => ({}));
        if (!tech.id && !activeAdminToken && !activeCoordinatorToken) {
          throw new Error(errData.error || 'Debes iniciar sesión como Administrador o Coordinador.');
        }
      }
    }
    if (res.ok) {
      const savedList = await res.json().catch(() => null);
      if (Array.isArray(savedList)) {
        serverSavedTech = savedList.find((item: Technician) => item?.id === techId) || null;
      }
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('permiso') || err.message.includes('sesión') || err.message.includes('administrador'))) {
      throw err;
    }
  }

  const effectiveTechToSave: Technician = serverSavedTech
    ? { ...newOrUpdatedTech, ...serverSavedTech }
    : newOrUpdatedTech;

  const updated = preUpdated.map((t) => {
    if (t.id !== techId) return t;
    const item: Technician = { ...t, ...effectiveTechToSave };
    if (isRemovingAvatar) delete item.avatarUrl;
    if (isClearingCoordinator) {
      delete item.coordinatorId;
      delete item.coordinatorName;
    }
    return item;
  });
  saveLocalCachedTechs(updated);

  if (isRemovingAvatar) {
    try {
      const themeRaw = localStorage.getItem(`tech_theme_${techId}`);
      if (themeRaw) {
        const parsed = JSON.parse(themeRaw);
        delete parsed.avatarUrl;
        localStorage.setItem(`tech_theme_${techId}`, JSON.stringify(parsed));
      }
    } catch {}
  }

  return updated;
}

export async function deleteTechnician(id: string): Promise<void> {
  // 1. Validate permissions & delete on Express first
  try {
    const res = await fetch(`/api/technicians/${id}`, {
      method: 'DELETE',
      headers: getAuthHeaders()
    });
    if (res.status === 401 || res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'No tienes permiso para eliminar este técnico.');
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('permiso') || err.message.includes('sesión') || err.message.includes('administrador'))) {
      throw err;
    }
  }

  // 2. Record tombstone locally & in Firestore so deleted tech never resurfaces
  recordTechDeletedLocally(id);
  recordDeletedTechIdInFirestore(id).catch(() => {});

  // 3. Delete doc in Firestore Cloud
  if (!isFirestoreWritePaused()) {
    try {
      const docRef = doc(db, 'technicians', id);
      await executeFirestoreWrite(() => deleteDoc(docRef));
    } catch (cloudErr) {
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      }
    }
  }

  const current = getLocalCachedTechs();
  saveLocalCachedTechs(current.filter((t) => t.id !== id));
}

async function syncCoordinatorsDirectoryToCloud(coordinators: Coordinator[]): Promise<void> {
  if (isFirestoreWritePaused()) return;
  try {
    const sanitized = coordinators.map((c) => ({
      ...sanitizeCoordinatorClient(c),
      phone: ''
    }));
    await executeFirestoreWrite(() =>
      setDoc(
        doc(db, 'system', 'coordinators_directory'),
        sanitizeForFirestore({
          coordinators: sanitized,
          updatedAt: new Date().toISOString()
        }),
        { merge: true }
      )
    );
  } catch (err) {
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      markFirestoreQuotaExhausted(err);
    }
  }
}

export async function fetchCoordinators(): Promise<Coordinator[]> {
  let expressRespondedOk = false;
  let expressCoords: Coordinator[] = [];
  let cloudCoords: Coordinator[] = [];

  await Promise.all([
    fetch(`/api/coordinators?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: getAuthHeaders({ Pragma: 'no-cache', 'Cache-Control': 'no-cache' })
    })
      .then(async (res) => {
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (Array.isArray(data)) {
            expressRespondedOk = true;
            expressCoords = data.map(sanitizeCoordinatorClient);
          }
        }
      })
      .catch(() => {}),
    withTimeout(
      getDoc(doc(db, 'system', 'coordinators_directory')).catch(() => null),
      3500,
      null
    )
      .then((snap) => {
        if (snap && snap.exists()) {
          const arr = snap.data()?.coordinators;
          if (Array.isArray(arr)) {
            cloudCoords = arr.map(sanitizeCoordinatorClient);
          }
        }
      })
      .catch(() => {})
  ]);

  const coordMap = new Map<string, Coordinator>();
  for (const cc of cloudCoords) {
    if (cc?.id) coordMap.set(cc.id, cc);
  }
  for (const ec of expressCoords) {
    if (!ec?.id) continue;
    const prev = coordMap.get(ec.id);
    coordMap.set(ec.id, prev ? { ...prev, ...ec } : ec);
  }

  // Fallback to local cache only if both Express & Cloud returned empty
  const cached = getLocalCachedCoordinators();
  if (coordMap.size === 0 && cached.length > 0 && !expressRespondedOk) {
    for (const lc of cached) {
      if (lc?.id) coordMap.set(lc.id, lc);
    }
  } else {
    // Preserve phone on cached entries if Express wasn't authenticated yet
    for (const lc of cached) {
      if (!lc?.id) continue;
      const cur = coordMap.get(lc.id);
      if (cur && !cur.phone && lc.phone && cur.hasPhone) {
        coordMap.set(lc.id, { ...cur, phone: lc.phone });
      }
    }
  }

  const merged = Array.from(coordMap.values());
  if (expressRespondedOk && merged.length > expressCoords.length) {
    fetch('/api/sync-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coordinators: merged })
    }).catch(() => {});
  }

  if (merged.length > 0 || expressRespondedOk) {
    saveLocalCachedCoordinators(merged);
  }
  return merged.length > 0 ? merged : cached;
}

export async function saveCoordinator(
  coordData: Partial<Coordinator> & { password?: string }
): Promise<{ coordinator: Coordinator; coordinators: Coordinator[] }> {
  const res = await fetch('/api/coordinators', {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(coordData)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo guardar el coordinador.');
  }

  const coordinators = Array.isArray(data.coordinators)
    ? data.coordinators.map(sanitizeCoordinatorClient)
    : getLocalCachedCoordinators();
  const coordinator = sanitizeCoordinatorClient(data.coordinator);
  saveLocalCachedCoordinators(coordinators);
  syncCoordinatorsDirectoryToCloud(coordinators).catch(() => {});

  return { coordinator, coordinators };
}

export async function deleteCoordinator(id: string): Promise<Coordinator[]> {
  const res = await fetch(`/api/coordinators/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo eliminar el coordinador.');
  }
  const coordinators = Array.isArray(data.coordinators)
    ? data.coordinators.map(sanitizeCoordinatorClient)
    : getLocalCachedCoordinators().filter((c) => c.id !== id);
  saveLocalCachedCoordinators(coordinators);
  syncCoordinatorsDirectoryToCloud(coordinators).catch(() => {});

  // Also clear coordinatorId on cached technicians locally and in Firestore
  const currentTechs = getLocalCachedTechs();
  let techsChanged = false;
  const updatedTechs = currentTechs.map((t) => {
    if (t.coordinatorId === id) {
      techsChanged = true;
      const next = { ...t };
      delete next.coordinatorId;
      delete next.coordinatorName;
      if (!isFirestoreWritePaused()) {
        executeFirestoreWrite(() =>
          updateDoc(doc(db, 'technicians', t.id), {
            coordinatorId: deleteField(),
            coordinatorName: deleteField()
          })
        ).catch(() => {});
      }
      return next;
    }
    return t;
  });
  if (techsChanged) {
    saveLocalCachedTechs(updatedTechs);
  }

  return coordinators;
}

export async function authenticateCoordinatorByPhone(
  phone: string
): Promise<{ coordinator: Coordinator; token: string }> {
  const res = await fetch('/api/coordinators/login-phone', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Número de teléfono no encontrado.');
  }

  const coordinator = sanitizeCoordinatorClient(data.coordinator);
  const token = String(data.token || '');
  setCoordinatorSessionToken(token);
  return { coordinator, token };
}

export async function authenticateCoordinator(
  identifier: string,
  password: string
): Promise<{ coordinator: Coordinator; token: string }> {
  const res = await fetch('/api/coordinators/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Credenciales de coordinador incorrectas.');
  }

  const coordinator = sanitizeCoordinatorClient(data.coordinator);
  const token = String(data.token || '');
  setCoordinatorSessionToken(token);
  return { coordinator, token };
}

export async function logoutCoordinator(token?: string | null): Promise<void> {
  const tok = token || activeCoordinatorToken;
  setCoordinatorSessionToken(null);
  if (!tok) return;
  try {
    await fetch('/api/coordinators/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}` }
    });
  } catch {}
}

export async function fetchAdmins(): Promise<AdminUser[]> {
  try {
    const res = await fetch(`/api/admins?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Pragma: 'no-cache', 'Cache-Control': 'no-cache' }
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map(sanitizeAdminClient);
      }
    }
  } catch {}
  return [
    {
      id: 'admin-donato',
      name: 'Donato',
      roleLabel: 'Administrador de Estructura',
      phone: '',
      hasPhone: true,
      phoneHint: '••••03',
      avatarColor: '#4f46e5',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'admin-juan',
      name: 'Juan',
      roleLabel: 'Administrador',
      phone: '',
      hasPhone: false,
      phoneHint: '',
      avatarColor: '#0ea5e9',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];
}

export async function authenticateAdminByPhone(
  phone: string
): Promise<{ admin: AdminUser; token: string }> {
  const res = await fetch('/api/admins/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Número de teléfono no reconocido.');
  }
  const admin = sanitizeAdminClient(data.admin);
  const token = String(data.token || '');
  setAdminSessionToken(token);
  return { admin, token };
}

export async function setupAdminPhone(
  adminId: string,
  phone: string
): Promise<{ admin: AdminUser; token: string }> {
  const res = await fetch('/api/admins/setup-phone', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ adminId, phone })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo registrar el teléfono del administrador.');
  }
  const admin = sanitizeAdminClient(data.admin);
  const token = String(data.token || '');
  setAdminSessionToken(token);
  return { admin, token };
}

export async function updateMyAdminPhone(phone: string): Promise<AdminUser> {
  const res = await fetch('/api/admins/me/phone', {
    method: 'PUT',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ phone })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo actualizar tu número de teléfono.');
  }
  return sanitizeAdminClient(data.admin);
}

export async function logoutAdmin(token?: string | null): Promise<void> {
  const tok = token || activeAdminToken;
  setAdminSessionToken(null);
  if (!tok) return;
  try {
    await fetch('/api/admins/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tok}` }
    });
  } catch {}
}

export async function verifyAdminSessionToken(
  token: string
): Promise<{ status: 'valid'; admin: AdminUser } | { status: 'invalid' } | { status: 'network_error' }> {
  if (!token) return { status: 'invalid' };
  try {
    const res = await fetch(`/api/admins/me?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Pragma: 'no-cache' }
    });
    if (res.status === 401 || res.status === 403) return { status: 'invalid' };
    if (!res.ok) return { status: 'network_error' };
    const data = await res.json().catch(() => null);
    if (data?.admin?.id) {
      return { status: 'valid', admin: sanitizeAdminClient(data.admin) };
    }
    return { status: 'network_error' };
  } catch {
    return { status: 'network_error' };
  }
}

export async function verifyCoordinatorSessionToken(
  token: string
): Promise<{ status: 'valid'; coordinator: Coordinator } | { status: 'invalid' } | { status: 'network_error' }> {
  if (!token) return { status: 'invalid' };
  try {
    const res = await fetch(`/api/coordinators/me?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Pragma: 'no-cache' }
    });
    if (res.status === 401 || res.status === 403) return { status: 'invalid' };
    if (!res.ok) return { status: 'network_error' };
    const data = await res.json().catch(() => null);
    if (data?.coordinator?.id) {
      return { status: 'valid', coordinator: sanitizeCoordinatorClient(data.coordinator) };
    }
    return { status: 'network_error' };
  } catch {
    return { status: 'network_error' };
  }
}

export async function fetchTaskAdminContact(
  taskId: string,
  techId?: string
): Promise<{ adminId?: string; adminName?: string; phone?: string } | null> {
  try {
    const qs = techId ? `?techId=${encodeURIComponent(techId)}` : '';
    const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/admin-contact${qs}`, {
      headers: getAuthHeaders(),
      cache: 'no-store'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchParts(): Promise<Part[]> {
  try {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    await withTimeout(ensureCloudSeeded().catch(() => {}), 3000, undefined);

    let expressRespondedOk = false;
    const fetchExpressParts = async (): Promise<Part[]> => {
      try {
        const res = await fetch(`/api/parts?_t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Pragma': 'no-cache', 'Cache-Control': 'no-cache' }
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            expressRespondedOk = true;
            return data as Part[];
          }
        }
      } catch {}
      return [];
    };

    const [snapshot, expressParts] = await Promise.all([
      withTimeout(getDocs(partsCollection).catch(() => null), 4500, null),
      fetchExpressParts()
    ]);

    const partMap = new Map<string, Part>();
    for (const ep of expressParts) {
      if (ep?.id) partMap.set(ep.id, ep);
    }

    if (snapshot && !snapshot.empty) {
      snapshot.forEach((d) => {
        const p = d.data() as Part;
        if (p?.id) {
          const existing = partMap.get(p.id);
          if (!existing) {
            partMap.set(p.id, p);
          } else {
            const eTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
            const cTime = new Date(p.updatedAt || p.createdAt || 0).getTime();
            partMap.set(p.id, cTime >= eTime ? p : existing);
          }
        }
      });
    }

    if (partMap.size > 0 || (snapshot && !snapshot.metadata.fromCache) || expressRespondedOk) {
      const parts = Array.from(partMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      saveLocalCachedParts(parts);
      return parts;
    }
  } catch (cloudErr) {
    console.warn('fetchParts fallback:', cloudErr);
  }
  return getLocalCachedParts();
}

export async function savePart(part: Partial<Part>): Promise<Part> {
  const current = getLocalCachedParts();
  const partId = part.id || `part-${Date.now().toString().slice(-6)}`;
  const existing = current.find((p) => p.id === partId);
  const now = new Date().toISOString();
  const cleanCode = (part.code || existing?.code || 'REP-001').trim().toUpperCase();
  const cleanName = (part.name || existing?.name || 'Nueva Pieza').trim();
  const cleanCategory = part.category || existing?.category || 'General';
  const cleanUnit = part.unit || existing?.unit || 'pza';

  const previousStock = existing ? Number(existing.stock || 0) : 0;
  const resolvedStock = Math.max(0, Number(part.stock !== undefined ? part.stock : previousStock));

  const parsedIncomingPrice =
    part.price !== undefined && part.price !== null && !Number.isNaN(Number(part.price))
      ? Math.max(0, Number(Number(part.price).toFixed(2)))
      : undefined;
  const existingPrice =
    existing?.price !== undefined && existing?.price !== null && !Number.isNaN(Number(existing.price))
      ? Number(existing.price)
      : undefined;
  const resolvedPrice = parsedIncomingPrice !== undefined ? parsedIncomingPrice : existingPrice;
  const priceChanged =
    parsedIncomingPrice !== undefined &&
    (existingPrice === undefined || Math.abs(parsedIncomingPrice - existingPrice) > 0.0001);
  const resolvedPriceUpdatedAt = priceChanged ? now : (part.priceUpdatedAt || existing?.priceUpdatedAt);

  const resolvedIsDuplicate =
    part.isDuplicateCode !== undefined ? Boolean(part.isDuplicateCode) : Boolean(existing?.isDuplicateCode);
  const resolvedPrimaryCode = resolvedIsDuplicate
    ? (part.primaryPartCode !== undefined
        ? part.primaryPartCode
        : existing?.primaryPartCode || ''
      )
        .trim()
        .toUpperCase()
    : '';
  const resolvedPrimaryId = resolvedIsDuplicate
    ? (part.primaryPartId !== undefined ? part.primaryPartId : existing?.primaryPartId || '').trim()
    : '';

  // Build / append bounded stock entry history with exact date & time whenever new stock arrives
  const existingHistory = Array.isArray(part.stockHistory)
    ? [...part.stockHistory]
    : Array.isArray(existing?.stockHistory)
    ? [...existing.stockHistory]
    : [];
  let updatedHistory = existingHistory;
  let resolvedLastStockAddedAt = part.lastStockAddedAt || existing?.lastStockAddedAt;
  let resolvedLastStockAddedQty =
    part.lastStockAddedQty !== undefined ? part.lastStockAddedQty : existing?.lastStockAddedQty;

  const isBrandNew = !existing;
  const stockIncreaseDelta = isBrandNew ? resolvedStock : resolvedStock - previousStock;

  if (stockIncreaseDelta > 0) {
    const entryNote = (part.stockEntryNote || '').trim() || (isBrandNew ? 'Ingreso inicial de pieza nueva' : 'Ingreso de nuevo stock');
    const entryAuthor = (part.stockEntryAuthor || '').trim() || 'Administrador';
    const newEntry = {
      id: `se-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      partId,
      partCode: cleanCode,
      partName: cleanName,
      category: cleanCategory,
      unit: cleanUnit,
      quantityAdded: stockIncreaseDelta,
      previousStock,
      newStock: resolvedStock,
      ...(resolvedPrice !== undefined && resolvedPrice > 0
        ? {
            unitPrice: resolvedPrice,
            totalCost: Number((stockIncreaseDelta * resolvedPrice).toFixed(2))
          }
        : {}),
      entryType: (isBrandNew ? 'new_part' : 'restock') as 'new_part' | 'restock' | 'initial_stock',
      note: entryNote,
      addedBy: entryAuthor,
      enteredAt: now
    };
    updatedHistory = [newEntry, ...existingHistory].slice(0, 60);
    resolvedLastStockAddedAt = now;
    resolvedLastStockAddedQty = stockIncreaseDelta;
  }

  const newOrUpdatedPart: Part = {
    id: partId,
    code: cleanCode,
    name: cleanName,
    category: cleanCategory,
    stock: resolvedStock,
    unit: cleanUnit,
    ...(resolvedPrice !== undefined ? { price: resolvedPrice } : {}),
    ...(resolvedPriceUpdatedAt ? { priceUpdatedAt: resolvedPriceUpdatedAt } : {}),
    description: part.description !== undefined ? part.description : (existing?.description || ''),
    isDuplicateCode: resolvedIsDuplicate,
    primaryPartCode: resolvedPrimaryCode,
    primaryPartId: resolvedPrimaryId,
    ...(resolvedLastStockAddedAt ? { lastStockAddedAt: resolvedLastStockAddedAt } : {}),
    ...(resolvedLastStockAddedQty !== undefined ? { lastStockAddedQty: resolvedLastStockAddedQty } : {}),
    stockHistory: updatedHistory,
    createdAt: existing?.createdAt || part.createdAt || now,
    updatedAt: now
  };

  // 1. Firestore Cloud
  if (isFirestoreWritePaused()) {
    markPendingSync('partIds', partId);
  } else {
    try {
      const docRef = doc(db, 'parts', partId);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(newOrUpdatedPart), { merge: true }));
      clearPendingSync('partIds', partId);
    } catch (cloudErr) {
      markPendingSync('partIds', partId);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore part save error (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.WRITE, `parts/${partId}`));
      }
    }
  }

  // 2. Backend
  try {
    await fetch('/api/parts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newOrUpdatedPart)
    });
  } catch (err) {}

  const exists = current.some((p) => p.id === partId);
  const updated = exists
    ? current.map((p) => (p.id === partId ? newOrUpdatedPart : p))
    : [...current, newOrUpdatedPart];

  updated.sort((a, b) => a.name.localeCompare(b.name));
  saveLocalCachedParts(updated);
  return newOrUpdatedPart;
}

export async function deletePart(id: string): Promise<void> {
  const current = getLocalCachedParts();
  const targetPart = current.find((p) => p.id === id);

  // 1. Firestore Cloud
  if (!isFirestoreWritePaused()) {
    try {
      const docRef = doc(db, 'parts', id);
      await executeFirestoreWrite(() => deleteDoc(docRef));
    } catch (cloudErr) {
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore part delete error:', cloudErr);
      }
    }
  }

  // 2. Backend
  try {
    await fetch(`/api/parts/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  } catch (err) {}

  // 3. Local Cache
  const filtered = current.filter((p) => p.id !== id && (!targetPart?.code || p.code !== targetPart.code));
  saveLocalCachedParts(filtered);
}

export async function resetAllPartsStock(): Promise<Part[]> {
  const current = getLocalCachedParts();
  const now = new Date().toISOString();

  // 1. Update Firestore in batches
  if (!isFirestoreWritePaused()) {
    try {
      const snap = await getDocs(partsCollection);
      if (!snap.empty) {
        let currentBatch = writeBatch(db);
        let count = 0;
        for (const d of snap.docs) {
          currentBatch.update(doc(db, 'parts', d.id), { stock: 0, updatedAt: now });
          count++;
          if (count >= 400) {
            await executeFirestoreWrite(() => currentBatch.commit());
            currentBatch = writeBatch(db);
            count = 0;
          }
        }
        if (count > 0) {
          await executeFirestoreWrite(() => currentBatch.commit());
        }
      }
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore reset parts stock error:', err);
      }
    }
  }

  // 2. Call backend
  try {
    await fetch('/api/parts/reset-all-stock', { method: 'POST' });
  } catch {}

  // 3. Local Cache
  const updated = current.map((p) => ({
    ...p,
    stock: 0,
    updatedAt: now
  }));
  saveLocalCachedParts(updated);
  return updated;
}


export interface TaskUsedPartsResult {
  task: Task;
  parts: Part[];
  stockAlerts: string[];
}

export async function updateTaskUsedParts(
  taskId: string,
  usedParts: UsedPart[],
  authorName?: string
): Promise<(Task & { updatedParts?: Part[]; stockAlerts?: string[] }) | null> {
  const canonicalId = normalizeTaskId(taskId);
  const currentTasks = getLocalCachedTasks();
  let existing = currentTasks.find((t) => normalizeTaskId(t.id) === canonicalId || t.id === taskId);
  if (!existing) {
    existing = (await fetchTaskById(taskId)) || undefined;
  }
  if (existing && isTaskCompleted(existing.status)) {
    throw new Error('Esta orden de trabajo ya fue cerrada. Nadie puede agregar, quitar o modificar piezas.');
  }
  const partsList: UsedPart[] = Array.isArray(usedParts) ? usedParts : [];
  const previousParts: UsedPart[] = Array.isArray(existing?.usedParts) ? existing.usedParts : [];

  // Calculate delta for each part:
  // delta > 0: technician took additional units from stock (subtract from stock)
  // delta < 0: technician reduced or returned units (add back to stock)
  const deltas = new Map<string, { code: string; partId?: string; delta: number }>();

  for (const p of previousParts) {
    if (p.source === 'external') continue;
    const code = (p.code || '').trim().toUpperCase();
    if (code) {
      const prev = deltas.get(code);
      if (prev) {
        prev.delta -= Number(p.quantity || 0);
      } else {
        deltas.set(code, { code, partId: p.partId, delta: -Number(p.quantity || 0) });
      }
    }
  }

  for (const p of partsList) {
    if (p.source === 'external') continue;
    const code = (p.code || '').trim().toUpperCase();
    if (code) {
      const prev = deltas.get(code);
      if (prev) {
        prev.delta += Number(p.quantity || 0);
      } else {
        deltas.set(code, { code, partId: p.partId, delta: Number(p.quantity || 0) });
      }
    }
  }

  // Update general parts stock in memory, localStorage, and Firestore
  const currentParts = getLocalCachedParts();
  const stockAlerts: string[] = [];
  let partsChanged = false;

  const updatedParts = currentParts.map((catPart) => {
    const code = (catPart.code || '').trim().toUpperCase();
    const item = deltas.get(code) || (catPart.id ? Array.from(deltas.values()).find((d) => d.partId === catPart.id) : undefined);

    if (item && item.delta !== 0) {
      partsChanged = true;
      const oldStock = Number(catPart.stock !== undefined ? catPart.stock : 0);
      const newStock = Math.max(0, oldStock - item.delta);
      const modifiedPart: Part = {
        ...catPart,
        stock: newStock,
        updatedAt: new Date().toISOString()
      };

      if (newStock === 0 && oldStock > 0) {
        stockAlerts.push(`¡La pieza [${catPart.code}] "${catPart.name}" ha llegado a 0 existencias en almacén!`);
      }

      // Update in Cloud Firestore
      if (isFirestoreWritePaused()) {
        markPendingSync('partIds', catPart.id);
      } else {
        try {
          const partRef = doc(db, 'parts', catPart.id);
          executeFirestoreWrite(() => setDoc(partRef, sanitizeForFirestore(modifiedPart), { merge: true })).catch(() => {
            markPendingSync('partIds', catPart.id);
          });
        } catch (err) {
          markPendingSync('partIds', catPart.id);
        }
      }

      return modifiedPart;
    }
    return catPart;
  });

  if (partsChanged) {
    saveLocalCachedParts(updatedParts);
  }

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

  const internalList = partsList.filter((p) => p.source !== 'external');
  const externalList = partsList.filter((p) => p.source === 'external');
  const logUser = authorName || 'Técnico';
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
    logMessage += ` | ⚠️ ALERTA DE STOCK: ${stockAlerts.join(' - ')}`;
  }

  const newLog = {
    id: `log-${Date.now()}`,
    taskId,
    author: logUser,
    message: logMessage,
    timestamp: new Date().toISOString()
  };

  const updated: Task = existing
    ? {
        ...existing,
        usedParts: partsList,
        materialsUsed: summary || existing.materialsUsed || '',
        logs: [...(existing.logs || []), newLog],
        updatedAt: new Date().toISOString()
      }
    : ({
        id: taskId,
        usedParts: partsList,
        materialsUsed: summary,
        logs: [newLog],
        updatedAt: new Date().toISOString()
      } as Task);

  // 1. Update task in Cloud Firestore
  const targetDocId = firestoreDocIdMap.get(canonicalId) || existing?.id || taskId;
  if (isFirestoreWritePaused()) {
    markPendingSync('taskIds', canonicalId);
  } else {
    try {
      const docRef = doc(db, 'tasks', targetDocId);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(updated), { merge: true }));
      clearPendingSync('taskIds', taskId);
      clearPendingSync('taskIds', canonicalId);
    } catch (cloudErr) {
      markPendingSync('taskIds', canonicalId);
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(cloudErr);
      } else {
        console.warn('Firestore update used parts error (queued for cloud retry):', buildFirestoreErrorInfo(cloudErr, OperationType.UPDATE, `tasks/${targetDocId}`));
      }
    }
  }

  // 2. Backend update
  try {
    const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}/used-parts`, {
      method: 'PUT',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ usedParts: partsList, authorName: logUser })
    });
    if (res.status === 403) {
      throw new Error('ORDER_CLOSED_IMMUTABLE');
    }
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.parts) && data.parts.length > 0) {
        saveLocalCachedParts(data.parts);
      }
      if (Array.isArray(data.stockAlerts) && data.stockAlerts.length > 0) {
        for (const a of data.stockAlerts) {
          if (!stockAlerts.includes(a)) stockAlerts.push(a);
        }
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'ORDER_CLOSED_IMMUTABLE') {
      throw err;
    }
  }

  // 3. Cache update
  saveLocalCachedTasks(
    currentTasks.map((t) => (normalizeTaskId(t.id) === canonicalId || t.id === taskId ? updated : t))
  );

  const resultWithExtras = Object.assign(updated, {
    updatedParts,
    stockAlerts
  });

  return resultWithExtras;
}

export async function sendTVBroadcast(message: string, type: 'info' | 'warning' | 'urgent' = 'info', durationSeconds = 300): Promise<BroadcastMessage> {
  const alertMsg: BroadcastMessage = {
    id: `bc-${Date.now()}`,
    message: message || 'Anuncio importante',
    type: type || 'urgent',
    createdAt: new Date().toISOString(),
    durationSeconds
  };

  // 1. Firestore Cloud
  if (!isFirestoreWritePaused()) {
    try {
      const docRef = doc(db, 'system', 'broadcast');
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(alertMsg)));
    } catch (cloudErr) {
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) markFirestoreQuotaExhausted(cloudErr);
    }
  }

  // 2. Backend
  try {
    await fetch('/api/broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, type, durationSeconds })
    });
  } catch (err) {}

  try {
    localStorage.setItem(CACHE_BROADCAST_KEY, JSON.stringify(alertMsg));
  } catch {}
  return alertMsg;
}

export async function clearTVBroadcast(): Promise<void> {
  // 1. Firestore Cloud
  if (!isFirestoreWritePaused()) {
    try {
      const docRef = doc(db, 'system', 'broadcast');
      await executeFirestoreWrite(() => deleteDoc(docRef));
    } catch (cloudErr) {
      if (isQuotaExhaustedError(cloudErr) || cloudErr instanceof FirestoreQuotaPausedError) markFirestoreQuotaExhausted(cloudErr);
    }
  }

  // 2. Backend
  try {
    await fetch('/api/broadcast/active', {
      method: 'DELETE'
    });
  } catch (err) {}
  try {
    localStorage.removeItem(CACHE_BROADCAST_KEY);
  } catch {}
}

export async function fetchActiveBroadcast(): Promise<BroadcastMessage | null> {
  try {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    const docRef = doc(db, 'system', 'broadcast');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as BroadcastMessage;
      const ageMs = Date.now() - new Date(data.createdAt).getTime();
      if (ageMs < (data.durationSeconds || 300) * 1000) {
        return data;
      }
    }
  } catch (cloudErr) {}

  try {
    const res = await fetch(`/api/broadcast/active?_t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Pragma': 'no-cache', 'Cache-Control': 'no-cache' }
    });
    if (res.ok) {
      const data = await res.json();
      return data.broadcast || null;
    }
  } catch (err) {}

  try {
    const cached = localStorage.getItem(CACHE_BROADCAST_KEY);
    if (cached) return JSON.parse(cached);
  } catch {}
  return null;
}

// Realtime listeners using Firestore onSnapshot + SSE fallback
export function setupSSEEventListener(callbacks: SSECallbacks): () => void {
  let isClosedManually = false;
  callbacks.onConnectionChange?.(true);

  // 1. Listen directly to Firestore cloud collections in real-time
  let unsubTasks: (() => void) | null = null;
  let unsubTombstones: (() => void) | null = null;
  let unsubTechs: (() => void) | null = null;
  let unsubCoordinators: (() => void) | null = null;
  let unsubParts: (() => void) | null = null;
  let unsubBroadcast: (() => void) | null = null;
  let eventSource: EventSource | null = null;
  let retryTimer: any = null;

  function connectSSE() {
    if (isClosedManually || typeof EventSource === 'undefined') return;

    try {
      if (eventSource) {
        try { eventSource.close(); } catch {}
      }

      eventSource = new EventSource('/api/events');

      eventSource.onopen = () => {
        callbacks.onConnectionChange?.(true);
      };

      eventSource.addEventListener('connected', () => {
        callbacks.onConnectionChange?.(true);
      });

      eventSource.addEventListener('init_sync', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (Array.isArray(data.tasks)) {
            const cached = getLocalCachedTasks();
            const merged = deduplicateTasks(
              [...cached, ...data.tasks].filter((t: Task) => t?.id && !isTaskDeleted(t.id))
            );
            saveLocalCachedTasks(merged);
          }
          if (Array.isArray(data.parts)) {
            saveLocalCachedParts(data.parts);
            callbacks.onPartsUpdated?.(data.parts);
          }
          if (Array.isArray(data.admins)) {
            callbacks.onAdminsUpdated?.(data.admins.map(sanitizeAdminClient));
          }
          if (Array.isArray(data.technicians)) {
            const cachedTechs = getLocalCachedTechs();
            const techMap = new Map<string, Technician>();
            for (const ct of cachedTechs) {
              if (ct?.id && !isTechDeleted(ct.id)) techMap.set(ct.id, ct);
            }
            for (const dt of data.technicians) {
              if (dt?.id && !isTechDeleted(dt.id)) {
                const clean = sanitizeTechnicianRecord(dt);
                const prev = techMap.get(clean.id);
                techMap.set(clean.id, prev ? { ...prev, ...clean } : clean);
              }
            }
            const mergedTechs = Array.from(techMap.values());
            if (mergedTechs.length > 0) {
              saveLocalCachedTechs(mergedTechs);
            }
            data.technicians = mergedTechs;
          }
          if (Array.isArray(data.coordinators)) {
            const cachedCoords = getLocalCachedCoordinators();
            const incomingCoords = data.coordinators.map(sanitizeCoordinatorClient);
            const effectiveCoords = incomingCoords.length > 0 ? incomingCoords : cachedCoords;
            if (effectiveCoords.length > 0) {
              saveLocalCachedCoordinators(effectiveCoords);
              callbacks.onCoordinatorsUpdated?.(effectiveCoords);
            }
            data.coordinators = effectiveCoords;
          }
          callbacks.onInitSync?.(data);
        } catch (err) {}
      });

      eventSource.addEventListener('task_created', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data?.task?.id && !isTaskDeleted(data.task.id)) {
            const cached = getLocalCachedTasks();
            saveLocalCachedTasks(deduplicateTasks([data.task, ...cached]));
          }
          callbacks.onTaskCreated?.(data.task);
        } catch (err) {}
      });

      eventSource.addEventListener('task_updated', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data?.task?.id && !isTaskDeleted(data.task.id)) {
            const canId = normalizeTaskId(data.task.id);
            const cached = getLocalCachedTasks();
            const idx = cached.findIndex((t) => normalizeTaskId(t.id) === canId);
            const nextCached = idx >= 0
              ? cached.map((t, i) => (i === idx ? mergeTasksSafely(t, data.task) : t))
              : [data.task, ...cached];
            saveLocalCachedTasks(nextCached);
          }
          callbacks.onTaskUpdated?.(data.task, data.previousStatus);
        } catch (err) {}
      });

      eventSource.addEventListener('task_deleted', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data?.taskId) {
            recordTaskDeletedLocally(data.taskId);
            saveLocalCachedTasks(getLocalCachedTasks());
          }
          callbacks.onTaskDeleted?.(data.taskId, data.taskTitle);
        } catch (err) {}
      });

      eventSource.addEventListener('log_added', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data?.taskId && data?.log && !isTaskDeleted(data.taskId)) {
            const canId = normalizeTaskId(data.taskId);
            const cached = getLocalCachedTasks();
            saveLocalCachedTasks(
              cached.map((t) => {
                if (normalizeTaskId(t.id) !== canId) return t;
                const currentLogs = Array.isArray(t.logs) ? t.logs : [];
                if (currentLogs.some((l) => l.id === data.log.id)) return t;
                return { ...t, logs: [...currentLogs, data.log], updatedAt: data.log.timestamp || t.updatedAt };
              })
            );
          }
          callbacks.onLogAdded?.(data.taskId, data.log);
        } catch (err) {}
      });

      eventSource.addEventListener('technicians_updated', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (Array.isArray(data?.deletedTechIds)) {
            for (const delId of data.deletedTechIds) {
              if (delId) recordTechDeletedLocally(String(delId));
            }
          }
          if (Array.isArray(data?.technicians)) {
            const cached = getLocalCachedTechs();
            const map = new Map<string, Technician>();
            for (const ct of cached) {
              if (ct?.id && !isTechDeleted(ct.id)) map.set(ct.id, ct);
            }
            for (const it of data.technicians) {
              if (it?.id && !isTechDeleted(it.id)) {
                const clean = sanitizeTechnicianRecord(it);
                const prev = map.get(clean.id);
                map.set(clean.id, prev ? { ...prev, ...clean } : clean);
              }
            }
            const merged = Array.from(map.values());
            saveLocalCachedTechs(merged);
            callbacks.onTechniciansUpdated?.(merged);
          }
        } catch (err) {}
      });

      eventSource.addEventListener('admins_updated', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (Array.isArray(data.admins)) {
            callbacks.onAdminsUpdated?.(data.admins.map(sanitizeAdminClient));
          }
        } catch (err) {}
      });

      eventSource.addEventListener('coordinators_updated', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (Array.isArray(data.coordinators)) {
            const cleaned = data.coordinators.map(sanitizeCoordinatorClient);
            if (cleaned.length > 0 || getLocalCachedCoordinators().length === 0) {
              saveLocalCachedCoordinators(cleaned);
              callbacks.onCoordinatorsUpdated?.(cleaned);
            }
          }
        } catch (err) {}
      });

      eventSource.addEventListener('parts_updated', (e) => {
        try {
          const data = JSON.parse(e.data);
          if (Array.isArray(data.parts)) {
            saveLocalCachedParts(data.parts);
            callbacks.onPartsUpdated?.(data.parts);
          }
        } catch (err) {}
      });

      eventSource.addEventListener('tv_broadcast', (e) => {
        try {
          const data = JSON.parse(e.data);
          callbacks.onTVBroadcast?.(data);
        } catch (err) {}
      });

      eventSource.addEventListener('tv_broadcast_cleared', () => {
        callbacks.onTVBroadcastCleared?.();
      });

      eventSource.onerror = () => {
        if (eventSource) {
          try { eventSource.close(); } catch {}
        }
        if (!isClosedManually) {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(connectSSE, 3000);
        }
      };
    } catch (err) {}
  }

  (async () => {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    if (isClosedManually) return;

    try {
      ensureCloudSeeded();

      // Real-time tombstone listener: explicit deletes (button click) propagate cleanly to all devices
      const tombstoneDocRef = doc(db, 'system', 'tombstones');
      unsubTombstones = onSnapshot(
        tombstoneDocRef,
        (snap) => {
          if (isClosedManually || !snap.exists()) return;
          const data = snap.data();
          if (Array.isArray(data?.deletedTaskIds)) {
            let changed = false;
            for (const delId of data.deletedTaskIds) {
              if (delId && !isTaskDeleted(delId)) {
                recordTaskDeletedLocally(delId);
                changed = true;
              }
            }
            if (changed) {
              const remaining = getLocalCachedTasks();
              saveLocalCachedTasks(remaining);
              callbacks.onTasksUpdated?.(remaining);
            }
          }
          if (Array.isArray(data?.deletedTechIds)) {
            let techChanged = false;
            for (const delId of data.deletedTechIds) {
              if (delId && !isTechDeleted(delId)) {
                recordTechDeletedLocally(delId);
                techChanged = true;
              }
            }
            if (techChanged) {
              const remainingTechs = getLocalCachedTechs();
              saveLocalCachedTechs(remainingTechs);
              callbacks.onTechniciansUpdated?.(remainingTechs);
            }
          }
        },
        () => {}
      );

      unsubTasks = onSnapshot(
        tasksCollection,
        (snapshot) => {
          if (isClosedManually) return;
          const tasksMap = new Map<string, Task>();
          snapshot.forEach((d) => {
            const task = d.data() as Task;
            const docId = d.id;
            const effectiveId = task.id || docId;
            if (!isTaskDeleted(effectiveId) && !isTaskDeleted(docId)) {
              const canonical = normalizeTaskId(effectiveId);
              firestoreDocIdMap.set(canonical, docId);
              const taskObj: Task = { ...task, id: effectiveId };
              const existing = tasksMap.get(canonical);
              if (!existing) {
                tasksMap.set(canonical, taskObj);
              } else {
                tasksMap.set(canonical, mergeTasksSafely(existing, taskObj));
              }
            }
          });

          // Preserve any non-deleted local task & unsynced edits/logs in memory without firing cascading writes from onSnapshot
          const pending = getPendingSyncState();
          const localCache = getLocalCachedTasks();
          const missingNonPendingIds: Task[] = [];

          for (const lt of localCache) {
            if (!lt?.id || isTaskDeleted(lt.id)) continue;
            const canonicalLtId = normalizeTaskId(lt.id);
            const existingCloud = tasksMap.get(canonicalLtId);
            if (!existingCloud) {
              tasksMap.set(canonicalLtId, lt);
              if (!pending.taskIds.some((pid) => pid === lt.id || normalizeTaskId(pid) === canonicalLtId) && !snapshot.metadata.fromCache) {
                missingNonPendingIds.push(lt);
              }
            } else {
              const cloudLogIds = new Set((existingCloud.logs || []).map((l) => l.id));
              const hasMissingLogs = (lt.logs || []).some((l) => l?.id && !cloudLogIds.has(l.id));
              const ltTime = new Date(lt.updatedAt || 0).getTime();
              const cloudTime = new Date(existingCloud.updatedAt || 0).getTime();
              const localNewer = ltTime > cloudTime;
              if (
                pending.taskIds.some((pid) => pid === lt.id || normalizeTaskId(pid) === canonicalLtId) ||
                hasMissingLogs ||
                localNewer
              ) {
                tasksMap.set(canonicalLtId, mergeTasksSafely(existingCloud, lt));
              }
            }
          }

          // Only verify tombstones for missing tasks (read-only) so deletions on other devices propagate cleanly
          if (missingNonPendingIds.length > 0) {
            getDeletedTaskIdsFromFirestore()
              .then((cloudTombstones) => {
                if (isClosedManually) return;
                let tombstonedAny = false;
                for (const mt of missingNonPendingIds) {
                  if (cloudTombstones.has(mt.id) || cloudTombstones.has(normalizeTaskId(mt.id))) {
                    recordTaskDeletedLocally(mt.id);
                    tombstonedAny = true;
                  }
                }
                if (tombstonedAny) {
                  const updatedRemaining = getLocalCachedTasks();
                  saveLocalCachedTasks(updatedRemaining);
                  callbacks.onTasksUpdated?.(updatedRemaining);
                }
              })
              .catch(() => {});
          }

          const tasks = deduplicateTasks(Array.from(tasksMap.values()));
          tasks.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          saveLocalCachedTasks(tasks);
          callbacks.onTasksUpdated?.(tasks);
          callbacks.onConnectionChange?.(true);

          // If Firestore snapshot arrived empty (e.g. DB reset), immediately reconcile with Express backend
          // so freshly opened mobile or TV screens never miss orders saved on Express.
          if (snapshot.empty && !snapshot.metadata.fromCache) {
            fetchExpressTasksSafe()
              .then((expressTasks) => {
                if (isClosedManually || expressTasks.length === 0) return;
                const currentCached = getLocalCachedTasks();
                const combined = deduplicateTasks(
                  [...currentCached, ...expressTasks].filter((t) => t?.id && !isTaskDeleted(t.id))
                );
                combined.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
                saveLocalCachedTasks(combined);
                callbacks.onTasksUpdated?.(combined);
              })
              .catch(() => {});
          }
        },
        (err) => {
          console.warn('Firestore realtime tasks listener fallback:', err);
        }
      );

      unsubTechs = onSnapshot(
        techsCollection,
        (snapshot) => {
          if (isClosedManually) return;
          const techMap = new Map<string, Technician>();
          snapshot.forEach((d) => {
            const raw = d.data() as Technician;
            const effectiveId = raw?.id || d.id;
            if (!effectiveId || isTechDeleted(effectiveId) || isTechDeleted(d.id)) return;
            techMap.set(effectiveId, sanitizeTechnicianRecord({ ...raw, id: effectiveId }));
          });

          // Preserve non-deleted local cached technicians (pending writes or Express-only)
          const localCached = getLocalCachedTechs();
          for (const lt of localCached) {
            if (lt?.id && !isTechDeleted(lt.id) && !techMap.has(lt.id)) {
              techMap.set(lt.id, lt);
            }
          }

          const techs = Array.from(techMap.values());
          if (techs.length > 0 || !snapshot.metadata.fromCache) {
            techs.sort((a, b) => {
              if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
              const indexA = (initialDatabaseData.technicians as any[]).findIndex((t) => t.id === a.id);
              const indexB = (initialDatabaseData.technicians as any[]).findIndex((t) => t.id === b.id);
              if (indexA !== -1 && indexB !== -1) return indexA - indexB;
              return a.name.localeCompare(b.name);
            });
            saveLocalCachedTechs(techs);
            callbacks.onTechniciansUpdated?.(techs);
            if (techs.length > 0) {
              fetch('/api/sync-backup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  technicians: techs,
                  deletedTechIds: Array.from(localDeletedTechIds)
                })
              }).catch(() => {});
            }
          }
        },
        (err) => {
          console.warn('Firestore realtime techs listener fallback:', err);
        }
      );

      const coordsDocRef = doc(db, 'system', 'coordinators_directory');
      unsubCoordinators = onSnapshot(
        coordsDocRef,
        (snap) => {
          if (isClosedManually || !snap.exists()) return;
          const arr = snap.data()?.coordinators;
          if (Array.isArray(arr)) {
            const localCoords = getLocalCachedCoordinators();
            const cleaned = arr.map((raw) => {
              const c = sanitizeCoordinatorClient(raw);
              const localMatch = localCoords.find((lc) => lc.id === c.id);
              return !c.phone && c.hasPhone && localMatch?.phone ? { ...c, phone: localMatch.phone } : c;
            });
            saveLocalCachedCoordinators(cleaned);
            callbacks.onCoordinatorsUpdated?.(cleaned);
          }
        },
        () => {}
      );

      unsubParts = onSnapshot(
        partsCollection,
        (snapshot) => {
          if (isClosedManually) return;
          const parts: Part[] = [];
          snapshot.forEach((d) => {
            parts.push(d.data() as Part);
          });
          // Never overwrite cached parts with [] if Firestore resets empty
          if (parts.length > 0) {
            parts.sort((a, b) => a.name.localeCompare(b.name));
            saveLocalCachedParts(parts);
            callbacks.onPartsUpdated?.(parts);
          }
        },
        (err) => {
          console.warn('Firestore realtime parts listener fallback:', err);
        }
      );

      const broadcastDocRef = doc(db, 'system', 'broadcast');
      unsubBroadcast = onSnapshot(
        broadcastDocRef,
        (snap) => {
          if (isClosedManually) return;
          if (snap.exists()) {
            const bc = snap.data() as BroadcastMessage;
            const ageMs = Date.now() - new Date(bc.createdAt).getTime();
            if (ageMs < (bc.durationSeconds || 300) * 1000) {
              callbacks.onTVBroadcast?.(bc);
            } else {
              callbacks.onTVBroadcastCleared?.();
            }
          } else {
            callbacks.onTVBroadcastCleared?.();
          }
        },
        () => {}
      );
    } catch (e) {
      console.warn('Firestore onSnapshot init error:', e);
    }

    connectSSE();
  })();

  return () => {
    isClosedManually = true;
    if (unsubTasks) unsubTasks();
    if (unsubTombstones) unsubTombstones();
    if (unsubTechs) unsubTechs();
    if (unsubCoordinators) unsubCoordinators();
    if (unsubParts) unsubParts();
    if (unsubBroadcast) unsubBroadcast();
    if (retryTimer) clearTimeout(retryTimer);
    if (eventSource) {
      try { eventSource.close(); } catch {}
    }
  };
}

// =========================================================================
// MÓDULO DE MANTENIMIENTO DE MÁQUINAS Y EQUIPOS
// =========================================================================

const LOCAL_STORAGE_MACHINES_KEY = 'app_machines_v2';
const LOCAL_STORAGE_MAINTENANCES_KEY = 'app_machine_maintenances_v2';
const LOCAL_STORAGE_LOGS_KEY = 'app_machine_maintenance_logs_v2';

// Los 40 mantenimientos preventivos de las 10 máquinas están centralizados en machineData.ts


// Helper: Calcula la siguiente fecha según frecuencia
export function calculateNextMaintenanceDueDate(
  baseDateStr: string = new Date().toISOString().slice(0, 10),
  frequency: MachineMaintenanceFrequency
): string {
  const d = new Date(baseDateStr);
  if (isNaN(d.getTime())) {
    d.setTime(Date.now());
  }

  switch (frequency) {
    case 'semanal':
      d.setDate(d.getDate() + 7);
      break;
    case 'mensual':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'trimestral':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'anual':
      d.setFullYear(d.getFullYear() + 1);
      break;
  }

  return d.toISOString().slice(0, 10);
}

// Local storage helpers

export function getLocalCachedMachines(): Machine[] {
  if (typeof window === 'undefined') return DEFAULT_MACHINES;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_MACHINES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 10 && parsed.some((m) => m.code === 'MAQ-GL-01')) {
        return parsed;
      }
    }
  } catch {}
  saveLocalCachedMachines(DEFAULT_MACHINES);
  return DEFAULT_MACHINES;
}

export function saveLocalCachedMachines(machines: Machine[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_MACHINES_KEY, JSON.stringify(machines));
  } catch {}
}

export function getLocalCachedMaintenances(): MachineMaintenance[] {
  if (typeof window === 'undefined') return DEFAULT_MACHINE_MAINTENANCES;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_MAINTENANCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 20 && parsed.some((m) => m.machineCode === 'MAQ-GL-01')) {
        return parsed;
      }
    }
  } catch {}
  saveLocalCachedMaintenances(DEFAULT_MACHINE_MAINTENANCES);
  return DEFAULT_MACHINE_MAINTENANCES;
}

export function saveLocalCachedMaintenances(maints: MachineMaintenance[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_MAINTENANCES_KEY, JSON.stringify(maints));
  } catch {}
}

export function getLocalCachedLogs(): MachineMaintenanceLog[] {
  if (typeof window === 'undefined') return DEFAULT_MAINTENANCE_LOGS;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return DEFAULT_MAINTENANCE_LOGS;
}

export function saveLocalCachedLogs(logs: MachineMaintenanceLog[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_LOGS_KEY, JSON.stringify(logs));
  } catch {}
}

// Read-only cloud verification for machines collection — never runs automatic batch writes on boot
const MACHINES_SEEDED_LOCAL_KEY = 'tallertv_machines_seeded_verified_v1';
let isCloudMachinesSeeded = false;
let machinesSeedPromise: Promise<void> | null = null;
async function ensureMachinesSeeded() {
  if (isCloudMachinesSeeded || isFirestoreWritePaused()) return;
  if (typeof window !== 'undefined') {
    try {
      if (localStorage.getItem(MACHINES_SEEDED_LOCAL_KEY) === '1') {
        isCloudMachinesSeeded = true;
        return;
      }
    } catch {}
  }
  if (machinesSeedPromise) {
    await machinesSeedPromise;
    return;
  }

  machinesSeedPromise = (async () => {
    try {
      const metaRef = doc(db, 'system', 'metadata');
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists() && metaSnap.data()?.machinesInitialized) {
        isCloudMachinesSeeded = true;
        try { localStorage.setItem(MACHINES_SEEDED_LOCAL_KEY, '1'); } catch {}
        return;
      }

      const snap = await getDocs(machinesCollection);
      if (!snap.empty) {
        isCloudMachinesSeeded = true;
        try { localStorage.setItem(MACHINES_SEEDED_LOCAL_KEY, '1'); } catch {}
      }
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      }
    } finally {
      machinesSeedPromise = null;
    }
  })();

  await machinesSeedPromise;
}

// 1. Fetch Machines
export async function fetchMachines(): Promise<Machine[]> {
  try {
    await withTimeout(ensureMachinesSeeded().catch(() => {}), 3000, undefined);
    const snapshot = await withTimeout(getDocs(machinesCollection).catch(() => null), 4500, null);
    if (snapshot && !snapshot.empty) {
      const list: Machine[] = [];
      snapshot.forEach((d) => list.push(d.data() as Machine));
      list.sort((a, b) => a.name.localeCompare(b.name));
      saveLocalCachedMachines(list);
      return list;
    }
  } catch (err) {
    console.warn('Firestore fetchMachines error:', err);
  }
  return getLocalCachedMachines();
}

// 2. Save / Update Machine
export async function saveMachine(machineData: Partial<Machine>): Promise<Machine> {
  const current = getLocalCachedMachines();
  const id = machineData.id || `maq-${Date.now().toString().slice(-6)}`;
  const now = new Date().toISOString();
  const existing = current.find((m) => m.id === id);

  const cleanMachine: Machine = {
    id,
    name: (machineData.name || existing?.name || 'Nueva Máquina').trim(),
    code: (machineData.code || existing?.code || `MAQ-${Date.now().toString().slice(-4)}`).trim().toUpperCase(),
    category: machineData.category || existing?.category || 'Mantenimiento General',
    location: machineData.location || existing?.location || 'Taller Central',
    brand: machineData.brand !== undefined ? machineData.brand : (existing?.brand || ''),
    model: machineData.model !== undefined ? machineData.model : (existing?.model || ''),
    serialNumber: machineData.serialNumber !== undefined ? machineData.serialNumber : (existing?.serialNumber || ''),
    status: machineData.status || existing?.status || 'operativa',
    notes: machineData.notes !== undefined ? machineData.notes : (existing?.notes || ''),
    photoUrl: machineData.photoUrl !== undefined ? machineData.photoUrl : (existing?.photoUrl || ''),
    lastMaintenanceDate: machineData.lastMaintenanceDate || existing?.lastMaintenanceDate,
    nextMaintenanceDate: machineData.nextMaintenanceDate || existing?.nextMaintenanceDate,
    createdAt: existing?.createdAt || machineData.createdAt || now,
    updatedAt: now
  };

  if (isFirestoreWritePaused()) {
    markPendingSync('machineIds', id);
  } else {
    try {
      const docRef = doc(db, 'machines', id);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(cleanMachine), { merge: true }));
      clearPendingSync('machineIds', id);
    } catch (err) {
      markPendingSync('machineIds', id);
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore saveMachine error (queued for cloud retry):', buildFirestoreErrorInfo(err, OperationType.WRITE, `machines/${id}`));
      }
    }
  }

  const exists = current.some((m) => m.id === id);
  const updated = exists ? current.map((m) => (m.id === id ? cleanMachine : m)) : [cleanMachine, ...current];
  updated.sort((a, b) => a.name.localeCompare(b.name));
  saveLocalCachedMachines(updated);
  return cleanMachine;
}

// 3. Delete Machine
export async function deleteMachine(id: string): Promise<void> {
  if (!isFirestoreWritePaused()) {
    try {
      await executeFirestoreWrite(() => deleteDoc(doc(db, 'machines', id)));
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore deleteMachine error:', err);
      }
    }
  }
  const current = getLocalCachedMachines();
  saveLocalCachedMachines(current.filter((m) => m.id !== id));
}

// 4. Fetch Maintenances
export async function fetchMachineMaintenances(): Promise<MachineMaintenance[]> {
  try {
    await withTimeout(ensureMachinesSeeded().catch(() => {}), 3000, undefined);
    const snapshot = await withTimeout(getDocs(machineMaintenancesCollection).catch(() => null), 4500, null);
    if (snapshot && !snapshot.empty) {
      const list: MachineMaintenance[] = [];
      snapshot.forEach((d) => list.push(d.data() as MachineMaintenance));
      list.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
      saveLocalCachedMaintenances(list);
      return list;
    }
  } catch (err) {
    console.warn('Firestore fetchMachineMaintenances error:', err);
  }
  return getLocalCachedMaintenances();
}

// 5. Save / Update Maintenance Routine
export async function saveMachineMaintenance(data: Partial<MachineMaintenance>): Promise<MachineMaintenance> {
  const current = getLocalCachedMaintenances();
  const id = data.id || `maint-${Date.now().toString().slice(-6)}`;
  const now = new Date().toISOString();
  const existing = current.find((m) => m.id === id);

  const cleanMaint: MachineMaintenance = {
    id,
    machineId: data.machineId || existing?.machineId || '',
    machineName: data.machineName || existing?.machineName || 'Máquina',
    machineCode: data.machineCode || existing?.machineCode || 'MAQ-01',
    title: (data.title || existing?.title || 'Rutina de Mantenimiento').trim(),
    description: data.description !== undefined ? data.description : (existing?.description || ''),
    frequency: data.frequency || existing?.frequency || 'mensual',
    priority: data.priority || existing?.priority || 'media',
    status: data.status || existing?.status || 'programado',
    scheduledDate: data.scheduledDate || existing?.scheduledDate || new Date().toISOString().slice(0, 10),
    estimatedHours: data.estimatedHours !== undefined ? Number(data.estimatedHours) : (existing?.estimatedHours || 1),
    assignedTechId: data.assignedTechId || existing?.assignedTechId || 'tech-1',
    assignedTechName: data.assignedTechName || existing?.assignedTechName || 'Kevin Guardado',
    checklist: data.checklist || existing?.checklist || [],
    completedAt: data.completedAt !== undefined ? data.completedAt : existing?.completedAt,
    completedByTechId: data.completedByTechId !== undefined ? data.completedByTechId : existing?.completedByTechId,
    completedByTechName: data.completedByTechName !== undefined ? data.completedByTechName : existing?.completedByTechName,
    completionNotes: data.completionNotes !== undefined ? data.completionNotes : existing?.completionNotes,
    usedParts: data.usedParts || existing?.usedParts || [],
    nextDueDate: data.nextDueDate || existing?.nextDueDate,
    createdAt: existing?.createdAt || data.createdAt || now,
    updatedAt: now
  };

  if (isFirestoreWritePaused()) {
    markPendingSync('maintIds', id);
  } else {
    try {
      const docRef = doc(db, 'machine_maintenances', id);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(cleanMaint), { merge: true }));
      clearPendingSync('maintIds', id);
    } catch (err) {
      markPendingSync('maintIds', id);
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore saveMachineMaintenance error (queued for cloud retry):', buildFirestoreErrorInfo(err, OperationType.WRITE, `machine_maintenances/${id}`));
      }
    }
  }

  const exists = current.some((m) => m.id === id);
  const updated = exists ? current.map((m) => (m.id === id ? cleanMaint : m)) : [cleanMaint, ...current];
  updated.sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
  saveLocalCachedMaintenances(updated);
  return cleanMaint;
}

// 6. Delete Maintenance Routine
export async function deleteMachineMaintenance(id: string): Promise<void> {
  if (!isFirestoreWritePaused()) {
    try {
      await executeFirestoreWrite(() => deleteDoc(doc(db, 'machine_maintenances', id)));
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore deleteMachineMaintenance error:', err);
      }
    }
  }
  const current = getLocalCachedMaintenances();
  saveLocalCachedMaintenances(current.filter((m) => m.id !== id));
}

// 7. Complete Maintenance: Creates history log, records completion, and calculates next scheduled cycle
export async function completeMachineMaintenance(
  maintenanceId: string,
  completionData: {
    completedByTechId: string;
    completedByTechName: string;
    completionNotes?: string;
    usedParts?: { code: string; name: string; quantity: number; unit?: string }[];
    checklist?: MachineChecklistItem[];
  }
): Promise<{ updatedMaintenance: MachineMaintenance; log: MachineMaintenanceLog }> {
  const allMaints = getLocalCachedMaintenances();
  const target = allMaints.find((m) => m.id === maintenanceId);
  if (!target) {
    throw new Error(`Maintenance ${maintenanceId} not found`);
  }

  const nowIso = new Date().toISOString();
  const nextDueDate = calculateNextMaintenanceDueDate(nowIso.slice(0, 10), target.frequency);

  // 1. Create log record
  const logId = `log-${Date.now().toString().slice(-8)}`;
  const completedChecklistCount = (completionData.checklist || target.checklist || []).filter((c) => c.completed).length;
  const totalChecklistCount = (completionData.checklist || target.checklist || []).length;
  const checklistSummary = totalChecklistCount > 0
    ? `${completedChecklistCount} de ${totalChecklistCount} tareas verificadas`
    : 'Verificación completa';

  const log: MachineMaintenanceLog = {
    id: logId,
    maintenanceId: target.id,
    machineId: target.machineId,
    machineName: target.machineName,
    machineCode: target.machineCode,
    title: target.title,
    frequency: target.frequency,
    completedAt: nowIso,
    technicianId: completionData.completedByTechId,
    technicianName: completionData.completedByTechName,
    completionNotes: completionData.completionNotes || 'Mantenimiento ejecutado satisfactoriamente.',
    checklistSummary,
    usedParts: completionData.usedParts || [],
    createdAt: nowIso
  };

  await addMachineMaintenanceLog(log);

  // 2. Update machine maintenance:
  // Reset status to 'programado' with next scheduled date, or mark completed with nextDueDate
  const updatedMaint: MachineMaintenance = {
    ...target,
    status: 'programado', // Reschedules for next cycle!
    scheduledDate: nextDueDate,
    nextDueDate,
    completedAt: nowIso,
    completedByTechId: completionData.completedByTechId,
    completedByTechName: completionData.completedByTechName,
    completionNotes: completionData.completionNotes,
    usedParts: completionData.usedParts || [],
    checklist: (completionData.checklist || target.checklist || []).map((c) => ({ ...c, completed: false })), // reset for next cycle
    updatedAt: nowIso
  };

  await saveMachineMaintenance(updatedMaint);

  // 3. Update machine's lastMaintenanceDate & nextMaintenanceDate
  try {
    const machines = getLocalCachedMachines();
    const machine = machines.find((m) => m.id === target.machineId);
    if (machine) {
      await saveMachine({
        ...machine,
        status: 'operativa',
        lastMaintenanceDate: nowIso,
        nextMaintenanceDate: nextDueDate
      });
    }
  } catch (err) {}

  return { updatedMaintenance: updatedMaint, log };
}

// 8. Fetch Logs
export async function fetchMachineMaintenanceLogs(): Promise<MachineMaintenanceLog[]> {
  try {
    await withTimeout(ensureCleanSlateHistoryOnce().catch(() => {}), 6000, undefined);
    await withTimeout(ensureMachinesSeeded().catch(() => {}), 3000, undefined);
    const snapshot = await withTimeout(getDocs(machineLogsCollection).catch(() => null), 4500, null);
    if (snapshot && !snapshot.empty) {
      const list: MachineMaintenanceLog[] = [];
      snapshot.forEach((d) => list.push(d.data() as MachineMaintenanceLog));
      list.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
      saveLocalCachedLogs(list);
      return list;
    }
  } catch (err) {
    console.warn('Firestore fetchMachineMaintenanceLogs error:', err);
  }
  return getLocalCachedLogs();
}

// 9. Add Log
export async function addMachineMaintenanceLog(log: MachineMaintenanceLog): Promise<MachineMaintenanceLog> {
  const current = getLocalCachedLogs();
  if (isFirestoreWritePaused()) {
    markPendingSync('logIds', log.id);
  } else {
    try {
      const docRef = doc(db, 'machine_logs', log.id);
      await executeFirestoreWrite(() => setDoc(docRef, sanitizeForFirestore(log)));
      clearPendingSync('logIds', log.id);
    } catch (err) {
      markPendingSync('logIds', log.id);
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      } else {
        console.warn('Firestore addMachineMaintenanceLog error (queued for cloud retry):', buildFirestoreErrorInfo(err, OperationType.WRITE, `machine_logs/${log.id}`));
      }
    }
  }
  const updated = [log, ...current];
  updated.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());
  saveLocalCachedLogs(updated);
  return log;
}

// 10. Force Reset / Reseed Default 10 Machines and 40 Routines
export async function resetDefaultMachinesAndRoutines(): Promise<{ machines: Machine[]; maintenances: MachineMaintenance[] }> {
  if (!isFirestoreWritePaused()) {
    try {
      const batch = writeBatch(db);
      for (const m of DEFAULT_MACHINES) {
        batch.set(doc(db, 'machines', m.id), sanitizeForFirestore(m), { merge: true });
      }
      for (const maint of DEFAULT_MACHINE_MAINTENANCES) {
        batch.set(doc(db, 'machine_maintenances', maint.id), sanitizeForFirestore(maint), { merge: true });
      }
      await executeFirestoreWrite(() => batch.commit());
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
        markFirestoreQuotaExhausted(err);
      }
    }
  }
  saveLocalCachedMachines(DEFAULT_MACHINES);
  saveLocalCachedMaintenances(DEFAULT_MACHINE_MAINTENANCES);
  return { machines: DEFAULT_MACHINES, maintenances: DEFAULT_MACHINE_MAINTENANCES };
}

// =========================================================================
// SINCRONIZACIÓN INTEGRAL Y RESPALDO TOTAL EN BASE DE DATOS (FIRESTORE + DISCO)
// =========================================================================

export type SystemSettingDocId =
  | 'admin_customization'
  | 'tv_settings'
  | 'whatsapp_settings'
  | 'app_preferences'
  | 'work_schedule';

export function collectLocalTvSettingsPayload(): Record<string, any> | null {
  if (typeof window === 'undefined') return null;
  const mode = localStorage.getItem('tv_dashboard_mode');
  const interval = localStorage.getItem('tv_carousel_interval');
  const voice = localStorage.getItem('tv_voice_alerts');
  const sound = localStorage.getItem('tv_sound_alerts');
  const soundType = localStorage.getItem('tv_sound_type');
  const voiceNewTask = localStorage.getItem('tv_voice_on_new_task');
  const aspectRatio = localStorage.getItem('tv_aspect_ratio_mode');
  const rowsWindowSize = localStorage.getItem('tv_rows_window_size');
  const metricsDisplayMode = localStorage.getItem('tv_metrics_display_mode');
  const christmasBg = localStorage.getItem('tv_christmas_bg_enabled');

  if (
    mode === null &&
    interval === null &&
    voice === null &&
    sound === null &&
    soundType === null &&
    voiceNewTask === null &&
    aspectRatio === null &&
    rowsWindowSize === null &&
    metricsDisplayMode === null &&
    christmasBg === null
  ) {
    return null;
  }

  return {
    ...(mode !== null ? { mode } : {}),
    ...(interval !== null ? { carouselIntervalSeconds: parseInt(interval, 10) || 6 } : {}),
    ...(voice !== null ? { voiceAlerts: voice !== 'false' } : {}),
    ...(sound !== null ? { soundAlerts: sound !== 'false' } : {}),
    ...(soundType !== null ? { soundType } : {}),
    ...(voiceNewTask !== null ? { voiceOnNewTask: voiceNewTask !== 'false' } : {}),
    ...(aspectRatio !== null ? { aspectRatioMode: aspectRatio } : {}),
    ...(rowsWindowSize !== null ? { rowsWindowSize: parseInt(rowsWindowSize, 10) || 4 } : {}),
    ...(metricsDisplayMode !== null ? { metricsDisplayMode } : {}),
    ...(christmasBg !== null ? { christmasBgEnabled: christmasBg !== 'false' } : {}),
    christmasSeasonVersion: TV_CHRISTMAS_SEASON_VERSION
  };
}

export function collectLocalWhatsAppSettingsPayload(): Record<string, any> | null {
  if (typeof window === 'undefined') return null;
  const groupName = localStorage.getItem('tallertv_whatsapp_group_name');
  const groupLink = localStorage.getItem('tallertv_whatsapp_group_link');
  const clientMode = localStorage.getItem('tallertv_whatsapp_client_mode');
  const autoNotifyAdmin = localStorage.getItem('tallertv_auto_notify_admin_completed');
  const adminPhone = localStorage.getItem('tallertv_admin_whatsapp_phone');
  const autoNotifyLongPause = localStorage.getItem('tallertv_auto_notify_long_pause');
  const longPauseThresholdHours = localStorage.getItem('tallertv_long_pause_threshold_hours');

  if (
    groupName === null &&
    groupLink === null &&
    clientMode === null &&
    autoNotifyAdmin === null &&
    adminPhone === null &&
    autoNotifyLongPause === null &&
    longPauseThresholdHours === null
  ) {
    return null;
  }

  return {
    ...(groupName !== null ? { groupName } : {}),
    ...(groupLink !== null ? { groupLink } : {}),
    ...(clientMode !== null ? { clientMode } : {}),
    ...(autoNotifyAdmin !== null ? { autoNotifyAdminOnCompletion: autoNotifyAdmin !== 'false' } : {}),
    ...(adminPhone !== null ? { adminPhone } : {}),
    ...(autoNotifyLongPause !== null ? { autoNotifyLongPause: autoNotifyLongPause !== 'false' } : {}),
    ...(longPauseThresholdHours !== null && !isNaN(Number(longPauseThresholdHours))
      ? { longPauseThresholdHours: Number(longPauseThresholdHours) }
      : {})
  };
}

export async function saveSystemSettingToCloud(
  docId: SystemSettingDocId,
  payload: Record<string, any>
): Promise<boolean> {
  if (!payload || Object.keys(payload).length === 0) return true;
  if (isFirestoreWritePaused()) {
    markPendingSync('systemDocs', docId);
    return false;
  }
  try {
    const docRef = doc(db, 'system', docId);
    await executeFirestoreWrite(() =>
      setDoc(
        docRef,
        sanitizeForFirestore({
          ...payload,
          updatedAt: new Date().toISOString()
        }),
        { merge: true }
      )
    );
    clearPendingSync('systemDocs', docId);
    return true;
  } catch (err) {
    markPendingSync('systemDocs', docId);
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      markFirestoreQuotaExhausted(err);
      return false;
    }
    console.warn(
      'Firestore system setting save error (queued for cloud retry):',
      buildFirestoreErrorInfo(err, OperationType.WRITE, `system/${docId}`)
    );
    return false;
  }
}

export async function hydrateSystemSettingsFromCloud(): Promise<{
  adminCustomization?: Record<string, any>;
  tvSettings?: Record<string, any>;
  whatsappSettings?: Record<string, any>;
  appPreferences?: Record<string, any>;
  workSchedule?: WorkScheduleConfig;
}> {
  const result: {
    adminCustomization?: Record<string, any>;
    tvSettings?: Record<string, any>;
    whatsappSettings?: Record<string, any>;
    appPreferences?: Record<string, any>;
    workSchedule?: WorkScheduleConfig;
  } = {};

  if (typeof window === 'undefined') return result;

  try {
    const [adminSnap, tvSnap, waSnap, appSnap, scheduleSnap] = await withTimeout(
      Promise.all([
        getDoc(doc(db, 'system', 'admin_customization')),
        getDoc(doc(db, 'system', 'tv_settings')),
        getDoc(doc(db, 'system', 'whatsapp_settings')),
        getDoc(doc(db, 'system', 'app_preferences')),
        getDoc(doc(db, 'system', 'work_schedule'))
      ]),
      4000,
      [null, null, null, null, null]
    );

    if (adminSnap && adminSnap.exists()) {
      const data = adminSnap.data();
      result.adminCustomization = data;
      try {
        const localRaw = localStorage.getItem('admin_dashboard_customization_v1');
        if (!localRaw) {
          localStorage.setItem('admin_dashboard_customization_v1', JSON.stringify(data));
        }
      } catch {}
    }

    if (tvSnap && tvSnap.exists()) {
      const data = tvSnap.data();
      result.tvSettings = data;
      try {
        const isCurrentSeason = data.christmasSeasonVersion === TV_CHRISTMAS_SEASON_VERSION;
        if (data.mode && !localStorage.getItem('tv_dashboard_mode')) localStorage.setItem('tv_dashboard_mode', String(data.mode));
        if (data.carouselIntervalSeconds && !localStorage.getItem('tv_carousel_interval')) localStorage.setItem('tv_carousel_interval', String(data.carouselIntervalSeconds));
        if (data.voiceAlerts !== undefined && localStorage.getItem('tv_voice_alerts') === null) localStorage.setItem('tv_voice_alerts', data.voiceAlerts ? 'true' : 'false');
        if (data.soundAlerts !== undefined && (isCurrentSeason || localStorage.getItem('tv_sound_alerts') === null)) {
          localStorage.setItem('tv_sound_alerts', data.soundAlerts ? 'true' : 'false');
        }
        if (data.soundType && (isCurrentSeason || (isChristmasAlarmSound(String(data.soundType)) && !localStorage.getItem('tv_sound_type')))) {
          localStorage.setItem('tv_sound_type', String(data.soundType));
        }
        if (data.christmasBgEnabled !== undefined && isCurrentSeason) {
          localStorage.setItem('tv_christmas_bg_enabled', data.christmasBgEnabled ? 'true' : 'false');
        }
        if (data.voiceOnNewTask !== undefined && localStorage.getItem('tv_voice_on_new_task') === null) localStorage.setItem('tv_voice_on_new_task', data.voiceOnNewTask ? 'true' : 'false');
        if (data.aspectRatioMode && !localStorage.getItem('tv_aspect_ratio_mode')) localStorage.setItem('tv_aspect_ratio_mode', String(data.aspectRatioMode));
        if (data.rowsWindowSize && !localStorage.getItem('tv_rows_window_size')) localStorage.setItem('tv_rows_window_size', String(data.rowsWindowSize));
        if (data.metricsDisplayMode && !localStorage.getItem('tv_metrics_display_mode')) localStorage.setItem('tv_metrics_display_mode', String(data.metricsDisplayMode));
      } catch {}
    }

    if (waSnap && waSnap.exists()) {
      const data = waSnap.data();
      result.whatsappSettings = data;
      try {
        const pendingState = getPendingSyncState();
        const isLocallyPending = pendingState.systemDocs.includes('whatsapp_settings');
        if (data.groupName && (!localStorage.getItem('tallertv_whatsapp_group_name') || !isLocallyPending)) {
          localStorage.setItem('tallertv_whatsapp_group_name', String(data.groupName));
        }
        if (data.groupLink !== undefined && (localStorage.getItem('tallertv_whatsapp_group_link') === null || !isLocallyPending)) {
          localStorage.setItem('tallertv_whatsapp_group_link', String(data.groupLink || ''));
        }
        if (data.clientMode && !localStorage.getItem('tallertv_whatsapp_client_mode')) {
          localStorage.setItem('tallertv_whatsapp_client_mode', String(data.clientMode));
        }
        if (data.autoNotifyAdminOnCompletion !== undefined && !isLocallyPending) {
          localStorage.setItem('tallertv_auto_notify_admin_completed', data.autoNotifyAdminOnCompletion ? 'true' : 'false');
        }
        if (data.autoNotifyLongPause !== undefined && !isLocallyPending) {
          localStorage.setItem('tallertv_auto_notify_long_pause', data.autoNotifyLongPause ? 'true' : 'false');
        }
        if (data.longPauseThresholdHours !== undefined && !isNaN(Number(data.longPauseThresholdHours)) && !isLocallyPending) {
          localStorage.setItem('tallertv_long_pause_threshold_hours', String(Number(data.longPauseThresholdHours)));
        }
      } catch {}
    }

    if (appSnap && appSnap.exists()) {
      const data = appSnap.data();
      result.appPreferences = data;
      try {
        if (data.darkMode !== undefined && localStorage.getItem('app_dark_mode') === null) {
          localStorage.setItem('app_dark_mode', data.darkMode ? 'true' : 'false');
        }
      } catch {}
    }

    if (scheduleSnap && scheduleSnap.exists()) {
      const data = scheduleSnap.data();
      try {
        const pendingState = getPendingSyncState();
        const isLocallyPending = pendingState.systemDocs.includes('work_schedule');
        if (!isLocallyPending) {
          const applied = setWorkScheduleConfig(
            {
              startTime: data.startTime,
              endTime: data.endTime,
              autoExcludeOffHours: data.autoExcludeOffHours
            },
            { emit: true, persistLocal: true }
          );
          result.workSchedule = applied;
        } else {
          result.workSchedule = getWorkScheduleConfig();
        }
      } catch {}
    }
  } catch (err) {
    console.warn('hydrateSystemSettingsFromCloud warning:', err);
  }

  return result;
}

/**
 * Subscribes in real time to Firestore /system/work_schedule so shift changes made in Admin
 * immediately propagate to Technician and TV screens without refresh.
 */
export function subscribeToWorkScheduleChanges(
  onChange?: (schedule: WorkScheduleConfig) => void
): () => void {
  try {
    const scheduleDocRef = doc(db, 'system', 'work_schedule');
    return onSnapshot(
      scheduleDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const pendingState = getPendingSyncState();
        if (pendingState.systemDocs.includes('work_schedule')) return;
        const data = snap.data();
        const applied = setWorkScheduleConfig(
          {
            startTime: data.startTime,
            endTime: data.endTime,
            autoExcludeOffHours: data.autoExcludeOffHours
          },
          { emit: true, persistLocal: true }
        );
        onChange?.(applied);
      },
      (err) => {
        console.warn(
          'Firestore work_schedule listener warning:',
          buildFirestoreErrorInfo(err, OperationType.GET, 'system/work_schedule')
        );
      }
    );
  } catch {
    return () => {};
  }
}

export interface CloudTvSettingsPayload {
  mode?: 'rows' | 'board' | 'carousel' | 'grid5';
  carouselIntervalSeconds?: number;
  soundAlerts?: boolean;
  soundType?: AlarmSoundType;
  voiceAlerts?: boolean;
  voiceOnNewTask?: boolean;
  aspectRatioMode?: 'fit169' | 'frame169' | 'fluid';
  rowsWindowSize?: number;
  metricsDisplayMode?: 'periodic' | 'always' | 'hidden';
  christmasBgEnabled?: boolean;
  christmasSeasonVersion?: string;
}

/**
 * Subscribes in real time to Firestore /system/tv_settings so Christmas background,
 * Christmas alarm sound selection, and TV display settings sync live across ALL TV screens.
 */
export function subscribeToTvSettingsChanges(
  onChange: (settings: CloudTvSettingsPayload) => void
): () => void {
  try {
    const tvSettingsDocRef = doc(db, 'system', 'tv_settings');
    return onSnapshot(
      tvSettingsDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const pendingState = getPendingSyncState();
        if (pendingState.systemDocs.includes('tv_settings')) return;
        const data = snap.data() as CloudTvSettingsPayload;
        const isCurrentSeason = data.christmasSeasonVersion === TV_CHRISTMAS_SEASON_VERSION;
        const normalized: CloudTvSettingsPayload = {
          ...data,
          soundType: isCurrentSeason
            ? data.soundType || DEFAULT_TV_ALARM_SOUND
            : DEFAULT_TV_ALARM_SOUND,
          christmasBgEnabled: isCurrentSeason
            ? data.christmasBgEnabled !== false
            : true
        };
        try {
          if (typeof window !== 'undefined') {
            if (normalized.soundType) {
              localStorage.setItem('tv_sound_type', normalized.soundType);
            }
            if (normalized.soundAlerts !== undefined) {
              localStorage.setItem('tv_sound_alerts', normalized.soundAlerts ? 'true' : 'false');
            }
            if (normalized.christmasBgEnabled !== undefined) {
              localStorage.setItem(
                'tv_christmas_bg_enabled',
                normalized.christmasBgEnabled ? 'true' : 'false'
              );
            }
          }
        } catch {}
        onChange(normalized);
      },
      (err) => {
        console.warn(
          'Firestore tv_settings listener warning:',
          buildFirestoreErrorInfo(err, OperationType.GET, 'system/tv_settings')
        );
      }
    );
  } catch {
    return () => {};
  }
}

export interface FullCloudSyncResult {
  success: boolean;
  quotaExhausted?: boolean;
  syncedAt: string;
  counts: {
    tasks: number;
    technicians: number;
    parts: number;
    machines: number;
    maintenances: number;
    machineLogs: number;
    settings: number;
  };
  errors: string[];
}

/**
 * Lightweight recovery flush: ONLY writes individual items currently marked in pendingSyncState,
 * avoiding full-collection batch storms. Respects the Firestore daily write quota circuit breaker.
 */
export async function flushPendingCloudSyncs(inMemory?: {
  tasks?: Task[];
  technicians?: Technician[];
  parts?: Part[];
  machines?: Machine[];
  machineMaintenances?: MachineMaintenance[];
  machineLogs?: MachineMaintenanceLog[];
}): Promise<void> {
  if (isFirestoreWritePaused() || getPendingSyncCount() === 0) return;
  const pending = getPendingSyncState();

  try {
    if (pending.taskIds.length > 0) {
      const pool = [...getLocalCachedTasks(), ...(inMemory?.tasks || [])];
      for (const id of pending.taskIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((t) => t.id === id || normalizeTaskId(t.id) === normalizeTaskId(id));
        if (item && !isTaskDeleted(item.id)) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'tasks', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('taskIds', id);
      }
    }

    if (pending.techIds.length > 0) {
      const pool = [...getLocalCachedTechs(), ...(inMemory?.technicians || [])];
      for (const id of pending.techIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((t) => t.id === id);
        if (item) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'technicians', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('techIds', id);
      }
    }

    if (pending.partIds.length > 0) {
      const pool = [...getLocalCachedParts(), ...(inMemory?.parts || [])];
      for (const id of pending.partIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((p) => p.id === id);
        if (item) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'parts', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('partIds', id);
      }
    }

    if (pending.machineIds.length > 0) {
      const pool = [...getLocalCachedMachines(), ...(inMemory?.machines || [])];
      for (const id of pending.machineIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((m) => m.id === id);
        if (item) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'machines', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('machineIds', id);
      }
    }

    if (pending.maintIds.length > 0) {
      const pool = [...getLocalCachedMaintenances(), ...(inMemory?.machineMaintenances || [])];
      for (const id of pending.maintIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((m) => m.id === id);
        if (item) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'machine_maintenances', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('maintIds', id);
      }
    }

    if (pending.logIds.length > 0) {
      const pool = [...getLocalCachedLogs(), ...(inMemory?.machineLogs || [])];
      for (const id of pending.logIds) {
        if (isFirestoreWritePaused()) return;
        const item = pool.find((l) => l.id === id);
        if (item) {
          await executeFirestoreWrite(() => setDoc(doc(db, 'machine_logs', item.id), sanitizeForFirestore(item), { merge: true }));
        }
        clearPendingSync('logIds', id);
      }
    }
  } catch (err) {
    if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError) {
      markFirestoreQuotaExhausted(err);
    }
  }
}

/**
 * Manual full reconciliation & backup across React state, localStorage, Express backend (data_db.json),
 * and Cloud Firestore (triggered explicitly by Admin via "Guardar en BD").
 */
export async function syncAllAppDataToCloud(inMemory?: {
  tasks?: Task[];
  technicians?: Technician[];
  parts?: Part[];
  machines?: Machine[];
  machineMaintenances?: MachineMaintenance[];
  machineLogs?: MachineMaintenanceLog[];
}): Promise<FullCloudSyncResult> {
  // Manual trigger resets the circuit breaker and re-enables network once to verify if quota has reset
  clearFirestoreQuotaPause();
  try {
    await enableNetwork(db);
  } catch {}
  const errors: string[] = [];
  const counts = {
    tasks: 0,
    technicians: 0,
    parts: 0,
    machines: 0,
    maintenances: 0,
    machineLogs: 0,
    settings: 0
  };

  try {
    await syncTombstonesFromCloud();
  } catch {}

  // 1. Collect backend Express JSON snapshot (if running) + Firestore snapshot + LocalStorage + In-memory
  let backendTasks: Task[] = [];
  let backendTechs: Technician[] = [];
  let backendParts: Part[] = [];
  try {
    const [tRes, techRes, pRes] = await Promise.all([
      fetch(`/api/tasks?_t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
      fetch(`/api/technicians?_t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
      fetch(`/api/parts?_t=${Date.now()}`, { cache: 'no-store' }).catch(() => null)
    ]);
    if (tRes?.ok) backendTasks = await tRes.json();
    if (techRes?.ok) backendTechs = await techRes.json();
    if (pRes?.ok) backendParts = await pRes.json();
  } catch {}

  let cloudTasks: Task[] = [];
  let cloudTechs: Technician[] = [];
  let cloudParts: Part[] = [];
  let cloudMachines: Machine[] = [];
  let cloudMaints: MachineMaintenance[] = [];
  let cloudMachineLogs: MachineMaintenanceLog[] = [];

  try {
    const [tSnap, techSnap, pSnap, mSnap, maintSnap, mlSnap] = await Promise.all([
      getDocs(tasksCollection),
      getDocs(techsCollection),
      getDocs(partsCollection),
      getDocs(machinesCollection),
      getDocs(machineMaintenancesCollection),
      getDocs(machineLogsCollection)
    ]);
    tSnap.forEach((d) => cloudTasks.push({ ...(d.data() as Task), id: (d.data() as Task).id || d.id }));
    techSnap.forEach((d) => cloudTechs.push(d.data() as Technician));
    pSnap.forEach((d) => cloudParts.push(d.data() as Part));
    mSnap.forEach((d) => cloudMachines.push(d.data() as Machine));
    maintSnap.forEach((d) => cloudMaints.push(d.data() as MachineMaintenance));
    mlSnap.forEach((d) => cloudMachineLogs.push(d.data() as MachineMaintenanceLog));
  } catch (err) {
    errors.push(`Lectura Firestore: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Reconcile TASKS
  const mergedTasksMap = new Map<string, Task>();
  const allTaskSources = [
    ...cloudTasks,
    ...backendTasks,
    ...getLocalCachedTasks(),
    ...(inMemory?.tasks || [])
  ];
  for (const t of allTaskSources) {
    if (!t?.id) continue;
    const canonical = normalizeTaskId(t.id);
    if (localDeletedTaskIds.has(t.id) || localDeletedTaskIds.has(canonical)) continue;
    const normalizedTask = { ...t, id: canonical };
    const existing = mergedTasksMap.get(canonical);
    mergedTasksMap.set(canonical, existing ? mergeTasksSafely(existing, normalizedTask) : normalizedTask);
  }
  const finalTasks = deduplicateTasks(Array.from(mergedTasksMap.values()));

  // 3. Reconcile TECHNICIANS (also hydrating any localStorage tech_theme_{id})
  const mergedTechsMap = new Map<string, Technician>();
  const allTechSources = [
    ...cloudTechs,
    ...backendTechs,
    ...getLocalCachedTechs(),
    ...(inMemory?.technicians || [])
  ];
  for (const rawTech of allTechSources) {
    if (!rawTech?.id || localDeletedTechIds.has(rawTech.id)) continue;
    let tech = sanitizeTechnicianRecord(rawTech);
    if (typeof window !== 'undefined') {
      try {
        const themeRaw = localStorage.getItem(`tech_theme_${tech.id}`);
        if (themeRaw) {
          const parsedTheme = JSON.parse(themeRaw);
          tech = {
            ...tech,
            themeColor: parsedTheme.themeColor || tech.themeColor,
            bgTheme: parsedTheme.bgTheme || tech.bgTheme,
            customBgUrl: parsedTheme.customBgUrl !== undefined ? parsedTheme.customBgUrl : tech.customBgUrl,
            avatarUrl: parsedTheme.avatarUrl !== undefined ? parsedTheme.avatarUrl : tech.avatarUrl,
            avatarColor: parsedTheme.avatarColor || tech.avatarColor
          };
        }
      } catch {}
    }
    const existing = mergedTechsMap.get(tech.id);
    mergedTechsMap.set(tech.id, existing ? { ...existing, ...tech } : tech);
  }
  const finalTechs = Array.from(mergedTechsMap.values());

  // 4. Reconcile PARTS
  const mergedPartsMap = new Map<string, Part>();
  const allPartSources = [
    ...cloudParts,
    ...backendParts,
    ...getLocalCachedParts(),
    ...(inMemory?.parts || [])
  ];
  for (const p of allPartSources) {
    if (!p?.id) continue;
    const existing = mergedPartsMap.get(p.id);
    if (!existing) {
      mergedPartsMap.set(p.id, p);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const incomingTime = new Date(p.updatedAt || p.createdAt || 0).getTime();
      mergedPartsMap.set(p.id, incomingTime >= existingTime ? p : existing);
    }
  }
  const finalParts = Array.from(mergedPartsMap.values());

  // 5. Reconcile MACHINES, MAINTENANCES & MACHINE LOGS
  const mergedMachinesMap = new Map<string, Machine>();
  for (const m of [...cloudMachines, ...getLocalCachedMachines(), ...(inMemory?.machines || [])]) {
    if (!m?.id) continue;
    const existing = mergedMachinesMap.get(m.id);
    if (!existing) {
      mergedMachinesMap.set(m.id, m);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const incomingTime = new Date(m.updatedAt || m.createdAt || 0).getTime();
      mergedMachinesMap.set(m.id, incomingTime >= existingTime ? m : existing);
    }
  }
  const finalMachines = Array.from(mergedMachinesMap.values());

  const mergedMaintsMap = new Map<string, MachineMaintenance>();
  for (const m of [...cloudMaints, ...getLocalCachedMaintenances(), ...(inMemory?.machineMaintenances || [])]) {
    if (!m?.id) continue;
    const existing = mergedMaintsMap.get(m.id);
    if (!existing) {
      mergedMaintsMap.set(m.id, m);
    } else {
      const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      const incomingTime = new Date(m.updatedAt || m.createdAt || 0).getTime();
      mergedMaintsMap.set(m.id, incomingTime >= existingTime ? m : existing);
    }
  }
  const finalMaints = Array.from(mergedMaintsMap.values());

  const mergedMachineLogsMap = new Map<string, MachineMaintenanceLog>();
  for (const l of [...cloudMachineLogs, ...getLocalCachedLogs(), ...(inMemory?.machineLogs || [])]) {
    if (!l?.id) continue;
    mergedMachineLogsMap.set(l.id, l);
  }
  const finalMachineLogs = Array.from(mergedMachineLogsMap.values());

  let quotaExhausted = false;

  // Helper to batch-write documents safely to Firestore (aborts immediately on resource-exhausted)
  const writeCollectionToFirestore = async <T extends { id: string }>(
    collectionName: string,
    items: T[]
  ): Promise<number> => {
    if (quotaExhausted || isFirestoreWritePaused()) return 0;
    let saved = 0;
    const chunkSize = 350;
    for (let i = 0; i < items.length; i += chunkSize) {
      if (quotaExhausted || isFirestoreWritePaused()) break;
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, collectionName, item.id), sanitizeForFirestore(item), { merge: true });
      }
      try {
        await executeFirestoreWrite(() => batch.commit(), 7000);
        saved += chunk.length;
      } catch (batchErr) {
        if (isQuotaExhaustedError(batchErr) || batchErr instanceof FirestoreQuotaPausedError || (batchErr instanceof Error && batchErr.message === 'FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT')) {
          quotaExhausted = true;
          markFirestoreQuotaExhausted(batchErr);
          errors.push('Cuota diaria gratuita de escrituras en Firestore alcanzada.');
          break;
        }
        // Fallback: save individually so 1 problematic doc never blocks all others
        for (const item of chunk) {
          if (quotaExhausted) break;
          try {
            await executeFirestoreWrite(() => setDoc(doc(db, collectionName, item.id), sanitizeForFirestore(item), { merge: true }), 6000);
            saved += 1;
          } catch (docErr) {
            if (isQuotaExhaustedError(docErr) || docErr instanceof FirestoreQuotaPausedError || (docErr instanceof Error && docErr.message === 'FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT')) {
              quotaExhausted = true;
              markFirestoreQuotaExhausted(docErr);
              errors.push('Cuota diaria gratuita de escrituras en Firestore alcanzada.');
              break;
            }
            errors.push(`${collectionName}/${item.id}: ${docErr instanceof Error ? docErr.message : String(docErr)}`);
          }
        }
      }
    }
    return saved;
  };

  const cloudClosedTaskIds = new Set(
    cloudTasks.filter((t) => isTaskCompleted(t.status)).map((t) => normalizeTaskId(t.id))
  );
  const tasksToWriteToCloud = finalTasks.filter(
    (t) => !cloudClosedTaskIds.has(normalizeTaskId(t.id))
  );

  counts.tasks = (await writeCollectionToFirestore('tasks', tasksToWriteToCloud)) + cloudClosedTaskIds.size;
  counts.technicians = await writeCollectionToFirestore('technicians', finalTechs);
  counts.parts = await writeCollectionToFirestore('parts', finalParts);
  counts.machines = await writeCollectionToFirestore('machines', finalMachines);
  counts.maintenances = await writeCollectionToFirestore('machine_maintenances', finalMaints);
  counts.machineLogs = await writeCollectionToFirestore('machine_logs', finalMachineLogs);

  // Sync Tombstones to Firestore
  if (!quotaExhausted && !isFirestoreWritePaused() && (localDeletedTaskIds.size > 0 || localDeletedTechIds.size > 0)) {
    try {
      await executeFirestoreWrite(() =>
        setDoc(
          doc(db, 'system', 'tombstones'),
          {
            deletedTaskIds: Array.from(localDeletedTaskIds),
            deletedTechIds: Array.from(localDeletedTechIds),
            lastSyncedAt: new Date().toISOString()
          },
          { merge: true }
        )
      );
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError || (err instanceof Error && err.message === 'FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT')) {
        quotaExhausted = true;
        markFirestoreQuotaExhausted(err);
      }
    }
  }

  // 6. Sync ALL System & App Settings to Firestore /system/*
  if (!quotaExhausted && !isFirestoreWritePaused() && typeof window !== 'undefined') {
    try {
      const adminRaw = localStorage.getItem('admin_dashboard_customization_v1');
      if (adminRaw) {
        const ok = await saveSystemSettingToCloud('admin_customization', JSON.parse(adminRaw));
        if (ok) counts.settings += 1;
      }
    } catch {}

    if (!isFirestoreWritePaused()) {
      try {
        const tvPayload = collectLocalTvSettingsPayload();
        if (tvPayload) {
          const ok = await saveSystemSettingToCloud('tv_settings', tvPayload);
          if (ok) counts.settings += 1;
        }
      } catch {}
    }

    if (!isFirestoreWritePaused()) {
      try {
        const waPayload = collectLocalWhatsAppSettingsPayload();
        if (waPayload) {
          const ok = await saveSystemSettingToCloud('whatsapp_settings', waPayload);
          if (ok) counts.settings += 1;
        }
      } catch {}
    }

    if (!isFirestoreWritePaused()) {
      try {
        const darkRaw = localStorage.getItem('app_dark_mode');
        if (darkRaw !== null) {
          const ok = await saveSystemSettingToCloud('app_preferences', { darkMode: darkRaw === 'true' });
          if (ok) counts.settings += 1;
        }
      } catch {}
    }

    if (!isFirestoreWritePaused()) {
      try {
        const scheduleRaw = localStorage.getItem(WORK_SCHEDULE_STORAGE_KEY);
        const schedulePayload = scheduleRaw ? JSON.parse(scheduleRaw) : getWorkScheduleConfig();
        const ok = await saveSystemSettingToCloud('work_schedule', schedulePayload);
        if (ok) counts.settings += 1;
      } catch {}
    }
  }

  const syncedAt = new Date().toISOString();

  // Save sync metadata marker in Firestore
  if (!quotaExhausted && !isFirestoreWritePaused()) {
    try {
      await executeFirestoreWrite(() =>
        setDoc(
          doc(db, 'system', 'metadata'),
          {
            isInitialized: true,
            lastFullBackupAt: syncedAt,
            counts
          },
          { merge: true }
        )
      );
    } catch (err) {
      if (isQuotaExhaustedError(err) || err instanceof FirestoreQuotaPausedError || (err instanceof Error && err.message === 'FIRESTORE_WRITE_BACKOFF_OR_TIMEOUT')) {
        quotaExhausted = true;
        markFirestoreQuotaExhausted(err);
      } else {
        errors.push(`system/metadata: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  // Update localStorage caches with reconciled canonical datasets
  saveLocalCachedTasks(finalTasks);
  saveLocalCachedTechs(finalTechs);
  saveLocalCachedParts(finalParts);
  saveLocalCachedMachines(finalMachines);
  saveLocalCachedMaintenances(finalMaints);
  saveLocalCachedLogs(finalMachineLogs);

  if (errors.length === 0 && !quotaExhausted) {
    savePendingSyncState({
      taskIds: [],
      techIds: [],
      partIds: [],
      machineIds: [],
      maintIds: [],
      logIds: [],
      systemDocs: []
    });
  }

  // Also mirror reconciled dataset back to Express data_db.json on disk
  try {
    await fetch('/api/sync-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tasks: finalTasks,
        technicians: finalTechs,
        coordinators: getLocalCachedCoordinators(),
        parts: finalParts,
        deletedTaskIds: Array.from(localDeletedTaskIds),
        deletedTechIds: Array.from(localDeletedTechIds)
      })
    });
  } catch {}

  return {
    success: errors.length === 0 && !quotaExhausted,
    quotaExhausted,
    syncedAt,
    counts,
    errors
  };
}

