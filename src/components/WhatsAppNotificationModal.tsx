import React, { useState, useEffect } from 'react';
import { Task, Technician } from '../types';
import { 
  buildTaskWhatsAppMessage, 
  buildGroupTaskWhatsAppMessage,
  openWhatsAppChat, 
  openWhatsAppGroupChat,
  getStoredGroupName,
  setStoredGroupName,
  getStoredGroupLink,
  setStoredGroupLink,
  cleanPhoneNumber, 
  getTechnicianDeepLink,
  getPreferredWhatsAppClientMode,
  isMobileDevice,
  WhatsAppClientMode,
  isWhatsAppWindowOpen,
  closeWhatsAppWindow,
  formatExpectedWorkDuration
} from '../utils/whatsapp';
import { getPlatePriorityStyle, getPriorityInfo, getTaskAssignedTechs } from '../utils/formatters';
import { 
  X, 
  MessageCircle, 
  Copy, 
  Check, 
  ExternalLink, 
  Phone, 
  Key, 
  User, 
  Car, 
  Sparkles, 
  Edit2, 
  Save, 
  ShieldCheck,
  AlertCircle,
  Globe,
  Smartphone,
  Play,
  CheckCircle2,
  Monitor,
  RotateCcw,
  Users,
  Send,
  Clock
} from 'lucide-react';

interface WhatsAppNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Partial<Task> | null;
  technicians: Technician[];
  onSaveTechnicianPhone?: (techId: string, phone: string) => Promise<void>;
}

