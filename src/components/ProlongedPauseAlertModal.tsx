import React, { useState } from 'react';
import {
  X,
  AlertTriangle,
  Clock,
  MessageCircle,
  Send,
  CheckCircle2,
  User,
  ShieldCheck,
  Car,
  ExternalLink,
  BellOff,
  Play,
  ChevronDown,
  ChevronUp,
  PhoneOff
} from 'lucide-react';
import {
  ProlongedPauseAlertItem,
  LongPauseAlertRecord,
  DEFAULT_ADMIN_NAME,
  openWhatsAppChat,
  getEffectiveAutoWhatsAppClientMode,
  buildUniversalWhatsAppUrl,
  sendServerAutoWhatsAppMessage,
  ServerWhatsAppStatus
} from '../utils/whatsapp';
import { formatDateShort } from '../utils/formatters';

interface ProlongedPauseAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: ProlongedPauseAlertItem[];
  thresholdHours: number;
  alertRecords: Record<string, LongPauseAlertRecord>;
  serverStatus: ServerWhatsAppStatus;
  onMarkAdminSent: (sessionKey: string, taskId: string) => void;
  onMarkTechSent: (sessionKey: string, taskId: string, techId: string, techName: string) => void;
  onSnoozeAlert: (sessionKey: string, hours?: number) => void;
  onResumeTask?: (taskId: string) => void;
}

