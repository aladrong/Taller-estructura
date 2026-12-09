import React, { useState, useEffect } from 'react';
import {
  X,
  MessageCircle,
  ShieldCheck,
  BellRing,
  BellOff,
  Phone,
  CheckCircle2,
  Send,
  ExternalLink,
  Monitor,
  Globe,
  Users,
  Link as LinkIcon,
  Info,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { AdminUser } from '../types';
import {
  DEFAULT_ADMIN_WHATSAPP_PHONE,
  DEFAULT_ADMIN_NAME,
  getAdminWhatsAppPhone,
  setAdminWhatsAppPhone,
  isAutoNotifyAdminOnCompletionEnabled,
  setAutoNotifyAdminOnCompletionEnabled,
  isAutoNotifyLongPauseEnabled,
  setAutoNotifyLongPauseEnabled,
  getLongPauseThresholdHours,
  setLongPauseThresholdHours,
  getStoredGroupName,
  setStoredGroupName,
  getStoredGroupLink,
  setStoredGroupLink,
  getEffectiveAutoWhatsAppClientMode,
  openWhatsAppChat,
  buildTaskCompletedAdminWhatsAppMessage,
  buildLongPauseAdminWhatsAppMessage,
  fetchServerWhatsAppStatus,
  ServerWhatsAppStatus,
  cleanPhoneNumber
} from '../utils/whatsapp';
import { saveSystemSettingToCloud } from '../services/api';

interface AdminWhatsAppConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeAdmin?: AdminUser | null;
  onUpdateAdminPhone?: (phone: string) => Promise<void>;
}

