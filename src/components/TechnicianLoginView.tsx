import React, { useState, useMemo, useEffect } from 'react';
import { Lock, KeyRound, ShieldAlert, User, Eye, EyeOff, LogIn, CheckCircle2, Phone, Users } from 'lucide-react';
import { Task, Technician } from '../types';
import { getTaskAssignedTechs } from '../utils/formatters';
import { cleanPhoneNumber, doPhoneNumbersMatch } from '../utils/whatsapp';

interface TechnicianLoginViewProps {
  technicians: Technician[];
  onAuthenticate: (techId: string) => void;
  highlightedTask?: Task | null;
  isFetchingHighlightedTask?: boolean;
}

export const TechnicianLoginView: React.FC<TechnicianLoginViewProps> = ({
  technicians,
  onAuthenticate,
  highlightedTask,
  isFetchingHighlightedTask = false
}) => {
  const assignedTechs = useMemo(() => {
    if (!highlightedTask) return [];
    return getTaskAssignedTechs(highlightedTask, technicians);
  }, [highlightedTask, technicians]);

  const isGroupOrder = assignedTechs.length > 1;
  const hasRegisteredPhones = useMemo(
    () => (assignedTechs.length > 0 ? assignedTechs : technicians).some((t) => cleanPhoneNumber(t.phone).length >= 8),
    [assignedTechs, technicians]
  );

  const [loginMethod, setLoginMethod] = useState<'phone' | 'credentials'>(() =>
    hasRegisteredPhones ? 'phone' : 'credentials'
  );
  const [hasManuallySwitchedMethod, setHasManuallySwitchedMethod] = useState<boolean>(false);

  useEffect(() => {
    if (!hasManuallySwitchedMethod && hasRegisteredPhones) {
      setLoginMethod('phone');
    }
  }, [hasRegisteredPhones, hasManuallySwitchedMethod]);

  const [phoneInput, setPhoneInput] = useState<string>('');
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Normalize string for accent-insensitive and case-insensitive comparison
  const normalizeStr = (str: string = ''): string => {
    return str
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  };

  // Find matching technician based on username, first name, full name, phone, or ID
  const findTechnician = (query: string): Technician | undefined => {
    const q = normalizeStr(query);
    if (!q) return undefined;

    // 0. Phone number match if query looks like digits
    if (cleanPhoneNumber(query).length >= 8) {
      const byPhone = technicians.find((t) => doPhoneNumbersMatch(t.phone, query));
      if (byPhone) return byPhone;
    }

    // 1. Direct username match if present
    const byUsername = technicians.find((t) => t.username && normalizeStr(t.username) === q);
    if (byUsername) return byUsername;

    // 2. Exact name match
    const byExactName = technicians.find((t) => normalizeStr(t.name) === q);
    if (byExactName) return byExactName;

    // 3. First name match (e.g. "kevin", "alejandra", "jonathan", "cristian", "marvin")
    const byFirstName = technicians.find((t) => {
      const parts = normalizeStr(t.name).split(/\s+/);
      return parts[0] === q || (parts[0] && q.startsWith(parts[0]));
    });
    if (byFirstName) return byFirstName;

    // 4. Matches technician ID (e.g. "tech-1")
    const byId = technicians.find((t) => normalizeStr(t.id) === q);
    if (byId) return byId;

    // 5. Name contains query
    const byContains = technicians.find((t) => normalizeStr(t.name).includes(q));
    if (byContains) return byContains;

    return undefined;
  };

  const handlePhoneSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanDigits = cleanPhoneNumber(phoneInput.trim());
    if (!cleanDigits || cleanDigits.length < 8) {
      setErrorMsg('Ingresa tu número de teléfono completo (mínimo 8 dígitos, ej. 7348-2791).');
      return;
    }

    setIsSubmitting(true);

    const matchedTech = technicians.find((t) => doPhoneNumbersMatch(t.phone, phoneInput));
    if (!matchedTech) {
      setIsSubmitting(false);
      setErrorMsg(
        `No encontramos ningún técnico registrado con el número "${phoneInput.trim()}". Verifica los dígitos o usa la pestaña "Usuario y Contraseña".`
      );
      return;
    }

    if (isGroupOrder && !assignedTechs.some((t) => t.id === matchedTech.id)) {
      setIsSubmitting(false);
      setErrorMsg(
        `Este número pertenece a ${matchedTech.name}, quien no forma parte del equipo asignado a esta orden (${assignedTechs.map((t) => t.name).join(', ')}).`
      );
      return;
    }

    setIsSubmitting(false);
    onAuthenticate(matchedTech.id);
  };

  const handleCredentialsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUser = usernameInput.trim();
    const cleanPass = passwordInput.trim();

    if (!cleanUser) {
      setErrorMsg('Por favor escribe tu nombre, usuario o teléfono.');
      return;
    }

    if (!cleanPass) {
      setErrorMsg('Por favor escribe tu contraseña o PIN.');
      return;
    }

    setIsSubmitting(true);

    const matchedTech = findTechnician(cleanUser);

    if (!matchedTech) {
      setIsSubmitting(false);
      setErrorMsg(`No se encontró ningún técnico registrado con "${cleanUser}".`);
      return;
    }

    // Verify Password: match against tech.password or tech.pin (default to '1234' if unset)
    const expectedPassword = matchedTech.password || matchedTech.pin || '1234';
    const isPasswordCorrect = cleanPass === expectedPassword || (matchedTech.pin && cleanPass === matchedTech.pin);

    if (isPasswordCorrect) {
      if (isGroupOrder && !assignedTechs.some((t) => t.id === matchedTech.id)) {
        setIsSubmitting(false);
        setErrorMsg(
          `Esta cuenta pertenece a ${matchedTech.name}, quien no forma parte del equipo asignado a esta orden (${assignedTechs.map((t) => t.name).join(', ')}).`
        );
        return;
      }
      setIsSubmitting(false);
      onAuthenticate(matchedTech.id);
    } else {
      setIsSubmitting(false);
      setErrorMsg(`Contraseña incorrecta para ${matchedTech.name}. Verifica tus credenciales.`);
      setPasswordInput('');
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-3 sm:p-6 w-full">
      <div className="w-full max-w-xl sm:max-w-2xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl p-5 sm:p-10 space-y-6 text-center animate-fadeIn">
        {/* Header Icon & Title */}
        <div>
          <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-500 rounded-2xl flex items-center justify-center text-white mx-auto mb-4 shadow-lg shadow-indigo-500/25 border border-indigo-400/30">
            {loginMethod === 'phone' ? <Phone className="w-8 h-8" /> : <Lock className="w-8 h-8" />}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {isGroupOrder ? 'Identificación de Técnico en Equipo' : 'Acceso al Panel Técnico'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-2 max-w-md mx-auto leading-relaxed">
            {isGroupOrder
              ? 'Esta orden es grupal. Ingresa tu número de teléfono o credenciales para entrar únicamente a TU propio perfil.'
              : 'Ingresa tu número de teléfono registrado o tus credenciales para gestionar tus órdenes de trabajo.'}
          </p>

          {!highlightedTask && isFetchingHighlightedTask && (
            <div className="mt-4 p-3 bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/60 rounded-2xl text-xs text-cyan-800 dark:text-cyan-200 font-semibold flex items-center justify-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 animate-ping shrink-0" />
              <span>Cargando la orden de trabajo vinculada desde la nube...</span>
            </div>
          )}

          {highlightedTask && (
            <div className="mt-4 p-3 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 rounded-2xl text-xs sm:text-sm text-indigo-800 dark:text-indigo-200 font-medium space-y-2">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="break-words">
                  🚗 Orden vinculada: <strong>{highlightedTask.licensePlate?.toUpperCase() || highlightedTask.title}</strong>
                </span>
                {highlightedTask.priority && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-indigo-200/70 dark:bg-indigo-900/80 font-bold uppercase tracking-wide">
                    {highlightedTask.priority}
                  </span>
                )}
              </div>

              {assignedTechs.length > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 border-t border-indigo-200/70 dark:border-indigo-800/60 text-[11px]">
                  <span className="font-bold flex items-center gap-1 text-indigo-600 dark:text-indigo-300">
                    <Users className="w-3.5 h-3.5" />
                    <span>Equipo asignado:</span>
                  </span>
                  {assignedTechs.map((t) => (
                    <span
                      key={t.id}
                      className="px-2 py-0.5 rounded-full bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-700 font-bold text-slate-800 dark:text-zinc-200"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          {technicians.length === 0 && (
            <div className="mt-4 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl text-xs text-amber-800 dark:text-amber-200 font-semibold">
              Todavía no hay técnicos registrados en el sistema. Solicita al Administrador que agregue tu perfil desde la sección Equipo de Técnicos.
            </div>
          )}
        </div>

        {/* Method Switcher */}
        <div className="max-w-lg mx-auto grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700">
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setHasManuallySwitchedMethod(true);
              setLoginMethod('phone');
            }}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              loginMethod === 'phone'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Phone className="w-4 h-4" />
            <span>Por Teléfono</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setHasManuallySwitchedMethod(true);
              setLoginMethod('credentials');
            }}
            className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
              loginMethod === 'credentials'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Usuario y Clave</span>
          </button>
        </div>

        {loginMethod === 'phone' ? (
          <form onSubmit={handlePhoneSubmit} className="space-y-4 text-left max-w-lg mx-auto">
            <div>
              <label className="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5 flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-emerald-500" />
                <span>Tu Número de Teléfono Registrado</span>
              </label>
              <div className="relative">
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
                  placeholder="Ej. 7348-2791 o 50373482791"
                  className="w-full bg-slate-50 dark:bg-zinc-800/80 border-2 border-emerald-400/70 dark:border-emerald-600 rounded-xl py-3.5 pl-4 pr-11 text-base sm:text-lg font-mono font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                />
                {cleanPhoneNumber(phoneInput).length >= 8 && (
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-emerald-500">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-snug">
                El sistema identifica automáticamente tu usuario según tu número de teléfono asignado para que nadie entre al perfil de otro compañero.
              </p>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold flex items-start gap-2 animate-shake">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || cleanPhoneNumber(phoneInput).length < 8}
              className="w-full py-4 px-6 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white font-black rounded-xl text-sm sm:text-base shadow-lg shadow-emerald-500/25 transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-5 h-5" />
              <span>Ingresar a Mi Perfil</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleCredentialsSubmit} className="space-y-4 text-left max-w-lg mx-auto">
            {/* Username Field */}
            <div>
              <label className="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5 flex items-center gap-1.5">
                <User className="w-4 h-4 text-indigo-500" />
                <span>Usuario / Nombre / Teléfono</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  autoFocus
                  required
                  value={usernameInput}
                  onChange={(e) => {
                    setErrorMsg('');
                    setUsernameInput(e.target.value);
                  }}
                  placeholder="Escribe tu usuario, nombre o teléfono..."
                  className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl py-3.5 pl-4 pr-11 text-sm sm:text-base font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                />
                {usernameInput && (
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  </div>
                )}
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-indigo-500" />
                  <span>Contraseña / PIN</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {showPassword ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Ocultar</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Mostrar</span>
                    </>
                  )}
                </button>
              </div>

              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={passwordInput}
                  onChange={(e) => {
                    setErrorMsg('');
                    setPasswordInput(e.target.value);
                  }}
                  placeholder="••••••••"
                  className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl py-3.5 pl-4 pr-11 text-sm sm:text-base font-mono font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-hidden focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all tracking-wider"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold flex items-start gap-2 animate-shake">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="break-words">{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !usernameInput.trim() || !passwordInput.trim()}
              className="w-full py-4 px-6 bg-gradient-to-r from-indigo-600 via-blue-600 to-indigo-700 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm sm:text-base shadow-lg shadow-indigo-500/25 transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer mt-3"
            >
              <LogIn className="w-5 h-5" />
              <span>Iniciar Sesión de Técnico</span>
            </button>
          </form>
        )}

        {/* Credentials Assistance */}
        <div className="pt-4 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400">
          <p className="leading-relaxed">
            Cada técnico debe ingresar únicamente con su número telefónico o credenciales propias. Si olvidaste tu usuario o contraseña, solicítala al Administrador <strong>Ernesto Durán</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};
