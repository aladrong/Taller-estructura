import React, { useState, useRef } from 'react';
import { 
  X, 
  Palette, 
  Sparkles, 
  Check, 
  LayoutGrid, 
  Sliders, 
  Square,
  ShieldCheck,
  Upload,
  Image as ImageIcon,
  Trash2,
  Camera,
  Loader2,
  AlertCircle,
  Wand2
} from 'lucide-react';
import { 
  WALLPAPER_PRESETS, 
  WALLPAPER_CATEGORIES, 
  THEME_COLORS,
  AI_WORKSHOP_STYLE_PACKS,
  WallpaperTheme 
} from '../utils/wallpapers';
import { processBackgroundImageFile } from '../utils/imageUtils';

export interface AdminCustomizationSettings {
  themeColor: string;
  bgTheme: string;
  customBgUrl?: string;
  density: 'comfortable' | 'compact';
  gridColumns: 1 | 2 | 3 | 4;
  defaultView: 'table' | 'cards';
  showMetricsBar: boolean;
}

export const DEFAULT_ADMIN_SETTINGS: AdminCustomizationSettings = {
  themeColor: '#6366f1',
  bgTheme: 'clean-default',
  customBgUrl: '',
  density: 'comfortable',
  gridColumns: 3,
  defaultView: 'table',
  showMetricsBar: true
};

interface AdminCustomizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AdminCustomizationSettings;
  onSaveSettings: (settings: AdminCustomizationSettings) => void;
}

