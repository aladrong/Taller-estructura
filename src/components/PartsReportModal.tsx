import React, { useState, useMemo } from 'react';
import {
  X,
  Package,
  Search,
  FileSpreadsheet,
  Printer,
  AlertTriangle,
  CheckCircle2,
  Boxes,
  TrendingDown,
  Tag,
  Clock,
  Car,
  User,
  ArrowUpDown,
  Filter,
  Wrench,
  Download,
  ShieldAlert,
  Calendar,
  Sparkles,
  ListFilter,
  Check,
  Eye,
  SlidersHorizontal,
  ChevronDown,
  Copy
} from 'lucide-react';
import { Part, Task, Technician, UserRole, filterPartsForUser } from '../types';
import {
  calculatePartsInventoryKpis,
  exportPartsToExcel,
  exportPartsToCsv,
  printPartsInventoryReport
} from '../utils/exportUtils';

interface PartsReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  parts: Part[];
  tasks: Task[];
  technicians?: Technician[];
  userRole?: UserRole;
  activeTechId?: string;
  activeTechName?: string;
  onOpenPartsCatalog?: () => void;
}

export type PartsTabMode =
  | 'consumption_history'  // Piezas Usadas en un Día / Fecha
  | 'consumption_by_vehicle' // Consumo por Vehículo / Placa
  | 'consumption_by_tech'    // Consumo por Técnico
  | 'inventory'              // Inventario en Almacén
  | 'urgent_replenish'       // Reabastecimiento Crítico (<= 5)
  | 'categories';            // Por Categoría

type StockFilter = 'all' | 'zero' | 'low' | 'healthy' | 'used_in_period' | 'duplicates';
type SortOption = 'stock_asc' | 'stock_desc' | 'name_asc' | 'code_asc' | 'most_used' | 'period_used';
type PeriodPreset = 'today' | 'yesterday' | 'specific_day' | 'this_week' | 'this_month' | 'custom' | 'all';
type UsageSubView = 'summary' | 'detailed';

interface VisibleColumns {
  index: boolean;
  code: boolean;
  name: boolean;
  category: boolean;
  quantity: boolean;
  stock: boolean;
  vehicles: boolean;
  taskTitle: boolean;
  addedBy: boolean;
  addedAt: boolean;
  notes: boolean;
}

const DEFAULT_VISIBLE_COLUMNS: VisibleColumns = {
  index: true,
  code: true,
  name: true,
  category: true,
  quantity: true,
  stock: true,
  vehicles: true,
  taskTitle: true,
  addedBy: true,
  addedAt: true,
  notes: true
};

/**
 * Normalizes any date to local YYYY-MM-DD string
 */
