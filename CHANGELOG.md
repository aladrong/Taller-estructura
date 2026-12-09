# Registro de Cambios y Actualizaciones (Changelog)

Fecha de Registro: 9 de Septiembre, 2026

Este documento almacena y respalda todas las modificaciones, características nuevas y optimizaciones visuales y funcionales implementadas en la aplicación.

---

## 1. Módulo de Reportes Ejecutivos y Exportación Excel (.xlsx / .csv)
- **Generación de Archivo Excel Profesional Multilibro (4 Hojas Especializadas)**:
  - **Hoja 1: Resumen Ejecutivo**:
    - Indicadores KPI consolidados: total de órdenes, órdenes completadas, en proceso, pausadas, pendientes, tasa de cumplimiento SLA (%), tiempo promedio de atención y órdenes con insumos registrados.
  - **Hoja 2: Órdenes de Trabajo**:
    - Registro pormenorizado ordenado celda por celda: Número correlativo (`N°`), ID, Placa de vehículo, Estado operativo, Nivel de prioridad, Título de la tarea, Categoría, Técnico asignado, Fechas/horas de creación, inicio y finalización, Tiempo de proceso formateado (`hh:mm`) y numérico en minutos, Estatus SLA, diferencia de tiempo con respecto al plazo y notas de materiales/repuestos.
    - Activación de **AutoFiltros nativos** en todos los encabezados para permitir segmentaciones inmediatas en Microsoft Excel o Google Sheets.
  - **Hoja 3: Desempeño por Técnico**:
    - Matriz de productividad individual por cada mecánico: volumen de órdenes asignadas, completadas, en proceso, porcentaje de puntualidad SLA, tiempo promedio por orden y horas totales acumuladas.
  - **Hoja 4: Materiales y Repuestos**:
    - Detalle para control de costos, inventario y consumibles aplicados a cada placa de vehículo.

- **Motor de Ordenación de Reportes (Sort Engine)**:
  - Implementación del selector `Ordenar Reporte por` tanto en la visualización previa como en los reportes exportados:
    - 🚦 *Flujo de Estado Operativo*: En Proceso > Pendiente > Pausado > Completado.
    - 🕒 *Fecha de Creación*: Más recientes primero.
    - 📅 *Fecha de Creación*: Más antiguas primero.
    - 🚗 *Placa / Vehículo*: Orden alfabético (A - Z).
    - ⚠️ *Prioridad*: Urgente > Alta > Media > Baja.
    - ⏱️ *Cumplimiento SLA*: Órdenes fuera de plazo o con riesgo primero.
    - ⌛ *Tiempo Invertido*: Mayor a menor tiempo transcurrido en proceso.
    - 👨‍🔧 *Técnico Asignado*: Alfabético por nombre del mecánico responsable.

- **Interactividad en la Tabla del Modal de Reportes**:
  - Encabezados clicables con indicadores visuales de dirección (flechas ascendentes/descendentes).
  - Nueva columna con numeración secuencial (`N°`).
  - Resumen dinámico en el pie de página indicando la cantidad de registros filtrados y el criterio de ordenamiento activo.

---

## 2. Optimización de la Barra de Filtros y Métricas en la Pantalla TV (TV Dashboard)
- **Transformación a Fila Única Horizontal**:
  - Reestructuración de los 6 botones de filtro y métricas para que se muestren alineados en **una sola fila horizontal** (`grid-cols-6`).
  - Botones integrados:
    1. *Total / Total Tareas* (Púrpura)
    2. *🔥 Urgentes* (Rojo)
    3. *Pendientes* (Ámbar)
    4. *En Proceso* (Azul Cielo)
    5. *Fuera Plazo* (Rosa / Alerta)
    6. *Completadas* (Verde Esmeralda)
  - Diseño ultra-compacto (`h-6.5`), con espaciados optimizados, indicadores esféricos y badges numéricos proporcionales que no restan espacio al flujo de órdenes en pantalla grande.

---

