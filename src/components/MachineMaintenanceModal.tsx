import React, { useState, useMemo } from 'react';
import { 
  Machine, 
  MachineMaintenance, 
  MachineMaintenanceLog, 
  MachineMaintenanceFrequency, 
  MaintenanceStatus,
  MachineStatus,
  TaskPriority, 
  Technician, 
  UserRole,
  isMachineMaintenanceAuthorizedUser,
  FREQUENCY_LABELS,
  FREQUENCY_SHORT_LABELS,
  MachineChecklistItem
} from '../types';
import { 
  Wrench, 
  Settings, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  Filter, 
  ShieldCheck, 
  Layers, 
  ListChecks, 
  UserCheck, 
  History, 
  X, 
  ChevronRight, 
  Download, 
  RefreshCw, 
  FileText,
  Lock,
  Tag,
  Check,
  Play,
  RotateCcw,
  LayoutGrid,
  Sparkles
} from 'lucide-react';
import {
  DEFAULT_MACHINES,
  DEFAULT_MACHINE_MAINTENANCES,
  DEFAULT_MAINTENANCE_LOGS
} from '../services/machineData';

interface MachineMaintenanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRole: UserRole;
  currentTechId?: string;
  technicians: Technician[];
  machines: Machine[];
  maintenances: MachineMaintenance[];
  logs: MachineMaintenanceLog[];
  onSaveMachine: (machine: Machine) => Promise<void>;
  onDeleteMachine: (machineId: string) => Promise<void>;
  onSaveMaintenance: (maintenance: MachineMaintenance) => Promise<void>;
  onDeleteMaintenance: (maintenanceId: string) => Promise<void>;
  onCompleteMaintenance: (
    maintenanceId: string, 
    techId: string, 
    techName: string, 
    notes?: string, 
    updatedChecklist?: MachineChecklistItem[]
  ) => Promise<void>;
  onResetCatalog?: () => Promise<void>;
}