export const ProlongedPauseAlertModal: React.FC<ProlongedPauseAlertModalProps> = ({
  isOpen,
  onClose,
  alerts,
  thresholdHours,
  alertRecords,
  serverStatus,
  onMarkAdminSent,
  onMarkTechSent,
  onSnoozeAlert,
  onResumeTask
}) => {
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null);
  const [sendingKey, setSendingKey] = useState<string | null>(null);
  const [fallbackLink, setFallbackLink] = useState<{ label: string; url: string } | null>(null);

  if (!isOpen) return null;

  const handleSendAdmin = async (item: ProlongedPauseAlertItem) => {
    const key = `admin-${item.sessionKey}`;
    setSendingKey(key);
    setFallbackLink(null);
    try {
      if (serverStatus.configured) {
        const res = await sendServerAutoWhatsAppMessage(item.adminPhone, item.adminMessage);
        if (res.sent) {
          onMarkAdminSent(item.sessionKey, item.task.id);
          return;
        }
      }
      const dispatch = openWhatsAppChat(
        item.adminPhone,
        item.adminMessage,
        getEffectiveAutoWhatsAppClientMode()
      );
      onMarkAdminSent(item.sessionKey, item.task.id);
      if (!dispatch.opened && dispatch.fallbackUrl) {
        setFallbackLink({
          label: `Administrador (${DEFAULT_ADMIN_NAME})`,
          url: dispatch.fallbackUrl
        });
      }
    } finally {
      setSendingKey(null);
    }
  };

  const handleSendTech = async (
    item: ProlongedPauseAlertItem,
    techId: string,
    techName: string,
    cleanPhone: string,
    message: string
  ) => {
    if (!cleanPhone) return;
    const key = `tech-${item.sessionKey}-${techId}`;
    setSendingKey(key);
    setFallbackLink(null);
    try {
      if (serverStatus.configured) {
        const res = await sendServerAutoWhatsAppMessage(cleanPhone, message);
        if (res.sent) {
          onMarkTechSent(item.sessionKey, item.task.id, techId, techName);
          return;
        }
      }
      const dispatch = openWhatsAppChat(
        cleanPhone,
        message,
        getEffectiveAutoWhatsAppClientMode()
      );
      onMarkTechSent(item.sessionKey, item.task.id, techId, techName);
      if (!dispatch.opened && dispatch.fallbackUrl) {
        setFallbackLink({
          label: `Técnico (${techName})`,
          url: dispatch.fallbackUrl
        });
      }
    } finally {
      setSendingKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-zinc-900 rounded-3xl border-2 border-amber-500/60 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-zinc-800 bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-transparent flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/30 shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Alerta de Pausa Prolongada (≥ {thresholdHours}h)
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                  {alerts.length} {alerts.length === 1 ? 'orden afectada' : 'órdenes afectadas'}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight mt-0.5">
                Notificaciones WhatsApp a Administrador y Técnico
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                {serverStatus.configured
                  ? `Envío automático en segundo plano activo (${serverStatus.provider === 'meta' ? 'Meta Cloud API' : 'Twilio API'}). Puedes reenviar manualmente si lo deseas.`
                  : 'Se detectaron órdenes en pausa prolongada. Envía el aviso por WhatsApp al Administrador y al técnico responsable con un clic.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar alertas de pausa prolongada"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Fallback Banner if Popup Blocker intercepted WhatsApp */}
        {fallbackLink && (
          <div className="mx-4 sm:mx-5 mt-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-between gap-2 text-xs">
            <span className="text-amber-900 dark:text-amber-200 font-bold">
              El navegador bloqueó la ventana para {fallbackLink.label}. Ábrela aquí:
            </span>
            <a
              href={fallbackLink.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setFallbackLink(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
            >
              <span>Abrir WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {alerts.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-zinc-200">
                No hay órdenes con pausa mayor o igual a {thresholdHours} horas.
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                El sistema monitorea automáticamente todas las órdenes pausadas.
              </p>
            </div>
          ) : (
            alerts.map((item) => {
              const record = alertRecords[item.sessionKey] || {};
              const adminSent = Boolean(record.adminSentAt);
              const isPreviewOpen = expandedPreviewId === item.sessionKey;

              return (
                <div
                  key={item.sessionKey}
                  className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/40 dark:bg-zinc-800/60 p-4 space-y-3 shadow-xs"
                >
                  {/* Order Top Row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 font-mono text-xs font-black px-2 py-0.5 rounded-md bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950">
                          <Car className="w-3 h-3" />
                          <span>{item.task.licensePlate || 'SIN PLACA'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                          <Clock className="w-3 h-3" />
                          <span>{item.pausedDurationText} en pausa</span>
                        </span>
                      </div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                        {item.task.title}
                      </h3>
                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>
                          Pausada desde: <strong className="text-slate-800 dark:text-zinc-200">{formatDateShort(item.pausedAt)}</strong>
                        </span>
                        <span>
                          Pausada por: <strong className="text-amber-800 dark:text-amber-300">{item.pausedByName}</strong>
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-zinc-300 bg-white/80 dark:bg-zinc-900/70 px-2.5 py-1.5 rounded-xl border border-amber-200/70 dark:border-zinc-700">
                        <strong className="text-amber-800 dark:text-amber-300">Motivo:</strong> {item.pauseReason}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onResumeTask && (
                        <button
                          type="button"
                          onClick={() => onResumeTask(item.task.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                          title="Reanudar esta orden ahora"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Reanudar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onSnoozeAlert(item.sessionKey, 6)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 text-[11px] font-bold transition-colors cursor-pointer"
                        title="Posponer recordatorio automático durante 6 horas"
                      >
                        <BellOff className="w-3 h-3" />
                        <span>Posponer 6h</span>
                      </button>
                    </div>
                  </div>

                  {/* Recipients Action Grid */}
                  <div className="space-y-2 pt-2 border-t border-amber-200/70 dark:border-zinc-700/80">
                    {/* 1. Administrator Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/80">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {item.task.adminName || DEFAULT_ADMIN_NAME}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                              Administrador
                            </span>
                            {adminSent && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3 h-3" />
                                Notificado
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                            {item.adminPhone
                              ? `+${item.adminPhone.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2-$3')}`
                              : 'Sin teléfono configurado'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={sendingKey === `admin-${item.sessionKey}` || !item.adminPhone}
                          onClick={() => handleSendAdmin(item)}
                          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 disabled:opacity-50 cursor-pointer ${
                            adminSent
                              ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>
                            {sendingKey === `admin-${item.sessionKey}`
                              ? 'Enviando...'
                              : adminSent
                              ? 'Reenviar al Admin'
                              : 'Notificar al Admin'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* 2. Responsible Technician(s) Rows */}
                    {item.techRecipients.length > 0 ? (
                      item.techRecipients.map((recipient) => {
                        const techSent = Boolean(record.techSentAt?.[recipient.tech.id]);
                        const btnKey = `tech-${item.sessionKey}-${recipient.tech.id}`;

                        return (
                          <div
                            key={recipient.tech.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/80"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 font-bold text-xs"
                                style={{ backgroundColor: recipient.tech.avatarColor || '#0891b2' }}
                              >
                                <User className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                                    {recipient.tech.name}
                                  </span>
                                  {recipient.isPauser && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700">
                                      Dejó en pausa
                                    </span>
                                  )}
                                  {techSent && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Notificado
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                                  {recipient.cleanPhone ? `+${recipient.cleanPhone}` : 'Sin número de WhatsApp registrado'}
                                </p>
                              </div>
                            </div>

                            {recipient.cleanPhone ? (
                              <button
                                type="button"
                                disabled={sendingKey === btnKey}
                                onClick={() =>
                                  handleSendTech(
                                    item,
                                    recipient.tech.id,
                                    recipient.tech.name,
                                    recipient.cleanPhone,
                                    recipient.message
                                  )
                                }
                                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 cursor-pointer shrink-0 ${
                                  techSent
                                    ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                    : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs'
                                }`}
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>
                                  {sendingKey === btnKey
                                    ? 'Enviando...'
                                    : techSent
                                    ? 'Reenviar al Técnico'
                                    : 'Notificar al Técnico'}
                                </span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[11px] font-bold border border-rose-200 dark:border-rose-800/60 shrink-0">
                                <PhoneOff className="w-3 h-3" />
                                <span>Falta teléfono</span>
                              </span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 italic px-1">
                        Esta orden no tiene técnico asignado con teléfono registrado; solo se notificará al Administrador.
                      </p>
                    )}
                  </div>

                  {/* Preview Toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedPreviewId(isPreviewOpen ? null : item.sessionKey)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      {isPreviewOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      <span>{isPreviewOpen ? 'Ocultar vista previa del mensaje' : 'Ver vista previa del mensaje WhatsApp'}</span>
                    </button>

                    {isPreviewOpen && (
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                            <span>Mensaje al Administrador</span>
                            <a
                              href={buildUniversalWhatsAppUrl(item.adminPhone, item.adminMessage)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-emerald-600 hover:underline"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                          <pre className="text-[10px] font-mono text-slate-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                            {item.adminMessage}
                          </pre>
                        </div>
                        {item.techRecipients[0] && (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-cyan-600 dark:text-cyan-400">
                              <span>Mensaje a {item.techRecipients[0].tech.name}</span>
                              {item.techRecipients[0].cleanPhone && (
                                <a
                                  href={buildUniversalWhatsAppUrl(
                                    item.techRecipients[0].cleanPhone,
                                    item.techRecipients[0].message
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-emerald-600 hover:underline"
                                >
                                  <span>Link</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                            <pre className="text-[10px] font-mono text-slate-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                              {item.techRecipients[0].message}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Umbral configurado: <strong>≥ {thresholdHours} horas en pausa</strong> (configurable en WhatsApp Admin).
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-zinc-700 dark:hover:bg-zinc-600 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