export const AdminCustomizationModal: React.FC<AdminCustomizationModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isUploadingCustomBg, setIsUploadingCustomBg] = useState<boolean>(false);
  const [customBgError, setCustomBgError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleUpdate = (patch: Partial<AdminCustomizationSettings>) => {
    const updated = { ...settings, ...patch };
    onSaveSettings(updated);
  };

  const handleResetDefaults = () => {
    onSaveSettings(DEFAULT_ADMIN_SETTINGS);
  };

  const handleCustomBgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingCustomBg(true);
    setCustomBgError('');
    try {
      const dataUrl = await processBackgroundImageFile(file);
      handleUpdate({
        customBgUrl: dataUrl,
        bgTheme: 'custom-photo'
      });
    } catch (err: any) {
      setCustomBgError(err?.message || 'Error al procesar la imagen seleccionada.');
    } finally {
      setIsUploadingCustomBg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveCustomBg = () => {
    handleUpdate({
      customBgUrl: '',
      bgTheme: 'clean-default'
    });
  };

  const filteredWallpapers = WALLPAPER_PRESETS.filter((p) => {
    if (selectedCategory === 'all') return true;
    return p.category === selectedCategory;
  });

  const handleApplyRandomAiPack = () => {
    const candidates = AI_WORKSHOP_STYLE_PACKS.filter((p) => p.bgThemeId !== settings.bgTheme);
    const pool = candidates.length > 0 ? candidates : AI_WORKSHOP_STYLE_PACKS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    handleUpdate({
      bgTheme: picked.bgThemeId,
      themeColor: picked.themeColor,
      customBgUrl: ''
    });
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-zinc-900 w-full max-w-2xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden animate-scaleUp"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-500/10 via-cyan-500/5 to-transparent shrink-0">
          <div className="flex items-center gap-3">
            <div 
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 transition-colors"
              style={{ backgroundColor: settings.themeColor || '#6366f1' }}
            >
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Panel de Apariencia
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Modo Admin
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                Personalizar Apariencia y Fondos
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          
          {/* SECTION 1: Accent Colors */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2">
              Color de Acento de la Aplicación
            </label>
            <div className="flex items-center gap-2.5 flex-wrap">
              {THEME_COLORS.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => handleUpdate({ themeColor: color.hex })}
                  className={`w-9 h-9 rounded-full transition-all cursor-pointer flex items-center justify-center text-white shadow-xs ${
                    settings.themeColor === color.hex ? 'ring-3 ring-offset-2 ring-indigo-500 scale-110 shadow-md' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.label}
                >
                  {settings.themeColor === color.hex && <Check className="w-4 h-4" />}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 2: Custom Photo Upload from Gallery / Camera */}
          <div className="p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-r from-indigo-50/60 via-purple-50/40 to-transparent dark:from-indigo-950/30 dark:via-purple-950/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-indigo-500" />
                  <span>Tu Foto Personalizada o de Galería</span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Sube cualquier imagen desde tu celular o computadora para usarla de fondo en la app.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCustomBgFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={isUploadingCustomBg}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isUploadingCustomBg ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Cargando...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Subir Imagen</span>
                    </>
                  )}
                </button>

                {settings.customBgUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCustomBg}
                    className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                    title="Quitar foto personalizada y volver al fondo estándar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {customBgError && (
              <div className="mt-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 animate-shake">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{customBgError}</span>
              </div>
            )}

            {/* Custom Photo Active Preview Thumbnail */}
            {settings.customBgUrl && (
              <div className="mt-3 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div 
                    className="w-12 h-10 rounded-lg bg-cover bg-center shrink-0 border border-slate-200 dark:border-zinc-700 shadow-2xs"
                    style={{ backgroundImage: `url("${settings.customBgUrl}")` }}
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5 truncate">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Foto personalizada activa</span>
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate block">
                      Aplicada como fondo de pantalla de tu panel
                    </span>
                  </div>
                </div>

                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shrink-0">
                  En uso
                </span>
              </div>
            )}
          </div>

          {/* SECTION 3: AI Style Packs & Curated Wallpapers */}
          <div className="p-4 rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900/5 via-cyan-500/5 to-indigo-500/5 dark:from-cyan-950/25 dark:via-zinc-900 dark:to-indigo-950/25 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <label className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                  <Wand2 className="w-4 h-4 text-cyan-500" />
                  <span>Personalización con IA: Pintura, Estructuras & Cabezales</span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Combina automáticamente color de acento y fondo de cabinas de pintura, chasis de autos o cabezales.
                </p>
              </div>
              <button
                type="button"
                onClick={handleApplyRandomAiPack}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-700 hover:to-indigo-700 text-white font-bold text-xs shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shrink-0 self-start sm:self-auto"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Combinar con IA</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {AI_WORKSHOP_STYLE_PACKS.map((pack) => {
                const isPackActive =
                  !settings.customBgUrl &&
                  settings.bgTheme === pack.bgThemeId &&
                  settings.themeColor === pack.themeColor;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() =>
                      handleUpdate({
                        bgTheme: pack.bgThemeId,
                        themeColor: pack.themeColor,
                        customBgUrl: ''
                      })
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                      isPackActive
                        ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/40 ring-2 ring-cyan-400/40'
                        : 'border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 hover:border-cyan-400/50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-8 rounded-lg shrink-0 shadow-xs"
                      style={{ backgroundColor: pack.themeColor }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-black text-slate-900 dark:text-white truncate">
                        {pack.label}
                      </span>
                      <span className="block text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                        {pack.subtitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                Fondos de Pintura, Estructuras, Cabezales, IA & Naturaleza
              </label>
              {(settings.bgTheme !== 'clean-default' || settings.customBgUrl) && (
                <button
                  type="button"
                  onClick={() => handleUpdate({ bgTheme: 'clean-default', customBgUrl: '' })}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                >
                  Restablecer Fondo Neutro
                </button>
              )}
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
              {WALLPAPER_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                    selectedCategory === cat.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-2">
              {/* Default Neutral Theme Card */}
              <button
                type="button"
                onClick={() => handleUpdate({ bgTheme: 'clean-default', customBgUrl: '' })}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                  settings.bgTheme === 'clean-default' && !settings.customBgUrl
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-400'
                    : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 hover:border-slate-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-zinc-800 flex items-center justify-center font-bold text-xs shrink-0 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
                  <Square className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Estándar Neutro</span>
                    {settings.bgTheme === 'clean-default' && !settings.customBgUrl && (
                      <Check className="w-3.5 h-3.5 text-indigo-500" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    Fondo limpio clásico sin imágenes
                  </p>
                </div>
              </button>

              {/* Preset Photographic & Textured Wallpapers */}
              {filteredWallpapers.map((theme) => {
                const isSelected = settings.bgTheme === theme.id && !settings.customBgUrl;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => handleUpdate({ bgTheme: theme.id, customBgUrl: '' })}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 relative group overflow-hidden ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-400'
                        : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-800/60 hover:border-slate-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    {/* Visual Thumbnail */}
                    <div 
                      className="w-12 h-12 rounded-xl border border-slate-300 dark:border-zinc-700 flex items-center justify-center font-bold text-xs shrink-0 shadow-inner bg-cover bg-center overflow-hidden relative"
                      style={theme.imageUrl ? { backgroundImage: `url("${theme.imageUrl}")` } : theme.cssStyle}
                    >
                      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/10 transition-colors" />
                      <Sparkles className="w-4 h-4 text-white opacity-80 relative z-10 drop-shadow" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span className="truncate">{theme.name}</span>
                        {theme.isAiGenerated && (
                          <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 text-[9px] font-black shrink-0">
                            IA
                          </span>
                        )}
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-500 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                        {theme.desc}
                      </p>
                      <span className="inline-block mt-1 text-[9px] font-bold text-slate-400 dark:text-zinc-500">
                        {theme.categoryLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SECTION 4: Grid Columns for Cards View */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-500" />
              <span>Distribución de Tarjetas en Pantalla</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { cols: 1 as const, label: '1 Columna', desc: 'Enfoque grande' },
                { cols: 2 as const, label: '2 Columnas', desc: 'Laptops / Tablets' },
                { cols: 3 as const, label: '3 Columnas', desc: 'Recomendado' },
                { cols: 4 as const, label: '4 Columnas', desc: 'Pantalla Ancha' }
              ].map((item) => (
                <button
                  key={item.cols}
                  type="button"
                  onClick={() => handleUpdate({ gridColumns: item.cols })}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    settings.gridColumns === item.cols
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 ring-2 ring-indigo-400 font-black'
                      : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 font-semibold'
                  }`}
                >
                  <span className="block text-xs">{item.label}</span>
                  <span className="block text-[10px] text-slate-400 dark:text-zinc-500 font-normal">{item.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* SECTION 5: Display Density */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-indigo-500" />
              <span>Densidad de la Interfaz</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleUpdate({ density: 'comfortable' })}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  settings.density === 'comfortable'
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-400'
                    : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Cómodo (Estándar)</span>
                  {settings.density === 'comfortable' && <Check className="w-4 h-4 text-indigo-500" />}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  Espaciado holgado con tarjetas amplias
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleUpdate({ density: 'compact' })}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  settings.density === 'compact'
                    ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-400'
                    : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Compacto</span>
                  {settings.density === 'compact' && <Check className="w-4 h-4 text-indigo-500" />}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  Optimizado para ver mayor cantidad de datos en pantalla
                </p>
              </button>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-zinc-900/60 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
          >
            Restablecer Valores
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
          >
            Listo y Guardar
          </button>
        </div>

      </div>
    </div>
  );
};