export const MachineMaintenanceModal: React.FC<MachineMaintenanceModalProps> = ({
  isOpen,
  onClose,
  currentRole,
  currentTechId,
  technicians,
  machines: propMachines,
  maintenances: propMaintenances,
  logs: propLogs,
  onSaveMachine,
  onDeleteMachine,
  onSaveMaintenance,
  onDeleteMaintenance,
  onCompleteMaintenance,
  onResetCatalog
}) => {
  // Defensive fallbacks to ensure default 10 machines and 40 routines are always displayed even if prop arrays are initially empty
  const machines = useMemo(() => {
    return Array.isArray(propMachines) && propMachines.length > 0 ? propMachines : DEFAULT_MACHINES;
  }, [propMachines]);

  const maintenances = useMemo(() => {
    return Array.isArray(propMaintenances) && propMaintenances.length > 0 ? propMaintenances : DEFAULT_MACHINE_MAINTENANCES;
  }, [propMaintenances]);

  const logs = useMemo(() => {
    return Array.isArray(propLogs) && propLogs.length > 0 ? propLogs : DEFAULT_MAINTENANCE_LOGS;
  }, [propLogs]);

  // Active User Resolution
  const currentTech = technicians.find((t) => t.id === currentTechId);
  const isAuthorized = isMachineMaintenanceAuthorizedUser(
    currentRole, 
    currentTechId, 
    currentTech?.name, 
    currentTech?.username
  );

  // Authorized technicians pool (Kevin, Alejandra, Fernando)
  const authorizedTechs = useMemo(() => {
    return technicians.filter((t) => 
      isMachineMaintenanceAuthorizedUser('tecnico', t.id, t.name, t.username)
    );
  }, [technicians]);

  // Main navigation tabs: 'matrix' (División por Máquina: Semanal, Mensual, Trimestral, Anual), 'schedules', 'machines', 'history'
  const [activeTab, setActiveTab] = useState<'matrix' | 'schedules' | 'machines' | 'history'>('matrix');

  // Filters for Schedules & Matrix
  const [selectedMachineFilter, setSelectedMachineFilter] = useState<'todas' | string>('todas');
  const [selectedFrequency, setSelectedFrequency] = useState<'todas' | MachineMaintenanceFrequency>('todas');
  const [selectedStatus, setSelectedStatus] = useState<'todas' | MaintenanceStatus>('todas');
  const [selectedTechFilter, setSelectedTechFilter] = useState<'todos' | string>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [isResettingCatalog, setIsResettingCatalog] = useState(false);

  // Modals for CRUD
  const [isNewMaintenanceModalOpen, setIsNewMaintenanceModalOpen] = useState(false);
  const [editingMaintenance, setEditingMaintenance] = useState<MachineMaintenance | null>(null);

  const [isNewMachineModalOpen, setIsNewMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);

  const [completingMaintenance, setCompletingMaintenance] = useState<MachineMaintenance | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [completionChecklist, setCompletionChecklist] = useState<MachineChecklistItem[]>([]);
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);

  // Machine Form State
  const [machineFormData, setMachineFormData] = useState({
    name: '',
    code: '',
    category: 'Mecanizado',
    model: '',
    serialNumber: '',
    location: 'Área Mecánica',
    status: 'operativa' as MachineStatus,
    notes: ''
  });

  // Maintenance Form State
  const [maintenanceFormData, setMaintenanceFormData] = useState({
    machineId: '',
    title: '',
    description: '',
    frequency: 'mensual' as MachineMaintenanceFrequency,
    priority: 'media' as TaskPriority,
    scheduledDate: new Date().toISOString().split('T')[0],
    assignedTechId: authorizedTechs[0]?.id || '',
    checklistText: ''
  });

  // Filtered Machines for Matrix & Directory
  const filteredMachines = useMemo(() => {
    return machines.filter((m) => {
      // Machine Filter
      if (selectedMachineFilter !== 'todas' && m.id !== selectedMachineFilter && m.code !== selectedMachineFilter) {
        return false;
      }
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (m.name || '').toLowerCase().includes(q);
        const matchCode = (m.code || '').toLowerCase().includes(q);
        const matchCategory = (m.category || '').toLowerCase().includes(q);
        const matchBrand = (m.brand || '').toLowerCase().includes(q);
        const matchModel = (m.model || '').toLowerCase().includes(q);
        const machineRoutines = maintenances.filter((r) => r.machineId === m.id || r.machineCode === m.code);
        const matchRoutine = machineRoutines.some((r) => 
          (r.title || '').toLowerCase().includes(q) || (r.assignedTechName || '').toLowerCase().includes(q)
        );
        if (!matchName && !matchCode && !matchCategory && !matchBrand && !matchModel && !matchRoutine) {
          return false;
        }
      }
      // Tech Filter
      if (selectedTechFilter !== 'todos') {
        const machineRoutines = maintenances.filter((r) => r.machineId === m.id || r.machineCode === m.code);
        const hasTech = machineRoutines.some((r) => r.assignedTechId === selectedTechFilter);
        if (!hasTech) return false;
      }
      return true;
    });
  }, [machines, maintenances, selectedMachineFilter, searchQuery, selectedTechFilter]);

  // Filtered Maintenances for Schedules List
  const filteredMaintenances = useMemo(() => {
    return maintenances.filter((m) => {
      // Machine
      if (selectedMachineFilter !== 'todas' && m.machineId !== selectedMachineFilter && m.machineCode !== selectedMachineFilter) return false;
      // Frequency
      if (selectedFrequency !== 'todas' && m.frequency !== selectedFrequency) return false;
      // Status
      if (selectedStatus !== 'todas' && m.status !== selectedStatus) return false;
      // Tech
      if (selectedTechFilter !== 'todos' && m.assignedTechId !== selectedTechFilter) return false;
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchMachine = (m.machineName || '').toLowerCase().includes(q) || (m.machineCode || '').toLowerCase().includes(q);
        const matchTitle = (m.title || '').toLowerCase().includes(q);
        const matchTech = (m.assignedTechName || '').toLowerCase().includes(q);
        if (!matchMachine && !matchTitle && !matchTech) return false;
      }
      return true;
    });
  }, [maintenances, selectedMachineFilter, selectedFrequency, selectedStatus, selectedTechFilter, searchQuery]);

  // Frequency Stats
  const frequencyCounts = {
    total: maintenances.length,
    semanal: maintenances.filter((m) => m.frequency === 'semanal').length,
    mensual: maintenances.filter((m) => m.frequency === 'mensual').length,
    trimestral: maintenances.filter((m) => m.frequency === 'trimestral').length,
    anual: maintenances.filter((m) => m.frequency === 'anual').length
  };

  // Status Stats
  const statusCounts = {
    programado: maintenances.filter((m) => m.status === 'programado').length,
    en_proceso: maintenances.filter((m) => m.status === 'en_proceso').length,
    completado: maintenances.filter((m) => m.status === 'completado').length
  };

  // Helper to open Edit Machine Modal
  const handleOpenEditMachine = (machine: Machine) => {
    setEditingMachine(machine);
    setMachineFormData({
      name: machine.name,
      code: machine.code,
      category: machine.category,
      model: machine.model || '',
      serialNumber: machine.serialNumber || '',
      location: machine.location || 'Área Mecánica',
      status: machine.status,
      notes: machine.notes || ''
    });
    setIsNewMachineModalOpen(true);
  };

  // Helper to open Create Machine Modal
  const handleOpenCreateMachine = () => {
    setEditingMachine(null);
    setMachineFormData({
      name: '',
      code: `MQ-${Math.floor(100 + Math.random() * 900)}`,
      category: 'Mecanizado',
      model: '',
      serialNumber: '',
      location: 'Área Mecánica',
      status: 'operativa',
      notes: ''
    });
    setIsNewMachineModalOpen(true);
  };

  // Submit Machine Form
  const handleSubmitMachineForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!machineFormData.name || !machineFormData.code) return;

    const newMachine: Machine = {
      id: editingMachine ? editingMachine.id : `mach-${Date.now()}`,
      name: machineFormData.name.trim(),
      code: machineFormData.code.trim().toUpperCase(),
      category: machineFormData.category,
      model: machineFormData.model.trim() || undefined,
      serialNumber: machineFormData.serialNumber.trim() || undefined,
      location: machineFormData.location.trim() || undefined,
      status: machineFormData.status,
      notes: machineFormData.notes.trim() || undefined,
      createdAt: editingMachine?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await onSaveMachine(newMachine);
    setIsNewMachineModalOpen(false);
  };

  // Helper to open Edit Maintenance Modal
  const handleOpenEditMaintenance = (m: MachineMaintenance) => {
    setEditingMaintenance(m);
    setMaintenanceFormData({
      machineId: m.machineId,
      title: m.title,
      description: m.description || '',
      frequency: m.frequency,
      priority: m.priority,
      scheduledDate: m.scheduledDate.split('T')[0],
      assignedTechId: m.assignedTechId,
      checklistText: (m.checklist || []).map((c) => c.text).join('\n')
    });
    setIsNewMaintenanceModalOpen(true);
  };

  // Helper to open Create Maintenance Modal
  const handleOpenCreateMaintenance = (
    preselectedMachineId?: string,
    preselectedFrequency: MachineMaintenanceFrequency = 'mensual'
  ) => {
    setEditingMaintenance(null);
    const targetMachine = machines.find((m) => m.id === preselectedMachineId) || machines[0];
    setMaintenanceFormData({
      machineId: targetMachine?.id || '',
      title: '',
      description: '',
      frequency: preselectedFrequency,
      priority: 'media',
      scheduledDate: new Date().toISOString().split('T')[0],
      assignedTechId: authorizedTechs[0]?.id || '',
      checklistText: '1. Limpieza general y remoción de suciedad o residuos\n2. Verificación de niveles de lubricante y fluidos hidráulicos\n3. Revisión de presiones, voltajes o ruidos anormales\n4. Inspección de paradas de emergencia y sensores de seguridad'
    });
    setIsNewMaintenanceModalOpen(true);
  };

  // Submit Maintenance Form
  const handleSubmitMaintenanceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetMachine = machines.find((m) => m.id === maintenanceFormData.machineId);
    if (!targetMachine || !maintenanceFormData.title) return;

    const assignedTech = authorizedTechs.find((t) => t.id === maintenanceFormData.assignedTechId) || authorizedTechs[0];

    const checklistItems: MachineChecklistItem[] = maintenanceFormData.checklistText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((text, idx) => ({
        id: `chk-${idx + 1}`,
        text: text.replace(/^(\d+\.|\-|\*)\s*/, ''),
        isDone: false
      }));

    const maintenance: MachineMaintenance = {
      id: editingMaintenance ? editingMaintenance.id : `maint-${Date.now()}`,
      machineId: targetMachine.id,
      machineName: targetMachine.name,
      machineCode: targetMachine.code,
      title: maintenanceFormData.title.trim(),
      description: maintenanceFormData.description.trim() || undefined,
      frequency: maintenanceFormData.frequency,
      priority: maintenanceFormData.priority,
      status: editingMaintenance ? editingMaintenance.status : 'programado',
      scheduledDate: maintenanceFormData.scheduledDate,
      assignedTechId: assignedTech?.id || 'tech-1',
      assignedTechName: assignedTech?.name || 'Kevin Guardado',
      checklist: checklistItems.length > 0 ? checklistItems : undefined,
      createdAt: editingMaintenance?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await onSaveMaintenance(maintenance);
    setIsNewMaintenanceModalOpen(false);
  };

  // Helper to open Complete Maintenance Modal
  const handleOpenCompleteModal = (m: MachineMaintenance) => {
    setCompletingMaintenance(m);
    setCompletionNotes(m.completionNotes || '');
    setCompletionChecklist(
      m.checklist && m.checklist.length > 0 
        ? m.checklist.map((item) => ({ ...item }))
        : [
            { id: '1', text: 'Inspección visual general y limpieza', isDone: true },
            { id: '2', text: 'Chequeo de lubricación y niveles de aceite', isDone: true },
            { id: '3', text: 'Prueba de funcionamiento y seguridad', isDone: true }
          ]
    );
  };

  const handleToggleChecklistItem = (index: number) => {
    setCompletionChecklist((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], isDone: !copy[index].isDone };
      return copy;
    });
  };

  // Submit Completion
  const handleSubmitCompletion = async () => {
    if (!completingMaintenance) return;
    setIsSubmittingCompletion(true);
    try {
      const isManagerRole = currentRole === 'admin' || currentRole === 'coordinador';
      const techToCreditId = isManagerRole
        ? completingMaintenance.assignedTechId
        : (currentTechId || completingMaintenance.assignedTechId);

      const techToCreditName = isManagerRole
        ? completingMaintenance.assignedTechName
        : (currentTech?.name || completingMaintenance.assignedTechName);

      await onCompleteMaintenance(
        completingMaintenance.id,
        techToCreditId,
        techToCreditName,
        completionNotes.trim() || undefined,
        completionChecklist
      );

      setCompletingMaintenance(null);
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  // Quick export log to CSV
  const handleExportLogsCsv = () => {
    if (logs.length === 0) return;
    const headers = ['ID Registro', 'Máquina', 'Código', 'Título', 'Frecuencia', 'Fecha Realizado', 'Técnico', 'Notas'];
    const rows = logs.map((log) => [
      log.id,
      `"${log.machineName.replace(/"/g, '""')}"`,
      log.machineCode,
      `"${log.title.replace(/"/g, '""')}"`,
      FREQUENCY_SHORT_LABELS[log.frequency] || log.frequency,
      new Date(log.completedAt).toLocaleString('es-ES'),
      `"${log.technicianName.replace(/"/g, '""')}"`,
      `"${(log.completionNotes || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `bitacora_mantenimiento_maquinas_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isOpen) return null;

  // If unauthorized user accesses this view
  if (!isAuthorized) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-fadeIn">
        <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-rose-200 dark:border-rose-900/60 text-center">
          <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-800">
            <Lock className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white mb-2">
            Apartado Restringido
          </h3>
          <p className="text-sm text-slate-600 dark:text-zinc-400 mb-6 leading-relaxed">
            El módulo de mantenimiento preventivo y programado de máquinas está habilitado exclusivamente para el <strong className="text-slate-900 dark:text-white">Administrador</strong> y los técnicos autorizados: <strong className="text-indigo-600 dark:text-indigo-400">Kevin Guardado, Alejandra Rivera y Fernando Rosales</strong>.
          </p>
          <button
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white font-bold text-sm transition-all cursor-pointer"
          >
            Entendido, Regresar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-50 dark:bg-zinc-900 w-full max-w-6xl max-h-[94vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-5 sm:px-7 py-4.5 bg-white dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/25 shrink-0">
              <Settings className="w-6 h-6 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">
                  Módulo Exclusivo
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-400">
                  Admin • Kevin • Alejandra • Fernando
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Mantenimiento de Máquinas
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 rounded-2xl hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 transition-colors"
              title="Cerrar ventana"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Navigation & Global Actions Bar */}
        <div className="px-5 sm:px-7 py-3 bg-white dark:bg-zinc-900/60 border-b border-slate-200 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Main Navigation Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800/80 rounded-2xl border border-slate-200 dark:border-zinc-700/60 text-xs font-bold">
            <button
              onClick={() => setActiveTab('matrix')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeTab === 'matrix'
                  ? 'bg-white dark:bg-zinc-900 text-violet-600 dark:text-violet-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Matriz por Máquina ({machines.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('schedules')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeTab === 'schedules'
                  ? 'bg-white dark:bg-zinc-900 text-violet-600 dark:text-violet-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Lista de Tareas ({maintenances.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('machines')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeTab === 'machines'
                  ? 'bg-white dark:bg-zinc-900 text-violet-600 dark:text-violet-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Fichas Técnicas ({machines.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white dark:bg-zinc-900 text-violet-600 dark:text-violet-400 shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Bitácora ({logs.length})</span>
            </button>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {onResetCatalog && (
              <button
                onClick={async () => {
                  if (window.confirm('¿Deseas restaurar el catálogo oficial de 10 máquinas y 40 rutinas divididas en Semanal, Mensual, Trimestral y Anual?')) {
                    setIsResettingCatalog(true);
                    try {
                      await onResetCatalog();
                    } finally {
                      setIsResettingCatalog(false);
                    }
                  }
                }}
                disabled={isResettingCatalog}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold transition-all border border-slate-200 dark:border-zinc-700 cursor-pointer disabled:opacity-50"
                title="Recargar las 10 máquinas oficiales y 40 rutinas predeterminadas"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${isResettingCatalog ? 'animate-spin' : ''}`} />
                <span>{isResettingCatalog ? 'Restaurando...' : 'Restablecer 10 Máquinas'}</span>
              </button>
            )}

            {(activeTab === 'matrix' || activeTab === 'schedules') && (
              <button
                onClick={() => handleOpenCreateMaintenance()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Programar Rutina</span>
              </button>
            )}

            {activeTab === 'machines' && (
              <button
                onClick={handleOpenCreateMachine}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Máquina</span>
              </button>
            )}

            {activeTab === 'history' && logs.length > 0 && (
              <button
                onClick={handleExportLogsCsv}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descargar CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">

          {/* TAB: MATRIZ DE MANTENIMIENTO POR MÁQUINA (Semanal, Mensual, Trimestral, Anual) */}
          {activeTab === 'matrix' && (
            <div className="space-y-6">
              
              {/* Header Info Banner */}
              <div className="bg-gradient-to-r from-violet-900/10 via-indigo-900/10 to-blue-900/10 dark:from-violet-950/40 dark:via-indigo-950/30 dark:to-blue-950/40 p-4 sm:p-5 rounded-3xl border border-violet-200/80 dark:border-violet-800/50 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-violet-500/20">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                      División de Mantenimiento por Máquina
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-2xl leading-relaxed mt-0.5">
                      Supervisa y ejecuta los 4 ciclos obligatorios: <span className="font-bold text-teal-600 dark:text-teal-400">📅 Semanal (7d)</span>, <span className="font-bold text-blue-600 dark:text-blue-400">📆 Mensual (30d)</span>, <span className="font-bold text-purple-600 dark:text-purple-400">🗓️ Trimestral (90d)</span> y <span className="font-bold text-amber-600 dark:text-amber-400">🎯 Anual (365d)</span> para las 10 máquinas oficiales del taller.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-zinc-300">
                    <span className="text-violet-600 dark:text-violet-400">{filteredMachines.length}</span> de {machines.length} Máquinas
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-bold text-slate-700 dark:text-zinc-300">
                    <span className="text-emerald-600 dark:text-emerald-400">{maintenances.length}</span> Rutinas
                  </div>
                </div>
              </div>

              {/* Filters Bar: Search, Select Machine, Select Tech */}
              <div className="bg-white dark:bg-zinc-900 p-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                
                {/* Search */}
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filtrar por máquina, código, tarea o técnico..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                {/* Machine Dropdown Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Máquina:</span>
                  <select
                    value={selectedMachineFilter}
                    onChange={(e) => setSelectedMachineFilter(e.target.value)}
                    className="bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none max-w-[220px]"
                  >
                    <option value="todas">Todas las Máquinas ({machines.length})</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} - {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tech Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Responsable:</span>
                  <select
                    value={selectedTechFilter}
                    onChange={(e) => setSelectedTechFilter(e.target.value)}
                    className="bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  >
                    <option value="todos">Todos los Técnicos ({authorizedTechs.length})</option>
                    {authorizedTechs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(selectedMachineFilter !== 'todas' || selectedTechFilter !== 'todos' || searchQuery.trim()) && (
                  <button
                    onClick={() => {
                      setSelectedMachineFilter('todas');
                      setSelectedTechFilter('todos');
                      setSearchQuery('');
                    }}
                    className="text-xs text-violet-600 dark:text-violet-400 hover:underline font-bold cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>

              {/* Machines Matrix List */}
              {filteredMachines.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-3xl border border-dashed border-slate-300 dark:border-zinc-800 p-8">
                  <Settings className="w-12 h-12 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
                  <h4 className="text-base font-bold text-slate-800 dark:text-zinc-200">
                    No se encontraron máquinas con los filtros actuales
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto mt-1 mb-4">
                    Prueba cambiando los términos de búsqueda o el filtro de máquinas.
                  </p>
                  <button
                    onClick={() => {
                      setSelectedMachineFilter('todas');
                      setSelectedTechFilter('todos');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    Ver Todas las Máquinas
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {filteredMachines.map((machine) => {
                    const machineMaints = maintenances.filter(
                      (m) => m.machineId === machine.id || m.machineCode === machine.code
                    );

                    const freqConfigs: {
                      key: MachineMaintenanceFrequency;
                      title: string;
                      period: string;
                      icon: string;
                      accentColor: string;
                      badgeColor: string;
                      borderTop: string;
                    }[] = [
                      {
                        key: 'semanal',
                        title: 'Semanal',
                        period: 'Cada 7 días',
                        icon: '📅',
                        accentColor: 'text-teal-600 dark:text-teal-400',
                        badgeColor: 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
                        borderTop: 'border-t-2 border-t-teal-500'
                      },
                      {
                        key: 'mensual',
                        title: 'Mensual',
                        period: 'Cada 30 días',
                        icon: '📆',
                        accentColor: 'text-blue-600 dark:text-blue-400',
                        badgeColor: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
                        borderTop: 'border-t-2 border-t-blue-500'
                      },
                      {
                        key: 'trimestral',
                        title: 'Trimestral',
                        period: 'Cada 3 meses',
                        icon: '🗓️',
                        accentColor: 'text-purple-600 dark:text-purple-400',
                        badgeColor: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
                        borderTop: 'border-t-2 border-t-purple-500'
                      },
                      {
                        key: 'anual',
                        title: 'Anual',
                        period: 'Cada 12 meses',
                        icon: '🎯',
                        accentColor: 'text-amber-600 dark:text-amber-400',
                        badgeColor: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
                        borderTop: 'border-t-2 border-t-amber-500'
                      }
                    ];

                    return (
                      <div
                        key={machine.id}
                        className="bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden transition-all hover:shadow-md"
                      >
                        {/* Machine Header */}
                        <div className="p-4 sm:p-5 bg-slate-50/70 dark:bg-zinc-800/40 border-b border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-black px-2.5 py-1 rounded-xl bg-slate-900 text-white dark:bg-zinc-800 shadow-xs">
                              {machine.code}
                            </span>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                                  {machine.name}
                                </h4>
                                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                                  machine.status === 'operativa'
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                    : machine.status === 'en_mantenimiento'
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                }`}>
                                  {machine.status === 'operativa' ? 'Operativa' : machine.status === 'en_mantenimiento' ? 'En Mantenimiento' : 'Fuera de Servicio'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>{machine.category}</span>
                                <span>•</span>
                                <span>{machine.location || 'Área Principal'}</span>
                                {machine.brand && (
                                  <>
                                    <span>•</span>
                                    <span className="font-medium text-slate-700 dark:text-zinc-300">
                                      {machine.brand} {machine.model || ''}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleOpenCreateMaintenance(machine.id)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/50 dark:hover:bg-violet-900/50 text-violet-700 dark:text-violet-300 text-xs font-bold transition-all cursor-pointer"
                              title="Programar otra rutina para esta máquina"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>+ Rutina</span>
                            </button>
                            <button
                              onClick={() => handleOpenEditMachine(machine)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                              title="Editar máquina"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* 4 Frequencies Grid (Semanal, Mensual, Trimestral, Anual) */}
                        <div className="p-4 sm:p-5">
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            {freqConfigs.map((cfg) => {
                              const maint = machineMaints.find((m) => m.frequency === cfg.key);

                              if (!maint) {
                                return (
                                  <div
                                    key={cfg.key}
                                    className={`p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/40 flex flex-col items-center justify-center text-center gap-2.5 min-h-[220px] ${cfg.borderTop}`}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-sm">{cfg.icon}</span>
                                      <span className={`text-xs font-black uppercase ${cfg.accentColor}`}>
                                        {cfg.title}
                                      </span>
                                    </div>
                                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                                      {cfg.period}
                                    </span>
                                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                                      Sin rutina activa
                                    </p>
                                    <button
                                      onClick={() => handleOpenCreateMaintenance(machine.id, cfg.key)}
                                      className="mt-1 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 flex items-center gap-1"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Programar</span>
                                    </button>
                                  </div>
                                );
                              }

                              // Calculate status dates
                              const scheduledDateObj = new Date(maint.scheduledDate);
                              const now = new Date();
                              now.setHours(0, 0, 0, 0);
                              const diffTime = scheduledDateObj.getTime() - now.getTime();
                              const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                              const isOverdue = maint.status !== 'completado' && diffDays < 0;
                              const isDueToday = maint.status !== 'completado' && diffDays === 0;

                              return (
                                <div
                                  key={cfg.key}
                                  className={`p-4 rounded-2xl border bg-white dark:bg-zinc-900/90 flex flex-col justify-between gap-3 shadow-2xs hover:shadow-sm transition-all ${cfg.borderTop} ${
                                    isOverdue
                                      ? 'border-rose-300 dark:border-rose-900/60 ring-1 ring-rose-400/20'
                                      : maint.status === 'completado'
                                      ? 'border-emerald-200 dark:border-emerald-900/40'
                                      : 'border-slate-200 dark:border-zinc-800'
                                  }`}
                                >
                                  <div>
                                    {/* Frequency & Status Header */}
                                    <div className="flex items-center justify-between gap-1 mb-2">
                                      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border flex items-center gap-1 ${cfg.badgeColor}`}>
                                        <span>{cfg.icon}</span>
                                        <span>{cfg.title}</span>
                                      </span>

                                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                                        maint.status === 'completado'
                                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                          : maint.status === 'en_proceso'
                                          ? 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 animate-pulse'
                                          : isOverdue
                                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                          : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                                      }`}>
                                        {maint.status === 'completado' && <CheckCircle2 className="w-3 h-3" />}
                                        {maint.status === 'en_proceso' && <Clock className="w-3 h-3" />}
                                        {maint.status === 'programado' && <Calendar className="w-3 h-3" />}
                                        <span>{maint.status === 'completado' ? 'Completado' : maint.status === 'en_proceso' ? 'En Proceso' : isOverdue ? 'Vencido' : 'Programado'}</span>
                                      </span>
                                    </div>

                                    {/* Title */}
                                    <h5 className="text-xs font-black text-slate-900 dark:text-white line-clamp-2 leading-snug">
                                      {maint.title}
                                    </h5>

                                    {maint.description && (
                                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                                        {maint.description}
                                      </p>
                                    )}

                                    {/* Tech & Date */}
                                    <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-1 text-[11px]">
                                      <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
                                        <span className="text-[10px] uppercase font-bold text-slate-400">Fecha:</span>
                                        <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                          {maint.scheduledDate ? new Date(maint.scheduledDate).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }) : 'Programado'}
                                          {isOverdue && <span className="text-rose-600 dark:text-rose-400 font-bold ml-1">({Math.abs(diffDays)}d)</span>}
                                          {isDueToday && <span className="text-amber-600 dark:text-amber-400 font-bold ml-1">(Hoy)</span>}
                                        </span>
                                      </div>

                                      <div className="flex items-center justify-between text-slate-600 dark:text-zinc-400">
                                        <span className="text-[10px] uppercase font-bold text-slate-400">Técnico:</span>
                                        <span className="font-bold text-indigo-600 dark:text-indigo-400 truncate max-w-[120px]">
                                          {(maint.assignedTechName || 'Técnico').split(' ')[0]}
                                        </span>
                                      </div>

                                      {/* Checklist preview */}
                                      {maint.checklist && maint.checklist.length > 0 && (
                                        <div className="text-[10px] text-slate-500 dark:text-zinc-400 flex items-center gap-1 pt-0.5">
                                          <ListChecks className="w-3 h-3 text-violet-500 shrink-0" />
                                          <span>{maint.checklist.length} tareas en lista</span>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Actions bottom bar */}
                                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-1">
                                    <div className="flex items-center gap-0.5">
                                      <button
                                        onClick={() => handleOpenEditMaintenance(maint)}
                                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 rounded hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                                        title="Editar rutina"
                                      >
                                        <Edit2 className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => onDeleteMaintenance(maint.id)}
                                        className="p-1 text-rose-400 hover:text-rose-600 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                        title="Eliminar rutina"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>

                                    <div className="flex items-center gap-1">
                                      {maint.status === 'programado' && (
                                        <button
                                          onClick={async () => {
                                            await onSaveMaintenance({
                                              ...maint,
                                              status: 'en_proceso',
                                              updatedAt: new Date().toISOString()
                                            });
                                          }}
                                          className="px-2 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold shadow-xs cursor-pointer active:scale-95 flex items-center gap-1"
                                          title="Iniciar labores de mantenimiento"
                                        >
                                          <Play className="w-3 h-3 fill-current" />
                                          <span>Iniciar</span>
                                        </button>
                                      )}

                                      {maint.status !== 'completado' ? (
                                        <button
                                          onClick={() => handleOpenCompleteModal(maint)}
                                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black shadow-xs cursor-pointer active:scale-95 flex items-center gap-1"
                                          title="Completar y programar siguiente ciclo"
                                        >
                                          <CheckCircle2 className="w-3 h-3" />
                                          <span>Completar</span>
                                        </button>
                                      ) : (
                                        <button
                                          onClick={() => handleOpenCompleteModal(maint)}
                                          className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                          title="Re-ejecutar servicio"
                                        >
                                          <RefreshCw className="w-2.5 h-2.5" />
                                          <span>Re-ejecutar</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: SCHEDULES */}
          {activeTab === 'schedules' && (
            <div className="space-y-5">
              
              {/* Frequency Cards Filter (Semanales, Mensuales, Trimestrales, Anuales) */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                
                {/* Todas */}
                <button
                  onClick={() => setSelectedFrequency('todas')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedFrequency === 'todas'
                      ? 'bg-violet-600 text-white border-violet-700 shadow-md ring-2 ring-violet-400/40'
                      : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-violet-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="text-[10px] uppercase font-bold tracking-wider opacity-80">Todas</div>
                  <div className="text-xl font-black mt-0.5">{frequencyCounts.total}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 truncate">Total rutinas</div>
                </button>

                {/* Semanales */}
                <button
                  onClick={() => setSelectedFrequency('semanal')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedFrequency === 'semanal'
                      ? 'bg-teal-600 text-white border-teal-700 shadow-md ring-2 ring-teal-400/40'
                      : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-teal-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">📅 Semanal</span>
                    <span className="w-2 h-2 rounded-full bg-teal-400" />
                  </div>
                  <div className="text-xl font-black mt-0.5">{frequencyCounts.semanal}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 truncate">Cada 7 días</div>
                </button>

                {/* Mensuales */}
                <button
                  onClick={() => setSelectedFrequency('mensual')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedFrequency === 'mensual'
                      ? 'bg-blue-600 text-white border-blue-700 shadow-md ring-2 ring-blue-400/40'
                      : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-blue-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">📆 Mensual</span>
                    <span className="w-2 h-2 rounded-full bg-blue-400" />
                  </div>
                  <div className="text-xl font-black mt-0.5">{frequencyCounts.mensual}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 truncate">Cada 30 días</div>
                </button>

                {/* Trimestrales */}
                <button
                  onClick={() => setSelectedFrequency('trimestral')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    selectedFrequency === 'trimestral'
                      ? 'bg-purple-600 text-white border-purple-700 shadow-md ring-2 ring-purple-400/40'
                      : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-purple-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">🗓️ Trimestral</span>
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                  </div>
                  <div className="text-xl font-black mt-0.5">{frequencyCounts.trimestral}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 truncate">Cada 3 meses</div>
                </button>

                {/* Anuales */}
                <button
                  onClick={() => setSelectedFrequency('anual')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer col-span-2 sm:col-span-1 ${
                    selectedFrequency === 'anual'
                      ? 'bg-amber-600 text-white border-amber-700 shadow-md ring-2 ring-amber-400/40'
                      : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-amber-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">🎯 Anual</span>
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                  </div>
                  <div className="text-xl font-black mt-0.5">{frequencyCounts.anual}</div>
                  <div className="text-[11px] opacity-75 mt-0.5 truncate">Cada 12 meses</div>
                </button>
              </div>

              {/* Search & Secondary Filters Bar */}
              <div className="bg-white dark:bg-zinc-900 p-3.5 rounded-2xl border border-slate-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                
                {/* Search */}
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Buscar por máquina, código, título o técnico..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                  />
                </div>

                {/* Machine Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Máquina:</span>
                  <select
                    value={selectedMachineFilter}
                    onChange={(e) => setSelectedMachineFilter(e.target.value)}
                    className="bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none max-w-[200px]"
                  >
                    <option value="todas">Todas las Máquinas ({machines.length})</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} - {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Estado:</span>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value as any)}
                    className="bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  >
                    <option value="todas">Todos los Estados</option>
                    <option value="programado">Programados ({statusCounts.programado})</option>
                    <option value="en_proceso">En Proceso ({statusCounts.en_proceso})</option>
                    <option value="completado">Completados ({statusCounts.completado})</option>
                  </select>
                </div>

                {/* Tech Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Responsable:</span>
                  <select
                    value={selectedTechFilter}
                    onChange={(e) => setSelectedTechFilter(e.target.value)}
                    className="bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  >
                    <option value="todos">Todos los Técnicos Autorizados</option>
                    {authorizedTechs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {(selectedMachineFilter !== 'todas' || selectedFrequency !== 'todas' || selectedStatus !== 'todas' || selectedTechFilter !== 'todos' || searchQuery.trim()) && (
                  <button
                    onClick={() => {
                      setSelectedMachineFilter('todas');
                      setSelectedFrequency('todas');
                      setSelectedStatus('todas');
                      setSelectedTechFilter('todos');
                      setSearchQuery('');
                    }}
                    className="text-xs text-violet-600 dark:text-violet-400 hover:underline font-bold cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>

              {/* Maintenances List */}
              {filteredMaintenances.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-3xl border border-dashed border-slate-300 dark:border-zinc-800 p-8">
                  <Settings className="w-12 h-12 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
                  <h4 className="text-base font-bold text-slate-800 dark:text-zinc-200">
                    No hay mantenimientos programados con estos filtros
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto mt-1 mb-4">
                    Puedes programar nuevos mantenimientos semanales, mensuales, trimestrales o anuales para cualquier máquina.
                  </p>
                  <button
                    onClick={() => handleOpenCreateMaintenance()}
                    className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition-all shadow-xs"
                  >
                    + Programar Rutina de Mantenimiento
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredMaintenances.map((maint) => {
                    // Calculate days remaining
                    const scheduledDateObj = new Date(maint.scheduledDate);
                    const now = new Date();
                    now.setHours(0, 0, 0, 0);
                    const diffTime = scheduledDateObj.getTime() - now.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                    const isOverdue = maint.status !== 'completado' && diffDays < 0;
                    const isDueToday = maint.status !== 'completado' && diffDays === 0;

                    // Frequency color map
                    const freqColors: Record<MachineMaintenanceFrequency, { bg: string; text: string; border: string }> = {
                      semanal: { bg: 'bg-teal-50 dark:bg-teal-950/50', text: 'text-teal-700 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-800' },
                      mensual: { bg: 'bg-blue-50 dark:bg-blue-950/50', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800' },
                      trimestral: { bg: 'bg-purple-50 dark:bg-purple-950/50', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800' },
                      anual: { bg: 'bg-amber-50 dark:bg-amber-950/50', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800' }
                    };

                    const fc = freqColors[maint.frequency] || freqColors.mensual;

                    return (
                      <div
                        key={maint.id}
                        className={`bg-white dark:bg-zinc-900 rounded-3xl p-5 border transition-all shadow-xs hover:shadow-md flex flex-col justify-between ${
                          isOverdue 
                            ? 'border-rose-300 dark:border-rose-900/60 ring-1 ring-rose-400/30' 
                            : maint.status === 'completado'
                            ? 'border-emerald-200 dark:border-emerald-900/40 opacity-90'
                            : 'border-slate-200 dark:border-zinc-800'
                        }`}
                      >
                        <div>
                          {/* Top Badges */}
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {/* Machine Badge */}
                              <span className="font-mono text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-slate-900 text-white dark:bg-zinc-800">
                                {maint.machineCode}
                              </span>

                              {/* Frequency Badge */}
                              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border ${fc.bg} ${fc.text} ${fc.border}`}>
                                {FREQUENCY_SHORT_LABELS[maint.frequency]}
                              </span>

                              {/* Priority Badge */}
                              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-lg ${
                                maint.priority === 'urgente' 
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300' 
                                  : maint.priority === 'alta'
                                  ? 'bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300'
                                  : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                              }`}>
                                {maint.priority}
                              </span>
                            </div>

                            {/* Status Badge */}
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                              maint.status === 'completado'
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                : maint.status === 'en_proceso'
                                ? 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 animate-pulse'
                                : isOverdue
                                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                            }`}>
                              {maint.status === 'completado' && <CheckCircle2 className="w-3.5 h-3.5" />}
                              {maint.status === 'en_proceso' && <Clock className="w-3.5 h-3.5" />}
                              {maint.status === 'programado' && <Calendar className="w-3.5 h-3.5" />}
                              <span className="capitalize">
                                {maint.status === 'completado' ? 'Completado' : maint.status === 'en_proceso' ? 'En Proceso' : isOverdue ? 'Vencido' : 'Programado'}
                              </span>
                            </span>
                          </div>

                          {/* Machine Name and Title */}
                          <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                            {maint.machineName}
                          </div>
                          <h4 className="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 leading-snug">
                            {maint.title}
                          </h4>

                          {maint.description && (
                            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                              {maint.description}
                            </p>
                          )}

                          {/* Date & Responsible Tech */}
                          <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between text-xs gap-2">
                            <div className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-400 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-violet-500" />
                              <span>{maint.scheduledDate ? new Date(maint.scheduledDate).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Programado'}</span>
                              {isOverdue && (
                                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 ml-1">
                                  ({Math.abs(diffDays)}d atrasado)
                                </span>
                              )}
                              {isDueToday && (
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 ml-1">
                                  (Hoy)
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-zinc-200">
                              <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                              <span>{maint.assignedTechName || 'Técnico Asignado'}</span>
                            </div>
                          </div>

                          {/* Checklist preview */}
                          {maint.checklist && maint.checklist.length > 0 && (
                            <div className="mt-2 text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 bg-slate-50 dark:bg-zinc-800/40 px-2.5 py-1 rounded-lg">
                              <ListChecks className="w-3.5 h-3.5 text-violet-500" />
                              <span>{maint.checklist.filter((c) => c.isDone || c.completed).length} de {maint.checklist.length} tareas de verificación completadas</span>
                            </div>
                          )}

                          {/* Completion Info */}
                          {maint.status === 'completado' && maint.completedAt && (
                            <div className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-2 rounded-xl border border-emerald-200 dark:border-emerald-900/40">
                              <span className="font-bold">Realizado por:</span> {maint.completedByTechName || maint.assignedTechName} el {new Date(maint.completedAt).toLocaleDateString('es-ES')}
                              {maint.completionNotes && (
                                <p className="italic mt-0.5">"{maint.completionNotes}"</p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions Bottom Bar */}
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleOpenEditMaintenance(maint)}
                              className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
                              title="Editar mantenimiento"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => onDeleteMaintenance(maint.id)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                              title="Eliminar mantenimiento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            {maint.status === 'programado' && (
                              <button
                                onClick={async () => {
                                  await onSaveMaintenance({
                                    ...maint,
                                    status: 'en_proceso',
                                    updatedAt: new Date().toISOString()
                                  });
                                }}
                                className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Iniciar</span>
                              </button>
                            )}

                            {maint.status !== 'completado' ? (
                              <button
                                onClick={() => handleOpenCompleteModal(maint)}
                                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Completar y Programar Siguiente</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => handleOpenCompleteModal(maint)}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-bold transition-colors flex items-center gap-1"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Re-ejecutar</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PARQUE DE MÁQUINAS */}
          {activeTab === 'machines' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Catálogo de Maquinaria y Equipos
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Gestiona los equipos a los que se les asignan mantenimientos semanales, mensuales, trimestrales y anuales.
                  </p>
                </div>

                <button
                  onClick={handleOpenCreateMachine}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar Máquina</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {machines.map((machine) => {
                  const machineMaints = maintenances.filter((m) => m.machineId === machine.id || m.machineCode === machine.code);
                  const machineMaintCount = machineMaints.length;
                  const machinePendingCount = machineMaints.filter((m) => m.status !== 'completado').length;
                  const hasSemanal = machineMaints.some((m) => m.frequency === 'semanal');
                  const hasMensual = machineMaints.some((m) => m.frequency === 'mensual');
                  const hasTrimestral = machineMaints.some((m) => m.frequency === 'trimestral');
                  const hasAnual = machineMaints.some((m) => m.frequency === 'anual');

                  return (
                    <div
                      key={machine.id}
                      className="bg-white dark:bg-zinc-900 rounded-3xl p-5 border border-slate-200 dark:border-zinc-800 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-mono text-xs font-black px-2.5 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            {machine.code}
                          </span>
                          <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                            machine.status === 'operativa'
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : machine.status === 'en_mantenimiento'
                              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          }`}>
                            {machine.status === 'operativa' ? 'Operativa' : machine.status === 'en_mantenimiento' ? 'En Mantenimiento' : 'Fuera de Servicio'}
                          </span>
                        </div>

                        <h4 className="text-base font-black text-slate-900 dark:text-white">
                          {machine.name}
                        </h4>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                          {machine.category} • {machine.location || 'Área Principal'}
                        </div>

                        {machine.model && (
                          <div className="text-[11px] text-slate-600 dark:text-zinc-400 mt-2 font-mono">
                            Mod: {machine.model} {machine.serialNumber ? `| S/N: ${machine.serialNumber}` : ''}
                          </div>
                        )}

                        {machine.notes && (
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 bg-slate-50 dark:bg-zinc-800/40 p-2 rounded-xl">
                            {machine.notes}
                          </p>
                        )}

                        {/* Frequencies Status Badges */}
                        <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-zinc-800/80">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                            Ciclos Programados (4):
                          </div>
                          <div className="grid grid-cols-4 gap-1 text-[10px] font-bold text-center">
                            <span className={`py-1 rounded-md border ${hasSemanal ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800' : 'bg-slate-100 dark:bg-zinc-800 text-slate-400 border-dashed border-slate-300'}`}>
                              Semanal
                            </span>
                            <span className={`py-1 rounded-md border ${hasMensual ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' : 'bg-slate-100 dark:bg-zinc-800 text-slate-400 border-dashed border-slate-300'}`}>
                              Mensual
                            </span>
                            <span className={`py-1 rounded-md border ${hasTrimestral ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800' : 'bg-slate-100 dark:bg-zinc-800 text-slate-400 border-dashed border-slate-300'}`}>
                              Trimestral
                            </span>
                            <span className={`py-1 rounded-md border ${hasAnual ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800' : 'bg-slate-100 dark:bg-zinc-800 text-slate-400 border-dashed border-slate-300'}`}>
                              Anual
                            </span>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-slate-500 dark:text-zinc-400">Total rutinas:</span>
                          <span className="font-bold text-violet-600 dark:text-violet-400">
                            {machineMaintCount} ({machinePendingCount} pendientes)
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                        <button
                          onClick={() => {
                            setSelectedMachineFilter(machine.id);
                            setActiveTab('matrix');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1"
                          title="Ver matriz de mantenimiento de esta máquina"
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>Ver Matriz</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenCreateMaintenance(machine.id)}
                            className="p-1.5 text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/50 rounded-lg transition-colors cursor-pointer"
                            title="Programar nueva rutina"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEditMachine(machine)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            title="Editar máquina"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteMachine(machine.id)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Eliminar máquina"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: BITÁCORA E HISTORIAL */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Historial de Mantenimientos Realizados
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Registro auditable con fecha, técnico ejecutor y notas de servicio.
                  </p>
                </div>
              </div>

              {logs.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-3xl border border-dashed border-slate-300 dark:border-zinc-800 p-8">
                  <History className="w-12 h-12 text-slate-300 dark:text-zinc-700 mx-auto mb-3" />
                  <h4 className="text-base font-bold text-slate-800 dark:text-zinc-200">
                    Aún no hay registros en la bitácora
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto mt-1">
                    Cada vez que completes una rutina semanal, mensual, trimestral o anual, quedará guardada aquí con su fecha y técnico.
                  </p>
                </div>
              ) : (
                <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-slate-200 dark:border-zinc-800 overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-zinc-800/80 border-b border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 font-bold uppercase text-[10px] tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Fecha y Hora</th>
                          <th className="px-4 py-3">Máquina</th>
                          <th className="px-4 py-3">Rutina</th>
                          <th className="px-4 py-3">Frecuencia</th>
                          <th className="px-4 py-3">Técnico Ejecutor</th>
                          <th className="px-4 py-3">Notas / Hallazgos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {logs.map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors">
                            <td className="px-4 py-3.5 whitespace-nowrap font-medium text-slate-600 dark:text-zinc-400">
                              {new Date(log.completedAt).toLocaleString('es-ES', { 
                                day: '2-digit', 
                                month: 'short', 
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mr-1.5">
                                {log.machineCode}
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {log.machineName}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-bold text-slate-800 dark:text-zinc-200">
                              {log.title}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300">
                                {FREQUENCY_SHORT_LABELS[log.frequency] || log.frequency}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                              {log.technicianName}
                            </td>
                            <td className="px-4 py-3.5 text-slate-600 dark:text-zinc-400 max-w-xs truncate">
                              {log.completionNotes || 'Mantenimiento ejecutado satisfactoriamente.'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* MODAL: REGISTRAR / EDITAR MÁQUINA */}
        {isNewMachineModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 dark:border-zinc-800">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {editingMachine ? 'Editar Máquina' : 'Registrar Nueva Máquina'}
                </h3>
                <button
                  onClick={() => setIsNewMachineModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitMachineForm} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Código de Equipo *
                    </label>
                    <input
                      type="text"
                      required
                      value={machineFormData.code}
                      onChange={(e) => setMachineFormData({ ...machineFormData, code: e.target.value })}
                      placeholder="Ej. TOR-01"
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono uppercase text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Categoría
                    </label>
                    <input
                      type="text"
                      value={machineFormData.category}
                      onChange={(e) => setMachineFormData({ ...machineFormData, category: e.target.value })}
                      placeholder="Mecanizado, Hidráulica, etc."
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Nombre de la Máquina *
                  </label>
                  <input
                    type="text"
                    required
                    value={machineFormData.name}
                    onChange={(e) => setMachineFormData({ ...machineFormData, name: e.target.value })}
                    placeholder="Ej. Torno Paralelo Principal"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Modelo / Marca
                    </label>
                    <input
                      type="text"
                      value={machineFormData.model}
                      onChange={(e) => setMachineFormData({ ...machineFormData, model: e.target.value })}
                      placeholder="Ej. Colchester Mascot 1600"
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Ubicación / Área
                    </label>
                    <input
                      type="text"
                      value={machineFormData.location}
                      onChange={(e) => setMachineFormData({ ...machineFormData, location: e.target.value })}
                      placeholder="Ej. Taller Mecánico Nave 1"
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Estado Operativo
                  </label>
                  <select
                    value={machineFormData.status}
                    onChange={(e) => setMachineFormData({ ...machineFormData, status: e.target.value as any })}
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  >
                    <option value="operativa">Operativa (Trabajando normalmente)</option>
                    <option value="en_mantenimiento">En Mantenimiento</option>
                    <option value="fuera_de_servicio">Fuera de Servicio (Averiada / En reparación)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Notas u Observaciones
                  </label>
                  <textarea
                    rows={2}
                    value={machineFormData.notes}
                    onChange={(e) => setMachineFormData({ ...machineFormData, notes: e.target.value })}
                    placeholder="Instrucciones específicas, especificaciones de aceite, etc."
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsNewMachineModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    {editingMachine ? 'Guardar Cambios' : 'Registrar Máquina'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: PROGRAMAR / EDITAR MANTENIMIENTO */}
        {isNewMaintenanceModalOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-xl w-full shadow-2xl border border-slate-200 dark:border-zinc-800 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {editingMaintenance ? 'Editar Rutina de Mantenimiento' : 'Programar Nuevo Mantenimiento'}
                </h3>
                <button
                  onClick={() => setIsNewMaintenanceModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitMaintenanceForm} className="space-y-4">
                {/* Select Machine */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Seleccionar Máquina *
                  </label>
                  <select
                    required
                    value={maintenanceFormData.machineId}
                    onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, machineId: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                  >
                    <option value="" disabled>Seleccione una máquina</option>
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.code} - {m.name} ({m.category})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Título de la Rutina *
                  </label>
                  <input
                    type="text"
                    required
                    value={maintenanceFormData.title}
                    onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, title: e.target.value })}
                    placeholder="Ej. Inspección semanal de lubricación y filtros"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                {/* Frequency & Priority */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Frecuencia Requerida *
                    </label>
                    <select
                      value={maintenanceFormData.frequency}
                      onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, frequency: e.target.value as any })}
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                    >
                      <option value="semanal">📅 Semanal (Cada 7 días)</option>
                      <option value="mensual">📆 Mensual (Cada 30 días)</option>
                      <option value="trimestral">🗓️ Trimestral (Cada 3 meses)</option>
                      <option value="anual">🎯 Anual (Cada 12 meses)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Prioridad
                    </label>
                    <select
                      value={maintenanceFormData.priority}
                      onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, priority: e.target.value as any })}
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-medium focus:outline-none"
                    >
                      <option value="baja">Baja</option>
                      <option value="media">Media (Estándar)</option>
                      <option value="alta">Alta</option>
                      <option value="urgente">Urgente</option>
                    </select>
                  </div>
                </div>

                {/* Date & Responsible Technician (Restricted strictly to Kevin, Alejandra, Fernando) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Fecha Programada *
                    </label>
                    <input
                      type="date"
                      required
                      value={maintenanceFormData.scheduledDate}
                      onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, scheduledDate: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Técnico Responsable (Autorizados) *
                    </label>
                    <select
                      value={maintenanceFormData.assignedTechId}
                      onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, assignedTechId: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                    >
                      {authorizedTechs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Descripción / Procedimiento
                  </label>
                  <textarea
                    rows={2}
                    value={maintenanceFormData.description}
                    onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, description: e.target.value })}
                    placeholder="Instrucciones adicionales para la ejecución del mantenimiento..."
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>

                {/* Checklist items (one per line) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Puntos de Verificación / Checklist (Uno por renglón)
                  </label>
                  <textarea
                    rows={4}
                    value={maintenanceFormData.checklistText}
                    onChange={(e) => setMaintenanceFormData({ ...maintenanceFormData, checklistText: e.target.value })}
                    placeholder="1. Revisar niveles de aceite&#10;2. Calibrar sensores&#10;3. Verificar parada de emergencia"
                    className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                    Cada línea generará una casilla de verificación que el técnico marcará al completar el servicio.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsNewMaintenanceModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
                  >
                    {editingMaintenance ? 'Guardar Cambios' : 'Programar Mantenimiento'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: COMPLETAR MANTENIMIENTO */}
        {completingMaintenance && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
            <div className="bg-white dark:bg-zinc-900 rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 dark:border-zinc-800 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Completar Mantenimiento
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {completingMaintenance.machineCode} - {completingMaintenance.machineName}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setCompletingMaintenance(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-zinc-800/50 p-3.5 rounded-2xl mb-4 border border-slate-200 dark:border-zinc-700/60">
                <div className="text-xs font-black text-slate-900 dark:text-white">
                  {completingMaintenance.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Frecuencia: <span className="font-bold text-violet-600 dark:text-violet-400 capitalize">{FREQUENCY_LABELS[completingMaintenance.frequency]}</span>
                </div>
              </div>

              {/* Checklist review */}
              <div className="space-y-2 mb-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300">
                  Marcar tareas completadas del checklist:
                </label>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {completionChecklist.map((item, index) => (
                    <label
                      key={item.id || index}
                      className="flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-zinc-700/50 transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={item.isDone}
                        onChange={() => handleToggleChecklistItem(index)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-zinc-600"
                      />
                      <span className={`text-xs ${item.isDone ? 'line-through text-slate-400 dark:text-zinc-500 font-normal' : 'text-slate-800 dark:text-zinc-200 font-medium'}`}>
                        {item.text}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Completion Notes */}
              <div className="mb-4">
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Notas de Ejecución / Hallazgos del Técnico:
                </label>
                <textarea
                  rows={3}
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Ej. Se rellenaron 2 litros de aceite hidráulico ISO 68. Se ajustaron bandas y se limpiaron residuos. Máquina lista para operar."
                  className="w-full bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-950/40 p-3 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 mb-5">
                <div className="font-bold flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  Programación Automática del Siguiente Ciclo
                </div>
                <p className="mt-1 text-[11px] leading-relaxed">
                  Al completar este servicio, quedará registrado en la bitácora histórica y la fecha programada avanzará automáticamente según la frecuencia ({FREQUENCY_SHORT_LABELS[completingMaintenance.frequency]}).
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCompletingMaintenance(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSubmittingCompletion}
                  onClick={handleSubmitCompletion}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingCompletion ? 'Guardando...' : 'Confirmar Mantenimiento Completado'}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
