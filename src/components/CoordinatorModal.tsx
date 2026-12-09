import React, { useState, useEffect } from 'react';
import { Coordinator } from '../types';
import { X, UserCheck, Shield, Eye, EyeOff, AlertCircle, Phone } from 'lucide-react';

interface CoordinatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveCoordinator: (coordData: Partial<Coordinator> & { password?: string }) => Promise<void>;
  coordinatorToEdit?: Coordinator | null;
}

const COLOR_OPTIONS = [
  '#10b981', // emerald
  '#059669', // emerald dark
  '#0ea5e9', // sky
  '#6366f1', // indigo
  '#8b5cf6', // purple
  '#f59e0b', // amber
  '#06b6d4'  // cyan
];

export const CoordinatorModal: React.FC<CoordinatorModalProps> = ({
  isOpen,
  onClose,
  onSaveCoordinator,
  coordinatorToEdit
}) => {
  const isEditing = Boolean(coordinatorToEdit && coordinatorToEdit.id);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [specialty, setSpecialty] = useState('Coordinación de Taller');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'activo' | 'inactivo'>('activo');
  const [avatarColor, setAvatarColor] = useState(COLOR_OPTIONS[0]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setShowPassword(false);
    if (coordinatorToEdit && coordinatorToEdit.id) {
      setName(coordinatorToEdit.name || '');
      setUsername(coordinatorToEdit.username || '');
      setPassword('');
      setSpecialty(coordinatorToEdit.specialty || 'Coordinación de Taller');
      setPhone(coordinatorToEdit.phone || '');
      setStatus(coordinatorToEdit.status === 'inactivo' ? 'inactivo' : 'activo');
      setAvatarColor(coordinatorToEdit.avatarColor || COLOR_OPTIONS[0]);
    } else {
      setName('');
      setUsername('');
      setPassword('');
      setSpecialty('Coordinación de Taller');
      setPhone('');
      setStatus('activo');
      setAvatarColor(COLOR_OPTIONS[Math.floor(Math.random() * COLOR_OPTIONS.length)]);
    }
  }, [coordinatorToEdit?.id, isOpen]);

  if (!isOpen) return null;

  const suggestedUsername = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)[0] || '';

  const phoneDigits = phone.replace(/\D/g, '');
  const hasValidPhone = phoneDigits.length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUsername = (username.trim() || suggestedUsername).toLowerCase().replace(/\s+/g, '');
    const cleanPass = password.trim();

    if (!cleanName) {
      setErrorMsg('El nombre completo del coordinador es obligatorio.');
      return;
    }
    if (!cleanUsername) {
      setErrorMsg('Ingresa un nombre de usuario para el coordinador.');
      return;
    }
    if (phone.trim().length > 0 && phoneDigits.length < 8) {
      setErrorMsg('Si ingresas un teléfono, debe tener al menos 8 dígitos.');
      return;
    }
    if (cleanPass.length > 0 && cleanPass.length < 4) {
      setErrorMsg('Si asignas contraseña, debe tener al menos 4 caracteres.');
      return;
    }
    if (!isEditing && !hasValidPhone && cleanPass.length < 4) {
      setErrorMsg('Ingresa el teléfono del coordinador (mín. 8 dígitos) o una contraseña (mín. 4 caracteres) para que pueda iniciar sesión.');
      return;
    }
    if (isEditing && !hasValidPhone && !coordinatorToEdit?.hasPassword && cleanPass.length < 4) {
      setErrorMsg('El coordinador debe tener un teléfono válido (mín. 8 dígitos) o una contraseña configurada.');
      return;
    }

    setErrorMsg('');
    setIsSaving(true);
    try {
      await onSaveCoordinator({
        ...(isEditing && coordinatorToEdit?.id ? { id: coordinatorToEdit.id } : {}),
        name: cleanName,
        username: cleanUsername,
        ...(cleanPass ? { password: cleanPass } : {}),
        specialty: specialty.trim() || 'Coordinación de Taller',
        phone: phone.trim(),
        status,
        avatarColor
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo guardar el coordinador. Verifica los datos.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn cursor-pointer overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden p-5 cursor-default my-auto"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-500/20">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEditing ? 'Editar Coordinador' : 'Registrar Nuevo Coordinador'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Podrá entrar directo con su número de teléfono para ver a sus técnicos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
              Nombre Completo <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Carlos Méndez"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Teléfono (Acceso directo) {!isEditing && password.trim().length < 4 && <span className="text-rose-500">*</span>}
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-emerald-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="Ej: 7607-0000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-8 pr-2.5 py-2.5 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                />
              </div>
              <p className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                Con este número entra directo sin contraseña.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Área / Especialidad
              </label>
              <input
                type="text"
                placeholder="Ej: Estructuras / Pintura"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl p-2.5 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700 rounded-xl space-y-3">
            <div className="font-bold text-slate-800 dark:text-zinc-200 text-xs flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-500" />
                <span>Usuario y Contraseña</span>
              </span>
              <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                {hasValidPhone ? 'Opcional si usa teléfono' : 'Requerido si no pones teléfono'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Usuario
                </label>
                <input
                  type="text"
                  placeholder={suggestedUsername || 'ej: carlos'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl p-2.5 text-slate-900 dark:text-white font-medium focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                  Contraseña {!isEditing && !hasValidPhone ? <span className="text-rose-500">*</span> : ''}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={
                      isEditing
                        ? 'Opcional (mantener)'
                        : hasValidPhone
                        ? 'Opcional (entra por tel.)'
                        : 'Mín. 4 caracteres'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl p-2.5 pr-8 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {isEditing && (
              <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                Deja la contraseña en blanco para conservar la configuración actual del coordinador.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Color de Perfil
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setAvatarColor(c)}
                    style={{ backgroundColor: c }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                      avatarColor === c ? 'scale-110 border-white ring-2 ring-emerald-500' : 'border-transparent opacity-80'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                Estado de Acceso
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'activo' | 'inactivo')}
                className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl p-2.5 text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
              >
                <option value="activo">Activo (Puede ingresar)</option>
                <option value="inactivo">Inactivo (Acceso bloqueado)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-500 dark:text-zinc-400 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer whitespace-nowrap"
            >
              {isSaving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Crear Coordinador'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
