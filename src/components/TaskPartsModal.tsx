import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Package,
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Hash,
  Layers,
  Car,
  Pause,
  Camera,
  QrCode,
  Building2,
  PackagePlus,
  Copy,
  ArrowRight,
  Lock
} from 'lucide-react';
import {
  Task,
  Part,
  UsedPart,
  Technician,
  UserRole,
  isFernandoRosalesUser,
  filterPartsForUser
} from '../types';
import { isTaskCompleted } from '../utils/formatters';
import { PartQrScannerModal } from './PartQrScannerModal';

interface TaskPartsModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task | null;
  catalogParts?: Part[];
  partsCatalog?: Part[];
  fullCatalog?: Part[];
  technicians?: Technician[];
  activeTechName?: string;
  activeTechId?: string;
  userRole?: UserRole;
  onSaveUsedParts: (taskId: string, usedParts: UsedPart[], authorName?: string) => Promise<void>;
  onAddNewPartToCatalog?: (part: Partial<Part>) => Promise<void | Part>;
  onRequestPause?: (task: Task, defaultReason?: string, defaultCategory?: string) => void;
}

const WAREHOUSE_PRESETS = [
  'Otra Bodega',
  'Bodega Central',
  'Bodega Externa',
  'Compra Local / Proveedor'
];

