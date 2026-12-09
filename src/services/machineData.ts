import { Machine, MachineMaintenance, MachineMaintenanceLog } from '../types';

/**
 * Catálogo Oficial de Maquinaria del Taller Automotriz y Centro de Diagnóstico
 * Solicitadas por el usuario:
 * 1. Grabador Láser (Fibra Óptica)
 * 2. Alineador de Luces
 * 3. Balanceadora
 * 4. Cargador de Baterías
 * 5. Limpiador Láser
 * 6. Dinamómetro
 * 7. Ensamblador de Llantas
 * 8. Grabador Láser (CO2)
 * 9. Lavadora Digital Ultrasónica
 * 10. Lavadora (de Piezas Mecánicas)
 */
export const DEFAULT_MACHINES: Machine[] = [
  {
    id: 'maq-gl-1',
    name: 'Grabador Láser Fibra Óptica',
    code: 'MAQ-GL-01',
    category: 'Grabado & Marcado Láser',
    location: 'Bahía de Marcado Láser',
    brand: 'Raycus / MaxPhotonics',
    model: 'Fiber Pro 50W Galvo',
    serialNumber: 'GLF-50W-9821',
    status: 'operativa',
    notes: 'Grabado y marcado de alta velocidad en metales, chasis, herramientas, placas VIN y componentes de motor.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-alu-1',
    name: 'Alineador de Luces',
    code: 'MAQ-ALU-01',
    category: 'Óptica & Diagnóstico de Faros',
    location: 'Bahía de Inspección y Luces',
    brand: 'Hella Gutmann',
    model: 'SEG V Digital CMOS',
    serialNumber: 'ALU-SEG-3312',
    status: 'operativa',
    notes: 'Regloscopio óptico digital con pantalla táctil para ajuste y calibración de faros Matrix LED, Xenón y halógenos.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-bal-1',
    name: 'Balanceadora',
    code: 'MAQ-BAL-01',
    category: 'Llantas & Balanceo Dinámico',
    location: 'Bahía de Neumáticos',
    brand: 'Corghi',
    model: 'EM 9280 CompactLine',
    serialNumber: 'BAL-CRG-8821',
    status: 'operativa',
    notes: 'Balanceadora dinámica digital de alta precisión para rines de acero y aluminio con ingreso automático de medidas.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-cgb-1',
    name: 'Cargador de Baterías',
    code: 'MAQ-CGB-01',
    category: 'Diagnóstico Eléctrico & Baterías',
    location: 'Área Eléctrica & Baterías',
    brand: 'GYS / Schumacher',
    model: 'GYSFLASH 100.12 HF Inverter',
    serialNumber: 'CGB-GYS-1109',
    status: 'operativa',
    notes: 'Estación de carga inteligente y soporte de voltaje estabilizado de 100A para diagnóstico y reprogramación de ECUs.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-lpl-1',
    name: 'Limpiador Láser',
    code: 'MAQ-LPL-01',
    category: 'Tratamiento Superficial & Láser',
    location: 'Área de Desengrase & Tratamiento',
    brand: 'LaserClean Pulse',
    model: 'LC-200W Pulse Handheld',
    serialNumber: 'LPL-200-5541',
    status: 'operativa',
    notes: 'Pistola de limpieza láser pulsada para desoxidación profunda, remoción de óxido, pintura y tizne sin contacto mecánico.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-dyn-1',
    name: 'Dinamómetro',
    code: 'MAQ-DYN-01',
    category: 'Pruebas de Potencia & Dinamometría',
    location: 'Cabina Insonorizada de Dinamómetro',
    brand: 'Dyno Dynamics / Mustang',
    model: 'MD-500 AWD Series',
    serialNumber: 'DYN-500-7762',
    status: 'operativa',
    notes: 'Banco de rodillos con freno de corrientes parásitas (Eddy Current), celda de carga de precisión y ventilador frontal.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-ens-1',
    name: 'Ensamblador de Llantas',
    code: 'MAQ-ENS-01',
    category: 'Llantas & Montaje',
    location: 'Bahía de Neumáticos',
    brand: 'Hunter Engineering',
    model: 'Auto34S Leverless',
    serialNumber: 'ENS-A34S-4420',
    status: 'operativa',
    notes: 'Desmontadora y ensambladora automática sin palanca (leverless) con brazo de asistencia neumático para rines de hasta 34".',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-gl-2',
    name: 'Grabador Láser CO2',
    code: 'MAQ-GL-02',
    category: 'Grabado & Marcado Láser',
    location: 'Bahía de Marcado Láser',
    brand: 'OmTech / Epilog',
    model: 'CO2 Pro 80W Tube & Chiller',
    serialNumber: 'GLC-80W-6631',
    status: 'operativa',
    notes: 'Grabado y corte de placas acrílicas, juntas de estanqueidad, gomas protectoras, madera y plásticos de taller.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-lvu-1',
    name: 'Lavadora Digital Ultrasónica',
    code: 'MAQ-LVU-01',
    category: 'Lavado & Ultrasonido',
    location: 'Laboratorio de Inyección & Lavado',
    brand: 'Kemet / Branson',
    model: 'SonicPro Digital 30L',
    serialNumber: 'LVU-SP30-2219',
    status: 'operativa',
    notes: 'Tina de ultrasonido de 30 litros con calentamiento digital a 80°C y transductores de 40 kHz para inyectores y válvulas.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  },
  {
    id: 'maq-lav-1',
    name: 'Lavadora',
    code: 'MAQ-LAV-01',
    category: 'Lavado & Limpieza Mecánica',
    location: 'Área de Desengrase & Limpieza',
    brand: 'Safety-Kleen / Bio-Circle',
    model: 'MaxiClean 150L Auto',
    serialNumber: 'LAV-MC150-3882',
    status: 'operativa',
    notes: 'Lavadora y desengrasadora industrial de piezas con bomba de recirculación de solvente biodegradable y cepillo de lavado.',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-01T08:00:00.000Z'
  }
];

/**
 * Programación Completa de Mantenimientos Preventivos
 * Dividida estrictamente en:
 * - Semanal (cada 7 días)
 * - Mensual (cada 30 días)
 * - Trimestral (cada 3 meses)
 * - Anual (cada 12 meses)
 * Asignados a los únicos técnicos autorizados: Kevin Guardado, Alejandra Rivera y Fernando Rosales.
 */
export const DEFAULT_MACHINE_MAINTENANCES: MachineMaintenance[] = [
  // =========================================================================
  // 1. GRABADOR LÁSER (FIBRA ÓPTICA) [MAQ-GL-01]
  // =========================================================================
  {
    id: 'maint-gl1-sem',
    machineId: 'maq-gl-1',
    machineName: 'Grabador Láser Fibra Óptica',
    machineCode: 'MAQ-GL-01',
    title: 'Limpieza de lente focal F-Theta y prueba de haz guía',
    description: 'Inspeccionar la lente F-Theta con papel óptico y alcohol isopropílico. Verificar alineación del puntero rojo guía.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-03',
    estimatedHours: 0.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'gl1-s1', text: 'Limpiar lente F-Theta con papel arroz y alcohol isopropílico al 99%', isDone: false },
      { id: 'gl1-s2', text: 'Soplar rejillas de ventilación de la fuente láser de fibra', isDone: false },
      { id: 'gl1-s3', text: 'Comprobar centrado del puntero rojo guía en el punto cero', isDone: false },
      { id: 'gl1-s4', text: 'Verificar funcionamiento del extractor de humos y filtro HEPA', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl1-men',
    machineId: 'maq-gl-1',
    machineName: 'Grabador Láser Fibra Óptica',
    machineCode: 'MAQ-GL-01',
    title: 'Calibración de altura focal y lubricación de columna Z',
    description: 'Calibrar la regla de altura focal con bloque patrón. Lubricar el husillo de la columna manual/eléctrica del eje Z.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-17',
    estimatedHours: 1,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'gl1-m1', text: 'Limpiar y engrasar ligeramente el tornillo sinfín de elevación del eje Z', isDone: false },
      { id: 'gl1-m2', text: 'Verificar perpendicularidad del cabezal galvométrico con escuadra de precisión', isDone: false },
      { id: 'gl1-m3', text: 'Ajustar tensión y conectores de señal DB25 / USB entre PC y tarjeta controladora', isDone: false },
      { id: 'gl1-m4', text: 'Realizar prueba de marcado en placa de prueba y medir ancho de trazo', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl1-tri',
    machineId: 'maq-gl-1',
    machineName: 'Grabador Láser Fibra Óptica',
    machineCode: 'MAQ-GL-01',
    title: 'Calibración galvométrica 9 puntos y chequeo térmico',
    description: 'Ejecutar calibración de distorsión almohadilla y barril en software EZCAD/LightBurn. Medir temperatura de la fuente láser.',
    frequency: 'trimestral',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-12-15',
    estimatedHours: 2,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'gl1-t1', text: 'Ajustar parámetros galvométricos (escala X/Y, distorsión barril y trapezoidal)', isDone: false },
      { id: 'gl1-t2', text: 'Comprobar puesta a tierra física del chasis (< 4 Ohms)', isDone: false },
      { id: 'gl1-t3', text: 'Sustituir prefiltro de carbón activado en el extractor de humos', isDone: false },
      { id: 'gl1-t4', text: 'Inspeccionar manguera blindada de fibra ante curvaturas pronunciadas', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl1-anu',
    machineId: 'maq-gl-1',
    machineName: 'Grabador Láser Fibra Óptica',
    machineCode: 'MAQ-GL-01',
    title: 'Mantenimiento anual certificado y medición de potencia óptica',
    description: 'Medición de salida real de watts con vatímetro láser térmico, revisión de fuentes conmutadas MeanWell e inspección total.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-02-15',
    estimatedHours: 4,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'gl1-a1', text: 'Medir potencia real de salida a 100% con sensor térmico certificado (50W ± 3%)', isDone: false },
      { id: 'gl1-a2', text: 'Apertura y aspiración interna de tarjetas electrónicas con cepillo antiestático', isDone: false },
      { id: 'gl1-a3', text: 'Comprobación de voltajes estables de 24V y 5V en fuente MeanWell', isDone: false },
      { id: 'gl1-a4', text: 'Prueba de tiempo de respuesta de botón de paro de emergencia y pedal de disparo', isDone: false },
      { id: 'gl1-a5', text: 'Inspección de recubrimiento antirreflejante de la lente F-Theta', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 2. ALINEADOR DE LUCES (REGLOSCOPIO DIGITAL) [MAQ-ALU-01]
  // =========================================================================
  {
    id: 'maint-alu-sem',
    machineId: 'maq-alu-1',
    machineName: 'Alineador de Luces',
    machineCode: 'MAQ-ALU-01',
    title: 'Limpieza de lente Fresnel frontal y verificación de nivel de burbuja',
    description: 'Retirar polvo del cristal/lente Fresnel óptico con microfibra antiestática. Comprobar nivelación en burbuja de aire.',
    frequency: 'semanal',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-04',
    estimatedHours: 0.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'alu-s1', text: 'Limpieza de la gran lente Fresnel frontal con limpiador antiestático óptico', isDone: false },
      { id: 'alu-s2', text: 'Verificar nivelación en la burbuja central del cabezal óptico', isDone: false },
      { id: 'alu-s3', text: 'Comprobar desplazamiento suave de ruedas en riel o piso sin atascos', isDone: false },
      { id: 'alu-s4', text: 'Limpieza de visor láser superior de alineación con el eje del vehículo', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-alu-men',
    machineId: 'maq-alu-1',
    machineName: 'Alineador de Luces',
    machineCode: 'MAQ-ALU-01',
    title: 'Lubricación de columna y chequeo de batería recargable',
    description: 'Lubricar guía deslizante vertical de la columna, revisar freno excéntrico y estado del pack de baterías.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-18',
    estimatedHours: 1,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'alu-m1', text: 'Limpiar y lubricar con aceite ligero la columna de elevación vertical', isDone: false },
      { id: 'alu-m2', text: 'Verificar fijación y apriete del freno de bloqueo de altura del cabezal', isDone: false },
      { id: 'alu-m3', text: 'Comprobar ciclo de carga y voltaje de la batería recargable interna', isDone: false },
      { id: 'alu-m4', text: 'Verificar respuesta táctil de la pantalla digital y retroiluminación', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-alu-tri',
    machineId: 'maq-alu-1',
    machineName: 'Alineador de Luces',
    machineCode: 'MAQ-ALU-01',
    title: 'Calibración de sensor luxómetro y láser de paralelismo',
    description: 'Comprobar precisión del luxómetro digital con lámpara patrón. Calibrar visor láser respecto a la bahía de pruebas.',
    frequency: 'trimestral',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-12-16',
    estimatedHours: 1.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'alu-t1', text: 'Calibrar paralelismo del láser visor con regla métrica de 3 metros', isDone: false },
      { id: 'alu-t2', text: 'Verificar lectura de intensidad lumínica (Kilo-Candelas / Lux a 25m)', isDone: false },
      { id: 'alu-t3', text: 'Reapretar pernos de la base rodante y rodamientos de la columna', isDone: false },
      { id: 'alu-t4', text: 'Actualizar base de datos de patrones de corte de luz (ECE / SAE / Matrix)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-alu-anu',
    machineId: 'maq-alu-1',
    machineName: 'Alineador de Luces',
    machineCode: 'MAQ-ALU-01',
    title: 'Certificación metrológica anual e inspección de cámara CMOS',
    description: 'Certificación y verificación con patrón óptico homologado, comprobación del clinómetro digital y sellos antipolvo.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-03-02',
    estimatedHours: 3,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'alu-a1', text: 'Verificar y certificar desviación de ángulo de inclinación (-0.5% a -4.0%)', isDone: false },
      { id: 'alu-a2', text: 'Limpieza interna de sensor de imagen CMOS con pera de aire seco', isDone: false },
      { id: 'alu-a3', text: 'Reemplazo de batería interna de respaldo CMOS / reloj RTC', isDone: false },
      { id: 'alu-a4', text: 'Emitir reporte de calibración anual del regloscopio para auditoría', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 3. BALANCEADORA [MAQ-BAL-01]
  // =========================================================================
  {
    id: 'maint-bal-sem',
    machineId: 'maq-bal-1',
    machineName: 'Balanceadora',
    machineCode: 'MAQ-BAL-01',
    title: 'Limpieza del eje roscado principal, tuerca rápida y conos de centrado',
    description: 'Retirar grasa vieja, tierra y virutas del eje de 40mm. Limpiar conos adaptadores y campanas de presión.',
    frequency: 'semanal',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-03',
    estimatedHours: 0.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'bal-s1', text: 'Limpiar con cepillo de cerdas de bronce los hilos del eje roscado de 40mm', isDone: false },
      { id: 'bal-s2', text: 'Aplicar película muy delgada de lubricante seco de teflón en la rosca', isDone: false },
      { id: 'bal-s3', text: 'Inspeccionar mordazas de liberación rápida de la tuerca de mariposa', isDone: false },
      { id: 'bal-s4', text: 'Revisar que los 4 conos de centrado no presenten muescas o deformaciones', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-bal-men',
    machineId: 'maq-bal-1',
    machineName: 'Balanceadora',
    machineCode: 'MAQ-BAL-01',
    title: 'Calibración de usuario con peso patrón de 100g y revisión de capota',
    description: 'Ejecutar procedimiento de calibración Cero y calibración con pesa de 100g. Verificar switch de seguridad de la capota.',
    frequency: 'mensual',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-19',
    estimatedHours: 1,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'bal-m1', text: 'Ejecutar menú de auto-calibración de usuario con el contrapeso patrón de 100g', isDone: false },
      { id: 'bal-m2', text: 'Comprobar micro-interruptor de la capota protectora (paro automático al levantar)', isDone: false },
      { id: 'bal-m3', text: 'Verificar funcionamiento del pedal de freno mecánico del eje', isDone: false },
      { id: 'bal-m4', text: 'Calibrar regla/sonar de ingreso de distancia y ancho de rin', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-bal-tri',
    machineId: 'maq-bal-1',
    machineName: 'Balanceadora',
    machineCode: 'MAQ-BAL-01',
    title: 'Inspección de banda de transmisión y sensores piezoeléctricos',
    description: 'Retirar cubierta lateral, inspeccionar tensión de banda Poly-V, limpiar captadores piezoeléctricos de vibración.',
    frequency: 'trimestral',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-12-17',
    estimatedHours: 1.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'bal-t1', text: 'Revisar tensión y estado de la correa estriada del motor al eje principal', isDone: false },
      { id: 'bal-t2', text: 'Soplar polvo de caucho acumulado en el interior de la carcasa', isDone: false },
      { id: 'bal-t3', text: 'Comprobar conexiones y apriete de sensores piezoeléctricos de carga', isDone: false },
      { id: 'bal-t4', text: 'Verificar estabilidad de anclaje de la máquina al piso de concreto', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-bal-anu',
    machineId: 'maq-bal-1',
    machineName: 'Balanceadora',
    machineCode: 'MAQ-BAL-01',
    title: 'Overhaul del conjunto motriz y calibración estática/dinámica certificada',
    description: 'Engrase de rodamientos del eje motriz, verificación de descentramiento con comparador de carátula y calibración de fábrica.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-02-25',
    estimatedHours: 3.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'bal-a1', text: 'Medir excentricidad y cabeceo del eje motriz con reloj comparador (< 0.02 mm)', isDone: false },
      { id: 'bal-a2', text: 'Engrase de rodamientos blindados del árbol principal con grasa sintética', isDone: false },
      { id: 'bal-a3', text: 'Prueba de balanceo estático vs dinámico en rueda patrón de control', isDone: false },
      { id: 'bal-a4', text: 'Sustitución preventiva de banda de transmisión Poly-V', isDone: false },
      { id: 'bal-a5', text: 'Inspección de capacitor de arranque y consumo eléctrico del motor en vacío', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 4. CARGADOR DE BATERÍAS [MAQ-CGB-01]
  // =========================================================================
  {
    id: 'maint-cgb-sem',
    machineId: 'maq-cgb-1',
    machineName: 'Cargador de Baterías',
    machineCode: 'MAQ-CGB-01',
    title: 'Inspección de pinzas de cobre, cables y rejillas de disipación',
    description: 'Verificar mordaza de bronce sin corrosión ácida, cables sin cortes y soplado exterior de rejillas de ventilación.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-05',
    estimatedHours: 0.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'cgb-s1', text: 'Limpiar dientes de pinzas caimán de cobre con cepillo de alambre y neutralizador', isDone: false },
      { id: 'cgb-s2', text: 'Comprobar aislamiento de fundas de goma de cables positivo y negativo', isDone: false },
      { id: 'cgb-s3', text: 'Verificar que las tomas de aire del ventilador estén libres de polvo y pelusa', isDone: false },
      { id: 'cgb-s4', text: 'Probar encendido y lectura de voltaje en display con multímetro de referencia', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-cgb-men',
    machineId: 'maq-cgb-1',
    machineName: 'Cargador de Baterías',
    machineCode: 'MAQ-CGB-01',
    title: 'Comprobación de ventilador termorregulado y modo soporte ECU',
    description: 'Comprobar activación del ventilador forzado bajo carga, verificar estabilidad de 13.8V y 14.4V en modo diagnóstico.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-20',
    estimatedHours: 1,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'cgb-m1', text: 'Verificar giro libre y silencioso del ventilador extractor de calor', isDone: false },
      { id: 'cgb-m2', text: 'Comprobar modo Diagnóstico / Showroom: tensión fija de 13.5V sin caídas', isDone: false },
      { id: 'cgb-m3', text: 'Inspeccionar terminales de conexión interna Anderson de alta corriente', isDone: false },
      { id: 'cgb-m4', text: 'Probar protección de polaridad invertida (alarma audible y bloqueo de salida)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-cgb-tri',
    machineId: 'maq-cgb-1',
    machineName: 'Cargador de Baterías',
    machineCode: 'MAQ-CGB-01',
    title: 'Calibración de amperímetro/voltímetro y prueba de curva IUoU',
    description: 'Verificar algoritmo de carga de 8 etapas (Desulfatación, Bulk, Absorción, Flotación) con pinza amperimétrica True RMS.',
    frequency: 'trimestral',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-12-18',
    estimatedHours: 1.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'cgb-t1', text: 'Contrastar lectura de amperaje digital contra pinza amperimétrica calibrada', isDone: false },
      { id: 'cgb-t2', text: 'Inspeccionar cable de alimentación de 110V/220V y clavija industrial de tierra', isDone: false },
      { id: 'cgb-t3', text: 'Verificar función de desulfatación por pulsos de alta frecuencia', isDone: false },
      { id: 'cgb-t4', text: 'Comprobar continuidad del sensor de compensación térmica de pinzas', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-cgb-anu',
    machineId: 'maq-cgb-1',
    machineName: 'Cargador de Baterías',
    machineCode: 'MAQ-CGB-01',
    title: 'Apertura interna, desenergización, soplado dieléctrico y aislamiento',
    description: 'Desarme de carcasa, limpieza interna de módulos IGBT con limpiador dieléctrico, reapriete de bornes y prueba de rigidez.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-03-10',
    estimatedHours: 2.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'cgb-a1', text: 'Apertura de equipo y soplado con nitrógeno seco / aire libre de humedad', isDone: false },
      { id: 'cgb-a2', text: 'Inspeccionar estado visual de condensadores electrolíticos de alta capacidad', isDone: false },
      { id: 'cgb-a3', text: 'Reapriete de todas las conexiones atornilladas de alta corriente en barras de cobre', isDone: false },
      { id: 'cgb-a4', text: 'Prueba de resistencia de aislamiento con megóhmetro a 500V (> 5 MegaOhms)', isDone: false },
      { id: 'cgb-a5', text: 'Sustitución de juego de pinzas caimán si presentan fatiga en el resorte', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 5. LIMPIADOR LÁSER [MAQ-LPL-01]
  // =========================================================================
  {
    id: 'maint-lpl-sem',
    machineId: 'maq-lpl-1',
    machineName: 'Limpiador Láser',
    machineCode: 'MAQ-LPL-01',
    title: 'Inspección de cristal protector del cabezal y nivel de agua de chiller',
    description: 'Revisar cristal protector sacrificable de la pistola láser manual. Verificar nivel de agua desionizada en el chiller.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-06',
    estimatedHours: 0.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'lpl-s1', text: 'Extraer y revisar cristal protector del cabezal; limpiar o sustituir si hay salpicaduras', isDone: false },
      { id: 'lpl-s2', text: 'Verificar nivel de agua desionizada en el visor del chiller integrado', isDone: false },
      { id: 'lpl-s3', text: 'Comprobar flujo continuo de gas de asistencia (aire comprimido seco / nitrógeno)', isDone: false },
      { id: 'lpl-s4', text: 'Inspeccionar sensor de contacto de seguridad y doble gatillo de la pistola', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lpl-men',
    machineId: 'maq-lpl-1',
    machineName: 'Limpiador Láser',
    machineCode: 'MAQ-LPL-01',
    title: 'Limpieza de filtros de aire del chiller y cable umbilical',
    description: 'Limpiar filtros de polvo de la unidad de enfriamiento. Inspeccionar manguera umbilical y fibra óptica.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-21',
    estimatedHours: 1,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'lpl-m1', text: 'Lavar y secar esponjas y filtros de aspiración de aire del condensador del chiller', isDone: false },
      { id: 'lpl-m2', text: 'Revisar todo el recorrido del cable umbilical de fibra ante aplastamientos', isDone: false },
      { id: 'lpl-m3', text: 'Verificar temperatura de funcionamiento en el termostato digital (22°C ± 1°C)', isDone: false },
      { id: 'lpl-m4', text: 'Limpiar toberas de soplado de cobre de la pistola láser', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lpl-tri',
    machineId: 'maq-lpl-1',
    machineName: 'Limpiador Láser',
    machineCode: 'MAQ-LPL-01',
    title: 'Reemplazo de cartuchos de filtro de agua y calibración de motor oscilador',
    description: 'Sustituir filtro de partículas de resina y algodón del chiller. Calibrar motor de barrido oscilatorio del haz (wobble).',
    frequency: 'trimestral',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-12-21',
    estimatedHours: 2,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'lpl-t1', text: 'Reemplazar cartucho de filtro de agua bobinado de 5 micras del chiller', isDone: false },
      { id: 'lpl-t2', text: 'Medir conductividad eléctrica del agua desionizada (< 15 µS/cm)', isDone: false },
      { id: 'lpl-t3', text: 'Comprobar frecuencia y amplitud del motor de barrido oscilante en el cabezal', isDone: false },
      { id: 'lpl-t4', text: 'Verificar corte automático por baja presión de refrigerante', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lpl-anu',
    machineId: 'maq-lpl-1',
    machineName: 'Limpiador Láser',
    machineCode: 'MAQ-LPL-01',
    title: 'Overhaul de fuente láser de 200W, recambio total de refrigerante y colimador',
    description: 'Vaciado total y enjuague del circuito de agua, inspección de lentes colimadoras y sellos estancos de la pistola.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-03-20',
    estimatedHours: 4,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'lpl-a1', text: 'Drenar circuito completo y rellenar con agua pura desionizada y aditivo anticongelante', isDone: false },
      { id: 'lpl-a2', text: 'Inspeccionar lente colimadora interior en cabina libre de partículas', isDone: false },
      { id: 'lpl-a3', text: 'Medir potencia real de salida pulsada a máxima energía con sensor homologado', isDone: false },
      { id: 'lpl-a4', text: 'Verificar sellos de goma O-ring de estanqueidad antipolvo del cabezal', isDone: false },
      { id: 'lpl-a5', text: 'Prueba de enclavamiento de seguridad Clase 4 (llave, paro de emergencia, interlock)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 6. DINAMÓMETRO [MAQ-DYN-01]
  // =========================================================================
  {
    id: 'maint-dyn-sem',
    machineId: 'maq-dyn-1',
    machineName: 'Dinamómetro',
    machineCode: 'MAQ-DYN-01',
    title: 'Inspección de rodillos, traba neumática y limpieza de foso',
    description: 'Verificar textura estriada (knurling) de los rodillos, probar traba neumática de entrada/salida y aspirar foso.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-04',
    estimatedHours: 0.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'dyn-s1', text: 'Aspirar polvo de caucho, piedras y virutas del fondo del foso del banco', isDone: false },
      { id: 'dyn-s2', text: 'Verificar que los rodillos moleteados no tengan restos de hilos de llanta o clavos', isDone: false },
      { id: 'dyn-s3', text: 'Comprobar accionamiento de la traba neumática de rodillos y rampa elevadora', isDone: false },
      { id: 'dyn-s4', text: 'Inspeccionar visualmente las correas de amarre de alta resistencia (eslingas de 5T)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-dyn-men',
    machineId: 'maq-dyn-1',
    machineName: 'Dinamómetro',
    machineCode: 'MAQ-DYN-01',
    title: 'Lubricación de chumaceras de rodillos y sensor óptico de RPM',
    description: 'Engrasar rodamientos de los rodillos principales con grasa sintética para alta temperatura y limpiar captador de RPM.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-22',
    estimatedHours: 1.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'dyn-m1', text: 'Engrasar graseras de las 4 chumaceras de rodillos con grasa NLGI 2 para alta velocidad', isDone: false },
      { id: 'dyn-m2', text: 'Limpiar sensor inductivo/óptico de RPM y disco codificador dentado', isDone: false },
      { id: 'dyn-m3', text: 'Verificar tensión y alineación de la correa síncrona entre rodillos delanteros y traseros', isDone: false },
      { id: 'dyn-m4', text: 'Comprobar funcionamiento del ventilador frontal centrífugo de enfriamiento de radiador', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-dyn-tri',
    machineId: 'maq-dyn-1',
    machineName: 'Dinamómetro',
    machineCode: 'MAQ-DYN-01',
    title: 'Calibración estática de celda de carga y freno Eddy Current',
    description: 'Calibración de la celda de carga con brazo medidor y pesas certificadas. Limpieza del entrehierro del freno electromagnético.',
    frequency: 'trimestral',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2026-12-22',
    estimatedHours: 2.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'dyn-t1', text: 'Montar brazo de calibración certificado y colocar pesas patrón de 25 kg y 50 kg', isDone: false },
      { id: 'dyn-t2', text: 'Verificar lectura de par (Torque en Nm / lb-pie) con error menor al 0.5%', isDone: false },
      { id: 'dyn-t3', text: 'Soplar y retirar residuos de óxido en el estator y rotor del freno Eddy Current', isDone: false },
      { id: 'dyn-t4', text: 'Comprobar termopares de temperatura de rodillos y de freno electromagnético', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-dyn-anu',
    machineId: 'maq-dyn-1',
    machineName: 'Dinamómetro',
    machineCode: 'MAQ-DYN-01',
    title: 'Inspección estructural, balanceo dinámico de rodillos y anclajes',
    description: 'Reapriete de taquetes de anclaje expansivo con torquímetro, medición de vibración de rodillos a 200 km/h y software.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-04-05',
    estimatedHours: 5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'dyn-a1', text: 'Torquear pernos de anclaje de la bancada del dinamómetro al piso (140 Nm)', isDone: false },
      { id: 'dyn-a2', text: 'Prueba de giro libre en vacío hasta 250 km/h midiendo vibraciones residuales', isDone: false },
      { id: 'dyn-a3', text: 'Sustitución de rodamientos de apoyo si se detecta ruido o juego axial', isDone: false },
      { id: 'dyn-a4', text: 'Actualización y copia de seguridad del software de adquisición y banco de potencia', isDone: false },
      { id: 'dyn-a5', text: 'Certificación de eslingas de amarre y puntos de anclaje de piso para vehículos', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 7. ENSAMBLADOR DE LLANTAS [MAQ-ENS-01]
  // =========================================================================
  {
    id: 'maint-ens-sem',
    machineId: 'maq-ens-1',
    machineName: 'Ensamblador de Llantas',
    machineCode: 'MAQ-ENS-01',
    title: 'Purga de unidad FRL, lubricación neumática y mordazas de plato',
    description: 'Drenar agua del filtro regulador neumático, rellenar aceite ISO VG 32 y revisar mordazas plásticas protectoras.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-05',
    estimatedHours: 0.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'ens-s1', text: 'Drenar condensados de agua en la copa del filtro regulador neumático', isDone: false },
      { id: 'ens-s2', text: 'Verificar nivel de aceite lubricante neumático en el dosificador de gota', isDone: false },
      { id: 'ens-s3', text: 'Limpiar y revisar los protectores de plástico de las mordazas del plato giratorio', isDone: false },
      { id: 'ens-s4', text: 'Comprobar estado del protector de teflón del cabezal de uña de montaje', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-ens-men',
    machineId: 'maq-ens-1',
    machineName: 'Ensamblador de Llantas',
    machineCode: 'MAQ-ENS-01',
    title: 'Ajuste de holgura en brazo oscilante y lubricación del destalonador',
    description: 'Ajustar pernos de holgura de la columna hexagonal, lubricar articulaciones del brazo destalonador y pedales.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-23',
    estimatedHours: 1,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'ens-m1', text: 'Ajustar holgura del brazo hexagonal para evitar flexión al montar llantas Run-Flat', isDone: false },
      { id: 'ens-m2', text: 'Engrasar perno pivote del brazo del cilindro destalonador lateral', isDone: false },
      { id: 'ens-m3', text: 'Limpiar y lubricar varillaje de los 4 pedales de control neumático', isDone: false },
      { id: 'ens-m4', text: 'Comprobar manómetro de inflado rápido de neumáticos (máx. 50 PSI)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-ens-tri',
    machineId: 'maq-ens-1',
    machineName: 'Ensamblador de Llantas',
    machineCode: 'MAQ-ENS-01',
    title: 'Revisión de sellos del cilindro destalonador y banda de motorreductor',
    description: 'Inspeccionar fuerza y estanqueidad del pistón destalonador neumático y revisar tensión de banda del motor.',
    frequency: 'trimestral',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-12-23',
    estimatedHours: 1.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'ens-t1', text: 'Comprobar estanqueidad de empaques del cilindro destalonador (sin fugas de aire)', isDone: false },
      { id: 'ens-t2', text: 'Revisar tensión de la correa trapezoidal del motorreductor de giro del plato', isDone: false },
      { id: 'ens-t3', text: 'Inspeccionar mangueras neumáticas interiores dentro de la columna', isDone: false },
      { id: 'ens-t4', text: 'Verificar funcionamiento de los rodillos auxiliares del brazo neumático de ayuda', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-ens-anu',
    machineId: 'maq-ens-1',
    machineName: 'Ensamblador de Llantas',
    machineCode: 'MAQ-ENS-01',
    title: 'Cambio de aceite de caja reductora y recambio de kit de protectores',
    description: 'Reemplazo de lubricante para engranes de la caja de giro del plato, cambio de sellos de válvulas y protectores.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-04-12',
    estimatedHours: 3,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'ens-a1', text: 'Drenar y rellenar aceite SAE 90 para engranes de la caja reductora del plato', isDone: false },
      { id: 'ens-a2', text: 'Sustituir kit completo de válvulas neumáticas de pedal si presentan fugas lentas', isDone: false },
      { id: 'ens-a3', text: 'Reemplazar juego completo de plásticos de protección de uña de montaje y mordazas', isDone: false },
      { id: 'ens-a4', text: 'Inspeccionar desgaste de los engranes cónicos y cremalleras de apertura del plato', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 8. GRABADOR LÁSER CO2 [MAQ-GL-02]
  // =========================================================================
  {
    id: 'maint-gl2-sem',
    machineId: 'maq-gl-2',
    machineName: 'Grabador Láser CO2',
    machineCode: 'MAQ-GL-02',
    title: 'Limpieza de espejos ópticos 1, 2 y 3, lente focal y circulación de agua',
    description: 'Limpiar con algodón óptico los 3 espejos de reflexión de oro/molibdeno y verificar flujo de agua en tubo de vidrio CO2.',
    frequency: 'semanal',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-06',
    estimatedHours: 0.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'gl2-s1', text: 'Limpieza de superficie del espejo 1 (salida de tubo) con papel óptico y alcohol', isDone: false },
      { id: 'gl2-s2', text: 'Limpieza del espejo 2 (puente Y) y espejo 3 (cabezal X)', isDone: false },
      { id: 'gl2-s3', text: 'Limpieza cuidadosa de la lente de enfoque focal ZnSe (Selenuro de Zinc)', isDone: false },
      { id: 'gl2-s4', text: 'Verificar circulación continua de agua en el tubo láser CO2 sin burbujas de aire', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl2-men',
    machineId: 'maq-gl-2',
    machineName: 'Grabador Láser CO2',
    machineCode: 'MAQ-GL-02',
    title: 'Alineación de trayectoria óptica de espejos y lubricación de rieles X/Y',
    description: 'Verificar impacto centrado del haz de 10.6 micras con cinta adhesiva de papel en las 4 esquinas de la mesa de trabajo.',
    frequency: 'mensual',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-24',
    estimatedHours: 1.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'gl2-m1', text: 'Prueba de disparo por pulsos en cinta para verificar alineación a 4 esquinas', isDone: false },
      { id: 'gl2-m2', text: 'Limpiar guías lineales prismáticas de acero en ejes X e Y con paño sin pelusa', isDone: false },
      { id: 'gl2-m3', text: 'Aplicar 3 gotas de aceite fino para máquinas en los carros deslizantes X/Y', isDone: false },
      { id: 'gl2-m4', text: 'Verificar interruptor sensor de flujo de agua (Water Protection Sensor)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl2-tri',
    machineId: 'maq-gl-2',
    machineName: 'Grabador Láser CO2',
    machineCode: 'MAQ-GL-02',
    title: 'Limpieza de mesa de panal de abeja, extractor y tensión de bandas dentadas',
    description: 'Desengrasar mesa honeycomb para evitar inflamación, limpiar aspas del extractor centrífugo y tensar correas GT2.',
    frequency: 'trimestral',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-12-24',
    estimatedHours: 2,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'gl2-t1', text: 'Retirar mesa de panal de abeja y desengrasar residuos de resinas y acrílico quemado', isDone: false },
      { id: 'gl2-t2', text: 'Desmontar y limpiar aspas de la turbina extractora de humo exterior', isDone: false },
      { id: 'gl2-t3', text: 'Comprobar tensión de las correas dentadas de paso GT2 en ejes X y ambos motores Y', isDone: false },
      { id: 'gl2-t4', text: 'Inspeccionar cableado de alta tensión (ánodo de 25,000V) del tubo láser CO2', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-gl2-anu',
    machineId: 'maq-gl-2',
    machineName: 'Grabador Láser CO2',
    machineCode: 'MAQ-GL-02',
    title: 'Medición de corriente de excitación (mA), recambio de refrigerante y sellos',
    description: 'Verificar emisión de miliamperios en cátodo, sustitución completa de agua destilada con algicida e inspección de fuente.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-04-20',
    estimatedHours: 3.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'gl2-a1', text: 'Medir corriente máxima de disparo con miliamperímetro analógico (máx. 28 mA para 80W)', isDone: false },
      { id: 'gl2-a2', text: 'Drenar chiller CW-5000/5200 y recargar 6 litros de agua destilada pura con biocida', isDone: false },
      { id: 'gl2-a3', text: 'Sustituir lente focal ZnSe si presenta micro-picaduras o pérdida de capa antirreflejo', isDone: false },
      { id: 'gl2-a4', text: 'Prueba de sensores magnéticos de paro inmediato al abrir la cubierta protectora', isDone: false },
      { id: 'gl2-a5', text: 'Verificar calibración de ángulo ortogonal entre eje X y eje Y (prueba de corte 90°)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 9. LAVADORA DIGITAL ULTRASÓNICA [MAQ-LVU-01]
  // =========================================================================
  {
    id: 'maint-lvu-sem',
    machineId: 'maq-lvu-1',
    machineName: 'Lavadora Digital Ultrasónica',
    machineCode: 'MAQ-LVU-01',
    title: 'Drenaje de sedimentos metálicos de fondo y limpieza de cuba',
    description: 'Vaciar solución detergente turbia, enjuagar residuos sólidos en el fondo de la tina de acero inoxidable y canastilla.',
    frequency: 'semanal',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-03',
    estimatedHours: 0.5,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'lvu-s1', text: 'Drenar el tanque usando la válvula de desagüe de bola de 1/2 pulgada', isDone: false },
      { id: 'lvu-s2', text: 'Limpiar con esponja no abrasiva el fondo de la tina (evitar acumulación de rebabas)', isDone: false },
      { id: 'lvu-s3', text: 'Inspeccionar canasta de malla de acero inoxidable porta-piezas', isDone: false },
      { id: 'lvu-s4', text: 'Preparar nueva solución con detergente especial desengrasante para ultrasonido', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lvu-men',
    machineId: 'maq-lvu-1',
    machineName: 'Lavadora Digital Ultrasónica',
    machineCode: 'MAQ-LVU-01',
    title: 'Prueba de cavitación con lámina de aluminio (Foil Test) y termostato',
    description: 'Sumergir papel aluminio durante 30 segundos para evaluar erosión uniforme de transductores. Verificar temperatura.',
    frequency: 'mensual',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-25',
    estimatedHours: 1,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'lvu-m1', text: 'Realizar Foil Test con lámina de papel aluminio para verificar cavitación en toda la tina', isDone: false },
      { id: 'lvu-m2', text: 'Comparar temperatura mostrada en pantalla digital con termómetro de inmersión externo', isDone: false },
      { id: 'lvu-m3', text: 'Probar función de temporizador (timer de 1 a 99 minutos) y modo degas', isDone: false },
      { id: 'lvu-m4', text: 'Inspeccionar cable de potencia y enchufe para prevenir falso contacto por humedad', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lvu-tri',
    machineId: 'maq-lvu-1',
    machineName: 'Lavadora Digital Ultrasónica',
    machineCode: 'MAQ-LVU-01',
    title: 'Desincrustación química de cal, revisión de transductores y sellos',
    description: 'Descalcificar paredes y resistencias con solución ácida suave. Comprobar fijación de transductores piezoeléctricos.',
    frequency: 'trimestral',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-12-28',
    estimatedHours: 1.5,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'lvu-t1', text: 'Tratamiento desincrustante para remover sarro de las paredes y resistencias térmicas', isDone: false },
      { id: 'lvu-t2', text: 'Inspeccionar que no existan filtraciones en el empaque de la válvula de desagüe', isDone: false },
      { id: 'lvu-t3', text: 'Comprobar funcionamiento de las asas de transporte y tapa aislante acústica', isDone: false },
      { id: 'lvu-t4', text: 'Verificar que la frecuencia de barrido oscile correctamente entre 38 y 42 kHz', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lvu-anu',
    machineId: 'maq-lvu-1',
    machineName: 'Lavadora Digital Ultrasónica',
    machineCode: 'MAQ-LVU-01',
    title: 'Apertura de chasis, revisión de generador ultrasónico y prueba eléctrica',
    description: 'Inspección de módulos generadores de RF interiores, condensadores de alta tensión y prueba de rigidez dieléctrica.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-04-28',
    estimatedHours: 3,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'lvu-a1', text: 'Apertura de la cubierta inferior y soplado de las tarjetas osciladoras de potencia', isDone: false },
      { id: 'lvu-a2', text: 'Verificar adhesión epóxica de los transductores pegados al fondo exterior de la tina', isDone: false },
      { id: 'lvu-a3', text: 'Comprobar resistencia de aislamiento entre chasis metálico y bornes de calentador (> 10 MΩ)', isDone: false },
      { id: 'lvu-a4', text: 'Renovación de sellos de silicona RTV para prevenir ingreso de humedad al circuito', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },

  // =========================================================================
  // 10. LAVADORA (DE PIEZAS MECÁNICAS) [MAQ-LAV-01]
  // =========================================================================
  {
    id: 'maint-lav-sem',
    machineId: 'maq-lav-1',
    machineName: 'Lavadora',
    machineCode: 'MAQ-LAV-01',
    title: 'Limpieza de filtro de malla de succión, decantador de lodos y cepillo',
    description: 'Retirar virutas de la canasta coladora de succión de solvente, limpiar cepillo de lavado y nivel de fluido.',
    frequency: 'semanal',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-11-04',
    estimatedHours: 0.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'lav-s1', text: 'Extraer y lavar con brocha el filtro de malla de la succión de la electrobomba', isDone: false },
      { id: 'lav-s2', text: 'Retirar lodos pesados asentados en la bandeja superior de trabajo', isDone: false },
      { id: 'lav-s3', text: 'Verificar flujo continuo de solvente a través del cepillo de lavado manual', isDone: false },
      { id: 'lav-s4', text: 'Comprobar nivel de solvente desengrasante en el depósito inferior (mín. 60%)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lav-men',
    machineId: 'maq-lav-1',
    machineName: 'Lavadora',
    machineCode: 'MAQ-LAV-01',
    title: 'Inspección de bomba de solvente, mangueras y fusible térmico de tapa',
    description: 'Comprobar presión de la bomba centrífuga, ausencia de fugas en mangueras flexibles y enlace fusible contra fuego.',
    frequency: 'mensual',
    priority: 'alta',
    status: 'programado',
    scheduledDate: '2026-11-26',
    estimatedHours: 1,
    assignedTechId: 'tech-2',
    assignedTechName: 'Alejandra Rivera',
    checklist: [
      { id: 'lav-m1', text: 'Verificar funcionamiento y presión del chorro de la bomba eléctrica sumergible', isDone: false },
      { id: 'lav-m2', text: 'Inspeccionar manguera flexible metálica de posicionamiento (que sostenga su posición)', isDone: false },
      { id: 'lav-m3', text: 'Comprobar el mecanismo de cierre por fusible térmico de seguridad de la tapa (anti-incendio)', isDone: false },
      { id: 'lav-m4', text: 'Revisar cable de tierra antiestática para evitar chispas por fricción', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lav-tri',
    machineId: 'maq-lav-1',
    machineName: 'Lavadora',
    machineCode: 'MAQ-LAV-01',
    title: 'Drenaje, filtración o recambio de solvente desengrasante y fondo',
    description: 'Drenar el tanque de 150L, retirar sedimentos del fondo, filtrar o renovar desengrasante ecológico y limpiar tuberías.',
    frequency: 'trimestral',
    priority: 'media',
    status: 'programado',
    scheduledDate: '2026-12-29',
    estimatedHours: 2,
    assignedTechId: 'tech-6374',
    assignedTechName: 'Fernando Rosales',
    checklist: [
      { id: 'lav-t1', text: 'Drenar fluido desengrasante usado y limpiar el fondo del estanque de lodos acumulados', isDone: false },
      { id: 'lav-t2', text: 'Recargar con desengrasante industrial biodegradable de base acuosa / solvente seguro', isDone: false },
      { id: 'lav-t3', text: 'Desmontar y sopletear boquillas y tuberías de circulación de la electrobomba', isDone: false },
      { id: 'lav-t4', text: 'Inspeccionar estado de la rejilla de soporte de piezas pesadas (máx. 150 kg)', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  },
  {
    id: 'maint-lav-anu',
    machineId: 'maq-lav-1',
    machineName: 'Lavadora',
    machineCode: 'MAQ-LAV-01',
    title: 'Mantenimiento integral de electrobomba, sellos y cubeto antiderrame',
    description: 'Desarmar bomba sumergible, cambio de rodetes o sellos mecánicos, verificación del cubeto de retención y pintura.',
    frequency: 'anual',
    priority: 'urgente',
    status: 'programado',
    scheduledDate: '2027-05-02',
    estimatedHours: 3.5,
    assignedTechId: 'tech-1',
    assignedTechName: 'Kevin Guardado',
    checklist: [
      { id: 'lav-a1', text: 'Desmontar electrobomba de solvente, revisar bobinado y sello mecánico del eje', isDone: false },
      { id: 'lav-a2', text: 'Sustituir cepillo de lavado con manguera de alimentación de líquido', isDone: false },
      { id: 'lav-a3', text: 'Revisar estanqueidad y ausencia de corrosión en el cubeto de retención de derrames', isDone: false },
      { id: 'lav-a4', text: 'Inspeccionar bisagras y amortiguador a gas de apertura suave de la tapa superior', isDone: false },
      { id: 'lav-a5', text: 'Medir continuidad eléctrica de puesta a tierra y estado del interruptor blindado IP65', isDone: false }
    ],
    createdAt: '2026-10-30T08:00:00.000Z',
    updatedAt: '2026-10-30T08:00:00.000Z'
  }
];

export const DEFAULT_MAINTENANCE_LOGS: MachineMaintenanceLog[] = [];
