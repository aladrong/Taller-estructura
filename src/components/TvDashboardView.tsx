import React, { useState, useEffect, useRef } from 'react';
import { Task, Technician, BroadcastMessage, TaskStatus, TVSettings, AlarmSoundType } from '../types';
import { getStatusInfo, getPriorityInfo, getPlatePriorityStyle, formatDateShort, formatTimeOnly, isOverdue, getElapsedTime, getTaskAssignedTechs, getTaskAssignedNames, isTaskUnassigned, isTaskPendingAssignment, getTaskTotalProcessSeconds, getTaskActiveWorkSeconds, getTaskPauseInfo, formatSecondsToTime, isTaskCompleted, normalizeTaskId, isTaskOffHoursPaused } from '../utils/formatters';
import { Tv, Clock, Wifi, AlertTriangle, CheckCircle2, Play, Pause, Layers, Sliders, Volume2, VolumeX, Maximize2, Minimize2, Monitor, ShieldAlert, Sparkles, User, Users, List, Timer, Headphones, Activity, ArrowDownUp, Sun, Moon, Megaphone, Car, UserX, Bell, BellRing, Radio, Flame, X, LayoutGrid, Eye, EyeOff, BarChart3, LogOut } from 'lucide-react';
import { speakBroadcastMessage, stopSpeaking, isSpeechSynthesisSupported } from '../services/speech';
import { playTvAlarmSound, unlockAudioContext, saveSystemSettingToCloud, subscribeToTvSettingsChanges, DEFAULT_TV_ALARM_SOUND, TV_CHRISTMAS_SEASON_VERSION, isChristmasAlarmSound } from '../services/api';
import { tvKeepAlive } from '../utils/tvKeepAlive';
import appLogo from '../assets/images/truck_structure_icon_1796758239782.jpg';
import tvChristmasDarkBg from '../assets/images/tv_christmas_dark_bg_1795712093332.jpg';
import tvChristmasLightBg from '../assets/images/tv_christmas_light_festive_1795713038960.jpg';

const TV_SNOWFLAKES = [
  { left: '4%', size: 4, duration: 14, delay: 0, opacity: 0.55, drift: '18px' },
  { left: '11%', size: 3, duration: 18, delay: -5, opacity: 0.45, drift: '-14px' },
  { left: '18%', size: 5, duration: 16, delay: -9, opacity: 0.5, drift: '22px' },
  { left: '26%', size: 3, duration: 20, delay: -3, opacity: 0.35, drift: '-18px' },
  { left: '35%', size: 4, duration: 17, delay: -11, opacity: 0.35, drift: '14px' },
  { left: '46%', size: 3, duration: 19, delay: -6, opacity: 0.32, drift: '-12px' },
  { left: '57%', size: 4, duration: 15, delay: -2, opacity: 0.35, drift: '16px' },
  { left: '68%', size: 3, duration: 21, delay: -13, opacity: 0.38, drift: '-16px' },
  { left: '77%', size: 5, duration: 16, delay: -7, opacity: 0.5, drift: '20px' },
  { left: '84%', size: 4, duration: 13, delay: -4, opacity: 0.55, drift: '-14px' },
  { left: '91%', size: 3, duration: 17, delay: -10, opacity: 0.5, drift: '16px' },
  { left: '96%', size: 5, duration: 15, delay: -1, opacity: 0.6, drift: '-18px' }
];

interface TvDashboardViewProps {
  tasks: Task[];
  technicians: Technician[];
  broadcastMessage?: BroadcastMessage | null;
  onClearBroadcast?: () => void;
  isConnected: boolean;
  onUpdateTaskStatus: (taskId: string, newStatus: TaskStatus) => void;
  onAddLog: (taskId: string, author: string, message: string) => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  onExitTv?: () => void;
}

// Semáforo Traffic Light Helper for Elapsed Time & Deadline Warning
const getTimeSemaforo = (task: Task) => {
  if (isTaskCompleted(task.status)) {
    return {
      badgeClass: 'bg-emerald-100 dark:bg-gradient-to-r dark:from-emerald-950/80 dark:via-teal-950/60 dark:to-slate-900 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 shadow-xs',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      dotClass: 'bg-emerald-500 dark:bg-emerald-400',
      textClass: 'text-emerald-800 dark:text-emerald-300 font-bold'
    };
  }

  if (isTaskOffHoursPaused(task)) {
    return {
      badgeClass: 'bg-indigo-100 dark:bg-gradient-to-r dark:from-indigo-950/90 dark:via-slate-900 dark:to-indigo-950/80 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-500/50 shadow-xs',
      iconClass: 'text-indigo-600 dark:text-indigo-300',
      dotClass: 'bg-indigo-500 dark:bg-indigo-400',
      textClass: 'text-indigo-900 dark:text-indigo-200 font-bold'
    };
  }

  const overdue = isOverdue(task.endDate, task.status, task);
  if (overdue) {
    // ROJO: Tiempo excedido / Fuera de plazo
    return {
      badgeClass: 'bg-rose-100 dark:bg-gradient-to-r dark:from-red-950 dark:via-rose-900 dark:to-red-950 text-rose-800 dark:text-rose-100 border border-rose-300 dark:border-rose-500/70 shadow-md animate-pulse',
      iconClass: 'text-rose-600 dark:text-rose-300',
      dotClass: 'bg-rose-500 dark:bg-rose-400 animate-ping',
      textClass: 'text-rose-900 dark:text-rose-100 font-black'
    };
  }

  // Check if almost out of time (within 2 hours of deadline or less than 25% remaining time)
  let isNearDeadline = false;
  if (task.endDate) {
    const endMs = new Date(task.endDate).getTime();
    const nowMs = Date.now();
    const startMs = task.startDate ? new Date(task.startDate).getTime() : new Date(task.createdAt || Date.now()).getTime();
    const totalDuration = Math.max(endMs - startMs, 1000);
    const timeRemaining = endMs - nowMs;

    if (timeRemaining <= 2 * 60 * 60 * 1000 || (timeRemaining / totalDuration) <= 0.25) {
      isNearDeadline = true;
    }
  }

  if (isNearDeadline) {
    // AMARILLO: Casi se le acaba el tiempo
    return {
      badgeClass: 'bg-amber-100 dark:bg-gradient-to-r dark:from-amber-950 dark:via-yellow-900 dark:to-amber-950 text-amber-900 dark:text-amber-100 border border-amber-300 dark:border-amber-500/70 shadow-md',
      iconClass: 'text-amber-600 dark:text-amber-300 animate-pulse',
      dotClass: 'bg-amber-500 dark:bg-amber-400 animate-pulse',
      textClass: 'text-amber-900 dark:text-amber-100 font-black'
    };
  }

  // VERDE: Dentro de tiempo normal
  return {
    badgeClass: 'bg-emerald-100 dark:bg-gradient-to-r dark:from-emerald-950 dark:via-teal-900 dark:to-emerald-950 text-emerald-900 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-500/70 shadow-md',
    iconClass: 'text-emerald-600 dark:text-emerald-300',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    textClass: 'text-emerald-900 dark:text-emerald-100 font-extrabold'
  };
};

