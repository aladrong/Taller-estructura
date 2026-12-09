import React, { useState } from 'react';
import { UserRole, Technician, Coordinator, AdminUser, isMachineMaintenanceAuthorizedUser } from '../types';
import { Tv, ShieldCheck, Wrench, Moon, Sun, PlusCircle, Megaphone, Share2, Lock, LogOut, Settings, Menu, X, Palette, Eye, UserCheck } from 'lucide-react';
import appLogo from '../assets/images/truck_structure_icon_1796758239782.jpg';

interface NavbarProps {
  currentRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  activeTechId: string;
  onSelectTechId: (techId: string) => void;
  technicians: Technician[];
  onOpenCreateTaskModal: () => void;
  onOpenBroadcastModal: () => void;
  onOpenShareModal: () => void;
  onOpenMachineMaintenance?: () => void;
  onOpenAdminCustomization?: () => void;
  isStrictRole?: boolean;
  isConnected: boolean;
  tasksCount: { pending: number; inProgress: number; completed: number; overdue: number };
  isAuthenticatedTech?: boolean;
  onLockSession?: () => void;
  activeAdmin?: AdminUser | null;
  isAuthenticatedAdmin?: boolean;
  onLogoutAdmin?: () => void;
  activeCoordinator?: Coordinator | null;
  isAuthenticatedCoordinator?: boolean;
  onLogoutCoordinator?: () => void;
  viewerHeaderClass?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  onSelectRole,
  isDarkMode,
  onToggleDarkMode,
  activeTechId,
  onSelectTechId,
  technicians,
  onOpenCreateTaskModal,
  onOpenBroadcastModal,
  onOpenShareModal,
  onOpenMachineMaintenance,
  onOpenAdminCustomization,
  isStrictRole = false,
  isConnected,
  tasksCount,
  isAuthenticatedTech = false,
  onLockSession,
  activeAdmin = null,
  isAuthenticatedAdmin = false,
  onLogoutAdmin,
  activeCoordinator = null,
  isAuthenticatedCoordinator = false,
  onLogoutCoordinator,
  viewerHeaderClass
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const activeTech = technicians.find((t) => t.id === activeTechId);
  const isMaintAuthorized = isMachineMaintenanceAuthorizedUser(
    currentRole,
    activeTechId,
    activeTech?.name,
    activeTech?.username
  );
  const hasManagementTools =
    (currentRole === 'admin' && isAuthenticatedAdmin) ||
    (currentRole === 'coordinador' && isAuthenticatedCoordinator);

  const headerSurfaceClass =
    currentRole === 'visor' && viewerHeaderClass
      ? viewerHeaderClass
      : 'bg-white/90 dark:bg-zinc-900/90 border-slate-200 dark:border-zinc-800/80 shadow-xs';

