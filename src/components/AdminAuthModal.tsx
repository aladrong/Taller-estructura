import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Phone,
  X,
  ArrowRight,
  AlertCircle,
  Loader2,
  CheckCircle2,
  UserPlus
} from 'lucide-react';
import { AdminUser } from '../types';

interface AdminAuthModalProps {
  isOpen: boolean;
  inline?: boolean;
  admins: AdminUser[];
  onClose?: () => void;
  onLoginByPhone: (phone: string) => Promise<{ ok: boolean; error?: string }>;
  onSetupPhone: (adminId: string, phone: string) => Promise<{ ok: boolean; error?: string }>;
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  inline = false,
  admins,
  onClose,
  onLoginByPhone,
  onSetupPhone
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [setupTarget, setSetupTarget] = useState<AdminUser | null>(null);
  const [setupPhone, setSetupPhone] = useState('');

  const unconfiguredAdmins = admins.filter((a) => !a.hasPhone);

  useEffect(() => {
    if (isOpen) {
      setPhoneInput('');
      setErrorMsg('');
      setSetupTarget(null);
      setSetupPhone('');
      setSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    const result = await onLoginByPhone(phoneInput.trim());
    setSubmitting(false);
    if (result.ok) {
      onClose?.();
    } else {
      setErrorMsg(result.error || 'Número no reconocido.');
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupTarget || !setupPhone.trim() || submitting) return;
    setSubmitting(true);
    setErrorMsg('');
    const result = await onSetupPhone(setupTarget.id, setupPhone.trim());
    setSubmitting(false);
    if (result.ok) {
      onClose?.();
    } else {
      setErrorMsg(result.error || 'No se pudo registrar el teléfono.');
    }
  };

  const cardBody = (
    <div
      onClick={(e) => e.stopPropagation()}
      className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden p-6 sm:p-7 text-center cursor-default animate-slideUp"
    >
      {!inline && onClose && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className="w-14 h-14 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-indigo-500/20 shadow-xs">
        <ShieldCheck className="w-8 h-8" />
      </div>

      <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
        Acceso Administrador
      </h3>
      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
        Entra fácil con tu <strong>número de teléfono</strong>. Cada administrador ve únicamente sus propios coordinadores, técnicos y órdenes.
      </p>

      {/* Authorized Admin Directory Summary */}
      <div className="mt-4 grid grid-cols-2 gap-2 text-left">
        {admins.map((admin) => (
          <div
            key={admin.id}
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 flex items-center gap-2.5"
          >
            <div
              className="w-8 h-8 rounded-xl text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs"
              style={{ backgroundColor: admin.avatarColor || '#4f46e5' }}
            >
              {admin.name.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {admin.name}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                {admin.roleLabel}
              </p>
              <div className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold">
                {admin.hasPhone ? (
                  <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                    <CheckCircle2 className="w-2.5 h-2.5" />
                    <span>{admin.phoneHint || 'Listo'}</span>
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">
                    Sin teléfono aún
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {!setupTarget ? (
        <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4 text-left">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mb-1.5">
              <Phone className="w-3.5 h-3.5 text-indigo-500" />
              <span>Tu Número de Teléfono</span>
            </label>

            <input
              type="tel"
              inputMode="tel"
              autoFocus
              required
              value={phoneInput}
              onChange={(e) => {
                setErrorMsg('');
                setPhoneInput(e.target.value);
              }}
              placeholder="Ej: 77004603"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl py-3 px-4 text-center font-mono text-xl font-black tracking-wider text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!phoneInput.trim() || submitting}
            className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-indigo-600/25 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            <span>{submitting ? 'Verificando...' : 'Entrar al Panel'}</span>
          </button>

          {unconfiguredAdmins.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-2">
              {unconfiguredAdmins.map((uAdmin) => (
                <button
                  key={uAdmin.id}
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setSetupTarget(uAdmin);
                    setSetupPhone('');
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800/60 text-sky-700 dark:text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>¿Eres {uAdmin.name}? Registrar mi teléfono aquí</span>
                </button>
              ))}
            </div>
          )}
        </form>
      ) : (
        <form onSubmit={handleSetupSubmit} className="mt-5 space-y-4 text-left">
          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 text-xs text-sky-800 dark:text-sky-200 font-medium">
            Configura tu número de teléfono para <strong>{setupTarget.name}</strong> ({setupTarget.roleLabel}). La próxima vez entrarás directo escribiendo este número.
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mb-1.5">
              <Phone className="w-3.5 h-3.5 text-sky-500" />
              <span>Número de Teléfono de {setupTarget.name}</span>
            </label>

            <input
              type="tel"
              inputMode="tel"
              autoFocus
              required
              value={setupPhone}
              onChange={(e) => {
                setErrorMsg('');
                setSetupPhone(e.target.value);
              }}
              placeholder="Ej: 71234567"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl py-3 px-4 text-center font-mono text-xl font-black tracking-wider text-slate-900 dark:text-white focus:outline-hidden focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 animate-shake">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setSetupTarget(null);
              }}
              className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold cursor-pointer"
            >
              Volver
            </button>
            <button
              type="submit"
              disabled={!setupPhone.trim() || submitting}
              className="flex-1 py-3 px-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-sky-600/25 transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{submitting ? 'Guardando...' : 'Guardar y Entrar'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (inline) {
    return (
      <div className="min-h-[calc(100vh-11rem)] flex items-center justify-center p-4">
        {cardBody}
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-fadeIn cursor-pointer"
    >
      {cardBody}
    </div>
  );
};
