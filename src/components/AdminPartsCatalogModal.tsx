import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  Package,
  Search,
  Plus,
  Trash2,
  Edit2,
  AlertTriangle,
  CheckCircle2,
  Hash,
  Layers,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Tag,
  Boxes,
  PlusCircle,
  FileSpreadsheet,
  RotateCcw,
  QrCode,
  Copy,
  ArrowRight,
  DollarSign,
  History,
  Clock,
  Calendar,
  Save,
  TrendingUp,
  FileDown
} from 'lucide-react';
import { Part, PartStockEntry, UserRole, isFernandoRosalesUser, filterPartsForUser } from '../types';
import { PartQrModal } from './PartQrModal';
import { exportStockEntryHistoryToPdf } from '../utils/exportUtils';

function toLocalDateKey(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatPriceUsd(val?: number): string {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '$0.00';
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatEntryDateTime(iso?: string): { dateLabel: string; timeLabel: string; isToday: boolean } {
  if (!iso) return { dateLabel: 'Sin fecha', timeLabel: '', isToday: false };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { dateLabel: 'Sin fecha', timeLabel: '', isToday: false };
  const todayKey = toLocalDateKey(new Date().toISOString());
  const itemKey = toLocalDateKey(iso);
  const isToday = todayKey === itemKey;
  const dateLabel = isToday
    ? 'Hoy'
    : d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeLabel = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true });
  return { dateLabel, timeLabel, isToday };
}

interface AdminPartsCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  parts: Part[];
  userRole?: UserRole;
  activeTechId?: string;
  activeTechName?: string;
  onSavePart: (part: Partial<Part>) => Promise<void>;
  onDeletePart: (partId: string) => Promise<void>;
  onResetAllPartsStock?: () => Promise<void>;
  onOpenPartsReport?: () => void;
}