export const TaskPartsModal: React.FC<TaskPartsModalProps> = ({
  isOpen,
  onClose,
  task,
  catalogParts,
  partsCatalog,
  fullCatalog,
  activeTechName,
  activeTechId,
  userRole,
  onSaveUsedParts,
  onRequestPause
}) => {
  if (!isOpen || !task) return null;

  const isFernando = isFernandoRosalesUser(activeTechId, activeTechName);
  const isAdmin =
    userRole === 'admin' ||
    (!activeTechId && (activeTechName === 'Administrador' || activeTechName === 'Admin'));
  const isOrderClosed = isTaskCompleted(task.status);

  // Resolve internal parts catalog filtered according to user permissions
  const effectiveCatalog: Part[] = useMemo(() => {
    const raw =
      Array.isArray(catalogParts) && catalogParts.length > 0
        ? catalogParts
        : Array.isArray(partsCatalog) && partsCatalog.length > 0
        ? partsCatalog
        : [];
    return filterPartsForUser(raw, isAdmin ? 'admin' : 'tecnico', activeTechId, activeTechName);
  }, [catalogParts, partsCatalog, isAdmin, activeTechId, activeTechName]);

  // Local state of parts registered for this task (internal + external)
  const [usedParts, setUsedParts] = useState<UsedPart[]>(task.usedParts || []);
  const [activeTab, setActiveTab] = useState<'catalog' | 'external'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [isSaving, setIsSaving] = useState(false);
  const [stockLimitAlert, setStockLimitAlert] = useState<string>('');
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);

  // Per-row quick quantity draft in catalog list (defaults to 1)
  const [catalogQtyDrafts, setCatalogQtyDrafts] = useState<Record<string, number>>({});

  // Initial INTERNAL parts on this task before current edit session (to compute exact stock delta)
  const initialInternalUsedPartsMap = useMemo(() => {
    const map = new Map<string, number>();
    if (task && Array.isArray(task.usedParts)) {
      task.usedParts.forEach((p) => {
        if (p.source === 'external') return;
        const code = (p.code || '').trim().toUpperCase();
        if (code) {
          map.set(code, (map.get(code) || 0) + Number(p.quantity || 0));
        }
      });
    }
    return map;
  }, [task?.id, task?.usedParts]);

  // External warehouse ("Otras Piezas") form fields — available to BOTH Admin and Técnico
  const [extName, setExtName] = useState('');
  const [extWarehouse, setExtWarehouse] = useState('Otra Bodega');
  const [extCode, setExtCode] = useState('');
  const [extQty, setExtQty] = useState(1);
  const [extUnit, setExtUnit] = useState('pza');
  const [extNotes, setExtNotes] = useState('');
  const [extError, setExtError] = useState('');
  const [extAddedBanner, setExtAddedBanner] = useState('');

  // Helper to compute available remaining stock for an internal catalog part considering current modal draft
  const getPartStockAvailability = (part: Part) => {
    const code = (part.code || '').trim().toUpperCase();
    const initialInOrder = initialInternalUsedPartsMap.get(code) || 0;
    const itemInCurrentModal = usedParts.find(
      (up) =>
        up.source !== 'external' &&
        ((up.partId && up.partId === part.id) || (up.code || '').trim().toUpperCase() === code)
    );
    const currentInModal = itemInCurrentModal ? Number(itemInCurrentModal.quantity || 0) : 0;
    const catStock = Number(part.stock !== undefined ? part.stock : 0);
    const maxAllowedForOrder = Math.max(0, catStock + initialInOrder);
    const remainingAvailable = Math.max(0, maxAllowedForOrder - currentInModal);
    return {
      catStock,
      initialInOrder,
      currentInModal,
      maxAllowedForOrder,
      remainingAvailable,
      isExhausted: remainingAvailable <= 0
    };
  };

  // Sync state whenever task changes
  useEffect(() => {
    if (task) {
      setUsedParts(task.usedParts || []);
      setStockLimitAlert('');
      setExtAddedBanner('');
      setCatalogQtyDrafts({});
    }
  }, [task]);

  // Categories available in the internal catalog
  const categories = useMemo(() => {
    if (isFernando) {
      return ['Todas', 'Industrial'];
    }
    const set = new Set<string>();
    const base = ['Filtros', 'Frenos', 'Fluidos', 'Motor', 'Eléctrico', 'Suspensión', 'Transmisión', 'General'];
    if (isAdmin) {
      base.push('Industrial');
    }
    base.forEach((c) => set.add(c));
    effectiveCatalog.forEach((p) => {
      if (p.category) {
        if (!isAdmin && p.category.trim().toLowerCase() === 'industrial') return;
        set.add(p.category);
      }
    });
    return ['Todas', ...Array.from(set)];
  }, [effectiveCatalog, isFernando, isAdmin]);

  // Filtered internal catalog parts
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return effectiveCatalog.filter((p) => {
      const matchCat = selectedCategory === 'Todas' || p.category === selectedCategory;
      const matchQuery =
        !q ||
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.primaryPartCode && p.primaryPartCode.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q));
      return matchCat && matchQuery;
    });
  }, [effectiveCatalog, searchQuery, selectedCategory]);

  // Split usedParts for clear display counts
  const internalUsedParts = useMemo(
    () => usedParts.map((item, idx) => ({ item, idx })).filter(({ item }) => item.source !== 'external'),
    [usedParts]
  );
  const externalUsedParts = useMemo(
    () => usedParts.map((item, idx) => ({ item, idx })).filter(({ item }) => item.source === 'external'),
    [usedParts]
  );

  // Add part from internal catalog (via list button OR via QR scanner)
  const handleAddFromCatalog = (part: Part, qty = 1) => {
    if (isOrderClosed) return;
    setStockLimitAlert('');
    const code = part.code.trim().toUpperCase();
    const availability = getPartStockAvailability(part);

    if (availability.remainingAvailable < qty) {
      setStockLimitAlert(
        `No hay suficiente stock de [${part.code}]. Existencias disponibles en bodega interna: ${availability.remainingAvailable}.`
      );
      return;
    }

    const existingIndex = usedParts.findIndex(
      (up) =>
        up.source !== 'external' &&
        ((up.partId && up.partId === part.id) || (up.code || '').trim().toUpperCase() === code)
    );

    const currentUser = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');
    const now = new Date().toISOString();

    if (existingIndex !== -1) {
      const updated = [...usedParts];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + qty,
        source: 'internal',
        addedAt: now
      };
      setUsedParts(updated);
    } else {
      const newItem: UsedPart = {
        id: `up-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        partId: part.id,
        code,
        name: part.name,
        quantity: qty,
        unit: part.unit || 'pza',
        notes: '',
        source: 'internal',
        addedAt: now,
        addedBy: currentUser
      };
      setUsedParts((prev) => [...prev, newItem]);
    }

    // Reset inline draft qty back to 1
    setCatalogQtyDrafts((prev) => ({ ...prev, [part.id]: 1 }));
  };

  // Add part from OTHER WAREHOUSE ("Otras Piezas") — does NOT touch internal catalog or stock
  const handleAddExternalPart = (e: React.FormEvent) => {
    e.preventDefault();
    if (isOrderClosed) return;
    setExtError('');
    setExtAddedBanner('');

    const cleanName = extName.trim();
    const cleanWarehouse = extWarehouse.trim() || 'Otra Bodega';
    const cleanCode = extCode.trim().toUpperCase() || 'EXT';

    if (!cleanName) {
      setExtError('Escribe el nombre o descripción de la pieza.');
      return;
    }
    if (extQty <= 0) {
      setExtError('La cantidad debe ser mayor a cero.');
      return;
    }

    const currentUser = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');
    const now = new Date().toISOString();

    // Merge if identical external piece + same warehouse + same code already exists in order
    const existingIndex = usedParts.findIndex(
      (up) =>
        up.source === 'external' &&
        up.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        (up.warehouseName || 'Otra Bodega').trim().toLowerCase() === cleanWarehouse.toLowerCase() &&
        (up.code || 'EXT').trim().toUpperCase() === cleanCode
    );

    if (existingIndex !== -1) {
      const updated = [...usedParts];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + extQty,
        notes: extNotes.trim() || updated[existingIndex].notes,
        addedAt: now
      };
      setUsedParts(updated);
    } else {
      const newItem: UsedPart = {
        id: `up-ext-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        code: cleanCode,
        name: cleanName,
        quantity: extQty,
        unit: extUnit || 'pza',
        notes: extNotes.trim(),
        source: 'external',
        warehouseName: cleanWarehouse,
        addedAt: now,
        addedBy: currentUser
      };
      setUsedParts((prev) => [...prev, newItem]);
    }

    setExtAddedBanner(`Agregada: ${cleanName} (x${extQty} ${extUnit}) — ${cleanWarehouse}`);
    setExtName('');
    setExtCode('');
    setExtQty(1);
    setExtNotes('');
  };

  // Update quantity of a registered used part
  const handleUpdateQty = (index: number, delta: number) => {
    if (isOrderClosed) return;
    setStockLimitAlert('');
    const targetItem = usedParts[index];
    const isExternal = targetItem.source === 'external';
    const code = (targetItem.code || '').trim().toUpperCase();

    // Only enforce warehouse stock cap for INTERNAL parts
    if (!isExternal && delta > 0) {
      const catPart = effectiveCatalog.find(
        (p) => (targetItem.partId && p.id === targetItem.partId) || p.code.trim().toUpperCase() === code
      );
      if (catPart) {
        const initialInOrder = initialInternalUsedPartsMap.get(code) || 0;
        const catStock = Number(catPart.stock !== undefined ? catPart.stock : 0);
        const maxAllowed = Math.max(0, catStock + initialInOrder);
        if (targetItem.quantity + delta > maxAllowed) {
          setStockLimitAlert(
            `No puedes agregar más piezas de [${catPart.code}]. En bodega interna solo quedan ${catStock} (máximo disponible para esta orden: ${maxAllowed}).`
          );
          return;
        }
      }
    }

    const updated = [...usedParts];
    const newQty = updated[index].quantity + delta;
    if (newQty <= 0) {
      handleRemovePart(index);
    } else {
      updated[index] = { ...updated[index], quantity: newQty };
      setUsedParts(updated);
    }
  };

  // Remove a part
  const handleRemovePart = (index: number) => {
    if (isOrderClosed) return;
    setStockLimitAlert('');
    setUsedParts((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Submit and save
  const handleSave = async () => {
    if (isOrderClosed) return;
    setIsSaving(true);
    try {
      const author = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');
      await onSaveUsedParts(task.id, usedParts, author);
      onClose();
    } catch (err) {
      console.error('Error saving used parts:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const hasInternalZeroStockWarning = internalUsedParts.some(({ item }) => {
    const code = (item.code || '').trim().toUpperCase();
    const catPart = effectiveCatalog.find(
      (p) => (item.partId && p.id === item.partId) || (p.code || '').trim().toUpperCase() === code
    );
    if (!catPart) return false;
    const initialQty = initialInternalUsedPartsMap.get(code) || 0;
    const currentStock = catPart.stock !== undefined ? Number(catPart.stock) : 0;
    return Math.max(0, currentStock + initialQty - item.quantity) === 0;
  });

  return (
    <div
      id="task-parts-modal-backdrop"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        id="task-parts-modal-container"
        className="relative w-full max-w-5xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[93vh]"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Piezas Utilizadas
                </span>
                {task.licensePlate && (
                  <span className="text-xs font-black px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 tracking-wider shadow-sm flex items-center gap-1 font-mono">
                    <Car className="w-3.5 h-3.5" />
                    {task.licensePlate}
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-white truncate mt-0.5">
                {task.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isOrderClosed ? (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 font-bold text-xs flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Orden Cerrada • Solo Lectura</span>
              </span>
            ) : (
              <button
                type="button"
                id="open-qr-scanner-header-btn"
                onClick={() => setIsQrScannerOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
                title="Abrir la cámara para escanear el QR de una pieza y elegir la cantidad"
              >
                <Camera className="w-4 h-4" />
                <span>Escanear QR</span>
              </button>
            )}

            <button
              id="close-parts-modal-btn"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
              title="Cerrar ventana"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {isOrderClosed && (
          <div className="px-5 py-3 bg-amber-500/15 border-b border-amber-500/40 text-amber-200 text-xs font-bold flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Esta orden de trabajo ya fue cerrada. Está en modo solo lectura: nadie (ni administrador ni técnico) puede agregar, quitar o modificar piezas.
            </span>
          </div>
        )}

        {/* Modal Body: Split Layout */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Internal Warehouse (Catalog + QR) & Other Warehouse ("Otras Piezas") */}
          {!isOrderClosed && (
          <div className="lg:col-span-7 flex flex-col gap-3.5">
            {/* Tabs Selector */}
            <div className="grid grid-cols-2 bg-slate-800/80 p-1 rounded-xl border border-slate-700/60 gap-1">
              <button
                type="button"
                id="tab-catalog-btn"
                onClick={() => setActiveTab('catalog')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === 'catalog'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <span className="truncate">Bodega Interna ({effectiveCatalog.length})</span>
              </button>
              <button
                type="button"
                id="tab-external-parts-btn"
                onClick={() => setActiveTab('external')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  activeTab === 'external'
                    ? 'bg-cyan-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700/50'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Otras Piezas (Otra Bodega)
                  {externalUsedParts.length > 0 ? ` • ${externalUsedParts.length}` : ''}
                </span>
              </button>
            </div>

            {/* TAB 1: INTERNAL WAREHOUSE CATALOG + QR SCANNER */}
            {activeTab === 'catalog' && (
              <div className="flex flex-col gap-3">
                {/* Quick QR Scan Banner + Search Input */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      id="search-parts-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por Clave (ej: FLT-001) o Nombre..."
                      className="w-full bg-slate-800/90 border border-slate-700 rounded-xl pl-10 pr-14 py-2.5 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                      >
                        Limpiar
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    id="open-qr-scanner-inline-btn"
                    onClick={() => setIsQrScannerOpen(true)}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/40 text-indigo-200 border border-indigo-400/50 font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer shrink-0"
                  >
                    <QrCode className="w-4 h-4 text-indigo-300" />
                    <span>Cámara QR</span>
                  </button>
                </div>

                {/* Stock limit alert if triggered */}
                {stockLimitAlert && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{stockLimitAlert}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStockLimitAlert('')}
                      className="text-[11px] text-rose-300 hover:text-white underline font-semibold cursor-pointer"
                    >
                      Entendido
                    </button>
                  </div>
                )}

                {/* Category filters */}
                {categories.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1 rounded-lg shrink-0 font-medium transition-colors cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-slate-700 text-amber-400 border border-amber-500/40'
                            : 'bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {/* Catalog items list */}
                <div className="flex flex-col gap-2 max-h-[370px] overflow-y-auto pr-1">
                  {filteredCatalog.length === 0 ? (
                    <div className="p-8 text-center bg-slate-800/30 rounded-xl border border-dashed border-slate-700">
                      <Package className="w-8 h-8 text-slate-500 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-300">
                        No se encontraron piezas en nuestra bodega interna
                      </p>
                      <p className="text-xs text-slate-400 mt-1 mb-3">
                        ¿La pieza viene de otra bodega? Regístrala en el apartado de Otras Piezas.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setExtName(searchQuery.trim());
                          setActiveTab('external');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition-colors cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Registrar en Otras Piezas (Otra Bodega)
                      </button>
                    </div>
                  ) : (
                    filteredCatalog.map((part) => {
                      const isDuplicate = Boolean(part.isDuplicateCode);
                      const linkedPrimaryPart = isDuplicate
                        ? effectiveCatalog.find(
                            (p) =>
                              !p.isDuplicateCode &&
                              ((part.primaryPartId && p.id === part.primaryPartId) ||
                                (part.primaryPartCode &&
                                  p.code.trim().toUpperCase() === part.primaryPartCode.trim().toUpperCase()))
                          )
                        : undefined;
                      const primaryCodeLabel = linkedPrimaryPart?.code || part.primaryPartCode || '';

                      const availability = getPartStockAvailability(part);
                      const isOutOfStock = !isDuplicate && availability.remainingAvailable <= 0;
                      const alreadyUsed = usedParts.find(
                        (up) =>
                          up.source !== 'external' &&
                          ((up.partId && up.partId === part.id) ||
                            (up.code || '').trim().toUpperCase() === (part.code || '').trim().toUpperCase())
                      );
                      const rowQty = Math.min(
                        Math.max(1, catalogQtyDrafts[part.id] || 1),
                        Math.max(1, availability.remainingAvailable)
                      );

                      return (
                        <div
                          key={part.id}
                          className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border transition-colors gap-2.5 ${
                            isDuplicate
                              ? 'bg-violet-950/45 border-violet-500/60 hover:border-violet-400'
                              : isOutOfStock
                              ? 'bg-slate-900/90 border-rose-500/40 opacity-85'
                              : 'bg-slate-800/60 border-slate-700/70 hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`font-mono text-xs font-bold px-2 py-0.5 rounded border ${
                                  isDuplicate
                                    ? 'bg-violet-900/80 text-violet-200 border-violet-400/60'
                                    : 'bg-slate-900 text-amber-400 border-amber-500/30'
                                }`}
                              >
                                {part.code}
                              </span>
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded font-medium ${
                                  isDuplicate
                                    ? 'bg-violet-900/50 text-violet-200 border border-violet-500/30'
                                    : 'bg-slate-700/60 text-slate-300'
                                }`}
                              >
                                {part.category || 'General'}
                              </span>

                              {isDuplicate ? (
                                <>
                                  <span className="text-[11px] font-black px-2 py-0.5 rounded text-violet-100 bg-violet-600/40 border border-violet-400/50 flex items-center gap-1">
                                    <Copy className="w-3 h-3 text-violet-200" />
                                    Código Duplicado • No Usado
                                  </span>
                                  {primaryCodeLabel && (
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 flex items-center gap-1">
                                      <ArrowRight className="w-3 h-3" />
                                      Usar: {primaryCodeLabel}
                                    </span>
                                  )}
                                </>
                              ) : isOutOfStock ? (
                                <span className="text-[11px] font-black px-2 py-0.5 rounded text-rose-300 bg-rose-950/80 border border-rose-500/50 flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3 text-rose-400" />
                                  Agotado (0 {part.unit || 'pza'})
                                </span>
                              ) : availability.remainingAvailable <= 3 ? (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded text-amber-300 bg-amber-950/70 border border-amber-500/40 flex items-center gap-1">
                                  <AlertCircle className="w-3 h-3 text-amber-400" />
                                  Poco stock: {availability.remainingAvailable} {part.unit || 'pza'}
                                </span>
                              ) : (
                                <span className="text-[11px] px-2 py-0.5 rounded font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/30">
                                  Stock: {availability.remainingAvailable} {part.unit || 'pza'}
                                </span>
                              )}

                              {alreadyUsed && (
                                <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                                  En orden: {alreadyUsed.quantity}
                                </span>
                              )}
                            </div>
                            <h4
                              className={`text-sm font-bold mt-1 break-words leading-snug ${
                                isDuplicate ? 'text-violet-100' : 'text-slate-100'
                              }`}
                            >
                              {part.name}
                            </h4>
                            {part.description && (
                              <p
                                className={`text-xs break-words mt-0.5 leading-relaxed ${
                                  isDuplicate ? 'text-violet-200/70' : 'text-slate-400'
                                }`}
                              >
                                {part.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-1.5 shrink-0">
                            {isDuplicate ? (
                              linkedPrimaryPart ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCategory('Todas');
                                    setSearchQuery(linkedPrimaryPart.code);
                                  }}
                                  className="px-3 py-1.5 rounded-lg font-bold text-xs bg-emerald-600/25 hover:bg-emerald-500 text-emerald-200 hover:text-slate-950 border border-emerald-500/50 flex items-center gap-1 transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                                  title={`Ir al código activo [${linkedPrimaryPart.code}] que sí se utiliza para esta pieza`}
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                  <span>Ir a {linkedPrimaryPart.code}</span>
                                </button>
                              ) : (
                                <span
                                  className="px-2.5 py-1.5 rounded-lg font-bold text-xs bg-violet-900/50 text-violet-300 border border-violet-500/40 whitespace-nowrap"
                                  title="Este código está marcado como duplicado / no usado"
                                >
                                  No usado
                                </span>
                              )
                            ) : (
                              <>
                                {isOutOfStock && onRequestPause && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRequestPause(
                                        task,
                                        `Falta de refacción en almacén: Salida a comprar ${part.name} [${part.code}] por no haber existencias disponibles.`,
                                        'falta_pieza'
                                      );
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg font-bold text-xs bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                                    title="Pausar la orden de trabajo para salir a comprar esta pieza"
                                  >
                                    <Pause className="w-3 h-3 fill-current text-amber-400" />
                                    <span>Pausar</span>
                                  </button>
                                )}

                                {!isOutOfStock && (
                                  <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden">
                                    <button
                                      type="button"
                                      disabled={rowQty <= 1}
                                      onClick={() =>
                                        setCatalogQtyDrafts((prev) => ({
                                          ...prev,
                                          [part.id]: Math.max(1, rowQty - 1)
                                        }))
                                      }
                                      className="px-1.5 py-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                      title="Menos"
                                    >
                                      <Minus className="w-3 h-3" />
                                    </button>
                                    <span className="w-7 text-center text-xs font-mono font-bold text-white">
                                      {rowQty}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={rowQty >= availability.remainingAvailable}
                                      onClick={() =>
                                        setCatalogQtyDrafts((prev) => ({
                                          ...prev,
                                          [part.id]: Math.min(availability.remainingAvailable, rowQty + 1)
                                        }))
                                      }
                                      className="px-1.5 py-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                                      title="Más"
                                    >
                                      <Plus className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}

                                <button
                                  type="button"
                                  id={`add-catalog-part-${part.id}`}
                                  disabled={isOutOfStock}
                                  onClick={() => handleAddFromCatalog(part, rowQty)}
                                  className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 transition-all shadow-sm ${
                                    isOutOfStock
                                      ? 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed'
                                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 active:scale-95 cursor-pointer'
                                  }`}
                                  title={isOutOfStock ? 'No hay existencias disponibles en bodega interna' : 'Tomar del stock interno'}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  {isOutOfStock ? 'Agotado' : 'Usar'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: OTRAS PIEZAS (OTRA BODEGA — ADMIN Y TÉCNICO) */}
            {activeTab === 'external' && (
              <form
                onSubmit={handleAddExternalPart}
                className="flex flex-col gap-3.5 p-4 bg-cyan-950/20 rounded-xl border border-cyan-500/35"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-300 shrink-0 mt-0.5">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-cyan-200">
                      Otras Piezas — Sacadas de Otra Bodega
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      Escribe aquí las piezas traídas de otra bodega o proveedor externo. Tanto el{' '}
                      <strong>administrador</strong> como el <strong>técnico</strong> pueden anotarlas;{' '}
                      <span className="text-cyan-300 font-semibold">
                        no descuentan inventario de nuestra bodega interna
                      </span>
                      .
                    </p>
                  </div>
                </div>

                {extError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    {extError}
                  </div>
                )}

                {extAddedBanner && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>{extAddedBanner}</span>
                  </div>
                )}

                {/* Nombre / Descripción de la pieza */}
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    ¿Qué pieza es? (Nombre o Descripción) *
                  </label>
                  <input
                    type="text"
                    id="external-part-name-input"
                    value={extName}
                    onChange={(e) => setExtName(e.target.value)}
                    placeholder="Ej: Banda de alternador Gates, Retén de cigüeñal, Tornillo grado 8..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                    required
                  />
                </div>

                {/* Bodega de origen con botones rápidos */}
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Bodega de Origen / Procedencia
                  </label>
                  <input
                    type="text"
                    id="external-part-warehouse-input"
                    value={extWarehouse}
                    onChange={(e) => setExtWarehouse(e.target.value)}
                    placeholder="Ej: Bodega Central, Bodega Planta 2, Ferretería..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                    {WAREHOUSE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setExtWarehouse(preset)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                          extWarehouse === preset
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cantidad, Unidad y Código Opcional */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-200 mb-1">
                      Cantidad *
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setExtQty((q) => Math.max(1, q - 1))}
                        className="w-8 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        id="external-part-qty-input"
                        value={extQty}
                        onChange={(e) => setExtQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                        min="1"
                        className="w-full text-center bg-slate-900 border border-slate-700 rounded-lg px-2 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:border-cyan-400"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setExtQty((q) => q + 1)}
                        className="w-8 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-200 mb-1">
                      Unidad
                    </label>
                    <select
                      id="external-part-unit-select"
                      value={extUnit}
                      onChange={(e) => setExtUnit(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    >
                      <option value="pza">Pieza (pza)</option>
                      <option value="juego">Juego / Set</option>
                      <option value="par">Par</option>
                      <option value="kit">Kit</option>
                      <option value="litro">Litro (L)</option>
                      <option value="galón">Galón</option>
                      <option value="bote">Bote / Lata</option>
                      <option value="metro">Metro (m)</option>
                      <option value="pies">Pies (ft)</option>
                      <option value="yarda">Yarda (yd)</option>
                      <option value="rollo">Rollo</option>
                      <option value="tramo">Tramo</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-200 mb-1">
                      Clave / Ref. (Opcional)
                    </label>
                    <div className="relative">
                      <Hash className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        id="external-part-code-input"
                        value={extCode}
                        onChange={(e) => setExtCode(e.target.value)}
                        placeholder="Opcional (EXT)"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-8 pr-2.5 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Observaciones */}
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Observaciones / Notas (Opcional)
                  </label>
                  <input
                    type="text"
                    id="external-part-notes-input"
                    value={extNotes}
                    onChange={(e) => setExtNotes(e.target.value)}
                    placeholder="Ej: Autorizada por bodega central, recibo #4512..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <button
                  type="submit"
                  id="add-external-part-submit-btn"
                  className="mt-1 w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-98 cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  Agregar a Otras Piezas de la Orden
                </button>
              </form>
            )}
          </div>
          )}

          {/* Right Column: Registered Parts in this Work Order (Internal + External) */}
          <div className={`${isOrderClosed ? 'lg:col-span-12' : 'lg:col-span-5'} flex flex-col gap-3 bg-slate-800/40 p-4 rounded-xl border border-slate-700/80`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">Piezas en esta Orden</h4>
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                {usedParts.reduce((acc, curr) => acc + curr.quantity, 0)} unid.
              </span>
            </div>

            {/* Notice if any INTERNAL part in order will reach stock 0 */}
            {hasInternalZeroStockWarning && (
              <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span className="leading-snug">
                  <strong className="font-bold text-rose-200">Aviso de Stock en 0:</strong> Una o más piezas de bodega interna quedarán agotadas (0) al guardar.
                </span>
              </div>
            )}

            {/* List of registered used parts grouped by Internal vs External */}
            <div className="flex-1 overflow-y-auto max-h-[400px] flex flex-col gap-3 pr-1">
              {usedParts.length === 0 ? (
                <div className="p-6 text-center text-slate-400 my-auto">
                  <Package className="w-8 h-8 mx-auto mb-2 text-slate-500 opacity-60" />
                  <p className="text-xs font-medium text-slate-300">
                    Aún no hay piezas registradas en esta orden.
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Escanea un QR con la cámara, selecciona de nuestra bodega interna o registra piezas de otra bodega.
                  </p>
                </div>
              ) : (
                <>
                  {/* SUBSECTION A: INTERNAL WAREHOUSE PARTS */}
                  {internalUsedParts.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-400/90 px-1">
                        <span className="flex items-center gap-1">
                          <Package className="w-3 h-3" />
                          Bodega Interna ({internalUsedParts.length})
                        </span>
                        <span className="text-slate-500 font-semibold normal-case">Descuenta stock</span>
                      </div>

                      {internalUsedParts.map(({ item, idx }) => {
                        const code = (item.code || '').trim().toUpperCase();
                        const catPart = effectiveCatalog.find(
                          (p) => (item.partId && p.id === item.partId) || (p.code || '').trim().toUpperCase() === code
                        );
                        const initialQty = initialInternalUsedPartsMap.get(code) || 0;
                        const currentStock = catPart ? (catPart.stock !== undefined ? Number(catPart.stock) : 0) : null;
                        const maxAllowed = currentStock !== null ? Math.max(0, currentStock + initialQty) : 9999;
                        const remainingAfter = currentStock !== null ? Math.max(0, maxAllowed - item.quantity) : null;
                        const willBeZero = remainingAfter !== null && remainingAfter === 0;
                        const isMaxReached = currentStock !== null && item.quantity >= maxAllowed;

                        return (
                          <div
                            key={item.id || idx}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                              willBeZero
                                ? 'bg-rose-950/30 border-rose-500/50'
                                : 'bg-slate-900/90 border-slate-700/80'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded text-[11px] border border-amber-500/20">
                                  {item.code}
                                </span>
                                <span className="font-semibold text-slate-200 truncate">
                                  {item.name}
                                </span>
                                {willBeZero ? (
                                  <span className="text-[10px] font-black text-rose-300 bg-rose-950/80 px-1.5 py-0.5 rounded border border-rose-500/50 flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3 text-rose-400" />
                                    Quedará en 0
                                  </span>
                                ) : remainingAfter !== null ? (
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                      remainingAfter <= 3
                                        ? 'text-amber-300 bg-amber-950/60 border border-amber-500/30'
                                        : 'text-slate-400 bg-slate-800/80'
                                    }`}
                                  >
                                    Quedarán: {remainingAfter} {item.unit || 'pza'}
                                  </span>
                                ) : null}
                              </div>
                              {item.notes && (
                                <p className="text-[11px] text-slate-400 italic truncate mt-0.5">
                                  Nota: {item.notes}
                                </p>
                              )}
                              {item.addedBy && (
                                <p className="text-[10px] text-slate-500 mt-0.5">Por: {item.addedBy}</p>
                              )}
                            </div>

                            {/* Quantity Controls */}
                            {isOrderClosed ? (
                              <span className="px-2.5 py-1 rounded bg-slate-800 text-amber-300 font-mono font-bold shrink-0">
                                x{item.quantity} {item.unit || 'pza'}
                              </span>
                            ) : (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQty(idx, -1)}
                                  className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center transition-colors cursor-pointer"
                                  title="Disminuir"
                                >
                                  -
                                </button>
                                <span className="w-7 text-center font-bold text-white font-mono">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={isMaxReached}
                                  onClick={() => handleUpdateQty(idx, 1)}
                                  className={`w-6 h-6 rounded font-bold flex items-center justify-center transition-colors ${
                                    isMaxReached
                                      ? 'bg-slate-800/40 text-slate-600 cursor-not-allowed opacity-50'
                                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer'
                                  }`}
                                  title={isMaxReached ? 'No hay más unidades en bodega interna' : 'Aumentar'}
                                >
                                  +
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePart(idx)}
                                  className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors ml-1 cursor-pointer"
                                  title="Quitar pieza"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* SUBSECTION B: EXTERNAL / OTHER WAREHOUSE PARTS */}
                  {externalUsedParts.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-cyan-400 px-1 pt-1">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          Otras Piezas / Otra Bodega ({externalUsedParts.length})
                        </span>
                        <span className="text-slate-500 font-semibold normal-case">No afecta stock interno</span>
                      </div>

                      {externalUsedParts.map(({ item, idx }) => (
                        <div
                          key={item.id || idx}
                          className="p-2.5 rounded-lg border border-cyan-500/40 bg-cyan-950/25 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                {item.warehouseName || 'Otra Bodega'}
                              </span>
                              {item.code && item.code !== 'EXT' && (
                                <span className="font-mono font-bold text-slate-300 bg-slate-800 px-1.5 py-0.5 rounded text-[10px]">
                                  {item.code}
                                </span>
                              )}
                              <span className="font-semibold text-white break-words">
                                {item.name}
                              </span>
                            </div>
                            {item.notes && (
                              <p className="text-[11px] text-slate-300/90 italic truncate mt-0.5">
                                Nota: {item.notes}
                              </p>
                            )}
                            {item.addedBy && (
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                Por: {item.addedBy} • {item.unit || 'pza'}
                              </p>
                            )}
                          </div>

                          {/* Unlimited Quantity Controls for External Warehouse Parts */}
                          {isOrderClosed ? (
                            <span className="px-2.5 py-1 rounded bg-cyan-950 text-cyan-200 border border-cyan-500/30 font-mono font-bold shrink-0">
                              x{item.quantity} {item.unit || 'pza'}
                            </span>
                          ) : (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(idx, -1)}
                                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center transition-colors cursor-pointer"
                                title="Disminuir"
                              >
                                -
                              </button>
                              <span className="w-7 text-center font-bold text-cyan-200 font-mono">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(idx, 1)}
                                className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold flex items-center justify-center transition-colors cursor-pointer"
                                title="Aumentar"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePart(idx)}
                                className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 transition-colors ml-1 cursor-pointer"
                                title="Quitar pieza"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Subtotal / Summary */}
            {usedParts.length > 0 && (
              <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Bodega interna: <strong className="text-amber-300 font-mono">{internalUsedParts.length}</strong> • Otra bodega:{' '}
                  <strong className="text-cyan-300 font-mono">{externalUsedParts.length}</strong>
                </span>
                <span className="font-bold text-white font-mono">Total: {usedParts.length}</span>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            id="cancel-parts-modal-btn"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isOrderClosed ? 'Cerrar' : 'Cancelar'}
          </button>

          {!isOrderClosed && (
            <button
              type="button"
              id="save-used-parts-btn"
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs sm:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              {isSaving ? (
                <>Guardando...</>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Guardar Piezas en la Orden ({usedParts.length})
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Live Camera QR Scanner Modal */}
      <PartQrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        allowedCatalog={effectiveCatalog}
        fullCatalog={fullCatalog}
        getPartStockInfo={(part) => {
          const avail = getPartStockAvailability(part);
          return {
            remainingAvailable: avail.remainingAvailable,
            currentInOrder: avail.currentInModal,
            catStock: avail.catStock
          };
        }}
        onConfirmPart={(part, quantity) => {
          handleAddFromCatalog(part, quantity);
        }}
      />
    </div>
  );
};
