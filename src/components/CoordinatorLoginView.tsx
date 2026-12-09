import React, { useState } from 'react';
import { Coordinator } from '../types';
import {
  UserCheck,
  KeyRound,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  AlertCircle,
  Users,
  User,
  Phone
} from 'lucide-react';

interface CoordinatorLoginViewProps {
  coordinators: Coordinator[];
  onLogin: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onLoginByPhone: (phone: string) => Promise<{ ok: boolean; error?: string }>;
}

export const CoordinatorLoginView: React.FC<CoordinatorLoginViewProps> = ({
  coordinators,
  onLogin,
  onLoginByPhone
}) => {
  const [loginMode, setLoginMode] = useState<'phone' | 'credentials'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeCoords = coordinators.filter((c) => c.status !== 'inactivo');
  const activeCount = activeCoords.length;
  const phoneReadyCount = activeCoords.filter(
    (c) => Boolean(c.hasPhone) || String(c.phone || '').replace(/\D/g, '').length >= 8
  ).length;
  const cleanPhoneDigits = phoneInput.replace(/\D/g, '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (loginMode === 'phone') {
      if (cleanPhoneDigits.length < 8) {
        setError('Ingresa tu número de teléfono registrado (al menos 8 dígitos).');
        return;
      }
      setIsSubmitting(true);
      try {
        const result = await onLoginByPhone(phoneInput.trim());
        if (!result.ok) {
          setError(result.error || 'No encontramos un coordinador registrado con ese número.');
        }
      } catch (err) {
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'No se pudo iniciar sesión. Verifica tu conexión.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password;

    if (!cleanIdentifier || !cleanPassword) {
      setError('Ingresa tu usuario y contraseña para continuar.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onLogin(cleanIdentifier, cleanPassword);
      if (!result.ok) {
        setError(result.error || 'Usuario o contraseña incorrectos.');
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo iniciar sesión. Verifica tu conexión.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100 dark:border-zinc-800 flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Portal de Coordinadores
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Acceso privado. Entra con tu número de teléfono para administrar únicamente a tus técnicos y órdenes de trabajo.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setLoginMode('phone');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                loginMode === 'phone'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5 shrink-0" />
              <span>Por Teléfono</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('credentials');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                loginMode === 'credentials'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Usuario y Clave</span>
            </button>
          </div>

          {coordinators.length === 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
              <Users className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="font-bold">Aún no hay coordinadores registrados</p>
                <p className="mt-0.5 text-[11px] opacity-90">
                  El Administrador debe registrarte con tu número de teléfono desde la sección de Coordinadores en el Panel Admin antes de poder ingresar aquí.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loginMode === 'phone' ? (
            <div className="space-y-2.5">
              <label
                htmlFor="coord-login-phone"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300"
              >
                Tu Número de Teléfono
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="coord-login-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ej: 77001234 o 7700-1234"
                  className="w-full pl-10 pr-3 py-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-700 text-base font-bold tracking-wide text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                Solo escribe el número que registró tu Administrador (con o sin guiones, mínimo 8 dígitos).
                {phoneReadyCount > 0 && (
                  <span className="ml-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                    {phoneReadyCount} {phoneReadyCount === 1 ? 'coordinador habilitado' : 'coordinadores habilitados'} por teléfono.
                  </span>
                )}
              </p>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="coord-login-identifier"
                  className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5"
                >
                  Usuario o Nombre
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="coord-login-identifier"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Ej: carlos.lopez"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="coord-login-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="coord-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Ingresa tu contraseña privada"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={
              isSubmitting ||
              (loginMode === 'phone'
                ? cleanPhoneDigits.length < 8
                : !identifier.trim() || !password)
            }
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm transition-all active:scale-[0.99] cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>
              {isSubmitting
                ? 'Verificando acceso...'
                : loginMode === 'phone'
                ? 'Entrar con mi Número'
                : 'Entrar al Panel de Coordinador'}
            </span>
          </button>

          <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Acceso por número o usuario</span>
            </span>
            <span className="tabular-nums font-medium">
              {activeCount} {activeCount === 1 ? 'activo' : 'activos'}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};