function toLocalDateStr(val?: string | Date | number | null): string {
  if (!val) return '';
  const d = typeof val === 'object' ? val : new Date(val);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a YYYY-MM-DD string to Spanish friendly day label
 */
function formatLocalizedDay(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d, 12, 0, 0);
  const formatted = dateObj.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export const PartsReportModal: React.FC<PartsReportModalProps> = ({
  isOpen,
  onClose,
  parts = [],
  tasks = [],
  technicians = [],
  userRole = 'admin',
  activeTechId,
  activeTechName,
  onOpenPartsCatalog
}) => {
  if (!isOpen) return null;

  const isAdmin = userRole === 'admin' || (!activeTechId && (!userRole || userRole === 'admin'));

  // Filter parts for user (Fernando sees Industrial, others non-industrial)
  const allowedParts = useMemo(() => {
    return filterPartsForUser(parts, isAdmin ? 'admin' : 'tecnico', activeTechId, activeTechName);
  }, [parts, isAdmin, activeTechId, activeTechName]);

  // View & Filter states
  const [activeTab, setActiveTab] = useState<PartsTabMode>('consumption_history');
  const [usageSubView, setUsageSubView] = useState<UsageSubView>('summary');
  
  // Date Selection states
  const todayLocalDate = useMemo(() => toLocalDateStr(new Date()), []);
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('today');
  const [selectedSpecificDay, setSelectedSpecificDay] = useState<string>(todayLocalDate);
  const [customStartDate, setCustomStartDate] = useState<string>(todayLocalDate);
  const [customEndDate, setCustomEndDate] = useState<string>(todayLocalDate);
  
  // Filters & Customization
  const [selectedTechId, setSelectedTechId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('period_used');

  // Column Customizer Popover
  const [isColumnsMenuOpen, setIsColumnsMenuOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<VisibleColumns>(DEFAULT_VISIBLE_COLUMNS);

  const toggleColumn = (key: keyof VisibleColumns) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selectAllColumns = () => {
    setVisibleColumns({
      index: true,
      code: true,
      name: true,
      category: true,
      quantity: true,
      stock: true,
      vehicles: true,
      taskTitle: true,
      addedBy: true,
      addedAt: true,
      notes: true
    });
  };

  // Compute Period Subtitle for UI and Exports
  const periodSubtitle = useMemo(() => {
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toLocalDateStr(yesterday);

    if (periodPreset === 'today') {
      return `Hoy (${formatLocalizedDay(todayStr)})`;
    }
    if (periodPreset === 'yesterday') {
      return `Ayer (${formatLocalizedDay(yesterdayStr)})`;
    }
    if (periodPreset === 'specific_day') {
      if (selectedSpecificDay === todayStr) {
        return `Hoy (${formatLocalizedDay(todayStr)})`;
      }
      if (selectedSpecificDay === yesterdayStr) {
        return `Ayer (${formatLocalizedDay(yesterdayStr)})`;
      }
      return `Día: ${formatLocalizedDay(selectedSpecificDay)}`;
    }
    if (periodPreset === 'this_week') return 'Esta Semana';
    if (periodPreset === 'this_month') {
      return `Este Mes (${now.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })})`;
    }
    if (periodPreset === 'custom') {
      if (customStartDate && customEndDate && customStartDate === customEndDate) {
        return `Día: ${formatLocalizedDay(customStartDate)}`;
      }
      return `Del ${customStartDate || 'inicio'} al ${customEndDate || 'fin'}`;
    }
    return 'Todo el Historial';
  }, [periodPreset, selectedSpecificDay, customStartDate, customEndDate]);

  // Extract all categories available
  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    allowedParts.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    const hasExternal = tasks.some(
      (t) => Array.isArray(t.usedParts) && t.usedParts.some((up) => up.source === 'external')
    );
    if (hasExternal) {
      set.add('Otra Bodega');
    }
    return ['Todas', ...Array.from(set).sort()];
  }, [allowedParts, tasks]);

  // Calculate global inventory metrics
  const kpis = useMemo(() => {
    return calculatePartsInventoryKpis(allowedParts, tasks);
  }, [allowedParts, tasks]);

  // Flatten all raw usage records from tasks
  const allUsageRecords = useMemo(() => {
    const records: Array<{
      id: string;
      taskId: string;
      plate?: string;
      taskTitle: string;
      partCode: string;
      partName: string;
      quantity: number;
      unit: string;
      addedBy?: string;
      addedAt: string;
      notes?: string;
      category?: string;
    }> = [];

    tasks.forEach((t) => {
      if (t.usedParts && Array.isArray(t.usedParts)) {
        t.usedParts.forEach((up, idx) => {
          const isExternal = up.source === 'external';
          const matchingPart = isExternal
            ? undefined
            : allowedParts.find(
                (p) => (p.code || '').trim().toUpperCase() === (up.code || '').trim().toUpperCase()
              );
          const externalLabel = up.warehouseName ? `Otra Bodega (${up.warehouseName})` : 'Otra Bodega';
          records.push({
            id: `${t.id}-up-${idx}`,
            taskId: t.id,
            plate: t.licensePlate,
            taskTitle: t.title,
            partCode: isExternal ? (up.code && up.code !== 'EXT' ? up.code : 'EXT') : (up.code || 'S/C'),
            partName: up.name,
            quantity: Number(up.quantity) || 1,
            unit: up.unit || 'pza',
            addedBy: up.addedBy,
            addedAt: up.addedAt || t.updatedAt || t.createdAt,
            notes: isExternal
              ? [externalLabel, up.notes].filter(Boolean).join(' • ')
              : up.notes,
            category: isExternal ? 'Otra Bodega' : (matchingPart?.category || 'General')
          });
        });
      }
    });

    return records.sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
  }, [tasks, allowedParts]);

  // Filter usage records based on Period (including specific day), Tech, Category, Search
  const filteredUsageRecords = useMemo(() => {
    const now = new Date();
    const todayStr = toLocalDateStr(now);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toLocalDateStr(yesterday);

    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay() || 7;
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(startOfWeek.getDate() - day + 1);
    const startOfWeekStr = toLocalDateStr(startOfWeek);

    return allUsageRecords.filter((rec) => {
      const recDateStr = toLocalDateStr(rec.addedAt);

      // 1. Period filter
      if (periodPreset !== 'all') {
        if (!recDateStr) return false;

        if (periodPreset === 'today') {
          if (recDateStr !== todayStr) return false;
        } else if (periodPreset === 'yesterday') {
          if (recDateStr !== yesterdayStr) return false;
        } else if (periodPreset === 'specific_day') {
          if (recDateStr !== selectedSpecificDay) return false;
        } else if (periodPreset === 'this_week') {
          if (recDateStr < startOfWeekStr || recDateStr > todayStr) return false;
        } else if (periodPreset === 'this_month') {
          const [y, m] = recDateStr.split('-');
          if (Number(y) !== now.getFullYear() || Number(m) !== now.getMonth() + 1) {
            return false;
          }
        } else if (periodPreset === 'custom') {
          if (customStartDate && recDateStr < customStartDate) return false;
          if (customEndDate && recDateStr > customEndDate) return false;
        }
      }

      // 2. Tech filter
      if (selectedTechId !== 'all') {
        const recAuthor = (rec.addedBy || '').toLowerCase();
        const tech = technicians.find((t) => t.id === selectedTechId);
        if (tech) {
          if (!recAuthor.includes(tech.name.toLowerCase())) return false;
        } else if (selectedTechId === 'unassigned') {
          if (rec.addedBy && rec.addedBy !== 'Sin Asignar') return false;
        }
      }

      // 3. Category filter
      if (selectedCategory !== 'Todas') {
        if ((rec.category || '').toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }

      // 4. Search query (matches plate, part code, name, task title, notes, author)
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const match =
          (rec.plate || '').toLowerCase().includes(q) ||
          (rec.taskTitle || '').toLowerCase().includes(q) ||
          (rec.partCode || '').toLowerCase().includes(q) ||
          (rec.partName || '').toLowerCase().includes(q) ||
          (rec.notes || '').toLowerCase().includes(q) ||
          (rec.addedBy || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [
    allUsageRecords,
    periodPreset,
    selectedSpecificDay,
    customStartDate,
    customEndDate,
    selectedTechId,
    selectedCategory,
    searchQuery,
    technicians
  ]);

  // Aggregated parts used in this selected period (Grouped by Part)
  const periodAggregatedUsage = useMemo(() => {
    const map = new Map<
      string,
      {
        partCode: string;
        partName: string;
        category: string;
        totalQuantity: number;
        unit: string;
        currentStock: number;
        orders: Array<{ taskId: string; plate?: string; taskTitle: string; qty: number; addedBy?: string; addedAt: string; notes?: string }>;
      }
    >();

    filteredUsageRecords.forEach((rec) => {
      const codeKey = (rec.partCode || rec.partName || 'S/C').trim().toUpperCase();
      const partObj = allowedParts.find((p) => (p.code || '').trim().toUpperCase() === codeKey);
      const existing = map.get(codeKey) || {
        partCode: rec.partCode,
        partName: rec.partName,
        category: partObj?.category || rec.category || 'General',
        totalQuantity: 0,
        unit: rec.unit,
        currentStock: Number(partObj?.stock) || 0,
        orders: []
      };

      existing.totalQuantity += rec.quantity;
      existing.orders.push({
        taskId: rec.taskId,
        plate: rec.plate,
        taskTitle: rec.taskTitle,
        qty: rec.quantity,
        addedBy: rec.addedBy,
        addedAt: rec.addedAt,
        notes: rec.notes
      });

      map.set(codeKey, existing);
    });

    return Array.from(map.values()).sort((a, b) => b.totalQuantity - a.totalQuantity);
  }, [filteredUsageRecords, allowedParts]);

  // Aggregated parts grouped by vehicle plate for the selected period
  const vehicleAggregatedUsage = useMemo(() => {
    const map = new Map<
      string,
      {
        plate: string;
        totalUnits: number;
        distinctPartsCount: number;
        tasks: Array<{ id: string; title: string }>;
        partsList: Array<{ code: string; name: string; quantity: number; unit: string; addedBy?: string; addedAt: string; notes?: string; taskId: string; taskTitle: string }>;
      }
    >();

    filteredUsageRecords.forEach((rec) => {
      const plateKey = (rec.plate || 'Sin Placa').trim().toUpperCase();
      const existing = map.get(plateKey) || {
        plate: rec.plate || 'Sin Placa',
        totalUnits: 0,
        distinctPartsCount: 0,
        tasks: [],
        partsList: []
      };

      existing.totalUnits += rec.quantity;
      if (!existing.tasks.some((t) => t.id === rec.taskId)) {
        existing.tasks.push({ id: rec.taskId, title: rec.taskTitle });
      }
      existing.partsList.push({
        code: rec.partCode,
        name: rec.partName,
        quantity: rec.quantity,
        unit: rec.unit,
        addedBy: rec.addedBy,
        addedAt: rec.addedAt,
        notes: rec.notes,
        taskId: rec.taskId,
        taskTitle: rec.taskTitle
      });

      map.set(plateKey, existing);
    });

    return Array.from(map.values())
      .map((v) => {
        const distinctCodes = new Set(v.partsList.map((p) => p.code));
        return {
          ...v,
          distinctPartsCount: distinctCodes.size
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [filteredUsageRecords]);

  // Aggregated parts grouped by technician for the selected period
  const technicianAggregatedUsage = useMemo(() => {
    const map = new Map<
      string,
      {
        techName: string;
        totalUnits: number;
        distinctPartsCount: number;
        vehiclesServiced: Set<string>;
        ordersWorked: Set<string>;
        partsList: Array<{ code: string; name: string; quantity: number; unit: string; plate?: string; taskTitle: string; addedAt: string; notes?: string }>;
      }
    >();

    filteredUsageRecords.forEach((rec) => {
      const techKey = (rec.addedBy || 'Técnico General').trim();
      const existing = map.get(techKey) || {
        techName: techKey,
        totalUnits: 0,
        distinctPartsCount: 0,
        vehiclesServiced: new Set<string>(),
        ordersWorked: new Set<string>(),
        partsList: []
      };

      existing.totalUnits += rec.quantity;
      if (rec.plate) existing.vehiclesServiced.add(rec.plate);
      if (rec.taskId) existing.ordersWorked.add(rec.taskId);
      existing.partsList.push({
        code: rec.partCode,
        name: rec.partName,
        quantity: rec.quantity,
        unit: rec.unit,
        plate: rec.plate,
        taskTitle: rec.taskTitle,
        addedAt: rec.addedAt,
        notes: rec.notes
      });

      map.set(techKey, existing);
    });

    return Array.from(map.values())
      .map((t) => {
        const distinctCodes = new Set(t.partsList.map((p) => p.code));
        return {
          ...t,
          distinctPartsCount: distinctCodes.size,
          vehiclesCount: t.vehiclesServiced.size,
          ordersCount: t.ordersWorked.size
        };
      })
      .sort((a, b) => b.totalUnits - a.totalUnits);
  }, [filteredUsageRecords]);

  // Summary counts for the period
  const periodMetrics = useMemo(() => {
    const totalUnits = filteredUsageRecords.reduce((acc, r) => acc + r.quantity, 0);
    const uniqueOrders = new Set(filteredUsageRecords.map((r) => r.taskId)).size;
    const uniqueParts = periodAggregatedUsage.length;
    const uniqueVehicles = new Set(filteredUsageRecords.map((r) => r.plate).filter(Boolean)).size;

    return {
      totalUnits,
      uniqueOrders,
      uniqueParts,
      uniqueVehicles
    };
  }, [filteredUsageRecords, periodAggregatedUsage]);

  // Set of part codes used in the period (for fast lookup in inventory)
  const periodUsedCodeSet = useMemo(() => {
    return new Set(periodAggregatedUsage.map((p) => (p.partCode || '').trim().toUpperCase()));
  }, [periodAggregatedUsage]);

  // Filtered and sorted parts list for the main inventory table
  const displayedParts = useMemo(() => {
    let list = [...allowedParts];

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          (p.code || '').toLowerCase().includes(q) ||
          (p.name || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
      );
    }

    // Category filter
    if (selectedCategory !== 'Todas') {
      list = list.filter((p) => (p.category || '').toLowerCase() === selectedCategory.toLowerCase());
    }

    // Stock status filter
    if (stockFilter === 'zero') {
      list = list.filter((p) => !p.isDuplicateCode && (Number(p.stock) || 0) <= 0);
    } else if (stockFilter === 'low') {
      list = list.filter((p) => !p.isDuplicateCode && (Number(p.stock) || 0) > 0 && (Number(p.stock) || 0) <= 5);
    } else if (stockFilter === 'healthy') {
      list = list.filter((p) => !p.isDuplicateCode && (Number(p.stock) || 0) > 5);
    } else if (stockFilter === 'used_in_period') {
      list = list.filter((p) => periodUsedCodeSet.has((p.code || '').trim().toUpperCase()));
    } else if (stockFilter === 'duplicates') {
      list = list.filter((p) => Boolean(p.isDuplicateCode));
    }

    // Sorting
    list.sort((a, b) => {
      const stockA = Number(a.stock) || 0;
      const stockB = Number(b.stock) || 0;
      const codeA = (a.code || '').trim().toUpperCase();
      const codeB = (b.code || '').trim().toUpperCase();

      switch (sortBy) {
        case 'stock_asc':
          return stockA - stockB;
        case 'stock_desc':
          return stockB - stockA;
        case 'name_asc':
          return (a.name || '').localeCompare(b.name || '', 'es');
        case 'code_asc':
          return (a.code || '').localeCompare(b.code || '', 'es');
        case 'period_used': {
          const usedPeriodA = periodAggregatedUsage.find((p) => p.partCode === codeA)?.totalQuantity || 0;
          const usedPeriodB = periodAggregatedUsage.find((p) => p.partCode === codeB)?.totalQuantity || 0;
          return usedPeriodB - usedPeriodA;
        }
        case 'most_used': {
          const usedA = kpis.usageByPartCode.get(codeA)?.totalQuantity || 0;
          const usedB = kpis.usageByPartCode.get(codeB)?.totalQuantity || 0;
          return usedB - usedA;
        }
        default:
          return 0;
      }
    });

    return list;
  }, [allowedParts, searchQuery, selectedCategory, stockFilter, sortBy, kpis.usageByPartCode, periodUsedCodeSet, periodAggregatedUsage]);

  // Urgent replenishment list (active parts with stock <= 5; excludes unused duplicate codes)
  const urgentReplenishList = useMemo(() => {
    return allowedParts
      .filter((p) => !p.isDuplicateCode && (Number(p.stock) || 0) <= 5)
      .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));
  }, [allowedParts]);

  // Handle Excel Export
  const handleExportExcel = () => {
    exportPartsToExcel(allowedParts, tasks, periodSubtitle, filteredUsageRecords);
  };

  // Handle CSV Export
  const handleExportCsv = () => {
    if (activeTab === 'consumption_history' || activeTab === 'consumption_by_vehicle' || activeTab === 'consumption_by_tech') {
      exportPartsToCsv(
        allowedParts,
        tasks,
        'consumption',
        filteredUsageRecords.map((r) => ({
          date: r.addedAt,
          plate: r.plate,
          taskTitle: r.taskTitle,
          code: r.partCode,
          name: r.partName,
          quantity: r.quantity,
          unit: r.unit,
          addedBy: r.addedBy,
          notes: r.notes
        }))
      );
    } else {
      exportPartsToCsv(displayedParts, tasks, 'inventory');
    }
  };

  // Handle Print / PDF Export
  const handlePrint = () => {
    const isConsumptionView = activeTab === 'consumption_history' || activeTab === 'consumption_by_vehicle' || activeTab === 'consumption_by_tech';
    printPartsInventoryReport(
      displayedParts,
      tasks,
      selectedCategory,
      stockFilter,
      periodSubtitle,
      isConsumptionView ? 'consumption' : 'inventory',
      filteredUsageRecords.map((r) => ({
        date: r.addedAt,
        plate: r.plate,
        taskTitle: r.taskTitle,
        code: r.partCode,
        name: r.partName,
        quantity: r.quantity,
        unit: r.unit,
        addedBy: r.addedBy,
        notes: r.notes
      }))
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[96vh] flex flex-col bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shadow-xs shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  Reporte de Piezas y Refacciones
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  {periodSubtitle}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Selecciona qué deseas ver: piezas usadas en un día puntual, por vehículo, por técnico, inventario físico o reabastecimiento.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Quick Export Actions */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs hover:shadow transition-all cursor-pointer active:scale-95"
              title="Descargar libro de Excel (.xlsx) con inventario, piezas usadas en el periodo, por vehículo y alertas"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
              title="Exportar archivo CSV con los datos seleccionados"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer"
              title="Imprimir reporte / Guardar como PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Imprimir</span>
            </button>

            {onOpenPartsCatalog && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPartsCatalog();
                }}
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-xs font-bold transition-colors cursor-pointer"
                title="Abrir Catálogo de Almacén para editar inventario"
              >
                <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Almacén</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Cerrar reporte"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* SECTION 1: MASTER VIEW SELECTOR ("¿Qué deseas ver en este reporte?") */}
        <div className="px-5 sm:px-6 py-2.5 bg-slate-100/90 dark:bg-zinc-950 border-b border-slate-200 dark:border-zinc-800 shrink-0">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
              <span>¿Qué deseas ver en este reporte de piezas?</span>
            </span>

            {/* Column Customizer Dropdown Toggle */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsColumnsMenuOpen(!isColumnsMenuOpen)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 transition-colors cursor-pointer shadow-2xs"
                title="Elegir qué columnas ver en la tabla"
              >
                <Eye className="w-3 h-3 text-indigo-500" />
                <span>Personalizar Columnas</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {isColumnsMenuOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-60 p-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl z-50 text-xs animate-in fade-in"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-zinc-800">
                    <span className="font-bold text-slate-900 dark:text-white">Columnas Visibles</span>
                    <button
                      type="button"
                      onClick={selectAllColumns}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold hover:underline cursor-pointer"
                    >
                      Todas
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {[
                      { key: 'code', label: 'Clave / Código' },
                      { key: 'name', label: 'Nombre de la Pieza' },
                      { key: 'category', label: 'Categoría' },
                      { key: 'quantity', label: 'Consumo / Cantidad' },
                      { key: 'stock', label: 'Stock en Almacén' },
                      { key: 'vehicles', label: 'Vehículo / Placa' },
                      { key: 'taskTitle', label: 'Orden de Trabajo' },
                      { key: 'addedBy', label: 'Instalado Por' },
                      { key: 'addedAt', label: 'Fecha y Hora' },
                      { key: 'notes', label: 'Observaciones / Notas' }
                    ].map((col) => (
                      <label
                        key={col.key}
                        className="flex items-center gap-2 text-slate-700 dark:text-zinc-300 hover:text-slate-900 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={visibleColumns[col.key as keyof VisibleColumns]}
                          onChange={() => toggleColumn(col.key as keyof VisibleColumns)}
                          className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                        />
                        <span>{col.label}</span>
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsColumnsMenuOpen(false)}
                    className="w-full mt-2.5 py-1 text-center bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[10px] cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Master View Mode Tabs (Visual Buttons) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {/* Option 1: Piezas Usadas en un Día / Fecha */}
            <button
              type="button"
              onClick={() => setActiveTab('consumption_history')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'consumption_history'
                  ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-800 dark:text-cyan-200 ring-2 ring-cyan-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-cyan-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <Sparkles className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span className="truncate">Por Día / Fecha</span>
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                Piezas usadas hoy u otra fecha
              </p>
            </button>

            {/* Option 2: Consumo por Vehículo / Placa */}
            <button
              type="button"
              onClick={() => setActiveTab('consumption_by_vehicle')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'consumption_by_vehicle'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-amber-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <Car className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">Por Vehículo</span>
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                Piezas instaladas por placa
              </p>
            </button>

            {/* Option 3: Consumo por Técnico */}
            <button
              type="button"
              onClick={() => setActiveTab('consumption_by_tech')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'consumption_by_tech'
                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-900 dark:text-indigo-200 ring-2 ring-indigo-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-indigo-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate">Por Técnico</span>
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                Qué instaló cada mecánico
              </p>
            </button>

            {/* Option 4: Inventario en Almacén */}
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-emerald-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <Boxes className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">Stock en Almacén</span>
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                {kpis.totalStockUnits} unid. disponibles
              </p>
            </button>

            {/* Option 5: Reabastecimiento Crítico */}
            <button
              type="button"
              onClick={() => setActiveTab('urgent_replenish')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'urgent_replenish'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-900 dark:text-rose-200 ring-2 ring-rose-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-rose-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span className="truncate">Stock Crítico</span>
                {urgentReplenishList.length > 0 && (
                  <span className="ml-auto px-1.5 py-0.2 rounded-full text-[9px] font-black bg-rose-600 text-white">
                    {urgentReplenishList.length}
                  </span>
                )}
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                Piezas agotadas o ≤ 5
              </p>
            </button>

            {/* Option 6: Por Categorías */}
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`p-2 rounded-xl text-left transition-all border cursor-pointer ${
                activeTab === 'categories'
                  ? 'bg-purple-500/15 border-purple-500/40 text-purple-900 dark:text-purple-200 ring-2 ring-purple-500/30 font-bold shadow-xs'
                  : 'bg-white dark:bg-zinc-800/80 border-slate-200/90 dark:border-zinc-700/80 hover:border-purple-300 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-black">
                <Tag className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                <span className="truncate">Por Categoría</span>
              </div>
              <p className="text-[10px] opacity-75 mt-0.5 truncate">
                {kpis.categories.length} familias de piezas
              </p>
            </button>
          </div>
        </div>

        {/* SECTION 2: DEDICATED DATE PICKER & FILTERS TOOLBAR */}
        <div className="px-5 sm:px-6 py-2.5 bg-slate-50 dark:bg-zinc-900/90 border-b border-slate-200 dark:border-zinc-800 space-y-2 shrink-0">
          {/* Quick Date Pills: Hoy, Ayer, Selector de Día Puntual, Semana, Mes, Todo */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="font-bold text-slate-700 dark:text-zinc-300 text-[11px] flex items-center gap-1 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Fecha a Consultar:</span>
            </span>

            {/* Pill 1: Hoy */}
            <button
              type="button"
              onClick={() => {
                setPeriodPreset('today');
                setSelectedSpecificDay(todayLocalDate);
              }}
              className={`px-3 py-1 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1 ${
                periodPreset === 'today'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-cyan-400'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>⭐ Piezas Usadas Hoy</span>
            </button>

            {/* Pill 2: Ayer */}
            <button
              type="button"
              onClick={() => {
                setPeriodPreset('yesterday');
                const y = new Date();
                y.setDate(y.getDate() - 1);
                setSelectedSpecificDay(toLocalDateStr(y));
              }}
              className={`px-3 py-1 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-1 ${
                periodPreset === 'yesterday'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-cyan-400'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>⏱️ Ayer</span>
            </button>

            {/* Pill 3: Selector Directo de un Día Específico del Calendario */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl border transition-all ${
                periodPreset === 'specific_day'
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 ring-2 ring-indigo-500/20 text-indigo-900 dark:text-indigo-200'
                  : 'bg-white dark:bg-zinc-800 border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300'
              }`}
            >
              <span className="font-bold text-[11px] shrink-0">📅 Elegir este día:</span>
              <input
                type="date"
                value={selectedSpecificDay}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedSpecificDay(e.target.value);
                    setPeriodPreset('specific_day');
                  }
                }}
                className="bg-transparent border-0 font-mono text-xs font-bold text-indigo-900 dark:text-indigo-200 focus:outline-none cursor-pointer py-0.5"
              />
            </div>

            {/* Pill 4: Esta Semana */}
            <button
              type="button"
              onClick={() => setPeriodPreset('this_week')}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all cursor-pointer ${
                periodPreset === 'this_week'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
              }`}
            >
              🗓️ Esta Semana
            </button>

            {/* Pill 5: Este Mes */}
            <button
              type="button"
              onClick={() => setPeriodPreset('this_month')}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all cursor-pointer ${
                periodPreset === 'this_month'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
              }`}
            >
              📊 Este Mes
            </button>

            {/* Pill 6: Rango Personalizado */}
            <button
              type="button"
              onClick={() => setPeriodPreset('custom')}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all cursor-pointer ${
                periodPreset === 'custom'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-indigo-400'
              }`}
            >
              📆 Rango (Desde - Hasta)
            </button>

            {/* Pill 7: Todo el Historial */}
            <button
              type="button"
              onClick={() => setPeriodPreset('all')}
              className={`px-2.5 py-1 rounded-xl font-semibold transition-all cursor-pointer ${
                periodPreset === 'all'
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700 hover:border-slate-400'
              }`}
            >
              🌐 Todo el Historial
            </button>
          </div>

          {/* Secondary Filters Bar: Técnico, Búsqueda, Categoría */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-1 border-t border-slate-200/80 dark:border-zinc-800/80">
            {/* Filter 1: Técnico */}
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedTechId}
                onChange={(e) => setSelectedTechId(e.target.value)}
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1 text-xs text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="all">👨‍🔧 Todos los técnicos</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter 2: Buscar Placa o Pieza */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar por placa, clave o pieza..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl pl-8 pr-6 py-1 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>

            {/* Filter 3: Categoría */}
            <div className="flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                {availableCategories.map((c) => (
                  <option key={c} value={c}>
                    {c === 'Todas' ? '🏷️ Todas las Categorías' : c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom Date Range Picker when 'custom' is active */}
          {periodPreset === 'custom' && (
            <div className="flex items-center gap-3 p-2 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs flex-wrap animate-in fade-in">
              <span className="font-bold text-indigo-900 dark:text-indigo-200 shrink-0">
                Rango específico:
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <span className="text-slate-600 dark:text-zinc-400 text-[11px]">Desde:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg px-2 py-0.5 text-xs text-slate-800 dark:text-zinc-200 font-mono"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-slate-600 dark:text-zinc-400 text-[11px]">Hasta:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="bg-white dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 rounded-lg px-2 py-0.5 text-xs text-slate-800 dark:text-zinc-200 font-mono"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCustomStartDate(todayLocalDate);
                    setCustomEndDate(todayLocalDate);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  Fijar a Hoy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 3: DYNAMIC BANNER & SUMMARY CARDS */}
        <div className="px-5 sm:px-6 py-2.5 bg-white dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-xl bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 text-xs font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-600" />
              <span>Consumo en {periodSubtitle}:</span>
              <strong className="font-mono text-cyan-900 dark:text-cyan-100">{periodMetrics.totalUnits} unidades</strong>
            </span>

            <span className="text-xs text-slate-500 dark:text-zinc-400">
              ({periodMetrics.uniqueParts} tipos de refacciones &bull; {periodMetrics.uniqueVehicles} vehículos &bull; {periodMetrics.uniqueOrders} órdenes de trabajo)
            </span>
          </div>

          {/* Sub-view switcher when on consumption tab */}
          {activeTab === 'consumption_history' && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-0.5 rounded-xl text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setUsageSubView('summary')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  usageSubView === 'summary'
                    ? 'bg-white dark:bg-zinc-700 text-cyan-700 dark:text-cyan-300 shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800'
                }`}
              >
                📊 Resumen por Pieza
              </button>
              <button
                type="button"
                onClick={() => setUsageSubView('detailed')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  usageSubView === 'detailed'
                    ? 'bg-white dark:bg-zinc-700 text-cyan-700 dark:text-cyan-300 shadow-2xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800'
                }`}
              >
                📋 Trazabilidad (OT por OT)
              </button>
            </div>
          )}
        </div>

        {/* SECTION 4: MAIN CONTENT BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/50 dark:bg-zinc-950/50">
          {/* TAB 1: CONSUMPTION BY DAY / DATE / PERIOD */}
          {activeTab === 'consumption_history' && (
            <div className="space-y-4">
              {filteredUsageRecords.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-400">
                  <Wrench className="w-10 h-10 mx-auto mb-2 opacity-30 text-cyan-500" />
                  <p className="font-semibold text-sm text-slate-700 dark:text-zinc-300">
                    No hay repuestos registrados para {periodSubtitle}
                  </p>
                  <p className="text-xs mt-1 text-slate-500 dark:text-zinc-400">
                    No se instalaron piezas en esta fecha. Puedes seleccionar otro día con el selector arriba o presionar un acceso rápido:
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setPeriodPreset('today');
                        setSelectedSpecificDay(todayLocalDate);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      Ver Piezas de Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeriodPreset('this_week')}
                      className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Ver Esta Semana
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeriodPreset('all')}
                      className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Ver Todo el Historial
                    </button>
                  </div>
                </div>
              ) : usageSubView === 'summary' ? (
                /* 1.A: Resumen Agrupado por Pieza */
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-bold uppercase text-[10px] tracking-wider">
                          {visibleColumns.index && <th className="py-3 px-4 w-12 text-center">#</th>}
                          {visibleColumns.code && <th className="py-3 px-4">Clave / Código</th>}
                          {visibleColumns.name && <th className="py-3 px-4">Pieza Utilizada</th>}
                          {visibleColumns.category && <th className="py-3 px-4">Categoría</th>}
                          {visibleColumns.quantity && (
                            <th className="py-3 px-4 text-center">Consumo ({periodSubtitle})</th>
                          )}
                          {visibleColumns.stock && (
                            <th className="py-3 px-4 text-right">Stock Actual en Bodega</th>
                          )}
                          {visibleColumns.vehicles && (
                            <th className="py-3 px-4">Vehículos / OTs donde se instaló</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                        {periodAggregatedUsage.map((item, idx) => (
                          <tr key={item.partCode || idx} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/50">
                            {visibleColumns.index && (
                              <td className="py-3 px-4 text-center text-slate-400 font-mono text-[11px]">
                                {idx + 1}
                              </td>
                            )}

                            {visibleColumns.code && (
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-zinc-700">
                                  {item.partCode || 'S/C'}
                                </span>
                              </td>
                            )}

                            {visibleColumns.name && (
                              <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                                {item.partName}
                              </td>
                            )}

                            {visibleColumns.category && (
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-semibold border border-slate-200 dark:border-zinc-700">
                                  {item.category}
                                </span>
                              </td>
                            )}

                            {visibleColumns.quantity && (
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span className="font-mono font-black text-sm px-2.5 py-1 rounded-xl bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800">
                                  {item.totalQuantity} {item.unit}
                                </span>
                              </td>
                            )}

                            {visibleColumns.stock && (
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1.5 font-mono">
                                  <span
                                    className={`text-xs font-black ${
                                      item.currentStock <= 0
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : item.currentStock <= 5
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    {item.currentStock} {item.unit}
                                  </span>
                                  {item.currentStock <= 0 && (
                                    <span className="text-[9px] font-bold text-rose-500 uppercase">(Agotado)</span>
                                  )}
                                </div>
                              </td>
                            )}

                            {visibleColumns.vehicles && (
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 flex-wrap max-w-md">
                                  {item.orders.map((ord, oIdx) => (
                                    <span
                                      key={oIdx}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-[11px] text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700"
                                      title={`${ord.taskTitle} - x${ord.qty} ${item.unit} (${ord.addedBy || 'Técnico'})`}
                                    >
                                      <Car className="w-3 h-3 text-slate-400 shrink-0" />
                                      <strong>{ord.plate || 'S/P'}</strong>
                                      <span className="text-cyan-600 dark:text-cyan-400 font-bold font-mono">
                                        x{ord.qty}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* 1.B: Trazabilidad Detallada Registro por Registro */
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-bold uppercase text-[10px] tracking-wider">
                          {visibleColumns.addedAt && <th className="py-3 px-4">Fecha y Hora</th>}
                          {visibleColumns.vehicles && <th className="py-3 px-4">Vehículo / Placa</th>}
                          {visibleColumns.taskTitle && <th className="py-3 px-4">Orden de Trabajo</th>}
                          {visibleColumns.code && <th className="py-3 px-4">Clave</th>}
                          {visibleColumns.name && <th className="py-3 px-4">Pieza Instalada</th>}
                          {visibleColumns.quantity && <th className="py-3 px-4 text-center">Cantidad</th>}
                          {visibleColumns.addedBy && <th className="py-3 px-4">Instalado Por</th>}
                          {visibleColumns.notes && <th className="py-3 px-4">Observaciones</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                        {filteredUsageRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/50">
                            {visibleColumns.addedAt && (
                              <td className="py-3 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                                {rec.addedAt ? rec.addedAt.replace('T', ' ').slice(0, 16) : '—'}
                              </td>
                            )}

                            {visibleColumns.vehicles && (
                              <td className="py-3 px-4 whitespace-nowrap">
                                {rec.plate ? (
                                  <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                    {rec.plate}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 text-xs">S/P</span>
                                )}
                              </td>
                            )}

                            {visibleColumns.taskTitle && (
                              <td className="py-3 px-4 max-w-[200px] truncate font-medium text-slate-800 dark:text-zinc-200">
                                {rec.taskTitle}
                              </td>
                            )}

                            {visibleColumns.code && (
                              <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                                {rec.partCode}
                              </td>
                            )}

                            {visibleColumns.name && (
                              <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                                {rec.partName}
                              </td>
                            )}

                            {visibleColumns.quantity && (
                              <td className="py-3 px-4 text-center font-mono font-black text-cyan-600 dark:text-cyan-400 whitespace-nowrap">
                                {rec.quantity} {rec.unit}
                              </td>
                            )}

                            {visibleColumns.addedBy && (
                              <td className="py-3 px-4 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                                <span className="flex items-center gap-1">
                                  <User className="w-3 h-3 text-slate-400" />
                                  <span>{rec.addedBy || 'Técnico'}</span>
                                </span>
                              </td>
                            )}

                            {visibleColumns.notes && (
                              <td className="py-3 px-4 text-slate-500 dark:text-zinc-400 text-[11px] max-w-[200px] truncate">
                                {rec.notes || '—'}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CONSUMPTION BY VEHICLE / PLACA */}
          {activeTab === 'consumption_by_vehicle' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-black text-amber-900 dark:text-amber-200 uppercase tracking-wide flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Consumo Agrupado por Vehículo en {periodSubtitle}</span>
                  </h4>
                  <p className="text-xs text-amber-700/90 dark:text-amber-300/80 mt-0.5">
                    Consulta qué refacciones y materiales exactos se instalaron en cada automóvil o placa durante la fecha seleccionada.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-black px-3 py-1 rounded-xl bg-amber-600 text-white shadow-2xs">
                    {vehicleAggregatedUsage.length} vehículos atendidos
                  </span>
                </div>
              </div>

              {vehicleAggregatedUsage.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-400">
                  <Car className="w-10 h-10 mx-auto mb-2 opacity-30 text-amber-500" />
                  <p className="font-semibold text-sm text-slate-700 dark:text-zinc-300">
                    No se registraron vehículos con piezas en {periodSubtitle}
                  </p>
                  <p className="text-xs mt-1 text-slate-500 dark:text-zinc-400">
                    Prueba cambiando el día con el selector o pulsando "Hoy" / "Esta Semana".
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {vehicleAggregatedUsage.map((veh) => (
                    <div
                      key={veh.plate}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-sm px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 flex items-center gap-1.5">
                              <Car className="w-3.5 h-3.5 text-amber-600" />
                              <span>{veh.plate}</span>
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                              {veh.tasks.length} orden(es)
                            </span>
                          </div>

                          <span className="font-mono font-black text-xs px-2.5 py-0.5 rounded-full bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-200 border border-cyan-300 dark:border-cyan-800">
                            {veh.totalUnits} piezas ({veh.distinctPartsCount} tipos)
                          </span>
                        </div>

                        {/* Associated Tasks */}
                        <div className="mb-3 text-[11px] text-slate-500 dark:text-zinc-400 flex flex-wrap gap-1">
                          {veh.tasks.map((t) => (
                            <span key={t.id} className="bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md truncate max-w-xs">
                              {t.title}
                            </span>
                          ))}
                        </div>

                        {/* List of installed parts */}
                        <div className="space-y-1.5 border-t border-slate-100 dark:border-zinc-800/80 pt-2 text-xs">
                          {veh.partsList.map((p, pIdx) => (
                            <div
                              key={pIdx}
                              className="flex items-center justify-between py-1 px-2 rounded-lg bg-slate-50 dark:bg-zinc-800/50"
                            >
                              <div className="flex items-center gap-2 truncate pr-2">
                                <span className="font-mono text-[10px] font-bold bg-slate-200 dark:bg-zinc-700 px-1.5 py-0.2 rounded text-slate-700 dark:text-zinc-300">
                                  {p.code}
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                                  {p.name}
                                </span>
                                {p.notes && (
                                  <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                                    ({p.notes})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0 font-mono">
                                <span className="font-black text-cyan-600 dark:text-cyan-400">
                                  x{p.quantity} {p.unit}
                                </span>
                                <span className="text-[10px] text-slate-400 font-sans hidden sm:inline">
                                  por {p.addedBy || 'Técnico'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CONSUMPTION BY TECHNICIAN */}
          {activeTab === 'consumption_by_tech' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-black text-indigo-900 dark:text-indigo-200 uppercase tracking-wide flex items-center gap-1.5">
                    <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Consumo Agrupado por Técnico en {periodSubtitle}</span>
                  </h4>
                  <p className="text-xs text-indigo-700/90 dark:text-indigo-300/80 mt-0.5">
                    Refacciones retiradas de almacén e instaladas en órdenes por cada mecánico del taller.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-black px-3 py-1 rounded-xl bg-indigo-600 text-white shadow-2xs">
                    {technicianAggregatedUsage.length} técnicos con registros
                  </span>
                </div>
              </div>

              {technicianAggregatedUsage.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-400">
                  <User className="w-10 h-10 mx-auto mb-2 opacity-30 text-indigo-500" />
                  <p className="font-semibold text-sm text-slate-700 dark:text-zinc-300">
                    No hay registros de instalación por técnico en {periodSubtitle}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {technicianAggregatedUsage.map((tech) => (
                    <div
                      key={tech.techName}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xs"
                    >
                      <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xs">
                            {(tech.techName || 'T').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-sm text-slate-900 dark:text-white block">
                              {tech.techName}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                              {tech.vehiclesCount} vehículos &bull; {tech.ordersCount} órdenes
                            </span>
                          </div>
                        </div>

                        <span className="font-mono font-black text-xs px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-800">
                          {tech.totalUnits} piezas instaladas
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs max-h-48 overflow-y-auto pr-1">
                        {tech.partsList.map((p, pIdx) => (
                          <div
                            key={pIdx}
                            className="flex items-center justify-between py-1 px-2 rounded-lg bg-slate-50 dark:bg-zinc-800/50"
                          >
                            <div className="flex items-center gap-1.5 truncate pr-2">
                              {p.plate && (
                                <span className="font-mono text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                  {p.plate}
                                </span>
                              )}
                              <span className="font-medium text-slate-800 dark:text-zinc-200 truncate">
                                {p.name}
                              </span>
                            </div>
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                              x{p.quantity} {p.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: INVENTORY & STOCK */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              {/* Controls bar inside inventory */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800 shadow-2xs">
                {/* Stock status filter chips */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-zinc-800 p-1 rounded-xl flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStockFilter('all')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                      stockFilter === 'all'
                        ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900'
                    }`}
                  >
                    Todos ({allowedParts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter('used_in_period')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                      stockFilter === 'used_in_period'
                        ? 'bg-cyan-600 text-white shadow-2xs'
                        : 'text-cyan-700 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40'
                    }`}
                    title={`Ver solo piezas que se usaron en ${periodSubtitle}`}
                  >
                    ⚡ Usadas en {periodSubtitle} ({periodMetrics.uniqueParts})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter('zero')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                      stockFilter === 'zero'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                    }`}
                  >
                    Agotados ({kpis.outOfStockCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter('low')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                      stockFilter === 'low'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                    }`}
                  >
                    Bajos ≤ 5 ({kpis.lowStockCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter('healthy')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                      stockFilter === 'healthy'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    En Stock ({kpis.healthyStockCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockFilter('duplicates')}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      stockFilter === 'duplicates'
                        ? 'bg-violet-600 text-white shadow-2xs'
                        : 'text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/40'
                    }`}
                    title="Ver códigos duplicados marcados como no usados"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Duplicados ({kpis.duplicateCount})</span>
                  </button>
                </div>

                {/* Sort Option */}
                <div className="flex items-center gap-1.5 text-xs">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-[11px] text-slate-500 font-semibold">Ordenar:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="py-1.5 px-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="period_used">Mayor Consumo en Periodo</option>
                    <option value="stock_asc">Menor Stock Primero</option>
                    <option value="stock_desc">Mayor Stock Primero</option>
                    <option value="name_asc">Nombre (A - Z)</option>
                    <option value="code_asc">Clave / Código (A - Z)</option>
                    <option value="most_used">Mayor Consumo Histórico</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-bold uppercase text-[10px] tracking-wider">
                        {visibleColumns.index && <th className="py-3 px-4 w-12 text-center">#</th>}
                        {visibleColumns.code && <th className="py-3 px-4">Clave / Código</th>}
                        {visibleColumns.name && <th className="py-3 px-4">Pieza / Descripción</th>}
                        {visibleColumns.category && <th className="py-3 px-4">Categoría</th>}
                        {visibleColumns.stock && <th className="py-3 px-4 text-right">Stock Actual</th>}
                        <th className="py-3 px-4 text-right">Precio / Valor</th>
                        <th className="py-3 px-4 text-center">Estado</th>
                        {visibleColumns.quantity && (
                          <th className="py-3 px-4 text-center">Uso en {periodSubtitle}</th>
                        )}
                        <th className="py-3 px-4 text-right">Consumo Histórico</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                      {displayedParts.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                            <Boxes className="w-10 h-10 mx-auto mb-2 opacity-30" />
                            <p className="font-semibold text-sm">No se encontraron piezas con los filtros aplicados</p>
                            <p className="text-xs mt-1">Prueba cambiando la búsqueda o seleccionando "Todos"</p>
                          </td>
                        </tr>
                      ) : (
                        displayedParts.map((p, idx) => {
                          const isDuplicate = Boolean(p.isDuplicateCode);
                          const stock = Number(p.stock) || 0;
                          const codeKey = (p.code || '').trim().toUpperCase();
                          const usage = kpis.usageByPartCode.get(codeKey);
                          const totalUsed = usage ? usage.totalQuantity : 0;
                          const periodItem = periodAggregatedUsage.find((item) => item.partCode === codeKey);
                          const periodUsed = periodItem ? periodItem.totalQuantity : 0;

                          const isZero = !isDuplicate && stock <= 0;
                          const isLow = !isDuplicate && stock > 0 && stock <= 5;

                          return (
                            <tr
                              key={p.id}
                              className={`hover:bg-slate-50/80 dark:hover:bg-zinc-800/50 transition-colors ${
                                isDuplicate
                                  ? 'bg-violet-500/10'
                                  : isZero
                                  ? 'bg-rose-500/5'
                                  : isLow
                                  ? 'bg-amber-500/5'
                                  : ''
                              }`}
                            >
                              {visibleColumns.index && (
                                <td className="py-3 px-4 text-center text-slate-400 font-mono text-[11px]">
                                  {idx + 1}
                                </td>
                              )}

                              {visibleColumns.code && (
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`font-mono font-bold px-2 py-0.5 rounded-md border ${
                                      isDuplicate
                                        ? 'bg-violet-100 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-600/60'
                                        : 'text-slate-900 dark:text-white bg-slate-100 dark:bg-zinc-800 border-slate-200 dark:border-zinc-700'
                                    }`}
                                  >
                                    {p.code || 'S/C'}
                                  </span>
                                </td>
                              )}

                              {visibleColumns.name && (
                                <td className="py-3 px-4">
                                  <div
                                    className={`font-bold ${
                                      isDuplicate ? 'text-violet-900 dark:text-violet-200' : 'text-slate-900 dark:text-white'
                                    }`}
                                  >
                                    {p.name}
                                  </div>
                                  {isDuplicate && p.primaryPartCode && (
                                    <div className="text-[10px] font-bold text-violet-700 dark:text-violet-300 mt-0.5">
                                      Usar código activo: <span className="font-mono">{p.primaryPartCode}</span>
                                    </div>
                                  )}
                                  {!isDuplicate && p.lastStockAddedAt && (
                                    <div className="text-[10px] font-medium text-cyan-700 dark:text-cyan-400 mt-0.5">
                                      Últ. ingreso:{' '}
                                      <span className="font-mono">
                                        {new Date(p.lastStockAddedAt).toLocaleString('es-ES', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          year: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                          hour12: true
                                        })}
                                      </span>
                                      {p.lastStockAddedQty ? ` (+${p.lastStockAddedQty})` : ''}
                                    </div>
                                  )}
                                  {p.description && (
                                    <div className="text-[11px] text-slate-400 dark:text-zinc-500 line-clamp-1">
                                      {p.description}
                                    </div>
                                  )}
                                </td>
                              )}

                              {visibleColumns.category && (
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
                                    <Tag className="w-3 h-3 text-slate-400" />
                                    <span>{p.category || 'General'}</span>
                                  </span>
                                </td>
                              )}

                              {visibleColumns.stock && (
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  {isDuplicate ? (
                                    <span className="text-[11px] font-bold text-violet-600 dark:text-violet-300">
                                      No usado
                                    </span>
                                  ) : (
                                    <div className="flex items-center justify-end gap-1.5">
                                      <span
                                        className={`font-mono text-sm font-black ${
                                          isZero
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : isLow
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : 'text-emerald-700 dark:text-emerald-400'
                                        }`}
                                      >
                                        {stock}
                                      </span>
                                      <span className="text-[10px] text-slate-400 font-medium">{p.unit || 'pza'}</span>
                                    </div>
                                  )}
                                </td>
                              )}

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {isDuplicate ? (
                                  <span className="text-slate-300 dark:text-zinc-600 text-[11px]">—</span>
                                ) : Number(p.price || 0) > 0 ? (
                                  <div>
                                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-xs">
                                      ${Number(p.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </div>
                                    {stock > 0 && (
                                      <div className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
                                        Tot: ${(Number(p.price) * stock).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-300 dark:text-zinc-600 text-[11px]">Sin precio</span>
                                )}
                              </td>

                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                {isDuplicate ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-violet-600 text-white">
                                    <Copy className="w-3 h-3" />
                                    <span>DUPLICADO</span>
                                  </span>
                                ) : isZero ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>AGOTADO</span>
                                  </span>
                                ) : isLow ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                                    <span>BAJO ({stock})</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                    <span>En Stock</span>
                                  </span>
                                )}
                              </td>

                              {visibleColumns.quantity && (
                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  {periodUsed > 0 ? (
                                    <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-700">
                                      {periodUsed} {p.unit || 'pza'}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300 dark:text-zinc-600 text-[11px]">—</span>
                                  )}
                                </td>
                              )}

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {totalUsed > 0 ? (
                                  <div>
                                    <span className="font-mono font-bold text-slate-700 dark:text-zinc-300 text-xs">
                                      {totalUsed} {p.unit || 'pza'}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-slate-300 dark:text-zinc-600 text-[11px]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: URGENT REPLENISHMENT */}
          {activeTab === 'urgent_replenish' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-xs font-black text-rose-800 dark:text-rose-300 uppercase tracking-wide">
                    Hoja de Solicitud de Compra y Reposición Inmediata
                  </h3>
                  <p className="text-xs text-rose-700/90 dark:text-rose-400/90 mt-0.5">
                    Estas piezas tienen 5 o menos unidades en almacén físico. Reabastecer oportunamente para evitar paros
                    en reparaciones de vehículos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                >
                  Descargar Pedido Excel
                </button>
              </div>

              {urgentReplenishList.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-12 h-12 mx-auto mb-2 text-emerald-500" />
                  <h4 className="text-base font-bold">¡Inventario Saludable!</h4>
                  <p className="text-xs mt-1 text-emerald-700 dark:text-emerald-400">
                    No existen piezas con stock crítico o en cero. Todas las referencias cuentan con más de 5 unidades.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-bold uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4">Prioridad</th>
                          <th className="py-3 px-4">Clave</th>
                          <th className="py-3 px-4">Pieza</th>
                          <th className="py-3 px-4">Categoría</th>
                          <th className="py-3 px-4 text-center">Stock Actual</th>
                          <th className="py-3 px-4 text-right">Consumo Histórico</th>
                          <th className="py-3 px-4 text-right font-black text-rose-700 dark:text-rose-400">
                            Sugerencia Compra
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                        {urgentReplenishList.map((p) => {
                          const stock = Number(p.stock) || 0;
                          const isZero = stock <= 0;
                          const codeKey = (p.code || '').trim().toUpperCase();
                          const usage = kpis.usageByPartCode.get(codeKey);
                          const totalUsed = usage ? usage.totalQuantity : 0;
                          const suggested = isZero ? 15 : Math.max(12 - stock, 5);

                          return (
                            <tr
                              key={p.id}
                              className={isZero ? 'bg-rose-500/10' : 'bg-amber-500/5 hover:bg-amber-500/10'}
                            >
                              <td className="py-3 px-4 whitespace-nowrap">
                                {isZero ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white animate-pulse">
                                    <AlertTriangle className="w-3 h-3" />
                                    <span>URGENTE (AGOTADO)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                                    <span>CRÍTICO (≤ 5)</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {p.code || 'S/C'}
                              </td>

                              <td className="py-3 px-4">
                                <div className="font-bold text-slate-900 dark:text-white">{p.name}</div>
                                {p.description && (
                                  <div className="text-[10px] text-slate-400">{p.description}</div>
                                )}
                              </td>

                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-semibold">
                                  {p.category}
                                </span>
                              </td>

                              <td className="py-3 px-4 text-center font-mono font-black text-sm text-rose-600 dark:text-rose-400 whitespace-nowrap">
                                {stock} {p.unit || 'pza'}
                              </td>

                              <td className="py-3 px-4 text-right text-slate-500 dark:text-zinc-400 font-mono">
                                {totalUsed} {p.unit || 'pza'}
                              </td>

                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-rose-600 text-white font-mono shadow-xs">
                                  +{suggested} {p.unit || 'pza'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: CATEGORIES BREAKDOWN */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {kpis.categories.map((cat) => {
                const zeroStock = cat.zeroStock || 0;
                return (
                  <div
                    key={cat.category}
                    className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Tag className="w-4 h-4 text-indigo-500" />
                          <span>{cat.category}</span>
                        </span>
                        <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full">
                          {cat.count} ítems
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-slate-600 dark:text-zinc-300">
                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-zinc-800">
                          <span className="text-slate-500 dark:text-zinc-400">Unidades en Almacén:</span>
                          <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                            {cat.totalStock}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-slate-100 dark:border-zinc-800">
                          <span className="text-slate-500 dark:text-zinc-400">Agotadas (0 stock):</span>
                          <span
                            className={`font-bold font-mono ${
                              zeroStock > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            {zeroStock}
                          </span>
                        </div>

                        <div className="flex justify-between py-1">
                          <span className="text-slate-500 dark:text-zinc-400">Consumo Total OTs:</span>
                          <span className="font-bold font-mono text-cyan-600 dark:text-cyan-400">
                            {cat.unitsConsumed} unid.
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.category);
                        setActiveTab('inventory');
                      }}
                      className="mt-3 w-full py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-300 transition-colors cursor-pointer"
                    >
                      Filtrar piezas de esta categoría &rarr;
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SECTION 5: FOOTER SUMMARY */}
        <div className="px-5 sm:px-6 py-3 border-t border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Mostrando datos para: <strong className="text-indigo-600 dark:text-indigo-400">{periodSubtitle}</strong>
            </span>
            <span className="text-slate-300 dark:text-zinc-700">|</span>
            <span>
              <strong>{periodMetrics.totalUnits}</strong> unidades consumidas en{' '}
              <strong>{periodMetrics.uniqueOrders}</strong> OTs
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              {kpis.totalParts} repuestos catalogados &bull; {kpis.totalStockUnits} unidades físicas disponibles
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