  return (
    <header className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-200 ${headerSurfaceClass}`}>
      <div className="w-full max-w-[2560px] 2xl:max-w-none mx-auto px-2.5 sm:px-4 md:px-6 lg:px-8 2xl:px-10">
        
        {/* Main Header Bar */}
        <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
          
          {/* Logo and Brand */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden shrink-0 shadow-md border border-cyan-500/40 bg-slate-950 flex items-center justify-center">
              <img
                src={appLogo}
                alt="Logo Órdenes de Trabajo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-slate-900 dark:text-white text-xs sm:text-sm md:text-base tracking-tight leading-none truncate">
                Órdenes de Trabajo
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 hidden sm:block mt-0.5 truncate">
                TV Dashboard & Task Manager
              </p>
            </div>
          </div>

          {/* Center Role Selector (Desktop Only) */}
          {!isStrictRole ? (
            <div className="hidden md:flex items-center bg-slate-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-slate-200 dark:border-zinc-700/60 text-xs font-medium shrink-0">
              <button
                onClick={() => onSelectRole('admin')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  currentRole === 'admin'
                    ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Rol Administrador: Crear, editar y asignar tareas"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>

              <button
                onClick={() => onSelectRole('coordinador')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  currentRole === 'coordinador'
                    ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Rol Coordinador: Acceso privado para administrar tus propios técnicos y órdenes"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Coordinador</span>
              </button>

              <button
                onClick={() => onSelectRole('tecnico')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  currentRole === 'tecnico'
                    ? 'bg-white dark:bg-cyan-600 text-cyan-600 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Rol Técnico: Ver tareas asignadas y actualizar estatus"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Técnico</span>
              </button>

              <button
                onClick={() => onSelectRole('visor')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  currentRole === 'visor'
                    ? 'bg-white dark:bg-teal-600 text-teal-700 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Rol Solo Vista: Consultar órdenes de trabajo sin permisos de edición"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Solo Vista</span>
              </button>

              <button
                onClick={() => onSelectRole('tv')}
                className={`flex items-center gap-1 px-3 py-1 rounded-md transition-all text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                  currentRole === 'tv'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs font-bold'
                    : 'text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                }`}
                title="Modo TV Dashboard: Vista amplia solo lectura optimizada para TV"
              >
                <Tv className="w-3.5 h-3.5" />
                <span>Modo TV</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 whitespace-nowrap shrink-0">
              {currentRole === 'coordinador' && <UserCheck className="w-3.5 h-3.5 text-emerald-500" />}
              {currentRole === 'tecnico' && <Wrench className="w-3.5 h-3.5 text-cyan-500" />}
              {currentRole === 'tv' && <Tv className="w-3.5 h-3.5 text-amber-500" />}
              {currentRole === 'visor' && <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />}
              <span className="text-xs">
                {currentRole === 'visor'
                  ? 'Modo Solo Vista'
                  : currentRole === 'coordinador'
                  ? 'Modo Coordinador'
                  : `Modo ${currentRole}`}
              </span>
            </div>
          )}

          {/* Right Action Tools & Theme Toggle */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">

            {/* Quick Actions for Admin & Authenticated Coordinator */}
            {hasManagementTools && (
              <>
                {onOpenMachineMaintenance && (
                  <button
                    onClick={onOpenMachineMaintenance}
                    className="hidden lg:flex items-center gap-1 px-2.5 py-1 rounded-md bg-violet-50 dark:bg-violet-950/60 hover:bg-violet-100 dark:hover:bg-violet-900/80 text-violet-600 dark:text-violet-300 border border-violet-200 dark:border-violet-800/60 text-xs font-semibold transition-all active:scale-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                    title="Mantenimiento de Máquinas"
                  >
                    <Settings className="w-3.5 h-3.5 text-violet-500" />
                    <span>Máquinas</span>
                  </button>
                )}

                <button
                  onClick={onOpenShareModal}
                  className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-xs font-semibold transition-all active:scale-95 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                  title="Compartir Links de acceso"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Compartir</span>
                </button>

                {onOpenAdminCustomization && (
                  <button
                    onClick={onOpenAdminCustomization}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 text-xs font-semibold transition-all active:scale-95 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                    title="Personalizar visualización y temas"
                  >
                    <Palette className="w-3.5 h-3.5 text-indigo-500" />
                    <span className="hidden sm:inline">Personalizar</span>
                  </button>
                )}

                <button
                  onClick={onOpenCreateTaskModal}
                  className="flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                  title="Crear Nueva Orden de Trabajo"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Nueva</span>
                </button>
              </>
            )}

            {/* Authenticated Admin Badge + Logout OR Lock Notice */}
            {currentRole === 'admin' && (
              isAuthenticatedAdmin && activeAdmin ? (
                <div className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/50 py-0.5 px-2 rounded-lg border border-indigo-200 dark:border-indigo-800/60 text-xs shrink-0">
                  <div
                    className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                    style={{ backgroundColor: activeAdmin.avatarColor || '#4f46e5' }}
                  >
                    {(activeAdmin.name || 'A').substring(0, 2).toUpperCase()}
                  </div>
                  <span className="font-bold text-slate-800 dark:text-zinc-200 max-w-[85px] sm:max-w-[120px] truncate text-xs hidden sm:inline">
                    {activeAdmin.name}
                  </span>
                  {onLogoutAdmin && (
                    <button
                      onClick={onLogoutAdmin}
                      className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 p-0.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded transition-colors cursor-pointer"
                      title="Salir o cambiar de Administrador"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[11px] sm:text-xs text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-lg border border-indigo-200 dark:border-indigo-800/60 font-bold whitespace-nowrap shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>Acceso requerido</span>
                </div>
              )
            )}

            {/* Authenticated Coordinator Badge + Logout OR Lock Notice */}
            {currentRole === 'coordinador' && (
              isAuthenticatedCoordinator && activeCoordinator ? (
                <div className="flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/50 py-0.5 px-2 rounded-lg border border-emerald-200 dark:border-emerald-800/60 text-xs shrink-0">
                  <div
                    className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-xs"
                    style={{ backgroundColor: activeCoordinator.avatarColor || '#10b981' }}
                  >
                    {(activeCoordinator.name || 'C').substring(0, 2).toUpperCase()}
                  </div>
                  <span className="font-bold text-slate-800 dark:text-zinc-200 max-w-[85px] sm:max-w-[120px] truncate text-xs hidden sm:inline">
                    {activeCoordinator.name}
                  </span>
                  {onLogoutCoordinator && (
                    <button
                      onClick={onLogoutCoordinator}
                      className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 p-0.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded transition-colors cursor-pointer"
                      title="Cerrar sesión de coordinador"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[11px] sm:text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/60 font-bold whitespace-nowrap shrink-0">
                  <Lock className="w-3 h-3" />
                  <span>Acceso requerido</span>
                </div>
              )
            )}

            {/* Tech Status if role is tecnico (Direct typed authentication) */}
            {currentRole === 'tecnico' && (
              isAuthenticatedTech ? (
                <div className="flex items-center gap-1.5">
                  {isMaintAuthorized && onOpenMachineMaintenance && (
                    <button
                      onClick={onOpenMachineMaintenance}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] sm:text-xs font-black transition-all active:scale-95 shadow-xs ring-1 ring-violet-400"
                      title="Mantenimiento de Máquinas"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Máquinas</span>
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-950/60 py-0.5 px-2 rounded-lg border border-indigo-200 dark:border-indigo-800/60 text-xs">
                    <div
                      className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-xs overflow-hidden"
                      style={{ backgroundColor: activeTech?.avatarColor || '#6366f1' }}
                    >
                      {activeTech?.avatarUrl ? (
                        <img src={activeTech.avatarUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        (activeTech?.name || 'T').substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <span className="font-bold text-slate-800 dark:text-zinc-200 max-w-[85px] sm:max-w-[110px] truncate text-xs">
                      {technicians.find((t) => t.id === activeTechId)?.name || 'Técnico'}
                    </span>
                    {onLockSession && (
                      <button
                        onClick={onLockSession}
                        className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 p-0.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded transition-colors cursor-pointer"
                        title="Cerrar sesión del técnico"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-[11px] sm:text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800/60 font-bold">
                  <Lock className="w-3 h-3" />
                  <span>Acceso</span>
                </div>
              )
            )}

            {/* Read-Only Viewer indicator */}
            {currentRole === 'visor' && (
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 pr-1 whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5" />
                <span>Solo lectura</span>
              </div>
            )}

            {/* Dark Mode Toggle */}
            <button
              onClick={onToggleDarkMode}
              className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={isDarkMode ? "Cambiar a Modo Claro" : "Cambiar a Modo Oscuro"}
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            {/* Mobile Menu Trigger for Admin & Authenticated Coordinator */}
            {hasManagementTools && (
              <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Menú de Opciones"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

          </div>

        </div>

        {/* Mobile Role Switcher (Under Header Bar on Mobile) */}
        {!isStrictRole && (
          <div className="md:hidden py-1.5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-1">
            <div className="grid grid-cols-5 gap-1 w-full bg-slate-100 dark:bg-zinc-800/80 p-0.5 rounded-xl border border-slate-200 dark:border-zinc-700/60 text-[11px] font-semibold">
              <button
                onClick={() => onSelectRole('admin')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  currentRole === 'admin'
                    ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span>Admin</span>
              </button>
              <button
                onClick={() => onSelectRole('coordinador')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  currentRole === 'coordinador'
                    ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <UserCheck className="w-3 h-3 shrink-0" />
                <span>Coord.</span>
              </button>
              <button
                onClick={() => onSelectRole('tecnico')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  currentRole === 'tecnico'
                    ? 'bg-white dark:bg-cyan-600 text-cyan-600 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <Wrench className="w-3 h-3 shrink-0" />
                <span>Técnico</span>
              </button>
              <button
                onClick={() => onSelectRole('visor')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  currentRole === 'visor'
                    ? 'bg-white dark:bg-teal-600 text-teal-700 dark:text-white shadow-xs font-bold'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                <Eye className="w-3 h-3 shrink-0" />
                <span>Vista</span>
              </button>
              <button
                onClick={() => onSelectRole('tv')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  currentRole === 'tv'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs font-bold'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                <Tv className="w-3 h-3 shrink-0" />
                <span>TV</span>
              </button>
            </div>
          </div>
        )}

        {/* Mobile Accordion Menu for Admin / Coordinator Quick Actions */}
        {hasManagementTools && isMobileMenuOpen && (
          <div className="md:hidden py-2 px-1 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/90 dark:bg-zinc-900/90 space-y-1.5 animate-fadeIn">
            {onOpenMachineMaintenance && (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenMachineMaintenance();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-bold text-xs border border-violet-200 dark:border-violet-800/60"
              >
                <Settings className="w-4 h-4 text-violet-500" />
                <span>Mantenimiento de Máquinas</span>
              </button>
            )}

            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenShareModal();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-xs border border-indigo-200 dark:border-indigo-800/60"
            >
              <Share2 className="w-4 h-4 text-indigo-500" />
              <span>Compartir Enlaces de Roles</span>
            </button>

            {onOpenAdminCustomization && (
              <button
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenAdminCustomization();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 font-bold text-xs border border-slate-200 dark:border-zinc-700"
              >
                <Palette className="w-4 h-4 text-indigo-500" />
                <span>{currentRole === 'coordinador' ? 'Personalizar Vista de Coordinador' : 'Personalizar Vista del Administrador'}</span>
              </button>
            )}

            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                onOpenBroadcastModal();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold text-xs border border-amber-200 dark:border-amber-800/60"
            >
              <Megaphone className="w-4 h-4 text-amber-500" />
              <span>Enviar Anuncio a Pantallas TV</span>
            </button>
          </div>
        )}

      </div>
    </header>
  );
};