export const AdminWhatsAppConfigModal: React.FC<AdminWhatsAppConfigModalProps> = ({
  isOpen,
  onClose,
  activeAdmin = null,
  onUpdateAdminPhone
}) => {
  const [autoNotifyEnabled, setAutoNotifyEnabled] = useState<boolean>(() =>
    isAutoNotifyAdminOnCompletionEnabled()
  );
  const [longPauseNotifyEnabled, setLongPauseNotifyEnabled] = useState<boolean>(() =>
    isAutoNotifyLongPauseEnabled()
  );
  const [longPauseHours, setLongPauseHours] = useState<number>(() =>
    getLongPauseThresholdHours()
  );
  const [serverWaStatus, setServerWaStatus] = useState<ServerWhatsAppStatus>({
    configured: false,
    provider: null
  });
  const [clientMode, setClientMode] = useState<'web' | 'desktop'>(() => {
    if (typeof window === 'undefined') return 'web';
    const saved = localStorage.getItem('tallertv_whatsapp_client_mode');
    return saved === 'desktop' ? 'desktop' : 'web';
  });
  const [groupName, setGroupName] = useState<string>(() => getStoredGroupName());
  const [groupLink, setGroupLink] = useState<string>(() => getStoredGroupLink());
  const [phoneInput, setPhoneInput] = useState<string>(() => activeAdmin?.phone || '');
  const [savingPhone, setSavingPhone] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string>('');
  const [errorNotice, setErrorNotice] = useState<string>('');
  const [testFallbackUrl, setTestFallbackUrl] = useState<string>('');

  const adminDisplayName = activeAdmin?.name || DEFAULT_ADMIN_NAME;
  const activePhone = activeAdmin?.phone
    ? cleanPhoneNumber(activeAdmin.phone)
    : getAdminWhatsAppPhone([], activeAdmin ? '' : DEFAULT_ADMIN_WHATSAPP_PHONE);
  const formattedLocalPhone = activeAdmin?.phone || (activePhone.startsWith('503') ? activePhone.slice(3) : activePhone);

  useEffect(() => {
    if (!isOpen) return;
    setAutoNotifyEnabled(isAutoNotifyAdminOnCompletionEnabled());
    setLongPauseNotifyEnabled(isAutoNotifyLongPauseEnabled());
    setLongPauseHours(getLongPauseThresholdHours());
    if (activeAdmin?.phone) {
      setAdminWhatsAppPhone(activeAdmin.phone);
    }
    setPhoneInput(activeAdmin?.phone || '');
    setGroupName(getStoredGroupName());
    setGroupLink(getStoredGroupLink());
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('tallertv_whatsapp_client_mode');
      setClientMode(saved === 'desktop' ? 'desktop' : 'web');
    }
    setTestFallbackUrl('');
    setErrorNotice('');
    fetchServerWhatsAppStatus().then(setServerWaStatus).catch(() => {});
  }, [isOpen, activeAdmin?.id, activeAdmin?.phone]);

  useEffect(() => {
    const syncFromEvents = () => {
      setAutoNotifyEnabled(isAutoNotifyAdminOnCompletionEnabled());
      setLongPauseNotifyEnabled(isAutoNotifyLongPauseEnabled());
      setLongPauseHours(getLongPauseThresholdHours());
      setGroupName(getStoredGroupName());
      setGroupLink(getStoredGroupLink());
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('tallertv_whatsapp_client_mode');
        setClientMode(saved === 'desktop' ? 'desktop' : 'web');
      }
    };
    window.addEventListener('tallertv-whatsapp-settings-changed', syncFromEvents);
    window.addEventListener('tallertv-cloud-settings-hydrated', syncFromEvents);
    return () => {
      window.removeEventListener('tallertv-whatsapp-settings-changed', syncFromEvents);
      window.removeEventListener('tallertv-cloud-settings-hydrated', syncFromEvents);
    };
  }, []);

  if (!isOpen) return null;

  const flashSaved = (msg: string) => {
    setErrorNotice('');
    setSavedNotice(msg);
    setTimeout(() => {
      setSavedNotice((prev) => (prev === msg ? '' : prev));
    }, 2800);
  };

  const handleSaveAdminPhone = async () => {
    if (!onUpdateAdminPhone) return;
    const clean = phoneInput.trim();
    if (!clean) {
      setErrorNotice('Ingresa un número de teléfono válido.');
      return;
    }
    setSavingPhone(true);
    setErrorNotice('');
    try {
      await onUpdateAdminPhone(clean);
      setAdminWhatsAppPhone(clean);
      flashSaved(`Teléfono actualizado para ${adminDisplayName}.`);
    } catch (err: any) {
      setErrorNotice(err?.message || 'No se pudo actualizar el número.');
    } finally {
      setSavingPhone(false);
    }
  };

  const handleToggleAutoNotify = () => {
    const nextValue = !autoNotifyEnabled;
    setAutoNotifyEnabled(nextValue);
    setAutoNotifyAdminOnCompletionEnabled(nextValue, activeAdmin?.phone || activePhone);
    flashSaved(
      nextValue
        ? `Notificación automática ACTIVADA para ${adminDisplayName}.`
        : 'Notificación automática DESACTIVADA.'
    );
  };

  const handleToggleLongPauseNotify = () => {
    const nextValue = !longPauseNotifyEnabled;
    setLongPauseNotifyEnabled(nextValue);
    setAutoNotifyLongPauseEnabled(nextValue);
    flashSaved(
      nextValue
        ? `Alerta por pausa prolongada (≥ ${longPauseHours}h) ACTIVADA para ${adminDisplayName} y Técnico.`
        : 'Alerta por pausa prolongada DESACTIVADA.'
    );
  };

  const handleChangeLongPauseHours = (hours: number) => {
    setLongPauseHours(hours);
    setLongPauseThresholdHours(hours);
    flashSaved(`Umbral de pausa prolongada actualizado a ${hours} horas.`);
  };

  const handleSendTestLongPauseAlert = () => {
    if (!activePhone) {
      setErrorNotice('Primero registra tu número de teléfono para probar el envío.');
      return;
    }
    const testMessage = buildLongPauseAdminWhatsAppMessage(
      {
        title: 'Prueba de Alerta — Orden en Pausa Prolongada',
        licensePlate: 'PRUEBA-24H',
        pausedAt: new Date(Date.now() - longPauseHours * 3600 * 1000).toISOString(),
        pauseReason: 'Espera de repuesto / verificación de prueba'
      },
      `${longPauseHours}h (Prueba)`,
      'Técnico Asignado',
      'Espera de repuesto / verificación de prueba',
      'Técnico Asignado'
    );
    const result = openWhatsAppChat(
      activePhone,
      testMessage,
      getEffectiveAutoWhatsAppClientMode()
    );
    if (!result.opened && result.fallbackUrl) {
      setTestFallbackUrl(result.fallbackUrl);
    } else {
      setTestFallbackUrl('');
      flashSaved(`Alerta de prueba (≥ ${longPauseHours}h en pausa) preparada para ${adminDisplayName}.`);
    }
  };

  const handleChangeClientMode = (nextMode: 'web' | 'desktop') => {
    setClientMode(nextMode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('tallertv_whatsapp_client_mode', nextMode);
        saveSystemSettingToCloud('whatsapp_settings', {
          clientMode: nextMode,
          ...(activePhone ? { adminPhone: activePhone } : {})
        }).catch(() => {});
        window.dispatchEvent(new CustomEvent('tallertv-whatsapp-settings-changed'));
      } catch {}
    }
    flashSaved(
      nextMode === 'web'
        ? 'Modo PC configurado en WhatsApp Web.'
        : 'Modo PC configurado en App de Escritorio.'
    );
  };

  const handleSaveGroupConfig = () => {
    setStoredGroupName(groupName);
    setStoredGroupLink(groupLink);
    flashSaved('Configuración del grupo guardada en la nube.');
  };

  const handleSendTestMessage = () => {
    if (!activePhone) {
      setErrorNotice('Primero registra tu número de teléfono para probar el envío.');
      return;
    }
    const testMessage = buildTaskCompletedAdminWhatsAppMessage(
      {
        title: 'Prueba de Notificación Automática',
        licensePlate: 'PRUEBA-OT',
        description: `Verificación de enlace directo al administrador ${adminDisplayName}.`
      },
      'Sistema TallerTV (Prueba Admin)'
    );
    const result = openWhatsAppChat(
      activePhone,
      testMessage,
      getEffectiveAutoWhatsAppClientMode()
    );
    if (!result.opened && result.fallbackUrl) {
      setTestFallbackUrl(result.fallbackUrl);
    } else {
      setTestFallbackUrl('');
      flashSaved(`Mensaje de prueba preparado para ${adminDisplayName}.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-900 w-full max-w-xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-500/15 via-teal-500/5 to-transparent shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-600/25 shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Notificaciones WhatsApp
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  {adminDisplayName}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                Configuración de Avisos para {adminDisplayName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Cerrar configuración de WhatsApp"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {savedNotice && (
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>{savedNotice}</span>
            </div>
          )}

          {errorNotice && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{errorNotice}</span>
            </div>
          )}

          {/* MAIN TOGGLE: Auto-notify Active Admin on Technician Completion */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all ${
              autoNotifyEnabled
                ? 'bg-emerald-500/10 dark:bg-emerald-950/30 border-emerald-500/50 shadow-sm'
                : 'bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    autoNotifyEnabled
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-slate-200 dark:bg-zinc-700 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {autoNotifyEnabled ? (
                    <BellRing className="w-5 h-5" />
                  ) : (
                    <BellOff className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Aviso Automático al Completar Tareas
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        autoNotifyEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-300 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {autoNotifyEnabled ? 'Activada' : 'Desactivada'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 leading-relaxed">
                    Cuando un técnico marca una orden tuya como <strong>Completada</strong>, el sistema abre automáticamente WhatsApp con el reporte dirigido a <strong>{adminDisplayName}</strong>.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={autoNotifyEnabled}
                id="admin-whatsapp-autonotify-toggle"
                onClick={handleToggleAutoNotify}
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-900 ${
                  autoNotifyEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-zinc-600'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    autoNotifyEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-zinc-700/70 flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
              <Info className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                Regla activa: solo se envía cuando un <strong>Técnico</strong> completa la orden (nunca en cierres manuales del Administrador).
              </span>
            </div>
          </div>

          {/* PROLONGED PAUSE ALERT TOGGLE */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all space-y-3 ${
              longPauseNotifyEnabled
                ? 'bg-amber-500/10 dark:bg-amber-950/25 border-amber-500/50 shadow-sm'
                : 'bg-slate-50 dark:bg-zinc-800/60 border-slate-200 dark:border-zinc-700'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    longPauseNotifyEnabled
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-200 dark:bg-zinc-700 text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      Alerta Automática por Pausa Prolongada
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        longPauseNotifyEnabled
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-300 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {longPauseNotifyEnabled ? `≥ ${longPauseHours}h Activa` : 'Desactivada'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-300 mt-1 leading-relaxed">
                    Cuando una orden permanece en pausa por <strong>{longPauseHours} horas o más</strong>, el sistema genera aviso por WhatsApp a <strong>{adminDisplayName}</strong> y al técnico asignado.
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={longPauseNotifyEnabled}
                id="admin-whatsapp-longpause-toggle"
                onClick={handleToggleLongPauseNotify}
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-zinc-900 ${
                  longPauseNotifyEnabled ? 'bg-amber-500' : 'bg-slate-300 dark:bg-zinc-600'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    longPauseNotifyEnabled ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {longPauseNotifyEnabled && (
              <div className="pt-3 border-t border-amber-300/50 dark:border-amber-800/50 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Tiempo límite en pausa para alertar:</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[12, 24, 36, 48].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => handleChangeLongPauseHours(h)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          longPauseHours === h
                            ? 'bg-amber-500 text-slate-950 shadow-xs'
                            : 'bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-amber-400'
                        }`}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-400">
                  <span>
                    {serverWaStatus.configured
                      ? `Envío silencioso 100% automático activo vía ${serverWaStatus.provider === 'meta' ? 'Meta WhatsApp Cloud API' : 'Twilio API'}.`
                      : 'Modo WhatsApp Web/App: abre alerta automática en pantalla lista para enviar en 1 clic a ambos destinatarios.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleSendTestLongPauseAlert}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-black shadow-2xs transition-all cursor-pointer shrink-0"
                  >
                    <Send className="w-3 h-3" />
                    <span>Probar Alerta ≥ {longPauseHours}h</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ACTIVE ADMIN RECIPIENT CARD */}
          <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                  Teléfono del Administrador ({adminDisplayName})
                </span>
              </div>
              {activeAdmin?.roleLabel && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shadow-2xs">
                  {activeAdmin.roleLabel}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <div>
                <p className="text-sm font-black text-slate-900 dark:text-white">
                  {adminDisplayName}
                </p>
                <p className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formattedLocalPhone ? `${formattedLocalPhone} (${activePhone})` : 'Sin teléfono registrado aún'}
                </p>
              </div>

              <button
                type="button"
                id="admin-whatsapp-test-btn"
                onClick={handleSendTestMessage}
                disabled={!activePhone}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Probar Aviso</span>
              </button>
            </div>

            {onUpdateAdminPhone && (
              <div className="flex items-center gap-2">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Ej: 77004603"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  disabled={savingPhone || !phoneInput.trim()}
                  onClick={handleSaveAdminPhone}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-all cursor-pointer shrink-0"
                >
                  {savingPhone ? 'Guardando...' : 'Actualizar Teléfono'}
                </button>
              </div>
            )}

            {testFallbackUrl && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                <span className="text-amber-800 dark:text-amber-300 font-semibold">
                  El navegador bloqueó la ventana emergente. Ábrela manualmente:
                </span>
                <a
                  href={testFallbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
                >
                  <span>Abrir WhatsApp</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Las órdenes creadas por <strong>{adminDisplayName}</strong> o por sus coordinadores notificarán directamente a este teléfono.
            </p>
          </div>

          {/* CLIENT MODE (PC) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Cliente de WhatsApp en Computadora (PC)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleChangeClientMode('web')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  clientMode === 'web'
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-400/50'
                    : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                  <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsApp Web</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  Abre en pestaña del navegador
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleChangeClientMode('desktop')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  clientMode === 'desktop'
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-400/50'
                    : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white">
                  <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>App de Escritorio</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  Abre aplicación instalada en PC
                </p>
              </button>
            </div>
          </div>

          {/* GROUP SETTINGS */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-800/40 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                Grupo de WhatsApp del Taller
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1">
                  Nombre del Grupo
                </label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="grupo electricistas"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-400 mb-1 flex items-center gap-1">
                  <LinkIcon className="w-3 h-3" />
                  <span>Enlace de Invitación (opcional)</span>
                </label>
                <input
                  type="url"
                  value={groupLink}
                  onChange={(e) => setGroupLink(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveGroupConfig}
                className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-white text-xs font-bold transition-all cursor-pointer"
              >
                Guardar Datos de Grupo
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-zinc-900/60 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-zinc-400 font-medium">
            Estado actual:{' '}
            <strong
              className={
                autoNotifyEnabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-700 dark:text-zinc-300'
              }
            >
              {autoNotifyEnabled
                ? `Activo → ${formattedLocalPhone || adminDisplayName}`
                : 'Desactivado'}
            </strong>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
