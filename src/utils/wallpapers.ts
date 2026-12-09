import React from 'react';
import cabinaPinturaAutoImg from '../assets/images/cabina_pintura_auto_1796758715897.jpg';
import pinturaCabezalCustomImg from '../assets/images/pintura_cabezal_custom_1796758715819.jpg';
import estructuraChasisAutoImg from '../assets/images/estructura_chasis_auto_1796758716028.jpg';
import estructuraCarroceriaSoldaduraImg from '../assets/images/estructura_carroceria_soldadura_1796758716787.jpg';
import estructuraCabezalChasisImg from '../assets/images/estructura_cabezal_chasis_1796758716269.jpg';
import acabadoPinturaMetalizadaImg from '../assets/images/acabado_pintura_metalizada_1796758717135.jpg';

export type WallpaperCategory =
  | 'pintura'
  | 'estructuras'
  | 'cabezales'
  | 'taller'
  | 'ia'
  | 'textura'
  | 'naturaleza';

export interface WallpaperTheme {
  id: string;
  name: string;
  category: WallpaperCategory;
  categoryLabel: string;
  desc: string;
  imageUrl?: string;
  isAiGenerated?: boolean;
  recommendedAccentHex?: string;
  previewClass?: string;
  cssStyle?: React.CSSProperties;
}

export interface AiStylePack {
  id: string;
  label: string;
  subtitle: string;
  bgThemeId: string;
  themeColor: string;
}

export const AI_WORKSHOP_STYLE_PACKS: AiStylePack[] = [
  {
    id: 'pack-cabina-pintura',
    label: 'Cabina Pintura Azul',
    subtitle: 'Pintura automotriz + Cobalto',
    bgThemeId: 'cabina-pintura-auto',
    themeColor: '#3b82f6'
  },
  {
    id: 'pack-cabezal-custom',
    label: 'Cabezal Custom Rojo',
    subtitle: 'Pintura aerográfica + Escarlata',
    bgThemeId: 'pintura-cabezal-custom',
    themeColor: '#ef4444'
  },
  {
    id: 'pack-chasis-laser',
    label: 'Chasis & Banco Láser',
    subtitle: 'Estructura auto + Neón',
    bgThemeId: 'estructura-chasis-auto',
    themeColor: '#06b6d4'
  },
  {
    id: 'pack-soldadura-tig',
    label: 'Estructura & Soldadura',
    subtitle: 'Carrocería TIG + Ámbar',
    bgThemeId: 'estructura-carroceria-soldadura',
    themeColor: '#f59e0b'
  },
  {
    id: 'pack-cabezal-chasis',
    label: 'Estructura Cabezal',
    subtitle: 'Chasis pesado + Esmeralda',
    bgThemeId: 'estructura-cabezal-chasis',
    themeColor: '#10b981'
  },
  {
    id: 'pack-perla-zafiro',
    label: 'Perla Metalizada IA',
    subtitle: 'Acabado automotriz + Índigo',
    bgThemeId: 'acabado-pintura-metalizada',
    themeColor: '#6366f1'
  }
];

export const THEME_COLORS = [
  { id: 'indigo', label: 'Índigo Élite', hex: '#6366f1', class: 'from-indigo-600 to-indigo-800', ring: 'ring-indigo-500' },
  { id: 'blue', label: 'Azul Zafiro Pro', hex: '#3b82f6', class: 'from-blue-600 to-blue-800', ring: 'ring-blue-500' },
  { id: 'cyan', label: 'Turquesa Neón', hex: '#06b6d4', class: 'from-cyan-500 to-blue-600', ring: 'ring-cyan-400' },
  { id: 'emerald', label: 'Esmeralda Racing', hex: '#10b981', class: 'from-emerald-600 to-teal-800', ring: 'ring-emerald-500' },
  { id: 'amber', label: 'Ámbar Deportivo', hex: '#f59e0b', class: 'from-amber-500 to-orange-600', ring: 'ring-amber-500' },
  { id: 'orange', label: 'Naranja Volcánico', hex: '#f97316', class: 'from-orange-500 to-red-600', ring: 'ring-orange-500' },
  { id: 'rose', label: 'Rojo Escarlata', hex: '#ef4444', class: 'from-rose-600 to-red-800', ring: 'ring-rose-500' },
  { id: 'purple', label: 'Violeta Cyber', hex: '#8b5cf6', class: 'from-purple-600 to-indigo-800', ring: 'ring-purple-500' },
  { id: 'fuchsia', label: 'Magenta Neón', hex: '#d946ef', class: 'from-fuchsia-600 to-pink-700', ring: 'ring-fuchsia-500' },
];

