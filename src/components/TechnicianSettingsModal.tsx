import React, { useState, useEffect } from 'react';
import { Technician, resolveTechnicianName } from '../types';
import {
  X,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Palette,
  Sparkles,
  Camera,
  Check,
  ShieldCheck,
  Image as ImageIcon,
  Zap,
  Wrench,
  Car,
  Laptop,
  CheckCircle2,
  Trash2,
  Upload,
  Loader2,
  AlertCircle,
  Square,
  Truck,
  Wand2
} from 'lucide-react';
import { processAvatarImageFile, processBackgroundImageFile } from '../utils/imageUtils';
import { 
  WALLPAPER_PRESETS, 
  WALLPAPER_CATEGORIES, 
  THEME_COLORS as APP_THEME_COLORS,
  AI_WORKSHOP_STYLE_PACKS,
  getWallpaperStyle 
} from '../utils/wallpapers';

interface TechnicianSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  technician: Technician;
  onSave: (updatedTech: Partial<Technician>) => Promise<void> | void;
}

// Preset AI & Motorsport Avatar Icons / Images
export const PRESET_AVATARS = [
  { id: 'painter', label: 'Pintura Auto', icon: Palette, bg: '#ec4899', emoji: '🎨' },
  { id: 'structure', label: 'Estructuras Auto', icon: Wrench, bg: '#0ea5e9', emoji: '🏗️' },
  { id: 'truck', label: 'Cabezales Flota', icon: Truck, bg: '#dc2626', emoji: '🚛' },
  { id: 'electric', label: 'Eléctrico Pro', icon: Zap, bg: '#06b6d4', emoji: '⚡' },
  { id: 'racing', label: 'Mecánico Racing', icon: Car, bg: '#ef4444', emoji: '🏎️' },
  { id: 'diagnostic', label: 'Diagnóstico Tech', icon: Laptop, bg: '#8b5cf6', emoji: '💻' },
  { id: 'master', label: 'Maestro Taller', icon: Wrench, bg: '#10b981', emoji: '🛠️' },
  { id: 'cyber', label: 'Técnico IA', icon: Sparkles, bg: '#6366f1', emoji: '🤖' },
  { id: 'power', label: 'Potencia Diésel', icon: Zap, bg: '#f59e0b', emoji: '🔋' },
];

// App Accent Colors
export const THEME_COLORS = [
  { id: 'cyan', label: 'Cian Neón', hex: '#06b6d4', class: 'from-cyan-500 to-blue-600', ring: 'ring-cyan-400' },
  { id: 'blue', label: 'Azul Racing', hex: '#2563eb', class: 'from-blue-600 to-indigo-700', ring: 'ring-blue-400' },
  { id: 'emerald', label: 'Verde Esmeralda', hex: '#10b981', class: 'from-emerald-500 to-teal-600', ring: 'ring-emerald-400' },
  { id: 'violet', label: 'Violeta Neón', hex: '#8b5cf6', class: 'from-violet-600 to-purple-700', ring: 'ring-violet-400' },
  { id: 'rose', label: 'Rojo Turbo', hex: '#ef4444', class: 'from-red-600 to-rose-700', ring: 'ring-red-400' },
  { id: 'amber', label: 'Ámbar Fuego', hex: '#f59e0b', class: 'from-amber-500 to-orange-600', ring: 'ring-amber-400' },
  { id: 'fuchsia', label: 'Rosa Fucsia', hex: '#ec4899', class: 'from-pink-500 to-rose-600', ring: 'ring-pink-400' },
  { id: 'teal', label: 'Turquesa Marino', hex: '#14b8a6', class: 'from-teal-500 to-cyan-600', ring: 'ring-teal-400' },
];

// Re-export full curated scenic, AI and workshop wallpapers
export const BG_THEMES = WALLPAPER_PRESETS;

