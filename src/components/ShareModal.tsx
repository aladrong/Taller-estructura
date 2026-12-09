import React, { useState, useEffect } from 'react';
import { UserRole } from '../types';
import { Share2, Copy, Check, Tv, Wrench, ShieldCheck, ExternalLink, QrCode, Info, X, Eye, UserCheck } from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPreviewRole?: (role: UserRole) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ isOpen, onClose, onPreviewRole }) => {
  const [copiedRole, setCopiedRole] = useState<string | null>(null);
  const isDevPreview =
    typeof window !== 'undefined' && window.location.origin.includes('ais-dev-');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Converts private development URLs (ais-dev-*) to public shared preview URLs (ais-pre-*)
  // Always uses root path "/" so links work reliably across all browsers, phones and Smart TVs.
  const getPublicBaseUrl = () => {
    if (typeof window === 'undefined') return '';
    let origin = window.location.origin;
    if (origin.includes('ais-dev-')) {
      origin = origin.replace('ais-dev-', 'ais-pre-');
    }
    return `${origin}/`;
  };

  const baseUrl = getPublicBaseUrl();

  const links: Array<{
    role: UserRole;
    title: string;
    description: string;
    url: string;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
    textColor: string;
    badge: string;
  }> = [
    {
      role: 'visor',
      title: 'Solo Visualización (Consulta)',
      description: 'Permite consultar órdenes completadas, en proceso, pendientes o pausadas sin poder editar ni escribir nada.',
      url: `${baseUrl}?role=visor&strict=true`,
      icon: Eye,
      color: 'from-teal-500 to-emerald-600',
      textColor: 'text-teal-600 dark:text-teal-400',
      badge: 'Solo Lectura'
    },
    {
      role: 'tv',
      title: 'Pantalla TV / Dashboard',
      description: 'Vista limpia full-screen para Smart TV o monitores. Sin botones de administración.',
      url: `${baseUrl}?role=tv&strict=true`,
      icon: Tv,
      color: 'from-amber-500 to-orange-600',
      textColor: 'text-amber-500 dark:text-amber-400',
      badge: 'Solo Lectura TV'
    },
    {
      role: 'tecnico',
      title: 'Panel para Técnicos',
      description: 'Permite a los técnicos ver sus tareas asignadas y cambiar estatus. Esconde opciones de Admin.',
      url: `${baseUrl}?role=tecnico&strict=true`,
      icon: Wrench,
      color: 'from-cyan-500 to-blue-600',
      textColor: 'text-cyan-500 dark:text-cyan-400',
      badge: 'Vista Técnico'
    },
    {
      role: 'coordinador',
      title: 'Panel de Coordinador',
      description: 'Ventana de acceso privado para coordinadores. Cada coordinador entra con su número de teléfono y administra únicamente sus propios técnicos y órdenes.',
      url: `${baseUrl}?role=coordinador&strict=true`,
      icon: UserCheck,
      color: 'from-emerald-500 to-teal-600',
      textColor: 'text-emerald-600 dark:text-emerald-400',
      badge: 'Por Teléfono'
    },
    {
      role: 'admin',
      title: 'Panel Administrador',
      description: 'Acceso exclusivo de Donato y Juan. Cada administrador entra fácilmente ingresando su número de teléfono.',
      url: `${baseUrl}?role=admin`,
      icon: ShieldCheck,
      color: 'from-indigo-600 to-purple-600',
      textColor: 'text-indigo-500 dark:text-indigo-400',
      badge: 'Por Teléfono'
    }
  ];

  const handleCopy = (url: string, role: string) => {
    navigator.clipboard.writeText(url);
    setCopiedRole(role);
    setTimeout(() => setCopiedRole(null), 2500);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl relative my-auto max-h-[90vh] flex flex-col cursor-default overflow-hidden"
      >
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-200 dark:border-indigo-800/50">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Enlaces Directos por Rol
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Copia y comparte el enlace según la persona o dispositivo que vaya a usar la app.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
            title="Cerrar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
          
          {/* Links List */}
          <div className="space-y-3">
            {links.map((link) => {
              const Icon = link.icon;
              const isCopied = copiedRole === link.role;

              return (
                <div
                  key={link.role}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-lg bg-gradient-to-r ${link.color} text-white shadow-xs`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {link.title}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                        {link.badge}
                      </span>
                    </div>

                    {isDevPreview && onPreviewRole ? (
                      <button
                        type="button"
                        onClick={() => onPreviewRole(link.role)}
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                      >
                        <span>Probar aquí</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    ) : (
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <span>Probar</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2.5 leading-relaxed">
                    {link.description}
                  </p>

                  {/* URL Input + Copy button */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={link.url}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-zinc-300 font-mono focus:outline-hidden"
                    />
                    <button
                      onClick={() => handleCopy(link.url, link.role)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 shadow-xs cursor-pointer ${
                        isCopied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Info Box */}
          <div className="space-y-2 pt-1">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 text-blue-900 dark:text-blue-300 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">URLs Públicas Listas para Compartir:</span><br/>
                Los enlaces usan la <span className="font-bold underline">URL pública (<code className="bg-blue-100 dark:bg-blue-900/80 px-1 py-0.5 rounded font-mono text-[11px]">ais-pre-</code>)</span> para abrir en cualquier celular, computadora o Smart TV. Si acabas de hacer cambios nuevos, recuerda actualizar/volver a compartir la app en AI Studio para que el enlace público cargue la versión más reciente.
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
              <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">Modo Estricto Activado:</span> Al abrir los links de Solo Visualización, TV, Coordinador y Técnico, la interfaz ocultará los botones de cambio de rol para evitar accesos no autorizados.
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer"
          >
            Cerrar
          </button>
        </div>

      </div>
    </div>
  );
};


