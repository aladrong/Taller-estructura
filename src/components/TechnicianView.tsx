import React, { useState, useMemo, useEffect } from 'react';
import { 
  Task, 
  Technician, 
  TaskStatus, 
  Part, 
  isFernandoRosalesUser, 
  filterPartsForUser, 
  isMachineMaintenanceAuthorizedUser,
  resolveTechnicianName,
  CANONICAL_TECHNICIAN_NAMES
} from '../types';
import { TaskCard } from './TaskCard';
import {
  isTaskAssignedToTech,
  deduplicateTasks,
  getTaskCollaborationStatus,
  normalizeTaskId,
  OFF_HOURS_PAUSE_CATEGORY,
  getWorkHoursLabel,
  getOffHoursDefaultReason,
  resolveTechnicianScheduleKey,
  getTechnicianWeeklyScheduleSummary,
  WORK_SCHEDULE_CHANGED_EVENT,
  isTaskCompleted
} from '../utils/formatters';
import { 
  Wrench, 
  CheckCircle2, 
  Clock, 
  Filter, 
  Play, 
  RotateCcw, 
  LogOut, 
  ShieldCheck, 
  ChevronDown, 
  ChevronUp, 
  Layers, 
  Flame, 
  Sparkles,
  Pause,
  ArrowDown,
  MessageCircle,
  AlertTriangle,
  Car,
  Package,
  Search,
  Tag,
  Hash,
  ExternalLink,
  Plus,
  Info,
  Settings,
  Palette,
  Camera,
  Trash2,
  MessageSquare,
  Send,
  Edit3,
  X,
  ShieldAlert,
  FileText,
  Lock,
  Moon,
  CalendarClock,
  RefreshCw
} from 'lucide-react';
import { TechnicianSettingsModal, BG_THEMES } from './TechnicianSettingsModal';
import { VoiceDictationButton } from './VoiceDictationButton';
import { TaskDetailModal } from './TaskDetailModal';
import { processAvatarImageFile } from '../utils/imageUtils';
import { getWallpaperStyle } from '../utils/wallpapers';
import { ProlongedPauseAlertItem } from '../utils/whatsapp';

interface TechnicianViewProps {
  tasks: Task[];
  technicians: Technician[];
  activeTechId: string;
  onUpdateTaskStatus: (
    taskId: string,
    newStatus: TaskStatus,
    pauseReason?: string,
    pauseCategory?: string,
    closingNote?: string
  ) => Promise<void> | void;
  onAddLog: (taskId: string, author: string, message: string) => Promise<void> | void;
  onLockSession?: () => void;
  highlightedTaskId?: string | null;
  isFetchingHighlightedTask?: boolean;
  onManageParts?: (task: Task) => void;
  parts?: Part[];
  onOpenPartsCatalog?: () => void;
  onRequestPause?: (task: Task, defaultReason?: string, defaultCategory?: string) => void;
  onCompleteSubTask?: (taskId: string, techId?: string) => void;
  onReopenSubTask?: (taskId: string, techId?: string) => void;
  onOpenMachineMaintenance?: () => void;
  onSaveTechnician?: (tech: Partial<Technician>) => Promise<void> | void;
  prolongedPausedAlerts?: ProlongedPauseAlertItem[];
  longPauseThresholdHours?: number;
  onOpenProlongedPauseModal?: () => void;
}

