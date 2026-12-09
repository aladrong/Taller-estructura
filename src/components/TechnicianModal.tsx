import React, { useState } from 'react';
import { Technician, Coordinator } from '../types';
import { X, UserPlus, Shield, UserCheck } from 'lucide-react';

interface TechnicianModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTechnician: (techData: Partial<Technician>) => Promise<void>;
  existingTechs: Technician[];
  technicianToEdit?: Technician | null;
  coordinators?: Coordinator[];
  activeCoordinator?: Coordinator | null;
  isCoordinatorMode?: boolean;
}

const colorOptions = [
  '#3b82f6', // blue
  '#10b981', // emerald
  '#f59e0b', // amber
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316'  // orange
];

export const TechnicianModal: React.FC<TechnicianModalProps> = ({
  isOpen,
  onClose,
  onSaveTechnician,
  existingTechs,
  technicianToEdit,
  coordinators = [],
  activeCoordinator = null,
  isCoordinatorMode = false
}) => {
  const isEditing = Boolean(technicianToEdit && technicianToEdit.id);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Técnico de Campo');
  const [specialty, setSpecialty] = useState('Mantenimiento General');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [color, setColor] = useState(colorOptions[0]);
  const [coordinatorId, setCoordinatorId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      if (technicianToEdit && technicianToEdit.id) {
        setName(technicianToEdit.name || '');
        setUsername(technicianToEdit.username || technicianToEdit.name.split(' ')[0].toLowerCase() || '');
        setPassword(technicianToEdit.password || technicianToEdit.pin || '1234');
        setRole(technicianToEdit.role || 'Técnico de Campo');
        setSpecialty(technicianToEdit.specialty || 'Mantenimiento General');
        setPhone(technicianToEdit.phone || '');
        setPin(technicianToEdit.pin || '1234');
        setColor(technicianToEdit.avatarColor || colorOptions[0]);
        setCoordinatorId(
          isCoordinatorMode && activeCoordinator
            ? activeCoordinator.id
            : technicianToEdit.coordinatorId || ''
        );
      } else {
        setName('');
        setUsername('');
        setPassword('');
        setRole('Técnico de Campo');
        setSpecialty('Mantenimiento General');
        setPhone('');
        const defaultPin = Math.floor(1000 + Math.random() * 9000).toString();
        setPin(defaultPin);
        setPassword(defaultPin);
        setColor(colorOptions[Math.floor(Math.random() * colorOptions.length)]);
        setCoordinatorId(isCoordinatorMode && activeCoordinator ? activeCoordinator.id : '');
      }
    }
  }, [technicianToEdit?.id, isOpen, isCoordinatorMode, activeCoordinator?.id]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const effectiveUser = username.trim() || name.trim().split(' ')[0].toLowerCase();
    const effectivePass = password.trim() || pin.trim() || '1234';
    const assignedCoord =
      isCoordinatorMode && activeCoordinator
        ? activeCoordinator
        : coordinators.find((c) => c.id === coordinatorId) || null;

    setIsSaving(true);
    try {
      await onSaveTechnician({
        ...(isEditing && technicianToEdit?.id ? { id: technicianToEdit.id } : {}),
        name: name.trim(),
        username: effectiveUser,
        password: effectivePass,
        role: role.trim() || 'Técnico de Campo',
        specialty: specialty.trim() || 'Mantenimiento General',
        phone: phone.trim(),
        pin: effectivePass,
        avatarColor: color,
        coordinatorId: assignedCoord ? assignedCoord.id : '',
        coordinatorName: assignedCoord ? assignedCoord.name : '',
        status: isEditing && technicianToEdit ? technicianToEdit.status : 'disponible'
      });
      onClose();
    } catch (err) {
      console.error('Error in onSaveTechnician:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden p-5">
        
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800 mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 text-blue-500 rounded-xl">
              <UserPlus className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isEditing ? 'Editar Datos de Técnico' : 'Registrar Nuevo Técnico'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nombre Completo <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ej: Daniel Martínez"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Rol / Puesto
              </label>
              <input
                type="text"
                placeholder="Ej: Técnico Senior"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Especialidad
              </label>
              <input
                type="text"
                placeholder="Ej: Redes / Hardware"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Teléfono / Contacto
            </label>
            <input
              type="text"
              placeholder="+52 555-000-0000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white"
            />
          </div>

          {/* Credenciales de Acceso Técnico: Usuario y Contraseña */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3">
            <div className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-indigo-500" />
              <span>Credenciales de Acceso del Técnico</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Usuario <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder={name.trim() ? name.trim().split(' ')[0].toLowerCase() : 'ej: kevin'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white font-medium"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  El técnico lo escribirá para entrar.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    Contraseña / PIN <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const rand = Math.floor(1000 + Math.random() * 9000).toString();
                      setPin(rand);
                      setPassword(rand);
                    }}
                    className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                  >
                    Aleatorio
                  </button>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Ej: 1234"
                  value={password || pin}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPin(e.target.value);
                  }}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-mono text-center text-sm font-bold text-slate-900 dark:text-white"
                />
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Clave o PIN privado.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Coordinador Asignado</span>
            </label>
            {isCoordinatorMode && activeCoordinator ? (
              <div className="w-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl p-2.5 text-emerald-800 dark:text-emerald-300 font-semibold flex items-center justify-between">
                <span>{activeCoordinator.name}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-300">
                  Tu equipo
                </span>
              </div>
            ) : (
              <select
                value={coordinatorId}
                onChange={(e) => setCoordinatorId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-slate-900 dark:text-white font-medium"
              >
                <option value="">Sin coordinador (Taller General)</option>
                {coordinators.map((coord) => (
                  <option key={coord.id} value={coord.id}>
                    {coord.name} ({coord.specialty || 'Coordinador'}){coord.status === 'inactivo' ? ' — Inactivo' : ''}
                  </option>
                ))}
              </select>
            )}
            <p className="text-[10px] text-slate-400 mt-0.5">
              {isCoordinatorMode
                ? 'Los técnicos creados aquí pertenecen únicamente a tu cuenta de coordinador.'
                : 'Solo el coordinador asignado podrá ver y gestionar a este técnico en su ventana.'}
            </p>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Color de Perfil
            </label>
            <div className="flex items-center gap-2">
              {colorOptions.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    color === c ? 'scale-110 border-white ring-2 ring-blue-500' : 'border-transparent opacity-80'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={onClose} className="px-4 py-2 text-slate-500 font-medium">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || !name.trim()}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer"
            >
              {isSaving ? 'Guardando...' : isEditing ? 'Guardar Cambios' : 'Registrar Técnico'}
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};
