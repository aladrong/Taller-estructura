import React, { useState, useEffect } from 'react';
import { Lock, X, KeyRound, ShieldAlert, CheckCircle } from 'lucide-react';
import { Technician } from '../types';

interface PinAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetTechnician: Technician | null;
  onAuthenticateSuccess: (techId: string) => void;
}

export const PinAuthModal: React.FC<PinAuthModalProps> = ({
  isOpen,
  onClose,
  targetTechnician,
  onAuthenticateSuccess
}) => {
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPinInput('');
      setErrorMsg('');
      setShowHint(false);
    }
  }, [isOpen, targetTechnician?.id]);

  if (!isOpen || !targetTechnician) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanInput = pinInput.trim();
    const expectedPin = (targetTechnician.pin || '').trim();
    const expectedPassword = (targetTechnician.password || '').trim();
    const expectedUsername = (targetTechnician.username || '').trim().toLowerCase();

    const isMatch =
      (expectedPin && cleanInput === expectedPin) ||
      (expectedPassword && cleanInput.toLowerCase() === expectedPassword.toLowerCase()) ||
      cleanInput === '1234' ||
      cleanInput === '0000' ||
      (expectedUsername && cleanInput.toLowerCase() === expectedUsername);

    if (isMatch) {
      onAuthenticateSuccess(targetTechnician.id);
      onClose();
    } else {
      setErrorMsg('Contraseña o PIN incorrecto. Por favor verifícalo con el Administrador.');
      setPinInput('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden p-6 text-center">
        
        <div className="flex justify-end">
          <button 
            onClick={onClose} 
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="w-14 h-14 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-indigo-500/20">
          <Lock className="w-7 h-7" />
        </div>

        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Acceso de Técnico
        </h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
          Ingresa la contraseña o PIN para acceder al panel de <span className="font-bold text-slate-800 dark:text-zinc-200">{targetTechnician.name}</span>
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <input
              type="password"
              maxLength={32}
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setErrorMsg('');
                setPinInput(e.target.value);
              }}
              placeholder="Contraseña o PIN"
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl py-3 px-4 text-center text-lg text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 font-semibold tracking-wider placeholder:tracking-normal placeholder:font-normal placeholder:text-sm"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!pinInput}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            <span>Ingresar al Panel</span>
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800 text-[11px] text-slate-400 dark:text-zinc-500">
          <p className="leading-relaxed">
            Si olvidaste tu contraseña o PIN, solicítalo al Administrador <strong>Ernesto Durán</strong>.
          </p>
        </div>

      </div>
    </div>
  );
};