export const AdminPartsCatalogModal: React.FC<AdminPartsCatalogModalProps> = ({
  isOpen,
  onClose,
  parts = [],
  userRole = 'admin',
  activeTechId,
  activeTechName,
  onSavePart,
  onDeletePart,
  onResetAllPartsStock,
  onOpenPartsReport
}) => {
  if (!isOpen) return null;

  const isFernando = isFernandoRosalesUser(activeTechId, activeTechName);
  const isAdmin = userRole === 'admin' || (!activeTechId && (!userRole || userRole === 'admin'));

  // Filter parts strictly according to user permissions:
  // - Admin: all parts
  // - Fernando Rosales: ONLY Industrial parts
  // - Other technicians: CANNOT see Industrial parts
  const effectiveParts = useMemo(() => {
    return filterPartsForUser(parts, isAdmin ? 'admin' : 'tecnico', activeTechId, activeTechName);
  }, [parts, isAdmin, activeTechId, activeTechName]);

  const [sectionTab, setSectionTab] = useState<'catalog' | 'prices' | 'history'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [onlyZeroStock, setOnlyZeroStock] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<Part | null>(null);
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);
  const [isResettingStock, setIsResettingStock] = useState(false);

  // Prices section state (fast inline price editing & column sorting)
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);
  const [savedPriceId, setSavedPriceId] = useState<string | null>(null);
  const [onlyUnpriced, setOnlyUnpriced] = useState(false);
  const [priceSortKey, setPriceSortKey] = useState<'none' | 'stock' | 'price' | 'stockValue'>('none');
  const [priceSortDir, setPriceSortDir] = useState<'desc' | 'asc'>('desc');

  const handleTogglePriceSort = (key: 'stock' | 'price' | 'stockValue') => {
    if (priceSortKey !== key) {
      setPriceSortKey(key);
      setPriceSortDir('desc');
    } else if (priceSortDir === 'desc') {
      setPriceSortDir('asc');
    } else {
      setPriceSortKey('none');
    }
  };

  // Stock Entry History section state
  const todayDateStr = useMemo(() => toLocalDateKey(new Date().toISOString()), []);
  const [historySubView, setHistorySubView] = useState<'entries' | 'current_stock'>('entries');
  const [historyPeriod, setHistoryPeriod] = useState<'today' | 'yesterday' | 'specific_day' | 'week' | 'all'>('today');
  const [historySelectedDate, setHistorySelectedDate] = useState<string>(todayDateStr);
  const [quickEntryPartId, setQuickEntryPartId] = useState('');
  const [quickEntryQty, setQuickEntryQty] = useState<number>(1);
  const [quickEntryPrice, setQuickEntryPrice] = useState<string>('');
  const [quickEntryNote, setQuickEntryNote] = useState<string>('');
  const [isSavingQuickEntry, setIsSavingQuickEntry] = useState(false);
  const [quickEntryFeedback, setQuickEntryFeedback] = useState('');

  // Quick-linker state inside the "Códigos Duplicados (No Usados)" apartado
  const [dupTargetPartId, setDupTargetPartId] = useState('');
  const [dupPrimaryPartId, setDupPrimaryPartId] = useState('');
  const [isLinkingDup, setIsLinkingDup] = useState(false);
  const [dupLinkFeedback, setDupLinkFeedback] = useState('');

  // QR Label Modal State (single part or batch print)
  const [qrSinglePart, setQrSinglePart] = useState<Part | null>(null);
  const [isBatchQrModalOpen, setIsBatchQrModalOpen] = useState(false);

  // Active (non-duplicate) parts list for linking primary codes
  const activePartsList = useMemo(() => {
    return effectiveParts.filter((p) => !p.isDuplicateCode);
  }, [effectiveParts]);

  // Count how many parts are marked as duplicate / unused codes
  const duplicatePartsCount = useMemo(() => {
    return effectiveParts.filter((p) => Boolean(p.isDuplicateCode)).length;
  }, [effectiveParts]);

  // Count how many ACTIVE parts have zero stock (excludes unused duplicate codes)
  const zeroStockCount = useMemo(() => {
    return effectiveParts.filter(
      (p) => !p.isDuplicateCode && (p.stock !== undefined ? Number(p.stock) : 0) <= 0
    ).length;
  }, [effectiveParts]);

  // Pricing summary across active warehouse parts
  const pricingSummary = useMemo(() => {
    let totalInventoryValue = 0;
    let pricedCount = 0;
    let unpricedCount = 0;
    activePartsList.forEach((p) => {
      const price = Number(p.price || 0);
      const stock = Math.max(0, Number(p.stock || 0));
      if (price > 0) {
        pricedCount++;
        totalInventoryValue += price * stock;
      } else {
        unpricedCount++;
      }
    });
    return {
      totalInventoryValue,
      pricedCount,
      unpricedCount,
      totalActiveCount: activePartsList.length
    };
  }, [activePartsList]);

  // Filtered and sorted parts for the Prices section
  const priceFilteredParts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const filtered = effectiveParts.filter((p) => {
      if (onlyUnpriced && (Number(p.price || 0) > 0 || p.isDuplicateCode)) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    });

    if (priceSortKey === 'none') return filtered;

    const getMetric = (p: Part): number => {
      const stock = Math.max(0, Number(p.stock || 0));
      const price = Math.max(0, Number(p.price || 0));
      if (priceSortKey === 'stock') return p.isDuplicateCode ? -1 : stock;
      if (priceSortKey === 'price') return price;
      return p.isDuplicateCode ? -1 : stock * price;
    };

    return [...filtered].sort((a, b) => {
      const dupA = a.isDuplicateCode ? 1 : 0;
      const dupB = b.isDuplicateCode ? 1 : 0;
      if (dupA !== dupB) return dupA - dupB;

      const diff = getMetric(a) - getMetric(b);
      if (diff !== 0) return priceSortDir === 'desc' ? -diff : diff;
      return (a.name || '').localeCompare(b.name || '', 'es');
    });
  }, [effectiveParts, searchQuery, onlyUnpriced, priceSortKey, priceSortDir]);

  // Flatten all timestamped stock entry records across effectiveParts
  const allStockEntries = useMemo(() => {
    const entries: PartStockEntry[] = [];
    effectiveParts.forEach((part) => {
      if (Array.isArray(part.stockHistory) && part.stockHistory.length > 0) {
        part.stockHistory.forEach((entry) => {
          entries.push({
            ...entry,
            partId: entry.partId || part.id,
            partCode: entry.partCode || part.code,
            partName: entry.partName || part.name,
            category: entry.category || part.category,
            unit: entry.unit || part.unit
          });
        });
      }
    });
    return entries.sort((a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime());
  }, [effectiveParts]);

  // Count how many stock entries happened today
  const todayEntriesCount = useMemo(() => {
    return allStockEntries.filter((e) => toLocalDateKey(e.enteredAt) === todayDateStr).length;
  }, [allStockEntries, todayDateStr]);

  // Filtered stock entries based on selected date preset and search query
  const filteredStockEntries = useMemo(() => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = toLocalDateKey(yesterday.toISOString());
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekAgoStr = toLocalDateKey(weekAgo.toISOString());
    const q = searchQuery.toLowerCase().trim();

    return allStockEntries.filter((entry) => {
      const entryDay = toLocalDateKey(entry.enteredAt);
      if (historyPeriod === 'today' && entryDay !== todayDateStr) return false;
      if (historyPeriod === 'yesterday' && entryDay !== yesterdayStr) return false;
      if (historyPeriod === 'specific_day' && entryDay !== historySelectedDate) return false;
      if (historyPeriod === 'week' && (entryDay < weekAgoStr || entryDay > todayDateStr)) return false;

      if (q) {
        const matches =
          (entry.partCode || '').toLowerCase().includes(q) ||
          (entry.partName || '').toLowerCase().includes(q) ||
          (entry.category || '').toLowerCase().includes(q) ||
          (entry.note || '').toLowerCase().includes(q) ||
          (entry.addedBy || '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [allStockEntries, historyPeriod, historySelectedDate, todayDateStr, searchQuery]);

  // Summary metrics for filtered stock entries
  const historySummary = useMemo(() => {
    let totalUnitsAdded = 0;
    let totalValueAdded = 0;
    filteredStockEntries.forEach((e) => {
      totalUnitsAdded += Number(e.quantityAdded || 0);
      totalValueAdded += Number(e.totalCost || 0);
    });
    return {
      movementsCount: filteredStockEntries.length,
      totalUnitsAdded,
      totalValueAdded
    };
  }, [filteredStockEntries]);

  // All active parts currently in stock with their exact stock-entry / registration date & time
  const inStockPartsWithDates = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return activePartsList
      .filter((p) => Number(p.stock || 0) > 0)
      .filter((p) => {
        if (!q) return true;
        return (
          p.code.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          (p.category && p.category.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const timeA = new Date(a.lastStockAddedAt || a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.lastStockAddedAt || b.updatedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });
  }, [activePartsList, searchQuery]);

  // Human-readable period label for Stock Entry History PDF exports
  const historyPeriodLabel = useMemo(() => {
    const formatYmd = (ymd: string) => {
      const [y, m, d] = ymd.split('-');
      return y && m && d ? `${d}/${m}/${y}` : ymd;
    };
    if (historyPeriod === 'today') return `Ingresos de Hoy (${formatYmd(todayDateStr)})`;
    if (historyPeriod === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      return `Ingresos de Ayer (${formatYmd(toLocalDateKey(y.toISOString()))})`;
    }
    if (historyPeriod === 'specific_day') return `Día ${formatYmd(historySelectedDate)}`;
    if (historyPeriod === 'week') return 'Últimos 7 días';
    return 'Todo el Historial';
  }, [historyPeriod, historySelectedDate, todayDateStr]);

  const handleDownloadHistoryPdf = (overrideMode?: 'entries' | 'current_stock') => {
    const targetMode = overrideMode || historySubView;
    exportStockEntryHistoryToPdf({
      mode: targetMode,
      entries: filteredStockEntries,
      inStockParts: inStockPartsWithDates,
      periodLabel: historyPeriodLabel,
      searchQuery,
      warehouseTitle: isFernando
        ? 'Almacén Industrial (Fernando Rosales)'
        : 'Catálogo y Almacén de Piezas',
      generatedBy: activeTechName || (isAdmin ? 'Administrador' : 'Técnico')
    });
  };

  // References for scrolling to form smoothly
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const formContainerRef = useRef<HTMLDivElement>(null);

  // Form State for Adding / Editing Part
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Filtros');
  const [customCategory, setCustomCategory] = useState('');
  const [formStock, setFormStock] = useState<number>(10);
  const [formUnit, setFormUnit] = useState('pza');
  const [formPrice, setFormPrice] = useState<string>('');
  const [formStockNote, setFormStockNote] = useState<string>('');
  const [formDescription, setFormDescription] = useState('');
  const [formIsDuplicateCode, setFormIsDuplicateCode] = useState(false);
  const [formPrimaryPartId, setFormPrimaryPartId] = useState('');
  const [formPrimaryPartCode, setFormPrimaryPartCode] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete confirmation state
  const [partToDelete, setPartToDelete] = useState<Part | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Default Categories
  const standardCategories = useMemo(() => {
    if (isFernando) return ['Industrial'];
    if (isAdmin) {
      return [
        'Filtros',
        'Frenos',
        'Fluidos',
        'Motor',
        'Eléctrico',
        'Industrial',
        'Suspensión',
        'Transmisión',
        'General',
        'Otro'
      ];
    }
    return [
      'Filtros',
      'Frenos',
      'Fluidos',
      'Motor',
      'Eléctrico',
      'Suspensión',
      'Transmisión',
      'General',
      'Otro'
    ];
  }, [isFernando, isAdmin]);

  // All distinct categories from parts
  const allCategories = useMemo(() => {
    if (isFernando) return ['Todas', 'Industrial'];
    const set = new Set<string>();
    standardCategories.filter((c) => c !== 'Otro').forEach((c) => set.add(c));
    effectiveParts.forEach((p) => {
      if (p.category) {
        if (!isAdmin && p.category.trim().toLowerCase() === 'industrial') return;
        set.add(p.category);
      }
    });
    return ['Todas', ...Array.from(set)];
  }, [effectiveParts, standardCategories, isFernando, isAdmin]);

  // Filtered Parts
  const filteredParts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return effectiveParts.filter((p) => {
      const isDup = Boolean(p.isDuplicateCode);
      if (onlyDuplicates && !isDup) return false;
      const isStockZero = !isDup && (p.stock !== undefined ? Number(p.stock) : 0) <= 0;
      if (onlyZeroStock && !isStockZero) return false;
      const matchCat =
        onlyDuplicates || onlyZeroStock || selectedCategory === 'Todas' || p.category === selectedCategory;
      const matchQuery =
        !q ||
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.primaryPartCode && p.primaryPartCode.toLowerCase().includes(q));
      return matchCat && matchQuery;
    });
  }, [effectiveParts, searchQuery, selectedCategory, onlyZeroStock, onlyDuplicates]);

  const openNewForm = () => {
    setSectionTab('catalog');
    setEditingPart(null);
    setFormCode('');
    setFormName('');
    setFormCategory(isFernando ? 'Industrial' : 'Filtros');
    setCustomCategory('');
    setFormStock(10);
    setFormUnit('pza');
    setFormPrice('');
    setFormStockNote('');
    setFormDescription('');
    setFormIsDuplicateCode(false);
    setFormPrimaryPartId('');
    setFormPrimaryPartCode('');
    setFormError('');
    setIsFormOpen(true);

    // Scroll smoothly to form
    setTimeout(() => {
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const codeInput = document.getElementById('form-part-code') as HTMLInputElement | null;
      codeInput?.focus();
    }, 60);
  };

  const openEditForm = (part: Part) => {
    setSectionTab('catalog');
    setEditingPart(part);
    setFormCode(part.code);
    setFormName(part.name);
    if (standardCategories.includes(part.category)) {
      setFormCategory(part.category);
      setCustomCategory('');
    } else {
      setFormCategory('Otro');
      setCustomCategory(part.category);
    }
    setFormStock(part.stock !== undefined ? part.stock : 0);
    setFormUnit(part.unit || 'pza');
    setFormPrice(part.price !== undefined && part.price !== null && part.price > 0 ? String(part.price) : '');
    setFormStockNote('');
    setFormDescription(part.description || '');
    setFormIsDuplicateCode(Boolean(part.isDuplicateCode));
    setFormPrimaryPartId(part.primaryPartId || '');
    setFormPrimaryPartCode(part.primaryPartCode || '');
    setFormError('');
    setIsFormOpen(true);

    // Scroll smoothly to form and focus name input so user immediately sees edit interface
    setTimeout(() => {
      if (modalBodyRef.current) {
        modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const nameInput = document.getElementById('form-part-name') as HTMLInputElement | null;
      nameInput?.focus();
    }, 60);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanCode = formCode.trim().toUpperCase();
    const cleanName = formName.trim();
    const finalCategory = formCategory === 'Otro' ? (customCategory.trim() || 'General') : formCategory;

    if (!cleanCode) {
      setFormError('La clave de producto es obligatoria.');
      return;
    }
    if (!cleanName) {
      setFormError('El nombre de la pieza es obligatorio.');
      return;
    }

    // Check duplicate code if creating new or if changed when editing
    if (!editingPart) {
      const exists = parts.some((p) => (p.code || '').trim().toUpperCase() === cleanCode);
      if (exists) {
        setFormError(`Ya existe una pieza con la clave "${cleanCode}". Por favor usa otra clave o edita la existente.`);
        return;
      }
    } else {
      const existsOther = parts.some((p) => p.id !== editingPart.id && (p.code || '').trim().toUpperCase() === cleanCode);
      if (existsOther) {
        setFormError(`Ya existe otra pieza diferente con la clave "${cleanCode}".`);
        return;
      }
    }

    const linkedPrimary = formIsDuplicateCode && formPrimaryPartId
      ? activePartsList.find((p) => p.id === formPrimaryPartId)
      : undefined;
    const resolvedPrimaryCode = formIsDuplicateCode
      ? (linkedPrimary?.code || formPrimaryPartCode || '').trim().toUpperCase()
      : '';
    const resolvedPrimaryId = formIsDuplicateCode
      ? (linkedPrimary?.id || formPrimaryPartId || '').trim()
      : '';

    const parsedPrice = formPrice.trim() !== '' ? Math.max(0, Number(parseFloat(formPrice) || 0)) : 0;
    const authorName = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');

    setIsSubmitting(true);
    try {
      await onSavePart({
        ...(editingPart ? { id: editingPart.id } : {}),
        code: cleanCode,
        name: cleanName,
        category: finalCategory,
        stock: Number(formStock),
        unit: formUnit,
        price: parsedPrice,
        description: formDescription.trim(),
        isDuplicateCode: formIsDuplicateCode,
        primaryPartCode: resolvedPrimaryCode,
        primaryPartId: resolvedPrimaryId,
        stockEntryNote: formStockNote.trim() || undefined,
        stockEntryAuthor: authorName
      });
      setIsFormOpen(false);
      setEditingPart(null);
      setFormStockNote('');
    } catch (err) {
      console.error('Error saving part:', err);
      setFormError('Error al guardar la pieza. Intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick-link an existing part as a duplicate / unused code pointing to an active part
  const handleQuickMarkDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    setDupLinkFeedback('');
    if (!dupTargetPartId) return;
    const targetPart = effectiveParts.find((p) => p.id === dupTargetPartId);
    if (!targetPart) return;
    const primaryPart = dupPrimaryPartId
      ? effectiveParts.find((p) => p.id === dupPrimaryPartId)
      : undefined;

    setIsLinkingDup(true);
    try {
      await onSavePart({
        id: targetPart.id,
        isDuplicateCode: true,
        primaryPartId: primaryPart ? primaryPart.id : '',
        primaryPartCode: primaryPart ? primaryPart.code : ''
      });
      setDupLinkFeedback(
        primaryPart
          ? `Código [${targetPart.code}] marcado en morado como duplicado/no usado → usar [${primaryPart.code}].`
          : `Código [${targetPart.code}] marcado en morado como código duplicado/no usado.`
      );
      setDupTargetPartId('');
      setDupPrimaryPartId('');
    } catch (err) {
      console.error('Error marking duplicate code:', err);
    } finally {
      setIsLinkingDup(false);
    }
  };

  // Restore a duplicate/unused part back to active status
  const handleRestoreActivePart = async (part: Part) => {
    try {
      await onSavePart({
        id: part.id,
        isDuplicateCode: false,
        primaryPartId: '',
        primaryPartCode: ''
      });
    } catch (err) {
      console.error('Error restoring active part:', err);
    }
  };

  // Quick increment stock when new pieces arrive (automatically logged with exact date & time)
  const handleQuickAddStock = async (part: Part, amount: number) => {
    const newStock = Math.max(0, (part.stock || 0) + amount);
    const authorName = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');
    try {
      await onSavePart({
        id: part.id,
        stock: newStock,
        stockEntryNote: `Ingreso rápido (+${amount} ${part.unit || 'pza'})`,
        stockEntryAuthor: authorName
      });
    } catch (err) {
      console.error('Error incrementing stock:', err);
    }
  };

  // Save inline unit price directly from the Precios apartado
  const handleSaveInlinePrice = async (part: Part) => {
    const raw = priceDrafts[part.id];
    const parsed = raw !== undefined ? Math.max(0, Number(parseFloat(raw) || 0)) : Number(part.price || 0);
    setSavingPriceId(part.id);
    try {
      await onSavePart({
        id: part.id,
        price: parsed
      });
      setSavedPriceId(part.id);
      setTimeout(() => {
        setSavedPriceId((prev) => (prev === part.id ? null : prev));
      }, 1800);
    } catch (err) {
      console.error('Error saving part price:', err);
    } finally {
      setSavingPriceId(null);
    }
  };

  // Quick stock entry directly from the Historial de Ingresos apartado
  const handleQuickStockEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickEntryFeedback('');
    if (!quickEntryPartId || quickEntryQty <= 0) return;
    const target = effectiveParts.find((p) => p.id === quickEntryPartId);
    if (!target) return;

    const newStock = Math.max(0, Number(target.stock || 0) + Number(quickEntryQty));
    const parsedPrice =
      quickEntryPrice.trim() !== '' ? Math.max(0, Number(parseFloat(quickEntryPrice) || 0)) : undefined;
    const authorName = activeTechName || (isAdmin ? 'Administrador' : 'Técnico');

    setIsSavingQuickEntry(true);
    try {
      await onSavePart({
        id: target.id,
        stock: newStock,
        ...(parsedPrice !== undefined ? { price: parsedPrice } : {}),
        stockEntryNote: quickEntryNote.trim() || 'Ingreso registrado en almacén',
        stockEntryAuthor: authorName
      });
      setQuickEntryFeedback(
        `Ingreso registrado: +${quickEntryQty} ${target.unit || 'pza'} de [${target.code}] ${target.name} (Stock actual: ${newStock}).`
      );
      setQuickEntryQty(1);
      setQuickEntryNote('');
      setQuickEntryPrice('');
      setQuickEntryPartId('');
    } catch (err) {
      console.error('Error saving quick stock entry:', err);
    } finally {
      setIsSavingQuickEntry(false);
    }
  };

  // Confirm delete part
  const confirmDelete = async () => {
    if (!partToDelete) return;
    setIsDeleting(true);
    try {
      await onDeletePart(partToDelete.id);
      setPartToDelete(null);
    } catch (err) {
      console.error('Error deleting part:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      id="admin-parts-catalog-modal"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-6xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="relative px-6 py-4 pr-14 border-b border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Cerrar catálogo"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold text-white">
                  {isFernando ? 'Catálogo Industrial (Fernando Rosales)' : 'Catálogo y Almacén de Piezas'}
                </h3>
                <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {effectiveParts.length} {isFernando ? 'piezas industriales' : 'piezas'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isFernando
                  ? 'Catálogo exclusivo de piezas y componentes industriales asignados a Fernando Rosales.'
                  : 'Ingresa piezas que van llegando al taller o elimina piezas obsoletas con clave de producto.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onOpenPartsReport && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPartsReport();
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-600/25 hover:bg-teal-600/35 text-teal-300 border border-teal-500/40 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-xs"
                title="Ver reporte completo de existencias en stock, alertas de reabastecimiento y consumo en OTs"
              >
                <FileSpreadsheet className="w-4 h-4 text-teal-400" />
                <span>Reporte & Stock</span>
              </button>
            )}
            {filteredParts.length > 0 && (
              <button
                type="button"
                id="admin-batch-qr-btn"
                onClick={() => setIsBatchQrModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/40 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-xs"
                title="Ver e imprimir hoja de etiquetas QR para pegar en estanterías y piezas"
              >
                <QrCode className="w-4 h-4 text-indigo-300" />
                <span>Etiquetas QR</span>
              </button>
            )}
            {isAdmin && onResetAllPartsStock && (
              <button
                type="button"
                id="admin-reset-all-stock-btn"
                onClick={() => setIsConfirmResetOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-xs"
                title="Poner en 0 la cantidad disponible de todas las piezas (no borra las piezas ni descripciones)"
              >
                <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
                <span>Poner Almacén a 0</span>
              </button>
            )}
            <button
              type="button"
              id="admin-new-part-btn"
              onClick={openNewForm}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Ingresar Pieza que Va Llegando
            </button>
          </div>
        </div>

        {/* Primary Section Switcher: Catálogo | Precios | Historial de Ingresos */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-slate-900/95 border-b border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            id="warehouse-tab-catalog"
            onClick={() => setSectionTab('catalog')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              sectionTab === 'catalog'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700/70'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Catálogo de Piezas</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                sectionTab === 'catalog' ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-900 text-slate-300'
              }`}
            >
              {effectiveParts.length}
            </span>
          </button>

          <button
            type="button"
            id="warehouse-tab-prices"
            onClick={() => {
              setSectionTab('prices');
              setIsFormOpen(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              sectionTab === 'prices'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50 border border-emerald-500/40'
            }`}
            title="Apartado para asignar y editar el precio unitario de cada pieza y ver el valor total del almacén"
          >
            <DollarSign className="w-4 h-4" />
            <span>Precios de Piezas</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                sectionTab === 'prices' ? 'bg-slate-950/20 text-slate-950' : 'bg-emerald-900/80 text-emerald-200'
              }`}
            >
              {pricingSummary.pricedCount}/{pricingSummary.totalActiveCount}
            </span>
          </button>

          <button
            type="button"
            id="warehouse-tab-history"
            onClick={() => {
              setSectionTab('history');
              setIsFormOpen(false);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
              sectionTab === 'history'
                ? 'bg-cyan-500 text-slate-950 shadow-md'
                : 'bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/50 border border-cyan-500/40'
            }`}
            title="Historial de ingreso de piezas con fecha y hora exacta de cada stock nuevo y stock actual"
          >
            <History className="w-4 h-4" />
            <span>Historial de Ingresos</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                sectionTab === 'history' ? 'bg-slate-950/20 text-slate-950' : 'bg-cyan-900/80 text-cyan-200'
              }`}
            >
              Hoy: {todayEntriesCount}
            </span>
          </button>
        </div>

        {/* Action / Search Bar */}
        <div className="p-4 sm:px-6 bg-slate-800/50 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Search input */}
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              id="admin-parts-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                sectionTab === 'prices'
                  ? 'Buscar pieza por clave o nombre para ponerle precio...'
                  : sectionTab === 'history'
                  ? 'Buscar ingreso por clave, pieza, nota o responsable...'
                  : 'Buscar por clave de producto (ej: FLT-01), nombre o categoría...'
              }
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Context-specific quick filters */}
          {sectionTab === 'catalog' && (
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 text-xs no-scrollbar">
              {/* Dedicated Apartado: Códigos Duplicados (No Usados) */}
              <button
                type="button"
                id="filter-duplicate-codes-btn"
                onClick={() => {
                  setOnlyDuplicates((prev) => !prev);
                  setOnlyZeroStock(false);
                }}
                className={`px-3 py-1.5 rounded-lg shrink-0 font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  onlyDuplicates
                    ? 'bg-violet-500 text-white shadow-md ring-2 ring-violet-300'
                    : duplicatePartsCount > 0
                    ? 'bg-violet-950/70 text-violet-200 border border-violet-500/60 hover:bg-violet-900/70'
                    : 'bg-violet-950/35 text-violet-300 border border-violet-500/35 hover:bg-violet-900/50'
                }`}
                title="Apartado de códigos duplicados / no usados marcados en color morado sin borrarlos"
              >
                <Copy className={`w-3.5 h-3.5 ${onlyDuplicates ? 'text-white' : 'text-violet-300'}`} />
                <span>Códigos Duplicados</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                    onlyDuplicates ? 'bg-white text-violet-700' : 'bg-violet-900 text-violet-200'
                  }`}
                >
                  {duplicatePartsCount}
                </span>
              </button>

              {/* Quick Filter: Stock 0 Button */}
              <button
                type="button"
                id="filter-zero-stock-btn"
                onClick={() => {
                  setOnlyZeroStock((prev) => !prev);
                  setOnlyDuplicates(false);
                }}
                className={`px-3 py-1.5 rounded-lg shrink-0 font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  onlyZeroStock
                    ? 'bg-rose-500 text-white shadow-md ring-2 ring-rose-400'
                    : zeroStockCount > 0
                    ? 'bg-rose-950/60 text-rose-300 border border-rose-500/50 hover:bg-rose-900/60'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
                title="Mostrar únicamente las piezas activas cuyo stock ha llegado a 0"
              >
                <AlertTriangle className={`w-3.5 h-3.5 ${onlyZeroStock ? 'text-white' : 'text-rose-400'}`} />
                <span>Agotadas en 0</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black ${
                    onlyZeroStock ? 'bg-white text-rose-600' : 'bg-rose-900/90 text-rose-200'
                  }`}
                >
                  {zeroStockCount}
                </span>
              </button>

              {allCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setOnlyZeroStock(false);
                    setOnlyDuplicates(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg shrink-0 font-medium transition-colors cursor-pointer ${
                    !onlyZeroStock && !onlyDuplicates && selectedCategory === cat
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {sectionTab === 'prices' && (
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-end text-xs">
              <button
                type="button"
                onClick={() => setOnlyUnpriced((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  onlyUnpriced
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Solo sin precio ({pricingSummary.unpricedCount})</span>
              </button>
              <div className="px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 font-bold flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                <span>Valor en stock: {formatPriceUsd(pricingSummary.totalInventoryValue)}</span>
              </div>
            </div>
          )}

          {sectionTab === 'history' && (
            <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto justify-end text-xs">
              <button
                type="button"
                onClick={() => setHistorySubView('entries')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  historySubView === 'entries'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Movimientos ({allStockEntries.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistorySubView('current_stock')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  historySubView === 'current_stock'
                    ? 'bg-indigo-500 text-white shadow-sm'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>En Stock con Fecha/Hora ({inStockPartsWithDates.length})</span>
              </button>
              <button
                type="button"
                id="download-stock-history-pdf-btn"
                onClick={() => handleDownloadHistoryPdf()}
                className="px-3.5 py-1.5 rounded-lg font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                title={
                  historySubView === 'entries'
                    ? `Descargar PDF del historial de ingresos (${historyPeriodLabel})`
                    : 'Descargar PDF de todas las piezas en stock con fecha y hora de ingreso'
                }
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Descargar PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Body: Catalog | Precios | Historial de Ingresos */}
        <div ref={modalBodyRef} className="flex-1 overflow-y-auto p-4 sm:p-6 scroll-smooth">
          {sectionTab === 'catalog' && (
            <>
              {/* Form when open */}
              {isFormOpen && (
            <div
              ref={formContainerRef}
              id="admin-parts-form-container"
              className={`mb-6 p-5 rounded-xl border shadow-xl animate-in slide-in-from-top-2 duration-200 ${
                editingPart
                  ? 'bg-slate-800/95 border-amber-500 ring-2 ring-amber-500/30'
                  : 'bg-slate-800/80 border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-700">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                  <Package className="w-4 h-4" />
                  {editingPart ? (
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span>Editando:</span>
                      <span className="font-mono bg-slate-900 px-2 py-0.5 rounded text-amber-300 border border-amber-500/30">
                        {editingPart.code}
                      </span>
                      <span className="text-white font-semibold truncate max-w-[280px]">
                        {editingPart.name}
                      </span>
                    </span>
                  ) : (
                    'Ingresar Nueva Pieza que Va Llegando'
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingPart(null);
                  }}
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>

              {formError && (
                <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmitForm} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Clave de Producto */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Clave de Producto *
                  </label>
                  <div className="relative">
                    <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      id="form-part-code"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value)}
                      placeholder="Ej: FLT-ACE-01, BUJ-04"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white font-mono uppercase focus:outline-none focus:border-amber-500"
                      required
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Identificador único de la pieza.</p>
                </div>

                {/* Nombre de la pieza */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Nombre o Descripción de la Pieza *
                  </label>
                  <input
                    type="text"
                    id="form-part-name"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ej: Filtro de Aceite Sintético Blindado"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Categoría */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Categoría
                  </label>
                  <select
                    id="form-part-category"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    {standardCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {formCategory === 'Otro' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Especificar Otra Categoría
                    </label>
                    <input
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Ej: Climatización, Carrocería"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                {/* Stock / Cantidad que va llegando */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    {editingPart ? 'Stock Disponible en Almacén' : 'Cantidad que Va Llegando (Stock)'}
                  </label>
                  <input
                    type="number"
                    id="form-part-stock"
                    value={formStock}
                    onChange={(e) => setFormStock(parseInt(e.target.value) || 0)}
                    min="0"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                    required
                  />
                </div>

                {/* Unidad de medida */}
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Unidad de Medida
                  </label>
                  <select
                    id="form-part-unit"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  >
                    <option value="pza">Pieza (pza)</option>
                    <option value="pies">Pies (ft)</option>
                    <option value="pie">Pie (ft)</option>
                    <option value="yarda">Yarda (yd)</option>
                    <option value="metro">Metro (m)</option>
                    <option value="litro">Litro (L)</option>
                    <option value="galón">Galón</option>
                    <option value="bote">Bote / Lata</option>
                    <option value="juego">Juego / Set</option>
                    <option value="par">Par</option>
                    <option value="kit">Kit</option>
                    <option value="rollo">Rollo</option>
                    <option value="tramo">Tramo</option>
                  </select>
                </div>

                {/* Precio unitario ($) */}
                <div>
                  <label className="block text-xs font-bold text-emerald-300 mb-1">
                    Precio Unitario ($) (Opcional)
                  </label>
                  <div className="relative">
                    <DollarSign className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      id="form-part-price"
                      value={formPrice}
                      onChange={(e) => setFormPrice(e.target.value)}
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg pl-8 pr-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                {/* Nota de ingreso de stock (cuando es pieza nueva o aumenta stock) */}
                {(!editingPart || Number(formStock) > Number(editingPart.stock || 0)) && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-cyan-300 mb-1">
                      Nota del Ingreso de Stock (Opcional — se guarda con fecha y hora)
                    </label>
                    <input
                      type="text"
                      id="form-part-stock-note"
                      value={formStockNote}
                      onChange={(e) => setFormStockNote(e.target.value)}
                      placeholder="Ej: Compra factura #1045, proveedor Repuestos Central..."
                      className="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                )}

                {/* Descripción adicional */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Descripción / Compatibilidad (Opcional)
                  </label>
                  <input
                    type="text"
                    id="form-part-desc"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Ej: Compatible con modelos Toyota/Honda motor 1.8L - 2.5L"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Estado de Código Duplicado / No Usado (Color Morado) */}
                <div className="sm:col-span-2 lg:col-span-3 p-3.5 rounded-xl bg-violet-950/35 border border-violet-500/45 space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="form-part-is-duplicate"
                      checked={formIsDuplicateCode}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setFormIsDuplicateCode(checked);
                        if (!checked) {
                          setFormPrimaryPartId('');
                          setFormPrimaryPartCode('');
                        }
                      }}
                      className="mt-0.5 w-4 h-4 rounded accent-violet-500 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-violet-200 flex items-center gap-1.5">
                        <Copy className="w-3.5 h-3.5 text-violet-400" />
                        Marcar como Código Duplicado / No Usado (Color Morado)
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Mantiene este código guardado sin borrarlo, pero lo pinta en morado para indicar que no se utiliza y que existe otro código principal para la misma pieza.
                      </p>
                    </div>
                  </label>

                  {formIsDuplicateCode && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-violet-200 mb-1">
                          Código principal que SÍ se utiliza (Catálogo)
                        </label>
                        <select
                          id="form-part-primary-select"
                          value={formPrimaryPartId}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            setFormPrimaryPartId(selectedId);
                            const found = activePartsList.find((p) => p.id === selectedId);
                            if (found) {
                              setFormPrimaryPartCode(found.code);
                            }
                          }}
                          className="w-full bg-slate-900 border border-violet-500/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
                        >
                          <option value="">-- Seleccionar pieza activa (opcional) --</option>
                          {activePartsList
                            .filter((p) => !editingPart || p.id !== editingPart.id)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                [{p.code}] {p.name}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-violet-200 mb-1">
                          O escribir código principal directamente
                        </label>
                        <input
                          type="text"
                          id="form-part-primary-code"
                          value={formPrimaryPartCode}
                          onChange={(e) => {
                            setFormPrimaryPartCode(e.target.value.toUpperCase());
                            const match = activePartsList.find(
                              (p) => p.code.trim().toUpperCase() === e.target.value.trim().toUpperCase()
                            );
                            setFormPrimaryPartId(match ? match.id : '');
                          }}
                          placeholder="Ej: FLT-ACE-01"
                          className="w-full bg-slate-900 border border-violet-500/50 rounded-lg px-3 py-2 text-xs text-violet-100 font-mono uppercase focus:outline-none focus:border-violet-400"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Submit button */}
                <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFormOpen(false);
                      setEditingPart(null);
                    }}
                    className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isSubmitting ? 'Guardando...' : editingPart ? 'Guardar Cambios de Pieza' : 'Guardar en Catálogo'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Sticky notification banner when editing a part so user can always jump to form */}
          {isFormOpen && editingPart && (
            <div className="sticky top-0 z-20 mb-3 p-3 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-between shadow-xl font-medium text-xs border border-amber-400">
              <div className="flex items-center gap-2 truncate pr-2">
                <Edit2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Editando: <strong className="font-mono bg-slate-900 text-amber-300 px-1.5 py-0.5 rounded text-[11px]">[{editingPart.code}]</strong> {editingPart.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (modalBodyRef.current) {
                      modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                    formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    const nameInput = document.getElementById('form-part-name') as HTMLInputElement | null;
                    nameInput?.focus();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 text-amber-400 font-bold hover:bg-slate-800 transition-colors cursor-pointer text-xs"
                >
                  Ir al Formulario ↑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingPart(null);
                  }}
                  className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-slate-950 transition-colors font-bold cursor-pointer text-xs"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* Dedicated Apartado de Códigos Duplicados (No Usados) */}
          {onlyDuplicates && (
            <div className="mb-4 p-4 rounded-2xl bg-violet-950/40 border border-violet-500/50 shadow-lg space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300 shrink-0 mt-0.5">
                    <Copy className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-violet-100 flex items-center gap-2 flex-wrap">
                      <span>Apartado de Códigos Duplicados (No Usados)</span>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-violet-600/40 text-violet-100 border border-violet-400/50">
                        Color Morado
                      </span>
                    </h4>
                    <p className="text-xs text-violet-200/80 mt-0.5 leading-relaxed">
                      Cuando una misma pieza tiene 2 códigos distintos, marca aquí el código alterno como{' '}
                      <strong className="text-white">duplicado / no usado</strong> sin borrarlo del catálogo. Se
                      resaltará en color morado indicando cuál es el código activo que sí se utiliza.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOnlyDuplicates(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition-colors shrink-0"
                >
                  Volver a Todo el Catálogo
                </button>
              </div>

              {/* Quick-Link Existing Code as Duplicate */}
              <form
                onSubmit={handleQuickMarkDuplicate}
                className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-violet-500/25 items-end"
              >
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-bold text-violet-200 mb-1">
                    1. Selecciona el código que NO se usará (Duplicado) *
                  </label>
                  <select
                    id="quick-dup-target-select"
                    value={dupTargetPartId}
                    onChange={(e) => setDupTargetPartId(e.target.value)}
                    className="w-full bg-slate-900 border border-violet-500/40 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
                    required
                  >
                    <option value="">-- Elegir código a marcar en morado --</option>
                    {activePartsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.code}] {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-5">
                  <label className="block text-[11px] font-bold text-violet-200 mb-1">
                    2. Código activo que SÍ se utiliza (Opcional)
                  </label>
                  <select
                    id="quick-dup-primary-select"
                    value={dupPrimaryPartId}
                    onChange={(e) => setDupPrimaryPartId(e.target.value)}
                    className="w-full bg-slate-900 border border-violet-500/40 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
                  >
                    <option value="">-- Sin vincular (solo marcar como no usado) --</option>
                    {activePartsList
                      .filter((p) => p.id !== dupTargetPartId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.code}] {p.name} (Stock: {p.stock || 0})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    id="quick-dup-submit-btn"
                    disabled={!dupTargetPartId || isLinkingDup}
                    className="w-full py-2 px-3 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-bold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-sm"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>{isLinkingDup ? 'Marcando...' : 'Marcar'}</span>
                  </button>
                </div>
              </form>

              {dupLinkFeedback && (
                <div className="p-2.5 rounded-lg bg-violet-500/20 border border-violet-400/50 text-violet-100 text-xs flex items-center justify-between gap-2">
                  <span className="font-semibold">{dupLinkFeedback}</span>
                  <button
                    type="button"
                    onClick={() => setDupLinkFeedback('')}
                    className="text-[11px] text-violet-200 hover:text-white underline cursor-pointer shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Out-of-Stock Alert Banner if any active parts have reached 0 */}
          {zeroStockCount > 0 && !onlyZeroStock && !onlyDuplicates && (
            <div className="mb-4 p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 flex items-center justify-between gap-3 text-xs text-rose-200 shadow-md">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>Alerta de Inventario en 0:</strong> Hay <strong className="text-white underline">{zeroStockCount}</strong> {zeroStockCount === 1 ? 'pieza que llegó a 0' : 'piezas que llegaron a 0'} existencias en almacén y requiere reabastecimiento.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOnlyZeroStock(true)}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shrink-0 cursor-pointer shadow-sm transition-colors flex items-center gap-1"
              >
                <span>Ver Agotadas ({zeroStockCount})</span>
              </button>
            </div>
          )}

          {/* List of Parts in Rows (Filas) */}
          {filteredParts.length === 0 ? (
            <div className="py-16 text-center text-slate-400">
              {onlyDuplicates ? (
                <Copy className="w-12 h-12 mx-auto mb-3 text-violet-400/70" />
              ) : (
                <Package className="w-12 h-12 mx-auto mb-3 text-slate-600" />
              )}
              <h4 className="text-base font-bold text-slate-200">
                {onlyDuplicates
                  ? 'No hay códigos duplicados registrados todavía'
                  : onlyZeroStock
                  ? '¡No hay piezas agotadas en 0!'
                  : 'No se encontraron piezas'}
              </h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                {onlyDuplicates
                  ? 'Usa el selector de arriba para marcar cualquier código repetido en color morado como no usado sin eliminarlo del catálogo.'
                  : onlyZeroStock
                  ? 'Todas las piezas activas del almacén cuentan actualmente con existencias disponibles.'
                  : 'No hay repuestos que coincidan con la búsqueda. Puedes registrar piezas que van llegando haciendo clic en el botón superior.'}
              </p>
              {onlyDuplicates || onlyZeroStock ? (
                <button
                  type="button"
                  onClick={() => {
                    setOnlyZeroStock(false);
                    setOnlyDuplicates(false);
                  }}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 text-slate-200 hover:text-white font-bold text-xs hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Ver Todas las Piezas
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openNewForm}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Ingresar Primera Pieza
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {/* Encabezado de filas (visible en pantallas grandes) */}
              <div className="hidden lg:grid lg:grid-cols-[115px_minmax(0,1fr)_105px_210px_195px] gap-3 px-4 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                <div>Clave</div>
                <div>Pieza / Repuesto</div>
                <div>Categoría</div>
                <div className="text-center">Stock Almacén</div>
                <div className="text-right">Acciones</div>
              </div>

              {/* Filas de piezas */}
              {filteredParts.map((part) => {
                const isDuplicate = Boolean(part.isDuplicateCode);
                const isZeroStock = !isDuplicate && (part.stock !== undefined ? Number(part.stock) : 0) <= 0;
                const linkedPrimary = isDuplicate
                  ? effectiveParts.find(
                      (p) =>
                        (part.primaryPartId && p.id === part.primaryPartId) ||
                        (part.primaryPartCode &&
                          p.code.trim().toUpperCase() === part.primaryPartCode.trim().toUpperCase())
                    )
                  : undefined;
                const primaryCodeLabel = linkedPrimary?.code || part.primaryPartCode || '';

                return (
                  <div
                    key={part.id}
                    id={`part-row-${part.id}`}
                    className={`p-3 sm:px-4 sm:py-3 rounded-xl border transition-all flex flex-col lg:grid lg:grid-cols-[115px_minmax(0,1fr)_105px_210px_195px] lg:items-center gap-3 ${
                      editingPart?.id === part.id
                        ? 'bg-amber-950/40 border-amber-500 ring-2 ring-amber-500/50 shadow-md'
                        : isDuplicate
                        ? 'bg-violet-950/45 border-violet-500/60 hover:border-violet-400 hover:bg-violet-950/60'
                        : isZeroStock
                        ? 'bg-rose-950/30 border-rose-500/50 hover:border-rose-400 hover:bg-rose-950/40'
                        : 'bg-slate-800/60 border-slate-700/70 hover:border-amber-500/40 hover:bg-slate-800/90'
                    }`}
                  >
                    {/* Clave de Producto */}
                    <div className="flex items-center justify-between lg:justify-start gap-2 min-w-0">
                      <span
                        className={`font-mono text-xs font-black px-2 py-1 rounded border truncate max-w-full ${
                          isDuplicate
                            ? 'bg-violet-900/80 text-violet-200 border-violet-400/60'
                            : 'bg-slate-900 text-amber-400 border-amber-500/30'
                        }`}
                        title={part.code}
                      >
                        {part.code}
                      </span>
                      <div className="flex items-center gap-1.5 lg:hidden shrink-0">
                        {editingPart?.id === part.id && (
                          <span className="text-[10px] font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/40 animate-pulse">
                            Editando
                          </span>
                        )}
                        {isDuplicate && editingPart?.id !== part.id && (
                          <span className="text-[10px] font-black text-violet-200 bg-violet-700/60 px-1.5 py-0.5 rounded border border-violet-400/50">
                            NO USADO
                          </span>
                        )}
                        {isZeroStock && editingPart?.id !== part.id && (
                          <span className="text-[10px] font-black text-rose-300 bg-rose-950/90 px-1.5 py-0.5 rounded border border-rose-500/40">
                            AGOTADO
                          </span>
                        )}
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-700/60 text-slate-300 font-medium">
                          {part.category || 'General'}
                        </span>
                      </div>
                    </div>

                    {/* Nombre de la pieza, precio, último ingreso y descripción */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4
                          className={`text-sm font-bold truncate ${
                            isDuplicate ? 'text-violet-100' : 'text-white'
                          }`}
                          title={part.name}
                        >
                          {part.name}
                        </h4>
                        {!isDuplicate && Number(part.price || 0) > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-950/70 text-emerald-300 border border-emerald-500/40 shrink-0"
                            title={`Precio unitario: ${formatPriceUsd(part.price)} • Valor en stock: ${formatPriceUsd(
                              Number(part.price || 0) * Math.max(0, Number(part.stock || 0))
                            )}`}
                          >
                            {formatPriceUsd(part.price)}
                          </span>
                        )}
                      </div>
                      {!isDuplicate && (part.lastStockAddedAt || Number(part.stock || 0) > 0) && (() => {
                        const dt = formatEntryDateTime(part.lastStockAddedAt || part.updatedAt || part.createdAt);
                        return (
                          <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                                part.lastStockAddedAt ? 'text-cyan-300/90' : 'text-slate-400'
                              }`}
                            >
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                              <span>
                                {part.lastStockAddedAt ? 'Últ. ingreso:' : 'Stock reg.:'}{' '}
                                <strong className="font-mono">
                                  {dt.dateLabel} {dt.timeLabel}
                                </strong>
                                {part.lastStockAddedAt && part.lastStockAddedQty
                                  ? ` (+${part.lastStockAddedQty} ${part.unit || 'pza'})`
                                  : ''}
                              </span>
                            </span>
                          </div>
                        );
                      })()}
                      {isDuplicate && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded bg-violet-600/40 text-violet-100 border border-violet-400/50">
                            <Copy className="w-2.5 h-2.5" />
                            Código Duplicado • No Usado
                          </span>
                          {primaryCodeLabel && (
                            <button
                              type="button"
                              onClick={() => {
                                setOnlyDuplicates(false);
                                setOnlyZeroStock(false);
                                setSearchQuery(primaryCodeLabel);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/50 transition-colors cursor-pointer"
                              title={`Ver el código activo [${primaryCodeLabel}] que sí se usa para esta pieza`}
                            >
                              <ArrowRight className="w-2.5 h-2.5" />
                              <span>Usar activo: {primaryCodeLabel}</span>
                            </button>
                          )}
                        </div>
                      )}
                      {part.description && (
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            isDuplicate ? 'text-violet-200/70' : 'text-slate-400'
                          }`}
                          title={part.description}
                        >
                          {part.description}
                        </p>
                      )}
                    </div>

                    {/* Categoría (en pantallas lg+) */}
                    <div className="hidden lg:flex items-center min-w-0">
                      <span
                        className={`text-xs px-2 py-1 rounded-lg font-medium truncate max-w-full ${
                          isDuplicate
                            ? 'bg-violet-900/50 text-violet-200 border border-violet-500/30'
                            : 'bg-slate-700/60 text-slate-300'
                        }`}
                        title={part.category || 'General'}
                      >
                        {part.category || 'General'}
                      </span>
                    </div>

                    {/* Stock Almacén con recepción rápida (+1, +5) — o estado No Usado si es duplicado */}
                    <div className="flex items-center justify-between lg:justify-center gap-2 min-w-0">
                      <span className="lg:hidden text-xs text-slate-400 font-semibold">
                        {isDuplicate ? 'Estado:' : 'Stock:'}
                      </span>
                      {isDuplicate ? (
                        <div className="flex items-center gap-1.5 flex-wrap justify-end lg:justify-center">
                          <span className="text-[11px] font-black px-2 py-1 rounded text-violet-200 bg-violet-900/70 border border-violet-400/50 whitespace-nowrap">
                            No usado
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRestoreActivePart(part)}
                            className="text-[10px] font-bold px-2 py-1 rounded bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white border border-slate-600 hover:border-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
                            title="Volver a marcar este código como activo en el almacén"
                          >
                            Reactivar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-wrap justify-end lg:justify-center">
                          {isZeroStock ? (
                            <span className="text-[11px] font-black font-mono px-2 py-1 rounded text-rose-300 bg-rose-950/90 border border-rose-500 flex items-center gap-1 shadow-xs animate-pulse whitespace-nowrap">
                              <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                              0 {part.unit || 'pza'} (Agot.)
                            </span>
                          ) : (part.stock || 0) > 5 ? (
                            <span className="text-xs font-black font-mono px-2 py-1 rounded text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 whitespace-nowrap">
                              {part.stock} {part.unit || 'pza'}
                            </span>
                          ) : (
                            <span className="text-xs font-black font-mono px-2 py-1 rounded text-amber-400 bg-amber-950/60 border border-amber-500/30 whitespace-nowrap">
                              {part.stock} {part.unit || 'pza'}
                            </span>
                          )}

                          {/* Botones rápidos de recepción de stock */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleQuickAddStock(part, 1)}
                              className="text-[10px] font-bold px-1.5 py-1 rounded bg-slate-700 hover:bg-amber-500 hover:text-slate-950 text-slate-300 transition-colors cursor-pointer"
                              title="Llegó 1 pieza más al almacén"
                            >
                              +1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickAddStock(part, 5)}
                              className="text-[10px] font-bold px-1.5 py-1 rounded bg-slate-700 hover:bg-amber-500 hover:text-slate-950 text-slate-300 transition-colors cursor-pointer"
                              title="Llegaron 5 piezas más al almacén"
                            >
                              +5
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Acciones: QR, Editar y Borrar */}
                    <div className="flex items-center justify-end gap-1.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-700/60 shrink-0 flex-wrap">
                      <button
                        type="button"
                        id={`qr-part-btn-${part.id}`}
                        onClick={() => setQrSinglePart(part)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-500/15 hover:bg-indigo-500 text-indigo-300 hover:text-white border border-indigo-500/30 transition-all flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                        title={`Ver o imprimir código QR de [${part.code}] ${part.name}`}
                      >
                        <QrCode className="w-3.5 h-3.5 shrink-0" />
                        <span>QR</span>
                      </button>
                      <button
                        type="button"
                        id={`edit-part-btn-${part.id}`}
                        onClick={() => openEditForm(part)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-xs active:scale-95 whitespace-nowrap shrink-0 ${
                          editingPart?.id === part.id
                            ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400 font-black'
                            : 'bg-slate-700/80 hover:bg-amber-500 text-slate-200 hover:text-slate-950'
                        }`}
                        title={`Editar datos y existencias de ${part.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{editingPart?.id === part.id ? 'Editando' : 'Editar'}</span>
                      </button>
                      <button
                        type="button"
                        id={`delete-part-btn-${part.id}`}
                        onClick={() => setPartToDelete(part)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                        title="Borrar pieza del catálogo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
            </>
          )}

          {/* TAB 2: APARTADO DE PRECIOS DE PIEZAS */}
          {sectionTab === 'prices' && (
            <div className="space-y-4">
              {/* Summary KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-500/40">
                  <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold">
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                    <span>Valor Total del Almacén</span>
                  </div>
                  <p className="text-2xl font-black font-mono text-white mt-1">
                    {formatPriceUsd(pricingSummary.totalInventoryValue)}
                  </p>
                  <p className="text-[11px] text-emerald-200/70 mt-0.5">
                    Suma de (Stock × Precio) de piezas activas
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80">
                  <div className="flex items-center gap-2 text-slate-300 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Piezas con Precio</span>
                  </div>
                  <p className="text-2xl font-black font-mono text-emerald-400 mt-1">
                    {pricingSummary.pricedCount}{' '}
                    <span className="text-sm text-slate-400 font-normal">/ {pricingSummary.totalActiveCount}</span>
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Piezas activas con precio unitario asignado</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700/80">
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-bold">
                    <DollarSign className="w-4 h-4 text-amber-400" />
                    <span>Pendientes de Precio</span>
                  </div>
                  <p className="text-2xl font-black font-mono text-amber-400 mt-1">
                    {pricingSummary.unpricedCount}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Escribe el precio en la casilla y presiona Guardar o Enter
                  </p>
                </div>
              </div>

              {/* Inline Price Editor Table */}
              {priceFilteredParts.length === 0 ? (
                <div className="py-12 text-center text-slate-400 bg-slate-800/30 rounded-xl border border-dashed border-slate-700">
                  <DollarSign className="w-10 h-10 mx-auto mb-2 text-slate-500" />
                  <p className="text-sm font-bold text-slate-200">
                    {onlyUnpriced ? '¡Todas las piezas activas ya tienen precio!' : 'No se encontraron piezas'}
                  </p>
                  {onlyUnpriced && (
                    <button
                      type="button"
                      onClick={() => setOnlyUnpriced(false)}
                      className="mt-3 px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Ver Todas las Piezas
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="hidden lg:grid lg:grid-cols-[115px_minmax(0,1fr)_100px_190px_125px_115px] gap-3 px-4 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 items-center">
                    <div>Clave</div>
                    <div>Pieza / Repuesto</div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        id="prices-sort-stock-btn"
                        onClick={() => handleTogglePriceSort('stock')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md uppercase tracking-wider transition-all cursor-pointer ${
                          priceSortKey === 'stock'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'hover:text-white hover:bg-slate-800/80'
                        }`}
                        title={
                          priceSortKey === 'stock'
                            ? priceSortDir === 'desc'
                              ? 'Ordenado por Stock: Mayor a menor (clic para Menor a mayor)'
                              : 'Ordenado por Stock: Menor a mayor (clic para quitar orden)'
                            : 'Ordenar piezas por Stock'
                        }
                      >
                        <span>Stock</span>
                        {priceSortKey === 'stock' ? (
                          priceSortDir === 'desc' ? (
                            <ArrowDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <ArrowUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60 shrink-0" />
                        )}
                      </button>
                    </div>
                    <div className="flex justify-start">
                      <button
                        type="button"
                        id="prices-sort-unit-price-btn"
                        onClick={() => handleTogglePriceSort('price')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md uppercase tracking-wider transition-all cursor-pointer ${
                          priceSortKey === 'price'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'hover:text-white hover:bg-slate-800/80'
                        }`}
                        title={
                          priceSortKey === 'price'
                            ? priceSortDir === 'desc'
                              ? 'Ordenado por Precio Unitario: Mayor a menor (clic para Menor a mayor)'
                              : 'Ordenado por Precio Unitario: Menor a mayor (clic para quitar orden)'
                            : 'Ordenar piezas por Precio Unitario ($)'
                        }
                      >
                        <span>Precio Unitario ($)</span>
                        {priceSortKey === 'price' ? (
                          priceSortDir === 'desc' ? (
                            <ArrowDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <ArrowUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60 shrink-0" />
                        )}
                      </button>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        id="prices-sort-stock-value-btn"
                        onClick={() => handleTogglePriceSort('stockValue')}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md uppercase tracking-wider transition-all cursor-pointer ${
                          priceSortKey === 'stockValue'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'hover:text-white hover:bg-slate-800/80'
                        }`}
                        title={
                          priceSortKey === 'stockValue'
                            ? priceSortDir === 'desc'
                              ? 'Ordenado por Valor Stock: Mayor a menor (clic para Menor a mayor)'
                              : 'Ordenado por Valor Stock: Menor a mayor (clic para quitar orden)'
                            : 'Ordenar piezas por Valor Stock'
                        }
                      >
                        <span>Valor Stock</span>
                        {priceSortKey === 'stockValue' ? (
                          priceSortDir === 'desc' ? (
                            <ArrowDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <ArrowUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60 shrink-0" />
                        )}
                      </button>
                    </div>
                    <div className="text-right">Guardar</div>
                  </div>

                  {/* Mobile quick sort controls for the 3 columns */}
                  <div className="flex lg:hidden items-center gap-1.5 flex-wrap pb-1 text-[11px] font-bold">
                    <span className="text-slate-400 mr-1">Ordenar por:</span>
                    {(
                      [
                        { key: 'stock', label: 'Stock' },
                        { key: 'price', label: 'Precio Unitario ($)' },
                        { key: 'stockValue', label: 'Valor Stock' }
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleTogglePriceSort(opt.key)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                          priceSortKey === opt.key
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {priceSortKey === opt.key ? (
                          priceSortDir === 'desc' ? (
                            <ArrowDown className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <ArrowUp className="w-3 h-3 text-emerald-400" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        )}
                      </button>
                    ))}
                  </div>

                  {priceFilteredParts.map((part) => {
                    const isDuplicate = Boolean(part.isDuplicateCode);
                    const draftValue =
                      priceDrafts[part.id] !== undefined
                        ? priceDrafts[part.id]
                        : part.price !== undefined && part.price !== null && part.price > 0
                        ? String(part.price)
                        : '';
                    const numericDraft = draftValue.trim() !== '' ? Math.max(0, Number(parseFloat(draftValue) || 0)) : 0;
                    const stockVal = Math.max(0, Number(part.stock || 0));
                    const lineTotalValue = isDuplicate ? 0 : numericDraft * stockVal;
                    const isDirty =
                      priceDrafts[part.id] !== undefined &&
                      Math.abs(numericDraft - Number(part.price || 0)) > 0.0001;
                    const isSavingRow = savingPriceId === part.id;
                    const isSavedRow = savedPriceId === part.id;

                    return (
                      <div
                        key={part.id}
                        className={`p-3 sm:px-4 rounded-xl border transition-all flex flex-col lg:grid lg:grid-cols-[115px_minmax(0,1fr)_100px_190px_125px_115px] lg:items-center gap-3 ${
                          isDuplicate
                            ? 'bg-violet-950/35 border-violet-500/50'
                            : isSavedRow
                            ? 'bg-emerald-950/35 border-emerald-500/60'
                            : 'bg-slate-800/60 border-slate-700/70 hover:border-emerald-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between lg:justify-start gap-2 min-w-0">
                          <span
                            className={`font-mono text-xs font-black px-2 py-1 rounded border truncate max-w-full ${
                              isDuplicate
                                ? 'bg-violet-900/80 text-violet-200 border-violet-400/60'
                                : 'bg-slate-900 text-amber-400 border-amber-500/30'
                            }`}
                          >
                            {part.code}
                          </span>
                          <span className="lg:hidden text-xs font-mono text-slate-300">
                            {isDuplicate ? 'No usado' : `${stockVal} ${part.unit || 'pza'}`}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-sm font-bold text-white truncate">{part.name}</h4>
                            {isDuplicate && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-violet-600/40 text-violet-100 border border-violet-400/50">
                                Duplicado
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {part.category || 'General'}
                            {part.priceUpdatedAt && (
                              <span className="ml-2 text-slate-500">
                                • Act.: {formatEntryDateTime(part.priceUpdatedAt).dateLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="hidden lg:flex justify-center">
                          {isDuplicate ? (
                            <span className="text-[11px] font-bold text-violet-300">No usado</span>
                          ) : (
                            <span className="text-xs font-mono font-bold text-slate-200">
                              {stockVal} {part.unit || 'pza'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="lg:hidden text-xs text-slate-400 font-semibold shrink-0">Precio:</span>
                          <div className="relative flex-1">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="number"
                              id={`inline-price-input-${part.id}`}
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={draftValue}
                              onChange={(e) =>
                                setPriceDrafts((prev) => ({
                                  ...prev,
                                  [part.id]: e.target.value
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveInlinePrice(part);
                                }
                              }}
                              className="w-full bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded-lg pl-7 pr-2.5 py-1.5 text-xs font-mono font-bold text-white focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between lg:justify-end">
                          <span className="lg:hidden text-xs text-slate-400">Valor en stock:</span>
                          <span
                            className={`text-xs font-mono font-black ${
                              lineTotalValue > 0 ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          >
                            {isDuplicate ? '—' : formatPriceUsd(lineTotalValue)}
                          </span>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            id={`save-inline-price-btn-${part.id}`}
                            disabled={isSavingRow}
                            onClick={() => handleSaveInlinePrice(part)}
                            className={`w-full lg:w-auto px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                              isSavedRow
                                ? 'bg-emerald-500 text-slate-950 font-black'
                                : isDirty
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                : 'bg-slate-700/80 hover:bg-emerald-600 text-slate-200 hover:text-white'
                            }`}
                          >
                            {isSavedRow ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Guardado</span>
                              </>
                            ) : (
                              <>
                                <Save className="w-3.5 h-3.5" />
                                <span>{isSavingRow ? '...' : 'Guardar'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: HISTORIAL DE INGRESO DE PIEZAS (CON FECHA Y HORA EXACTA) */}
          {sectionTab === 'history' && (
            <div className="space-y-4">
              {/* Quick Register New Stock Entry Form */}
              <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/45 shadow-md space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0 mt-0.5">
                      <PlusCircle className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-cyan-100">
                        Registrar Nuevo Ingreso de Stock (Fecha y Hora Automática)
                      </h4>
                      <p className="text-xs text-cyan-200/75 mt-0.5">
                        Cada ingreso que hagas aquí — o al crear piezas nuevas / usar <strong className="text-white">+1</strong> y <strong className="text-white">+5</strong> — queda guardado con su fecha y hora exacta.
                      </p>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleQuickStockEntrySubmit}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-cyan-500/25 items-end"
                >
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-bold text-cyan-200 mb-1">
                      Pieza que ingresa *
                    </label>
                    <select
                      id="quick-entry-part-select"
                      value={quickEntryPartId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setQuickEntryPartId(id);
                        const found = activePartsList.find((p) => p.id === id);
                        if (found && found.price && found.price > 0) {
                          setQuickEntryPrice(String(found.price));
                        } else {
                          setQuickEntryPrice('');
                        }
                      }}
                      className="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                      required
                    >
                      <option value="">-- Seleccionar pieza del almacén --</option>
                      {activePartsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.code}] {p.name} (Stock actual: {p.stock || 0})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-cyan-200 mb-1">
                      Cantidad (+Stock) *
                    </label>
                    <input
                      type="number"
                      id="quick-entry-qty-input"
                      min="1"
                      value={quickEntryQty}
                      onChange={(e) => setQuickEntryQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-white focus:outline-none focus:border-cyan-400"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-emerald-300 mb-1">
                      Precio Unit. ($)
                    </label>
                    <input
                      type="number"
                      id="quick-entry-price-input"
                      min="0"
                      step="0.01"
                      placeholder="Opcional"
                      value={quickEntryPrice}
                      onChange={(e) => setQuickEntryPrice(e.target.value)}
                      className="w-full bg-slate-900 border border-emerald-500/40 rounded-lg px-2.5 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-cyan-200 mb-1">
                      Nota / Factura
                    </label>
                    <input
                      type="text"
                      id="quick-entry-note-input"
                      placeholder="Ej: Compra hoy"
                      value={quickEntryNote}
                      onChange={(e) => setQuickEntryNote(e.target.value)}
                      className="w-full bg-slate-900 border border-cyan-500/40 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      id="quick-entry-submit-btn"
                      disabled={!quickEntryPartId || isSavingQuickEntry}
                      className="w-full py-2 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>{isSavingQuickEntry ? 'Guardando...' : 'Ingresar'}</span>
                    </button>
                  </div>
                </form>

                {quickEntryFeedback && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-100 text-xs flex items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      {quickEntryFeedback}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickEntryFeedback('')}
                      className="text-[11px] text-emerald-200 hover:text-white underline cursor-pointer shrink-0"
                    >
                      Cerrar
                    </button>
                  </div>
                )}
              </div>

              {/* SUB-VIEW A: TIMESTAMPED ENTRY MOVEMENTS */}
              {historySubView === 'entries' && (
                <div className="space-y-3">
                  {/* Date Filters Bar */}
                  <div className="flex items-center justify-between gap-2 flex-wrap bg-slate-800/60 p-3 rounded-xl border border-slate-700/70 text-xs">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Calendar className="w-4 h-4 text-cyan-400 mr-1" />
                      <button
                        type="button"
                        onClick={() => setHistoryPeriod('today')}
                        className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          historyPeriod === 'today'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        Ingresos de Hoy ({todayEntriesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryPeriod('yesterday')}
                        className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          historyPeriod === 'yesterday'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        Ayer
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryPeriod('week')}
                        className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          historyPeriod === 'week'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        Últimos 7 días
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryPeriod('all')}
                        className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                          historyPeriod === 'all'
                            ? 'bg-cyan-500 text-slate-950'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700'
                        }`}
                      >
                        Todo ({allStockEntries.length})
                      </button>
                      <div
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                          historyPeriod === 'specific_day'
                            ? 'bg-cyan-950/70 border-cyan-400 text-cyan-200'
                            : 'bg-slate-900 border-slate-700 text-slate-300'
                        }`}
                      >
                        <span className="text-[11px] font-semibold">Día:</span>
                        <input
                          type="date"
                          value={historySelectedDate}
                          onChange={(e) => {
                            if (e.target.value) {
                              setHistorySelectedDate(e.target.value);
                              setHistoryPeriod('specific_day');
                            }
                          }}
                          className="bg-transparent text-xs font-mono text-white focus:outline-none cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] font-bold">
                      <span className="text-cyan-300">
                        +{historySummary.totalUnitsAdded} unid. en {historySummary.movementsCount} mov.
                      </span>
                      {historySummary.totalValueAdded > 0 && (
                        <span className="text-emerald-400 font-mono">
                          Valor: {formatPriceUsd(historySummary.totalValueAdded)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Entries List */}
                  {filteredStockEntries.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 bg-slate-800/30 rounded-xl border border-dashed border-slate-700">
                      <History className="w-10 h-10 mx-auto mb-2 text-slate-500" />
                      <h4 className="text-sm font-bold text-slate-200">
                        {historyPeriod === 'today'
                          ? 'Aún no hay ingresos registrados el día de hoy'
                          : 'No se encontraron ingresos para este periodo'}
                      </h4>
                      <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                        Cuando ingreses una pieza nueva o agregues stock (+1, +5 o formulario superior), aparecerá aquí con su fecha y hora exacta. También puedes revisar todas las piezas que ya están en stock.
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setHistorySubView('current_stock')}
                          className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer transition-colors"
                        >
                          Ver Piezas Ya en Stock con Fecha/Hora ({inStockPartsWithDates.length})
                        </button>
                        {historyPeriod !== 'all' && allStockEntries.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryPeriod('all')}
                            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer transition-colors"
                          >
                            Ver Todo el Historial ({allStockEntries.length})
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="hidden lg:grid lg:grid-cols-[175px_110px_minmax(0,1fr)_120px_130px_110px] gap-3 px-4 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                        <div>Fecha y Hora</div>
                        <div>Clave</div>
                        <div>Pieza / Nota</div>
                        <div className="text-center">Ingresó</div>
                        <div className="text-center">Stock</div>
                        <div className="text-right">Valor</div>
                      </div>

                      {filteredStockEntries.map((entry) => {
                        const dt = formatEntryDateTime(entry.enteredAt);
                        return (
                          <div
                            key={entry.id}
                            className="p-3 sm:px-4 rounded-xl border bg-slate-800/60 border-slate-700/70 hover:border-cyan-500/40 transition-all flex flex-col lg:grid lg:grid-cols-[175px_110px_minmax(0,1fr)_120px_130px_110px] lg:items-center gap-2.5"
                          >
                            {/* Exact Date & Time */}
                            <div className="flex items-center gap-1.5 text-xs">
                              <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                              <div>
                                <div className="font-bold text-white leading-tight">
                                  {dt.dateLabel}{' '}
                                  <span className="font-mono text-cyan-300">{dt.timeLabel}</span>
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {entry.entryType === 'new_part' ? 'Pieza nueva' : 'Nuevo stock'}
                                  {entry.addedBy ? ` • ${entry.addedBy}` : ''}
                                </div>
                              </div>
                            </div>

                            {/* Code */}
                            <div>
                              <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-900 text-amber-400 border border-amber-500/30">
                                {entry.partCode}
                              </span>
                            </div>

                            {/* Name & Note */}
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">{entry.partName}</div>
                              {entry.note && (
                                <div className="text-[11px] text-slate-400 truncate mt-0.5">{entry.note}</div>
                              )}
                            </div>

                            {/* Quantity Added */}
                            <div className="flex items-center justify-between lg:justify-center">
                              <span className="lg:hidden text-xs text-slate-400">Ingresó:</span>
                              <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 whitespace-nowrap">
                                +{entry.quantityAdded} {entry.unit || 'pza'}
                              </span>
                            </div>

                            {/* Previous -> New Stock */}
                            <div className="flex items-center justify-between lg:justify-center text-xs font-mono">
                              <span className="lg:hidden text-slate-400 font-sans">Stock:</span>
                              <span className="text-slate-400">
                                {entry.previousStock}{' '}
                                <span className="text-cyan-400 font-bold">→ {entry.newStock}</span>
                              </span>
                            </div>

                            {/* Total Entry Value */}
                            <div className="flex items-center justify-between lg:justify-end">
                              <span className="lg:hidden text-xs text-slate-400">Valor:</span>
                              <span className="text-xs font-mono font-bold text-emerald-400">
                                {entry.totalCost && entry.totalCost > 0
                                  ? formatPriceUsd(entry.totalCost)
                                  : entry.unitPrice && entry.unitPrice > 0
                                  ? formatPriceUsd(entry.unitPrice * entry.quantityAdded)
                                  : '—'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-VIEW B: ALL PARTS CURRENTLY IN STOCK WITH EXACT ENTRY / REGISTRATION DATE & TIME */}
              {historySubView === 'current_stock' && (
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-500/40 text-xs text-indigo-200 flex items-center justify-between gap-2 flex-wrap">
                    <span className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>
                        Todas las piezas actualmente en stock ({inStockPartsWithDates.length}) ordenadas por la fecha y hora más reciente en que ingresó stock.
                      </span>
                    </span>
                  </div>

                  {inStockPartsWithDates.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 bg-slate-800/30 rounded-xl border border-dashed border-slate-700">
                      <Package className="w-10 h-10 mx-auto mb-2 text-slate-500" />
                      <p className="text-sm font-bold text-slate-200">No hay piezas con stock mayor a 0</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="hidden lg:grid lg:grid-cols-[185px_110px_minmax(0,1fr)_110px_110px_110px] gap-3 px-4 py-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800">
                        <div>Fecha y Hora de Ingreso</div>
                        <div>Clave</div>
                        <div>Pieza en Stock</div>
                        <div className="text-center">Stock Actual</div>
                        <div className="text-right">Precio / Valor</div>
                        <div className="text-right">Acción</div>
                      </div>

                      {inStockPartsWithDates.map((part) => {
                        const hasRecordedEntry = Boolean(part.lastStockAddedAt);
                        const dt = formatEntryDateTime(part.lastStockAddedAt || part.updatedAt || part.createdAt);
                        const unitPrice = Number(part.price || 0);
                        const totalVal = unitPrice * Math.max(0, Number(part.stock || 0));

                        return (
                          <div
                            key={part.id}
                            className="p-3 sm:px-4 rounded-xl border bg-slate-800/60 border-slate-700/70 hover:border-indigo-400/50 transition-all flex flex-col lg:grid lg:grid-cols-[185px_110px_minmax(0,1fr)_110px_110px_110px] lg:items-center gap-2.5"
                          >
                            <div className="flex items-center gap-1.5 text-xs">
                              <Clock
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  hasRecordedEntry ? 'text-cyan-400' : 'text-slate-400'
                                }`}
                              />
                              <div>
                                <div className="font-bold text-white leading-tight">
                                  {dt.dateLabel}{' '}
                                  <span className="font-mono text-cyan-300">{dt.timeLabel}</span>
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {hasRecordedEntry
                                    ? `Últ. ingreso: +${part.lastStockAddedQty || 0} ${part.unit || 'pza'}`
                                    : 'Stock previo en almacén'}
                                </div>
                              </div>
                            </div>

                            <div>
                              <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-slate-900 text-amber-400 border border-amber-500/30">
                                {part.code}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">{part.name}</div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {part.category || 'General'}
                                {Array.isArray(part.stockHistory) && part.stockHistory.length > 0
                                  ? ` • ${part.stockHistory.length} ${
                                      part.stockHistory.length === 1 ? 'ingreso registrado' : 'ingresos registrados'
                                    }`
                                  : ''}
                              </div>
                            </div>

                            <div className="flex items-center justify-between lg:justify-center">
                              <span className="lg:hidden text-xs text-slate-400">Stock:</span>
                              <span className="text-xs font-mono font-black px-2.5 py-1 rounded bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                                {part.stock} {part.unit || 'pza'}
                              </span>
                            </div>

                            <div className="flex items-center justify-between lg:justify-end">
                              <span className="lg:hidden text-xs text-slate-400">Precio / Valor:</span>
                              <div className="text-right">
                                <div className="text-xs font-mono font-bold text-emerald-400">
                                  {unitPrice > 0 ? formatPriceUsd(unitPrice) : 'Sin precio'}
                                </div>
                                {totalVal > 0 && (
                                  <div className="text-[10px] font-mono text-slate-400">
                                    Tot: {formatPriceUsd(totalVal)}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickEntryPartId(part.id);
                                  setQuickEntryPrice(unitPrice > 0 ? String(unitPrice) : '');
                                  setQuickEntryQty(1);
                                  modalBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 text-cyan-200 hover:text-slate-950 border border-cyan-500/40 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                              >
                                + Ingresar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap text-xs text-slate-400">
          <div className="flex items-center gap-2 flex-wrap">
            <span>
              Total en catálogo: <span className="font-bold text-white">{effectiveParts.length}</span> piezas registradas
            </span>
            {pricingSummary.totalInventoryValue > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 text-[11px] font-bold font-mono">
                <DollarSign className="w-3 h-3" />
                Valor stock: {formatPriceUsd(pricingSummary.totalInventoryValue)}
              </span>
            )}
            {duplicatePartsCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/40 text-[11px] font-bold">
                <Copy className="w-3 h-3" />
                {duplicatePartsCount} {duplicatePartsCount === 1 ? 'duplicado no usado' : 'duplicados no usados'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition-colors cursor-pointer"
          >
            Cerrar Catálogo
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {partToDelete && (
        <div className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-md w-full shadow-2xl animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-3">
              <Trash2 className="w-6 h-6" />
            </div>
            <h4 className="text-base font-bold text-white">
              ¿Eliminar esta pieza del catálogo?
            </h4>
            <p className="text-xs text-slate-300 mt-1.5">
              Estás a punto de borrar la pieza{' '}
              <strong className="text-amber-400 font-mono">[{partToDelete.code}] {partToDelete.name}</strong> del inventario. Esta acción no se puede deshacer.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPartToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md transition-colors"
              >
                {isDeleting ? 'Eliminando...' : 'Sí, borrar pieza'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset All Stock to 0 Confirmation Modal */}
      {isConfirmResetOpen && (
        <div className="fixed inset-0 z-60 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3.5">
              <RotateCcw className="w-6 h-6" />
            </div>
            <h4 className="text-base sm:text-lg font-bold text-white">
              ¿Poner el stock de todo el almacén a 0?
            </h4>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
              Esta acción pondrá en <strong className="text-amber-400 font-bold">0 unidades</strong> la cantidad de cada una de las <strong className="text-white">{parts.length} piezas</strong> registradas en el inventario.
            </p>
            <div className="mt-3 p-3 bg-slate-800/80 rounded-xl border border-slate-700/80 text-xs text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>No se borrarán las piezas, claves, nombres, categorías ni descripciones.</span>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsConfirmResetOpen(false)}
                disabled={isResettingStock}
                className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-slate-400 hover:text-white transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                id="confirm-reset-all-stock-btn"
                onClick={async () => {
                  if (!onResetAllPartsStock) return;
                  setIsResettingStock(true);
                  try {
                    await onResetAllPartsStock();
                    setIsConfirmResetOpen(false);
                  } catch (err) {
                    console.error(err);
                  } finally {
                    setIsResettingStock(false);
                  }
                }}
                disabled={isResettingStock}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black shadow-md transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5"
              >
                {isResettingStock ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>Restableciendo a 0...</span>
                  </>
                ) : (
                  <span>Sí, poner todo el stock a 0</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Part QR Viewer & Label Printer Modal */}
      <PartQrModal
        isOpen={Boolean(qrSinglePart) || isBatchQrModalOpen}
        onClose={() => {
          setQrSinglePart(null);
          setIsBatchQrModalOpen(false);
        }}
        part={qrSinglePart}
        partsBatch={isBatchQrModalOpen ? filteredParts : undefined}
      />
    </div>
  );
};