export const WhatsAppNotificationModal: React.FC<WhatsAppNotificationModalProps> = ({
  isOpen,
  onClose,
  task,
  technicians,
  onSaveTechnicianPhone
}) => {
  if (!isOpen || !task) return null;

  const [includePin, setIncludePin] = useState(true);
  const [copiedTechId, setCopiedTechId] = useState<string | null>(null);
  const [copiedLinkTechId, setCopiedLinkTechId] = useState<string | null>(null);
  const [sentTechIds, setSentTechIds] = useState<string[]>([]);
  
  const isMobile = isMobileDevice();

  // WhatsApp client preference (automatically defaults to 'app' on mobile devices to open native WhatsApp app directly)
  const [clientMode, setClientMode] = useState<WhatsAppClientMode>(() => {
    return getPreferredWhatsAppClientMode();
  });

  const [copiedAll, setCopiedAll] = useState(false);
  const [isWindowLinked, setIsWindowLinked] = useState(() => isWhatsAppWindowOpen());

  // Periodically verify if the linked WhatsApp window is still open
  useEffect(() => {
    const interval = setInterval(() => {
      setIsWindowLinked(isWhatsAppWindowOpen());
    }, 1200);
    return () => clearInterval(interval);
  }, []);

  const handleResetWindow = () => {
    closeWhatsAppWindow();
    setIsWindowLinked(false);
  };

  const handleSetClientMode = (mode: WhatsAppClientMode) => {
    setClientMode(mode);
    try {
      localStorage.setItem('tallertv_whatsapp_client_mode', mode);
      import('../services/api').then(({ saveSystemSettingToCloud }) => {
        saveSystemSettingToCloud('whatsapp_settings', { clientMode: mode });
      }).catch(() => {});
    } catch (e) {}
  };
  
  // Phone editing states
  const [editingPhoneTechId, setEditingPhoneTechId] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [isSavingPhone, setIsSavingPhone] = useState(false);

  // Group notification states
  const [groupName, setGroupName] = useState(() => getStoredGroupName());
  const [groupLink, setGroupLink] = useState(() => getStoredGroupLink());
  const [isGroupSent, setIsGroupSent] = useState(false);
  const [isGroupCopied, setIsGroupCopied] = useState(false);

  // Find all assigned technicians
  const assignedTechs = getTaskAssignedTechs(task as Task, technicians);
  // Target strictly the technicians selected/clicked on the order
  const targetTechs = assignedTechs.length > 0 ? assignedTechs : technicians;

  const priorityInfo = getPriorityInfo(task.priority);
  const plateStyle = getPlatePriorityStyle(task.priority);

  const effectiveGroupTechs = assignedTechs.length > 0 ? assignedTechs : targetTechs;

  const handleSendToGroup = () => {
    const msg = buildGroupTaskWhatsAppMessage(task, effectiveGroupTechs, { groupName });
    openWhatsAppGroupChat(groupLink, msg, clientMode);
    setIsGroupSent(true);
    // Mark all target techs as sent
    setSentTechIds(effectiveGroupTechs.map((t) => t.id));
    setTimeout(() => setIsGroupSent(false), 5000);
  };

  const handleCopyGroupMessage = () => {
    const msg = buildGroupTaskWhatsAppMessage(task, effectiveGroupTechs, { groupName });
    navigator.clipboard.writeText(msg);
    setIsGroupCopied(true);
    setTimeout(() => setIsGroupCopied(false), 3000);
  };

  const handleUpdateGroupName = (name: string) => {
    setGroupName(name);
    setStoredGroupName(name);
  };

  const handleUpdateGroupLink = (link: string) => {
    setGroupLink(link);
    setStoredGroupLink(link);
  };



  const handleCopyMessage = (tech: Technician) => {
    const msg = buildTaskWhatsAppMessage(task, tech, { includePinInLink: includePin });
    navigator.clipboard.writeText(msg);
    setCopiedTechId(tech.id);
    if (!sentTechIds.includes(tech.id)) {
      setSentTechIds((prev) => [...prev, tech.id]);
    }
    setTimeout(() => setCopiedTechId(null), 3000);
  };

  const handleCopyAllMessages = () => {
    const texts = targetTechs.map((tech) => {
      return buildTaskWhatsAppMessage(task, tech, { includePinInLink: includePin });
    }).join('\n\n');

    navigator.clipboard.writeText(texts);
    setCopiedAll(true);
    targetTechs.forEach((t) => {
      if (!sentTechIds.includes(t.id)) {
        setSentTechIds((prev) => [...prev, t.id]);
      }
    });
    setTimeout(() => setCopiedAll(false), 3000);
  };

  const handleOpenWhatsAppWebSingle = () => {
    window.open('https://web.whatsapp.com', 'tallertv_whatsapp_web_single');
  };

  const handleCopyLink = (tech: Technician) => {
    const link = getTechnicianDeepLink(tech, includePin, undefined, task.id);
    navigator.clipboard.writeText(link);
    setCopiedLinkTechId(tech.id);
    setTimeout(() => setCopiedLinkTechId(null), 2500);
  };

  const handleTestLink = (tech: Technician) => {
    const link = getTechnicianDeepLink(tech, includePin, undefined, task.id);
    window.open(link, '_blank');
  };

  const handleSendWhatsApp = (tech: Technician) => {
    if (clientMode === 'copy_only') {
      handleCopyMessage(tech);
      return;
    }
    const msg = buildTaskWhatsAppMessage(task, tech, { includePinInLink: includePin });
    openWhatsAppChat(tech.phone, msg, clientMode);
    if (clientMode === 'web') {
      setIsWindowLinked(true);
    }
    if (!sentTechIds.includes(tech.id)) {
      setSentTechIds((prev) => [...prev, tech.id]);
    }
  };

  const handleStartEditPhone = (tech: Technician) => {
    setEditingPhoneTechId(tech.id);
    setPhoneDraft(tech.phone || '');
  };

  const handleSavePhone = async (techId: string) => {
    if (!onSaveTechnicianPhone) return;
    setIsSavingPhone(true);
    try {
      await onSaveTechnicianPhone(techId, phoneDraft.trim());
      setEditingPhoneTechId(null);
    } catch (e) {
      console.error('Failed to save phone:', e);
    } finally {
      setIsSavingPhone(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Header with WhatsApp Theme */}
        <div className="px-4 py-2.5 sm:px-5 sm:py-3 border-b border-slate-100 dark:border-zinc-800 bg-emerald-500/10 dark:bg-emerald-950/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center shadow-xs shadow-emerald-500/30 shrink-0">
              <MessageCircle className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5 leading-tight">
                <span>Notificación por WhatsApp</span>
                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-emerald-500 text-white">
                  Directo
                </span>
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-tight truncate sm:whitespace-normal">
                Envía la orden al técnico. Reutiliza la misma pestaña de WhatsApp Web sin abrir múltiples ventanas.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* WhatsApp Destination Client Selector */}
        <div className="px-4 sm:px-5 py-1.5 bg-emerald-500/10 dark:bg-emerald-950/20 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-bold text-[11px] text-slate-700 dark:text-zinc-300">Modo:</span>
            <div className="inline-flex p-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 shadow-2xs flex-wrap">
              <button
                type="button"
                onClick={() => handleSetClientMode('app')}
                className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ${
                  clientMode === 'app'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Abre directamente la aplicación de WhatsApp instalada en tu celular sin preguntar por WhatsApp Web"
              >
                <Smartphone className="w-3 h-3" />
                <span>App Celular (Directo)</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetClientMode('web')}
                className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ${
                  clientMode === 'web'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Abre WhatsApp Web en PC buscando al técnico automáticamente"
              >
                <Globe className="w-3 h-3" />
                <span>WhatsApp Web (PC)</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetClientMode('desktop')}
                className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ${
                  clientMode === 'desktop'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Abre la aplicación WhatsApp de tu PC: 0 pestañas en el navegador"
              >
                <Monitor className="w-3 h-3" />
                <span>App PC</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetClientMode('copy_only')}
                className={`px-2.5 py-0.5 rounded-md font-bold text-[11px] transition-all cursor-pointer flex items-center gap-1 ${
                  clientMode === 'copy_only'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Copia el mensaje para pegarlo manualmente"
              >
                <Copy className="w-3 h-3" />
                <span>Solo Copiar</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {clientMode === 'app' || isMobile ? (
              <div className="flex items-center gap-1 text-[10px] text-emerald-800 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Directo a WhatsApp Celular: Sin pantallas de WhatsApp Web</span>
              </div>
            ) : clientMode === 'web' ? (
              <div className="flex items-center gap-1 text-[10px] text-emerald-800 dark:text-emerald-300 font-medium">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Automático: chat con número y mensaje listos</span>
              </div>
            ) : clientMode === 'desktop' ? (
              <div className="text-[10px] text-indigo-800 dark:text-indigo-300 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>App PC: 0 pestañas en navegador</span>
              </div>
            ) : (
              <div className="text-[10px] text-slate-700 dark:text-zinc-300 font-medium flex items-center gap-1">
                <Copy className="w-3 h-3 text-slate-500 shrink-0" />
                <span>Copia manual al portapapeles</span>
              </div>
            )}
          </div>
        </div>

        {/* Task Summary Banner */}
        <div className="px-4 sm:px-5 py-2 bg-slate-50 dark:bg-zinc-800/60 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`px-2 py-0.5 rounded-md font-mono font-black text-[11px] border shadow-2xs flex items-center gap-1 shrink-0 ${plateStyle?.badgeBg || 'bg-slate-100'}`}>
              <Car className="w-3 h-3" />
              <span>{task.licensePlate || 'SIN PLACA'}</span>
            </div>
            <span className="font-extrabold text-xs sm:text-sm text-slate-800 dark:text-zinc-100 truncate max-w-xs sm:max-w-md">
              {task.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {formatExpectedWorkDuration(task.startDate, task.endDate, task.createdAt, task) && (
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 shadow-2xs">
                <Clock className="w-3 h-3 text-amber-500" />
                <span>Tiempo estipulado: {formatExpectedWorkDuration(task.startDate, task.endDate, task.createdAt, task)}</span>
              </span>
            )}
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${priorityInfo?.badgeBg || 'bg-slate-100'}`}>
              {priorityInfo?.label || 'Prioridad'}
            </span>

            {/* Auto-login with PIN toggle */}
            <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-zinc-300 font-semibold cursor-pointer select-none bg-white dark:bg-zinc-900 px-2 py-0.5 rounded-md border border-slate-200 dark:border-zinc-700">
              <input
                type="checkbox"
                checked={includePin}
                onChange={(e) => setIncludePin(e.target.checked)}
                className="w-3 h-3 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                <span>Auto-PIN</span>
              </span>
            </label>
          </div>
        </div>

        {/* Technicians List Body */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3 flex-1">
          {assignedTechs.length === 0 && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Esta tarea no tiene técnicos asignados específicamente. Puedes seleccionar a qué técnico enviar la notificación abajo:</span>
            </div>
          )}

          {targetTechs.length > 1 && (
            <div className="bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-700 text-white rounded-2xl p-3.5 sm:p-4 shadow-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center font-bold text-base shrink-0 shadow-inner">
                    <Users className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-black text-sm sm:text-base leading-tight text-white tracking-tight">
                        Enviar a {groupName || 'grupo electricistas'}
                      </h4>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-white text-emerald-800 px-2 py-0.5 rounded-full shadow-xs">
                        1 Solo Mensaje ({effectiveGroupTechs.length} {effectiveGroupTechs.length === 1 ? 'técnico' : 'técnicos'})
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-100 mt-0.5 leading-tight">
                      Notifica a los técnicos asignados ({effectiveGroupTechs.map((t) => t.name.split(' ')[0]).join(', ')}) de una sola vez en el grupo de WhatsApp.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSendToGroup}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95 ${
                      isGroupSent
                        ? 'bg-white text-emerald-800 ring-2 ring-emerald-300'
                        : 'bg-emerald-950 hover:bg-black text-white hover:text-emerald-200'
                    }`}
                    title="Abre WhatsApp para enviar 1 solo mensaje a todo el grupo electricistas"
                  >
                    {isGroupSent ? <Check className="w-4 h-4 stroke-[3] text-emerald-600" /> : <Send className="w-4 h-4" />}
                    <span>{isGroupSent ? '¡Mensaje Enviado al Grupo!' : 'Enviar a grupo electricistas'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyGroupMessage}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-all cursor-pointer"
                    title="Copia el mensaje grupal al portapapeles"
                  >
                    {isGroupCopied ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{isGroupCopied ? 'Copiado' : 'Copiar Texto'}</span>
                  </button>
                </div>
              </div>

              {/* Group Name & Link Quick Config */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-white/20 text-xs">
                <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                  <span className="text-[11px] font-bold text-emerald-100 shrink-0">Nombre del Grupo:</span>
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => handleUpdateGroupName(e.target.value)}
                    placeholder="grupo electricistas"
                    className="bg-white/10 hover:bg-white/20 focus:bg-white/30 text-white placeholder-white/60 text-xs px-2.5 py-1 rounded-lg border border-white/20 focus:outline-none w-full font-medium"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                  <span className="text-[11px] font-bold text-emerald-100 shrink-0">Enlace (opcional):</span>
                  <input
                    type="text"
                    value={groupLink}
                    onChange={(e) => handleUpdateGroupLink(e.target.value)}
                    placeholder="https://chat.whatsapp.com/..."
                    className="bg-white/10 hover:bg-white/20 focus:bg-white/30 text-white placeholder-white/60 text-xs px-2.5 py-1 rounded-lg border border-white/20 focus:outline-none w-full font-medium"
                  />
                </div>
              </div>

              {/* Alternative option: individual messages */}
              <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100">
                <span>¿Prefieres enviar 1 por 1 a cada técnico por separado?</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {targetTechs.map((tech) => {
                    const isSent = sentTechIds.includes(tech.id);
                    const techFirstName = tech.name.split(' ')[0];
                    return (
                      <button
                        key={tech.id}
                        type="button"
                        onClick={() => handleSendWhatsApp(tech)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                          isSent
                            ? 'bg-white/30 text-white line-through opacity-75'
                            : 'bg-white/20 hover:bg-white/30 text-white'
                        }`}
                        title={`Enviar individualmente a ${techFirstName}`}
                      >
                        {isSent ? <Check className="w-2.5 h-2.5" /> : <Send className="w-2.5 h-2.5" />}
                        <span>{techFirstName}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleCopyAllMessages}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-medium"
                    title="Copia los mensajes individuales de todos los técnicos"
                  >
                    {copiedAll ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                    <span>{copiedAll ? 'Copiados' : 'Copiar Todos'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {targetTechs.map((tech) => {
            const hasPhone = Boolean(cleanPhoneNumber(tech.phone));
            const isEditingThisPhone = editingPhoneTechId === tech.id;
            const isSent = sentTechIds.includes(tech.id);
            const previewMsg = buildTaskWhatsAppMessage(task, tech, { includePinInLink: includePin });
            const deepLink = getTechnicianDeepLink(tech, includePin, undefined, task.id);

            return (
              <div
                key={tech.id}
                className={`rounded-xl border transition-all p-3 sm:p-3.5 ${
                  isSent
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60'
                    : 'bg-white dark:bg-zinc-800/70 border-slate-200 dark:border-zinc-700/80 shadow-2xs'
                }`}
              >
                {/* Technician Profile Header */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0"
                      style={{ backgroundColor: tech.avatarColor || '#3b82f6' }}
                    >
                      {(tech.name || 'T').substring(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {tech.name}
                        </h3>
                        {isSent && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500 text-white shadow-2xs">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                            <span>Enviado</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        <span>{tech.specialty}</span>
                        <span>•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[10px]">
                          Acceso Individual Configurado
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Phone Status & Inline Editor */}
                  <div className="flex items-center gap-2">
                    {isEditingThisPhone ? (
                      <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-zinc-900 p-1 rounded-xl border border-slate-300 dark:border-zinc-700">
                        <input
                          type="text"
                          placeholder="Ej: +503 7348-2791"
                          value={phoneDraft}
                          onChange={(e) => setPhoneDraft(e.target.value)}
                          className="px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white font-mono focus:outline-none w-36"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSavePhone(tech.id)}
                          disabled={isSavingPhone}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Save className="w-3 h-3" />
                          <span>Guardar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPhoneTechId(null)}
                          className="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-zinc-300 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                          hasPhone 
                            ? 'bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                        }`}>
                          <Phone className={`w-3 h-3 ${hasPhone ? 'text-emerald-500' : 'text-amber-500'}`} />
                          <span>{tech.phone || 'Sin Teléfono'}</span>
                        </span>
                        {onSaveTechnicianPhone && (
                          <button
                            type="button"
                            onClick={() => handleStartEditPhone(tech)}
                            className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors"
                            title="Editar número de teléfono WhatsApp"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Preformatted Message Preview (WhatsApp Chat Style) */}
                <div className="relative mb-2.5 bg-emerald-50/60 dark:bg-zinc-950/60 p-3.5 rounded-xl border border-emerald-100 dark:border-zinc-800/80 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-zinc-200 whitespace-pre-wrap max-h-36 overflow-y-auto">
                  {previewMsg}
                </div>

                {/* Public Deep Link Preview */}
                <div className="mb-3 px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 truncate text-slate-600 dark:text-zinc-400">
                    <span className="font-bold text-slate-700 dark:text-zinc-300 shrink-0">Enlace Técnico:</span>
                    <span className="font-mono truncate select-all">{getTechnicianDeepLink(tech, includePin, undefined, task.id)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTestLink(tech)}
                    className="shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 flex items-center gap-1 cursor-pointer transition-colors"
                    title="Abre el enlace en una pestaña nueva para verificar que ingresa directo al panel de técnico"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Verificar Link</span>
                  </button>
                </div>

                {/* Actions Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(tech)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                      title="Copiar texto del mensaje para pegarlo manualmente"
                    >
                      {copiedTechId === tech.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[3]" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copiar Mensaje</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyLink(tech)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
                      title="Copiar únicamente el link directo del técnico"
                    >
                      {copiedLinkTechId === tech.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[3]" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">¡Link Copiado!</span>
                        </>
                      ) : (
                        <>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copiar Link</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleTestLink(tech)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold border border-indigo-200 dark:border-indigo-800/60 transition-colors cursor-pointer"
                      title="Abre la orden como la vería el técnico"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Probar Acceso</span>
                    </button>
                  </div>

                  {/* Primary WhatsApp Dispatch Button according to chosen mode */}
                  {clientMode === 'copy_only' ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(tech)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-black shadow-md transition-all cursor-pointer ${
                          copiedTechId === tech.id
                            ? 'bg-emerald-700 shadow-emerald-700/40 ring-2 ring-emerald-400 scale-[1.02]'
                            : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-emerald-600/30'
                        }`}
                        title="Copia el mensaje completo con el enlace de acceso para pegarlo (Ctrl+V) en tu WhatsApp"
                      >
                        {copiedTechId === tech.id ? (
                          <>
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>¡Copiado! Pégalo en el chat de {tech.name.split(' ')[0]}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4" />
                            <span>Copiar mensaje para {tech.name.split(' ')[0]}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSendWhatsApp(tech)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-black shadow-md transition-all cursor-pointer active:scale-95 ${
                          isSent
                            ? 'bg-emerald-700 hover:bg-emerald-800 shadow-emerald-700/30 ring-2 ring-emerald-400/40'
                            : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30'
                        }`}
                        title={`Abre WhatsApp buscando el número de ${tech.name.split(' ')[0]} y escribiendo el mensaje listo para enviar`}
                      >
                        {clientMode === 'app' || isMobile ? (
                          <>
                            <Smartphone className="w-4 h-4" />
                            <span>{isSent ? `Reenviar a ${tech.name.split(' ')[0]} (App Celular)` : `Enviar a ${tech.name.split(' ')[0]} (App Celular)`}</span>
                          </>
                        ) : clientMode === 'desktop' ? (
                          <>
                            <Monitor className="w-4 h-4" />
                            <span>{isSent ? `Reenviar a ${tech.name.split(' ')[0]} (App PC)` : `Enviar a ${tech.name.split(' ')[0]} (App PC)`}</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-4 h-4" />
                            <span>{isSent ? `Reenviar a ${tech.name.split(' ')[0]} (Automático)` : `Enviar a ${tech.name.split(' ')[0]} (Automático)`}</span>
                          </>
                        )}
                      </button>

                      {/* Secondary quick copy button */}
                      <button
                        type="button"
                        onClick={() => handleCopyMessage(tech)}
                        className="p-2.5 rounded-xl text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                        title="Copiar texto al portapapeles"
                      >
                        {copiedTechId === tech.id ? <Check className="w-4 h-4 text-emerald-600 stroke-[3]" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 sm:px-5 border-t border-slate-100 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[10px] sm:text-[11px] text-slate-600 dark:text-zinc-400 max-w-lg leading-tight">
            {clientMode === 'app' || isMobile ? (
              <span>
                📱 <strong>Modo App Celular:</strong> Se pasa directamente a la aplicación de WhatsApp de tu celular sin abrir WhatsApp Web ni mostrar pantallas intermedias.
              </span>
            ) : clientMode === 'desktop' ? (
              <span>
                💡 <strong>Modo App PC:</strong> Abre la aplicación de WhatsApp. Cambia de técnico sin abrir pestañas en el navegador.
              </span>
            ) : clientMode === 'web' ? (
              <span>
                💡 <strong>Modo Automático:</strong> Abre WhatsApp Web buscando el número y redactando el mensaje automáticamente listo para enviar.
              </span>
            ) : (
              <span>
                💡 <strong>Modo Copiar:</strong> Si prefieres pegar manualmente el texto en tu chat.
              </span>
            )}
          </p>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            Listo / Cerrar
          </button>
        </div>

      </div>
    </div>
  );
};