export const WALLPAPER_CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'pintura', label: '🎨 Pintura Automotriz' },
  { id: 'estructuras', label: '🏗️ Estructuras & Chasis' },
  { id: 'cabezales', label: '🚛 Cabezales & Flota' },
  { id: 'taller', label: '🏎️ Taller & Autos' },
  { id: 'ia', label: '🌌 IA & Cósmico' },
  { id: 'textura', label: '✨ Texturas Pro' },
  { id: 'naturaleza', label: '🌿 Naturaleza' }
] as const;

export const WALLPAPER_PRESETS: WallpaperTheme[] = [
  // --- PINTURA AUTOMOTRIZ Y CABINAS (DISEÑADOS CON IA) ---
  {
    id: 'cabina-pintura-auto',
    name: 'Cabina de Pintura Automotriz IA',
    category: 'pintura',
    categoryLabel: '🎨 Pintura Automotriz',
    desc: 'Carrocería recién pintada en cabina profesional con reflejos azul cobalto y esmeralda',
    imageUrl: cabinaPinturaAutoImg,
    isAiGenerated: true,
    recommendedAccentHex: '#3b82f6',
    previewClass: 'bg-blue-950 border-blue-500/50 text-blue-300'
  },
  {
    id: 'acabado-pintura-metalizada',
    name: 'Acabado Metalizado Zafiro IA',
    category: 'pintura',
    categoryLabel: '🎨 Pintura Automotriz',
    desc: 'Detalle de pintura automotriz perlada azul zafiro profundo con fibra de carbono',
    imageUrl: acabadoPinturaMetalizadaImg,
    isAiGenerated: true,
    recommendedAccentHex: '#6366f1',
    previewClass: 'bg-indigo-950 border-indigo-500/50 text-indigo-300'
  },
  {
    id: 'pintura-camaleon-tricapa',
    name: 'Pintura Camaleón Tricapa IA',
    category: 'pintura',
    categoryLabel: '🎨 Pintura Automotriz',
    desc: 'Degradado iridiscente automotriz verde esmeralda, cobalto y violeta perlado',
    isAiGenerated: true,
    recommendedAccentHex: '#8b5cf6',
    previewClass: 'bg-indigo-950 border-cyan-500/40 text-cyan-300',
    cssStyle: {
      background:
        'radial-gradient(circle at 18% 22%, rgba(16, 185, 129, 0.24) 0%, transparent 48%), radial-gradient(circle at 82% 28%, rgba(59, 130, 246, 0.25) 0%, transparent 50%), radial-gradient(circle at 50% 85%, rgba(139, 92, 246, 0.22) 0%, transparent 55%), linear-gradient(135deg, #060b16 0%, #0b1326 52%, #130b24 100%)'
    }
  },
  {
    id: 'pintura-candy-escarlata',
    name: 'Pintura Candy Rojo Escarlata',
    category: 'pintura',
    categoryLabel: '🎨 Pintura Automotriz',
    desc: 'Acabado automotriz rojo cereza metálico profundo con brillo de laca transparente',
    recommendedAccentHex: '#ef4444',
    previewClass: 'bg-rose-950 border-rose-500/40 text-rose-300',
    cssStyle: {
      background:
        'radial-gradient(circle at 25% 18%, rgba(239, 68, 68, 0.26) 0%, transparent 52%), radial-gradient(circle at 80% 75%, rgba(249, 115, 22, 0.16) 0%, transparent 50%), linear-gradient(145deg, #16060a 0%, #0c070c 55%, #070911 100%)'
    }
  },

  // --- ESTRUCTURAS PARA AUTOS & CHASIS (DISEÑADOS CON IA) ---
  {
    id: 'estructura-chasis-auto',
    name: 'Estructura de Auto & Banco Láser IA',
    category: 'estructuras',
    categoryLabel: '🏗️ Estructuras & Chasis',
    desc: 'Chasis y jaula tubular de vehículo en banco hidráulico con alineación láser',
    imageUrl: estructuraChasisAutoImg,
    isAiGenerated: true,
    recommendedAccentHex: '#06b6d4',
    previewClass: 'bg-slate-950 border-cyan-500/50 text-cyan-300'
  },
  {
    id: 'estructura-carroceria-soldadura',
    name: 'Estructura & Soldadura TIG IA',
    category: 'estructuras',
    categoryLabel: '🏗️ Estructuras & Chasis',
    desc: 'Armado estructural de carrocería en acero y soldadura de precisión en taller',
    imageUrl: estructuraCarroceriaSoldaduraImg,
    isAiGenerated: true,
    recommendedAccentHex: '#f59e0b',
    previewClass: 'bg-amber-950 border-amber-500/50 text-amber-300'
  },
  {
    id: 'plano-estructural-cad',
    name: 'Plano Estructural CAD Auto & Chasis',
    category: 'estructuras',
    categoryLabel: '🏗️ Estructuras & Chasis',
    desc: 'Retícula técnica de ingeniería para medición y enderezado de estructuras',
    isAiGenerated: true,
    recommendedAccentHex: '#06b6d4',
    previewClass: 'bg-slate-950 border-sky-500/40 text-sky-300',
    cssStyle: {
      backgroundColor: '#06101f',
      backgroundImage:
        'radial-gradient(circle at 50% 25%, rgba(14, 165, 233, 0.18) 0%, transparent 62%), linear-gradient(to right, rgba(56, 189, 248, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.08) 1px, transparent 1px), linear-gradient(to right, rgba(56, 189, 248, 0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.025) 1px, transparent 1px)',
      backgroundSize: '100% 100%, 80px 80px, 80px 80px, 16px 16px, 16px 16px'
    }
  },
  {
    id: 'acero-estructural-cepillo',
    name: 'Acero Estructural Reforzado',
    category: 'estructuras',
    categoryLabel: '🏗️ Estructuras & Chasis',
    desc: 'Textura oscura de acero cepillado y refuerzo diagonal de carrocería pesada',
    recommendedAccentHex: '#6366f1',
    previewClass: 'bg-zinc-900 border-slate-500/40 text-slate-300',
    cssStyle: {
      backgroundColor: '#0b0e14',
      backgroundImage:
        'repeating-linear-gradient(135deg, rgba(148, 163, 184, 0.035) 0px, rgba(148, 163, 184, 0.035) 2px, transparent 2px, transparent 14px), radial-gradient(ellipse at top, rgba(99, 102, 241, 0.14) 0%, transparent 65%)'
    }
  },

  // --- CABEZALES Y FLOTA PESADA (DISEÑADOS CON IA) ---
  {
    id: 'pintura-cabezal-custom',
    name: 'Cabezal Custom Pintura & Cromo IA',
    category: 'cabezales',
    categoryLabel: '🚛 Cabezales & Flota',
    desc: 'Cabezal pesado con pintura aerográfica rojo metálico y acabados cromados en bahía',
    imageUrl: pinturaCabezalCustomImg,
    isAiGenerated: true,
    recommendedAccentHex: '#ef4444',
    previewClass: 'bg-rose-950 border-red-500/50 text-red-300'
  },
  {
    id: 'estructura-cabezal-chasis',
    name: 'Estructura & Chasis de Cabezal IA',
    category: 'cabezales',
    categoryLabel: '🚛 Cabezales & Flota',
    desc: 'Vigas de chasis reforzado, ejes y estructura metálica para cabezal en taller',
    imageUrl: estructuraCabezalChasisImg,
    isAiGenerated: true,
    recommendedAccentHex: '#10b981',
    previewClass: 'bg-slate-950 border-emerald-500/50 text-emerald-300'
  },
  {
    id: 'cabezal-cromo-nocturno',
    name: 'Cabezal Titanio & Cromo Nocturno',
    category: 'cabezales',
    categoryLabel: '🚛 Cabezales & Flota',
    desc: 'Estilo metálico oscuro inspirado en parrillas cromadas y luces LED de ruta',
    recommendedAccentHex: '#f97316',
    previewClass: 'bg-zinc-950 border-orange-500/40 text-orange-300',
    cssStyle: {
      backgroundColor: '#090b10',
      backgroundImage:
        'radial-gradient(circle at 50% 0%, rgba(249, 115, 22, 0.16) 0%, transparent 55%), linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(180deg, rgba(255,255,255,0.04) 0%, transparent 35%)',
      backgroundSize: '100% 100%, 42px 100%, 100% 100%'
    }
  },

  // --- NATURALEZA Y PAISAJES ---
  {
    id: 'bosque-alpino',
    name: 'Bosque Alpino Nebuloso',
    category: 'naturaleza',
    categoryLabel: '🌿 Naturaleza',
    desc: 'Místico bosque de pinos y coníferas cubierto de niebla matutina',
    imageUrl: 'https://images.unsplash.com/photo-1511497584788-87676104235f?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-emerald-950 border-emerald-500/50 text-emerald-300'
  },
  {
    id: 'montanas-atardecer',
    name: 'Cordillera y Ocaso Dorado',
    category: 'naturaleza',
    categoryLabel: '🌿 Naturaleza',
    desc: 'Majestuosas cumbres alpinas iluminadas por la luz del atardecer',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-amber-950 border-amber-500/50 text-amber-300'
  },
  {
    id: 'lago-montana',
    name: 'Lago Sereno de Montaña',
    category: 'naturaleza',
    categoryLabel: '🌿 Naturaleza',
    desc: 'Reflejos cristalinos en un lago alpino de aguas profundas',
    imageUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-teal-950 border-teal-500/50 text-teal-300'
  },
  {
    id: 'cascada-selva',
    name: 'Cascada y Selva Tropical',
    category: 'naturaleza',
    categoryLabel: '🌿 Naturaleza',
    desc: 'Agua pura cayendo entre frondosa vegetación verde y roca natural',
    imageUrl: 'https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-green-950 border-green-500/50 text-green-300'
  },
  {
    id: 'playa-ocaso',
    name: 'Playa y Océano Profundo',
    category: 'naturaleza',
    categoryLabel: '🌿 Naturaleza',
    desc: 'Aguas turquesas y oleaje suave bajo cielo crepuscular',
    imageUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-cyan-950 border-cyan-500/50 text-cyan-300'
  },

  // --- TALLER Y AUTOMOTRIZ ---
  {
    id: 'garaje-superauto',
    name: 'Garaje Superdeportivo Nocturno',
    category: 'taller',
    categoryLabel: '🏎️ Taller & Autos',
    desc: 'Superdeportivo en bahía de exhibición con iluminación led de carreras',
    imageUrl: 'https://images.unsplash.com/photo-1617814076367-b759c7d7e738?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-blue-950 border-blue-500/50 text-blue-300'
  },
  {
    id: 'taller-mecanico-pro',
    name: 'Taller Mecánico de Precisión',
    category: 'taller',
    categoryLabel: '🏎️ Taller & Autos',
    desc: 'Bahía de elevadores, herramientas y servicio automotriz profesional',
    imageUrl: 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-indigo-950 border-indigo-500/50 text-indigo-300'
  },
  {
    id: 'motor-v8-racing',
    name: 'Motor V8 Performance',
    category: 'taller',
    categoryLabel: '🏎️ Taller & Autos',
    desc: 'Ingeniería mecánica de alta potencia y componentes de rendimiento',
    imageUrl: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=1920&q=80',
    previewClass: 'bg-red-950 border-red-500/50 text-red-300'
  },

  // --- IA Y CÓSMICO ---
  {
    id: 'aurora-boreal',
    name: 'Aurora Boreal Nórdica',
    category: 'ia',
    categoryLabel: '🌌 IA & Cósmico',
    desc: 'Espectaculares resplandores verdes y púrpuras en el cielo polar',
    imageUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=80',
    isAiGenerated: true,
    previewClass: 'bg-emerald-950/80 border-emerald-400 text-emerald-200'
  },
  {
    id: 'metropolis-cyberpunk',
    name: 'Metrópolis Neón IA',
    category: 'ia',
    categoryLabel: '🌌 IA & Cósmico',
    desc: 'Ciudad del futuro con iluminación cian, magenta y rascacielos',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1920&q=80',
    isAiGenerated: true,
    previewClass: 'bg-purple-950 border-purple-500/50 text-purple-300'
  },
  {
    id: 'cosmos-estrellas',
    name: 'Nebulosa Cósmica Infinita',
    category: 'ia',
    categoryLabel: '🌌 IA & Cósmico',
    desc: 'Galaxia brillante, constelaciones y polvo estelar profundo',
    imageUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1920&q=80',
    isAiGenerated: true,
    previewClass: 'bg-slate-950 border-indigo-400 text-indigo-200'
  },

  // --- TEXTURAS Y MINIMALISTA OSCURO ---
  {
    id: 'carbon-fiber',
    name: 'Fibra de Carbono Racing',
    category: 'textura',
    categoryLabel: '✨ Texturas Pro',
    desc: 'Textura geométrica de fibra de carbono oscura deportiva',
    previewClass: 'bg-zinc-950 border-zinc-700 text-zinc-300',
    cssStyle: {
      backgroundColor: '#09090b',
      backgroundImage: `radial-gradient(black 15%, transparent 16%), radial-gradient(black 15%, transparent 16%)`,
      backgroundSize: '16px 16px',
      backgroundPosition: '0 0, 8px 8px'
    }
  },
  {
    id: 'garage-neon',
    name: 'Taller Neón Futurista',
    category: 'textura',
    categoryLabel: '✨ Texturas Pro',
    desc: 'Cuadrícula oscura con reflejos cian y azul cibernético',
    previewClass: 'bg-slate-950 border-cyan-500/40 text-cyan-400',
    cssStyle: {
      background: 'radial-gradient(ellipse at top, #0f172a 0%, #030712 100%)',
      backgroundImage: `radial-gradient(circle at 50% 0%, rgba(6, 182, 212, 0.15) 0%, transparent 60%), linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)`,
      backgroundSize: '100% 100%, 28px 28px, 28px 28px'
    }
  },
  {
    id: 'tech-circuits',
    name: 'Circuito Electrónico Tech',
    category: 'textura',
    categoryLabel: '✨ Texturas Pro',
    desc: 'Fondo industrial con líneas electrónicas sutiles',
    previewClass: 'bg-slate-900 border-emerald-500/40 text-emerald-400',
    cssStyle: {
      background: '#09101d',
      backgroundImage: `radial-gradient(circle at 50% 50%, rgba(16, 185, 129, 0.08) 0%, transparent 70%), linear-gradient(to right, rgba(16, 185, 129, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(16, 185, 129, 0.04) 1px, transparent 1px)`,
      backgroundSize: '100% 100%, 32px 32px, 32px 32px'
    }
  },
  {
    id: 'titanium-black',
    name: 'Negro Titanio OLED',
    category: 'textura',
    categoryLabel: '✨ Texturas Pro',
    desc: 'Negro puro minimalista de contraste máximo',
    previewClass: 'bg-black border-zinc-800 text-white',
    cssStyle: {
      background: '#000000',
      backgroundImage: `radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)`,
      backgroundSize: '24px 24px'
    }
  },
  {
    id: 'asphalt-gray',
    name: 'Gris Grafito Taller Pro',
    category: 'textura',
    categoryLabel: '✨ Texturas Pro',
    desc: 'Textura mate sobria y profesional de alta visibilidad',
    previewClass: 'bg-zinc-900 border-zinc-600 text-zinc-200',
    cssStyle: {
      background: '#18181b',
      backgroundImage: `radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)`,
      backgroundSize: '20px 20px'
    }
  }
];

// Backward-compatible alias for existing imports
export const BG_THEMES = WALLPAPER_PRESETS;

/**
 * Returns a CSS style object for applying the wallpaper as a full background
 * with a high-contrast dark overlay to ensure 100% text and UI readability.
 */
export function getWallpaperStyle(themeId?: string, customBgUrl?: string): React.CSSProperties | undefined {
  if (customBgUrl && customBgUrl.trim()) {
    return {
      backgroundImage: `linear-gradient(rgba(9, 12, 22, 0.78), rgba(9, 12, 22, 0.88)), url("${customBgUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      backgroundRepeat: 'no-repeat'
    };
  }

  if (!themeId || themeId === 'clean-default' || themeId === 'default') {
    return undefined;
  }

  const preset = WALLPAPER_PRESETS.find((p) => p.id === themeId);
  if (!preset) return undefined;

  if (preset.imageUrl) {
    return {
      backgroundImage: `linear-gradient(rgba(9, 12, 22, 0.74), rgba(9, 12, 22, 0.86)), url("${preset.imageUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      backgroundRepeat: 'no-repeat'
    };
  }

  return preset.cssStyle;
}