## 3. Persistencia y Seguridad en Base de Datos
- **Sincronización en Tiempo Real**:
  - Compatibilidad total con Firebase Firestore y fallback local `data_db.json`.
  - Verificación y despliegue de reglas de seguridad en `firestore.rules`.
  - Integridad de datos en transiciones de estado, tiempos SLA y asignación de repuestos.

---

## 4. Limpieza y Optimización del Encabezado (TV Dashboard)
- **Eliminación del Botón de Ajuste de Formato (16:9 TV)**:
  - Se retiró el botón de selección de formato de pantalla del encabezado superior del modo TV para maximizar la limpieza visual, manteniéndose disponible la configuración dentro del menú de ajustes.

---

## 5. Actualización del 3 de Octubre, 2026

### A. Compactación y Orden en Reportes Excel (.xlsx)
- **Filas continuas y compactas**: Se eliminó el sobredimensionamiento dinámico de celdas (que calculaba hasta 500 pt por fila) y se estableció una altura estándar limpia de 20 pt por fila de datos.
- **Alineación y formateo en línea**: Alineación vertical centrada (`vertical: 'center'`) en todas las celdas y unificación de campos multilínea (piezas, bitácora y sesiones de pausa) con separadores ordenados (` | `) para que las filas queden una exactamente debajo de la otra sin espacios vacíos desproporcionados.
- **Depuración de acciones de reporte**: Se retiró el botón redundante de exportación CSV en la barra superior de reportes, dejando de forma destacada las opciones de descarga directa a Excel (.xlsx) e Imprimir/PDF.

### B. Optimización de Tarjetas de Técnicos en Modo Administrador
- **Ampliación de cuadrícula y tarjetas**: Se ajustó la rejilla a columnas más espaciosas (`lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4`) con mayor relleno (`p-3.5`) y separación (`gap-3.5`).
- **Fila completa para actividades activas**: El botón que muestra las tareas activas y terminadas hoy ahora ocupa su propia fila dedicada a lo ancho de la tarjeta.
- **Prevención de desbordamiento de la papelera**: La barra inferior separa el badge del PIN y los botones de acción (WhatsApp, Reordenar, Editar, Eliminar) con espaciado seguro, garantizando que el icono del basurero (`Trash2`) quede siempre 100% contenido dentro de los bordes del botón y de la tarjeta.

### C. Modal Emergente de Información Completa de Orden de Trabajo (`TaskDetailModal.tsx`)
- **Apertura por clic en la fila**: Al hacer clic en cualquier celda o parte libre de la fila de una orden de trabajo en la tabla de administración, se despliega una ventana emergente ejecutiva con toda la información de la orden.
- **Protección de acciones rápidas**: Los botones directos de acción (Editar, Eliminar, WhatsApp, selectores de estado y gestión de piezas) tienen detención de propagación para operar de forma independiente sin abrir involuntariamente el modal.
- **Desglose exhaustivo de información**:
  - *Encabezado*: Placa del vehículo con color según prioridad, ID único, estado operativo con distintivo en color, categoría y prioridad.
  - *Tarjetas de métricas*: Cronómetro de trabajo activo, tiempo en pausa acumulado, tiempo total de proceso y cumplimiento de SLA (A tiempo / Con retraso).
  - *Pestaña Detalles y Equipo*: Descripción completa del trabajo, bahía/ubicación, cronología de fechas (creación, inicio programado, inicio real, fecha límite y cierre) y lista de técnicos asignados con avatares, especialidad, teléfono y estatus individual de colaboración.
  - *Pestaña Piezas y Repuestos*: Tabla detallada de refacciones instaladas con clave de producto, nombre, cantidad, notas de instalación y quién la registró.
  - *Pestaña Registro de Pausas*: Historial de suspensiones temporales con horas de inicio, reanudación, duración y motivos reportados.
  - *Pestaña Bitácora de Notas*: Historial de comentarios y avances cronológicos con formulario integrado para que el administrador agregue nuevas notas directamente.
- **Accesibilidad y controles**: Cierre instantáneo mediante tecla **Escape (Esc)**, botón **X**, clic fuera del modal o botón inferior de cierre, además de enlaces directos a *Editar Orden*, *Gestionar Repuestos* y *WhatsApp*.