export const TvDashboardView: React.FC<TvDashboardViewProps> = ({
  tasks,
  technicians,
  broadcastMessage,
  onClearBroadcast,
  isConnected,
  onUpdateTaskStatus,
  onAddLog,
  isDarkMode = true,
  onToggleDarkMode,
  onExitTv
}) => {
  const [time, setTime] = useState(new Date());
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [recentNewTaskAlert, setRecentNewTaskAlert] = useState<Task | null>(null);

  const CHRISTMAS_ALARM_SEASON_KEY = 'tv_christmas_alarm_2026_v2';
  const didApplyChristmasDefaultRef = useRef<boolean>(false);

  const [christmasBgEnabled, setChristmasBgEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tv_christmas_bg_enabled');
      if (saved === 'false') return false;
    }
    return true;
  });

  const [christmasBgFailed, setChristmasBgFailed] = useState<boolean>(false);

  const [tvSettings, setTvSettings] = useState<TVSettings>(() => {
    if (typeof window !== 'undefined') {
      const savedMode = localStorage.getItem('tv_dashboard_mode');
      const savedInterval = localStorage.getItem('tv_carousel_interval');
      const savedVoice = localStorage.getItem('tv_voice_alerts');
      const savedSound = localStorage.getItem('tv_sound_alerts');
      const christmasSeasonApplied = localStorage.getItem(CHRISTMAS_ALARM_SEASON_KEY) === 'true';
      let savedSoundType = localStorage.getItem('tv_sound_type') as AlarmSoundType | null;
      if (!christmasSeasonApplied) {
        savedSoundType = DEFAULT_TV_ALARM_SOUND;
        try {
          localStorage.setItem('tv_sound_type', DEFAULT_TV_ALARM_SOUND);
          localStorage.setItem(CHRISTMAS_ALARM_SEASON_KEY, 'true');
        } catch {}
        didApplyChristmasDefaultRef.current = true;
      }
      const savedVoiceNewTask = localStorage.getItem('tv_voice_on_new_task');
      const intervalVal = savedInterval ? parseInt(savedInterval, 10) : 6;
      return {
        mode: (savedMode === 'rows' || savedMode === 'board' || savedMode === 'carousel') ? savedMode : 'rows',
        carouselIntervalSeconds: intervalVal || 6,
        fontSize: 'large',
        soundAlerts: savedSound !== 'false',
        soundType: savedSoundType || DEFAULT_TV_ALARM_SOUND,
        voiceAlerts: savedVoice !== 'false',
        voiceOnNewTask: savedVoiceNewTask !== 'false',
        highlightOverdue: true
      };
    }
    return {
      mode: 'rows',
      carouselIntervalSeconds: 6,
      fontSize: 'large',
      soundAlerts: true,
      soundType: DEFAULT_TV_ALARM_SOUND,
      voiceAlerts: true,
      voiceOnNewTask: true,
      highlightOverdue: true
    };
  });

  // Aspect Ratio 16:9 Standard Mode Configuration
  const [aspectRatioMode, setAspectRatioMode] = useState<'fit169' | 'frame169' | 'fluid'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tv_aspect_ratio_mode');
      if (saved === 'fit169' || saved === 'frame169' || saved === 'fluid') return saved;
    }
    return 'fit169'; // Standard 16:9 auto-fit by default
  });

  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Continuous TV Keep-Alive (Screen Wake Lock + Silent Video Loop + Network Heartbeat)
  // Guarantees the Smart TV stays awake 24/7 without turning off or freezing even if unattended
  useEffect(() => {
    tvKeepAlive.start();
    return () => {
      tvKeepAlive.stop();
    };
  }, []);

  // Keyboard shortcut: 'F' or 'f' to toggle Fullscreen TV display
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
      }
    } catch (err) {
      console.warn('Fullscreen request:', err);
    }
  };

  const changeAspectRatioMode = (newMode: 'fit169' | 'frame169' | 'fluid') => {
    setAspectRatioMode(newMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('tv_aspect_ratio_mode', newMode);
    }
  };

  const [isVoiceSpeaking, setIsVoiceSpeaking] = useState(false);
  const lastReadBroadcastIdRef = useRef<string | null>(null);
  const knownTaskIdsRef = useRef<Set<string>>(new Set());
  const knownTaskStateMapRef = useRef<Map<string, { status: TaskStatus; priority: string }>>(new Map());
  const isInitialLoadRef = useRef<boolean>(true);
  const mountedAtRef = useRef<number>(Date.now());

  // Audio Context Unlock for Smart TVs and Desktop Autoplay policies
  useEffect(() => {
    const handleUnlock = () => {
      const unlocked = unlockAudioContext();
      if (unlocked) setAudioUnlocked(true);
    };
    window.addEventListener('click', handleUnlock);
    window.addEventListener('keydown', handleUnlock);
    window.addEventListener('touchstart', handleUnlock);
    return () => {
      window.removeEventListener('click', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
    };
  }, []);

  // Detect New Tasks & Status/Urgency Changes registered in the system (Same Christmas Alarm Tone for TV)
  useEffect(() => {
    if (isInitialLoadRef.current) {
      if (tasks.length === 0 && Date.now() - mountedAtRef.current < 3500) {
        return;
      }
      tasks.forEach((t) => {
        knownTaskIdsRef.current.add(t.id);
        knownTaskStateMapRef.current.set(normalizeTaskId(t.id), {
          status: t.status,
          priority: t.priority
        });
      });
      isInitialLoadRef.current = false;
      return;
    }

    const brandNewTasks = tasks.filter((t) => !knownTaskIdsRef.current.has(t.id));
    const changedExistingTasks = tasks.filter((t) => {
      if (!knownTaskIdsRef.current.has(t.id)) return false;
      const prev = knownTaskStateMapRef.current.get(normalizeTaskId(t.id));
      if (!prev) return false;
      return prev.status !== t.status || (prev.priority !== 'urgente' && t.priority === 'urgente');
    });

    // Update snapshots of known tasks & states
    tasks.forEach((t) => {
      knownTaskIdsRef.current.add(t.id);
      knownTaskStateMapRef.current.set(normalizeTaskId(t.id), {
        status: t.status,
        priority: t.priority
      });
    });

    const soundToPlay: AlarmSoundType = isChristmasAlarmSound(tvSettings.soundType)
      ? tvSettings.soundType!
      : tvSettings.soundType || DEFAULT_TV_ALARM_SOUND;

    if (brandNewTasks.length > 0) {
      const newest = brandNewTasks[0];
      setRecentNewTaskAlert(newest);

      // 🔊 Play TV Christmas Alarm Sound
      if (tvSettings.soundAlerts !== false) {
        const isUrgent = newest.priority === 'urgente';
        playTvAlarmSound(soundToPlay, isUrgent);
      }

      // 🗣️ Optional Voice Readout for New Task
      if (tvSettings.voiceAlerts !== false && tvSettings.voiceOnNewTask !== false) {
        const plateInfo = newest.licensePlate ? `para el vehículo con placa ${newest.licensePlate}` : '';
        const speechText = `Atención: Nueva orden de trabajo registrada ${plateInfo}. ${newest.title}.`;
        const voiceDelayMs = isChristmasAlarmSound(soundToPlay) ? 1600 : 900;
        const speechTimer = setTimeout(() => {
          speakBroadcastMessage(speechText, {
            onStart: () => setIsVoiceSpeaking(true),
            onEnd: () => setIsVoiceSpeaking(false),
            onError: () => setIsVoiceSpeaking(false)
          });
        }, voiceDelayMs);
        return () => clearTimeout(speechTimer);
      }

      // Auto-dismiss new task visual banner after 8 seconds
      const bannerTimer = setTimeout(() => {
        setRecentNewTaskAlert((curr) => (curr?.id === newest.id ? null : curr));
      }, 8500);

      return () => clearTimeout(bannerTimer);
    }

    if (changedExistingTasks.length > 0 && tvSettings.soundAlerts !== false) {
      const hasUrgent = changedExistingTasks.some((t) => t.priority === 'urgente');
      playTvAlarmSound(soundToPlay, hasUrgent);
    }
  }, [tasks, tvSettings.soundAlerts, tvSettings.soundType, tvSettings.voiceAlerts, tvSettings.voiceOnNewTask]);

  // Dismiss new task alert banner immediately if that task is closed/completed or removed
  useEffect(() => {
    if (!recentNewTaskAlert) return;
    const match = tasks.find((t) => normalizeTaskId(t.id) === normalizeTaskId(recentNewTaskAlert.id));
    if (!match || isTaskCompleted(match.status)) {
      setRecentNewTaskAlert(null);
    }
  }, [tasks, recentNewTaskAlert]);

  // Text-To-Speech Auto Readout & Festive Alarm for TV Broadcasts (Same Christmas Tone)
  useEffect(() => {
    if (broadcastMessage && broadcastMessage.message) {
      if (lastReadBroadcastIdRef.current !== broadcastMessage.id) {
        lastReadBroadcastIdRef.current = broadcastMessage.id;
        const activeSound: AlarmSoundType = isChristmasAlarmSound(tvSettings.soundType)
          ? tvSettings.soundType!
          : tvSettings.soundType || DEFAULT_TV_ALARM_SOUND;
        if (tvSettings.soundAlerts !== false) {
          playTvAlarmSound(activeSound, broadcastMessage.type === 'urgent');
        }
        if (tvSettings.voiceAlerts !== false) {
          const voiceDelayMs = isChristmasAlarmSound(activeSound) && tvSettings.soundAlerts !== false ? 1500 : 400;
          const timer = setTimeout(() => {
            speakBroadcastMessage(broadcastMessage.message, {
              onStart: () => setIsVoiceSpeaking(true),
              onEnd: () => setIsVoiceSpeaking(false),
              onError: () => setIsVoiceSpeaking(false)
            });
          }, voiceDelayMs);
          return () => clearTimeout(timer);
        }
      }
    } else {
      if (lastReadBroadcastIdRef.current) {
        lastReadBroadcastIdRef.current = null;
        stopSpeaking();
        setIsVoiceSpeaking(false);
      }
    }
  }, [broadcastMessage, tvSettings.voiceAlerts, tvSettings.soundAlerts, tvSettings.soundType]);

  const changeTvMode = (newMode: 'rows' | 'grid5' | 'board' | 'carousel') => {
    setTvSettings((prev) => ({ ...prev, mode: newMode }));
    if (typeof window !== 'undefined') {
      localStorage.setItem('tv_dashboard_mode', newMode);
    }
  };
  
  const [rowFilter, setRowFilter] = useState<'all' | 'urgente' | 'en_proceso' | 'pendiente' | 'completado' | 'overdue'>('all');
  const [rowsStartIndex, setRowsStartIndex] = useState(0);
  const [activeCarouselIndex, setActiveCarouselIndex] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);
  const [scrollSpeed, setScrollSpeed] = useState<'lento' | 'normal' | 'rapido'>('normal');

  const mainScrollRef = React.useRef<HTMLDivElement | null>(null);

  const handleSetRowFilter = (filter: 'all' | 'urgente' | 'en_proceso' | 'pendiente' | 'completado' | 'overdue') => {
    setRowFilter(filter);
    setRowsStartIndex(0);
  };

  // Priority weight scoring for automatic sorting
  const priorityWeight: Record<string, number> = {
    urgente: 4,
    alta: 3,
    media: 2,
    baja: 1
  };

  // Automatic Smooth Continuous Vertical Scroll Loop for TV Kanban (board) mode
  useEffect(() => {
    if (!autoScrollEnabled || tvSettings.mode !== 'board') return;

    const container = mainScrollRef.current;
    if (!container) return;

    let animFrameId: number;
    let isPausedAtEnd = false;
    let pauseTimer: ReturnType<typeof setTimeout>;

    const pxPerFrame = scrollSpeed === 'lento' ? 0.35 : scrollSpeed === 'normal' ? 0.75 : 1.5;

    const autoScrollStep = () => {
      if (!container || isPausedAtEnd) return;

      const maxScroll = container.scrollHeight - container.clientHeight;

      // If no overflow, keep checking
      if (maxScroll <= 15) {
        animFrameId = requestAnimationFrame(autoScrollStep);
        return;
      }

      // Check if reached bottom
      if (container.scrollTop >= maxScroll - 4) {
        isPausedAtEnd = true;
        // Pause 3.5 seconds at the bottom so viewers read the last items
        pauseTimer = setTimeout(() => {
          if (container) {
            container.scrollTo({ top: 0, behavior: 'smooth' });
            // Wait for smooth scroll reset to finish, then resume downward scroll
            pauseTimer = setTimeout(() => {
              isPausedAtEnd = false;
              animFrameId = requestAnimationFrame(autoScrollStep);
            }, 1200);
          }
        }, 3500);
        return;
      }

      container.scrollTop += pxPerFrame;
      animFrameId = requestAnimationFrame(autoScrollStep);
    };

    animFrameId = requestAnimationFrame(autoScrollStep);

    return () => {
      cancelAnimationFrame(animFrameId);
      clearTimeout(pauseTimer);
    };
  }, [autoScrollEnabled, scrollSpeed, tasks.length, tvSettings.mode, rowFilter]);

  // Live Digital Clock
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Filter pending / in_progress / completed with priority sorting
  const urgentTasksCount = tasks.filter((t) => t.priority === 'urgente' && !isTaskCompleted(t.status)).length;
  const pendingTasks = tasks.filter((t) => t.status === 'pendiente').sort((a, b) => (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0));
  const inProgressTasks = tasks.filter((t) => t.status === 'en_proceso').sort((a, b) => (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0));
  const completedTasks = tasks.filter((t) => isTaskCompleted(t.status));
  const activeTasks = tasks.filter((t) => !isTaskCompleted(t.status)).sort((a, b) => (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0));
  const displayCarouselTasks = activeTasks;

  // Filtered rows tasks for TV Rows Mode - Automatically prioritized with Urgentes on top
  const filteredRowsTasks = tasks
    .filter((t) => {
      if (rowFilter === 'all') return !isTaskCompleted(t.status);
      if (rowFilter === 'urgente') return t.priority === 'urgente' && !isTaskCompleted(t.status);
      if (rowFilter === 'overdue') return isOverdue(t.endDate, t.status, t) && !isTaskCompleted(t.status);
      if (rowFilter === 'completado') return isTaskCompleted(t.status);
      return t.status === rowFilter;
    })
    .sort((a, b) => {
      // 1. Urgente priority tasks always on top!
      const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
      if (pDiff !== 0) return pDiff;

      // 2. Overdue (Fuera de Plazo) tasks
      const aOverdue = isOverdue(a.endDate, a.status, a);
      const bOverdue = isOverdue(b.endDate, b.status, b);
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;

      // 3. Status priority: en_proceso (1), pendiente (2), pausado (3), completado (4)
      const statusOrder: Record<TaskStatus, number> = { en_proceso: 1, pendiente: 2, pausado: 3, completado: 4 };
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }

      // 4. Newest first
      return new Date(b.createdAt || b.startDate).getTime() - new Date(a.createdAt || a.startDate).getTime();
    });

  const [rowsWindowSize, setRowsWindowSize] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tv_rows_window_size');
      if (saved) {
        const num = parseInt(saved, 10);
        if (num === 5 || num === 6 || num === 7 || num === 8) return num;
      }
    }
    return 5;
  });

  const changeRowsWindowSize = (size: number) => {
    setRowsWindowSize(size);
    if (typeof window !== 'undefined') {
      localStorage.setItem('tv_rows_window_size', size.toString());
    }
  };

  const totalRowsCount = filteredRowsTasks.length;
  const safeRowsStartIndex = totalRowsCount > 0 ? (rowsStartIndex % totalRowsCount + totalRowsCount) % totalRowsCount : 0;

  // Detect when only one task is present or active so layout shifts upwards to eliminate empty vertical space
  const isSingleTask =
    tasks.length === 1 ||
    (tvSettings.mode === 'carousel'
      ? displayCarouselTasks.length === 1
      : tvSettings.mode === 'board'
      ? (pendingTasks.length + inProgressTasks.length + completedTasks.length === 1)
      : totalRowsCount === 1);

  // Generate continuous sliding window of tasks for Rows Mode (default 5 for 52" TV screen)
  const visibleRowsItems = totalRowsCount === 0
    ? []
    : Array.from({ length: Math.min(rowsWindowSize, totalRowsCount) }, (_, i) => {
        const itemIndex = (safeRowsStartIndex + i) % totalRowsCount;
        return {
          task: filteredRowsTasks[itemIndex],
          globalIndex: itemIndex + 1
        };
      });

  // Generate continuous sliding window of 5 tasks for Grid5 Mode (5 panoramic cards on 52" TV)
  const GRID5_WINDOW_SIZE = 5;
  const visibleGrid5Items = totalRowsCount === 0
    ? []
    : Array.from({ length: Math.min(GRID5_WINDOW_SIZE, totalRowsCount) }, (_, i) => {
        const itemIndex = (safeRowsStartIndex + i) % totalRowsCount;
        return {
          task: filteredRowsTasks[itemIndex],
          globalIndex: itemIndex + 1
        };
      });

  // Auto sliding loop for Rows and Grid5 modes: Advances 1 task at a time continuously in a loop
  useEffect(() => {
    if ((tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') || isCarouselPaused || totalRowsCount <= 1) return;
    const intervalTime = Math.max(2, tvSettings.carouselIntervalSeconds || 6) * 1000;
    const interval = setInterval(() => {
      setRowsStartIndex((prev) => (prev + 1) % totalRowsCount);
    }, intervalTime);
    return () => clearInterval(interval);
  }, [tvSettings.mode, isCarouselPaused, totalRowsCount, tvSettings.carouselIntervalSeconds]);

  // Auto carousel presentation loop (Advances every configured seconds and loops back to 0)
  useEffect(() => {
    if (tvSettings.mode !== 'carousel' || isCarouselPaused || displayCarouselTasks.length === 0) return;
    const intervalTime = Math.max(2, tvSettings.carouselIntervalSeconds || 6) * 1000;
    const interval = setInterval(() => {
      setActiveCarouselIndex((prev) => (prev + 1) % displayCarouselTasks.length);
    }, intervalTime);
    return () => clearInterval(interval);
  }, [tvSettings.mode, isCarouselPaused, displayCarouselTasks.length, tvSettings.carouselIntervalSeconds]);

  // Periodic Display of Workshop Metrics Summary Bar
  // User request: "que este cuadro solo salga cada 5 minutos y que salga 30 segundos"
  const METRICS_SHOW_DURATION = 30; // 30s visible
  const METRICS_HIDE_DURATION = 300; // 5 minutes (300s) hidden

  const [metricsDisplayMode, setMetricsDisplayMode] = useState<'periodic' | 'always' | 'hidden'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tv_metrics_display_mode');
      if (saved === 'periodic' || saved === 'always' || saved === 'hidden') return saved;
    }
    return 'periodic';
  });

  const [isMetricsVisible, setIsMetricsVisible] = useState<boolean>(true);
  const [metricsCountdown, setMetricsCountdown] = useState<number>(METRICS_SHOW_DURATION);
  const hasMountedTvSettingsSyncRef = useRef(false);
  const skipNextCloudTvSaveRef = useRef(false);
  const latestTvSyncStateRef = useRef({
    soundAlerts: tvSettings.soundAlerts,
    soundType: tvSettings.soundType,
    voiceAlerts: tvSettings.voiceAlerts,
    voiceOnNewTask: tvSettings.voiceOnNewTask,
    christmasBgEnabled
  });

  useEffect(() => {
    latestTvSyncStateRef.current = {
      soundAlerts: tvSettings.soundAlerts,
      soundType: tvSettings.soundType,
      voiceAlerts: tvSettings.voiceAlerts,
      voiceOnNewTask: tvSettings.voiceOnNewTask,
      christmasBgEnabled
    };
  }, [
    tvSettings.soundAlerts,
    tvSettings.soundType,
    tvSettings.voiceAlerts,
    tvSettings.voiceOnNewTask,
    christmasBgEnabled
  ]);

  // Real-time Firestore subscription so Christmas wallpaper & Christmas alarm sound sync live across ALL TV screens
  useEffect(() => {
    const unsubscribe = subscribeToTvSettingsChanges((cloudSettings) => {
      const current = latestTvSyncStateRef.current;
      const nextSoundType = cloudSettings.soundType ?? current.soundType;
      const nextSoundAlerts =
        cloudSettings.soundAlerts !== undefined ? cloudSettings.soundAlerts : current.soundAlerts;
      const nextVoiceAlerts =
        cloudSettings.voiceAlerts !== undefined ? cloudSettings.voiceAlerts : current.voiceAlerts;
      const nextVoiceOnNewTask =
        cloudSettings.voiceOnNewTask !== undefined
          ? cloudSettings.voiceOnNewTask
          : current.voiceOnNewTask;
      const nextChristmasBg =
        cloudSettings.christmasBgEnabled !== undefined
          ? cloudSettings.christmasBgEnabled
          : current.christmasBgEnabled;

      const tvChanged =
        nextSoundType !== current.soundType ||
        nextSoundAlerts !== current.soundAlerts ||
        nextVoiceAlerts !== current.voiceAlerts ||
        nextVoiceOnNewTask !== current.voiceOnNewTask;
      const bgChanged = nextChristmasBg !== current.christmasBgEnabled;

      if (!tvChanged && !bgChanged) return;

      skipNextCloudTvSaveRef.current = true;

      if (tvChanged) {
        setTvSettings((prev) => ({
          ...prev,
          soundType: nextSoundType,
          soundAlerts: nextSoundAlerts,
          voiceAlerts: nextVoiceAlerts,
          voiceOnNewTask: nextVoiceOnNewTask
        }));
      }

      if (bgChanged) {
        setChristmasBgEnabled(nextChristmasBg);
        if (nextChristmasBg) {
          setChristmasBgFailed(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!hasMountedTvSettingsSyncRef.current) {
      hasMountedTvSettingsSyncRef.current = true;
      if (!didApplyChristmasDefaultRef.current) {
        return;
      }
      didApplyChristmasDefaultRef.current = false;
    }
    if (skipNextCloudTvSaveRef.current) {
      skipNextCloudTvSaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveSystemSettingToCloud('tv_settings', {
        mode: tvSettings.mode,
        carouselIntervalSeconds: tvSettings.carouselIntervalSeconds,
        soundAlerts: tvSettings.soundAlerts,
        soundType: tvSettings.soundType,
        voiceAlerts: tvSettings.voiceAlerts,
        voiceOnNewTask: tvSettings.voiceOnNewTask,
        aspectRatioMode,
        rowsWindowSize,
        metricsDisplayMode,
        christmasBgEnabled,
        christmasSeasonVersion: TV_CHRISTMAS_SEASON_VERSION
      }).catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [
    tvSettings.mode,
    tvSettings.carouselIntervalSeconds,
    tvSettings.soundAlerts,
    tvSettings.soundType,
    tvSettings.voiceAlerts,
    tvSettings.voiceOnNewTask,
    aspectRatioMode,
    rowsWindowSize,
    metricsDisplayMode,
    christmasBgEnabled
  ]);

  useEffect(() => {
    if (metricsDisplayMode !== 'periodic') {
      if (metricsDisplayMode === 'always') {
        setIsMetricsVisible(true);
      } else if (metricsDisplayMode === 'hidden') {
        setIsMetricsVisible(false);
      }
      return;
    }

    const interval = setInterval(() => {
      setMetricsCountdown((prev) => {
        if (prev <= 1) {
          setIsMetricsVisible((current) => {
            const nextState = !current;
            // If switching to visible (nextState is true), count 30s.
            // If switching to hidden (nextState is false), count 300s (5 min).
            setMetricsCountdown(nextState ? METRICS_SHOW_DURATION : METRICS_HIDE_DURATION);
            return nextState;
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [metricsDisplayMode]);

  const showMetricsNow = () => {
    setIsMetricsVisible(true);
    setMetricsCountdown(METRICS_SHOW_DURATION);
  };

  const hideMetricsNow = () => {
    setIsMetricsVisible(false);
    setMetricsCountdown(METRICS_HIDE_DURATION);
  };

  const formatMinutesSeconds = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Overdue tasks count
  const overdueCount = tasks.filter((t) => isOverdue(t.endDate, t.status, t)).length;
  const completionPercent = tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  // Font size multiplier CSS class
  const fontMultiplierClass =
    tvSettings.fontSize === 'xlarge'
      ? 'text-lg sm:text-xl'
      : tvSettings.fontSize === 'large'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const containerContent = (
    <div
      className={`relative isolate ${
        aspectRatioMode === 'fit169'
          ? `h-screen max-h-screen overflow-hidden flex flex-col ${christmasBgEnabled ? 'bg-[#071f14] dark:bg-[#071f14]' : 'bg-slate-100 dark:bg-zinc-950 bg-grid-pattern-light dark:bg-grid-pattern'} text-slate-900 dark:text-zinc-100 font-sans select-none transition-colors duration-200`
          : aspectRatioMode === 'frame169'
          ? `w-full max-w-[1920px] aspect-video max-h-full ${christmasBgEnabled ? 'bg-[#071f14] border-amber-400/70' : 'bg-slate-100 dark:bg-zinc-950 bg-grid-pattern-light dark:bg-grid-pattern border-indigo-500/50'} text-slate-900 dark:text-zinc-100 rounded-2xl border-4 shadow-2xl flex flex-col overflow-hidden font-sans select-none transition-colors duration-200 my-auto`
          : `min-h-screen ${christmasBgEnabled ? 'bg-[#071f14]' : 'bg-slate-100 dark:bg-zinc-950 bg-grid-pattern-light dark:bg-grid-pattern'} text-slate-900 dark:text-zinc-100 flex flex-col font-sans select-none overflow-x-hidden transition-colors duration-200`
      }`}
    >
      {/* Festive Christmas Wallpaper Layer (Christmas Tree + Poinsettias / Pascuas) */}
      {christmasBgEnabled && (
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
          {/* Fallback Holiday Gradient if image fails */}
          <div
            className="absolute inset-0"
            style={{
              background: isDarkMode
                ? 'radial-gradient(circle at 50% 45%, #0e3824 0%, #071f14 62%, #1d090c 100%)'
                : 'radial-gradient(circle at 50% 45%, #f7d9a8 0%, #c98a4b 45%, #16442b 100%)'
            }}
          />

          {!christmasBgFailed && (
            <img
              src={isDarkMode ? tvChristmasDarkBg : tvChristmasLightBg}
              alt="Fondo Navideño con Árbol de Navidad, Guirnalda y Pascuas"
              referrerPolicy="no-referrer"
              onError={() => setChristmasBgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-[14%_center] md:object-center"
            />
          )}

          {/* Measured center-only scrim so text stays crystal clear while tree (left), garland (top), and poinsettias (right & bottom) remain vivid */}
          <div
            className="absolute inset-0"
            style={{
              background: isDarkMode
                ? 'radial-gradient(ellipse 68% 66% at 50% 48%, rgba(5, 18, 12, 0.42) 0%, rgba(5, 18, 12, 0.14) 72%, rgba(5, 18, 12, 0.04) 100%)'
                : 'radial-gradient(ellipse 62% 60% at 50% 50%, rgba(255, 248, 232, 0.14) 0%, rgba(255, 248, 232, 0.04) 65%, rgba(255, 248, 232, 0) 100%)'
            }}
          />

          {/* Subtle Snowfall Layer behind dashboard cards */}
          <div className="absolute inset-0 z-[1] overflow-hidden">
            {TV_SNOWFLAKES.map((flake, idx) => (
              <span
                key={idx}
                className="tv-snowflake absolute top-0 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
                style={{
                  left: flake.left,
                  width: `${flake.size}px`,
                  height: `${flake.size}px`,
                  animationDuration: `${flake.duration}s`,
                  animationDelay: `${flake.delay}s`,
                  ['--snow-opacity' as string]: flake.opacity,
                  ['--snow-drift' as string]: flake.drift
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Header Bar Optimized for TV - Ultra-compact to maximize vertical space */}
      <header
        className={`relative z-20 px-2.5 sm:px-3.5 py-1 flex items-center justify-between gap-2 backdrop-blur-md shadow-2xs shrink-0 border-b ${
          christmasBgEnabled
            ? 'bg-amber-50/82 dark:bg-[#071f14]/82 border-amber-400/70 dark:border-amber-400/30 border-t-2 border-t-red-600/85'
            : 'bg-white/95 dark:bg-zinc-900/95 border-slate-200 dark:border-zinc-800/80'
        }`}
      >
        
        {/* Left: TV Title & WiFi Status */}
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg overflow-hidden shrink-0 shadow-xs border border-cyan-500/40 bg-slate-950 flex items-center justify-center">
            <img
              src={appLogo}
              alt="Logo Órdenes de Trabajo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-xs sm:text-sm font-black tracking-tight text-slate-900 dark:text-white leading-none">
              Órdenes de <span className="text-indigo-600 dark:text-indigo-400">Trabajo</span>
            </h1>
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-500 animate-ping' : 'bg-amber-400'}`} />
              <Wifi className="w-2.5 h-2.5" />
              <span className="hidden xs:inline">En Línea</span>
            </span>
          </div>
        </div>

        {/* Center: Mode Toggles & Auto Scroll Loop Toggle */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center bg-slate-200/80 dark:bg-zinc-900/50 p-0.5 rounded-md border border-slate-300 dark:border-zinc-800/60 text-[9px] font-medium">
            <button
              onClick={() => changeTvMode('rows')}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-all ${
                tvSettings.mode === 'rows'
                  ? 'bg-white dark:bg-cyan-950/90 text-cyan-800 dark:text-cyan-300 border border-slate-300 dark:border-cyan-800/60 font-bold shadow-xs'
                  : 'text-slate-600 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-zinc-300'
              }`}
              title="Vista de monitoreo en filas con tiempo transcurrido"
            >
              <List className="w-2.5 h-2.5" />
              <span>Filas</span>
            </button>

            <button
              onClick={() => changeTvMode('board')}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded transition-all ${
                tvSettings.mode === 'board'
                  ? 'bg-white dark:bg-purple-950/90 text-purple-800 dark:text-purple-300 border border-slate-300 dark:border-purple-800/60 font-bold shadow-xs'
                  : 'text-slate-600 dark:text-zinc-500 hover:text-slate-900 dark:hover:text-zinc-300'
              }`}
              title="Ver tareas en columnas"
            >
              <Layers className="w-2.5 h-2.5" />
              <span>Columnas</span>
            </button>
          </div>

          {/* Quick Auto Scroll Bucle Button */}
          {tvSettings.mode !== 'carousel' && (
            <button
              onClick={() => setAutoScrollEnabled(!autoScrollEnabled)}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-bold transition-all cursor-pointer ${
                autoScrollEnabled
                  ? 'bg-indigo-100 dark:bg-indigo-950/90 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/50 shadow-xs'
                  : 'bg-slate-200 dark:bg-zinc-900 text-slate-600 dark:text-zinc-500 border-slate-300 dark:border-zinc-800 hover:text-slate-900 dark:hover:text-zinc-300'
              }`}
              title="Desplazamiento automático en bucle continuo para TV sin operador"
            >
              <ArrowDownUp className={`w-2.5 h-2.5 ${autoScrollEnabled ? 'text-indigo-600 dark:text-indigo-400 animate-pulse' : ''}`} />
              <span className="hidden sm:inline">{autoScrollEnabled ? 'Auto-Bucle' : 'Pausado'}</span>
            </button>
          )}


        </div>

        {/* Right: Real-time Digital Clock & Controls */}
        <div className="flex items-center gap-2">
          {/* Native Fullscreen TV Button */}
          <button
            onClick={toggleFullscreen}
            className={`p-1 px-1.5 rounded-md transition-colors flex items-center gap-1 cursor-pointer shadow-2xs text-[9px] font-bold border ${
              isFullscreen
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 border-slate-300 dark:border-zinc-700/80'
            }`}
            title={isFullscreen ? 'Salir de Pantalla Completa TV (Tecla F o Esc)' : 'Pantalla Completa TV 16:9 (Tecla F o F11)'}
          >
            {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span className="hidden xl:inline">{isFullscreen ? 'Salir' : '16:9 Full'}</span>
          </button>

          {/* Quick Sound / Alarm TV Status & 1-Click Test */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                unlockAudioContext();
                setAudioUnlocked(true);
                const nextSoundVal = !tvSettings.soundAlerts;
                setTvSettings((prev) => ({ ...prev, soundAlerts: nextSoundVal }));
                if (typeof window !== 'undefined') {
                  localStorage.setItem('tv_sound_alerts', nextSoundVal ? 'true' : 'false');
                }
                if (nextSoundVal) {
                  playTvAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND, false, true);
                }
              }}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0 ${
                tvSettings.soundAlerts !== false
                  ? isChristmasAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND)
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-red-400/90'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-400'
                  : 'bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-500 dark:text-zinc-400 border-slate-300 dark:border-zinc-700'
              }`}
              title="Activar o silenciar alarma sonora navideña en la TV al recibir nuevas tareas"
            >
              {tvSettings.soundAlerts !== false ? (
                <>
                  <BellRing className={`w-3 h-3 animate-bounce ${isChristmasAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND) ? 'text-amber-200' : 'text-slate-950'}`} />
                  <span className="hidden sm:inline">
                    {isChristmasAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND) ? '🎄 Alarma ON' : 'Alarma ON'}
                  </span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3 h-3 text-slate-400" />
                  <span className="hidden sm:inline">Alarma OFF</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                unlockAudioContext();
                setAudioUnlocked(true);
                playTvAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND, false, true);
              }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold bg-red-600 hover:bg-red-700 text-white border-amber-300/80 transition-all cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Escuchar prueba de la alarma navideña en los altavoces de la TV"
            >
              <Play className="w-2.5 h-2.5 text-amber-200 fill-amber-200" />
              <span className="hidden lg:inline">Probar</span>
            </button>
          </div>

          <div className="text-right flex items-baseline gap-1.5">
            <div className="text-sm sm:text-base font-black font-mono text-indigo-600 dark:text-indigo-400 tracking-wider leading-none">
              {formatTimeOnly(time.toISOString())}
            </div>
            <div className="text-[9px] font-semibold text-slate-500 dark:text-zinc-400 capitalize hidden md:inline leading-none">
              {new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).format(time)}
            </div>
          </div>

          {onToggleDarkMode && (
            <button
              onClick={onToggleDarkMode}
              className="p-1 px-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-amber-600 dark:text-amber-400 border border-slate-300 dark:border-zinc-700/80 rounded-md transition-colors flex items-center gap-1 cursor-pointer shadow-2xs text-[9px]"
              title={isDarkMode ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
            >
              {isDarkMode ? (
                <Sun className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              ) : (
                <Moon className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
              )}
            </button>
          )}

          <button
            onClick={() => setShowSettingsMenu(!showSettingsMenu)}
            className="p-1 bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 rounded-md text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700 transition-colors cursor-pointer"
            title="Ajustes de pantalla y alarmas TV"
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>

          {onExitTv && (
            <button
              onClick={onExitTv}
              className="p-1 px-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-md transition-colors flex items-center gap-1 cursor-pointer shadow-2xs text-[10px] font-bold"
              title="Salir de Modo TV (PIN: 0000)"
            >
              <LogOut className="w-3 h-3 text-rose-500" />
              <span>Salir de TV</span>
            </button>
          )}
        </div>
      </header>

      {/* NEW TASK ALERT BANNER (High-Impact Flashing Alarm Overlay for TV) */}
      {recentNewTaskAlert && (
        <div
          className={`relative z-20 py-3 px-6 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3 border-b-4 text-white animate-slideUp transition-all ${
            recentNewTaskAlert.priority === 'urgente'
              ? 'bg-gradient-to-r from-red-700 via-rose-600 to-red-800 border-red-400'
              : 'bg-gradient-to-r from-amber-600 via-orange-600 to-indigo-800 border-amber-300'
          }`}
        >
          <div className="flex items-center gap-3.5 max-w-5xl">
            <div className="relative shrink-0">
              <div className="p-2 bg-white/20 rounded-xl border border-white/40 shadow-inner flex items-center justify-center">
                {recentNewTaskAlert.priority === 'urgente' ? (
                  <Flame className="w-8 h-8 text-yellow-300 animate-bounce" />
                ) : (
                  <BellRing className="w-8 h-8 text-amber-200 animate-bounce" />
                )}
              </div>
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-80"></span>
                <span className="relative inline-flex rounded-full h-4 w-4 bg-yellow-400 border border-white"></span>
              </span>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/25 border border-white/40 text-white shadow-xs">
                  {recentNewTaskAlert.priority === 'urgente' ? '🚨 ¡NUEVA TAREA URGENTE REGISTRADA!' : '🔔 ¡NUEVA ORDEN DE TRABAJO REGISTRADA!'}
                </span>
                {recentNewTaskAlert.licensePlate && (
                  <span className="px-2 py-0.5 rounded bg-black/40 border border-white/40 font-mono font-black text-xs text-yellow-300">
                    🚗 PLACA: {recentNewTaskAlert.licensePlate}
                  </span>
                )}
                <span className="text-[11px] font-semibold text-white/90">
                  Asignado: <strong className="text-white underline">{getTaskAssignedNames(recentNewTaskAlert, technicians)}</strong>
                </span>
              </div>
              <div className="text-base sm:text-xl font-black leading-tight mt-1 drop-shadow-xs flex items-center gap-2">
                <span>{recentNewTaskAlert.title}</span>
                <span className="text-xs font-normal text-white/80 bg-white/15 px-2 py-0.5 rounded">
                  {recentNewTaskAlert.category}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const isUrgent = recentNewTaskAlert.priority === 'urgente';
                playTvAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND, isUrgent, true);
              }}
              className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 text-white px-3 py-1.5 rounded-xl border border-white/40 shadow-sm transition-all cursor-pointer"
              title="Repetir sonido de alarma"
            >
              <Bell className="w-3.5 h-3.5 text-yellow-200" />
              <span>Sonar Alarma</span>
            </button>

            <button
              onClick={() => setRecentNewTaskAlert(null)}
              className="p-1.5 bg-black/40 hover:bg-black/60 rounded-xl border border-white/30 cursor-pointer text-white transition-all"
              title="Cerrar notificación"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Broadcast Banner Alert Overlay (renders below Órdenes de Trabajo header) */}
      {broadcastMessage && (
        <div
          className={`relative z-20 py-3.5 px-6 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-3 border-b-4 text-white transition-all ${
            broadcastMessage.type === 'info'
              ? 'bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-700 border-sky-300'
              : broadcastMessage.type === 'warning'
              ? 'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 border-amber-300'
              : 'bg-gradient-to-r from-rose-700 via-red-600 to-rose-700 border-rose-300'
          }`}
        >
          <div className="flex items-center gap-3.5 max-w-5xl">
            <div className="relative shrink-0">
              <div className="p-2 bg-white/20 rounded-xl border border-white/40 shadow-inner">
                <ShieldAlert className="w-8 h-8 text-white animate-bounce" />
              </div>
              {isVoiceSpeaking && (
                <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 border border-white"></span>
                </span>
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/20 border border-white/40 text-white">
                  {broadcastMessage.type === 'urgent'
                    ? '🔴 Alerta Urgente TV'
                    : broadcastMessage.type === 'warning'
                    ? '🟠 Advertencia TV'
                    : '🔵 Comunicado Oficial TV'}
                </span>
                {isVoiceSpeaking && (
                  <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/90 text-emerald-300 border border-emerald-400/60 text-[10px] font-bold animate-pulse">
                    <Volume2 className="w-3.5 h-3.5 text-emerald-300 animate-pulse" />
                    <span>Leyendo en Voz Alta...</span>
                  </span>
                )}
              </div>
              <div className="text-base sm:text-2xl font-black leading-tight mt-1 drop-shadow-xs">
                {broadcastMessage.message}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (isVoiceSpeaking) {
                  stopSpeaking();
                  setIsVoiceSpeaking(false);
                } else {
                  speakBroadcastMessage(broadcastMessage.message, {
                    onStart: () => setIsVoiceSpeaking(true),
                    onEnd: () => setIsVoiceSpeaking(false),
                    onError: () => setIsVoiceSpeaking(false)
                  });
                }
              }}
              className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 text-white px-3.5 py-2 rounded-xl border border-white/40 shadow-sm transition-all cursor-pointer"
              title="Escuchar o detener la lectura de voz del anuncio"
            >
              {isVoiceSpeaking ? (
                <>
                  <VolumeX className="w-4 h-4 text-rose-200" />
                  <span>Detener Voz</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-200 animate-pulse" />
                  <span>Repetir Voz</span>
                </>
              )}
            </button>

            {onClearBroadcast && (
              <button
                onClick={onClearBroadcast}
                className="text-xs font-bold bg-black/40 hover:bg-black/60 px-3 py-2 rounded-xl border border-white/30 cursor-pointer text-white transition-all"
                title="Cerrar anuncio"
              >
                Cerrar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Settings Bar Overlay if toggled */}
      {showSettingsMenu && (
        <div className="relative z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 p-4 px-6 flex flex-wrap items-center justify-between gap-4 text-xs shadow-md">
          <div className="flex items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Modo de Vista:</span>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg font-semibold">
              <button
                onClick={() => changeTvMode('grid5')}
                className={`px-3 py-1 rounded-md ${tvSettings.mode === 'grid5' ? 'bg-indigo-600 text-white font-bold' : 'text-slate-600 dark:text-slate-400'}`}
              >
                5 Tarjetas (52")
              </button>
              <button
                onClick={() => changeTvMode('rows')}
                className={`px-3 py-1 rounded-md ${tvSettings.mode === 'rows' ? 'bg-cyan-600 text-white font-bold' : 'text-slate-600 dark:text-slate-400'}`}
              >
                5 Filas Call Center
              </button>
              <button
                onClick={() => changeTvMode('board')}
                className={`px-3 py-1 rounded-md ${tvSettings.mode === 'board' ? 'bg-purple-600 text-white font-bold' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Columnas (Kanban)
              </button>
              <button
                onClick={() => changeTvMode('carousel')}
                className={`px-3 py-1 rounded-md ${tvSettings.mode === 'carousel' ? 'bg-amber-500 text-white font-bold' : 'text-slate-600 dark:text-slate-400'}`}
              >
                Presentación 1x1
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Tamaño Texto TV:</span>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              {(['normal', 'large', 'xlarge'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setTvSettings({ ...tvSettings, fontSize: s })}
                  className={`px-3 py-1 rounded-md capitalize font-semibold ${
                    tvSettings.fontSize === s ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {s === 'normal' ? 'Normal' : s === 'large' ? 'Grande' : 'Extra Grande'}
                </button>
              ))}
            </div>
          </div>

          {/* 16:9 Aspect Ratio Setting */}
          <div className="flex items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-indigo-500" />
              <span>Relación Aspecto:</span>
            </span>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                onClick={() => changeAspectRatioMode('fit169')}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  aspectRatioMode === 'fit169' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Ajuste nativo 16:9 (100% pantalla de TV sin scroll vertical)"
              >
                📺 16:9 Ajustado (100% TV)
              </button>
              <button
                onClick={() => changeAspectRatioMode('frame169')}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  aspectRatioMode === 'frame169' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Enmarcar en formato 16:9 (1920×1080)"
              >
                🖼️ Marco 16:9 (1080p)
              </button>
              <button
                onClick={() => changeAspectRatioMode('fluid')}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  aspectRatioMode === 'fluid' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Desplazamiento vertical libre"
              >
                📜 Flujo Libre
              </button>
            </div>
          </div>

          {/* Metrics Frequency Control */}
          <div className="flex items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Resumen Métricas:</span>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button
                onClick={() => {
                  setMetricsDisplayMode('periodic');
                  setIsMetricsVisible(true);
                  setMetricsCountdown(METRICS_SHOW_DURATION);
                  if (typeof window !== 'undefined') localStorage.setItem('tv_metrics_display_mode', 'periodic');
                }}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  metricsDisplayMode === 'periodic' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Aparece cada 5 minutos durante 30 segundos"
              >
                ⏱️ Cada 5 min (30s)
              </button>
              <button
                onClick={() => {
                  setMetricsDisplayMode('always');
                  setIsMetricsVisible(true);
                  if (typeof window !== 'undefined') localStorage.setItem('tv_metrics_display_mode', 'always');
                }}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  metricsDisplayMode === 'always' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Mantener las métricas fijas en pantalla"
              >
                Siempre Visible
              </button>
              <button
                onClick={() => {
                  setMetricsDisplayMode('hidden');
                  setIsMetricsVisible(false);
                  if (typeof window !== 'undefined') localStorage.setItem('tv_metrics_display_mode', 'hidden');
                }}
                className={`px-3 py-1 rounded-md font-bold transition-all ${
                  metricsDisplayMode === 'hidden' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                }`}
                title="Ocultar las métricas por completo"
              >
                Oculto
              </button>
            </div>
          </div>

          {/* TV Sound Alarm Settings for New Tasks */}
          <div className="flex flex-wrap items-center gap-4 py-1 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 sm:pl-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-amber-500" />
              <span>Alarma Nuevas Tareas:</span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  unlockAudioContext();
                  const nextVal = !tvSettings.soundAlerts;
                  setTvSettings((prev) => ({ ...prev, soundAlerts: nextVal }));
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('tv_sound_alerts', nextVal ? 'true' : 'false');
                  }
                  if (nextVal) {
                    playTvAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND, false, true);
                  }
                }}
                className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  tvSettings.soundAlerts !== false
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {tvSettings.soundAlerts !== false ? <BellRing className="w-3.5 h-3.5 animate-bounce" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{tvSettings.soundAlerts !== false ? 'Alarma Activada' : 'Alarma Silenciada'}</span>
              </button>

              {/* Sound Type Selector */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                {[
                  { id: 'christmas_jingle' as AlarmSoundType, label: '🎄 Jingle Bells', festive: true },
                  { id: 'christmas_bells' as AlarmSoundType, label: '🔔 Campanas Navideñas', festive: true },
                  { id: 'christmas_carol' as AlarmSoundType, label: '⭐ Villancico', festive: true },
                  { id: 'siren' as AlarmSoundType, label: '🚨 Sirena Taller', festive: false },
                  { id: 'dingdong' as AlarmSoundType, label: '🔔 Ding-Dong', festive: false },
                  { id: 'chime' as AlarmSoundType, label: '🎶 Chime', festive: false },
                  { id: 'digital' as AlarmSoundType, label: '⚡ Digital', festive: false },
                  { id: 'radar' as AlarmSoundType, label: '📡 Radar', festive: false }
                ].map((s) => {
                  const isActive = (tvSettings.soundType || DEFAULT_TV_ALARM_SOUND) === s.id;
                  return (
                    <button
                      key={s.id}
                      onClick={() => {
                        unlockAudioContext();
                        setTvSettings((prev) => ({ ...prev, soundType: s.id }));
                        if (typeof window !== 'undefined') {
                          localStorage.setItem('tv_sound_type', s.id);
                          localStorage.setItem(CHRISTMAS_ALARM_SEASON_KEY, 'true');
                        }
                        playTvAlarmSound(s.id, false, true);
                      }}
                      className={`px-2 py-0.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? s.festive
                            ? 'bg-emerald-600 text-white shadow-xs ring-1 ring-red-400/80'
                            : 'bg-indigo-600 text-white shadow-xs'
                          : s.festive
                          ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {/* Test Alarm Sound Button */}
              <button
                onClick={() => {
                  unlockAudioContext();
                  playTvAlarmSound(tvSettings.soundType || DEFAULT_TV_ALARM_SOUND, false, true);
                }}
                className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 rounded-lg font-bold flex items-center gap-1 text-xs cursor-pointer border border-indigo-200 dark:border-indigo-800 shadow-xs"
                title="Probar sonido de alarma en los altavoces de la TV"
              >
                <Play className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                <span>Probar Alarma TV</span>
              </button>
            </div>
          </div>

          {/* Voice Text-to-Speech Settings */}
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Voz para Anuncios TV:</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const newVoiceVal = tvSettings.voiceAlerts === false ? true : false;
                  setTvSettings((prev) => ({ ...prev, voiceAlerts: newVoiceVal }));
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('tv_voice_alerts', newVoiceVal ? 'true' : 'false');
                  }
                }}
                className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer ${
                  tvSettings.voiceAlerts !== false
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
                }`}
              >
                {tvSettings.voiceAlerts !== false ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{tvSettings.voiceAlerts !== false ? 'Voz Activada' : 'Voz Silenciada'}</span>
              </button>

              <button
                onClick={() => {
                  speakBroadcastMessage('Atención equipo: esta es una prueba de la voz sintetizada para anuncios en pantallas TV.', {
                    onStart: () => setIsVoiceSpeaking(true),
                    onEnd: () => setIsVoiceSpeaking(false),
                    onError: () => setIsVoiceSpeaking(false)
                  });
                }}
                className="px-3 py-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-semibold flex items-center gap-1 text-xs cursor-pointer"
                title="Probar sonido y voz de lectura"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Probar Voz</span>
              </button>
            </div>
          </div>

          {tvSettings.mode !== 'carousel' && (
            <div className="flex items-center gap-4">
              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Bucle Auto-Desplazamiento TV:</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setAutoScrollEnabled(!autoScrollEnabled)}
                  className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 ${
                    autoScrollEnabled ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400'
                  }`}
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span>{autoScrollEnabled ? 'Activado' : 'Desactivado'}</span>
                </button>

                {autoScrollEnabled && (
                  <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                    {(['lento', 'normal', 'rapido'] as const).map((spd) => (
                      <button
                        key={spd}
                        onClick={() => setScrollSpeed(spd)}
                        className={`px-2.5 py-0.5 rounded-md capitalize font-semibold text-xs ${
                          scrollSpeed === spd ? 'bg-cyan-600 text-white' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {spd}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {(tvSettings.mode === 'carousel' || tvSettings.mode === 'rows') && (
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                {tvSettings.mode === 'rows' ? 'Intervalo Bucle Fila a Fila:' : 'Rotación Presentación:'}
              </span>
              <button
                onClick={() => setIsCarouselPaused(!isCarouselPaused)}
                className="px-3 py-1 bg-slate-200 dark:bg-slate-800 rounded-lg text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {isCarouselPaused ? <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                <span>{isCarouselPaused ? 'Reanudar Bucle' : 'Pausar Bucle'}</span>
              </button>

              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                {[
                  { sec: 3, label: '3s' },
                  { sec: 5, label: '5s' },
                  { sec: 8, label: '8s' },
                  { sec: 12, label: '12s' },
                  { sec: 20, label: '20s' },
                  { sec: 35, label: '35s' }
                ].map((opt) => (
                  <button
                    key={opt.sec}
                    onClick={() => {
                      setTvSettings((prev) => ({ ...prev, carouselIntervalSeconds: opt.sec }));
                      if (typeof window !== 'undefined') {
                        localStorage.setItem('tv_carousel_interval', opt.sec.toString());
                      }
                    }}
                    className={`px-2.5 py-0.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      tvSettings.carouselIntervalSeconds === opt.sec
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-4">
            <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Fondo Navideño TV:</span>
            <button
              onClick={() => {
                const next = !christmasBgEnabled;
                setChristmasBgEnabled(next);
                setChristmasBgFailed(false);
                if (typeof window !== 'undefined') {
                  localStorage.setItem('tv_christmas_bg_enabled', next ? 'true' : 'false');
                }
              }}
              className={`px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                christmasBgEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-1 ring-red-400/80 shadow-xs'
                  : 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
              }`}
              title="Mostrar u ocultar el fondo navideño con árbol de Navidad y pascuas en la TV"
            >
              <span>{christmasBgEnabled ? '🎄 Activado (Árbol y Pascuas)' : 'Desactivado'}</span>
            </button>
          </div>

          {onToggleDarkMode && (
            <div className="flex items-center gap-4">
              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Tema de Pantalla:</span>
              <button
                onClick={onToggleDarkMode}
                className="px-3 py-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {isDarkMode ? <Sun className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />}
                <span>{isDarkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
              </button>
            </div>
          )}

          <button
            onClick={() => setShowSettingsMenu(false)}
            className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white font-bold underline"
          >
            Cerrar Ajustes
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main
        ref={mainScrollRef}
        className={`relative z-10 flex-1 ${
          christmasBgEnabled
            ? 'px-4 sm:px-10 md:px-16 lg:px-24 xl:px-32 2xl:px-40 pt-2 pb-6 sm:pb-8'
            : 'p-2 sm:p-3 lg:p-4'
        } ${
          aspectRatioMode === 'fluid'
            ? 'overflow-y-auto space-y-3 sm:space-y-4'
            : isSingleTask
            ? 'min-h-0 overflow-hidden flex flex-col justify-start gap-2 pt-1'
            : 'min-h-0 overflow-hidden flex flex-col justify-between'
        }`}
      >
        <div
          className={`w-full max-w-[2560px] 2xl:max-w-none mx-auto ${
            aspectRatioMode === 'fluid'
              ? 'space-y-3 sm:space-y-4'
              : isSingleTask
              ? 'flex flex-col justify-start overflow-hidden gap-2.5'
              : 'h-full flex flex-col justify-between overflow-hidden gap-2'
          }`}
        >
          {/* Metrics & Filter Bar - Periodic Display: Shows every 5 minutes for 30 seconds */}
          {metricsDisplayMode === 'hidden' ? null : isMetricsVisible ? (
            <div className="space-y-1.5 transition-all duration-300">
              {/* Timing & Control Strip for Periodic Mode */}
              <div className="flex items-center justify-between px-2.5 py-1 bg-white/85 dark:bg-slate-900/85 rounded-xl border border-slate-200/90 dark:border-slate-800/90 text-[11px] shadow-2xs backdrop-blur-xs">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
                  </span>
                  <span className="font-black text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <BarChart3 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Resumen General del Taller</span>
                  </span>
                  {metricsDisplayMode === 'periodic' && (
                    <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800/80">
                      Mostrando 30 segundos • Se oculta en {metricsCountdown}s (reaparece cada 5 min)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {rowFilter !== 'all' && (
                    <button
                      onClick={() => handleSetRowFilter('all')}
                      className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700 cursor-pointer"
                      title="Quitar filtro y ver todas las tareas"
                    >
                      Filtro: {rowFilter} ✕
                    </button>
                  )}
                  {metricsDisplayMode === 'periodic' && (
                    <button
                      onClick={hideMetricsNow}
                      className="text-[10px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-2 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center gap-1"
                      title="Ocultar resumen ahora para dejar pantalla completa a las órdenes"
                    >
                      <EyeOff className="w-3 h-3" />
                      <span>Ocultar ahora</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Metrics & Filter Bar Buttons - Single ultra-compact row (all 6 side-by-side) */}
              <div className="grid grid-cols-6 gap-1 p-0.5 sm:p-1 bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 rounded-lg sm:rounded-xl shadow-xs backdrop-blur-md w-full overflow-hidden">
                <button
                  onClick={() => {
                    handleSetRowFilter('all');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'all'
                      ? 'bg-purple-600 dark:bg-purple-900 border-purple-500 dark:border-purple-400 text-white ring-1 ring-purple-400 shadow-2xs'
                      : 'bg-purple-50/70 dark:bg-purple-950/40 border-purple-200/80 dark:border-purple-800/60 hover:bg-purple-100 dark:hover:bg-purple-900/50'
                  }`}
                  title="Mostrar todas las tareas activas"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${rowFilter === 'all' ? 'bg-white' : 'bg-purple-500 dark:bg-purple-400'}`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'all' ? 'text-white' : 'text-purple-800 dark:text-purple-300'}`}>Total<span className="hidden xl:inline"> Tareas</span></span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'all' ? 'bg-purple-700/80 text-white' : 'bg-purple-200/60 dark:bg-purple-900/60 text-purple-950 dark:text-purple-100'}`}>{tasks.length}</span>
                </button>

                <button
                  onClick={() => {
                    handleSetRowFilter('urgente');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'urgente'
                      ? 'bg-red-600 dark:bg-red-950/90 border-red-500 dark:border-red-400 text-white ring-1 ring-red-400 shadow-2xs'
                      : 'bg-red-50/70 dark:bg-red-950/30 border-red-200/80 dark:border-red-500/40 hover:bg-red-100 dark:hover:bg-red-950/50'
                  }`}
                  title="Filtrar por tareas de prioridad urgente"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${rowFilter === 'urgente' ? 'bg-white' : 'bg-red-600 dark:bg-red-400'} animate-ping`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'urgente' ? 'text-white' : 'text-red-700 dark:text-red-300'}`}>🔥 Urgentes</span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'urgente' ? 'bg-red-700/80 text-white' : 'bg-red-200/60 dark:bg-red-900/60 text-red-950 dark:text-red-100'}`}>{urgentTasksCount}</span>
                </button>

                <button
                  onClick={() => {
                    handleSetRowFilter('pendiente');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'pendiente'
                      ? 'bg-amber-500 dark:bg-yellow-950/90 border-amber-600 dark:border-yellow-400 text-white ring-1 ring-yellow-400 shadow-2xs'
                      : 'bg-amber-50/70 dark:bg-yellow-950/30 border-amber-200/80 dark:border-yellow-500/30 hover:bg-amber-100 dark:hover:bg-yellow-950/50'
                  }`}
                  title="Filtrar por tareas pendientes"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${rowFilter === 'pendiente' ? 'bg-white' : 'bg-amber-500 dark:bg-yellow-400'}`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'pendiente' ? 'text-white' : 'text-amber-800 dark:text-yellow-400'}`}>Pendientes</span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'pendiente' ? 'bg-amber-600/80 text-white' : 'bg-amber-200/60 dark:bg-yellow-900/60 text-amber-950 dark:text-yellow-200'}`}>{pendingTasks.length}</span>
                </button>

                <button
                  onClick={() => {
                    handleSetRowFilter('en_proceso');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'en_proceso'
                      ? 'bg-sky-600 dark:bg-sky-950/90 border-sky-500 dark:border-sky-300 text-white ring-1 ring-sky-300 shadow-2xs'
                      : 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-400/30 hover:bg-sky-100 dark:hover:bg-sky-950/50'
                  }`}
                  title="Filtrar por tareas en proceso"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${rowFilter === 'en_proceso' ? 'bg-white' : 'bg-sky-500 dark:bg-sky-300'} animate-ping`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'en_proceso' ? 'text-white' : 'text-sky-800 dark:text-sky-300'}`}>En Proceso</span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'en_proceso' ? 'bg-sky-700/80 text-white' : 'bg-sky-200/60 dark:bg-sky-900/60 text-sky-950 dark:text-sky-100'}`}>{inProgressTasks.length}</span>
                </button>

                <button
                  onClick={() => {
                    handleSetRowFilter('overdue');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'overdue'
                      ? 'bg-rose-600 dark:bg-red-950/90 border-rose-500 dark:border-red-400 text-white ring-1 ring-red-400 shadow-2xs'
                      : 'bg-rose-50/70 dark:bg-red-950/30 border-rose-200/80 dark:border-red-500/30 hover:bg-rose-100 dark:hover:bg-red-950/50'
                  }`}
                  title="Filtrar por tareas fuera de plazo"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <AlertTriangle className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 ${rowFilter === 'overdue' ? 'text-white' : 'text-rose-600 dark:text-red-400'}`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'overdue' ? 'text-white' : 'text-rose-800 dark:text-red-400'}`}>Fuera Plazo</span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'overdue' ? 'bg-rose-700/80 text-white' : 'bg-rose-200/60 dark:bg-red-900/60 text-rose-950 dark:text-red-200'}`}>{overdueCount}</span>
                </button>

                <button
                  onClick={() => {
                    handleSetRowFilter('completado');
                    if (tvSettings.mode !== 'rows' && tvSettings.mode !== 'grid5') changeTvMode('grid5');
                  }}
                  className={`py-0.5 px-1 sm:px-2 rounded-md sm:rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer h-6.5 text-xs min-w-0 ${
                    rowFilter === 'completado'
                      ? 'bg-emerald-600 dark:bg-lime-950/90 border-emerald-500 dark:border-lime-400 text-white ring-1 ring-lime-300 shadow-2xs'
                      : 'bg-emerald-50/70 dark:bg-lime-950/30 border-emerald-200/80 dark:border-lime-500/30 hover:bg-emerald-100 dark:hover:bg-lime-950/50'
                  }`}
                  title="Filtrar por tareas completadas"
                >
                  <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${rowFilter === 'completado' ? 'bg-white' : 'bg-emerald-500 dark:bg-lime-400'}`} />
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${rowFilter === 'completado' ? 'text-white' : 'text-emerald-800 dark:text-lime-400'}`}>Completadas</span>
                  </div>
                  <span className={`text-[10px] sm:text-xs font-black font-mono px-1 py-0.5 rounded leading-none shrink-0 ml-1 ${rowFilter === 'completado' ? 'bg-emerald-700/80 text-white' : 'bg-emerald-200/60 dark:bg-lime-900/60 text-emerald-950 dark:text-lime-200'}`}>{completedTasks.length}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Discreet compact bar when hidden to free up screen for work orders */
            <div className="flex items-center justify-between px-3 py-1.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 rounded-xl text-xs backdrop-blur-xs shadow-2xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-black text-slate-700 dark:text-slate-300 text-[11px]">
                  <BarChart3 className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Resumen de Métricas</span>
                </span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                  Aparece cada 5 min (30s) • Próxima aparición en {formatMinutesSeconds(metricsCountdown)}
                </span>
                {rowFilter !== 'all' && (
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700">
                    Filtro activo: {rowFilter}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {rowFilter !== 'all' && (
                  <button
                    onClick={() => handleSetRowFilter('all')}
                    className="text-[10px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                  >
                    Ver todas
                  </button>
                )}
                <button
                  onClick={showMetricsNow}
                  className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/80 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 text-[11px] font-black rounded-lg border border-indigo-200 dark:border-indigo-800 cursor-pointer transition-all active:scale-95 flex items-center gap-1 shadow-2xs"
                >
                  <Eye className="w-3 h-3 text-indigo-500" />
                  <span>Ver Métricas (30s)</span>
                </button>
              </div>
            </div>
          )}

          {/* MODE: 5 WORK ORDERS PANORAMIC GRID (Optimized for 52" TV Display) */}
          {tvSettings.mode === 'grid5' && (
            <div className="space-y-3 w-full">
              {/* Sub-header Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white/50 dark:bg-slate-900/50 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 p-1.5 px-3 rounded-xl shadow-xs">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase flex items-center gap-1.5 border shadow-2xs ${
                    isCarouselPaused
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      : 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/40'
                  }`}>
                    <LayoutGrid className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>5 Órdenes en Pantalla (52" TV)</span>
                  </span>

                  {totalRowsCount > 0 && (
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      {totalRowsCount <= 5
                        ? `Mostrando las ${totalRowsCount} órdenes activas`
                        : `Rotación en bucle: Mostrando ${safeRowsStartIndex + 1} a ${((safeRowsStartIndex + visibleGrid5Items.length - 1) % totalRowsCount) + 1} de ${totalRowsCount}`}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {totalRowsCount > 5 && (
                    <>
                      <button
                        onClick={() => setRowsStartIndex((prev) => (prev === 0 ? totalRowsCount - 1 : prev - 1))}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 active:scale-95"
                        title="Retroceder una orden"
                      >
                        ←
                      </button>

                      <button
                        onClick={() => setIsCarouselPaused(!isCarouselPaused)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-1 active:scale-95"
                      >
                        {isCarouselPaused ? <Play className="w-3 h-3 text-emerald-500" /> : <Pause className="w-3 h-3 text-amber-500" />}
                        <span>{isCarouselPaused ? 'Reanudar' : 'Pausar'}</span>
                      </button>

                      <button
                        onClick={() => setRowsStartIndex((prev) => (prev + 1) % totalRowsCount)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 active:scale-95"
                        title="Avanzar una orden"
                      >
                        →
                      </button>
                    </>
                  )}

                  <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px]">
                    <span className="text-slate-400 px-1 font-semibold">Giro:</span>
                    {[
                      { sec: 3, label: '3s' },
                      { sec: 5, label: '5s' },
                      { sec: 8, label: '8s' },
                      { sec: 12, label: '12s' }
                    ].map((opt) => (
                      <button
                        key={opt.sec}
                        onClick={() => {
                          setTvSettings((prev) => ({ ...prev, carouselIntervalSeconds: opt.sec }));
                          if (typeof window !== 'undefined') {
                            localStorage.setItem('tv_carousel_interval', opt.sec.toString());
                          }
                        }}
                        className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                          tvSettings.carouselIntervalSeconds === opt.sec
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5 Work Order Cards in High-Density Panoramic Grid */}
              <div className={
                isSingleTask
                  ? "w-full max-w-4xl mx-auto"
                  : "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 lg:gap-3.5 xl:gap-4 items-stretch"
              }>
                {visibleGrid5Items.map(({ task, globalIndex }) => {
                  const statusInfo = getStatusInfo(task.status);
                  const priorityInfo = getPriorityInfo(task.priority);
                  const plateStyle = getPlatePriorityStyle(task.priority);
                  const isUrgent = task.priority === 'urgente';
                  const overdue = isOverdue(task.endDate, task.status, task);
                  const assignedTechs = getTaskAssignedTechs(task, technicians);
                  const assignedNames = getTaskAssignedNames(task, technicians);
                  const unassigned = isTaskUnassigned(task);
                  const isPendingAssignment = isTaskPendingAssignment(task);
                  const semaforo = getTimeSemaforo(task);
                  const totalProcSecs = getTaskTotalProcessSeconds(task);
                  const elapsedTimeStr = formatSecondsToTime(totalProcSecs);
                  const pauseInfo = getTaskPauseInfo(task);

                  return (
                    <div
                      key={`grid5-${task.id}-${globalIndex}`}
                      className={`flex flex-col justify-between rounded-2xl border-2 transition-all p-3.5 sm:p-4 relative overflow-hidden shadow-md backdrop-blur-md ${
                        isUrgent
                          ? 'bg-red-50/52 dark:bg-gradient-to-b dark:from-red-950/35 dark:to-zinc-900/50 border-red-500 shadow-red-500/20 ring-2 ring-red-500/40 animate-border-pulse'
                          : overdue
                          ? 'bg-rose-50/52 dark:bg-gradient-to-b dark:from-rose-950/25 dark:to-zinc-900/50 border-rose-400 dark:border-rose-500/60 shadow-rose-500/15'
                          : isPendingAssignment
                          ? 'bg-amber-50/52 dark:bg-gradient-to-b dark:from-amber-950/20 dark:to-zinc-900/50 border-amber-400/80 dark:border-amber-500/50'
                          : 'bg-white/55 dark:bg-zinc-900/52 border-slate-200/80 dark:border-zinc-800/80'
                      }`}
                    >
                      {/* Card Header Strip: Index, Status Pill, Priority */}
                      <div className="flex items-center justify-between gap-1 mb-2 pb-2 border-b border-slate-100 dark:border-zinc-800/80">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-mono font-black shrink-0 ${
                            isUrgent ? 'bg-red-600 text-white' : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                          }`}>
                            #{globalIndex}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border flex items-center gap-1 truncate ${statusInfo?.badgeBg || 'bg-slate-100'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo?.dotBg || 'bg-slate-400'}`} />
                            <span className="truncate">{statusInfo?.label || 'Estado'}</span>
                          </span>
                        </div>

                        <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase border shrink-0 ${
                          isUrgent ? 'bg-red-600 text-white border-red-700 animate-pulse' : (priorityInfo?.badgeBg || 'bg-slate-100')
                        }`}>
                          {isUrgent ? '🔥 URGENTE' : (priorityInfo?.label || 'Media')}
                        </span>
                      </div>

                      <div className={isSingleTask ? "grid grid-cols-1 md:grid-cols-12 gap-4 items-center" : "space-y-2.5"}>
                        <div className={isSingleTask ? "md:col-span-7 space-y-2" : "space-y-2"}>
                          {/* Prominent Vehicle License Plate for 52" TV readability */}
                          <div>
                            <div
                              className={`w-full flex items-center justify-center gap-2 py-2 px-2.5 rounded-xl font-mono font-black text-xl xl:text-2xl tracking-widest border-2 shadow-sm ${plateStyle?.badgeBg || 'bg-slate-100'} ${
                                isPendingAssignment ? 'animate-plate-blink ring-2 ring-amber-400' : ''
                              }`}
                            >
                              <Car className={`w-5 h-5 shrink-0 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                              <span className="truncate">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
                              {isPendingAssignment && (
                                <span className="relative flex h-2.5 w-2.5 shrink-0 ml-1">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                                </span>
                              )}
                            </div>
                            {isPendingAssignment && (
                              <div className="mt-1 text-center">
                                <span className="inline-block px-2 py-0.5 rounded text-[9px] font-black uppercase bg-amber-500 text-white shadow-2xs animate-badge-pulse">
                                  ⚠️ SIN TÉCNICO ASIGNADO
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Work Title & Category */}
                          <div className="space-y-1">
                            <h3 className={`font-black ${isSingleTask ? 'text-base sm:text-lg' : 'text-sm sm:text-base'} leading-tight line-clamp-2 ${
                              isPendingAssignment
                                ? 'animate-title-blink text-amber-600 dark:text-amber-400'
                                : 'text-slate-900 dark:text-white'
                            }`} title={task.title}>
                              {task.title}
                            </h3>

                            {task.description && (
                              <p className="text-[11px] text-slate-600 dark:text-zinc-300 line-clamp-2 leading-relaxed bg-slate-50 dark:bg-zinc-800/40 p-1.5 rounded-lg border border-slate-100 dark:border-zinc-800/60" title={task.description}>
                                {task.description}
                              </p>
                            )}

                            {task.category && (
                              <span className="inline-block text-[9px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-zinc-700">
                                {task.category}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className={isSingleTask ? "md:col-span-5 space-y-2.5" : "space-y-2.5"}>
                          {/* Paused Banner on TV */}
                          {task.status === 'pausado' && (
                            <div
                              className={`p-2 rounded-xl shadow-2xs border ${
                                pauseInfo.isOffHoursPaused
                                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-900 dark:text-indigo-200'
                                  : 'bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-200'
                              }`}
                            >
                              <div
                                className={`flex items-center gap-1 font-black text-[10px] uppercase tracking-wider ${
                                  pauseInfo.isOffHoursPaused
                                    ? 'text-indigo-700 dark:text-indigo-300'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {pauseInfo.isOffHoursPaused ? (
                                  <>
                                    <Moon className="w-3 h-3" />
                                    <span>Fuera de Horario (No contado)</span>
                                  </>
                                ) : (
                                  <>
                                    <Pause className="w-3 h-3 fill-current" />
                                    <span>Pausado (Tiempo detenido)</span>
                                  </>
                                )}
                              </div>
                              {task.pauseReason && (
                                <p
                                  className={`text-[10.5px] font-bold line-clamp-2 mt-0.5 leading-snug ${
                                    pauseInfo.isOffHoursPaused
                                      ? 'text-indigo-950 dark:text-indigo-100'
                                      : 'text-slate-800 dark:text-amber-100'
                                  }`}
                                >
                                  {task.pauseReason}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Real-time Timer Semáforo */}
                          <div>
                            <div className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-mono font-black flex items-center justify-between border shadow-2xs ${semaforo.badgeClass}`}>
                              <div className="flex items-center gap-1.5">
                                <Timer className={`w-3.5 h-3.5 ${semaforo.iconClass}`} />
                                <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400">Tiempo:</span>
                              </div>
                              <span className={`text-xs ${semaforo.textClass}`}>{elapsedTimeStr}</span>
                            </div>
                          </div>

                          {/* Footer inside Card: Tech + Delivery */}
                          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 gap-1">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {unassigned ? (
                                <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1 truncate text-[10px]">
                                  <UserX className="w-3 h-3 shrink-0" />
                                  <span className="truncate">Sin Asignar</span>
                                </span>
                              ) : (
                                <>
                                  <div className="flex items-center -space-x-1 shrink-0">
                                    {assignedTechs.slice(0, 2).map((tech) => (
                                      <div
                                        key={tech.id}
                                        className="w-5 h-5 rounded-full flex items-center justify-center text-white font-black text-[9px] shadow-2xs border border-white dark:border-zinc-800"
                                        style={{ backgroundColor: tech.avatarColor || '#6366f1' }}
                                        title={`${tech.name || 'Técnico'} (${tech.specialty || 'General'})`}
                                      >
                                        {(tech.name || 'T')[0]?.toUpperCase() || 'T'}
                                      </div>
                                    ))}
                                  </div>
                                  <span className="font-bold text-slate-800 dark:text-zinc-200 truncate text-[10.5px]" title={assignedNames}>
                                    {assignedNames}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0 text-[10px]">
                              <Clock className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className={overdue ? 'text-rose-600 dark:text-rose-400 font-extrabold' : 'font-medium'}>
                                {formatDateShort(task.endDate)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {visibleGrid5Items.length === 0 && (
                  <div className="col-span-full text-center py-20 text-slate-500 dark:text-slate-400 italic font-medium bg-white/50 dark:bg-zinc-900/50 rounded-2xl border border-dashed border-slate-200 dark:border-zinc-800">
                    No hay tareas en el filtro seleccionado.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MODE: CALL CENTER ROWS VIEW (Auto Bucle deslizante 1 a 1 de tareas con prioridad automática) */}
        {tvSettings.mode === 'rows' && (
          <div className="space-y-3 w-full mx-auto">
            
            {/* Rows Control Sub-header */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white/50 dark:bg-slate-900/50 backdrop-blur-md border border-slate-200/80 dark:border-slate-800/80 p-1.5 px-3 rounded-xl shadow-xs">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase flex items-center gap-1.5 border shadow-2xs ${
                  isCarouselPaused
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    : 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                }`}>
                  <Sparkles className={`w-3.5 h-3.5 ${isCarouselPaused ? 'text-slate-400' : 'text-amber-600 dark:text-amber-400 animate-spin'}`} />
                  {isCarouselPaused
                    ? '⏸ Bucle Pausado'
                    : `🟢 Bucle TV Activo (Avanzando 1x1 cada ${tvSettings.carouselIntervalSeconds}s)`}
                </span>

                {totalRowsCount > 0 && (
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                    {totalRowsCount <= rowsWindowSize
                      ? `Mostrando ${totalRowsCount} tareas (Rotando en bucle)`
                      : `Desplazamiento 1x1: Fila ${safeRowsStartIndex + 1} a ${((safeRowsStartIndex + visibleRowsItems.length - 1) % totalRowsCount) + 1} (${totalRowsCount} total)`}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Filas en Pantalla Selector */}
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px]">
                  <span className="text-slate-400 px-1 font-semibold">Ver:</span>
                  {[5, 6, 8, 10].map((size) => (
                    <button
                      key={size}
                      onClick={() => changeRowsWindowSize(size)}
                      className={`px-1.5 py-0.5 rounded font-bold transition-all cursor-pointer ${
                        rowsWindowSize === size
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={`Mostrar ${size} filas a la vez en pantalla`}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                {totalRowsCount > 1 && (
                  <>
                    <button
                      onClick={() => setRowsStartIndex((prev) => (prev === 0 ? totalRowsCount - 1 : prev - 1))}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 active:scale-95"
                      title="Retroceder una fila"
                    >
                      ←
                    </button>

                    <button
                      onClick={() => setIsCarouselPaused(!isCarouselPaused)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-1 active:scale-95"
                    >
                      {isCarouselPaused ? <Play className="w-3 h-3 text-emerald-500" /> : <Pause className="w-3 h-3 text-amber-500" />}
                      <span>{isCarouselPaused ? 'Reanudar' : 'Pausar'}</span>
                    </button>

                    <button
                      onClick={() => setRowsStartIndex((prev) => (prev + 1) % totalRowsCount)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 active:scale-95"
                      title="Avanzar a la siguiente fila"
                    >
                      →
                    </button>
                  </>
                )}

                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <span className="text-slate-400 px-1 font-semibold text-[10px]">Giro:</span>
                  {[
                    { sec: 3, label: '3s' },
                    { sec: 5, label: '5s' },
                    { sec: 8, label: '8s' },
                    { sec: 12, label: '12s' },
                    { sec: 20, label: '20s' }
                  ].map((opt) => (
                    <button
                      key={opt.sec}
                      onClick={() => {
                        setTvSettings((prev) => ({ ...prev, carouselIntervalSeconds: opt.sec }));
                        if (typeof window !== 'undefined') {
                          localStorage.setItem('tv_carousel_interval', opt.sec.toString());
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                        tvSettings.carouselIntervalSeconds === opt.sec
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Table Container */}
            <div
              className={`rounded-3xl overflow-hidden shadow-2xl backdrop-blur-md relative border-2 ${
                christmasBgEnabled
                  ? 'bg-white/42 dark:bg-slate-950/38 border-amber-300/75 dark:border-amber-400/35'
                  : 'bg-white/50 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/80'
              }`}
            >
              
              {/* Visual timer bar at top of table container */}
              {!isCarouselPaused && totalRowsCount > 1 && (
                <div className="h-2 bg-slate-100 dark:bg-slate-800 overflow-hidden w-full">
                  <div
                    key={`rows-timer-${safeRowsStartIndex}-${tvSettings.carouselIntervalSeconds}`}
                    className="h-full bg-gradient-to-r from-amber-500 via-indigo-500 to-cyan-500 rounded-r-full"
                    style={{
                      animation: `carouselTimer ${tvSettings.carouselIntervalSeconds}s linear forwards`
                    }}
                  />
                </div>
              )}

              <div className="overflow-x-auto">
                {/* Header Columns */}
                <div className="grid grid-cols-12 gap-2 bg-slate-100/55 dark:bg-slate-950/50 px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800/70 text-[11px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider min-w-[700px]">
                  <div className="col-span-3 flex items-center gap-2 text-amber-600 dark:text-amber-400">
                    <span className="w-6 text-center text-slate-500 dark:text-slate-400 font-black">#</span>
                    <div className="flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5" />
                      <span>Vehículo / Placa</span>
                    </div>
                  </div>
                  <div className="col-span-4">Trabajo a Realizar / Título</div>
                  <div className="col-span-2 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Estatus</span>
                  </div>
                  <div className="col-span-1 flex items-center gap-1 text-cyan-600 dark:text-cyan-400">
                    <Timer className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 animate-pulse" />
                    <span>Tiempo</span>
                  </div>
                  <div className="col-span-2 text-right">Técnico / Plazo</div>
                </div>

              {/* Rows List (Continuous sliding 1-by-1 window, animated with slide-up) */}
              <div
                key={`rows-window-${safeRowsStartIndex}-${rowFilter}`}
                className="divide-y divide-slate-200 dark:divide-slate-800/80 animate-slideUp min-w-[700px]"
              >
                {visibleRowsItems.map(({ task, globalIndex }) => {
                  const statusInfo = getStatusInfo(task.status);
                  const priorityInfo = getPriorityInfo(task.priority);
                  const assignedTech = technicians.find((t) => t.id === task.assignedTo);
                  const totalProcSecs = getTaskTotalProcessSeconds(task);
                  const elapsedTimeStr = formatSecondsToTime(totalProcSecs);
                  const pauseInfo = getTaskPauseInfo(task);
                  const overdueTask = isOverdue(task.endDate, task.status, task);
                  const semaforo = getTimeSemaforo(task);
                  const plateStyle = getPlatePriorityStyle(task.priority);
                  const isUrgent = task.priority === 'urgente';

                  return (
                    <div
                      key={`${task.id}-${globalIndex}`}
                      className={`${isSingleTask ? 'py-4 px-4 sm:px-5' : 'py-2.5 px-3.5'} grid grid-cols-12 gap-2 items-center transition-all hover:bg-slate-100/55 dark:hover:bg-slate-800/35 ${
                        isUrgent
                          ? 'bg-red-50/50 dark:bg-red-950/25 border-l-4 border-l-red-600 dark:border-l-red-500 ring-1 ring-red-500/20 shadow-xs'
                          : task.status === 'en_proceso'
                          ? 'bg-sky-50/50 dark:bg-cyan-950/15 border-l-3 border-l-cyan-500 dark:border-l-cyan-400'
                          : pauseInfo.isOffHoursPaused
                          ? 'bg-indigo-50/50 dark:bg-indigo-950/18 border-l-3 border-l-indigo-500'
                          : task.status === 'pausado'
                          ? 'bg-amber-50/50 dark:bg-amber-950/15 border-l-3 border-l-amber-500'
                          : task.status === 'pendiente'
                          ? 'bg-amber-50/48 dark:bg-amber-950/10 border-l-3 border-l-amber-400'
                          : 'bg-slate-50/48 dark:bg-slate-900/25 border-l-3 border-l-emerald-500 opacity-95 dark:opacity-85'
                      }`}
                    >
                      {/* 1. Número de Fila + Placa del Vehículo (Color según Prioridad) */}
                      <div className="col-span-3 flex items-center gap-2 min-w-0 pr-1">
                        {/* Row Counter Badge (1, 2, 3... or sliding index) */}
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center font-mono font-black text-xs shrink-0 shadow-2xs border ${
                            isUrgent
                              ? 'bg-red-600 text-white border-red-700'
                              : task.status === 'en_proceso'
                              ? 'bg-cyan-600 text-white border-cyan-700'
                              : pauseInfo.isOffHoursPaused
                              ? 'bg-indigo-600 text-white border-indigo-700'
                              : task.status === 'pausado'
                              ? 'bg-amber-500 text-white border-amber-600'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                          }`}
                          title={`Fila ${globalIndex} de ${totalRowsCount}`}
                        >
                          {globalIndex}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono font-black text-xs sm:text-sm border-2 shadow-2xs shrink-0 tracking-wider max-w-full ${plateStyle?.badgeBg || 'bg-slate-100'} ${
                              isTaskPendingAssignment(task) ? 'animate-plate-blink ring-2 ring-amber-400' : ''
                            }`}
                          >
                            <Car className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${plateStyle?.carIcon || 'text-slate-800'}`} />
                            <span className="truncate">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
                            {isTaskPendingAssignment(task) && (
                              <span className="relative flex h-2 w-2 shrink-0 ml-0.5" title="Sin Asignar">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                              </span>
                            )}
                          </span>

                          {isUrgent && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-red-600 text-white shadow-xs animate-pulse shrink-0">
                              <span>🔥 URG</span>
                            </span>
                          )}

                          {isTaskPendingAssignment(task) && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500 text-white shadow-xs animate-badge-pulse shrink-0">
                              <span>⚠️ SIN ASIGNAR</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 2. Descripción del Trabajo / Título (Espacio ampliado con ajuste adaptable) */}
                      <div className="col-span-4 min-w-0 pr-2">
                        <div
                          className={`font-extrabold text-xs sm:text-sm leading-tight break-words line-clamp-2 ${
                            isTaskPendingAssignment(task)
                              ? 'animate-title-blink font-black text-amber-600 dark:text-amber-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                          title={task.title}
                        >
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-[10.5px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 font-medium leading-normal break-words" title={task.description}>
                            {task.description}
                          </div>
                        )}
                        {task.category && (
                          <span className="inline-block mt-0.5 text-[9px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                            {task.category}
                          </span>
                        )}
                      </div>

                      {/* 3. Estatus */}
                      <div className="col-span-2 flex flex-col justify-center gap-0.5 min-w-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border flex items-center gap-1 truncate w-fit ${statusInfo?.badgeBg || 'bg-slate-100'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo?.dotBg || 'bg-slate-400'}`} />
                          <span className="truncate">{statusInfo?.label || 'Estado'}</span>
                        </span>
                        {task.status === 'pausado' && (
                          <span
                            className={`text-[9px] font-bold truncate max-w-[140px] leading-tight ${
                              pauseInfo.isOffHoursPaused
                                ? 'text-indigo-600 dark:text-indigo-300'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                            title={
                              pauseInfo.isOffHoursPaused
                                ? `Fuera de Horario Laboral (No contabilizado): ${task.pauseReason || ''}`
                                : `Motivo de pausa: ${task.pauseReason || 'Pausado'}`
                            }
                          >
                            {pauseInfo.isOffHoursPaused
                              ? '🌙 Fuera de Horario (No contado)'
                              : task.pauseReason
                              ? `⏸️ ${task.pauseReason}`
                              : '⏸️ Pausado'}
                          </span>
                        )}
                      </div>

                      {/* 4. Tiempo Transcurrido */}
                      <div className="col-span-1 flex items-center gap-1 min-w-0">
                        <div className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black flex items-center gap-1 shadow-2xs truncate ${semaforo.badgeClass}`}>
                          <Timer className={`w-3 h-3 shrink-0 ${semaforo.iconClass}`} />
                          <span className={`text-[10px] truncate ${semaforo.textClass}`}>{elapsedTimeStr}</span>
                        </div>
                      </div>

                      {/* 5. Técnico Asignado & Plazo */}
                      <div className="col-span-2 flex items-center justify-end gap-1.5 min-w-0">
                        {isTaskUnassigned(task) ? (
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                              <UserX className="w-2.5 h-2.5" />
                              Sin Asignar
                            </span>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate flex items-center justify-end gap-1 mt-0.5">
                              <Clock className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                              <span className={overdueTask ? 'text-rose-600 dark:text-rose-400 font-extrabold' : 'font-medium'}>
                                {formatDateShort(task.endDate)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center -space-x-1 shrink-0">
                              {getTaskAssignedTechs(task, technicians).slice(0, 2).map((tech) => (
                                <div
                                  key={tech.id}
                                  className="w-5 h-5 rounded flex items-center justify-center text-white font-black text-[9px] shadow-2xs shrink-0 border border-white/20"
                                  style={{ backgroundColor: tech.avatarColor || '#6366f1' }}
                                  title={`${tech.name || 'Técnico'} (${tech.specialty || 'General'})`}
                                >
                                  {(tech.name || 'T')[0]?.toUpperCase() || 'T'}
                                </div>
                              ))}
                            </div>
                            <div className="min-w-0 text-right">
                              <div className="font-bold text-[11px] text-slate-900 dark:text-white truncate leading-none" title={getTaskAssignedNames(task, technicians)}>
                                {getTaskAssignedNames(task, technicians)}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate flex items-center justify-end gap-1 mt-0.5">
                                <Clock className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                                <span className={overdueTask ? 'text-rose-600 dark:text-rose-400 font-extrabold' : 'font-medium'}>
                                  {formatDateShort(task.endDate)}
                                </span>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {visibleRowsItems.length === 0 && (
                  <div className="text-center py-20 text-slate-500 dark:text-slate-400 italic font-medium">
                    No hay tareas en el filtro seleccionado.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

        {/* MODE 1: KANBAN COLUMNS */}
        {tvSettings.mode === 'board' && (
          <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 ${isSingleTask ? 'h-auto mt-0.5' : 'h-full'}`}>
            
            {/* COLUMN 1: PENDIENTE */}
            <div className={`${christmasBgEnabled ? 'bg-white/45 dark:bg-slate-950/40 backdrop-blur-md' : 'bg-white/55 dark:bg-slate-900/45 backdrop-blur-md'} rounded-2xl border border-amber-200 dark:border-amber-500/30 p-4 flex flex-col shadow-sm dark:shadow-none ${isSingleTask ? 'min-h-[160px]' : ''}`}>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-amber-200 dark:border-amber-500/20">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-amber-500 shadow-xs shadow-amber-500/50" />
                  <h2 className="text-lg font-black text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                    Pendientes ({pendingTasks.length})
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30">
                  Por Iniciar
                </span>
              </div>

              <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                {pendingTasks.map((task) => (
                  <TvTaskCard key={task.id} task={task} fontSize={tvSettings.fontSize} technicians={technicians} isSingleTask={isSingleTask} />
                ))}
                {pendingTasks.length === 0 && (
                  <div className={`text-center ${isSingleTask ? 'py-6' : 'py-12'} text-slate-400 dark:text-slate-500 text-sm italic border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl`}>
                    No hay tareas pendientes en este momento.
                  </div>
                )}
              </div>
            </div>

            {/* COLUMN 2: EN PROCESO */}
            <div className={`${christmasBgEnabled ? 'bg-white/45 dark:bg-slate-950/40 backdrop-blur-md' : 'bg-white/55 dark:bg-slate-900/45 backdrop-blur-md'} rounded-2xl border border-sky-300 dark:border-cyan-500/40 p-4 flex flex-col shadow-sm dark:shadow-lg dark:shadow-cyan-500/5 ${isSingleTask ? 'min-h-[160px]' : ''}`}>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-sky-200 dark:border-cyan-500/20">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-sky-500 dark:bg-cyan-400 animate-pulse shadow-xs shadow-sky-500/50" />
                  <h2 className="text-lg font-black text-sky-700 dark:text-cyan-300 uppercase tracking-wider">
                    En Proceso ({inProgressTasks.length})
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-sky-100 dark:bg-cyan-500/20 text-sky-800 dark:text-cyan-300 border border-sky-300 dark:border-cyan-500/30">
                  En Ejecución
                </span>
              </div>

              <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                {inProgressTasks.map((task) => (
                  <TvTaskCard key={task.id} task={task} fontSize={tvSettings.fontSize} technicians={technicians} isSingleTask={isSingleTask} />
                ))}
                {inProgressTasks.length === 0 && (
                  <div className={`text-center ${isSingleTask ? 'py-6' : 'py-12'} text-slate-400 dark:text-slate-500 text-sm italic border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl`}>
                    No hay tareas en proceso en este momento.
                  </div>
                )}
              </div>
            </div>

            {/* COLUMN 3: COMPLETADO */}
            <div className={`${christmasBgEnabled ? 'bg-white/45 dark:bg-slate-950/40 backdrop-blur-md' : 'bg-white/55 dark:bg-slate-900/45 backdrop-blur-md'} rounded-2xl border border-emerald-200 dark:border-emerald-500/30 p-4 flex flex-col shadow-sm dark:shadow-none ${isSingleTask ? 'min-h-[160px]' : ''}`}>
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-emerald-200 dark:border-emerald-500/20">
                <div className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 shadow-xs shadow-emerald-500/50" />
                  <h2 className="text-lg font-black text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                    Completados ({completedTasks.length})
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30">
                  Finalizados
                </span>
              </div>

              <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                {completedTasks.map((task) => (
                  <TvTaskCard key={task.id} task={task} fontSize={tvSettings.fontSize} technicians={technicians} isSingleTask={isSingleTask} />
                ))}
                {completedTasks.length === 0 && (
                  <div className={`text-center ${isSingleTask ? 'py-6' : 'py-12'} text-slate-400 dark:text-slate-500 text-sm italic border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl`}>
                    No hay tareas completadas aún.
                  </div>
                )}
              </div>
            </div>

          </div>
        )}

        {/* MODE 2: CAROUSEL / PRESENTATION MODE (Bucle automático en formato estándar 16:9) */}
        {tvSettings.mode === 'carousel' && (
          <div className={`max-w-6xl mx-auto flex flex-col items-center ${isSingleTask ? 'justify-start mt-0 mb-auto' : 'justify-center my-auto h-full'} flex-1 min-h-0 w-full`}>
            {displayCarouselTasks.length > 0 ? (
              <div
                className={`w-full ${isSingleTask ? 'h-auto max-h-[82vh]' : 'h-full max-h-full'} ${
                  christmasBgEnabled
                    ? 'bg-white/46 dark:bg-slate-950/42 backdrop-blur-md border-amber-400/80 dark:border-amber-400/45'
                    : 'bg-white/55 dark:bg-slate-900/55 backdrop-blur-md border-amber-400 dark:border-amber-500/50'
                } border-2 rounded-3xl p-3 sm:p-5 shadow-2xl relative overflow-hidden flex flex-col ${isSingleTask ? 'justify-start gap-3' : 'justify-between'}`}
              >
                
                {/* Visual Progress Bar for slide timer */}
                {!isCarouselPaused && (
                  <div className="absolute top-0 left-0 right-0 h-2 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      key={`timer-${activeCarouselIndex % displayCarouselTasks.length}-${tvSettings.carouselIntervalSeconds}`}
                      className="h-full bg-gradient-to-r from-amber-500 via-indigo-500 to-cyan-500 rounded-r-full"
                      style={{
                        animation: `carouselTimer ${tvSettings.carouselIntervalSeconds}s linear forwards`
                      }}
                    />
                  </div>
                )}

                {/* Sub-header Navigation Bar for Presentation Mode */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 shrink-0 border-b border-slate-100 dark:border-zinc-800/80">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-3 py-1 rounded-xl border border-amber-300 dark:border-amber-700 flex items-center gap-1.5 shadow-2xs">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>PRESENTACIÓN 16:9 • Orden {(activeCarouselIndex % displayCarouselTasks.length) + 1} de {displayCarouselTasks.length}</span>
                    </span>

                    {/* Quick slide interval buttons */}
                    <div className="hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-lg text-[10px] font-bold">
                      <span className="px-1.5 text-slate-500 dark:text-zinc-400">Pase:</span>
                      {[3, 6, 10, 15, 30].map((sec) => (
                        <button
                          key={sec}
                          onClick={() => {
                            setTvSettings((prev) => ({ ...prev, carouselIntervalSeconds: sec }));
                            if (typeof window !== 'undefined') localStorage.setItem('tv_carousel_interval', sec.toString());
                          }}
                          className={`px-1.5 py-0.5 rounded transition-all cursor-pointer ${
                            tvSettings.carouselIntervalSeconds === sec
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        setActiveCarouselIndex((prev) =>
                          prev === 0 ? displayCarouselTasks.length - 1 : prev - 1
                        )
                      }
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl cursor-pointer transition-colors border border-slate-200 dark:border-slate-700"
                    >
                      ← Anterior
                    </button>
                    <button
                      onClick={() => setIsCarouselPaused(!isCarouselPaused)}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 flex items-center gap-1.5"
                    >
                      {isCarouselPaused ? <Play className="w-3.5 h-3.5 text-emerald-500" /> : <Pause className="w-3.5 h-3.5 text-amber-500" />}
                      <span>{isCarouselPaused ? 'Reanudar' : 'Pausar'}</span>
                    </button>
                    <button
                      onClick={() =>
                        setActiveCarouselIndex((prev) => (prev + 1) % displayCarouselTasks.length)
                      }
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl cursor-pointer transition-colors border border-slate-200 dark:border-slate-700"
                    >
                      Siguiente →
                    </button>
                  </div>
                </div>

                {/* Main 16:9 Widescreen Presentation Display Card */}
                <div className={`flex-1 min-h-0 ${isSingleTask ? 'py-1 flex flex-col justify-start' : 'my-auto py-1 flex flex-col justify-center'}`}>
                  {displayCarouselTasks[activeCarouselIndex % displayCarouselTasks.length] && (
                    <TvTaskCard
                      task={displayCarouselTasks[activeCarouselIndex % displayCarouselTasks.length]}
                      fontSize="xlarge"
                      technicians={technicians}
                      isFeatured={true}
                      isSingleTask={isSingleTask}
                    />
                  )}
                </div>

                {/* Bottom Pagination Dots for all tasks in queue */}
                {displayCarouselTasks.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5 pt-1.5 shrink-0">
                    {displayCarouselTasks.map((t, idx) => {
                      const isActive = idx === (activeCarouselIndex % displayCarouselTasks.length);
                      return (
                        <button
                          key={t.id}
                          onClick={() => setActiveCarouselIndex(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            isActive
                              ? 'w-8 bg-indigo-600 dark:bg-indigo-400 shadow-sm'
                              : 'w-2 bg-slate-300 dark:bg-zinc-700 hover:bg-slate-400 dark:hover:bg-zinc-600'
                          }`}
                          title={`Ver orden: ${t.licensePlate || t.title}`}
                        />
                      );
                    })}
                  </div>
                )}

              </div>
            ) : (
              <div className="text-center text-slate-600 dark:text-slate-400 text-lg">
                ¡Todas las tareas se encuentran completadas! 🎉
              </div>
            )}
          </div>
        )}

        </div>
      </main>

      {/* TV Footer Bar Optimized for 16:9 screens */}
      <footer
        className={`relative z-20 py-1.5 sm:py-2 px-4 sm:px-6 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 shrink-0 backdrop-blur-md border-t ${
          christmasBgEnabled
            ? 'bg-white/80 dark:bg-[#071f14]/82 border-amber-300/60 dark:border-amber-400/25'
            : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-ping" />
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {christmasBgEnabled ? '🎄 Modo TV Navideño 16:9 Activo' : 'Modo TV 16:9 Activo'}
          </span>
          <span className="hidden sm:inline text-[10px] text-slate-500 dark:text-zinc-400">
            • {aspectRatioMode === 'fit169' ? '16:9 Ajustado (100% Pantalla TV)' : aspectRatioMode === 'frame169' ? '16:9 Enmarcado (1920×1080)' : 'Flujo Libre'}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="hidden md:inline">Presiona <kbd className="px-1.5 py-0.5 bg-slate-200/90 dark:bg-zinc-800/90 rounded font-mono text-[10px] text-slate-700 dark:text-zinc-300 border border-slate-300 dark:border-zinc-700">F</kbd> para Pantalla Completa</span>
          <span className="text-slate-400 hidden md:inline">•</span>
          <span className="font-semibold text-indigo-600 dark:text-amber-300">TaskControl TV</span>
        </div>
      </footer>

    </div>
  );

  // If 16:9 Framed Mode, render centered in a 16:9 Letterbox Display Frame
  if (aspectRatioMode === 'frame169') {
    return (
      <div className="h-screen max-h-screen w-full bg-slate-950 flex flex-col items-center justify-center p-2 sm:p-4 overflow-hidden relative select-none">
        <div className="absolute top-2 left-4 z-30 flex items-center gap-2 text-[10px] font-mono text-indigo-400 bg-indigo-950/90 px-3 py-1 rounded-full border border-indigo-800/80 shadow-md">
          <Monitor className="w-3 h-3 text-indigo-400" />
          <span>Marco Estándar TV 16:9 (1920×1080)</span>
        </div>
        {containerContent}
      </div>
    );
  }

  return containerContent;
};

// Subcomponent for extra clear TV Task Cards
const TvTaskCard: React.FC<{
  task: Task;
  fontSize: string;
  technicians: Technician[];
  isFeatured?: boolean;
  isSingleTask?: boolean;
}> = ({ task, fontSize, technicians, isFeatured = false, isSingleTask = false }) => {
  const statusInfo = getStatusInfo(task.status);
  const priorityInfo = getPriorityInfo(task.priority);
  const plateStyle = getPlatePriorityStyle(task.priority);
  const isUrgent = task.priority === 'urgente';
  const overdue = isOverdue(task.endDate, task.status, task);
  const assignedTechs = getTaskAssignedTechs(task, technicians);
  const assignedNames = getTaskAssignedNames(task, technicians);
  const unassigned = isTaskUnassigned(task);
  const isPendingAssignment = isTaskPendingAssignment(task);
  const semaforo = getTimeSemaforo(task);
  const totalProcSecs = getTaskTotalProcessSeconds(task);
  const elapsedTimeStr = formatSecondsToTime(totalProcSecs);
  const pauseInfo = getTaskPauseInfo(task);

  if (isFeatured) {
    return (
      <div
        className={`w-full ${isSingleTask ? 'h-auto py-4 sm:py-6' : 'h-full'} p-4 sm:p-6 lg:p-7 rounded-3xl border-2 transition-all relative flex flex-col ${isSingleTask ? 'justify-start gap-3' : 'justify-between'} overflow-hidden shadow-2xl ${
          isUrgent
            ? 'bg-red-50/95 dark:bg-gradient-to-b dark:from-red-950/60 dark:to-zinc-900 border-red-500 shadow-red-500/20'
            : overdue
            ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-400 dark:border-rose-500/60'
            : isPendingAssignment
            ? 'bg-amber-500/[0.04] dark:bg-amber-950/30 border-amber-400 dark:border-amber-500/40'
            : 'bg-white dark:bg-zinc-900/95 border-indigo-500/40'
        } ${statusInfo?.cardBorder || ''}`}
      >
        {/* Urgent Warning Header Banner */}
        {isUrgent && (
          <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-600 text-white text-xs sm:text-sm font-black uppercase tracking-widest px-4 py-1.5 -mt-4 sm:-mt-6 lg:-mt-7 -mx-4 sm:-mx-6 lg:-mx-7 mb-3 flex items-center justify-between shadow-md animate-pulse shrink-0">
            <span className="flex items-center gap-2">
              <span>🔥 PRIORIDAD URGENTE</span>
            </span>
            <span className="bg-black/30 px-2.5 py-0.5 rounded font-mono font-bold text-[10px]">ATENCIÓN INMEDIATA</span>
          </div>
        )}

        {/* 16:9 Widescreen Two-Column Presentation Layout */}
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${isSingleTask ? 'items-start' : 'items-center'} flex-1 min-h-0`}>
          {/* Left Column: Vehicle & Job Scope */}
          <div className={`lg:col-span-7 flex flex-col ${isSingleTask ? 'justify-start' : 'justify-center'} space-y-3.5`}>
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`inline-flex items-center gap-3 rounded-2xl border-3 font-mono font-black shadow-xl tracking-widest px-4 sm:px-6 py-2 text-2xl sm:text-3xl md:text-4xl ${plateStyle?.badgeBg || 'bg-slate-100'} ${
                  isPendingAssignment ? 'animate-plate-blink ring-4 ring-amber-500/70' : ''
                }`}
              >
                <Car className="w-7 h-7 sm:w-9 sm:h-9 shrink-0 text-slate-800 dark:text-zinc-100" />
                <span>{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
              </div>

              <span className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black border flex items-center gap-1.5 shadow-xs ${
                isUrgent ? 'bg-red-600 text-white border-red-700 animate-pulse' : (priorityInfo?.badgeBg || 'bg-slate-100')
              }`}>
                {isUrgent ? '🔥 URGENTE' : (priorityInfo?.label || 'Media')}
              </span>

              {task.category && (
                <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 bg-slate-100 dark:bg-zinc-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700">
                  {task.category}
                </span>
              )}
            </div>

            <div className="space-y-2">
              <h2 className={`font-black leading-tight text-xl sm:text-2xl md:text-3xl ${
                isPendingAssignment ? 'animate-title-blink text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-white'
              }`}>
                {task.title}
              </h2>

              {task.description && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed bg-slate-50 dark:bg-zinc-800/60 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-zinc-700/80 shadow-xs max-h-28 overflow-y-auto">
                  {task.description}
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Status, Live Timer, Technician, Deadline */}
          <div className={`lg:col-span-5 flex flex-col ${isSingleTask ? 'justify-start' : 'justify-center'} gap-2.5 bg-slate-50 dark:bg-zinc-800/40 p-3 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800`}>
            {/* Status Card */}
            <div className="flex items-center justify-between p-2.5 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-700/80 shadow-2xs">
              <span className="text-[11px] uppercase font-bold text-slate-500 dark:text-zinc-400">Estatus actual</span>
              <span className={`px-3 py-0.5 rounded-full text-xs font-black uppercase tracking-wider border ${statusInfo?.badgeBg || 'bg-slate-100'}`}>
                {statusInfo?.label || 'Estado'}
              </span>
            </div>

            {/* Live Timer Semáforo */}
            <div className={`p-3 rounded-xl border shadow-2xs flex items-center justify-between ${semaforo.badgeClass}`}>
              <div className="flex items-center gap-2">
                <Timer className={`w-5 h-5 ${semaforo.iconClass}`} />
                <div>
                  <div className="text-[9px] uppercase font-black text-slate-500 dark:text-zinc-400">Tiempo Transcurrido</div>
                  <div className={`text-lg sm:text-xl font-mono font-black ${semaforo.textClass}`}>{elapsedTimeStr}</div>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 uppercase">
                En taller
              </span>
            </div>

            {/* Technician Card */}
            <div className="p-2.5 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-700/80 shadow-2xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {unassigned ? (
                  <>
                    <div className="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 flex items-center justify-center shrink-0">
                      <UserX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <div className="text-[9px] uppercase font-black text-amber-600 dark:text-amber-400">Técnico Asignado</div>
                      <div className="text-xs font-black text-amber-700 dark:text-amber-300">⚠️ Sin Técnico Asignado</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex -space-x-1 shrink-0">
                      {assignedTechs.slice(0, 3).map((tech) => (
                        <div
                          key={tech.id}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white font-black text-xs shadow-xs border-2 border-white dark:border-zinc-800"
                          style={{ backgroundColor: tech.avatarColor || '#6366f1' }}
                          title={`${tech.name || 'Técnico'} (${tech.specialty || 'General'})`}
                        >
                          {(tech.name || 'T')[0]?.toUpperCase() || 'T'}
                        </div>
                      ))}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[9px] uppercase font-bold text-slate-500 dark:text-zinc-400">Técnico Responsable</div>
                      <div className="text-xs font-bold text-slate-800 dark:text-zinc-100 truncate">{assignedNames}</div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Delivery Deadline */}
            <div className="p-2.5 bg-white dark:bg-zinc-900 rounded-xl border border-slate-200 dark:border-zinc-700/80 shadow-2xs flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-400">
                <Clock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                <span className="font-semibold text-[11px]">Compromiso Entrega:</span>
              </div>
              <span className={`font-mono font-bold text-xs ${overdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-zinc-100'}`}>
                {formatDateShort(task.endDate)}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`p-5 rounded-2xl border transition-all relative overflow-hidden ${
        isUrgent
          ? 'bg-red-50/95 dark:bg-gradient-to-b dark:from-red-950/50 dark:to-zinc-900 border-2 border-red-500 shadow-lg shadow-red-500/20 ring-2 ring-red-500/30'
          : overdue
          ? 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-500/50 border-t-2 border-t-rose-500 shadow-rose-500/10'
          : isPendingAssignment
          ? 'bg-amber-500/[0.04] dark:bg-amber-950/20 border-amber-400/60 dark:border-amber-500/40 shadow-amber-500/10'
          : 'bg-white dark:bg-zinc-900/90 border-slate-200 dark:border-zinc-800 shadow-sm dark:shadow-md'
      } ${statusInfo.cardBorder} ${isFeatured ? 'p-8 border-indigo-500/50 glow-indigo' : ''}`}
    >
      {/* Urgent Warning Header Banner */}
      {isUrgent && (
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-600 text-white text-[11px] font-black uppercase tracking-widest px-3 py-1 -mt-5 -mx-5 mb-3.5 flex items-center justify-between shadow-sm animate-pulse">
          <span className="flex items-center gap-1.5">
            <span>🔥 PRIORIDAD URGENTE</span>
          </span>
          <span className="text-[10px] bg-black/30 px-2 py-0.5 rounded font-mono">ATENCIÓN INMEDIATA</span>
        </div>
      )}

      {/* 1. PLACA DEL VEHÍCULO (Color según Prioridad; Parpadea si no ha sido asignada) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5 pb-2.5 border-b border-slate-100 dark:border-zinc-800/80">
        <div
          className={`inline-flex items-center gap-2.5 rounded-2xl border-3 font-mono font-black shadow-xl tracking-widest max-w-full break-all ${plateStyle?.badgeBg || 'bg-slate-100'} ${
            isPendingAssignment ? 'animate-plate-blink ring-4 ring-amber-500/70 dark:ring-amber-400' : ''
          } ${
            isFeatured
              ? 'px-5 sm:px-6 py-2.5 text-2xl sm:text-4xl md:text-5xl'
              : 'px-4 py-2 text-xl sm:text-2xl'
          }`}
        >
          <Car className={`${isFeatured ? 'w-7 h-7 sm:w-8 sm:h-8 shrink-0' : 'w-5 h-5 sm:w-6 sm:h-6 shrink-0'} ${plateStyle?.carIcon || 'text-slate-800'}`} />
          <span className="break-all">{task.licensePlate || (task.id ? `P-${task.id.slice(-4).toUpperCase()}` : 'S/P')}</span>
          {isPendingAssignment && (
            <span className="relative flex h-3 w-3 shrink-0 ml-1" title="Alerta: Sin Asignar">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500 border border-white"></span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isPendingAssignment && (
            <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider bg-amber-500 text-white shadow-xs animate-badge-pulse flex items-center gap-1">
              <UserX className="w-3.5 h-3.5" />
              <span>SIN ASIGNAR</span>
            </span>
          )}
          <span className={`px-3 py-1 rounded-lg text-xs font-black border flex items-center gap-1 shrink-0 ${
            isUrgent 
              ? 'bg-red-600 text-white border-red-700 shadow-sm animate-pulse' 
              : (priorityInfo?.badgeBg || 'bg-slate-100')
          }`}>
            {isUrgent ? '🔥 URGENTE' : (priorityInfo?.label || 'Media')}
          </span>
        </div>
      </div>

      {/* 2. DESCRIPCIÓN DEL TRABAJO / TÍTULO (Espacio amplio y adaptable; Parpadea si no ha sido asignada) */}
      <div className="mb-3 space-y-2">
        <h3 className={`font-black leading-tight break-words ${
          isPendingAssignment
            ? 'animate-title-blink text-amber-600 dark:text-amber-400 font-black'
            : 'text-slate-900 dark:text-white'
        } ${isFeatured ? 'text-xl sm:text-2xl md:text-3xl' : 'text-base sm:text-lg'}`}>
          {task.title}
        </h3>

        {task.description && (
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed break-words bg-slate-50 dark:bg-zinc-800/40 p-3 rounded-xl border border-slate-100 dark:border-zinc-800/80">
            {task.description}
          </p>
        )}
      </div>

      {/* 3. ESTATUS & 4. TIEMPO */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <span
          className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border ${statusInfo?.badgeBg || 'bg-slate-100'}`}
        >
          {statusInfo?.label || 'Estado'}
        </span>
        <span className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold flex items-center gap-1 ${semaforo.badgeClass}`}>
          <Timer className={`w-3.5 h-3.5 ${semaforo.iconClass}`} />
          <span>Lleva: {elapsedTimeStr}</span>
        </span>
      </div>

      {/* 5. TODO LO DEMÁS */}
      <div className="grid grid-cols-2 gap-2 text-xs text-slate-500 dark:text-zinc-400 pt-2.5 border-t border-slate-100 dark:border-zinc-800/80">
        <div className="flex items-center gap-1.5 min-w-0">
          {unassigned ? (
            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
              <UserX className="w-3.5 h-3.5" />
              <span>Sin Asignar</span>
            </span>
          ) : (
            <>
              {assignedTechs.length > 1 ? (
                <Users className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
              ) : (
                <User className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
              )}
              <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate" title={assignedNames}>
                {assignedNames}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 justify-end">
          <Clock className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          <span>Entrega: <strong className={overdue ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-800 dark:text-zinc-200'}>{formatDateShort(task.endDate)}</strong></span>
        </div>
      </div>
    </div>
  );
};