export const TechnicianView: React.FC<TechnicianViewProps> = ({
  tasks,
  technicians,
  activeTechId,
  onUpdateTaskStatus,
  onAddLog,
  onLockSession,
  highlightedTaskId,
  isFetchingHighlightedTask = false,
  onManageParts,
  parts = [],
  onOpenPartsCatalog,
  onRequestPause,
  onCompleteSubTask,
  onReopenSubTask,
  onOpenMachineMaintenance,
  onSaveTechnician,
  prolongedPausedAlerts = [],
  longPauseThresholdHours = 24,
  onOpenProlongedPauseModal
}) => {
  // Tab/section filter: 'all' (organized sections), 'en_proceso', 'pausado', 'pendiente', 'completado', 'repuestos'
  const [activeTab, setActiveTab] = useState<'all' | 'en_proceso' | 'pausado' | 'pendiente' | 'completado' | 'repuestos'>('all');
  const [isCompletedSectionCollapsed, setIsCompletedSectionCollapsed] = useState<boolean>(false);
  const [partsSearchQuery, setPartsSearchQuery] = useState('');
  const [selectedPartsCategory, setSelectedPartsCategory] = useState('Todas');
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const directAvatarInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Direct WhatsApp / full order detail modal state (stored as ID so live updates sync automatically)
  const [detailModalTaskId, setDetailModalTaskId] = useState<string | null>(null);

  // High-visibility technician notes states
  const [highlightedNoteText, setHighlightedNoteText] = useState('');
  const [isSubmittingHighlightedNote, setIsSubmittingHighlightedNote] = useState(false);
  const highlightedNoteTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const [taskForCompletionNote, setTaskForCompletionNote] = useState<Task | null>(null);
  const [completionNoteText, setCompletionNoteText] = useState('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);

  // Reactive trigger when Admin updates working hours so timers/labels refresh immediately
  const [, setWorkScheduleVersion] = useState(0);
  useEffect(() => {
    const handleScheduleUpdate = () => setWorkScheduleVersion((v) => v + 1);
    window.addEventListener(WORK_SCHEDULE_CHANGED_EVENT, handleScheduleUpdate);
    window.addEventListener('tallertv-cloud-settings-hydrated', handleScheduleUpdate);
    return () => {
      window.removeEventListener(WORK_SCHEDULE_CHANGED_EVENT, handleScheduleUpdate);
      window.removeEventListener('tallertv-cloud-settings-hydrated', handleScheduleUpdate);
    };
  }, []);

  const activeTech = technicians.find((t) => t.id === activeTechId);
  const techName = useMemo(() => {
    return resolveTechnicianName(activeTech, activeTechId);
  }, [activeTech, activeTechId]);
  const isFernando = isFernandoRosalesUser(activeTechId, techName);
  const isMaintenanceAuthorized = isMachineMaintenanceAuthorizedUser('tecnico', activeTechId, techName, activeTech?.username);

  // Auto-heal: If technician name is "Nuevo Técnico" or "Nuevo Tecnico", restore canonical name
  useEffect(() => {
    if (activeTech) {
      const canonical = CANONICAL_TECHNICIAN_NAMES[activeTech.id] || (activeTech.id === 'tech-4' ? 'Cristian Urrutia' : null);
      const isGeneric = !activeTech.name || 
        activeTech.name === 'Nuevo Técnico' || 
        activeTech.name === 'Nuevo Tecnico' || 
        (activeTech.id === 'tech-4' && activeTech.name.toLowerCase().includes('nuevo'));
      if (canonical && isGeneric && onSaveTechnician) {
        onSaveTechnician({
          ...activeTech,
          name: canonical
        });
      }
    }
  }, [activeTech?.id, activeTech?.name, onSaveTechnician]);

  const handleDirectAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeTech) return;
    setIsUploadingPhoto(true);
    try {
      const compressedDataUrl = await processAvatarImageFile(file);
      if (onSaveTechnician) {
        await onSaveTechnician({
          id: activeTech.id,
          name: techName, // Strictly preserve technician canonical name (e.g. Cristian Urrutia, Alejandra Rivera, etc.)
          role: activeTech.role,
          specialty: activeTech.specialty,
          phone: activeTech.phone,
          avatarUrl: compressedDataUrl
        });
      }
    } catch (err) {
      console.error('Error al procesar la foto de perfil:', err);
    } finally {
      setIsUploadingPhoto(false);
      if (directAvatarInputRef.current) {
        directAvatarInputRef.current.value = '';
      }
    }
  };

  const handleDirectRemoveAvatar = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeTech || !onSaveTechnician) return;
    setIsUploadingPhoto(true);
    try {
      await onSaveTechnician({
        id: activeTech.id,
        name: techName,
        avatarUrl: '',
        removeAvatar: true
      });
      try {
        const themeRaw = localStorage.getItem(`tech_theme_${activeTech.id}`);
        if (themeRaw) {
          const parsed = JSON.parse(themeRaw);
          delete parsed.avatarUrl;
          localStorage.setItem(`tech_theme_${activeTech.id}`, JSON.stringify(parsed));
        }
      } catch {}
    } catch (err) {
      console.error('Error al quitar foto de perfil:', err);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Filter parts strictly according to user permissions:
  // - Fernando Rosales: ONLY sees Industrial parts, CANNOT see any other parts.
  // - Other technicians: CANNOT see Industrial parts, can see all other parts.
  const visibleParts = useMemo(() => {
    return filterPartsForUser(parts, 'tecnico', activeTechId, techName);
  }, [parts, activeTechId, techName]);

  // Categories available in the parts catalog for this technician
  const partsCategories = useMemo(() => {
    if (isFernando) {
      // Fernando Rosales can only see 'Todas' (industrial) and 'Industrial'
      return ['Todas', 'Industrial'];
    }
    const set = new Set<string>();
    ['Filtros', 'Frenos', 'Fluidos', 'Motor', 'Eléctrico', 'Suspensión', 'Transmisión', 'General'].forEach((c) => set.add(c));
    visibleParts.forEach((p) => {
      if (p.category && p.category.trim().toLowerCase() !== 'industrial') {
        set.add(p.category);
      }
    });
    return ['Todas', ...Array.from(set)];
  }, [visibleParts, isFernando]);

  // Filtered parts catalog for technician consultation
  const filteredParts = useMemo(() => {
    const q = partsSearchQuery.toLowerCase().trim();
    return visibleParts.filter((p) => {
      const matchCat = selectedPartsCategory === 'Todas' || p.category === selectedPartsCategory;
      const matchQuery =
        !q ||
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q));
      return matchCat && matchQuery;
    });
  }, [visibleParts, partsSearchQuery, selectedPartsCategory]);

  // Base list of tasks assigned to this technician (strictly deduplicated by canonical task ID and plate)
  const myTasks = useMemo(() => {
    if (!activeTechId || activeTechId === 'all') return [];
    const raw = tasks.filter((t) => isTaskAssignedToTech(t, activeTechId, technicians));
    return deduplicateTasks(raw);
  }, [tasks, activeTechId, technicians]);

  const handleSendHighlightedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!highlightedTask || isTaskCompleted(highlightedTask.status)) return;
    if (!highlightedNoteText.trim()) {
      highlightedNoteTextareaRef.current?.focus();
      return;
    }
    setIsSubmittingHighlightedNote(true);
    try {
      await onAddLog(highlightedTask.id, techName, highlightedNoteText.trim());
      setHighlightedNoteText('');
    } catch (err) {
      console.error('Error al guardar comentario rápido:', err);
    } finally {
      setIsSubmittingHighlightedNote(false);
    }
  };

  const handleConfirmCompletion = async () => {
    if (!taskForCompletionNote || isSubmittingCompletion) return;
    setIsSubmittingCompletion(true);
    const taskId = taskForCompletionNote.id;
    const noteToSave = completionNoteText.trim();
    try {
      // Pass closingNote atomically with status='completado' so the final note is persisted BEFORE the order becomes immutable.
      const statusUpdatePromise = onUpdateTaskStatus(
        taskId,
        'completado',
        undefined,
        undefined,
        noteToSave || undefined
      );
      setTaskForCompletionNote(null);
      setCompletionNoteText('');

      if (activeTab !== 'all') {
        setActiveTab('completado');
      }
      setIsCompletedSectionCollapsed(false);

      await statusUpdatePromise;

      setTimeout(() => {
        const el = document.getElementById(`task-card-${taskId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 150);
    } catch (err) {
      console.error('Error al finalizar orden:', err);
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  // Dedicated status handler for technician view:
  // Automatically updates status and navigates to the target tab only if filtered by a specific tab,
  // so the whole screen never abruptly disappears when working on 'all'.
  const handleTechnicianStatusChange = (taskId: string, newStatus: TaskStatus) => {
    const canId = normalizeTaskId(taskId);
    const target = tasks.find((t) => normalizeTaskId(t.id) === canId);

    // STRICT RULE: Once a work order is completed/closed, NOBODY can reopen or modify it.
    if (target && isTaskCompleted(target.status)) {
      return;
    }

    if (newStatus === 'pausado' && onRequestPause) {
      if (target) {
        onRequestPause(target);
        return;
      }
    }

    // When marking completed, ALWAYS show confirmation modal asking whether to close the order or not
    if (newStatus === 'completado') {
      if (target) {
        setDetailModalTaskId(null);
        setTaskForCompletionNote(target);
        setCompletionNoteText('');
        return;
      }
    }

    onUpdateTaskStatus(taskId, newStatus);

    // Only switch tab if the technician had already chosen a specific filter tab (not 'all')
    if (activeTab !== 'all') {
      if (newStatus === 'pausado') {
        setActiveTab('pausado');
      } else if (newStatus === 'en_proceso') {
        setActiveTab('en_proceso');
      } else if (newStatus === 'completado') {
        setActiveTab('completado');
      } else if (newStatus === 'pendiente') {
        setActiveTab('pendiente');
      }
    }

    // In 'all' view, ensure completed section is expanded so it remains visible
    if (newStatus === 'completado') {
      setIsCompletedSectionCollapsed(false);
    }

    // Scroll smoothly to ensure the card stays in view
    setTimeout(() => {
      const el = document.getElementById(`task-card-${taskId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 150);
  };

  // Find targeted task if arriving from WhatsApp — STRICTLY scoped to myTasks (never another technician's order!)
  // CRITICAL REQUIREMENT: Links for in_process and paused tasks continue working.
  // BUT links for completed tasks MUST NO LONGER work or highlight (accessible only by navigating inside the app)
  const highlightedTask = useMemo(() => {
    if (!highlightedTaskId) return null;
    const normHighlight = normalizeTaskId(highlightedTaskId).toLowerCase();
    const target = myTasks.find(
      (t) =>
        t.id.toLowerCase() === highlightedTaskId.toLowerCase() ||
        normalizeTaskId(t.id).toLowerCase() === normHighlight
    );
    if (!target) return null;
    // Deactivate link for completed or cancelled orders
    if (target.status === 'completado' || target.status === 'cancelado') {
      return null;
    }
    return target;
  }, [myTasks, highlightedTaskId]);

  // Detect if the linked task exists in the system but belongs strictly to OTHER technicians
  const unauthorizedHighlightedTask = useMemo(() => {
    if (!highlightedTaskId || highlightedTask) return false;
    const normHighlight = normalizeTaskId(highlightedTaskId).toLowerCase();
    const anyMatch = tasks.find(
      (t) =>
        t.id.toLowerCase() === highlightedTaskId.toLowerCase() ||
        normalizeTaskId(t.id).toLowerCase() === normHighlight
    );
    if (!anyMatch) return false;
    if (anyMatch.status === 'completado' || anyMatch.status === 'cancelado') return false;
    return !isTaskAssignedToTech(anyMatch, activeTechId, technicians);
  }, [highlightedTaskId, highlightedTask, tasks, activeTechId, technicians]);

  const selectedDetailTask = useMemo(() => {
    if (!detailModalTaskId) return null;
    const canDetail = normalizeTaskId(detailModalTaskId).toLowerCase();
    return myTasks.find((t) => normalizeTaskId(t.id).toLowerCase() === canDetail) || null;
  }, [myTasks, detailModalTaskId]);

  const handleLocateHighlightedCard = () => {
    if (!highlightedTask) return;
    setDetailModalTaskId(null);
    if (activeTab !== 'all' && activeTab !== highlightedTask.status) {
      setActiveTab('all');
    }
    if (highlightedTask.status === 'completado') {
      setIsCompletedSectionCollapsed(false);
    }
    setTimeout(() => {
      const el = document.getElementById(`task-card-${highlightedTask.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
  };

  const lastAutoOpenedHighlightRef = React.useRef<string | null>(null);

  // Auto-open the specific assigned order directly when arriving from WhatsApp 1-click link
  useEffect(() => {
    if (!highlightedTask) return;
    if (lastAutoOpenedHighlightRef.current === highlightedTask.id) return;
    lastAutoOpenedHighlightRef.current = highlightedTask.id;

    if (highlightedTask.status === 'en_proceso') {
      setActiveTab('en_proceso');
    } else if (highlightedTask.status === 'pausado') {
      setActiveTab('pausado');
    } else if (highlightedTask.status === 'pendiente') {
      setActiveTab('pendiente');
    } else {
      setActiveTab('all');
    }

    // Open the focused order detail view directly so 1 click from WhatsApp lands ON that order
    setDetailModalTaskId(highlightedTask.id);

    const timer = setTimeout(() => {
      const el = document.getElementById(`task-card-${highlightedTask.id}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [highlightedTask]);

  // Separate tasks into distinct groups so completed and paused tasks never mix with active ones
  const inProgressTasks = useMemo(() => {
    return myTasks
      .filter((t) => t.status === 'en_proceso')
      .sort((a, b) => {
        // Urgent priority first
        if (a.priority === 'urgente' && b.priority !== 'urgente') return -1;
        if (b.priority === 'urgente' && a.priority !== 'urgente') return 1;
        return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
      });
  }, [myTasks]);

  const pausedTasks = useMemo(() => {
    return myTasks
      .filter((t) => t.status === 'pausado')
      .sort((a, b) => {
        // Urgent priority first
        if (a.priority === 'urgente' && b.priority !== 'urgente') return -1;
        if (b.priority === 'urgente' && a.priority !== 'urgente') return 1;
        return new Date(b.updatedAt || b.pausedAt || 0).getTime() - new Date(a.updatedAt || a.pausedAt || 0).getTime();
      });
  }, [myTasks]);

  const pendingTasks = useMemo(() => {
    return myTasks
      .filter((t) => t.status === 'pendiente')
      .sort((a, b) => {
        // Urgent priority first
        if (a.priority === 'urgente' && b.priority !== 'urgente') return -1;
        if (b.priority === 'urgente' && a.priority !== 'urgente') return 1;
        return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
      });
  }, [myTasks]);

  const completedTasks = useMemo(() => {
    return myTasks
      .filter((t) => t.status === 'completado' || t.status === 'cancelado')
      .sort((a, b) => {
        // Most recently updated/completed first
        const timeA = new Date(a.updatedAt || a.startDate).getTime();
        const timeB = new Date(b.updatedAt || b.startDate).getTime();
        return timeB - timeA;
      });
  }, [myTasks]);

  const currentBgStyle = useMemo(() => {
    let customBg = activeTech?.customBgUrl;
    let bgThemeId = activeTech?.bgTheme;
    if (!customBg && activeTech?.id && typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`tech_theme_${activeTech.id}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed.customBgUrl) customBg = parsed.customBgUrl;
          if (parsed.bgTheme && !bgThemeId) bgThemeId = parsed.bgTheme;
        }
      } catch (e) {}
    }
    return getWallpaperStyle(bgThemeId, customBg);
  }, [activeTech?.bgTheme, activeTech?.customBgUrl, activeTech?.id]);

  return (
    <div 
      className="space-y-6 pb-16 transition-all duration-300 rounded-3xl p-1.5 sm:p-4"
      style={currentBgStyle ? { ...currentBgStyle, minHeight: '100%' } : undefined}
    >
      
      {/* Tech Profile Banner */}
      <div 
        className={`text-white p-5 sm:p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-300 ${
          !activeTech?.themeColor ? 'bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600' : ''
        }`}
        style={activeTech?.themeColor ? {
          background: `linear-gradient(135deg, ${activeTech.themeColor} 0%, #1e1b4b 100%)`
        } : undefined}
      >
        <div className="flex items-center gap-4">
          <div className="relative group shrink-0">
            <button
              type="button"
              disabled={isUploadingPhoto}
              onClick={() => directAvatarInputRef.current?.click()}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden flex items-center justify-center font-black text-xl border-2 border-white/50 shadow-md relative cursor-pointer active:scale-95 transition-all group-hover:ring-4 group-hover:ring-white/40"
              style={{ backgroundColor: activeTech?.avatarColor || 'rgba(255, 255, 255, 0.2)' }}
              title="Toca para tomarte una foto con la cámara o elegir una de tu galería"
            >
              {activeTech?.avatarUrl ? (
                <img 
                  src={activeTech.avatarUrl} 
                  alt={techName} 
                  className="w-full h-full object-cover" 
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                techName.substring(0, 2).toUpperCase()
              )}

              {/* Hover / Active Camera Overlay */}
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px] font-bold flex-col gap-0.5">
                <Camera className="w-5 h-5 text-white" />
                <span className="text-[9px]">Editar</span>
              </div>
            </button>

            {/* Direct Camera Edit Badge Button */}
            <button
              type="button"
              disabled={isUploadingPhoto}
              onClick={() => directAvatarInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-cyan-500 hover:bg-cyan-400 text-white flex items-center justify-center shadow-lg border-2 border-white dark:border-zinc-900 cursor-pointer active:scale-90 transition-transform"
              title="Tomar foto con cámara o abrir galería"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>

            {/* Quick Remove Photo Badge Button */}
            {activeTech?.avatarUrl && (
              <button
                type="button"
                disabled={isUploadingPhoto}
                onClick={handleDirectRemoveAvatar}
                className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg border-2 border-white dark:border-zinc-900 cursor-pointer active:scale-90 transition-transform"
                title="Quitar foto de perfil"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}

            <input
              type="file"
              ref={directAvatarInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleDirectAvatarUpload}
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-200">
                Panel del Técnico
              </span>
              {activeTech && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white border border-white/30">
                  <ShieldCheck className="w-3 h-3 text-emerald-300" />
                  Sesión Activa
                </span>
              )}
            </div>
            <h2 className="text-2xl font-black tracking-tight">
              ¡Hola, {techName}!
            </h2>
            <p className="text-xs text-cyan-100 mt-0.5 font-medium">
              {activeTech ? `${activeTech.specialty} • ${activeTech.role}` : 'Visualizando tareas asignadas'}
            </p>
          </div>
        </div>

        {/* Quick Tech Stats & Actions */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <div className="grid grid-cols-4 sm:flex items-center gap-1 sm:gap-2 bg-white/10 backdrop-blur-xs p-1.5 sm:p-2.5 rounded-2xl border border-white/20 text-xs font-bold w-full sm:w-auto">
            <button
              onClick={() => setActiveTab('en_proceso')}
              className={`text-center px-1.5 sm:px-2.5 py-1 rounded-xl transition-all ${
                activeTab === 'en_proceso' ? 'bg-white/25 shadow-xs' : 'hover:bg-white/10'
              }`}
            >
              <span className="block text-cyan-300 text-base sm:text-lg font-black leading-tight">{inProgressTasks.length}</span>
              <span className="text-cyan-100 text-[9px] sm:text-[10px] uppercase tracking-wider">Proceso</span>
            </button>
            <div className="hidden sm:block w-px h-7 bg-white/20" />
            <button
              onClick={() => setActiveTab('pendiente')}
              className={`text-center px-1.5 sm:px-2.5 py-1 rounded-xl transition-all ${
                activeTab === 'pendiente' ? 'bg-white/25 shadow-xs' : 'hover:bg-white/10'
              }`}
            >
              <span className="block text-amber-300 text-base sm:text-lg font-black leading-tight">{pendingTasks.length}</span>
              <span className="text-amber-100 text-[9px] sm:text-[10px] uppercase tracking-wider">Pend.</span>
            </button>
            <div className="hidden sm:block w-px h-7 bg-white/20" />
            <button
              onClick={() => setActiveTab('completado')}
              className={`text-center px-1.5 sm:px-2.5 py-1 rounded-xl transition-all ${
                activeTab === 'completado' ? 'bg-white/25 shadow-xs' : 'hover:bg-white/10'
              }`}
            >
              <span className="block text-emerald-300 text-base sm:text-lg font-black leading-tight">{completedTasks.length}</span>
              <span className="text-emerald-100 text-[9px] sm:text-[10px] uppercase tracking-wider">Listas</span>
            </button>
            <div className="hidden sm:block w-px h-7 bg-white/20" />
            <button
              onClick={() => setActiveTab('repuestos')}
              className={`text-center px-1.5 sm:px-2.5 py-1 rounded-xl transition-all ${
                activeTab === 'repuestos' ? 'bg-amber-400 text-slate-950 shadow-xs' : 'hover:bg-white/10'
              }`}
              title="Ver piezas y repuestos"
            >
              <span className={`block text-base sm:text-lg font-black leading-tight ${activeTab === 'repuestos' ? 'text-slate-950' : 'text-amber-300'}`}>
                {visibleParts.length}
              </span>
              <span className={`text-[9px] sm:text-[10px] uppercase tracking-wider ${activeTab === 'repuestos' ? 'text-slate-800 font-extrabold' : 'text-amber-100'}`}>
                Piezas
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start pt-1 sm:pt-0">
            {isMaintenanceAuthorized && onOpenMachineMaintenance && (
              <button
                onClick={onOpenMachineMaintenance}
                className="flex-1 sm:flex-initial px-3 py-2 sm:p-3 bg-violet-500/25 hover:bg-violet-500/40 text-white rounded-2xl border border-violet-300/40 transition-all text-xs font-bold flex items-center justify-center sm:flex-col gap-1 shrink-0 active:scale-95 cursor-pointer shadow-xs"
                title="Mantenimiento de Máquinas"
              >
                <Settings className="w-4 h-4 text-violet-200 shrink-0" />
                <span className="text-[11px] sm:text-[10px]">Máquinas</span>
              </button>
            )}

            {activeTech && (
              <button
                onClick={() => setIsSettingsModalOpen(true)}
                className="flex-1 sm:flex-initial px-3 py-2 sm:p-3 bg-white/20 hover:bg-white/30 text-white rounded-2xl border border-white/30 transition-all text-xs font-bold flex items-center justify-center sm:flex-col gap-1 shrink-0 active:scale-95 cursor-pointer shadow-xs"
                title="Personalizar mi perfil, contraseña, avatar y temas IA"
              >
                <Palette className="w-4 h-4 text-amber-200 shrink-0" />
                <span className="text-[11px] sm:text-[10px]">Ajustes</span>
              </button>
            )}

            {onLockSession && activeTech && (
              <button
                onClick={onLockSession}
                className="flex-1 sm:flex-initial px-3 py-2 sm:p-3 bg-red-500/25 hover:bg-red-500/40 text-white rounded-2xl border border-red-300/40 transition-all text-xs font-bold flex items-center justify-center sm:flex-col gap-1 shrink-0 active:scale-95 cursor-pointer shadow-xs"
                title="Cerrar sesión de técnico"
              >
                <LogOut className="w-4 h-4 text-rose-200 shrink-0" />
                <span className="text-[11px] sm:text-[10px]">Salir</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mi Horario Laboral Automático (Turno esta semana, sábado y próxima rotación) */}
      {activeTech && (() => {
        const myScheduleKey =
          resolveTechnicianScheduleKey(activeTech.id) || resolveTechnicianScheduleKey(techName);
        const mySchedule = myScheduleKey ? getTechnicianWeeklyScheduleSummary(myScheduleKey) : null;

        return (
          <div className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-indigo-200/80 dark:border-indigo-800/60 rounded-2xl px-4 py-3 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-600/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Tu Horario Laboral (Esta Semana)
                  </span>
                  {mySchedule?.isRotatingPair && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30 text-[10px] font-bold">
                      <RefreshCw className="w-2.5 h-2.5" />
                      Turno Rotativo
                    </span>
                  )}
                </div>

                {mySchedule ? (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800">
                      {mySchedule.weekdayDaysPrefix}: {mySchedule.weekdayLabel}
                    </span>
                    {mySchedule.fridayLabel && (
                      <span className="text-xs font-mono font-black px-2.5 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800">
                        {mySchedule.fridayLabel}
                      </span>
                    )}
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${
                        mySchedule.worksThisSaturday
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
                      }`}
                    >
                      {mySchedule.thisSaturdayLabel}
                    </span>
                    {!mySchedule.thisSaturdayLabel.includes('Dom') && (
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
                        Dom: Libre
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-mono font-bold text-slate-700 dark:text-zinc-200 mt-0.5">
                    Horario estándar del taller: {getWorkHoursLabel()}
                  </p>
                )}
              </div>
            </div>

            {mySchedule && (
              <div className="flex flex-wrap md:flex-col md:items-end gap-1.5 text-[11px] shrink-0 pl-12 md:pl-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-bold border ${
                    mySchedule.worksToday
                      ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-zinc-700'
                  }`}
                >
                  <Clock className="w-3 h-3" />
                  <span>Hoy: {mySchedule.todayLabel}</span>
                </span>
                {mySchedule.nextWeekLabel && (
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 flex items-center gap-1">
                    <RefreshCw className="w-3 h-3 text-indigo-500 shrink-0" />
                    <span>{mySchedule.nextWeekLabel}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Prolonged Pause (>= 24h) Alert Banner for Technician */}
      {prolongedPausedAlerts.length > 0 && onOpenProlongedPauseModal && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-500/15 dark:bg-amber-950/60 border-2 border-amber-500/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                {prolongedPausedAlerts.length === 1
                  ? `Tienes 1 orden en pausa desde hace ≥ ${longPauseThresholdHours}h`
                  : `Tienes ${prolongedPausedAlerts.length} órdenes en pausa desde hace ≥ ${longPauseThresholdHours}h`}
              </p>
              <p className="text-xs text-slate-700 dark:text-zinc-300 truncate mt-0.5">
                {prolongedPausedAlerts
                  .slice(0, 2)
                  .map((a) => `${a.task.licensePlate || a.task.title} (${a.pausedDurationText})`)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenProlongedPauseModal}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Ver Alerta / WhatsApp</span>
          </button>
        </div>
      )}

      {/* Loading Highlighted Order Banner */}
      {highlightedTaskId && !highlightedTask && isFetchingHighlightedTask && (
        <div className="p-4 rounded-3xl bg-cyan-500/15 dark:bg-cyan-950/60 border-2 border-cyan-500/40 flex items-center gap-3 text-xs sm:text-sm font-bold text-cyan-900 dark:text-cyan-200 shadow-lg animate-pulse">
          <span className="w-3 h-3 rounded-full bg-cyan-500 animate-ping shrink-0" />
          <span>Buscando y abriendo tu orden asignada desde WhatsApp...</span>
        </div>
      )}

      {/* Unauthorized Highlighted Order Guard Banner (Strictly isolates technician access) */}
      {unauthorizedHighlightedTask && (
        <div className="p-4 rounded-3xl bg-rose-500/15 dark:bg-rose-950/60 border-2 border-rose-500/45 flex items-start gap-3 text-xs sm:text-sm text-rose-900 dark:text-rose-200 shadow-lg">
          <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-black">Acceso Restringido — Orden de Otro Técnico</p>
            <p className="text-xs opacity-90 mt-0.5">
              Esta orden de trabajo está asignada a otro compañero. Tu sesión está identificada únicamente con tu perfil (<strong>{techName}</strong>) y tu número de teléfono, por lo que solo puedes ver tus propias órdenes.
            </p>
          </div>
        </div>
      )}

      {/* WhatsApp Arriving Highlight Banner */}
      {highlightedTask && (
        <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-emerald-500/15 dark:from-emerald-950/60 dark:via-teal-950/50 dark:to-emerald-950/60 backdrop-blur-md border-2 border-emerald-500/50 shadow-xl shadow-emerald-500/10 flex flex-col gap-4 animate-fadeIn relative z-10">
          {/* Top Row: Order Info + Action Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/30">
                <MessageCircle className="w-6 h-6 fill-white text-emerald-500" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-600 text-white shadow-xs">
                    Orden Asignada vía WhatsApp
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-600 dark:text-zinc-300">
                    #{highlightedTask.id.slice(0, 8).toUpperCase()}
                  </span>
                  {highlightedTask.licensePlate && (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200">
                      <Car className="w-3 h-3 text-indigo-500" />
                      <span>{highlightedTask.licensePlate}</span>
                    </span>
                  )}
                </div>
                <h4 className="font-black text-base text-slate-900 dark:text-white mt-1 break-words">
                  {highlightedTask.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-zinc-300 mt-0.5">
                  Has ingresado con tu perfil ({techName}) directamente a esta orden de trabajo.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {highlightedTask.status !== 'pendiente' && !isTaskCompleted(highlightedTask.status) && (
                <button
                  type="button"
                  onClick={() => handleTechnicianStatusChange(highlightedTask.id, 'pendiente')}
                  className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/40 text-xs font-bold transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                  title="Marcar como Pendiente"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Pendiente</span>
                </button>
              )}
              {highlightedTask.status !== 'en_proceso' && !isTaskCompleted(highlightedTask.status) && (
                <button
                  type="button"
                  onClick={() => handleTechnicianStatusChange(highlightedTask.id, 'en_proceso')}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 active:scale-95 text-white text-xs font-black shadow-md shadow-cyan-600/30 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{highlightedTask.status === 'pausado' ? 'Reanudar Trabajo' : 'Iniciar Trabajo Ahora'}</span>
                </button>
              )}
              {!isTaskCompleted(highlightedTask.status) && highlightedTask.status !== 'pausado' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (onRequestPause) {
                        onRequestPause(highlightedTask);
                      } else {
                        handleTechnicianStatusChange(highlightedTask.id, 'pausado');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 text-amber-900 dark:text-amber-200 border border-amber-500/50 text-xs font-bold transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                    title="Pausar esta orden por falta de refacción, clima u otra causa externa"
                  >
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pausar</span>
                  </button>
                  {onRequestPause && (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestPause(
                          highlightedTask,
                          getOffHoursDefaultReason(),
                          OFF_HOURS_PAUSE_CATEGORY
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-900 dark:text-indigo-200 border border-indigo-500/45 text-xs font-bold transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                      title={`Pausar por Fuera de Horario Laboral (${getWorkHoursLabel()}) • El tiempo de la orden NO se contabiliza mientras esté en esta pausa`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>Fuera de Horario</span>
                    </button>
                  )}
                </>
              )}
              {!isTaskCompleted(highlightedTask.status) && (
                (() => {
                  const highlightedCollab = getTaskCollaborationStatus(highlightedTask, technicians, activeTechId, 'tecnico');
                  return (
                    <>
                      {highlightedCollab.isMultiTech && (
                        !highlightedCollab.hasCompletedIndividual ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (onCompleteSubTask) {
                                onCompleteSubTask(highlightedTask.id, activeTechId);
                              } else {
                                handleTechnicianStatusChange(highlightedTask.id, 'completado');
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 active:scale-95 text-white text-xs font-black shadow-md shadow-cyan-600/30 transition-all cursor-pointer flex items-center gap-1.5"
                            title="Marcar tu sub-tarea individual como completada"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Completar Mi Sub-tarea</span>
                          </button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-3 py-2 rounded-xl bg-cyan-100 dark:bg-cyan-950/80 text-cyan-800 dark:text-cyan-200 text-xs font-bold border border-cyan-400/60 dark:border-cyan-700 flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                              <span>Sub-tarea Lista</span>
                            </span>
                            {onReopenSubTask && (
                              <button
                                type="button"
                                onClick={() => onReopenSubTask(highlightedTask.id, activeTechId)}
                                className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-black shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
                                title="Reabrir tu sub-tarea individual para continuar trabajando"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Reabrir Sub-tarea</span>
                              </button>
                            )}
                          </div>
                        )
                      )}
                      {highlightedCollab.canCloseGlobal && (
                        <button
                          type="button"
                          onClick={() => handleTechnicianStatusChange(highlightedTask.id, 'completado')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-black shadow-md shadow-emerald-600/30 transition-all cursor-pointer flex items-center gap-1.5 ring-2 ring-emerald-400/40"
                          title={highlightedCollab.isMultiTech ? 'Cerrar la Orden Global para todos' : 'Marcar como Completada'}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{highlightedCollab.isMultiTech ? '🏁 Cerrar Orden Global (Para Todos)' : 'Completar'}</span>
                        </button>
                      )}
                    </>
                  );
                })()
              )}
              {isTaskCompleted(highlightedTask.status) && (
                <span className="px-3.5 py-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-black border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Orden Cerrada • Solo Lectura</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setDetailModalTaskId(highlightedTask.id)}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-black shadow-md shadow-indigo-600/25 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Abrir Orden Completa</span>
              </button>
              <button
                type="button"
                onClick={handleLocateHighlightedCard}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 active:scale-95 border border-slate-200 dark:border-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold transition-all cursor-pointer"
              >
                Ubicar Tarjeta
              </button>
            </div>
          </div>

          {/* Quick Technician Comment Box directly in the WhatsApp banner (Full Width) */}
          {isTaskCompleted(highlightedTask.status) ? (
            <div className="w-full pt-3.5 border-t border-emerald-500/25 bg-white/80 dark:bg-zinc-900/80 p-3.5 sm:p-4 rounded-2xl shadow-inner flex items-center gap-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Esta orden ya fue cerrada. Está en modo solo lectura: nadie (ni administrador ni técnico) puede modificarla, agregar piezas ni añadir notas.</span>
            </div>
          ) : (
            <div className="w-full pt-3.5 border-t border-emerald-500/25 bg-white/80 dark:bg-zinc-900/80 p-3.5 sm:p-4 rounded-2xl shadow-inner">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Comentarios de Técnico: ¿Qué avance o trabajo realizaste?</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                  Sin límite de palabras
                </span>
              </div>

              {/* Quick 1-tap shortcut chips */}
              <div className="flex flex-wrap gap-1.5 mb-2.5">
                {[
                  '🔧 Diagnóstico iniciado',
                  '⚡ Pruebas de cableado OK',
                  '🛠️ Pieza reemplazada',
                  '⏳ Esperando prueba de ruta'
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setHighlightedNoteText((prev) => (prev.trim() ? `${prev.trim()} • ${chip}` : chip));
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-200 dark:border-zinc-700 hover:border-emerald-400 shadow-2xs active:scale-95 transition-all cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSendHighlightedNote} className="space-y-2.5">
                {/* Hands-free Voice Dictation Button for Technicians */}
                <VoiceDictationButton
                  variant="emerald"
                  label="Dictar Comentario por Audio"
                  disabled={isSubmittingHighlightedNote}
                  onTranscript={(transcribed) => {
                    setHighlightedNoteText((prev) =>
                      prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                    );
                  }}
                />

                <div className="relative">
                  <textarea
                    ref={highlightedNoteTextareaRef}
                    rows={3}
                    value={highlightedNoteText}
                    onChange={(e) => setHighlightedNoteText(e.target.value)}
                    placeholder="Escribe o dicta por audio paso a paso qué realizaste en este vehículo sin límite de palabras (Paso 1: Diagnóstico... Paso 2: Reparación... Paso 3: Pruebas...)..."
                    className="w-full bg-white dark:bg-zinc-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 border-2 border-emerald-400 dark:border-emerald-600 focus:outline-hidden focus:ring-2 focus:ring-emerald-500/40 font-medium shadow-xs resize-y min-h-[75px]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                    {highlightedNoteText.trim() ? highlightedNoteText.trim().split(/\s+/).length : 0} palabras escritas • Sin límite
                  </span>
                  <button
                    type="submit"
                    disabled={isSubmittingHighlightedNote}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/30 transition-all cursor-pointer shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSubmittingHighlightedNote ? 'Guardando...' : 'Agregar Comentario de Técnico'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Prominent Technician Notes Tip & Reminder Banner */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10 dark:from-indigo-950/30 dark:via-blue-950/20 dark:to-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 shadow-xs flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
          <MessageSquare className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h5 className="text-xs font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5 flex-wrap">
            <span>📝 Bitácora de Trabajo y Registro de Actividades</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300">
              Muy Importante
            </span>
          </h5>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
            Recuerda anotar en la sección <strong>"Bitácora y Notas"</strong> de cada orden los diagnósticos, cables o piezas reparadas. Tus notas quedan guardadas en el historial del vehículo y aparecen en el Reporte PDF para el cliente.
          </p>
        </div>
      </div>

      {/* Apartados & Tab Filter Navigation */}
      <div className="bg-white/5 dark:bg-zinc-900/5 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-slate-200/20 dark:border-zinc-800/30 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Todas ({myTasks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('en_proceso')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'en_proceso'
                ? 'bg-cyan-600 text-white shadow-xs'
                : 'text-cyan-700 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span>En Proceso ({inProgressTasks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('pausado')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'pausado'
                ? 'bg-amber-600 text-white shadow-xs font-black'
                : 'text-amber-800 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            <Pause className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>Pausadas ({pausedTasks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('pendiente')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'pendiente'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            <span>Pendientes ({pendingTasks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('completado')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'completado'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Completadas ({completedTasks.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('repuestos')}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              activeTab === 'repuestos'
                ? 'bg-amber-500 text-slate-950 shadow-xs font-extrabold'
                : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-amber-500" />
            <span>Repuestos ({visibleParts.length})</span>
          </button>

          {isMaintenanceAuthorized && onOpenMachineMaintenance && (
            <button
              onClick={onOpenMachineMaintenance}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-xs active:scale-95 ring-2 ring-violet-400/40 shrink-0 whitespace-nowrap"
              title="Abrir Mantenimiento de Máquinas"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Máquinas</span>
            </button>
          )}
        </div>

        {/* Informative indicator */}
        <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 px-2 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Al cambiar el estatus a "En Proceso" o "Completada", la orden pasa a su respectiva pestaña sin borrarse</span>
        </div>
      </div>

      {/* CONTENT SECTIONS: DEDICATED APARTADOS */}

      {/* 1. APARTADO: TAREAS EN PROCESO (Top priority, working on right now) */}
      {(activeTab === 'all' || activeTab === 'en_proceso') && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                <Play className="w-4 h-4 fill-current" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>En Proceso / Trabajando Ahora</span>
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                    {inProgressTasks.length}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Órdenes activas en tu bahía de trabajo en este momento
                </p>
              </div>
            </div>
          </div>

          {inProgressTasks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-3.5 sm:gap-5">
              {inProgressTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  role="tecnico"
                  technicians={technicians}
                  onUpdateStatus={handleTechnicianStatusChange}
                  onAddLog={onAddLog}
                  onManageParts={onManageParts}
                  onRequestPause={onRequestPause}
                  onCompleteSubTask={onCompleteSubTask}
                  onReopenSubTask={onReopenSubTask}
                  currentUserId={activeTechId}
                  currentUserName={techName}
                  isHighlighted={task.id === highlightedTaskId}
                />
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-100 dark:border-cyan-900/30 text-center">
              <p className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">
                No tienes ninguna tarea en proceso en este momento. ¡Elige una de las pendientes abajo para comenzar!
              </p>
            </div>
          )}
        </section>
      )}

      {/* 2. APARTADO: ÓRDENES EN PAUSA (Falta de piezas, lluvia, traslados) */}
      {(activeTab === 'all' || activeTab === 'pausado') && (
        <section className="space-y-3.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                <Pause className="w-4 h-4 fill-current" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Apartado: Órdenes en Pausa (Interrupción Temporal)</span>
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {pausedTasks.length}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Trabajos detenidos por causas externas (ir a comprar refacción por falta de stock, lluvia intensa, traslados o espera de cliente).
                </p>
              </div>
            </div>
          </div>

          {pausedTasks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-3.5 sm:gap-5">
              {pausedTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  role="tecnico"
                  technicians={technicians}
                  onUpdateStatus={handleTechnicianStatusChange}
                  onAddLog={onAddLog}
                  onManageParts={onManageParts}
                  onRequestPause={onRequestPause}
                  onCompleteSubTask={onCompleteSubTask}
                  onReopenSubTask={onReopenSubTask}
                  currentUserId={activeTechId}
                  currentUserName={techName}
                  isHighlighted={task.id === highlightedTaskId}
                />
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/30 text-center">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                No tienes ninguna orden pausada en este momento. Si necesitas detener un trabajo por falta de piezas o clima, presiona "Pausar" en tu orden en proceso.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 3. APARTADO: TAREAS PENDIENTES (Queue to be done) */}
      {(activeTab === 'all' || activeTab === 'pendiente') && (
        <section className="space-y-3.5 pt-2">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Pendientes por Iniciar</span>
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    {pendingTasks.length}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Cola de trabajo asignada lista para comenzar
                </p>
              </div>
            </div>
          </div>

          {pendingTasks.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-3.5 sm:gap-5">
              {pendingTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  role="tecnico"
                  technicians={technicians}
                  onUpdateStatus={handleTechnicianStatusChange}
                  onAddLog={onAddLog}
                  onManageParts={onManageParts}
                  onRequestPause={onRequestPause}
                  onCompleteSubTask={onCompleteSubTask}
                  onReopenSubTask={onReopenSubTask}
                  currentUserId={activeTechId}
                  currentUserName={techName}
                  isHighlighted={task.id === highlightedTaskId}
                />
              ))}
            </div>
          ) : (
            <div className="p-6 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30 text-center">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                No tienes tareas pendientes en tu cola. ¡Excelente!
              </p>
            </div>
          )}
        </section>
      )}

      {/* 4. APARTADO: TAREAS COMPLETADAS (Down at the bottom, cleanly separated) */}
      {(activeTab === 'all' || activeTab === 'completado') && (
        <section className="space-y-3.5 pt-4 border-t-2 border-dashed border-slate-200 dark:border-zinc-800/80">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Apartado de Tareas Completadas</span>
                  <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    {completedTasks.length}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Órdenes terminadas y archivadas para no confundirse con las tareas activas
                </p>
              </div>
            </div>

            {/* Collapse toggle in 'all' mode */}
            {activeTab === 'all' && completedTasks.length > 0 && (
              <button
                onClick={() => setIsCompletedSectionCollapsed(!isCompletedSectionCollapsed)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
                title={isCompletedSectionCollapsed ? 'Expandir tareas completadas' : 'Contraer para ahorrar espacio'}
              >
                <span>{isCompletedSectionCollapsed ? 'Mostrar completadas' : 'Ocultar completadas'}</span>
                {isCompletedSectionCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {completedTasks.length > 0 ? (
            !isCompletedSectionCollapsed ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 gap-3.5 sm:gap-5 opacity-90 transition-opacity">
                {completedTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    role="tecnico"
                    technicians={technicians}
                    onUpdateStatus={handleTechnicianStatusChange}
                    onAddLog={onAddLog}
                    onManageParts={onManageParts}
                    onRequestPause={onRequestPause}
                    onCompleteSubTask={onCompleteSubTask}
                    onReopenSubTask={onReopenSubTask}
                    currentUserId={activeTechId}
                    currentUserName={techName}
                    isHighlighted={task.id === highlightedTaskId}
                  />
                ))}
              </div>
            ) : (
              <div 
                onClick={() => setIsCompletedSectionCollapsed(false)}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 text-center cursor-pointer hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">
                  {completedTasks.length} {completedTasks.length === 1 ? 'tarea completada oculta' : 'tareas completadas ocultas'}. Haz clic para verlas.
                </span>
              </div>
            )
          ) : (
            <div className="p-6 rounded-2xl bg-slate-50 dark:bg-zinc-900/40 border border-slate-200 dark:border-zinc-800/60 text-center">
              <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Aún no has completado tareas hoy. Al dar clic en "Completar", bajarán automáticamente a este apartado.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 4. APARTADO DEDICADO: CATÁLOGO DE REPUESTOS INGRESADOS EN ADMINISTRACIÓN */}
      {activeTab === 'repuestos' && (
        <section className="space-y-4 animate-fadeIn">
          {/* Section Header */}
          <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:from-amber-950/30 dark:via-zinc-900 dark:to-zinc-900/40 p-4 sm:p-5 rounded-3xl border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                <Package className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-black text-slate-800 dark:text-zinc-100">
                    {isFernando ? 'Catálogo de Repuestos Industriales' : 'Catálogo de Repuestos del Taller'}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500 text-slate-950 shadow-xs">
                    {visibleParts.length} {isFernando ? 'Piezas Industriales' : 'Piezas en Almacén'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                  {isFernando
                    ? 'Catálogo exclusivo de componentes y repuestos industriales para Fernando Rosales.'
                    : 'Piezas e insumos registrados por Administración, disponibles en tiempo real.'}
                </p>
              </div>
            </div>

            {onOpenPartsCatalog && (
              <button
                type="button"
                onClick={onOpenPartsCatalog}
                className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-md shadow-amber-500/20 shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Abrir Gestor Completo</span>
              </button>
            )}
          </div>

          {/* Search & Category Filter Bar */}
          <div className="bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-xs space-y-3">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={partsSearchQuery}
                onChange={(e) => setPartsSearchQuery(e.target.value)}
                placeholder="Buscar por clave (ej. ELEC4.4.128), nombre de la pieza o descripción..."
                className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-zinc-200 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
              {partsSearchQuery && (
                <button
                  type="button"
                  onClick={() => setPartsSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
                <Tag className="w-3 h-3 text-amber-500" /> Categorías:
              </span>
              {partsCategories.map((cat) => {
                const count = cat === 'Todas' ? visibleParts.length : visibleParts.filter((p) => p.category === cat).length;
                const isSelected = selectedPartsCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedPartsCategory(cat)}
                    className={`px-3 py-1 rounded-xl font-bold whitespace-nowrap transition-all cursor-pointer text-xs ${
                      isSelected
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {cat} <span className="opacity-75 text-[10px]">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row-Based Parts Table/List with full title and technical information */}
          <div className="space-y-3">
            {filteredParts.length > 0 ? (
              filteredParts.map((part) => {
                const targetTask = inProgressTasks[0] || pendingTasks[0];
                const usedInActiveTask = targetTask?.usedParts?.find(
                  (up) => (up.partId && up.partId === part.id) || (up.code && up.code.toUpperCase() === part.code.toUpperCase())
                );

                return (
                  <div
                    key={part.id}
                    className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 hover:border-amber-500/50 rounded-2xl p-3.5 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-start justify-between gap-4 transition-all"
                  >
                    {/* Left: Code, Full Name, Category, Description */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="flex flex-col items-center gap-1 shrink-0">
                        <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shadow-2xs">
                          {part.code}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500 uppercase tracking-wider">
                          {part.unit || 'pza'}
                        </span>
                      </div>
                      
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white break-words leading-snug">
                            {part.name}
                          </h4>
                          {part.category && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 inline-flex items-center gap-1">
                              <Tag className="w-3 h-3 text-amber-500" />
                              {part.category}
                            </span>
                          )}
                          {usedInActiveTask && (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                              En tu orden activa (x{usedInActiveTask.quantity})
                            </span>
                          )}
                        </div>

                        {/* Full Description & Compatibility */}
                        {part.description ? (
                          <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-800/60 p-2.5 rounded-xl border border-slate-200/70 dark:border-zinc-700/60 flex items-start gap-2">
                            <Info className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <span className="font-bold text-[10px] text-slate-500 dark:text-zinc-400 block mb-0.5 uppercase tracking-wider">
                                Especificaciones / Compatibilidad:
                              </span>
                              <p className="break-words leading-relaxed text-slate-700 dark:text-zinc-200 font-medium">
                                {part.description}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-400 dark:text-zinc-500 italic">
                            Sin observaciones técnicas adicionales registradas.
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right: Stock Badge & Quick Action */}
                    <div className="flex items-center justify-between md:flex-col md:items-end gap-3 shrink-0 pt-2.5 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-zinc-800">
                      {/* Stock & Unit Indicator */}
                      <div className="flex flex-col md:items-end gap-0.5">
                        <span
                          className={`text-xs font-black px-3 py-1 rounded-xl border flex items-center gap-1.5 shadow-2xs ${
                            part.stock > 5
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                              : part.stock > 0
                              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                              : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              part.stock > 5 ? 'bg-emerald-500 animate-pulse' : part.stock > 0 ? 'bg-amber-500' : 'bg-rose-500'
                            }`}
                          />
                          <span>
                            {part.stock > 0
                              ? `${part.stock} ${part.unit || 'pza'} en almacén`
                              : `Agotado (0 ${part.unit || 'pza'})`}
                          </span>
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 dark:text-zinc-500">
                          {part.stock > 5 ? 'Disponible para uso inmediato' : part.stock > 0 ? 'Stock bajo en inventario' : 'Requiere reabastecimiento'}
                        </span>
                      </div>

                      {/* Action to use in current task */}
                      {onManageParts && targetTask && (
                        <button
                          type="button"
                          disabled={part.stock <= 0}
                          onClick={() => {
                            if (part.stock > 0) {
                              onManageParts(targetTask);
                            }
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-md ${
                            part.stock <= 0
                              ? 'bg-slate-200 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500 cursor-not-allowed opacity-70'
                              : 'bg-slate-900 hover:bg-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white cursor-pointer active:scale-95'
                          }`}
                          title={
                            part.stock <= 0
                              ? 'Pieza agotada en el almacén general (0 existencias)'
                              : `Registrar esta pieza en tu orden ${targetTask.licensePlate || targetTask.title}`
                          }
                        >
                          <Plus className={`w-3.5 h-3.5 ${part.stock <= 0 ? 'text-slate-400' : 'text-amber-400'}`} />
                          <span>
                            {part.stock <= 0
                              ? 'Agotada (Stock 0)'
                              : `Usar en Orden ${targetTask.licensePlate ? `[${targetTask.licensePlate}]` : ''}`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-center">
                <Package className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                  No se encontraron repuestos con "{partsSearchQuery}"
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Prueba cambiando la categoría o revisa la ortografía de la clave o nombre.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Empty State when no tasks exist at all */}
      {myTasks.length === 0 && activeTab !== 'repuestos' && (
        <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-12 text-center shadow-xs">
          <Wrench className="w-10 h-10 text-slate-400 mx-auto mb-3 opacity-60" />
          <h4 className="text-base font-bold text-slate-800 dark:text-zinc-200">
            No tienes órdenes de trabajo asignadas
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-sm mx-auto">
            El administrador te asignará nuevas tareas que aparecerán organizadas en este panel en tiempo real.
          </p>
        </div>
      )}

      {/* Technician Settings & Personalization Modal */}
      {isSettingsModalOpen && activeTech && (
        <TechnicianSettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
          technician={activeTech}
          onSave={async (updatedTech) => {
            if (onSaveTechnician) {
              await onSaveTechnician(updatedTech);
            }
          }}
        />
      )}

      {/* Explicit Close Confirmation Modal: asks technician to confirm before permanently closing the order */}
      {taskForCompletionNote && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-fadeIn">
          <div
            className="bg-white dark:bg-zinc-900 border-2 border-emerald-500/40 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-close-order-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="confirm-close-order-title" className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                    ¿Confirmas que deseas cerrar esta orden?
                  </h3>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {taskForCompletionNote.licensePlate && (
                      <span className="font-mono text-xs font-black px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300">
                        {taskForCompletionNote.licensePlate}
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-600 dark:text-zinc-400">
                      {taskForCompletionNote.title}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={() => {
                  setTaskForCompletionNote(null);
                  setCompletionNoteText('');
                }}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                title="Cancelar y mantener abierta"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Prominent irreversible notice for everyone */}
            <div className="p-3.5 rounded-2xl bg-amber-500/12 dark:bg-amber-950/40 border border-amber-500/40 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                <p className="font-black">Cierre definitivo (solo lectura)</p>
                <p className="mt-0.5 opacity-95">
                  Una vez que completes y cierres esta orden de trabajo, quedará bloqueada permanentemente: <strong>nadie (ni administrador ni técnico) podrá volver a abrirla, modificarla, agregar piezas ni editar notas</strong>.
                </p>
              </div>
            </div>

            {/* Optional final repair comment / report */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Edit3 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Comentario o trabajo realizado (opcional):</span>
                </label>
                <span className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md">
                  {completionNoteText.trim() ? completionNoteText.trim().split(/\s+/).length : 0} palabras • Sin límite
                </span>
              </div>

              {/* Quick 1-tap shortcut chips */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  '🔧 Diagnóstico y reparación del sistema eléctrico',
                  '⚡ Revisión de cableado y sustitución de fusibles',
                  '🛠️ Sustitución de componentes y pruebas OK',
                  '✅ Mantenimiento preventivo general completado',
                  '🚗 Prueba de encendido y funcionamiento exitosa'
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setCompletionNoteText((prev) => (prev.trim() ? `${prev.trim()} • ${chip}` : chip));
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 border border-slate-300 dark:border-zinc-700 hover:border-emerald-500 shadow-2xs active:scale-95 transition-all cursor-pointer text-left"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <VoiceDictationButton
                variant="emerald"
                compact
                label="Dictar Reporte Final por Audio"
                disabled={isSubmittingCompletion}
                onTranscript={(transcribed) => {
                  setCompletionNoteText((prev) =>
                    prev.trim() ? `${prev.trim()} ${transcribed}` : transcribed
                  );
                }}
              />

              <textarea
                rows={3}
                value={completionNoteText}
                onChange={(e) => setCompletionNoteText(e.target.value)}
                placeholder="Opcional: escribe o dicta el resumen del trabajo realizado antes de cerrar la orden (se guardará en la bitácora y en los reportes PDF/Excel)..."
                className="w-full bg-slate-50 dark:bg-zinc-800/80 rounded-2xl p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 border-2 border-emerald-400/70 dark:border-emerald-600 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30 resize-y min-h-[80px] font-medium shadow-xs leading-relaxed"
              />
            </div>

            {/* Clear Confirm / Cancel Actions */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={() => {
                  setTaskForCompletionNote(null);
                  setCompletionNoteText('');
                }}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-300 dark:border-zinc-700 text-xs font-extrabold disabled:opacity-50 transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" />
                <span>No, cancelar</span>
              </button>

              <button
                type="button"
                disabled={isSubmittingCompletion}
                onClick={handleConfirmCompletion}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 text-white text-xs font-black shadow-lg shadow-emerald-600/30 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isSubmittingCompletion
                    ? 'Cerrando orden...'
                    : completionNoteText.trim()
                    ? 'Sí, guardar nota y cerrar orden'
                    : 'Sí, confirmar y cerrar orden'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Focused Direct Order Modal (1-click WhatsApp landing or card expansion) */}
      <TaskDetailModal
        isOpen={Boolean(selectedDetailTask)}
        onClose={() => setDetailModalTaskId(null)}
        task={selectedDetailTask}
        technicians={technicians}
        currentRole="tecnico"
        currentUserId={activeTechId}
        currentUserName={techName}
        isDirectWhatsAppOrder={Boolean(
          selectedDetailTask &&
            highlightedTask &&
            normalizeTaskId(selectedDetailTask.id) === normalizeTaskId(highlightedTask.id)
        )}
        onUpdateTaskStatus={handleTechnicianStatusChange}
        onRequestPause={(task, defaultReason, defaultCategory) => {
          setDetailModalTaskId(null);
          if (onRequestPause) {
            onRequestPause(task, defaultReason, defaultCategory);
          } else {
            handleTechnicianStatusChange(task.id, 'pausado');
          }
        }}
        onManageTaskParts={
          onManageParts
            ? (task) => {
                setDetailModalTaskId(null);
                onManageParts(task);
              }
            : undefined
        }
        onCompleteSubTask={onCompleteSubTask}
        onReopenSubTask={onReopenSubTask}
        onAddLog={onAddLog}
      />

    </div>
  );
};
