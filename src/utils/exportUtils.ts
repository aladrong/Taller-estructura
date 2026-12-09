import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Task, Technician, Part, PartStockEntry } from '../types';
import {
  formatFullDateTime,
  formatDateOnly,
  formatDateShort,
  formatTimeOnly,
  getTaskCreationIso,
  getTaskStartedIso,
  getTaskCompletedIso,
  getTaskSlaTiming,
  getTaskAssignedNames,
  getTaskActiveWorkSeconds,
  getTaskTotalProcessSeconds,
  formatSecondsToTime,
  getTaskPauseSeconds,
  getTaskPauseInfo,
  getTaskPauseSessions,
  formatDetailedPauseSessions,
  getTaskTechnicianComments,
  formatTechnicianCommentsForExport,
  formatUsedPartsSummary,
  buildOvertimeReportData,
  getTaskTechnicianActiveWorkSeconds,
  getTaskTeamTimeBreakdown
} from './formatters';

export type ReportSortOption =
  | 'status_flow'
  | 'date_desc'
  | 'date_asc'
  | 'plate_asc'
  | 'priority_desc'
  | 'sla_risk'
  | 'time_desc'
  | 'pause_desc'
  | 'tech_asc';

export const REPORT_SORT_LABELS: Record<ReportSortOption, string> = {
  status_flow: 'Estado Operativo (En Proceso > Pendiente > Pausado > Completado)',
  date_desc: 'Fecha de Creación (Más recientes primero)',
  date_asc: 'Fecha de Creación (Más antiguas primero)',
  plate_asc: 'Placa / Vehículo (A - Z)',
  priority_desc: 'Prioridad (Urgente > Alta > Media > Baja)',
  sla_risk: 'Cumplimiento SLA (Fuera de tiempo / Con retraso primero)',
  time_desc: 'Tiempo Invertido (Mayor a menor)',
  pause_desc: 'Tiempo en Pausa (Mayor a menor)',
  tech_asc: 'Técnico Asignado (A - Z)'
};

/**
 * Sorts tasks strictly according to the chosen reporting criterion
 */