export const TechnicianSettingsModal: React.FC<TechnicianSettingsModalProps> = ({
  isOpen,
  onClose,
  technician,
  onSave
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'colors' | 'wallpapers'>('profile');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarColor, setAvatarColor] = useState('#3b82f6');
  const [themeColor, setThemeColor] = useState('#06b6d4');
  const [bgTheme, setBgTheme] = useState('garage-neon');
  const [customBgUrl, setCustomBgUrl] = useState('');
  const [selectedBgCategory, setSelectedBgCategory] = useState<string>('all');
  const [isUploadingBg, setIsUploadingBg] = useState(false);
  const [bgUploadError, setBgUploadError] = useState('');
  const bgFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  const techRealName = resolveTechnicianName(technician, technician.id);

  useEffect(() => {
    if (isOpen && technician) {
      setUsername(technician.username || (techRealName ? techRealName.split(' ')[0].toLowerCase() : 'tecnico'));
      setPassword(technician.password || technician.pin || '1234');
      setAvatarUrl(technician.avatarUrl || '');
      setAvatarColor(technician.avatarColor || '#3b82f6');
      setThemeColor(technician.themeColor || '#06b6d4');
      setBgTheme(technician.bgTheme || 'garage-neon');

      let cachedCustomBg = '';
      try {
        const themeRaw = localStorage.getItem(`tech_theme_${technician.id}`);
        if (themeRaw) {
          const parsed = JSON.parse(themeRaw);
          cachedCustomBg = parsed.customBgUrl || '';
        }
      } catch (e) {}

      setCustomBgUrl(technician.customBgUrl || cachedCustomBg || '');
      setSavedSuccess(false);
      setImageError('');
      setBgUploadError('');
    }
  }, [isOpen, technician, techRealName]);

  if (!isOpen) return null;

  const handleBgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingBg(true);
    setBgUploadError('');
    try {
      const compressed = await processBackgroundImageFile(file);
      setCustomBgUrl(compressed);
      setBgTheme('custom-photo');
    } catch (err: any) {
      setBgUploadError(err?.message || 'Error al procesar la imagen seleccionada.');
    } finally {
      setIsUploadingBg(false);
      if (bgFileInputRef.current) bgFileInputRef.current.value = '';
    }
  };

  const handleRemoveCustomBg = () => {
    setCustomBgUrl('');
    setBgTheme('garage-neon');
  };

  const handleApplyRandomAiPack = () => {
    const candidates = AI_WORKSHOP_STYLE_PACKS.filter((p) => p.bgThemeId !== bgTheme);
    const pool = candidates.length > 0 ? candidates : AI_WORKSHOP_STYLE_PACKS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setCustomBgUrl('');
    setBgTheme(picked.bgThemeId);
    setThemeColor(picked.themeColor);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    setImageError('');
    try {
      const compressedDataUrl = await processAvatarImageFile(file);
      setAvatarUrl(compressedDataUrl);
    } catch (err: any) {
      console.error('Error processing avatar image:', err);
      setImageError(err.message || 'Error al procesar la imagen seleccionada.');
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDirectRemovePhoto = async () => {
    setAvatarUrl('');
    setImageError('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    try {
      setIsSaving(true);
      await onSave({
        id: technician.id,
        name: techRealName,
        avatarUrl: '',
        removeAvatar: true
      });
      try {
        const themeRaw = localStorage.getItem(`tech_theme_${technician.id}`);
        if (themeRaw) {
          const parsed = JSON.parse(themeRaw);
          delete parsed.avatarUrl;
          localStorage.setItem(`tech_theme_${technician.id}`, JSON.stringify(parsed));
        }
      } catch {}
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
      }, 1200);
    } catch (err) {
      console.error('Error al quitar foto:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const cleanUser = username.trim().toLowerCase();
      const cleanPass = password.trim();
      const isRemoving = !avatarUrl || !avatarUrl.trim();

      const updatedData: Partial<Technician> = {
        id: technician.id,
        name: techRealName, // Strictly preserve technician's real name (e.g. Cristian Urrutia, Alejandra Rivera, etc.)
        role: technician.role,
        specialty: technician.specialty,
        phone: technician.phone,
        username: cleanUser || technician.username,
        password: cleanPass || technician.password,
        pin: cleanPass || technician.pin,
        avatarUrl: isRemoving ? '' : avatarUrl.trim(),
        removeAvatar: isRemoving,
        avatarColor,
        themeColor,
        bgTheme,
        customBgUrl: customBgUrl.trim()
      };

      // Cache theme settings in localStorage for instant retrieval across browser reloads
      try {
        if (isRemoving) {
          const themeRaw = localStorage.getItem(`tech_theme_${technician.id}`);
          if (themeRaw) {
            const parsed = JSON.parse(themeRaw);
            delete parsed.avatarUrl;
            parsed.customBgUrl = customBgUrl.trim();
            parsed.bgTheme = bgTheme;
            parsed.themeColor = themeColor;
            localStorage.setItem(`tech_theme_${technician.id}`, JSON.stringify(parsed));
          }
        } else {
          localStorage.setItem(`tech_theme_${technician.id}`, JSON.stringify({
            themeColor,
            bgTheme,
            customBgUrl: customBgUrl.trim(),
            avatarUrl: avatarUrl.trim(),
            avatarColor
          }));
        }
      } catch (err) {}

      await onSave(updatedData);
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 900);
    } catch (err) {
      console.error('Error saving technician settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn cursor-pointer overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl max-w-lg w-full p-5 sm:p-7 shadow-2xl relative my-auto max-h-[92vh] flex flex-col cursor-default overflow-hidden animate-slideIn"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-md shrink-0"
              style={{ backgroundColor: avatarColor }}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover rounded-2xl" />
              ) : (
                techRealName.substring(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  Panel de Personalización
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Privado
                </span>
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
                Mi Perfil y Ajustes
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {techRealName} • {technician.specialty}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-zinc-800/80 rounded-2xl my-4 text-xs font-bold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Usuario y Clave</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('colors')}
            className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'colors'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Foto y Colores</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('wallpapers')}
            className={`flex-1 py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'wallpapers'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Fondos IA</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto pr-1 space-y-4 flex-1">
          {/* TAB 1: User & Password */}
          {activeTab === 'profile' && (
            <div className="space-y-4 animate-fadeIn">
              <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/60 dark:border-indigo-800/40 rounded-2xl text-xs text-indigo-800 dark:text-indigo-300">
                <p className="leading-relaxed">
                  Solo tú puedes ver y modificar tus credenciales. No uses datos compartidos con otros técnicos.
                </p>
              </div>

              {/* Username Field */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Nombre de Usuario</span>
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  placeholder="Ej: kevin.g, kevin24..."
                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl py-3 px-3.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 transition-all font-mono"
                />
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 block">
                  Se utiliza para iniciar sesión en tu panel técnico.
                </span>
              </div>

              {/* Password Field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                    <span>Contraseña / PIN Privado</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {showPassword ? (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Ocultar</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>Ver clave</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl py-3 px-3.5 text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 transition-all tracking-wider"
                />
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 block">
                  Puedes escribir un PIN numérico o una contraseña segura.
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: Photo & Colors */}
          {activeTab === 'colors' && (
            <div className="space-y-4 animate-fadeIn">
              {/* Avatar Live Preview */}
              <div className="flex items-center gap-4 p-3.5 bg-slate-50 dark:bg-zinc-800/60 rounded-2xl border border-slate-200 dark:border-zinc-700/60">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-black text-2xl shadow-inner shrink-0 ring-4 ring-white dark:ring-zinc-900 overflow-hidden"
                  style={{ backgroundColor: avatarColor }}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    technician.name.substring(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Vista Previa de tu Avatar
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Este icono aparecerá en tus tareas asignadas y en tu perfil activo.
                  </p>
                </div>
              </div>

              {/* Preset Avatar Icons */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2">
                  Elegir Estilo de Avatar
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_AVATARS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setAvatarColor(preset.bg);
                        setAvatarUrl('');
                      }}
                      className="flex flex-col items-center justify-center p-2 rounded-xl bg-slate-100 dark:bg-zinc-800/80 hover:bg-slate-200 dark:hover:bg-zinc-700 transition-all cursor-pointer border border-slate-200 dark:border-zinc-700 active:scale-95 group"
                    >
                      <span className="text-xl mb-1">{preset.emoji}</span>
                      <span className="text-[10px] font-bold text-slate-700 dark:text-zinc-300 truncate w-full text-center">
                        {preset.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Photo Upload: Camera or Gallery */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Foto de Perfil (Cámara o Galería del Celular)</span>
                </label>
                
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />

                <div className="flex flex-col sm:flex-row items-center gap-2">
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>
                      {isProcessingImage 
                        ? 'Procesando foto...' 
                        : avatarUrl 
                        ? 'Tomar otra foto o cambiar de galería' 
                        : 'Tomar foto con cámara o elegir de galería'}
                    </span>
                  </button>

                  {(avatarUrl || technician.avatarUrl) && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleDirectRemovePhoto}
                      className="w-full sm:w-auto py-3 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 font-bold text-xs transition-all active:scale-95 cursor-pointer shrink-0 flex items-center justify-center gap-1.5 disabled:opacity-50"
                      title="Quitar foto de perfil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Quitar Foto</span>
                    </button>
                  )}
                </div>

                {imageError && (
                  <p className="text-xs text-rose-500 font-medium mt-1.5">{imageError}</p>
                )}

                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                  Toca el botón para tomar una foto de tu cara con la cámara o elegir una imagen desde las fotos de tu teléfono. Se ajustará directamente a tu avatar.
                </p>
              </div>

              {/* Avatar Color Picker */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2">
                  Color del Círculo de Identidad
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {THEME_COLORS.map((color) => (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => setAvatarColor(color.hex)}
                      className={`w-8 h-8 rounded-full transition-all cursor-pointer flex items-center justify-center text-white shadow-xs ${
                        avatarColor === color.hex ? 'ring-3 ring-offset-2 ring-indigo-500 scale-110' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: color.hex }}
                    >
                      {avatarColor === color.hex && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* App Accent Color */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-2">
                  Color de Acento de la App
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {THEME_COLORS.map((color) => (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => setThemeColor(color.hex)}
                      className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        themeColor === color.hex
                          ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 ring-2 ring-indigo-500/30'
                          : 'border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: color.hex }} />
                      <span className="truncate text-[11px]">{color.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Wallpapers / Fondos de Naturaleza, Taller, IA & Fotos */}
          {activeTab === 'wallpapers' && (
            <div className="space-y-4 animate-fadeIn">
              
              {/* SECTION: Custom Photo Upload from Gallery or Camera */}
              <div className="p-3.5 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-r from-indigo-50/60 via-purple-50/40 to-transparent dark:from-indigo-950/30 dark:via-purple-950/20">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <label className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-indigo-500" />
                      <span>Tu Foto de Galería o Cámara</span>
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Pon una foto tuya, de tu coche, taller o naturaleza como fondo de pantalla.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={bgFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleBgFileChange}
                      className="hidden"
                    />

                    <button
                      type="button"
                      disabled={isUploadingBg}
                      onClick={() => bgFileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold text-xs shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingBg ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Cargando...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Subir Foto</span>
                        </>
                      )}
                    </button>

                    {customBgUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveCustomBg}
                        className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
                        title="Quitar foto personalizada"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {bgUploadError && (
                  <div className="mt-2.5 p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1.5 animate-shake">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{bgUploadError}</span>
                  </div>
                )}

                {/* Custom Photo Active Preview */}
                {customBgUrl && (
                  <div className="mt-2.5 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div 
                        className="w-11 h-9 rounded-lg bg-cover bg-center shrink-0 border border-slate-200 dark:border-zinc-700 shadow-2xs"
                        style={{ backgroundImage: `url("${customBgUrl}")` }}
                      />
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1 truncate">
                          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>Foto personalizada activa</span>
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate block">
                          Aplicada al fondo de tu panel
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 shrink-0">
                      En uso
                    </span>
                  </div>
                )}
              </div>

              {/* SECTION: AI Style Packs (Paint, Auto Structures & Semi-Trucks) */}
              <div className="p-3.5 rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-50/70 via-slate-50/60 to-indigo-50/70 dark:from-cyan-950/25 dark:via-zinc-900 dark:to-indigo-950/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-100 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-cyan-500" />
                      <span>Estilos IA: Pintura, Estructuras & Cabezales</span>
                    </label>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Aplica color y fondo de cabina de pintura, chasis de auto o cabezal con un toque.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyRandomAiPack}
                    className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-700 hover:to-indigo-700 text-white font-bold text-[11px] shadow-xs flex items-center gap-1 transition-all active:scale-95 cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Combinar IA</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {AI_WORKSHOP_STYLE_PACKS.map((pack) => {
                    const isPackActive =
                      !customBgUrl &&
                      bgTheme === pack.bgThemeId &&
                      themeColor === pack.themeColor;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => {
                          setCustomBgUrl('');
                          setBgTheme(pack.bgThemeId);
                          setThemeColor(pack.themeColor);
                        }}
                        className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                          isPackActive
                            ? 'border-cyan-500 bg-cyan-50/80 dark:bg-cyan-950/40 ring-2 ring-cyan-400/40'
                            : 'border-slate-200 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70 hover:border-cyan-400/50'
                        }`}
                      >
                        <span
                          className="w-3 h-7 rounded-md shrink-0 shadow-xs"
                          style={{ backgroundColor: pack.themeColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-[11px] font-black text-slate-900 dark:text-white truncate">
                            {pack.label}
                          </span>
                          <span className="block text-[9px] text-slate-500 dark:text-zinc-400 truncate">
                            {pack.subtitle}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SECTION: Preset Curated Wallpapers */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-300">
                    Fondos IA: Pintura, Estructuras, Cabezales & Naturaleza
                  </label>
                  {customBgUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveCustomBg}
                      className="text-xs text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                    >
                      Elegir Prediseñado
                    </button>
                  )}
                </div>

                {/* Categories */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 scrollbar-none">
                  {WALLPAPER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedBgCategory(cat.id)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                        selectedBgCategory === cat.id
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Preset List */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                  {WALLPAPER_PRESETS.filter((p) => {
                    if (selectedBgCategory === 'all') return true;
                    return p.category === selectedBgCategory;
                  }).map((theme) => {
                    const isSelected = bgTheme === theme.id && !customBgUrl;
                    return (
                      <div
                        key={theme.id}
                        onClick={() => {
                          setCustomBgUrl('');
                          setBgTheme(theme.id);
                        }}
                        className={`p-2.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-2.5 group overflow-hidden ${
                          isSelected
                            ? 'border-indigo-500 shadow-md ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Visual Thumbnail */}
                          <div
                            className="w-11 h-11 rounded-xl shrink-0 border border-slate-300 dark:border-zinc-700 shadow-inner flex items-center justify-center text-xs font-black bg-cover bg-center overflow-hidden relative"
                            style={theme.imageUrl ? { backgroundImage: `url("${theme.imageUrl}")` } : theme.cssStyle}
                          >
                            <div className="absolute inset-0 bg-black/25 group-hover:bg-black/10 transition-colors" />
                            <Sparkles className="w-4 h-4 text-white opacity-80 relative z-10 drop-shadow" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <h4 className="font-bold text-xs text-slate-900 dark:text-white leading-tight truncate">
                                {theme.name}
                              </h4>
                              {theme.isAiGenerated && (
                                <span className="px-1 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 text-[8px] font-black shrink-0">
                                  IA
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                              {theme.desc}
                            </p>
                            <span className="inline-block mt-0.5 text-[9px] font-bold text-slate-400 dark:text-zinc-500">
                              {theme.categoryLabel}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {isSelected ? (
                            <div className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                              <Check className="w-3 h-3" />
                            </div>
                          ) : (
                            <div className="w-5 h-5 rounded-full border border-slate-300 dark:border-zinc-700" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

            </div>
          )}

          {/* Submit Action Buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 text-xs font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-700 hover:to-cyan-700 text-white text-xs font-bold shadow-lg shadow-indigo-500/25 transition-all active:scale-95 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {savedSuccess ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>¡Cambios Guardados!</span>
                </>
              ) : isSaving ? (
                <span>Guardando...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Guardar Mi Perfil</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