export function sortTasksForReport(
  tasks: Task[],
  sortBy: ReportSortOption = 'status_flow',
  technicians: Technician[] = []
): Task[] {
  const statusOrder: Record<string, number> = {
    en_proceso: 1,
    pendiente: 2,
    pausado: 3,
    completado: 4
  };

  const priorityOrder: Record<string, number> = {
    urgente: 1,
    alta: 2,
    media: 3,
    baja: 4
  };

  return [...tasks].sort((a, b) => {
    switch (sortBy) {
      case 'status_flow': {
        const sDiff = (statusOrder[a.status] || 99) - (statusOrder[b.status] || 99);
        if (sDiff !== 0) return sDiff;
        if (a.status === 'completado') {
          const compA = getTaskCompletedIso(a) || a.updatedAt || a.createdAt;
          const compB = getTaskCompletedIso(b) || b.updatedAt || b.createdAt;
          return new Date(compB).getTime() - new Date(compA).getTime();
        }
        const pDiff = (priorityOrder[a.priority] || 99) - (priorityOrder[b.priority] || 99);
        if (pDiff !== 0) return pDiff;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      case 'date_desc':
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      case 'date_asc':
        return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      case 'plate_asc':
        return (a.licensePlate || 'ZZZ').localeCompare(b.licensePlate || 'ZZZ', 'es', { numeric: true });
      case 'priority_desc': {
        const pDiff = (priorityOrder[a.priority] || 99) - (priorityOrder[b.priority] || 99);
        if (pDiff !== 0) return pDiff;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      case 'sla_risk': {
        const slaA = getTaskSlaTiming(a);
        const slaB = getTaskSlaTiming(b);
        if (slaA.isOutOfTime !== slaB.isOutOfTime) {
          return slaA.isOutOfTime ? -1 : 1;
        }
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      case 'time_desc': {
        const tA = getTaskTotalProcessSeconds(a);
        const tB = getTaskTotalProcessSeconds(b);
        return tB - tA;
      }
      case 'pause_desc': {
        const pA = getTaskPauseSeconds(a);
        const pB = getTaskPauseSeconds(b);
        return pB - pA;
      }
      case 'tech_asc': {
        const nameA = getTaskAssignedNames(a, technicians);
        const nameB = getTaskAssignedNames(b, technicians);
        return nameA.localeCompare(nameB, 'es');
      }
      default:
        return 0;
    }
  });
}

function escapeCsvField(field: string | number | undefined | null, delimiter: string = ';'): string {
  if (field === undefined || field === null) return '""';
  const str = String(field);
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

/**
 * Calculates executive KPI metrics from a set of tasks
 */
export function calculateReportKpis(tasks: Task[]) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'completado').length;
  const inProcess = tasks.filter((t) => t.status === 'en_proceso').length;
  const paused = tasks.filter((t) => t.status === 'pausado').length;
  const pending = tasks.filter((t) => t.status === 'pendiente').length;

  const outOfTimeCount = tasks.filter((t) => {
    const sla = getTaskSlaTiming(t);
    return sla.isOutOfTime;
  }).length;

  const onTimeCompleted = tasks.filter((t) => {
    const sla = getTaskSlaTiming(t);
    return t.status === 'completado' && !sla.isOutOfTime;
  }).length;

  const onTimeRate = completed > 0 ? Math.round((onTimeCompleted / completed) * 100) : 100;

  const totalWorkSecs = tasks.reduce((acc, t) => acc + getTaskActiveWorkSeconds(t), 0);
  const avgWorkSecs = completed > 0 ? Math.round(totalWorkSecs / completed) : 0;
  const totalPauseSecs = tasks.reduce((acc, t) => acc + getTaskPauseSeconds(t), 0);
  const pausedTasksCount = tasks.filter((t) => t.status === 'pausado' || getTaskPauseSeconds(t) > 0).length;
  const tasksWithMaterials = tasks.filter((t) => t.materialsUsed && t.materialsUsed.trim().length > 0).length;

  // Breakdown by priority
  const priorityBreakdown = {
    urgente: tasks.filter((t) => t.priority === 'urgente').length,
    alta: tasks.filter((t) => t.priority === 'alta').length,
    media: tasks.filter((t) => t.priority === 'media').length,
    baja: tasks.filter((t) => t.priority === 'baja').length
  };

  // Breakdown by category
  const categoryMap = new Map<string, { count: number; completed: number; secs: number }>();
  tasks.forEach((t) => {
    const cat = t.category?.trim() || 'Mantenimiento General';
    const current = categoryMap.get(cat) || { count: 0, completed: 0, secs: 0 };
    current.count += 1;
    if (t.status === 'completado') current.completed += 1;
    current.secs += getTaskActiveWorkSeconds(t);
    categoryMap.set(cat, current);
  });

  const categories = Array.from(categoryMap.entries())
    .map(([name, data]) => ({
      name,
      ...data,
      avgMins: data.completed > 0 ? Math.round((data.secs / data.completed) / 60) : 0
    }))
    .sort((a, b) => b.count - a.count);

  return {
    total,
    completed,
    inProcess,
    paused,
    pending,
    outOfTimeCount,
    onTimeCompleted,
    onTimeRate,
    totalWorkSecs,
    avgWorkSecs,
    totalPauseSecs,
    pausedTasksCount,
    tasksWithMaterials,
    priorityBreakdown,
    categories
  };
}

/**
 * Exports filtered and ordered tasks to a genuine Microsoft Excel (.xlsx) workbook
 * with 4 dedicated, impeccably ordered sheets:
 *  1. Resumen Ejecutivo (Executive KPIs and Operational Dashboard)
 *  2. Órdenes de Trabajo (Detailed, sorted master table with AutoFilters)
 *  3. Desempeño por Técnico (Technician productivity, hours & SLA performance)
 *  4. Materiales y Repuestos (Parts, materials & lubricant consumption)
 */
export function exportTasksToExcel(
  tasks: Task[],
  technicians: Technician[],
  filenamePrefix: string = 'Reporte_Taller',
  filterSubtitle: string = 'Reporte General de Órdenes de Trabajo',
  sortLabel: string = 'Estado Operativo (En Proceso > Pendiente > Pausado > Completado)'
) {
  const wb = XLSX.utils.book_new();
  const kpis = calculateReportKpis(tasks);

  const now = new Date();
  const nowFormatted = now.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const statusLabels: Record<string, string> = {
    pendiente: 'Pendiente',
    en_proceso: 'En Proceso',
    pausado: 'Pausado',
    completado: 'Completado'
  };

  // Seconds breakdown by status
  const inProcessSecs = tasks
    .filter((t) => t.status === 'en_proceso')
    .reduce((acc, t) => acc + getTaskActiveWorkSeconds(t), 0);
  const pausedSecs = tasks
    .filter((t) => t.status === 'pausado')
    .reduce((acc, t) => acc + getTaskActiveWorkSeconds(t), 0);
  const completedSecs = tasks
    .filter((t) => t.status === 'completado')
    .reduce((acc, t) => acc + getTaskActiveWorkSeconds(t), 0);

  // =========================================================================
  // HOJA 1: ÓRDENES DE TRABAJO (HOJA PRINCIPAL OPERATIVA)
  // =========================================================================
  const sheetOrdersData: (string | number)[][] = [
    ['Taller electrico-electronica - LISTADO MAESTRO DE ÓRDENES DE TRABAJO'],
    [`Filtro: ${filterSubtitle} | Criterio: ${sortLabel} | Emisión: ${nowFormatted} | Total: ${tasks.length} órdenes`],
    [
      'N°',
      'Placa',
      'ID Orden',
      'Estado',
      'Prioridad',
      'Orden de Trabajo / Servicio',
      'Descripción / Detalle',
      'Categoría',
      'Técnico(s) Asignado(s)',
      'Comentarios y Notas (Técnicos / Admin)',
      'Piezas y Repuestos Utilizados',
      'Inicio Proceso',
      'Finalización Global / SLA',
      'Tiempo Proceso Global',
      'Trabajo Activo Global',
      'Tiempo Individual por Técnico',
      'Tiempo en Pausa',
      'Detalle de Pausas',
      'Cumplimiento SLA'
    ]
  ];

  const rowHeightsOrders: { hpt: number }[] = [
    { hpt: 22 }, // Título principal
    { hpt: 18 }, // Subtítulo con filtros
    { hpt: 26 }  // Encabezados de tabla
  ];

  let totalTechnicianCommentsCount = 0;

  tasks.forEach((task, index) => {
    const sla = getTaskSlaTiming(task);
    const assignedNames = getTaskAssignedNames(task, technicians);
    const startedIso = getTaskStartedIso(task);
    const completedIso = getTaskCompletedIso(task);

    const processSecs = getTaskTotalProcessSeconds(task);
    const processMins = Math.round(processSecs / 60);
    const processFormatted = formatSecondsToTime(processSecs);

    const activeSecs = getTaskActiveWorkSeconds(task);
    const activeFormatted = formatSecondsToTime(activeSecs);

    const pauseInfo = getTaskPauseInfo(task);

    // Formatear pausas de forma clara
    const pauseSessions = getTaskPauseSessions(task);
    let detailedPausesExcel = 'Sin pausas registradas';
    if (pauseSessions.length > 0) {
      detailedPausesExcel = pauseSessions
        .map((s, idx) => {
          const timeStr = formatTimeOnly(s.pausedAt);
          const durStr = formatSecondsToTime(s.durationSeconds || 0);
          const reasonStr = s.reason ? ` - ${s.reason}` : '';
          const stateStr = !s.resumedAt && task.status === 'pausado' ? ' (En curso)' : '';
          return `Pausa #${idx + 1}: ${timeStr} (${durStr})${stateStr}${reasonStr}`;
        })
        .join('\n');
    }

    // Formatear piezas de forma clara
    let usedPartsExcel = 'Sin piezas registradas';
    if (task.usedParts && Array.isArray(task.usedParts) && task.usedParts.length > 0) {
      usedPartsExcel = task.usedParts
        .map((p, pIdx) => {
          const originTag =
            p.source === 'external'
              ? `[${p.warehouseName || 'Otra Bodega'}${p.code && p.code !== 'EXT' ? ` / ${p.code}` : ''}]`
              : `[${p.code || 'S/C'}]`;
          return `${pIdx + 1}) ${originTag} ${p.name} (Cant: ${p.quantity} ${p.unit || 'pza'}${p.notes ? `, Nota: ${p.notes}` : ''})`;
        })
        .join('\n');
    } else if (task.materialsUsed && task.materialsUsed.trim()) {
      usedPartsExcel = task.materialsUsed.trim();
    }

    // Formatear comentarios y notas de técnicos (igual que en el reporte PDF, uno por línea con autor y fecha)
    const commentsList = getTaskTechnicianComments(task);
    totalTechnicianCommentsCount += commentsList.length;
    let techComments = 'Sin comentarios';
    if (commentsList.length > 0) {
      techComments = commentsList
        .map((c) => `${c.author} (${c.formattedDate}): ${c.message}`)
        .join('\n');
    }

    const idStr = String(task.id || '');
    const taskIdDisplay = idStr.length > 8 ? `#${idStr.slice(0, 8).toUpperCase()}` : `#${idStr.toUpperCase()}`;
    const teamBreakdown = getTaskTeamTimeBreakdown(task, technicians);
    const individualTimesExcel = teamBreakdown.isMultiTech
      ? teamBreakdown.items
          .map(
            (item) =>
              `• ${item.techName}: ${item.activeWorkFormatted}${
                item.isCompleted
                  ? item.completedAtIso
                    ? ` (Listo ${formatTimeOnly(item.completedAtIso)})`
                    : ' (Listo)'
                  : ' (Activo)'
              }`
          )
          .join('\n') + `\nSuma individual: ${teamBreakdown.sumIndividualActiveFormatted}`
      : teamBreakdown.items.length === 1
      ? `${teamBreakdown.items[0].techName}: ${teamBreakdown.items[0].activeWorkFormatted}`
      : 'Sin técnico asignado';

    // Calcular altura dinámica de fila para que comentarios, notas, piezas y tiempos individuales se lean completos
    const commentLines = techComments.split('\n').reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 52)), 0);
    const partLines = usedPartsExcel.split('\n').reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 44)), 0);
    const descLines = (task.description || '').split('\n').reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 36)), 0);
    const indTimeLines = individualTimesExcel.split('\n').reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 32)), 0);
    const maxLines = Math.max(1, commentLines, partLines, descLines, indTimeLines);
    rowHeightsOrders.push({ hpt: Math.min(240, Math.max(22, maxLines * 15 + 8)) });

    sheetOrdersData.push([
      index + 1,
      task.licensePlate || 'S/P',
      taskIdDisplay,
      statusLabels[task.status] || task.status || 'Pendiente',
      (task.priority || 'media').toUpperCase(),
      task.title,
      task.description?.trim() || '-',
      task.category || 'Mantenimiento General',
      assignedNames,
      techComments,
      usedPartsExcel,
      startedIso ? formatFullDateTime(startedIso) : 'No iniciado',
      completedIso ? formatFullDateTime(completedIso) : (task.status === 'en_proceso' ? 'En curso' : 'Pendiente'),
      `${processFormatted} (${processMins} min)`,
      `${activeFormatted} (${Math.round(activeSecs / 60)} min)`,
      individualTimesExcel,
      pauseInfo.pauseSeconds > 0
        ? `${pauseInfo.formattedTime} (${pauseInfo.pauseCount} ${pauseInfo.pauseCount === 1 ? 'pausa' : 'pausas'})`
        : '0 min (Sin pausas)',
      detailedPausesExcel,
      `${sla.statusLabel} (${sla.diffFormatted})`
    ]);
  });

  // Fila de totales continuada directamente para mantener la estructura compacta y ordenada
  sheetOrdersData.push([
    'TOTALES GENERALES',
    `${kpis.total} órdenes`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    `${totalTechnicianCommentsCount} comentarios/notas`,
    `${kpis.tasksWithMaterials} con repuestos`,
    '',
    '',
    formatSecondsToTime(kpis.totalWorkSecs + kpis.totalPauseSecs),
    formatSecondsToTime(kpis.totalWorkSecs),
    'Ver hoja "Tiempos en Equipo"',
    formatSecondsToTime(kpis.totalPauseSecs),
    `${kpis.pausedTasksCount} con pausas`,
    `${kpis.onTimeRate}% a tiempo`
  ]);
  rowHeightsOrders.push({ hpt: 24 });

  const wsOrders = XLSX.utils.aoa_to_sheet(sheetOrdersData);
  wsOrders['!autofilter'] = { ref: `A3:S${sheetOrdersData.length - 1}` };
  wsOrders['!rows'] = rowHeightsOrders;
  wsOrders['!cols'] = [
    { wch: 6 },   // 1. N°
    { wch: 12 },  // 2. Placa
    { wch: 12 },  // 3. ID Orden
    { wch: 14 },  // 4. Estado
    { wch: 12 },  // 5. Prioridad
    { wch: 32 },  // 6. Orden de Trabajo / Servicio
    { wch: 34 },  // 7. Descripción / Detalle
    { wch: 20 },  // 8. Categoría
    { wch: 24 },  // 9. Técnico(s) Asignado(s)
    { wch: 56 },  // 10. Comentarios y Notas de Técnicos
    { wch: 46 },  // 11. Piezas y Repuestos Utilizados
    { wch: 18 },  // 12. Inicio Proceso
    { wch: 18 },  // 13. Finalización Global / SLA
    { wch: 18 },  // 14. Tiempo Proceso Global
    { wch: 18 },  // 15. Trabajo Activo Global
    { wch: 34 },  // 16. Tiempo Individual por Técnico
    { wch: 16 },  // 17. Tiempo en Pausa
    { wch: 34 },  // 18. Detalle de Pausas
    { wch: 18 }   // 19. Cumplimiento SLA
  ];

  for (const cellKey in wsOrders) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsOrders[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'top', wrapText: true };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsOrders, 'Órdenes de Trabajo');

  // =========================================================================
  // HOJA EXTRA: TIEMPOS EN EQUIPO (INDIVIDUAL POR TÉCNICO VS CIERRE GLOBAL)
  // =========================================================================
  const teamTasksForSheet = tasks
    .map((task) => ({ task, breakdown: getTaskTeamTimeBreakdown(task, technicians) }))
    .filter((entry) => entry.breakdown.isMultiTech);

  const sheetTeamData: (string | number)[][] = [
    ['Taller electrico-electronica - DESGLOSE DE TIEMPOS EN EQUIPO (INDIVIDUAL VS. CIERRE GLOBAL)'],
    [`Filtro: ${filterSubtitle} | Emisión: ${nowFormatted} | Órdenes en equipo: ${teamTasksForSheet.length}`],
    [],
    [
      'N° Orden',
      'Placa',
      'ID Orden',
      'Orden de Trabajo',
      'Estado Global',
      'Técnico',
      'Estado Sub-tarea',
      'Hora Cierre Individual',
      'Tiempo Activo Individual',
      'Tiempo Proceso Individual',
      'Cierre Global de la Orden',
      'Tiempo Activo Global',
      'Tiempo Proceso Global'
    ]
  ];
  const rowHeightsTeam: { hpt: number }[] = [
    { hpt: 24 },
    { hpt: 18 },
    { hpt: 10 },
    { hpt: 26 }
  ];

  if (teamTasksForSheet.length === 0) {
    sheetTeamData.push(['Sin órdenes en equipo registradas en el periodo/filtro seleccionado.']);
    rowHeightsTeam.push({ hpt: 22 });
  } else {
    teamTasksForSheet.forEach(({ task, breakdown }, orderIdx) => {
      const idStr = String(task.id || '');
      const taskIdDisplay = idStr.length > 8 ? `#${idStr.slice(0, 8).toUpperCase()}` : `#${idStr.toUpperCase()}`;
      const globalCloseLabel =
        breakdown.isGloballyClosed && breakdown.globalCompletedAtIso
          ? formatFullDateTime(breakdown.globalCompletedAtIso)
          : 'En curso (abierta)';

      breakdown.items.forEach((item) => {
        sheetTeamData.push([
          orderIdx + 1,
          task.licensePlate || 'S/P',
          taskIdDisplay,
          task.title,
          statusLabels[task.status] || task.status || 'Pendiente',
          item.techName,
          item.isCompleted ? 'Sub-tarea Finalizada' : task.status === 'pausado' ? 'Pausada' : 'En curso',
          item.completedAtIso ? formatFullDateTime(item.completedAtIso) : 'En curso',
          `${item.activeWorkFormatted} (${Math.round(item.activeWorkSeconds / 60)} min)`,
          `${item.processFormatted} (${Math.round(item.processSeconds / 60)} min)`,
          globalCloseLabel,
          `${breakdown.globalActiveFormatted} (${Math.round(breakdown.globalActiveSeconds / 60)} min)`,
          `${breakdown.globalProcessFormatted} (${Math.round(breakdown.globalProcessSeconds / 60)} min)`
        ]);
        rowHeightsTeam.push({ hpt: 22 });
      });
    });
  }

  const wsTeam = XLSX.utils.aoa_to_sheet(sheetTeamData);
  if (teamTasksForSheet.length > 0) {
    wsTeam['!autofilter'] = { ref: `A4:M${sheetTeamData.length}` };
  }
  wsTeam['!rows'] = rowHeightsTeam;
  wsTeam['!cols'] = [
    { wch: 10 }, // N° Orden
    { wch: 14 }, // Placa
    { wch: 12 }, // ID Orden
    { wch: 32 }, // Orden de Trabajo
    { wch: 14 }, // Estado Global
    { wch: 22 }, // Técnico
    { wch: 20 }, // Estado Sub-tarea
    { wch: 20 }, // Hora Cierre Individual
    { wch: 22 }, // Tiempo Activo Individual
    { wch: 22 }, // Tiempo Proceso Individual
    { wch: 22 }, // Cierre Global de la Orden
    { wch: 22 }, // Tiempo Activo Global
    { wch: 22 }  // Tiempo Proceso Global
  ];
  for (const cellKey in wsTeam) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsTeam[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'center', wrapText: true };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsTeam, 'Tiempos en Equipo');

  // =========================================================================
  // HOJA 2: COMENTARIOS Y NOTAS DE TÉCNICOS (BITÁCORA DETALLADA)
  // =========================================================================
  const sheetCommentsData: (string | number)[][] = [
    ['Taller electrico-electronica - BITÁCORA DE COMENTARIOS Y NOTAS (TÉCNICOS Y ADMIN)'],
    [`Filtro: ${filterSubtitle} | Fecha de Generación: ${nowFormatted} | Total Comentarios: ${totalTechnicianCommentsCount}`],
    [],
    [
      'N°',
      'Placa',
      'ID Orden',
      'Orden de Trabajo',
      'Estado',
      'Autor (Técnico / Admin)',
      'Fecha y Hora',
      'Comentario / Nota'
    ]
  ];

  let commentRowCounter = 0;
  const rowHeightsComments: { hpt: number }[] = [
    { hpt: 24 },
    { hpt: 18 },
    { hpt: 10 },
    { hpt: 24 }
  ];

  tasks.forEach((task) => {
    const commentsList = getTaskTechnicianComments(task);
    const idStr = String(task.id || '');
    const taskIdDisplay = idStr.length > 8 ? `#${idStr.slice(0, 8).toUpperCase()}` : `#${idStr.toUpperCase()}`;

    commentsList.forEach((c) => {
      commentRowCounter++;
      const msgLines = String(c.message || '')
        .split('\n')
        .reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 65)), 0);
      rowHeightsComments.push({ hpt: Math.min(200, Math.max(22, msgLines * 15 + 8)) });
      sheetCommentsData.push([
        commentRowCounter,
        task.licensePlate || 'S/P',
        taskIdDisplay,
        task.title,
        statusLabels[task.status] || task.status || 'Pendiente',
        c.author,
        c.timestamp ? formatFullDateTime(c.timestamp) : c.formattedDate,
        c.message
      ]);
    });
  });

  if (commentRowCounter === 0) {
    sheetCommentsData.push([1, '-', '-', 'Sin comentarios ni notas registradas en las órdenes filtradas', '-', '-', '-', '-']);
    rowHeightsComments.push({ hpt: 22 });
  }

  const wsComments = XLSX.utils.aoa_to_sheet(sheetCommentsData);
  wsComments['!autofilter'] = { ref: `A4:H${sheetCommentsData.length}` };
  wsComments['!rows'] = rowHeightsComments;
  wsComments['!cols'] = [
    { wch: 6 },   // N°
    { wch: 13 },  // Placa
    { wch: 13 },  // ID Orden
    { wch: 32 },  // Orden de Trabajo
    { wch: 14 },  // Estado
    { wch: 24 },  // Autor
    { wch: 20 },  // Fecha y Hora
    { wch: 68 }   // Comentario / Nota
  ];

  for (const cellKey in wsComments) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsComments[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'top', wrapText: true };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsComments, 'Comentarios y Notas');

  // =========================================================================
  // HOJA 2: PIEZAS Y REPUESTOS UTILIZADOS (AUDITORÍA DETALLADA)
  // =========================================================================
  const sheetPartsData: (string | number)[][] = [
    ['Taller electrico-electronica - AUDITORÍA DETALLADA DE PIEZAS UTILIZADAS'],
    [`Filtro: ${filterSubtitle} | Fecha de Generación: ${nowFormatted}`],
    [],
    [
      'N°',
      'Placa',
      'ID Orden',
      'Orden de Trabajo',
      'Técnico(s) Asignado(s)',
      'Clave / Código',
      'Nombre de Pieza / Refacción',
      'Cantidad',
      'Unidad',
      'Notas / Observaciones',
      'Fecha y Hora Registro',
      'Registrado Por'
    ]
  ];

  let partCounter = 0;
  const rowHeightsParts: { hpt: number }[] = [
    { hpt: 26 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 26 }
  ];

  tasks.forEach((task) => {
    const assignedNames = getTaskAssignedNames(task, technicians);
    const idStr = String(task.id || '');
    const taskIdDisplay = idStr.length > 8 ? `#${idStr.slice(0, 8).toUpperCase()}` : `#${idStr.toUpperCase()}`;

    if (task.usedParts && Array.isArray(task.usedParts) && task.usedParts.length > 0) {
      task.usedParts.forEach((part) => {
        partCounter++;
        rowHeightsParts.push({ hpt: 22 });
        sheetPartsData.push([
          partCounter,
          task.licensePlate || 'S/P',
          taskIdDisplay,
          task.title,
          assignedNames,
          part.code || 'S/C',
          part.name,
          part.quantity,
          part.unit || 'pza',
          part.notes || '-',
          part.addedAt ? formatFullDateTime(part.addedAt) : (task.updatedAt ? formatFullDateTime(task.updatedAt) : '-'),
          part.addedBy || assignedNames || 'Técnico'
        ]);
      });
    } else if (task.materialsUsed && task.materialsUsed.trim()) {
      partCounter++;
      rowHeightsParts.push({ hpt: 22 });
      sheetPartsData.push([
        partCounter,
        task.licensePlate || 'S/P',
        taskIdDisplay,
        task.title,
        assignedNames,
        'TEXTO_LIBRE',
        task.materialsUsed.trim(),
        1,
        'lote',
        'Registro en notas de materiales',
        task.updatedAt ? formatFullDateTime(task.updatedAt) : '-',
        assignedNames || 'Técnico'
      ]);
    }
  });

  if (partCounter === 0) {
    sheetPartsData.push([1, '-', '-', 'Sin piezas registradas', '-', '-', '-', 0, '-', '-', '-', '-']);
    rowHeightsParts.push({ hpt: 22 });
  }

  const wsParts = XLSX.utils.aoa_to_sheet(sheetPartsData);
  wsParts['!autofilter'] = { ref: `A4:L${sheetPartsData.length}` };
  wsParts['!rows'] = rowHeightsParts;
  wsParts['!cols'] = [
    { wch: 6 },   // N°
    { wch: 13 },  // Placa
    { wch: 13 },  // ID Orden
    { wch: 32 },  // Orden de Trabajo
    { wch: 24 },  // Técnico(s)
    { wch: 16 },  // Clave / Código
    { wch: 34 },  // Nombre de Pieza
    { wch: 12 },  // Cantidad
    { wch: 10 },  // Unidad
    { wch: 30 },  // Notas
    { wch: 18 },  // Fecha
    { wch: 20 }   // Registrado Por
  ];

  for (const cellKey in wsParts) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsParts[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'center' };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsParts, 'Piezas Utilizadas');

  // =========================================================================
  // HOJA 3: DESEMPEÑO POR TÉCNICO (PRODUCTIVIDAD Y SLA)
  // =========================================================================
  const sheetTechData: (string | number)[][] = [
    ['Taller electrico-electronica - EVALUACIÓN DE DESEMPEÑO POR TÉCNICO'],
    [`Periodo: ${filterSubtitle} | Total Técnicos: ${technicians.length} | Fecha: ${nowFormatted}`],
    [],
    [
      'N°',
      'Nombre del Técnico',
      'Rol / Especialidad',
      'Total Asignadas',
      'Completadas',
      'En Proceso',
      'Pausadas',
      'Pendientes',
      'A Tiempo (SLA)',
      'Fuera de Tiempo',
      '% Puntualidad SLA',
      'Horas Trabajadas',
      'Promedio Min / Orden',
      'Calificación Rendimiento'
    ]
  ];

  const rowHeightsTech: { hpt: number }[] = [
    { hpt: 26 },
    { hpt: 20 },
    { hpt: 10 },
    { hpt: 26 }
  ];

  let sumAssigned = 0;
  let sumCompleted = 0;
  let sumInProcess = 0;
  let sumPaused = 0;
  let sumPending = 0;
  let sumOnTime = 0;
  let sumOutOfTime = 0;
  let sumTotalSeconds = 0;

  const sortedTechs = [...technicians].sort((tA, tB) => {
    const countA = tasks.filter((t) => {
      const ids = t.assignedToIds || (t.assignedTo ? [t.assignedTo] : []);
      return ids.includes(tA.id) && t.status === 'completado';
    }).length;
    const countB = tasks.filter((t) => {
      const ids = t.assignedToIds || (t.assignedTo ? [t.assignedTo] : []);
      return ids.includes(tB.id) && t.status === 'completado';
    }).length;
    if (countB !== countA) return countB - countA;
    return tA.name.localeCompare(tB.name);
  });

  sortedTechs.forEach((tech, idx) => {
    const techTasks = tasks.filter((task) => {
      const ids = task.assignedToIds || (task.assignedTo ? [task.assignedTo] : []);
      return ids.includes(tech.id);
    });

    const totalAssigned = techTasks.length;
    const completed = techTasks.filter((t) => t.status === 'completado').length;
    const inProcess = techTasks.filter((t) => t.status === 'en_proceso').length;
    const paused = techTasks.filter((t) => t.status === 'pausado').length;
    const pending = techTasks.filter((t) => t.status === 'pendiente').length;

    const outOfTime = techTasks.filter((t) => getTaskSlaTiming(t).isOutOfTime).length;
    const onTime = completed > 0 ? techTasks.filter((t) => t.status === 'completado' && !getTaskSlaTiming(t).isOutOfTime).length : 0;
    const rate = completed > 0 ? Math.round((onTime / completed) * 100) : 100;

    const totalWorkSecs = techTasks.reduce(
      (acc, t) => acc + getTaskTechnicianActiveWorkSeconds(t, tech.id, tech.name),
      0
    );
    const totalHours = Number((totalWorkSecs / 3600).toFixed(1));
    const avgMinutes = completed > 0 ? Math.round((totalWorkSecs / completed) / 60) : 0;

    const performanceGrade =
      completed === 0 && totalAssigned === 0
        ? 'Sin asignaciones'
        : rate >= 90
        ? '⭐ Excelente (>=90%)'
        : rate >= 75
        ? '👍 Bueno (75-89%)'
        : '⚠️ Requiere atención (<75%)';

    sumAssigned += totalAssigned;
    sumCompleted += completed;
    sumInProcess += inProcess;
    sumPaused += paused;
    sumPending += pending;
    sumOnTime += onTime;
    sumOutOfTime += outOfTime;
    sumTotalSeconds += totalWorkSecs;

    rowHeightsTech.push({ hpt: 22 });
    sheetTechData.push([
      idx + 1,
      tech.name,
      tech.role || 'Técnico General',
      totalAssigned,
      completed,
      inProcess,
      paused,
      pending,
      onTime,
      outOfTime,
      `${rate}%`,
      totalHours,
      avgMinutes,
      performanceGrade
    ]);
  });

  // Totals Row for Sheet 3
  const totalOverallRate = sumCompleted > 0 ? Math.round((sumOnTime / sumCompleted) * 100) : 100;
  sheetTechData.push([]);
  rowHeightsTech.push({ hpt: 10 });
  sheetTechData.push([
    '',
    'TOTAL GENERAL EQUIPO',
    '-',
    sumAssigned,
    sumCompleted,
    sumInProcess,
    sumPaused,
    sumPending,
    sumOnTime,
    sumOutOfTime,
    `${totalOverallRate}%`,
    Number((sumTotalSeconds / 3600).toFixed(1)),
    sumCompleted > 0 ? Math.round((sumTotalSeconds / sumCompleted) / 60) : 0,
    totalOverallRate >= 90 ? '⭐ Meta global alcanzada' : '⚠️ Oportunidad de mejora'
  ]);
  rowHeightsTech.push({ hpt: 24 });

  const wsTech = XLSX.utils.aoa_to_sheet(sheetTechData);
  wsTech['!autofilter'] = { ref: `A4:N${sheetTechData.length - 2}` };
  wsTech['!rows'] = rowHeightsTech;
  wsTech['!cols'] = [
    { wch: 6 },  // N°
    { wch: 26 }, // Técnico
    { wch: 20 }, // Rol
    { wch: 14 }, // Total Asignadas
    { wch: 14 }, // Completadas
    { wch: 14 }, // En Proceso
    { wch: 14 }, // Pausadas
    { wch: 14 }, // Pendientes
    { wch: 15 }, // A Tiempo
    { wch: 15 }, // Fuera de Tiempo
    { wch: 18 }, // % Puntualidad SLA
    { wch: 18 }, // Tiempo Total Horas
    { wch: 20 }, // Tiempo Promedio Minutos
    { wch: 22 }  // Calificación
  ];

  for (const cellKey in wsTech) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsTech[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'center' };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsTech, 'Desempeño Técnicos');

  // =========================================================================
  // HOJA 4: RESUMEN EJECUTIVO Y KPIS (DASHBOARD SIN GUIONES)
  // =========================================================================
  const sheetKpisData: (string | number)[][] = [
    ['Taller electrico-electronica - INFORME EJECUTIVO DE OPERACIONES'],
    [`Filtro: ${filterSubtitle} | Emisión: ${nowFormatted} | Total Órdenes: ${kpis.total}`],
    [],
    ['1. BALANCE GENERAL DE ESTADOS OPERATIVOS'],
    ['Estado Operativo', 'Cant. Órdenes', '% del Total', 'Tiempo Total Invertido', 'Tiempo Promedio / Orden'],
    [
      'En Proceso (Trabajo Activo)',
      kpis.inProcess,
      `${Math.round((kpis.inProcess / Math.max(1, kpis.total)) * 100)}%`,
      formatSecondsToTime(inProcessSecs),
      kpis.inProcess > 0 ? formatSecondsToTime(Math.round(inProcessSecs / kpis.inProcess)) : '-'
    ],
    [
      'Pendiente (Por Iniciar)',
      kpis.pending,
      `${Math.round((kpis.pending / Math.max(1, kpis.total)) * 100)}%`,
      '-',
      '-'
    ],
    [
      'Pausada (Espera Externa)',
      kpis.paused,
      `${Math.round((kpis.paused / Math.max(1, kpis.total)) * 100)}%`,
      formatSecondsToTime(kpis.totalPauseSecs),
      kpis.pausedTasksCount > 0 ? formatSecondsToTime(Math.round(kpis.totalPauseSecs / kpis.pausedTasksCount)) : '-'
    ],
    [
      'Completada (Entregada)',
      kpis.completed,
      `${Math.round((kpis.completed / Math.max(1, kpis.total)) * 100)}%`,
      formatSecondsToTime(completedSecs),
      formatSecondsToTime(kpis.avgWorkSecs)
    ],
    [
      'TOTAL CONSOLIDADO',
      kpis.total,
      '100%',
      formatSecondsToTime(kpis.totalWorkSecs),
      formatSecondsToTime(kpis.avgWorkSecs)
    ],
    [],
    ['2. INDICADORES CLAVE (KPIS) Y CUMPLIMIENTO SLA'],
    ['Indicador Operativo', 'Resultado', 'Meta del Taller', 'Diagnóstico / Estado'],
    [
      'Tasa de Cumplimiento SLA',
      `${kpis.onTimeRate}%`,
      'Meta: >= 90%',
      kpis.onTimeRate >= 90 ? '✅ EXCELENTE' : kpis.onTimeRate >= 75 ? '⚠️ ACEPTABLE' : '❌ CRÍTICO'
    ],
    [
      'Órdenes a Tiempo',
      kpis.onTimeCompleted,
      '-',
      'Entregadas dentro del plazo'
    ],
    [
      'Órdenes con Retraso',
      kpis.outOfTimeCount,
      'Meta: 0',
      kpis.outOfTimeCount === 0 ? '✅ Sin retrasos' : `⚠️ ${kpis.outOfTimeCount} con retraso`
    ],
    [
      'Tiempo Total en Pausa',
      formatSecondsToTime(kpis.totalPauseSecs),
      `${kpis.pausedTasksCount} con pausas`,
      'Suma de pausas externas'
    ],
    [
      'Horas Totales Invertidas',
      `${Number((kpis.totalWorkSecs / 3600).toFixed(1))} horas`,
      '-',
      `${Math.round(kpis.totalWorkSecs / 60)} min de trabajo activo`
    ],
    [],
    ['3. DISTRIBUCIÓN POR NIVEL DE PRIORIDAD'],
    ['Prioridad', 'Cant. Órdenes', '% del Total', 'Completadas', 'En Proceso / Pendientes'],
    [
      'Urgente',
      kpis.priorityBreakdown.urgente,
      `${Math.round((kpis.priorityBreakdown.urgente / Math.max(1, kpis.total)) * 100)}%`,
      tasks.filter((t) => t.priority === 'urgente' && t.status === 'completado').length,
      tasks.filter((t) => t.priority === 'urgente' && t.status !== 'completado').length
    ],
    [
      'Alta',
      kpis.priorityBreakdown.alta,
      `${Math.round((kpis.priorityBreakdown.alta / Math.max(1, kpis.total)) * 100)}%`,
      tasks.filter((t) => t.priority === 'alta' && t.status === 'completado').length,
      tasks.filter((t) => t.priority === 'alta' && t.status !== 'completado').length
    ],
    [
      'Media',
      kpis.priorityBreakdown.media,
      `${Math.round((kpis.priorityBreakdown.media / Math.max(1, kpis.total)) * 100)}%`,
      tasks.filter((t) => t.priority === 'media' && t.status === 'completado').length,
      tasks.filter((t) => t.priority === 'media' && t.status !== 'completado').length
    ],
    [
      'Baja',
      kpis.priorityBreakdown.baja,
      `${Math.round((kpis.priorityBreakdown.baja / Math.max(1, kpis.total)) * 100)}%`,
      tasks.filter((t) => t.priority === 'baja' && t.status === 'completado').length,
      tasks.filter((t) => t.priority === 'baja' && t.status !== 'completado').length
    ],
    [],
    ['4. DISTRIBUCIÓN POR CATEGORÍA DE SERVICIO'],
    ['Categoría', 'Cant. Órdenes', '% del Total', 'Completadas', 'Tiempo Promedio']
  ];

  kpis.categories.forEach((cat) => {
    sheetKpisData.push([
      cat.name,
      cat.count,
      `${Math.round((cat.count / Math.max(1, kpis.total)) * 100)}%`,
      cat.completed,
      cat.completed > 0 ? `${cat.avgMins} min` : '-'
    ]);
  });

  const wsKpis = XLSX.utils.aoa_to_sheet(sheetKpisData);
  wsKpis['!cols'] = [
    { wch: 38 }, // Categoría / Métrica
    { wch: 18 }, // Cantidad / Valor
    { wch: 16 }, // Porcentaje
    { wch: 24 }, // Tiempo / Meta
    { wch: 30 }  // Detalle / Diagnóstico
  ];

  for (const cellKey in wsKpis) {
    if (cellKey.startsWith('!')) continue;
    const cell = wsKpis[cellKey];
    if (cell && typeof cell === 'object') {
      if (!cell.s) cell.s = {};
      cell.s.alignment = { vertical: 'center' };
    }
  }

  XLSX.utils.book_append_sheet(wb, wsKpis, 'Resumen Ejecutivo');

  // =========================================================================
  // GENERATE BINARY XLSX FILE AND TRIGGER DOWNLOAD
  // =========================================================================
  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8'
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}_${todayStr}.xlsx`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports filtered tasks to an Excel-compatible CSV file (with sep=; directive and UTF-8 BOM)
 * to guarantee that Spanish Microsoft Excel splits columns properly instead of dumping all text into Column A.
 */
export function exportTasksToCsv(
  tasks: Task[],
  technicians: Technician[],
  filenamePrefix: string = 'Reporte_Taller',
  filterSubtitle: string = 'Reporte General de Órdenes de Trabajo',
  sortLabel: string = 'Estado Operativo (En Proceso > Pendiente > Pausado > Completado)'
) {
  const delimiter = ';';
  const now = new Date();
  const nowFormatted = now.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const headers = [
    'N°',
    'ID Orden',
    'Placa / Vehículo',
    'Estado Actual',
    'Nivel de Prioridad',
    'Título de la Orden',
    'Categoría',
    'Técnico(s) Asignado(s)',
    'Fecha Creación',
    'Hora Creación',
    'Fecha/Hora Inicio (Proceso)',
    'Tiempo Total Proceso Global (hh:mm)',
    'Tiempo Total Proceso Global (Minutos)',
    'Tiempo Trabajo Activo Global (hh:mm)',
    'Tiempo Individual por Técnico',
    'Tiempo en Pausa (hh:mm)',
    'Tiempo en Pausa (Minutos)',
    'Pausas Detalladas (Hora, Duración y Motivo)',
    'Fecha y Hora Límite (SLA)',
    'Fecha y Hora Finalización',
    'Puntualidad SLA',
    'Diferencia vs SLA',
    'Piezas y Repuestos Utilizados',
    'Descripción / Observaciones',
    'Comentarios y Notas (Técnicos / Admin)'
  ];

  const statusLabels: Record<string, string> = {
    pendiente: 'Pendiente',
    en_proceso: 'En Proceso',
    pausado: 'Pausado',
    completado: 'Completado'
  };

  const rows = tasks.map((task, index) => {
    const sla = getTaskSlaTiming(task);
    const assignedNames = getTaskAssignedNames(task, technicians);
    const createdIso = getTaskCreationIso(task);
    const startedIso = getTaskStartedIso(task);
    const completedIso = getTaskCompletedIso(task);

    const processSecs = getTaskTotalProcessSeconds(task);
    const processMins = Math.round(processSecs / 60);
    const processFormatted = formatSecondsToTime(processSecs);

    const activeSecs = getTaskActiveWorkSeconds(task);
    const activeFormatted = formatSecondsToTime(activeSecs);

    const pauseInfo = getTaskPauseInfo(task);
    const pauseMins = Math.round(pauseInfo.pauseSeconds / 60);
    const detailedPausesCsv = formatDetailedPauseSessions(task);

    let usedPartsCsv = '';
    if (task.usedParts && Array.isArray(task.usedParts) && task.usedParts.length > 0) {
      usedPartsCsv = task.usedParts
        .map((p, pIdx) => `${pIdx + 1}. [${p.code || 'S/C'}] ${p.name} (x${p.quantity} ${p.unit || 'pza'})${p.notes ? ` [${p.notes}]` : ''}`)
        .join(' | ');
    } else if (task.materialsUsed && task.materialsUsed.trim()) {
      usedPartsCsv = task.materialsUsed.trim();
    } else {
      usedPartsCsv = 'Sin piezas registradas';
    }

    const techComments = formatTechnicianCommentsForExport(task);
    const taskIdDisplay = task.id
      ? (task.id.length > 8 ? `#${task.id.slice(0, 8).toUpperCase()}` : `#${task.id.toUpperCase()}`)
      : '#0000';

    const teamBreakdown = getTaskTeamTimeBreakdown(task, technicians);
    const individualTimesCsv = teamBreakdown.isMultiTech
      ? teamBreakdown.items
          .map(
            (item) =>
              `${item.techName}: ${item.activeWorkFormatted}${
                item.isCompleted
                  ? item.completedAtIso
                    ? ` (Listo ${formatTimeOnly(item.completedAtIso)})`
                    : ' (Listo)'
                  : ' (Activo)'
              }`
          )
          .join(' | ')
      : teamBreakdown.items.length === 1
      ? `${teamBreakdown.items[0].techName}: ${teamBreakdown.items[0].activeWorkFormatted}`
      : 'Sin asignar';

    return [
      escapeCsvField(index + 1, delimiter),
      escapeCsvField(taskIdDisplay, delimiter),
      escapeCsvField(task.licensePlate || 'S/P', delimiter),
      escapeCsvField(statusLabels[task.status] || task.status, delimiter),
      escapeCsvField((task.priority || 'media').toUpperCase(), delimiter),
      escapeCsvField(task.title, delimiter),
      escapeCsvField(task.category || 'Mantenimiento General', delimiter),
      escapeCsvField(assignedNames, delimiter),
      escapeCsvField(createdIso ? formatDateOnly(createdIso) : '-', delimiter),
      escapeCsvField(createdIso ? formatTimeOnly(createdIso) : '-', delimiter),
      escapeCsvField(startedIso ? formatFullDateTime(startedIso) : 'No iniciado', delimiter),
      escapeCsvField(processFormatted, delimiter),
      escapeCsvField(processMins, delimiter),
      escapeCsvField(activeFormatted, delimiter),
      escapeCsvField(individualTimesCsv, delimiter),
      escapeCsvField(pauseInfo.formattedTime + (pauseInfo.pauseCount > 1 ? ` (${pauseInfo.pauseCount} pausas sumadas)` : ''), delimiter),
      escapeCsvField(pauseMins, delimiter),
      escapeCsvField(detailedPausesCsv, delimiter),
      escapeCsvField(task.endDate ? formatFullDateTime(task.endDate) : 'Sin límite', delimiter),
      escapeCsvField(completedIso ? formatFullDateTime(completedIso) : (task.status === 'en_proceso' ? 'En curso' : 'Pendiente'), delimiter),
      escapeCsvField(sla.statusLabel, delimiter),
      escapeCsvField(sla.diffFormatted, delimiter),
      escapeCsvField(usedPartsCsv, delimiter),
      escapeCsvField(task.description || '-', delimiter),
      escapeCsvField(techComments, delimiter)
    ].join(delimiter);
  });

  const metadataRows = [
    `# Taller electrico-electronica - REPORTE DE ÓRDENES DE TRABAJO`,
    `# Periodo / Filtro: ${filterSubtitle}`,
    `# Orden: ${sortLabel}`,
    `# Fecha de Emisión: ${nowFormatted}`,
    `# Total Órdenes: ${tasks.length}`,
    ''
  ];

  // 'sep=;\r\n' tells Microsoft Excel directly what delimiter to use, and \uFEFF avoids character encoding issues
  const csvContent = '\uFEFF' + `sep=${delimiter}\r\n` + metadataRows.join('\r\n') + [headers.join(delimiter), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  
  const todayStr = new Date().toISOString().slice(0, 10);
  link.setAttribute('href', url);
  link.setAttribute('download', `${filenamePrefix}_${todayStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates an executive printable document / PDF view of the report
 */
export function printExecutiveReport(
  tasks: Task[],
  technicians: Technician[],
  filterSubtitle: string = 'Reporte General de Órdenes de Trabajo'
) {
  const printWindow = window.open('', '_blank', 'width=1100,height=850');
  if (!printWindow) {
    alert('Por favor habilita las ventanas emergentes en tu navegador para ver el reporte imprimible.');
    return;
  }

  const todayStr = new Date().toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const statusLabels: Record<string, string> = {
    pendiente: 'Pendiente',
    en_proceso: 'En Proceso',
    pausado: 'Pausado',
    completado: 'Completado'
  };

  const kpis = calculateReportKpis(tasks);

  const rowsHtml = tasks
    .map((task, idx) => {
      const sla = getTaskSlaTiming(task);
      const assignedNames = getTaskAssignedNames(task, technicians);
      const createdIso = getTaskCreationIso(task);
      const startedIso = getTaskStartedIso(task);
      const completedIso = getTaskCompletedIso(task);

      const processSecs = getTaskTotalProcessSeconds(task);
      const processFormatted = formatSecondsToTime(processSecs);

      const activeSecs = getTaskActiveWorkSeconds(task);
      const activeFormatted = formatSecondsToTime(activeSecs);

      const pauseInfo = getTaskPauseInfo(task);
      const comments = getTaskTechnicianComments(task);
      const teamBreakdown = getTaskTeamTimeBreakdown(task, technicians);

      const commentsHtml =
        comments.length > 0
          ? comments
              .map(
                (c) =>
                  `<div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 3px 6px; margin-bottom: 3.5px; font-size: 8.5px; line-height: 1.35; text-align: left;">
                    <div style="color: #4f46e5; font-weight: bold; font-size: 8px; margin-bottom: 1px;">👤 ${c.author} <span style="color: #94a3b8; font-weight: normal;">(${c.formattedDate})</span></div>
                    <div style="color: #1e293b; white-space: pre-wrap; word-break: break-word; font-family: inherit;">${c.message}</div>
                  </div>`
              )
              .join('')
          : '<span style="color: #94a3b8; font-style: italic; font-size: 8.5px;">Sin comentarios</span>';

      const partsHtml =
        task.usedParts && task.usedParts.length > 0
          ? task.usedParts
              .map(
                (p) =>
                  `<div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 3px; padding: 2.5px 5px; margin-bottom: 2.5px; font-size: 8.5px; line-height: 1.25;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <strong style="color: #15803d; font-size: 8.5px;">x${p.quantity} ${p.unit || 'pza'}</strong>
                      ${p.code ? `<span style="font-family: monospace; font-size: 7.5px; color: #64748b; background: #e2e8f0; padding: 0.5px 3px; border-radius: 2px;">${p.code}</span>` : ''}
                    </div>
                    <div style="font-weight: 600; color: #14532d; margin-top: 1px;">${p.name}</div>
                    ${p.notes ? `<div style="font-size: 7.5px; color: #64748b; font-style: italic; margin-top: 1px;">${p.notes}</div>` : ''}
                  </div>`
              )
              .join('')
          : task.materialsUsed
          ? `<div style="background: #f1f5f9; padding: 3px 5px; border-radius: 3px; border-left: 3px solid #6366f1; font-size: 8.5px; line-height: 1.25; word-break: break-word;">${task.materialsUsed}</div>`
          : '<span style="color: #94a3b8; font-style: italic; font-size: 8.5px;">Sin piezas</span>';

      const pausesHtml =
        pauseInfo.pauseSeconds > 0 || pauseInfo.isCurrentlyPaused
          ? `<div style="font-family: monospace; font-weight: 800; font-size: 9.5px; color: ${pauseInfo.isCurrentlyPaused ? '#b45309' : '#0f172a'};">
              ⏸️ ${pauseInfo.formattedTime}
            </div>
            <div style="font-size: 8px; color: #d97706; font-weight: 700; margin-top: 1px;">
              ${pauseInfo.pauseCount} ${pauseInfo.pauseCount === 1 ? 'pausa' : 'pausas'}
            </div>
            ${
              pauseInfo.sessions && pauseInfo.sessions.length > 0
                ? `<div style="margin-top: 3px; display: flex; flex-direction: column; gap: 2px;">
                    ${pauseInfo.sessions
                      .slice(0, 3)
                      .map(
                        (s, sIdx) =>
                          `<div style="padding: 2px 4px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 3px; font-size: 7.5px; line-height: 1.2;">
                            <div style="display: flex; justify-content: space-between; font-weight: bold; color: #92400e;">
                              <span>#${sIdx + 1} (${s.formattedDuration})</span>
                              <span style="font-family: monospace;">${s.formattedPausedTime}</span>
                            </div>
                            ${s.reason ? `<div style="color: #78350f; margin-top: 1px;">${s.reason}</div>` : ''}
                          </div>`
                      )
                      .join('')}
                    ${pauseInfo.sessions.length > 3 ? `<div style="font-size: 7.5px; color: #92400e; font-style: italic;">+${pauseInfo.sessions.length - 3} pausas más</div>` : ''}
                  </div>`
                : ''
            }`
          : '<span style="color: #cbd5e1; font-size: 8.5px;">— Sin pausas</span>';

      const slaColor = sla.isOutOfTime
        ? '#dc2626'
        : sla.statusLabel === 'A tiempo'
        ? '#16a34a'
        : '#0284c7';

      const priorityBadgeColor =
        task.priority === 'urgente'
          ? '#e11d48'
          : task.priority === 'alta'
          ? '#ea580c'
          : task.priority === 'media'
          ? '#4f46e5'
          : '#10b981';

      return `
        <tr style="border-bottom: 1px solid #cbd5e1; font-size: 9px; background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <!-- 1. N° / Placa -->
          <td style="padding: 6px 4px; vertical-align: top; text-align: center; word-break: break-all; overflow-wrap: anywhere; overflow: hidden; max-width: 100%;">
            <div style="font-weight: 800; color: #64748b; font-size: 8.5px; margin-bottom: 3px;">#${idx + 1}</div>
            <div style="display: block; box-sizing: border-box; width: 100%; max-width: 100%; font-family: monospace; font-weight: 800; font-size: 7.5px; line-height: 1.2; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 2px 3px; border-radius: 4px; color: #0f172a; word-break: break-all; overflow-wrap: anywhere; white-space: normal; overflow: hidden;">
              🚗 ${task.licensePlate || 'S/P'}
            </div>
          </td>

          <!-- 2. Orden de Trabajo & Categoría -->
          <td style="padding: 6px 8px; vertical-align: top; word-break: break-word; overflow-wrap: anywhere; overflow: hidden;">
            <div style="font-weight: 800; color: #0f172a; font-size: 9.5px; line-height: 1.35; word-break: break-word; overflow-wrap: anywhere;">${task.title}</div>
            <div style="display: inline-block; margin-top: 3px; font-size: 7.5px; font-weight: 600; color: #475569; background: #e2e8f0; padding: 1.5px 5px; border-radius: 3px; word-break: break-word; overflow-wrap: anywhere;">
              ${task.category || 'Mantenimiento General'}
            </div>
            ${task.description ? `<div style="font-size: 8px; color: #64748b; margin-top: 3px; line-height: 1.3; word-break: break-word; overflow-wrap: anywhere;">${task.description}</div>` : ''}
          </td>

          <!-- 3. Técnico(s) (11%) -->
          <td style="padding: 7px 8px; vertical-align: top;">
            <div style="font-weight: 700; color: #1e293b; font-size: 9px; line-height: 1.3; display: flex; align-items: flex-start; gap: 4px;">
              <span style="font-size: 10px;">👤</span>
              <span>${assignedNames}</span>
            </div>
          </td>

          <!-- 4. Prioridad / Estado (9%) -->
          <td style="padding: 7px 6px; vertical-align: top; text-align: center;">
            <span style="display: inline-block; padding: 2px 6px; border-radius: 3px; font-size: 8px; font-weight: 800; text-transform: uppercase; color: #fff; background-color: ${priorityBadgeColor}; margin-bottom: 4px;">
              ${task.priority || 'media'}
            </span>
            <div style="font-size: 8.5px; font-weight: 700; color: ${task.status === 'completado' ? '#16a34a' : task.status === 'pausado' ? '#b45309' : '#0284c7'};">
              ${statusLabels[task.status] || task.status}
            </div>
          </td>

          <!-- 5. Tiempos & SLA (14%) -->
          <td style="padding: 7px 8px; vertical-align: top;">
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 4px 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
                <span style="font-size: 7.5px; font-weight: 700; color: #4f46e5; text-transform: uppercase;">${teamBreakdown.isMultiTech ? 'Total Global' : 'Proceso Total'}</span>
                <span style="font-family: monospace; font-weight: 800; font-size: 9.5px; color: #1e293b;">⏱️ ${processFormatted}</span>
              </div>
              <div style="font-size: 8px; color: #475569; margin-bottom: 2px;">
                ${teamBreakdown.isMultiTech ? 'Activo Global' : 'Activo'}: <strong style="color: #0f172a;">${activeFormatted}</strong>
              </div>
              ${
                teamBreakdown.isMultiTech
                  ? `<div style="margin-top: 3px; padding-top: 3px; border-top: 1px solid #cbd5e1;">
                      <div style="font-size: 7px; font-weight: 800; color: #4f46e5; text-transform: uppercase; margin-bottom: 2px;">Tiempo Individual:</div>
                      ${teamBreakdown.items
                        .map(
                          (item) =>
                            `<div style="display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 7.5px; line-height: 1.3; margin-bottom: 1px;">
                              <span style="color: #1e293b; font-weight: 600;">${item.techName}</span>
                              <span style="font-family: monospace; font-weight: 800; color: ${item.isCompleted ? '#15803d' : '#0284c7'};">${item.activeWorkFormatted} ${item.isCompleted ? '✓' : '●'}</span>
                            </div>`
                        )
                        .join('')}
                    </div>`
                  : ''
              }
              <div style="font-size: 7.5px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 2px; margin-top: 2px;">
                <span>In: ${startedIso ? formatTimeOnly(startedIso) : '—'}</span> | <span>${teamBreakdown.isMultiTech ? 'Cierre' : 'Fin'}: ${completedIso ? formatTimeOnly(completedIso) : (task.status === 'en_proceso' ? 'En curso' : '—')}</span>
              </div>
              <div style="margin-top: 3px; font-size: 8px; font-weight: 700; color: ${slaColor};">
                ${sla.statusLabel} <span style="font-weight: normal; color: #64748b; font-size: 7.5px;">(${sla.diffFormatted})</span>
              </div>
            </div>
          </td>

          <!-- 6. Pausas Registradas (10.5%) -->
          <td style="padding: 7px 8px; vertical-align: top;">
            ${pausesHtml}
          </td>

          <!-- 7. Piezas Utilizadas (15%) -->
          <td style="padding: 7px 8px; vertical-align: top;">
            ${partsHtml}
          </td>

          <!-- 8. Bitácora / Comentarios (13%) -->
          <td style="padding: 7px 8px; vertical-align: top;">
            ${commentsHtml}
          </td>
        </tr>
      `;
    })
    .join('');

  // Apartado separado imprimible de Órdenes en Equipo: Tiempo Individual por Técnico vs Tiempo Total Global
  const teamTasksPrint = tasks
    .map((task) => ({ task, breakdown: getTaskTeamTimeBreakdown(task, technicians) }))
    .filter((entry) => entry.breakdown.isMultiTech);

  const teamBreakdownSectionHtml =
    teamTasksPrint.length > 0
      ? `
      <div style="margin-top: 16px; page-break-inside: avoid;">
        <h2 style="font-size: 12px; font-weight: 900; color: #1e1b4b; margin: 0 0 6px 0; padding-bottom: 4px; border-bottom: 2px solid #4f46e5; text-transform: uppercase; letter-spacing: 0.4px;">
          👥 Desglose de Órdenes en Equipo: Tiempo Individual por Técnico vs. Tiempo Total Global (${teamTasksPrint.length})
        </h2>
        <table>
          <colgroup>
            <col style="width: 11%;" />
            <col style="width: 22%;" />
            <col style="width: 39%;" />
            <col style="width: 11%;" />
            <col style="width: 17%;" />
          </colgroup>
          <thead>
            <tr>
              <th style="background-color: #312e81; text-align: center;">Placa</th>
              <th style="background-color: #312e81;">Orden de Trabajo</th>
              <th style="background-color: #312e81;">Tiempo Individual por Técnico</th>
              <th style="background-color: #312e81; text-align: center;">Suma Individual</th>
              <th style="background-color: #312e81;">Tiempo Total Global (Cierre Global)</th>
            </tr>
          </thead>
          <tbody>
            ${teamTasksPrint
              .map(
                ({ task, breakdown }, tIdx) => `
              <tr style="background-color: ${tIdx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                <td style="padding: 6px; text-align: center; vertical-align: top; font-family: monospace; font-weight: 800;">
                  🚗 ${task.licensePlate || 'S/P'}
                </td>
                <td style="padding: 6px 8px; vertical-align: top;">
                  <div style="font-weight: 800; color: #0f172a; font-size: 9px;">${task.title}</div>
                  <div style="font-size: 7.5px; color: #64748b; margin-top: 2px;">Estado: ${statusLabels[task.status] || task.status}</div>
                </td>
                <td style="padding: 5px 8px; vertical-align: top;">
                  ${breakdown.items
                    .map(
                      (item) => `
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 2.5px 5px; margin-bottom: 2px; border-radius: 3px; background: ${item.isCompleted ? '#f0fdf4' : '#f0f9ff'}; border: 1px solid ${item.isCompleted ? '#bbf7d0' : '#bae6fd'}; font-size: 8.5px;">
                      <div>
                        <strong style="color: #0f172a;">${item.techName}</strong>
                        <span style="font-size: 7.5px; color: #64748b; margin-left: 4px;">
                          ${
                            item.isCompleted
                              ? item.completedAtIso
                                ? `Finalizó ${formatTimeOnly(item.completedAtIso)}`
                                : 'Sub-tarea lista'
                              : 'Trabajando'
                          }
                        </span>
                      </div>
                      <span style="font-family: monospace; font-weight: 800; color: ${item.isCompleted ? '#15803d' : '#0369a1'};">
                        ${item.activeWorkFormatted}
                      </span>
                    </div>
                  `
                    )
                    .join('')}
                </td>
                <td style="padding: 6px; text-align: center; vertical-align: top; font-family: monospace; font-weight: 800; font-size: 9.5px; color: #334155;">
                  ${breakdown.sumIndividualActiveFormatted}
                </td>
                <td style="padding: 6px 8px; vertical-align: top; background: #eef2ff;">
                  <div style="font-family: monospace; font-weight: 900; font-size: 10px; color: #1e1b4b;">
                    Activo: ${breakdown.globalActiveFormatted}
                  </div>
                  <div style="font-family: monospace; font-size: 8.5px; color: #4338ca; margin-top: 1px;">
                    Proceso: ${breakdown.globalProcessFormatted}
                  </div>
                  <div style="font-size: 7.5px; color: #475569; margin-top: 2px;">
                    ${
                      breakdown.isGloballyClosed && breakdown.globalCompletedAtIso
                        ? `Cierre: ${formatFullDateTime(breakdown.globalCompletedAtIso)}`
                        : 'Abierta (sigue contando)'
                    }
                  </div>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
      `
      : '';

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Reporte Ejecutivo - Órdenes de Trabajo</title>
      <style>
        @page {
          size: A4 landscape;
          margin: 8mm 10mm;
        }
        * {
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 10px 14px;
          background: #fff;
          font-size: 9.5px;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 2.5px solid #0f172a;
          padding-bottom: 8px;
          margin-bottom: 10px;
        }
        .title {
          font-size: 18px;
          font-weight: 900;
          margin: 0 0 2px 0;
          color: #0f172a;
          letter-spacing: -0.5px;
        }
        .subtitle {
          font-size: 10.5px;
          color: #475569;
          margin: 0;
          font-weight: 600;
        }
        .meta-box {
          text-align: right;
          font-size: 9.5px;
          color: #475569;
          line-height: 1.4;
        }
        .kpi-container {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 8px;
          margin-bottom: 10px;
        }
        .kpi-card {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 6px;
          padding: 5px 8px;
        }
        .kpi-title {
          font-size: 8px;
          color: #64748b;
          text-transform: uppercase;
          font-weight: 700;
          letter-spacing: 0.3px;
        }
        .kpi-val {
          font-size: 15px;
          font-weight: 900;
          color: #0f172a;
          margin-top: 1px;
        }
        table {
          width: 100%;
          table-layout: fixed;
          border-collapse: collapse;
          text-align: left;
          background: #ffffff;
        }
        th {
          background-color: #0f172a;
          color: #ffffff;
          padding: 7px 6px;
          font-size: 8.5px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.4px;
          vertical-align: middle;
          border: 1px solid #1e293b;
        }
        td {
          border: 1px solid #e2e8f0;
          word-break: break-word;
          overflow-wrap: anywhere;
          overflow: hidden;
        }
        tr {
          page-break-inside: avoid;
        }
        thead {
          display: table-header-group;
        }
        .footer {
          margin-top: 12px;
          font-size: 8.5px;
          color: #94a3b8;
          display: flex;
          justify-content: space-between;
          border-top: 1px solid #e2e8f0;
          padding-top: 6px;
        }
        @media print {
          .no-print { display: none !important; }
          body { padding: 0; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 12px; padding: 10px 14px; background: #e0e7ff; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; border: 1px solid #c7d2fe;">
        <div>
          <span style="font-size: 12px; font-weight: 800; color: #3730a3; display: block;">Vista Previa Lista para Imprimir / Exportar a PDF</span>
          <span style="font-size: 11px; color: #4338ca;">Espaciado ajustado proporcionalmente para hojas tamaño Carta y A4 horizontal.</span>
        </div>
        <button onclick="window.print()" style="background: #4f46e5; color: #fff; border: none; padding: 8px 18px; border-radius: 6px; font-weight: bold; font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
          🖨️ Imprimir / Guardar como PDF
        </button>
      </div>

      <div class="header">
        <div>
          <h1 class="title">Taller electrico-electronica</h1>
          <p class="subtitle">${filterSubtitle}</p>
        </div>
        <div class="meta-box">
          <div><strong>Fecha de Emisión:</strong> ${todayStr}</div>
          <div><strong>Total Órdenes:</strong> ${kpis.total} tareas evaluadas</div>
        </div>
      </div>

      <div class="kpi-container">
        <div class="kpi-card">
          <div class="kpi-title">Total Tareas</div>
          <div class="kpi-val">${kpis.total}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Completadas</div>
          <div class="kpi-val" style="color: #16a34a;">${kpis.completed}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">En Proceso / Pausa</div>
          <div class="kpi-val" style="color: #0284c7;">${kpis.inProcess + kpis.paused}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Tiempo en Pausa</div>
          <div class="kpi-val" style="color: #d97706;">${formatSecondsToTime(kpis.totalPauseSecs)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Puntualidad SLA</div>
          <div class="kpi-val" style="color: ${kpis.onTimeRate >= 80 ? '#16a34a' : '#dc2626'};">${kpis.onTimeRate}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Tiempo Promedio</div>
          <div class="kpi-val">${formatSecondsToTime(kpis.avgWorkSecs)}</div>
        </div>
      </div>

      <table>
        <colgroup>
          <col style="width: 11%;" />   <!-- 1. N° / Placa -->
          <col style="width: 19%;" />   <!-- 2. Orden de Trabajo & Detalle -->
          <col style="width: 11%;" />   <!-- 3. Técnico(s) -->
          <col style="width: 8.5%;" />  <!-- 4. Prioridad / Estado -->
          <col style="width: 13.5%;" /> <!-- 5. Tiempos & SLA -->
          <col style="width: 9.5%;" />  <!-- 6. Pausas Registradas -->
          <col style="width: 13.5%;" /> <!-- 7. Piezas Utilizadas -->
          <col style="width: 14%;" />   <!-- 8. Comentarios de Técnicos -->
        </colgroup>
        <thead>
          <tr>
            <th style="text-align: center;">N° / Placa</th>
            <th>Orden de Trabajo & Detalle</th>
            <th>Técnico(s)</th>
            <th style="text-align: center;">Prioridad / Estado</th>
            <th>Tiempos & SLA</th>
            <th>Pausas</th>
            <th>Piezas Utilizadas</th>
            <th>Comentarios (Técnicos / Admin)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="8" style="text-align:center; padding: 20px; color:#94a3b8;">No se encontraron órdenes para este filtro.</td></tr>'}
        </tbody>
      </table>

      ${teamBreakdownSectionHtml}

      <div class="footer">
        <span>Sistema de Gestión de Tareas de Taller TV</span>
        <span>Generado por Administrador</span>
      </div>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

/**
 * Calculates parts inventory metrics, stock status counts, and historical usage in tasks
 */
export function calculatePartsInventoryKpis(parts: Part[], tasks: Task[] = []) {
  const totalParts = parts.length;
  let totalStockUnits = 0;
  let outOfStockCount = 0;
  let lowStockCount = 0;
  let healthyStockCount = 0;
  let duplicateCount = 0;

  parts.forEach((p) => {
    if (p.isDuplicateCode) {
      duplicateCount++;
      return;
    }
    const s = Number(p.stock) || 0;
    totalStockUnits += s;
    if (s <= 0) {
      outOfStockCount++;
    } else if (s <= 5) {
      lowStockCount++;
    } else {
      healthyStockCount++;
    }
  });

  // Calculate usage from all tasks
  const usageByPartCode = new Map<
    string,
    {
      code: string;
      name: string;
      totalQuantity: number;
      timesUsedInOrders: number;
      tasks: Array<{ taskId: string; title: string; plate?: string; date: string; qty: number; addedBy?: string }>;
    }
  >();

  let totalUnitsConsumed = 0;

  tasks.forEach((task) => {
    if (task.usedParts && Array.isArray(task.usedParts)) {
      task.usedParts.forEach((up) => {
        const codeKey = (up.code || up.name || 'SIN_CODIGO').trim().toUpperCase();
        const qty = Number(up.quantity) || 1;
        totalUnitsConsumed += qty;

        const existing = usageByPartCode.get(codeKey) || {
          code: up.code || 'S/C',
          name: up.name || 'Sin Nombre',
          totalQuantity: 0,
          timesUsedInOrders: 0,
          tasks: []
        };

        existing.totalQuantity += qty;
        existing.timesUsedInOrders += 1;
        existing.tasks.push({
          taskId: task.id,
          title: task.title,
          plate: task.licensePlate,
          date: up.addedAt || task.updatedAt || task.createdAt,
          qty,
          addedBy: up.addedBy
        });

        usageByPartCode.set(codeKey, existing);
      });
    }
  });

  // Group by Category
  const categoryStats = new Map<string, { category: string; count: number; totalStock: number; zeroStock: number; unitsConsumed: number }>();
  parts.forEach((p) => {
    const cat = p.category?.trim() || 'General';
    const s = p.isDuplicateCode ? 0 : (Number(p.stock) || 0);
    const current = categoryStats.get(cat) || { category: cat, count: 0, totalStock: 0, zeroStock: 0, unitsConsumed: 0 };
    current.count += 1;
    current.totalStock += s;
    if (!p.isDuplicateCode && s <= 0) current.zeroStock += 1;

    const codeKey = (p.code || '').trim().toUpperCase();
    if (codeKey && usageByPartCode.has(codeKey)) {
      current.unitsConsumed += usageByPartCode.get(codeKey)!.totalQuantity;
    }

    categoryStats.set(cat, current);
  });

  const categories = Array.from(categoryStats.values()).sort((a, b) => b.count - a.count);

  return {
    totalParts,
    totalStockUnits,
    outOfStockCount,
    lowStockCount,
    healthyStockCount,
    duplicateCount,
    totalUnitsConsumed,
    usageByPartCode,
    categories
  };
}

/**
 * Export parts inventory and consumption analysis to Excel (.xlsx)
 */
export function exportPartsToExcel(
  parts: Part[],
  tasks: Task[] = [],
  periodSubtitle: string = 'Todo el Historial',
  filteredUsageRecords?: Array<{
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
  }>
) {
  const kpis = calculatePartsInventoryKpis(parts, tasks);
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);

  const wb = XLSX.utils.book_new();

  // Calculate period usage map if filtered records are provided
  const periodUsageByCode = new Map<string, number>();
  if (filteredUsageRecords) {
    filteredUsageRecords.forEach((r) => {
      const codeKey = (r.partCode || r.partName || '').trim().toUpperCase();
      periodUsageByCode.set(codeKey, (periodUsageByCode.get(codeKey) || 0) + Number(r.quantity || 1));
    });
  }

  // Sheet 1: Master Inventory
  const inventoryData = parts.map((p, idx) => {
    const s = Number(p.stock) || 0;
    const codeKey = (p.code || '').trim().toUpperCase();
    const usage = kpis.usageByPartCode.get(codeKey);
    const consumedUnits = usage ? usage.totalQuantity : 0;
    const periodUnits = periodUsageByCode.get(codeKey) || 0;
    const timesUsed = usage ? usage.timesUsedInOrders : 0;

    let stockStatus = 'Normal';
    if (s <= 0) stockStatus = 'AGOTADO (0)';
    else if (s <= 5) stockStatus = 'CRÍTICO / BAJO (<= 5)';

    const row: Record<string, any> = {
      'N°': idx + 1,
      'Clave / Código': p.code || 'S/C',
      'Nombre de la Pieza': p.name || '',
      'Categoría': p.category || 'General',
      'Stock Actual': s,
      'Unidad': p.unit || 'pza',
      'Estado Stock': stockStatus
    };

    if (filteredUsageRecords) {
      row['Usado en Periodo (' + periodSubtitle + ')'] = periodUnits;
    }

    row['Consumo Total Histórico (OTs)'] = consumedUnits;
    row['Frecuencia de Uso (OTs)'] = timesUsed;
    row['Descripción / Compatibilidad'] = p.description || '';
    row['Fecha Creación'] = p.createdAt ? p.createdAt.slice(0, 10) : '';
    row['Última Modificación'] = p.updatedAt ? p.updatedAt.slice(0, 10) : '';

    return row;
  });

  const wsInventory = XLSX.utils.json_to_sheet(inventoryData);
  wsInventory['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 32 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 22 },
    ...(filteredUsageRecords ? [{ wch: 28 }] : []),
    { wch: 24 },
    { wch: 20 },
    { wch: 35 },
    { wch: 16 },
    { wch: 18 }
  ];
  XLSX.utils.book_append_sheet(wb, wsInventory, 'Inventario Almacén');

  // Sheet 2: Reabastecimiento Urgente (Stock <= 5)
  const urgentReplenishData = parts
    .filter((p) => (Number(p.stock) || 0) <= 5)
    .sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0))
    .map((p) => {
      const s = Number(p.stock) || 0;
      const codeKey = (p.code || '').trim().toUpperCase();
      const usage = kpis.usageByPartCode.get(codeKey);

      return {
        'Prioridad': s <= 0 ? 'ALTA (Agotado)' : 'MEDIA (Stock Bajo)',
        'Clave': p.code || 'S/C',
        'Nombre': p.name || '',
        'Categoría': p.category || 'General',
        'Stock Actual': s,
        'Unidad': p.unit || 'pza',
        'Consumo Histórico': usage ? usage.totalQuantity : 0,
        'Cantidad Sugerida de Compra': s <= 0 ? 15 : Math.max(10 - s, 5),
        'Detalles': p.description || ''
      };
    });

  const wsUrgent = XLSX.utils.json_to_sheet(urgentReplenishData);
  wsUrgent['!cols'] = [
    { wch: 20 },
    { wch: 16 },
    { wch: 30 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 18 },
    { wch: 26 },
    { wch: 30 }
  ];
  XLSX.utils.book_append_sheet(wb, wsUrgent, 'Reabastecimiento Urgente');

  // Sheet 3: Consumo en OTs (Filtered by period if available)
  const taskByIdMap = new Map<string, Task>();
  tasks.forEach((t) => {
    if (t?.id) taskByIdMap.set(t.id, t);
  });

  const consumptionData: Array<Record<string, any>> = [];

  if (filteredUsageRecords && filteredUsageRecords.length > 0) {
    filteredUsageRecords.forEach((r) => {
      const matchedTask = taskByIdMap.get(r.taskId);
      const orderComments = matchedTask ? formatTechnicianCommentsForExport(matchedTask) : 'Sin comentarios';
      consumptionData.push({
        'Fecha Instalación': r.addedAt ? r.addedAt.replace('T', ' ').slice(0, 19) : '',
        'Placa': r.plate || 'N/A',
        'Tarea / Vehículo': r.taskTitle,
        'Clave Pieza': r.partCode || 'S/C',
        'Pieza Utilizada': r.partName,
        'Cantidad': Number(r.quantity) || 1,
        'Unidad': r.unit || 'pza',
        'Instalada por': r.addedBy || 'Técnico',
        'Notas de Pieza': r.notes || '',
        'Comentarios y Notas (OT)': orderComments,
        'OT ID': r.taskId
      });
    });
  } else {
    tasks.forEach((t) => {
      if (t.usedParts && Array.isArray(t.usedParts)) {
        const orderComments = formatTechnicianCommentsForExport(t);
        t.usedParts.forEach((up) => {
          consumptionData.push({
            'Fecha Instalación': up.addedAt ? up.addedAt.replace('T', ' ').slice(0, 19) : '',
            'Placa': t.licensePlate || 'N/A',
            'Tarea / Vehículo': t.title,
            'Clave Pieza': up.code || 'S/C',
            'Pieza Utilizada': up.name,
            'Cantidad': Number(up.quantity) || 1,
            'Unidad': up.unit || 'pza',
            'Instalada por': up.addedBy || 'Técnico',
            'Notas de Pieza': up.notes || '',
            'Comentarios y Notas (OT)': orderComments,
            'OT ID': t.id
          });
        });
      }
    });
  }

  const wsConsumption = XLSX.utils.json_to_sheet(consumptionData);
  wsConsumption['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 30 },
    { wch: 16 },
    { wch: 28 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 28 },
    { wch: 52 },
    { wch: 16 }
  ];
  const sheet3Title = filteredUsageRecords ? 'Piezas Usadas en Periodo' : 'Historial Consumo en OTs';
  XLSX.utils.book_append_sheet(wb, wsConsumption, sheet3Title);

  // Sheet 4: Consumo Agrupado por Vehículo (Placa)
  if (consumptionData.length > 0) {
    const vehicleMap = new Map<string, { plate: string; totalUnits: number; partsCount: number; tasks: Set<string>; items: string[] }>();
    consumptionData.forEach((row) => {
      const plate = String(row['Placa'] || 'Sin Placa').trim().toUpperCase();
      const existing = vehicleMap.get(plate) || {
        plate,
        totalUnits: 0,
        partsCount: 0,
        tasks: new Set<string>(),
        items: []
      };
      existing.totalUnits += Number(row['Cantidad']) || 1;
      existing.partsCount += 1;
      if (row['Tarea / Vehículo']) existing.tasks.add(String(row['Tarea / Vehículo']));
      existing.items.push(`${row['Cantidad']} ${row['Unidad']} - ${row['Pieza Utilizada']} (${row['Clave Pieza']})`);
      vehicleMap.set(plate, existing);
    });

    const vehicleRows = Array.from(vehicleMap.values())
      .sort((a, b) => b.totalUnits - a.totalUnits)
      .map((v, vIdx) => ({
        'N°': vIdx + 1,
        'Placa / Vehículo': v.plate,
        'Total Unidades de Piezas': v.totalUnits,
        'Tipos de Piezas Instaladas': v.partsCount,
        'Órdenes de Trabajo': Array.from(v.tasks).join('; '),
        'Desglose de Refacciones': v.items.slice(0, 10).join(' | ') + (v.items.length > 10 ? ` (+${v.items.length - 10} más)` : '')
      }));

    const wsVehicles = XLSX.utils.json_to_sheet(vehicleRows);
    wsVehicles['!cols'] = [
      { wch: 6 },
      { wch: 18 },
      { wch: 24 },
      { wch: 26 },
      { wch: 35 },
      { wch: 65 }
    ];
    XLSX.utils.book_append_sheet(wb, wsVehicles, 'Consumo por Vehículo');
  }

  // Sheet 5: Consumo Agrupado por Técnico
  if (consumptionData.length > 0) {
    const techMap = new Map<string, { tech: string; totalUnits: number; partsCount: number; vehicles: Set<string> }>();
    consumptionData.forEach((row) => {
      const tech = String(row['Instalada por'] || 'Técnico').trim();
      const existing = techMap.get(tech) || {
        tech,
        totalUnits: 0,
        partsCount: 0,
        vehicles: new Set<string>()
      };
      existing.totalUnits += Number(row['Cantidad']) || 1;
      existing.partsCount += 1;
      if (row['Placa'] && row['Placa'] !== 'N/A') existing.vehicles.add(String(row['Placa']));
      techMap.set(tech, existing);
    });

    const techRows = Array.from(techMap.values())
      .sort((a, b) => b.totalUnits - a.totalUnits)
      .map((t, tIdx) => ({
        'N°': tIdx + 1,
        'Técnico': t.tech,
        'Total Unidades Instaladas': t.totalUnits,
        'Registros de Piezas': t.partsCount,
        'Vehículos Atendidos': Array.from(t.vehicles).join(', ') || 'N/A'
      }));

    const wsTech = XLSX.utils.json_to_sheet(techRows);
    wsTech['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 25 },
      { wch: 22 },
      { wch: 35 }
    ];
    XLSX.utils.book_append_sheet(wb, wsTech, 'Consumo por Técnico');
  }

  XLSX.writeFile(wb, `Reporte_Piezas_${dateStr}.xlsx`);
}

/**
 * Export parts inventory or consumption to CSV
 */
export function exportPartsToCsv(
  parts: Part[],
  tasks: Task[] = [],
  exportType: 'inventory' | 'consumption' = 'inventory',
  filteredUsageRecords?: Array<{
    date: string;
    plate?: string;
    taskTitle: string;
    code: string;
    name: string;
    quantity: number;
    unit: string;
    addedBy?: string;
    notes?: string;
  }>
) {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);

  if (exportType === 'consumption' && filteredUsageRecords && filteredUsageRecords.length > 0) {
    const headers = [
      'Fecha',
      'Placa',
      'Orden_Trabajo',
      'Codigo_Pieza',
      'Nombre_Pieza',
      'Cantidad',
      'Unidad',
      'Instalado_Por',
      'Notas'
    ];

    const rows = filteredUsageRecords.map((r) => [
      escapeCsvField(r.date ? r.date.slice(0, 19).replace('T', ' ') : ''),
      escapeCsvField(r.plate || 'S/P'),
      escapeCsvField(r.taskTitle),
      escapeCsvField(r.code),
      escapeCsvField(r.name),
      escapeCsvField(r.quantity),
      escapeCsvField(r.unit),
      escapeCsvField(r.addedBy || 'Técnico'),
      escapeCsvField(r.notes || '')
    ].join(';'));

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Piezas_Usadas_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const kpis = calculatePartsInventoryKpis(parts, tasks);
  const headers = [
    'Codigo',
    'Nombre',
    'Categoria',
    'Stock_Actual',
    'Unidad',
    'Estado_Stock',
    'Consumo_Total_OTs',
    'Descripcion',
    'Fecha_Actualizacion'
  ];

  const rows = parts.map((p) => {
    const s = Number(p.stock) || 0;
    const codeKey = (p.code || '').trim().toUpperCase();
    const usage = kpis.usageByPartCode.get(codeKey);
    const consumed = usage ? usage.totalQuantity : 0;
    let status = 'Normal';
    if (s <= 0) status = 'Agotado';
    else if (s <= 5) status = 'Bajo';

    return [
      escapeCsvField(p.code),
      escapeCsvField(p.name),
      escapeCsvField(p.category),
      escapeCsvField(s),
      escapeCsvField(p.unit),
      escapeCsvField(status),
      escapeCsvField(consumed),
      escapeCsvField(p.description || ''),
      escapeCsvField(p.updatedAt ? p.updatedAt.slice(0, 10) : '')
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Inventario_Piezas_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Prints a clean, high-impact warehouse inventory or consumption sheet
 */
export function printPartsInventoryReport(
  parts: Part[],
  tasks: Task[] = [],
  filterCategory: string = 'Todas',
  filterStockStatus: string = 'all',
  periodSubtitle: string = 'Inventario General',
  viewMode: 'inventory' | 'consumption' = 'inventory',
  usageRecordsToPrint?: Array<{
    date: string;
    plate?: string;
    taskTitle: string;
    code: string;
    name: string;
    quantity: number;
    unit: string;
    addedBy?: string;
    notes?: string;
  }>
) {
  const kpis = calculatePartsInventoryKpis(parts, tasks);
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const isConsumption = viewMode === 'consumption' && usageRecordsToPrint && usageRecordsToPrint.length > 0;

  const rowsHtml = isConsumption
    ? usageRecordsToPrint!
        .map(
          (r, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td style="font-family: monospace; white-space: nowrap; font-size: 11px;">${r.date ? r.date.slice(0, 16).replace('T', ' ') : '—'}</td>
          <td><strong style="font-family: monospace; background: #fef3c7; padding: 2px 4px; border-radius: 4px; border: 1px solid #fde68a;">${r.plate || 'S/P'}</strong></td>
          <td>${r.taskTitle}</td>
          <td style="font-family: monospace; font-weight: bold; color: #1e293b;">${r.code}</td>
          <td><strong>${r.name}</strong></td>
          <td style="text-align: center; font-weight: bold; color: #0284c7; font-size: 13px;">${r.quantity} ${r.unit}</td>
          <td>${r.addedBy || 'Técnico'}</td>
          <td style="color: #64748b; font-size: 11px;">${r.notes || '—'}</td>
        </tr>
      `
        )
        .join('')
    : parts
        .map((p, idx) => {
          const s = Number(p.stock) || 0;
          const codeKey = (p.code || '').trim().toUpperCase();
          const usage = kpis.usageByPartCode.get(codeKey);
          const consumed = usage ? usage.totalQuantity : 0;

          let badgeClass = 'stock-ok';
          let badgeLabel = 'En Stock';
          if (s <= 0) {
            badgeClass = 'stock-zero';
            badgeLabel = 'AGOTADO';
          } else if (s <= 5) {
            badgeClass = 'stock-low';
            badgeLabel = 'BAJO';
          }

          return `
        <tr>
          <td>${idx + 1}</td>
          <td style="font-family: monospace; font-weight: bold; color: #1e293b;">${p.code || 'S/C'}</td>
          <td><strong>${p.name}</strong><br/><span style="color:#64748b; font-size:11px;">${p.description || ''}</span></td>
          <td><span class="category-tag">${p.category || 'General'}</span></td>
          <td style="text-align: right; font-weight: bold; font-size: 13px;">${s} ${p.unit || 'pza'}</td>
          <td style="text-align: center;"><span class="badge ${badgeClass}">${badgeLabel}</span></td>
          <td style="text-align: right; color: #0284c7; font-weight: 600;">${consumed} ${p.unit || 'pza'}</td>
        </tr>
      `;
        })
        .join('');

  const tableHeaderHtml = isConsumption
    ? `
      <thead>
        <tr>
          <th>N°</th>
          <th>Fecha / Hora</th>
          <th>Placa</th>
          <th>Orden de Trabajo</th>
          <th>Clave</th>
          <th>Pieza Instalada</th>
          <th>Cantidad</th>
          <th>Instalado Por</th>
          <th>Notas / Observaciones</th>
        </tr>
      </thead>
    `
    : `
      <thead>
        <tr>
          <th>N°</th>
          <th>Clave</th>
          <th>Descripción</th>
          <th>Categoría</th>
          <th>Stock Actual</th>
          <th>Estado</th>
          <th>Consumo Histórico</th>
        </tr>
      </thead>
    `;

  const titleText = isConsumption ? 'REPORTE DE PIEZAS UTILIZADAS EN ÓRDENES' : 'REPORTE DE INVENTARIO Y STOCK DE ALMACÉN';
  const subtitleText = isConsumption
    ? `Periodo Evaluado: ${periodSubtitle} | Total Aplicaciones: ${usageRecordsToPrint!.length}`
    : `Categoría: ${filterCategory} | Filtro: ${(filterStockStatus || 'all').toUpperCase()} | Total Piezas: ${parts.length}`;

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Reporte de Inventario de Piezas y Repuestos</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
          margin: 20px;
          color: #0f172a;
          background: #fff;
          font-size: 12px;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid #e2e8f0;
          padding-bottom: 12px;
          margin-bottom: 16px;
        }
        .title {
          font-size: 20px;
          font-weight: 800;
          color: #047857;
          margin: 0;
        }
        .subtitle {
          color: #64748b;
          font-size: 12px;
          margin-top: 4px;
        }
        .kpi-grid {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 10px;
          margin-bottom: 18px;
        }
        .kpi-card {
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 8px 12px;
          background: #f8fafc;
        }
        .kpi-title {
          font-size: 10px;
          font-weight: 700;
          color: #64748b;
          text-transform: uppercase;
        }
        .kpi-val {
          font-size: 18px;
          font-weight: 800;
          color: #0f172a;
          margin-top: 4px;
        }
        .kpi-val.danger { color: #e11d48; }
        .kpi-val.warning { color: #d97706; }
        .kpi-val.success { color: #059669; }
        table {
          width: 100%;
          border-collapse: collapse;
          margin-bottom: 20px;
        }
        th, td {
          border: 1px solid #e2e8f0;
          padding: 6px 8px;
          text-align: left;
        }
        th {
          background-color: #f1f5f9;
          font-weight: 700;
          color: #334155;
          font-size: 11px;
        }
        tr:nth-child(even) { background-color: #fafafa; }
        .badge {
          display: inline-block;
          padding: 2px 6px;
          border-radius: 4px;
          font-size: 10px;
          font-weight: 700;
        }
        .stock-ok { background: #dcfce7; color: #15803d; }
        .stock-low { background: #fef3c7; color: #b45309; }
        .stock-zero { background: #ffe4e6; color: #be123c; }
        .category-tag {
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          padding: 1px 5px;
          border-radius: 4px;
          font-size: 10px;
        }
        .footer {
          margin-top: 20px;
          display: flex;
          justify-content: space-between;
          border-top: 1px solid #e2e8f0;
          padding-top: 10px;
          color: #94a3b8;
          font-size: 10px;
        }
        @media print {
          body { margin: 0; }
          .header { border-bottom: 1.5px solid #000; }
          button { display: none; }
        }
      </style>
    </head>
    <body onload="window.print()">
      <div class="header">
        <div>
          <h1 class="title">${titleText}</h1>
          <div class="subtitle">${subtitleText}</div>
        </div>
        <div style="text-align: right; color: #64748b; font-size: 11px;">
          <div><strong>Fecha Emisión:</strong> ${dateFormatted}</div>
          <div><strong>Filtro / Periodo:</strong> ${periodSubtitle}</div>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-title">Piezas en Catálogo</div>
          <div class="kpi-val">${kpis.totalParts}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Unidades Físicas</div>
          <div class="kpi-val">${kpis.totalStockUnits}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Piezas Agotadas</div>
          <div class="kpi-val danger">${kpis.outOfStockCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Stock Bajo (&le; 5)</div>
          <div class="kpi-val warning">${kpis.lowStockCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">${isConsumption ? 'Unidades en Periodo' : 'Consumo en OTs'}</div>
          <div class="kpi-val success">${isConsumption && usageRecordsToPrint ? usageRecordsToPrint.reduce((acc, r) => acc + (Number(r.quantity) || 1), 0) : kpis.totalUnitsConsumed} unid.</div>
        </div>
      </div>

      <table>
        ${tableHeaderHtml}
        <tbody>
          ${rowsHtml || '<tr><td colspan="9" style="text-align:center; padding: 20px;">No se encontraron registros para este filtro.</td></tr>'}
        </tbody>
      </table>

      <div class="footer">
        <span>Sistema de Gestión de Almacén y Taller</span>
        <span>Documento de Control Interno / Reabastecimiento</span>
      </div>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

function escapeHtmlSafe(val?: string | number | null): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Exports an official Overtime Report ("Reporte de Horas Extras") to Microsoft Excel (.xlsx)
 * with 2 payroll-ready sheets:
 *  1. Resumen por Técnico (Total overtime orders, formatted duration, decimal hours)
 *  2. Detalle de Horas Extras (Every order closed outside the technician's working hours)
 */
export function exportOvertimeReportToExcel(
  tasks: Task[],
  technicians: Technician[],
  filterSubtitle: string = 'Reporte de Horas Extras',
  filterTechId?: string
) {
  const wb = XLSX.utils.book_new();
  const report = buildOvertimeReportData(tasks, technicians, filterTechId);
  const nowFormatted = new Date().toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  // SHEET 1: RESUMEN POR TÉCNICO
  const summaryRows: (string | number)[][] = [
    ['REPORTE OFICIAL DE HORAS EXTRAS — RESUMEN POR TÉCNICO'],
    ['Generado el:', nowFormatted, '', 'Filtros:', filterSubtitle],
    ['Total Órdenes con Horas Extras:', report.overtimeTasksCount, '', 'Total Horas Extras:', `${report.totalOvertimeFormatted} (${report.totalOvertimeDecimalHours.toFixed(2)} hrs)`],
    [],
    ['#', 'TÉCNICO', 'ÓRDENES FUERA DE HORARIO', 'HORAS EXTRAS (FORMATO)', 'HORAS EXTRAS (DECIMAL PARA PLANILLA)']
  ];

  report.byTechnician.forEach((tech, idx) => {
    summaryRows.push([
      idx + 1,
      tech.techName,
      tech.ordersCount,
      tech.totalOvertimeFormatted,
      Number(tech.totalOvertimeDecimalHours.toFixed(2))
    ]);
  });

  summaryRows.push([]);
  summaryRows.push([
    '',
    'TOTAL GENERAL',
    report.entries.length,
    report.totalOvertimeFormatted,
    Number(report.totalOvertimeDecimalHours.toFixed(2))
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 24 },
    { wch: 24 },
    { wch: 34 }
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Horas Extras');

  // SHEET 2: DETALLE DE ÓRDENES CON HORAS EXTRAS
  const detailRows: (string | number)[][] = [
    ['DETALLE DE ÓRDENES CERRADAS FUERA DE HORARIO LABORAL (HORAS EXTRAS)'],
    ['Generado el:', nowFormatted, '', 'Filtros:', filterSubtitle],
    [],
    [
      '#',
      'FECHA CIERRE',
      'TÉCNICO',
      'PLACA / UNIDAD',
      'ORDEN DE TRABAJO',
      'HORARIO NORMAL DEL DÍA',
      'INICIO EXTRA',
      'HORA DE CIERRE',
      'MOTIVO / TIPO',
      'HORAS EXTRAS',
      'HORAS DECIMALES'
    ]
  ];

  report.entries.forEach((entry, idx) => {
    detailRows.push([
      idx + 1,
      formatDateOnly(entry.completedAt),
      entry.techName,
      entry.licensePlate || 'S/P',
      entry.taskTitle,
      entry.normalScheduleLabel,
      formatTimeOnly(entry.overtimeStartIso),
      formatTimeOnly(entry.overtimeEndIso),
      entry.overtimeReason,
      entry.overtimeFormatted,
      Number(entry.overtimeDecimalHours.toFixed(2))
    ]);
  });

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 5 },
    { wch: 14 },
    { wch: 24 },
    { wch: 15 },
    { wch: 34 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 32 },
    { wch: 14 },
    { wch: 16 }
  ];
  if (report.entries.length > 0) {
    wsDetail['!autofilter'] = { ref: `A4:K${4 + report.entries.length}` };
  }
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detalle Horas Extras');

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Reporte_Horas_Extras_${dateStamp}.xlsx`);
}

/**
 * Prints or saves as PDF an executive Overtime Report ("Reporte de Horas Extras")
 * ready for Administration / Payroll submission. Uses an in-page hidden iframe for printing
 * so it works reliably inside embedded previews without triggering blocked popups.
 */
export function printOvertimeReport(
  tasks: Task[],
  technicians: Technician[],
  filterSubtitle: string = 'Reporte de Horas Extras',
  filterTechId?: string
) {
  const report = buildOvertimeReportData(tasks, technicians, filterTechId);
  const todayStr = new Date().toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  const summaryRowsHtml = report.byTechnician
    .map(
      (tech, idx) => `
      <tr>
        <td style="text-align:center; font-weight:700;">${idx + 1}</td>
        <td style="font-weight:700; color:#0f172a;">${escapeHtmlSafe(tech.techName)}</td>
        <td style="text-align:center;">${tech.ordersCount}</td>
        <td style="text-align:center; font-family:monospace; font-weight:800; color:#b45309;">${escapeHtmlSafe(tech.totalOvertimeFormatted)}</td>
        <td style="text-align:right; font-family:monospace; font-weight:800; color:#0f172a;">${tech.totalOvertimeDecimalHours.toFixed(2)} hrs</td>
      </tr>`
    )
    .join('');

  const detailRowsHtml = report.entries
    .map(
      (entry, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="white-space:nowrap;">${escapeHtmlSafe(formatDateOnly(entry.completedAt))}</td>
        <td style="font-weight:700;">${escapeHtmlSafe(entry.techName)}</td>
        <td style="font-family:monospace; font-weight:700;">${escapeHtmlSafe(entry.licensePlate || 'S/P')}</td>
        <td>${escapeHtmlSafe(entry.taskTitle)}</td>
        <td style="white-space:nowrap; font-family:monospace;">${escapeHtmlSafe(entry.normalScheduleLabel)}</td>
        <td style="white-space:nowrap; font-family:monospace;">${escapeHtmlSafe(formatTimeOnly(entry.overtimeStartIso))} → ${escapeHtmlSafe(formatTimeOnly(entry.overtimeEndIso))}</td>
        <td>${escapeHtmlSafe(entry.overtimeReason)}</td>
        <td style="text-align:right; font-family:monospace; font-weight:800; color:#b45309; white-space:nowrap;">${escapeHtmlSafe(entry.overtimeFormatted)} (${entry.overtimeDecimalHours.toFixed(2)}h)</td>
      </tr>`
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <title>Reporte de Horas Extras — ${escapeHtmlSafe(todayStr)}</title>
      <style>
        @page { size: landscape; margin: 12mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 16px; background: #fff; font-size: 11px; }
        .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f59e0b; padding-bottom: 10px; margin-bottom: 14px; }
        .header h1 { margin: 0; font-size: 18px; color: #0f172a; }
        .header p { margin: 3px 0 0; color: #475569; font-size: 11px; }
        .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
        .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #f8fafc; }
        .kpi-label { font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748b; }
        .kpi-val { font-size: 16px; font-weight: 900; margin-top: 3px; color: #0f172a; }
        .kpi-val.amber { color: #b45309; }
        h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: #334155; margin: 14px 0 6px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        th { background: #1e293b; color: #fff; font-size: 9.5px; text-transform: uppercase; padding: 6px 7px; text-align: left; }
        td { border-bottom: 1px solid #e2e8f0; padding: 6px 7px; font-size: 10px; vertical-align: top; }
        tr:nth-child(even) td { background: #f8fafc; }
        .signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 34px; page-break-inside: avoid; }
        .sig-box { border-top: 1px solid #334155; padding-top: 6px; text-align: center; font-size: 10px; color: #475569; }
        .footer { margin-top: 18px; display: flex; justify-content: space-between; font-size: 9px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>Reporte Oficial de Horas Extras</h1>
          <p>Órdenes de trabajo cerradas fuera del horario laboral asignado a cada técnico</p>
          <p><strong>Filtros aplicados:</strong> ${escapeHtmlSafe(filterSubtitle)}</p>
        </div>
        <div style="text-align:right;">
          <div style="font-weight:800; color:#b45309;">CONTROL DE PLANILLA / RR.HH.</div>
          <div style="color:#64748b; margin-top:2px;">Generado: ${escapeHtmlSafe(todayStr)}</div>
        </div>
      </div>

      <div class="kpis">
        <div class="kpi">
          <div class="kpi-label">Total Horas Extras</div>
          <div class="kpi-val amber">${escapeHtmlSafe(report.totalOvertimeFormatted)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Horas Decimales (Planilla)</div>
          <div class="kpi-val amber">${report.totalOvertimeDecimalHours.toFixed(2)} hrs</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Técnicos con Extras</div>
          <div class="kpi-val">${report.byTechnician.length}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Órdenes Fuera de Horario</div>
          <div class="kpi-val">${report.overtimeTasksCount}</div>
        </div>
      </div>

      <h2>1. Resumen Acumulado por Técnico</h2>
      <table>
        <thead>
          <tr>
            <th style="width:36px; text-align:center;">#</th>
            <th>Técnico</th>
            <th style="text-align:center;">Órdenes Fuera de Horario</th>
            <th style="text-align:center;">Total Horas Extras</th>
            <th style="text-align:right;">Total Decimal (Planilla)</th>
          </tr>
        </thead>
        <tbody>
          ${summaryRowsHtml || '<tr><td colspan="5" style="text-align:center; padding:14px;">No hay horas extras registradas para este periodo.</td></tr>'}
        </tbody>
      </table>

      <h2>2. Detalle Cronológico de Cierres Fuera de Horario</h2>
      <table>
        <thead>
          <tr>
            <th style="width:28px; text-align:center;">#</th>
            <th>Fecha</th>
            <th>Técnico</th>
            <th>Placa</th>
            <th>Orden de Trabajo</th>
            <th>Horario Normal</th>
            <th>Tramo Extra</th>
            <th>Motivo</th>
            <th style="text-align:right;">Horas Extras</th>
          </tr>
        </thead>
        <tbody>
          ${detailRowsHtml || '<tr><td colspan="9" style="text-align:center; padding:14px;">No se encontraron registros.</td></tr>'}
        </tbody>
      </table>

      <div class="signatures">
        <div class="sig-box">Elaborado por / Administración de Taller</div>
        <div class="sig-box">Autorizado por / Gerencia / Planilla</div>
      </div>

      <div class="footer">
        <span>TV Dashboard &amp; Task Manager — Control Automático de Horarios</span>
        <span>Documento de Respaldo para Reporte de Horas Extras</span>
      </div>
    </body>
    </html>
  `;

  // Print cleanly via hidden iframe (avoids popup blockers & works inside iframes)
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}

function formatPdfCurrency(val?: number): string {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '$0.00';
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPdfDateTime(iso?: string): string {
  if (!iso) return 'Sin fecha';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sin fecha';
  const datePart = d.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return `${datePart} ${timePart}`;
}

function sanitizePdfText(val?: string | number | null): string {
  return String(val ?? '')
    .replace(/→/g, '->')
    .replace(/•/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/—/g, '-')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .trim();
}

export interface StockEntryPdfOptions {
  mode: 'entries' | 'current_stock';
  entries: PartStockEntry[];
  inStockParts: Part[];
  periodLabel: string;
  searchQuery?: string;
  warehouseTitle?: string;
  generatedBy?: string;
}

/**
 * Generates and downloads a formatted landscape PDF report for the
 * Parts Warehouse Stock Entry History ("Historial de Ingreso de Piezas")
 * or the Current In-Stock Inventory with exact entry date & time.
 */
export function exportStockEntryHistoryToPdf(options: StockEntryPdfOptions): void {
  const {
    mode,
    entries,
    inStockParts,
    periodLabel,
    searchQuery,
    warehouseTitle = 'Almacén de Piezas y Refacciones',
    generatedBy
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const now = new Date();
  const generatedStr = formatPdfDateTime(now.toISOString());
  const todayFileSlug = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  // Top Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 27, 'F');
  doc.setFillColor(6, 182, 212); // cyan-500 accent bar
  doc.rect(0, 27, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  const mainTitle =
    mode === 'entries'
      ? 'HISTORIAL DE INGRESO DE PIEZAS AL ALMACÉN'
      : 'PIEZAS EN STOCK CON FECHA Y HORA DE INGRESO';
  doc.text(mainTitle, marginX, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225); // slate-300
  const subtitleParts = [
    sanitizePdfText(warehouseTitle),
    mode === 'entries' ? `Periodo: ${sanitizePdfText(periodLabel)}` : 'Vista: Inventario Activo en Stock (> 0)'
  ];
  if (searchQuery && searchQuery.trim()) {
    subtitleParts.push(`Filtro: "${sanitizePdfText(searchQuery)}"`);
  }
  doc.text(subtitleParts.join('  |  '), marginX, 17.5);

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text(
    `Generado: ${generatedStr}${generatedBy ? `  |  Usuario: ${sanitizePdfText(generatedBy)}` : ''}`,
    marginX,
    23
  );

  // Right badge in header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(34, 211, 238); // cyan-400
  doc.text('CONTROL DE ALMACÉN', pageWidth - marginX, 12, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('Registro con Fecha y Hora Exacta', pageWidth - marginX, 17.5, { align: 'right' });

  // KPI Cards Row
  const kpiY = 33;
  const kpiGap = 4;
  const kpiWidth = (pageWidth - marginX * 2 - kpiGap * 3) / 4;
  const kpiHeight = 16;

  let kpiCards: Array<{ label: string; value: string; accent: [number, number, number] }> = [];

  if (mode === 'entries') {
    const totalUnits = entries.reduce((sum, e) => sum + Number(e.quantityAdded || 0), 0);
    const totalValue = entries.reduce((sum, e) => {
      const lineCost =
        e.totalCost && e.totalCost > 0
          ? Number(e.totalCost)
          : e.unitPrice && e.unitPrice > 0
          ? Number(e.unitPrice) * Number(e.quantityAdded || 0)
          : 0;
      return sum + lineCost;
    }, 0);
    const distinctParts = new Set(entries.map((e) => (e.partCode || e.partId || '').toUpperCase())).size;

    kpiCards = [
      { label: 'MOVIMIENTOS REGISTRADOS', value: String(entries.length), accent: [15, 23, 42] },
      { label: 'UNIDADES INGRESADAS', value: `+${totalUnits}`, accent: [5, 150, 105] },
      { label: 'PIEZAS DISTINTAS', value: String(distinctParts), accent: [8, 145, 178] },
      { label: 'VALOR TOTAL INGRESADO', value: formatPdfCurrency(totalValue), accent: [4, 120, 87] }
    ];
  } else {
    const totalStockUnits = inStockParts.reduce((sum, p) => sum + Math.max(0, Number(p.stock || 0)), 0);
    const totalStockValue = inStockParts.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock || 0)) * Math.max(0, Number(p.price || 0)),
      0
    );
    const recordedCount = inStockParts.filter((p) => Boolean(p.lastStockAddedAt)).length;

    kpiCards = [
      { label: 'PIEZAS EN STOCK (> 0)', value: String(inStockParts.length), accent: [15, 23, 42] },
      { label: 'UNIDADES DISPONIBLES', value: String(totalStockUnits), accent: [8, 145, 178] },
      { label: 'CON INGRESO REGISTRADO', value: String(recordedCount), accent: [79, 70, 229] },
      { label: 'VALOR TOTAL EN STOCK', value: formatPdfCurrency(totalStockValue), accent: [4, 120, 87] }
    ];
  }

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (kpiWidth + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, kpiY, kpiWidth, kpiHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3.5, kpiY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
    doc.text(card.value, x + 3.5, kpiY + 12.8);
  });

  const tableStartY = kpiY + kpiHeight + 5;

  if (mode === 'entries') {
    const totalUnits = entries.reduce((sum, e) => sum + Number(e.quantityAdded || 0), 0);
    const totalValue = entries.reduce((sum, e) => {
      const lineCost =
        e.totalCost && e.totalCost > 0
          ? Number(e.totalCost)
          : e.unitPrice && e.unitPrice > 0
          ? Number(e.unitPrice) * Number(e.quantityAdded || 0)
          : 0;
      return sum + lineCost;
    }, 0);

    const bodyRows =
      entries.length > 0
        ? entries.map((entry, idx) => {
            const unitPrice = Number(entry.unitPrice || 0);
            const lineTotal =
              entry.totalCost && entry.totalCost > 0
                ? Number(entry.totalCost)
                : unitPrice > 0
                ? unitPrice * Number(entry.quantityAdded || 0)
                : 0;

            return [
              String(idx + 1),
              formatPdfDateTime(entry.enteredAt),
              entry.entryType === 'new_part' ? 'Pieza nueva' : 'Nuevo stock',
              sanitizePdfText(entry.partCode || 'S/C'),
              sanitizePdfText(entry.partName) +
                (entry.category ? `\n(${sanitizePdfText(entry.category)})` : ''),
              `+${entry.quantityAdded} ${sanitizePdfText(entry.unit || 'pza')}`,
              `${entry.previousStock} -> ${entry.newStock}`,
              unitPrice > 0 ? formatPdfCurrency(unitPrice) : '-',
              lineTotal > 0 ? formatPdfCurrency(lineTotal) : '-',
              [sanitizePdfText(entry.note || ''), sanitizePdfText(entry.addedBy || '')]
                .filter(Boolean)
                .join(' | ') || '-'
            ];
          })
        : [
            [
              '-',
              '-',
              '-',
              '-',
              'No se registraron ingresos de piezas para el periodo seleccionado.',
              '-',
              '-',
              '-',
              '-',
              '-'
            ]
          ];

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 20 },
      head: [
        [
          '#',
          'Fecha y Hora',
          'Tipo',
          'Clave',
          'Pieza / Categoría',
          'Ingresó',
          'Stock (Ant. -> Nuevo)',
          'Precio Unit.',
          'Valor Total',
          'Nota / Responsable'
        ]
      ],
      body: bodyRows,
      foot:
        entries.length > 0
          ? [
              [
                '',
                'TOTALES DEL PERIODO',
                `${entries.length} mov.`,
                '',
                '',
                `+${totalUnits} unid.`,
                '',
                '',
                formatPdfCurrency(totalValue),
                ''
              ]
            ]
          : undefined,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: 'middle'
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8.2
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 34 },
        2: { cellWidth: 21 },
        3: { fontStyle: 'bold', cellWidth: 24 },
        4: { cellWidth: 58 },
        5: { halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105], cellWidth: 22 },
        6: { halign: 'center', cellWidth: 26 },
        7: { halign: 'right', cellWidth: 22 },
        8: { halign: 'right', fontStyle: 'bold', cellWidth: 23 },
        9: { cellWidth: 'auto' }
      }
    });
  } else {
    const totalStockUnits = inStockParts.reduce((sum, p) => sum + Math.max(0, Number(p.stock || 0)), 0);
    const totalStockValue = inStockParts.reduce(
      (sum, p) => sum + Math.max(0, Number(p.stock || 0)) * Math.max(0, Number(p.price || 0)),
      0
    );

    const bodyRows =
      inStockParts.length > 0
        ? inStockParts.map((part, idx) => {
            const hasEntry = Boolean(part.lastStockAddedAt);
            const stockQty = Math.max(0, Number(part.stock || 0));
            const unitPrice = Math.max(0, Number(part.price || 0));
            const lineVal = stockQty * unitPrice;
            const dateStr = formatPdfDateTime(part.lastStockAddedAt || part.updatedAt || part.createdAt);
            const detailStr = hasEntry
              ? `Ult. ingreso: +${part.lastStockAddedQty || 0} ${sanitizePdfText(part.unit || 'pza')}`
              : 'Stock previo en almacén';

            return [
              String(idx + 1),
              dateStr,
              detailStr,
              sanitizePdfText(part.code),
              sanitizePdfText(part.name),
              sanitizePdfText(part.category || 'General'),
              `${stockQty} ${sanitizePdfText(part.unit || 'pza')}`,
              unitPrice > 0 ? formatPdfCurrency(unitPrice) : 'Sin precio',
              lineVal > 0 ? formatPdfCurrency(lineVal) : '-'
            ];
          })
        : [
            [
              '-',
              '-',
              '-',
              '-',
              'No hay piezas actualmente en stock mayor a 0.',
              '-',
              '-',
              '-',
              '-'
            ]
          ];

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 20 },
      head: [
        [
          '#',
          'Fecha y Hora de Ingreso',
          'Detalle de Registro',
          'Clave',
          'Pieza en Stock',
          'Categoría',
          'Stock Actual',
          'Precio Unit.',
          'Valor en Stock'
        ]
      ],
      body: bodyRows,
      foot:
        inStockParts.length > 0
          ? [
              [
                '',
                'TOTAL INVENTARIO EN STOCK',
                `${inStockParts.length} piezas`,
                '',
                '',
                '',
                `${totalStockUnits} unid.`,
                '',
                formatPdfCurrency(totalStockValue)
              ]
            ]
          : undefined,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: 'middle'
      },
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8.2
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { cellWidth: 36 },
        2: { cellWidth: 36 },
        3: { fontStyle: 'bold', cellWidth: 26 },
        4: { cellWidth: 66 },
        5: { cellWidth: 28 },
        6: { halign: 'center', fontStyle: 'bold', textColor: [5, 150, 105], cellWidth: 24 },
        7: { halign: 'right', cellWidth: 23 },
        8: { halign: 'right', fontStyle: 'bold', cellWidth: 25 }
      }
    });
  }

  // Signature block on final page if room allows (otherwise add new page)
  const lastTableEndY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || tableStartY + 20;
  let sigY = lastTableEndY + 18;
  if (sigY > pageHeight - 22) {
    doc.addPage();
    sigY = 30;
  }

  const sigLineWidth = 75;
  const leftSigX = marginX + 25;
  const rightSigX = pageWidth - marginX - 25 - sigLineWidth;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.3);
  doc.line(leftSigX, sigY, leftSigX + sigLineWidth, sigY);
  doc.line(rightSigX, sigY, rightSigX + sigLineWidth, sigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Responsable de Almacén / Ingreso', leftSigX + sigLineWidth / 2, sigY + 4.5, { align: 'center' });
  doc.text('Revisado por Administración', rightSigX + sigLineWidth / 2, sigY + 4.5, { align: 'center' });

  // Add consistent page footer with page numbers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Almacén de Piezas - Control de Ingresos y Stock  |  Emitido: ${generatedStr}`,
      marginX,
      pageHeight - 6.5
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - marginX, pageHeight - 6.5, { align: 'right' });
  }

  const filePrefix =
    mode === 'entries' ? 'Historial_Ingresos_Almacen' : 'Stock_Almacen_Fechas_Ingreso';
  doc.save(`${filePrefix}_${todayFileSlug}.pdf`);
}




