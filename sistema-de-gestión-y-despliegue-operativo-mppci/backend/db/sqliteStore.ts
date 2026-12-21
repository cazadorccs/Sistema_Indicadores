import crypto from 'node:crypto';
import { db, withTransaction, backfillLegacyEnteAssignments } from './database';
import { AuditService } from '../services/auditService';
import { EnteRoleService, EnteRole } from '../services/enteRoleService';
import { ImpactAlertIncident } from '../../src/types/alertsImpactTypes';
import { INITIAL_USERS, MODULE_LABELS_MAP } from '../../src/data/usersData';
import { PasswordCryptoService } from '../services/passwordService';
import { SERVER_SECRET } from '../services/tokenService';
import { UserAccount, EnrollmentStatus } from '../../src/types';
import {
  defaultPermissionsForEnte,
  getProvisioningEnte,
  getRegistrationEnte
} from '../config/entes';

/**
 * Alfabeto sin caracteres ambiguos para códigos de invitación legibles.
 */
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ADMIN_ALLOWED_SYSTEM_ROLES = new Set([
  'SUPER_ADMIN',
  'MINISTRO',
  'VICEMINISTRO',
  'DIRECTOR_GENERAL',
  'SALA_OPERATIVA_ENTE',
  'ANALISTA_ESTADISTICA',
  'AUDITOR_CONTRALOR'
]);
const ADMIN_ALLOWED_RACI_ROLES = new Set([
  'DIRECTOR_OPERACIONES',
  'VICEMINISTRO',
  'MAXIMA_AUTORIDAD',
  'AUDITOR_CONTRALOR'
]);
const ADMIN_ALLOWED_STATES = new Set(['ACTIVO', 'INACTIVO', 'SUSPENDIDO', 'BLOQUEADO']);
const ADMIN_ALLOWED_ACCESS_LEVELS = new Set([
  'LECTURA',
  'CAPTURA_EDICION',
  'APROBACION_FIRMA',
  'ADMIN_TOTAL'
]);
const ADMIN_ALLOWED_MODULES = new Set(Object.keys(MODULE_LABELS_MAP));

export function generateFormalizationInviteCode(length = 10): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += INVITE_ALPHABET[crypto.randomInt(0, INVITE_ALPHABET.length)];
  }
  return code;
}

/**
 * Huella HMAC del código de invitación. El código nunca se almacena en claro.
 */
export function hashFormalizationInvite(userId: string, code: string): string {
  return crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(`${userId}:${String(code || '').trim().toUpperCase()}`)
    .digest('hex');
}

export function safeCompareHex(expected: string, actual: string): boolean {
  if (typeof expected !== 'string' || typeof actual !== 'string') return false;
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

/**
 * Normaliza una cédula venezolana a la forma V-12345678 o E-12345678.
 * Devuelve null si no cumple un formato razonable.
 */
export function normalizeCedula(input: string | null | undefined): string | null {
  const raw = String(input || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return null;

  const withPrefix = raw.match(/^([VE])-?(\d{6,10})$/);
  if (withPrefix) {
    return `${withPrefix[1]}-${withPrefix[2]}`;
  }

  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 6 && digits.length <= 10) {
    return `V-${digits}`;
  }

  return null;
}

// =========================================================================
// DATOS SEMILLA POR DEFECTO PARA CENTRAL STORE
// =========================================================================
export const DEFAULT_CENTRAL_STORE = {
  ciberdefensa: {
    resumen: {
      amenazasActivas: 4,
      amenazasCriticas: 1,
      tasaNeutralizacionGlobal: 83.3,
      tiempoPromedioRespuestaMinutos: 42,
      balanceSentimientoNeto: 34.5
    },
    amenazas: [
      {
        id: 'AMZ-2026-001',
        codigo: 'DA-01',
        titulo: 'Falsa alerta de colapso en el sistema interconectado nacional',
        tematica: 'SERVICIOS_PUBLICOS',
        nivelRiesgo: 'CRITICO',
        origenPlataforma: 'WHATSAPP',
        impactoEstimadoVistas: 385000,
        volumenMenciones: 14200,
        estadoAfectado: 'Zulia',
        municipioAfectado: 'Maracaibo',
        coordenadas: [10.6544, -71.6296],
        estadoNeutralizacion: 'CONTRANARRATIVA_EN_DESPLIEGUE',
        horaDeteccion: '06:15 AM',
        tiempoRespuestaMinutos: 38,
        contranarrativaActiva: 'Desmentido CORPOELEC con video técnico de operatividad en estaciones y transmisión en cadena RNV/VTV.'
      },
      {
        id: 'AMZ-2026-002',
        codigo: 'DA-01',
        titulo: 'Manipulación con deepfake sobre vocería económica oficial',
        tematica: 'ECONOMIA',
        nivelRiesgo: 'ALTO',
        origenPlataforma: 'TIKTOK',
        impactoEstimadoVistas: 240000,
        volumenMenciones: 8900,
        estadoAfectado: 'Distrito Capital',
        municipioAfectado: 'Libertador',
        coordenadas: [10.4806, -66.9036],
        estadoNeutralizacion: 'EN_ANALISIS',
        horaDeteccion: '07:40 AM',
        tiempoRespuestaMinutos: 45
      },
      {
        id: 'AMZ-2026-003',
        codigo: 'DA-01',
        titulo: 'Rumor coordinado sobre desabastecimiento de insumos en el eje central',
        tematica: 'POLITICA',
        nivelRiesgo: 'MEDIO',
        origenPlataforma: 'X',
        impactoEstimadoVistas: 120000,
        volumenMenciones: 4500,
        estadoAfectado: 'Carabobo',
        municipioAfectado: 'Valencia',
        coordenadas: [10.1620, -68.0077],
        estadoNeutralizacion: 'NEUTRALIZADA',
        horaDeteccion: '05:30 AM',
        tiempoRespuestaMinutos: 32,
        contranarrativaActiva: 'Pase en vivo de VTV desde centros de acopio y cadena de distribución regional.'
      },
      {
        id: 'AMZ-2026-004',
        codigo: 'DA-01',
        titulo: 'Campaña contra el sistema de protección social en Táchira',
        tematica: 'GEO_ESTRATEGICA',
        nivelRiesgo: 'MEDIO',
        origenPlataforma: 'TELEGRAM',
        impactoEstimadoVistas: 95000,
        volumenMenciones: 3100,
        estadoAfectado: 'Táchira',
        municipioAfectado: 'San Cristóbal',
        coordenadas: [7.7669, -72.2250],
        estadoNeutralizacion: 'CONTRANARRATIVA_EN_DESPLIEGUE',
        horaDeteccion: '08:05 AM',
        tiempoRespuestaMinutos: 52
      }
    ],
    curvaNeutralizacion: [
      { minutoRelativo: 0, volumenMatrizAdversa: 1000, tasaRespuestaInstitucional: 5, despliegueContranarrativa: 0 },
      { minutoRelativo: 15, volumenMatrizAdversa: 4500, tasaRespuestaInstitucional: 20, despliegueContranarrativa: 15 },
      { minutoRelativo: 30, volumenMatrizAdversa: 9800, tasaRespuestaInstitucional: 55, despliegueContranarrativa: 45 },
      { minutoRelativo: 45, volumenMatrizAdversa: 8200, tasaRespuestaInstitucional: 80, despliegueContranarrativa: 78 },
      { minutoRelativo: 60, volumenMatrizAdversa: 5100, tasaRespuestaInstitucional: 92, despliegueContranarrativa: 88 },
      { minutoRelativo: 90, volumenMatrizAdversa: 2100, tasaRespuestaInstitucional: 98, despliegueContranarrativa: 95 }
    ],
    sentimientoNLP: {
      mencionesTotales: 345000,
      porcentajePositivo: 58.5,
      porcentajeNeutro: 17.5,
      porcentajeNegativo: 24.0,
      indiceBalanceSentimientoNeto: 34.5,
      shareOfVoice: {
        oficialSNMP: 62.4,
        mediosIndependientes: 18.2,
        narrativaAdversa: 19.4
      }
    }
  },
  noc: {
    resumen: {
      operatividadNacionalTDA: 94.8,
      totalServiciosTvActivos: 184,
      disponibilidadSatelitalGlobal: 99.7,
      mttrPromedioHoras: 1.8,
      estacionesConAlerta: 2
    },
    nodos: [
      {
        id: 'EST-CCS-01',
        estacionNombre: 'Torre Matriz Waraira Repano (Mecedores)',
        estado: 'Distrito Capital',
        municipio: 'Libertador',
        coordenadas: [10.5317, -66.9036],
        operatividadTDA: 99.8,
        serviciosTvActivos: 22,
        serviciosRadioActivos: 14,
        potenciaKuSatelital: 99.9,
        fallaDetectada: false,
        estatusEnergia: 'CORPOELEC_STABLE',
        ultimaTelemetria: 'Hace 45 seg'
      },
      {
        id: 'EST-ZUL-01',
        estacionNombre: 'Torre Maracaibo - La Paz',
        estado: 'Zulia',
        municipio: 'Maracaibo',
        coordenadas: [10.6544, -71.6296],
        operatividadTDA: 88.5,
        serviciosTvActivos: 16,
        serviciosRadioActivos: 10,
        potenciaKuSatelital: 97.2,
        fallaDetectada: true,
        estatusEnergia: 'PLANTA_ELECTRICA_ACTIVA',
        ultimaTelemetria: 'Hace 1 min'
      },
      {
        id: 'EST-CAR-01',
        estacionNombre: 'Torre Puerto Cabello (Fortín Solano)',
        estado: 'Carabobo',
        municipio: 'Puerto Cabello',
        coordenadas: [10.4631, -68.0125],
        operatividadTDA: 78.0,
        serviciosTvActivos: 12,
        serviciosRadioActivos: 8,
        potenciaKuSatelital: 95.0,
        fallaDetectada: true,
        estatusEnergia: 'UPS_CRITICO',
        ultimaTelemetria: 'Hace 30 seg'
      },
      {
        id: 'EST-ANZ-01',
        estacionNombre: 'Estación Cerro El Morro',
        estado: 'Anzoátegui',
        municipio: 'Diego Bautista Urbaneja',
        coordenadas: [10.2016, -64.6933],
        operatividadTDA: 98.4,
        serviciosTvActivos: 18,
        serviciosRadioActivos: 12,
        potenciaKuSatelital: 99.1,
        fallaDetectada: false,
        estatusEnergia: 'CORPOELEC_STABLE',
        ultimaTelemetria: 'Hace 2 min'
      },
      {
        id: 'EST-LAR-01',
        estacionNombre: 'Torre Barquisimeto - El Manzano',
        estado: 'Lara',
        municipio: 'Iribarren',
        coordenadas: [10.0200, -69.3300],
        operatividadTDA: 96.5,
        serviciosTvActivos: 18,
        serviciosRadioActivos: 11,
        potenciaKuSatelital: 98.9,
        fallaDetectada: false,
        estatusEnergia: 'CORPOELEC_STABLE',
        ultimaTelemetria: 'Hace 1 min'
      }
    ],
    estabilidadMaster: {
      disponibilidadSatelitalKu: 99.7,
      eficienciaModulacionSenal: 98.2,
      nivelRuidoDb: 1.4,
      potenciaEmisionKw: 45.8,
      temperaturaTransmisorC: 32.4
    },
    timelineMTTR: [
      {
        id: 'INC-2026-441',
        estacion: 'Torre Puerto Cabello',
        estado: 'Carabobo',
        horaFalla: '04:15 AM',
        horaRecuperacion: '06:05 AM',
        mttrMinutos: 110,
        tipoFalla: 'ENERGIA',
        cuadrillaAsignada: 'Cuadrilla REDTV Eje Centro-Costero',
        estatus: 'RESUELTO'
      },
      {
        id: 'INC-2026-442',
        estacion: 'Torre Maracaibo - La Paz',
        estado: 'Zulia',
        horaFalla: '07:20 AM',
        mttrMinutos: 85,
        tipoFalla: 'EQUIPO_TRANSMISOR',
        cuadrillaAsignada: 'Cuadrilla Especializada REDTV Occidente',
        estatus: 'EN_ATENCION'
      }
    ]
  },
  digital: {
    resumen: {
      audienciaBrutaTotalReach: 14850000,
      visitasTotalesWeb: 2840000,
      engagementPromedioEcosistema: 9.4,
      picoMaximoConcurrenciaStreaming: 48600
    },
    funnelAudiencia: [
      { etapa: 'REACH_BRUTO', nombre: '1. Alcance Bruto Estimado (Reach)', volumen: 14850000, tasaConversionEtapaAnterior: 100, indicadorFuente: 'V1.4' },
      { etapa: 'VISITAS_PORTAL', nombre: '2. Sesiones y Visitas Únicas Web', volumen: 2840000, tasaConversionEtapaAnterior: 19.1, indicadorFuente: 'WEB-001 / WEB-002' },
      { etapa: 'LECTURA_PROFUNDA', nombre: '3. Consumo Profundo (>2 páginas / >3 min)', volumen: 1420000, tasaConversionEtapaAnterior: 50.0, indicadorFuente: 'WEB-007' },
      { etapa: 'ENGAGEMENT_ACTIVO', nombre: '4. Interacción Ciudadana Activa', volumen: 426000, tasaConversionEtapaAnterior: 30.0, indicadorFuente: 'RED-ENG' }
    ],
    matrizViralEntes: [
      { enteId: 'VTV', enteSiglas: 'VTV', tasaEngagement: 11.2, crecimientoSeguidoresPct: 4.8, impresionesTotales: 6200000, posteosSemanales: 420, categoriaRendimiento: 'ALTO_ENG_ALTO_CREC' },
      { enteId: 'TELESUR', enteSiglas: 'TELESUR', tasaEngagement: 12.8, crecimientoSeguidoresPct: 6.2, impresionesTotales: 5800000, posteosSemanales: 380, categoriaRendimiento: 'ALTO_ENG_ALTO_CREC' },
      { enteId: 'RNV', enteSiglas: 'RNV', tasaEngagement: 8.5, crecimientoSeguidoresPct: 2.9, impresionesTotales: 1900000, posteosSemanales: 290, categoriaRendimiento: 'ALTO_ENG_BAJO_CREC' },
      { enteId: 'CORREO_ORINOCO', enteSiglas: 'CORREO DEL ORINOCO', tasaEngagement: 7.2, crecimientoSeguidoresPct: 3.1, impresionesTotales: 850000, posteosSemanales: 140, categoriaRendimiento: 'BAJO_ENG_BAJO_CREC' },
      { enteId: 'AVN', enteSiglas: 'AVN', tasaEngagement: 8.9, crecimientoSeguidoresPct: 5.1, impresionesTotales: 1450000, posteosSemanales: 310, categoriaRendimiento: 'ALTO_ENG_ALTO_CREC' }
    ],
    concurrenciaEnVivo: [
      { timestamp: '08:00', picoConcurrenciaPCV: 12500, horasVisualizacionAcumuladas: 6250, canalPlataforma: 'YOUTUBE', transmisionTitulo: 'Pauta Matutina Noticiero VTV' },
      { timestamp: '08:30', picoConcurrenciaPCV: 24800, horasVisualizacionAcumuladas: 18600, canalPlataforma: 'PORTAL_SOBERANO', transmisionTitulo: 'Conferencia de Prensa Presidencial' },
      { timestamp: '09:00', picoConcurrenciaPCV: 48600, horasVisualizacionAcumuladas: 42500, canalPlataforma: 'YOUTUBE', transmisionTitulo: 'Transmisión Conjunta SNMP' },
      { timestamp: '09:30', picoConcurrenciaPCV: 39200, horasVisualizacionAcumuladas: 58100, canalPlataforma: 'FACEBOOK', transmisionTitulo: 'Transmisión Conjunta SNMP' },
      { timestamp: '10:00', picoConcurrenciaPCV: 28400, horasVisualizacionAcumuladas: 71200, canalPlataforma: 'TWITCH', transmisionTitulo: 'Análisis Político en Directo' }
    ]
  },
  medios: {
    resumen: {
      totalPiezasProducidasHoy: 468,
      pasesEnVivoHoy: 44,
      indiceAlineacionGlobalIAAE: 92.4,
      coberturaRegionesActivas: 8
    },
    radarPasesPorRegion: [
      { region: 'CENTRAL', pasesCampoTv: 14, programasRadioEnVivo: 18, contingenciasCubiertas: 4, despliegueComunal: 12 },
      { region: 'OCCIDENTAL', pasesCampoTv: 8, programasRadioEnVivo: 12, contingenciasCubiertas: 3, despliegueComunal: 9 },
      { region: 'LOS_ANDES', pasesCampoTv: 6, programasRadioEnVivo: 10, contingenciasCubiertas: 2, despliegueComunal: 8 },
      { region: 'LLANOS', pasesCampoTv: 5, programasRadioEnVivo: 9, contingenciasCubiertas: 1, despliegueComunal: 11 },
      { region: 'ORIENTAL', pasesCampoTv: 7, programasRadioEnVivo: 11, contingenciasCubiertas: 2, despliegueComunal: 10 },
      { region: 'GUAYANA', pasesCampoTv: 4, programasRadioEnVivo: 8, contingenciasCubiertas: 1, despliegueComunal: 7 },
      { region: 'INSULAR', pasesCampoTv: 3, programasRadioEnVivo: 5, contingenciasCubiertas: 1, despliegueComunal: 4 },
      { region: 'ZULIANA', pasesCampoTv: 7, programasRadioEnVivo: 12, contingenciasCubiertas: 3, despliegueComunal: 9 }
    ],
    alineacionMedios: [
      { enteSiglas: 'VTV', tipoMedio: 'TV', cuotaObligatoriaPauta: 90, cumplimientoEfectivoIAAE: 95.2, desviacionPct: 5.2, estatusAlineacion: 'CONFORME' },
      { enteSiglas: 'RNV', tipoMedio: 'RADIO', cuotaObligatoriaPauta: 90, cumplimientoEfectivoIAAE: 93.8, desviacionPct: 3.8, estatusAlineacion: 'CONFORME' },
      { enteSiglas: 'TELESUR', tipoMedio: 'TV', cuotaObligatoriaPauta: 85, cumplimientoEfectivoIAAE: 88.4, desviacionPct: 3.4, estatusAlineacion: 'CONFORME' },
      { enteSiglas: 'CORREO DEL ORINOCO', tipoMedio: 'IMPRESO', cuotaObligatoriaPauta: 85, cumplimientoEfectivoIAAE: 89.1, desviacionPct: 4.1, estatusAlineacion: 'CONFORME' },
      { enteSiglas: 'YVKE MUNDIAL', tipoMedio: 'RADIO', cuotaObligatoriaPauta: 85, cumplimientoEfectivoIAAE: 82.0, desviacionPct: -3.0, estatusAlineacion: 'OBSERVADO' },
      { enteSiglas: 'AVN', tipoMedio: 'DIGITAL', cuotaObligatoriaPauta: 90, cumplimientoEfectivoIAAE: 94.6, desviacionPct: 4.6, estatusAlineacion: 'CONFORME' }
    ],
    muroProduccion: [
      { id: 'PROD-01', familia: 'ESCRITO', tipo: 'ESCRITO_NOTAS_PRENSA', etiqueta: 'Notas de Prensa Publicadas', codigoScic: 'IMP-006 / WEB-003', cantidadDia: 138, metaDia: 120, unidad: 'Notas', enteEmisor: 'AVN / Correo / VTV' },
      { id: 'PROD-02', familia: 'ESCRITO', tipo: 'ESCRITO_ARTICULOS_OPINION', etiqueta: 'Artículos de Análisis y Web', codigoScic: 'WEB-004', cantidadDia: 28, metaDia: 25, unidad: 'Artículos', enteEmisor: 'Portales SNMP' },
      { id: 'PROD-03', familia: 'ESCRITO', tipo: 'ESCRITO_COMUNICADOS_OFICIALES', etiqueta: 'Comunicados Oficiales MPPCI', codigoScic: 'EST-001', cantidadDia: 6, metaDia: 4, unidad: 'Comunicados', enteEmisor: 'Despacho Ministerial' },
      { id: 'PROD-04', familia: 'SONORO', tipo: 'SONORO_MICROS_RADIALES', etiqueta: 'Micros Radiales Informativos', codigoScic: 'RAD-008', cantidadDia: 52, metaDia: 45, unidad: 'Micros (30"-60")', enteEmisor: 'RNV / YVKE Mundial' },
      { id: 'PROD-05', familia: 'SONORO', tipo: 'SONORO_PROGRAMAS_EN_VIVO', etiqueta: 'Horas de Radio en Vivo', codigoScic: 'RAD-006', cantidadDia: 36, metaDia: 36, unidad: 'Horas', enteEmisor: 'Circuito Radial del Estado' },
      { id: 'PROD-06', familia: 'AUDIOVISUAL', tipo: 'AUDIOVISUAL_PASES_EN_VIVO', etiqueta: 'Pases Satelitales/IP en Vivo', codigoScic: 'TV-008', cantidadDia: 44, metaDia: 35, unidad: 'Pases', enteEmisor: 'VTV / TVES' },
      { id: 'PROD-07', familia: 'AUDIOVISUAL', tipo: 'AUDIOVISUAL_CAPSULAS', etiqueta: 'Cápsulas y Reportes Editados', codigoScic: 'TV-009', cantidadDia: 62, metaDia: 50, unidad: 'Piezas', enteEmisor: 'Red de Corresponsales' },
      { id: 'PROD-08', familia: 'DIGITAL_GRAFICO', tipo: 'DIGITAL_INFOGRAFIAS', etiqueta: 'Infografías y Artes Gráficos', codigoScic: 'RED-008', cantidadDia: 26, metaDia: 20, unidad: 'Infografías', enteEmisor: 'Dirección General Estrategia' },
      { id: 'PROD-09', familia: 'DIGITAL_GRAFICO', tipo: 'DIGITAL_VIDEOS_CORTOS', etiqueta: 'Videos Cortos (TikTok/Reels)', codigoScic: 'RED-010', cantidadDia: 48, metaDia: 40, unidad: 'Videos <90s', enteEmisor: 'Equipos Transmedia' },
      { id: 'PROD-10', familia: 'DIGITAL_GRAFICO', tipo: 'DIGITAL_HILOS_MICROBLOGGING', etiqueta: 'Hilos y Cobertura en Vivo X', codigoScic: 'RED-011', cantidadDia: 74, metaDia: 60, unidad: 'Hilos', enteEmisor: 'Salas de Redes' }
    ]
  },
  cLevel: {
    resumenEjecutivo: {
      fechaCorte: new Date().toLocaleDateString('es-VE'),
      semanaEpidemiologica: 35,
      estadoGeneralSemaforo: 'VERDE',
      selloOficialSha256: null,
      refrendadoPor: null
    },
    macroIndicadores: [
      { id: 'MACRO-01', codigo: 'IEC', nombre: 'Índice de Efectividad Comunicacional (KPI Maestro)', descripcionCorta: 'Consolidado ponderado de Engagement (35%), Cobertura Digital (35%) y Resiliencia Técnica (30%)', valor: 84.2, unidad: '%', meta: 75.0, deltaSemanaAnterior: 3.4, semaforo: 'VERDE', responsableArea: 'Despacho del Ministro y Viceministerios' },
      { id: 'MACRO-02', codigo: 'IRT', nombre: 'Índice de Resiliencia Técnica Nacional', descripcionCorta: 'Disponibilidad combinada TDA, enlace Banda Ku y operatividad master', valor: 96.1, unidad: '%', meta: 95.0, deltaSemanaAnterior: 0.8, semaforo: 'VERDE', responsableArea: 'REDTV y Soporte de Plataforma' },
      { id: 'MACRO-03', codigo: 'ICD', nombre: 'Índice de Cobertura Digital y Penetración', descripcionCorta: 'Población alcanzada a través de medios digitales y plataformas públicas', valor: 72.8, unidad: '%', meta: 70.0, deltaSemanaAnterior: 2.1, semaforo: 'VERDE', responsableArea: 'Dirección General de Medios Digitales' },
      { id: 'MACRO-04', codigo: 'EE', nombre: 'Tasa de Engagement Efectivo Ecosistema', descripcionCorta: 'Razón de interacciones ciudadanas sobre visualizaciones brutas en redes', valor: 8.7, unidad: '%', meta: 7.5, deltaSemanaAnterior: 0.9, semaforo: 'VERDE', responsableArea: 'Viceministerio de Planificación y Estrategia' },
      { id: 'MACRO-05', codigo: 'IBS', nombre: 'Índice de Balance de Sentimiento Neto', descripcionCorta: 'Diferencia neta entre sentimiento favorable y sentimiento hostil en el entorno digital', valor: 34.5, unidad: 'pts', meta: 20.0, deltaSemanaAnterior: 5.2, semaforo: 'VERDE', responsableArea: 'Sala Situacional y Ciberdefensa' },
      { id: 'MACRO-06', codigo: 'TRMD', nombre: 'Tiempo Promedio de Respuesta a Desinformación', descripcionCorta: 'Velocidad en minutos para detectar, producir y emitir contranarrativa oficial', valor: 42, unidad: 'min', meta: 60, deltaSemanaAnterior: -12, semaforo: 'VERDE', responsableArea: 'Dirección General de Monitoreo' },
      { id: 'MACRO-07', codigo: 'IAAE', nombre: 'Índice de Alineación con la Agenda Estratégica', descripcionCorta: 'Cumplimiento de las cuotas editoriales de los medios respecto a la pauta nacional', valor: 91.0, unidad: '%', meta: 85.0, deltaSemanaAnterior: 1.5, semaforo: 'VERDE', responsableArea: 'Viceministerio de Comunicación e Información' },
      { id: 'MACRO-08', codigo: 'IVI', nombre: 'Índice de Vulnerabilidad Institucional y RRHH', descripcionCorta: 'Exposición a riesgo del personal técnico y operativo en zonas críticas', valor: 0.180, unidad: 'indice', meta: 0.300, deltaSemanaAnterior: -0.02, semaforo: 'VERDE', responsableArea: 'Viceministerio de Gestión Comunicacional' }
    ],
    alertasDirectasPresidencia: [
      { id: 'ALR-PRES-01', severidad: 'ALTO', titulo: 'Falla de Respaldo Energético en Torre Puerto Cabello', descripcion: 'Operando con UPS al 40%. Cuadrilla técnica de REDTV en sitio en coordinación con CORPOELEC.', ente: 'REDTV', fecha: 'Hoy, 07:15 AM', accionRequerida: 'Monitoreo de restitución de carga antes de las 12:00 PM.' },
      { id: 'ALR-PRES-02', severidad: 'MEDIO', titulo: 'Matriz Desinformativa sobre Sistema Eléctrico Neutralizada', descripcion: 'Desmentido audiovisual en cadena nacional con 385.000 impactos superados por el relato oficial.', ente: 'Sala Situacional MPPCI', fecha: 'Hoy, 06:50 AM', accionRequerida: 'Mantener pases informativos en noticiero estelar.' }
    ]
  },
  sellosCriptograficos: []
};

// =========================================================================
// REPOSITORIO PERSISTENTE EN SQLITE
// =========================================================================
export class SqliteStore {
  private static storeCache: any = null;

  /**
   * Obtiene el estado consolidado de CentralStore desde SQLite.
   * Si no existe en la base de datos, lo inicializa con los valores semilla.
   */
  static getCentralStore(): any {
    if (this.storeCache) {
      return this.storeCache;
    }

    const row = db.prepare('SELECT value FROM system_state WHERE key = ?').get('central_store_state') as { value: string } | undefined;

    if (row && row.value) {
      try {
        this.storeCache = JSON.parse(row.value);
        // También cargar sellos desde la tabla de sellos dedicada para integridad relacional
        this.storeCache.sellosCriptograficos = this.getSellosCriptograficos();
        return this.storeCache;
      } catch (err) {
        console.error('[SQLiteStore] Error al parsear system_state, regenerando default:', err);
      }
    }

    // Inicializar por primera vez
    this.storeCache = JSON.parse(JSON.stringify(DEFAULT_CENTRAL_STORE));
    this.saveCentralStore(this.storeCache);
    return this.storeCache;
  }

  /**
   * Guarda de forma atómica el CentralStore en SQLite
   */
  static saveCentralStore(store: any): void {
    this.storeCache = store;
    const jsonStr = JSON.stringify(store);
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      INSERT INTO system_state (key, value, updated_at) 
      VALUES ('central_store_state', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
    stmt.run(jsonStr, now);
  }

  /**
   * Registra un nuevo sello criptográfico en la tabla inmutable SQLite
   */
  static addSelloCriptografico(sello: any): void {
    const stmt = db.prepare(`
      INSERT INTO sellos_criptograficos (
        selloId, hashCompletoSha256, timestamp, semanaEpidemiologica,
        ministro, cedula, cargo, observaciones, estado, kpisSellados, merkleRoot
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      sello.selloId,
      sello.hashCompletoSha256,
      sello.timestamp,
      sello.semanaEpidemiologica,
      sello.ministro,
      sello.cedula,
      sello.cargo,
      sello.observaciones,
      sello.estado,
      JSON.stringify(sello.kpisSellados || {}),
      sello.merkleRoot || null
    );

    // Actualizar cache en memoria
    const store = this.getCentralStore();
    store.sellosCriptograficos.unshift(sello);
    store.cLevel.resumenEjecutivo.selloOficialSha256 = sello.selloId;
    store.cLevel.resumenEjecutivo.refrendadoPor = sello.ministro;
    this.saveCentralStore(store);
  }

  /**
   * Obtiene la lista histórica de sellos criptográficos
   */
  static getSellosCriptograficos(): any[] {
    const rows = db.prepare(`
      SELECT * FROM sellos_criptograficos ORDER BY timestamp DESC
    `).all() as any[];

    return rows.map(r => ({
      ...r,
      sha256: r.hashCompletoSha256,
      previousSealHash: r.previous_seal_hash || null,
      kpisSellados: r.kpisSellados ? JSON.parse(r.kpisSellados) : {},
      kpis: r.kpis_json ? JSON.parse(r.kpis_json) : undefined
    }));
  }

  /**
   * Guarda un registro de captura semanal garantizando idempotencia matemática
   */
  static saveCapturaSemanal(params: {
    semana: number;
    ano: number;
    enteId: string;
    usuarioId: string;
    idempotencyKey: string;
    auditHash: string;
    payload: any;
    indicadores?: Array<{ codigo: string; valor: number; variables: any; estatus: string }>;
    auditContext?: {
      actorRole?: string;
      sessionId?: string;
    };
  }): {
    success: boolean;
    message: string;
    id: string;
    duplicado?: boolean;
    actualizado?: boolean;
    estado?: string;
  } {
    const { semana, ano, enteId, usuarioId, idempotencyKey, auditHash, payload, indicadores } = params;

    const insertarIndicadores = (capturaId: string) => {
      if (!indicadores || indicadores.length === 0) return;
      const stmtInd = db.prepare(`
        INSERT INTO valores_indicador (captura_id, codigo_indicador, valor_calculado, variables_json, estatus_evaluacion)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const ind of indicadores) {
        stmtInd.run(capturaId, ind.codigo, ind.valor, JSON.stringify(ind.variables || {}), ind.estatus);
      }
    };

    return withTransaction(() => {
      // 1. Asegurar o crear el corte semanal
      let corte = db.prepare('SELECT id, estado FROM cortes_semanales WHERE semana = ? AND ano = ?').get(semana, ano) as { id: number; estado: string } | undefined;
      if (corte && corte.estado !== 'ABIERTO') {
        return {
          success: false,
          id: '',
          message: `El corte ${semana}/${ano} está en estado ${corte.estado} y no admite nuevas capturas.`
        };
      }
      if (!corte) {
        const insCorte = db.prepare('INSERT INTO cortes_semanales (semana, ano, estado) VALUES (?, ?, ?)');
        const info = insCorte.run(semana, ano, 'ABIERTO');
        corte = { id: Number(info.lastInsertRowid), estado: 'ABIERTO' };
      }

      const capturaId = `CAP-${ano}-W${String(semana).padStart(2, '0')}-${enteId}`;
      const payloadJson = JSON.stringify(payload);

      // 2. Si ya existe captura para el ente en el corte, aplicar reglas del flujo RACI.
      const existing = db.prepare(`
        SELECT id, estado, version, audit_hash
        FROM registros_captura
        WHERE corte_id = ? AND ente_id = ?
      `).get(corte.id, enteId) as
        | { id: string; estado: string; version: number; audit_hash: string }
        | undefined;

      if (existing) {
        if (existing.estado === 'EN_REVISION') {
          return {
            success: false,
            id: existing.id,
            estado: existing.estado,
            message: 'La captura se encuentra EN_REVISION y no admite edición hasta que el coordinador la observe o apruebe.'
          };
        }
        if (existing.estado === 'APROBADO') {
          return {
            success: false,
            id: existing.id,
            estado: existing.estado,
            message: 'La captura ya fue APROBADA y cargada definitivamente. No admite modificaciones.'
          };
        }

        if (existing.audit_hash === auditHash) {
          return {
            success: true,
            duplicado: true,
            estado: existing.estado,
            message: `Idempotencia activada: La captura para ${enteId} en semana ${semana}/${ano} ya se encuentra registrada inmutablemente.`,
            id: existing.id
          };
        }

        const nextEstado = existing.estado === 'OBSERVADO' ? 'CORREGIDO' : existing.estado;

        db.prepare(`
          UPDATE registros_captura
          SET usuario_id = ?,
              idempotency_key = ?,
              audit_hash = ?,
              payload_json = ?,
              estado = ?,
              version = version + 1,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(usuarioId, idempotencyKey, auditHash, payloadJson, nextEstado, existing.id);

        db.prepare('DELETE FROM valores_indicador WHERE captura_id = ?').run(existing.id);
        insertarIndicadores(existing.id);

        this.logCapturaHistory({
          capturaId: existing.id,
          estadoAnterior: existing.estado,
          estadoNuevo: nextEstado,
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          comentario: existing.estado === 'OBSERVADO'
            ? 'Captura corregida tras observación del coordinador.'
            : 'Borrador actualizado por el operador del ente.'
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_ACTUALIZADA',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          sessionId: params.auditContext?.sessionId,
          entityType: 'registro_captura',
          entityId: existing.id,
          result: 'SUCCESS',
          details: { semana, ano, enteId, version: existing.version + 1, estado: nextEstado }
        });

        return {
          success: true,
          duplicado: false,
          actualizado: true,
          estado: nextEstado,
          message: `Captura ${existing.id} actualizada correctamente (${nextEstado}).`,
          id: existing.id
        };
      }

      // 3. Primera carga: nace como BORRADOR y requiere aprobación posterior.
      try {
        db.prepare(`
          INSERT INTO registros_captura (id, corte_id, ente_id, usuario_id, idempotency_key, audit_hash, payload_json, estado)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'BORRADOR')
        `).run(capturaId, corte.id, enteId, usuarioId, idempotencyKey, auditHash, payloadJson);

        insertarIndicadores(capturaId);

        this.logCapturaHistory({
          capturaId,
          estadoAnterior: null,
          estadoNuevo: 'BORRADOR',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          comentario: 'Borrador creado por el operador del ente.'
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_REGISTRADA',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          sessionId: params.auditContext?.sessionId,
          entityType: 'registro_captura',
          entityId: capturaId,
          result: 'SUCCESS',
          details: { semana, ano, enteId, indicadores: indicadores?.length || 0, estado: 'BORRADOR' }
        });

        return {
          success: true,
          estado: 'BORRADOR',
          message: `Captura ${capturaId} registrada como BORRADOR bajo corte N° ${semana}/${ano}.`,
          id: capturaId
        };
      } catch (err: any) {
        // Manejo de idempotencia matemática ante concurrencia
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return {
            success: true,
            duplicado: true,
            message: `Idempotencia activada: La captura para ${enteId} en semana ${semana}/${ano} ya se encuentra registrada inmutablemente.`,
            id: capturaId
          };
        }
        throw err;
      }
    });
  }

  // =========================================================================
  // FLUJO RACI DE APROBACIÓN DE CAPTURAS POR ENTE
  // =========================================================================

  private static mapCapturaRow(r: any) {
    if (!r) return null;
    let payload: any = null;
    try {
      payload = r.payload_json ? JSON.parse(r.payload_json) : null;
    } catch {
      payload = null;
    }
    return {
      id: r.id as string,
      corteId: r.corte_id as number,
      enteId: r.ente_id as string,
      usuarioId: r.usuario_id as string,
      auditHash: r.audit_hash as string,
      payload,
      estado: (r.estado || 'BORRADOR') as string,
      version: Number(r.version || 1),
      enviadoPor: (r.enviado_por || null) as string | null,
      enviadoAt: (r.enviado_at || null) as string | null,
      revisadoPor: (r.revisado_por || null) as string | null,
      revisadoAt: (r.revisado_at || null) as string | null,
      observaciones: (r.observaciones || null) as string | null,
      aprobadoPor: (r.aprobado_por || null) as string | null,
      aprobadoAt: (r.aprobado_at || null) as string | null,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string,
      semana: r.semana !== undefined ? Number(r.semana) : undefined,
      ano: r.ano !== undefined ? Number(r.ano) : undefined,
      corteEstado: (r.corte_estado || null) as string | null
    };
  }

  private static logCapturaHistory(params: {
    capturaId: string;
    estadoAnterior: string | null;
    estadoNuevo: string;
    actorId: string;
    actorRole?: string | null;
    comentario?: string | null;
  }): void {
    db.prepare(`
      INSERT INTO captura_historial_estados
        (captura_id, estado_anterior, estado_nuevo, actor_id, actor_role, comentario, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.capturaId,
      params.estadoAnterior,
      params.estadoNuevo,
      params.actorId,
      params.actorRole || null,
      params.comentario || null,
      new Date().toISOString()
    );
  }

  static getCapturaById(capturaId: string) {
    const row = db.prepare(`
      SELECT rc.*, cs.semana, cs.ano, cs.estado AS corte_estado
      FROM registros_captura rc
      JOIN cortes_semanales cs ON cs.id = rc.corte_id
      WHERE rc.id = ?
    `).get(capturaId);
    return this.mapCapturaRow(row);
  }

  static getCapturaDeCorte(enteId: string, semana: number, ano: number) {
    const row = db.prepare(`
      SELECT rc.*, cs.semana, cs.ano, cs.estado AS corte_estado
      FROM registros_captura rc
      JOIN cortes_semanales cs ON cs.id = rc.corte_id
      WHERE rc.ente_id = ? AND cs.semana = ? AND cs.ano = ?
    `).get(enteId, semana, ano);
    return this.mapCapturaRow(row);
  }

  static getCapturas(filtros: { enteId?: string; estado?: string; semana?: number; ano?: number } = {}) {
    const where: string[] = [];
    const values: any[] = [];

    if (filtros.enteId) {
      where.push('rc.ente_id = ?');
      values.push(filtros.enteId);
    }
    if (filtros.estado) {
      where.push('rc.estado = ?');
      values.push(filtros.estado);
    }
    if (filtros.semana !== undefined) {
      where.push('cs.semana = ?');
      values.push(filtros.semana);
    }
    if (filtros.ano !== undefined) {
      where.push('cs.ano = ?');
      values.push(filtros.ano);
    }

    const sql = `
      SELECT rc.*, cs.semana, cs.ano, cs.estado AS corte_estado
      FROM registros_captura rc
      JOIN cortes_semanales cs ON cs.id = rc.corte_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY cs.ano DESC, cs.semana DESC, rc.ente_id ASC
    `;

    return (db.prepare(sql).all(...values) as any[]).map(row => this.mapCapturaRow(row));
  }

  static getCapturaHistorial(capturaId: string): Array<{
    id: number;
    capturaId: string;
    estadoAnterior: string | null;
    estadoNuevo: string;
    actorId: string;
    actorRole: string | null;
    comentario: string | null;
    createdAt: string;
  }> {
    const rows = db.prepare(`
      SELECT * FROM captura_historial_estados
      WHERE captura_id = ?
      ORDER BY id ASC
    `).all(capturaId) as any[];

    return rows.map(row => ({
      id: row.id,
      capturaId: row.captura_id,
      estadoAnterior: row.estado_anterior,
      estadoNuevo: row.estado_nuevo,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      comentario: row.comentario,
      createdAt: row.created_at
    }));
  }

  /**
   * Envía una captura en borrador/corregida a revisión del coordinador del ente.
   */
  static enviarCapturaARevision(params: {
    capturaId: string;
    actorId: string;
    actorRole?: string;
    sessionId?: string;
  }): { success: boolean; message: string; captura?: ReturnType<typeof SqliteStore.mapCapturaRow> } {
    const { capturaId, actorId } = params;
    return withTransaction(() => {
      const captura = this.getCapturaById(capturaId);
      if (!captura) {
        return { success: false, message: 'La captura indicada no existe.' };
      }
      if (captura.corteEstado !== 'ABIERTO') {
        return {
          success: false,
          message: `El corte ${captura.semana}/${captura.ano} no está ABIERTO (${captura.corteEstado}).`
        };
      }
      if (!['BORRADOR', 'OBSERVADO', 'CORREGIDO'].includes(captura.estado)) {
        return {
          success: false,
          message: `Solo se puede enviar a revisión una captura en BORRADOR, OBSERVADO o CORREGIDO (actual: ${captura.estado}).`
        };
      }
      const enviadoAt = new Date().toISOString();
      db.prepare(`
        UPDATE registros_captura
        SET estado = 'EN_REVISION',
            enviado_por = ?,
            enviado_at = ?,
            version = version + 1,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(actorId, enviadoAt, capturaId);

      this.logCapturaHistory({
        capturaId,
        estadoAnterior: captura.estado,
        estadoNuevo: 'EN_REVISION',
        actorId,
        actorRole: params.actorRole,
        comentario: captura.estado === 'OBSERVADO'
          ? 'Captura reenviada a revisión tras observación.'
          : 'Captura enviada a revisión institucional.'
      });

      AuditService.logEvent({
        eventType: 'CAPTURA_ENVIADA_REVISION',
        actorId,
        actorRole: params.actorRole,
        sessionId: params.sessionId,
        entityType: 'registro_captura',
        entityId: capturaId,
        result: 'SUCCESS',
        details: { enteId: captura.enteId, semana: captura.semana, ano: captura.ano }
      });

      return {
        success: true,
        message: `Captura ${capturaId} enviada a revisión del coordinador del ente ${captura.enteId}.`,
        captura: this.getCapturaById(capturaId)
      };
    });
  }

  /**
   * Decisión del coordinador: APROBAR (carga definitiva inmutable) u OBSERVAR.
   */
  static revisarCaptura(params: {
    capturaId: string;
    revisorId: string;
    revisorRole?: string;
    sessionId?: string;
    decision: 'APROBAR' | 'OBSERVAR';
    comentario?: string;
  }): { success: boolean; message: string; captura?: ReturnType<typeof SqliteStore.mapCapturaRow> } {
    const { capturaId, revisorId, decision } = params;
    const comentario = String(params.comentario || '').trim();

    return withTransaction(() => {
      const captura = this.getCapturaById(capturaId);
      if (!captura) {
        return { success: false, message: 'La captura indicada no existe.' };
      }
      if (captura.estado !== 'EN_REVISION') {
        return {
          success: false,
          message: `Solo se puede revisar una captura EN_REVISION (actual: ${captura.estado}).`
        };
      }
      if (captura.usuarioId === revisorId || captura.enviadoPor === revisorId) {
        return {
          success: false,
          message: 'Separación de funciones: el operador que capturó o envió la captura no puede revisarla ni aprobarla.'
        };
      }
      if (decision === 'OBSERVAR' && !comentario) {
        return { success: false, message: 'Debe indicar el motivo de la observación.' };
      }

      const revisadoAt = new Date().toISOString();

      if (decision === 'OBSERVAR') {
        db.prepare(`
          UPDATE registros_captura
          SET estado = 'OBSERVADO',
              revisado_por = ?,
              revisado_at = ?,
              observaciones = ?,
              version = version + 1,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(revisorId, revisadoAt, comentario, capturaId);

        this.logCapturaHistory({
          capturaId,
          estadoAnterior: captura.estado,
          estadoNuevo: 'OBSERVADO',
          actorId: revisorId,
          actorRole: params.revisorRole,
          comentario
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_OBSERVADA',
          actorId: revisorId,
          actorRole: params.revisorRole,
          sessionId: params.sessionId,
          entityType: 'registro_captura',
          entityId: capturaId,
          result: 'SUCCESS',
          details: { enteId: captura.enteId, semana: captura.semana, ano: captura.ano, comentario }
        });

        return {
          success: true,
          message: `Captura ${capturaId} observada y devuelta al ente ${captura.enteId}.`,
          captura: this.getCapturaById(capturaId)
        };
      }

      db.prepare(`
        UPDATE registros_captura
        SET estado = 'APROBADO',
            revisado_por = ?,
            revisado_at = ?,
            aprobado_por = ?,
            aprobado_at = ?,
            observaciones = ?,
            version = version + 1,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(revisorId, revisadoAt, revisorId, revisadoAt, comentario || null, capturaId);

      this.logCapturaHistory({
        capturaId,
        estadoAnterior: captura.estado,
        estadoNuevo: 'APROBADO',
        actorId: revisorId,
        actorRole: params.revisorRole,
        comentario: comentario || 'Aprobación de carga definitiva.'
      });

      AuditService.logEvent({
        eventType: 'CAPTURA_APROBADA',
        actorId: revisorId,
        actorRole: params.revisorRole,
        sessionId: params.sessionId,
        entityType: 'registro_captura',
        entityId: capturaId,
        result: 'SUCCESS',
        details: { enteId: captura.enteId, semana: captura.semana, ano: captura.ano }
      });

      return {
        success: true,
        message: `Captura ${capturaId} APROBADA y cargada definitivamente para el ente ${captura.enteId}.`,
        captura: this.getCapturaById(capturaId)
      };
    });
  }

  // =========================================================================
  // PERIODICIDAD DIARIA / MENSUAL DIRECTA
  // =========================================================================

  static ensurePeriodoCaptura(params: {
    id?: string;
    tipo: 'DIARIA' | 'SEMANAL' | 'MENSUAL_DIRECTA';
    ano: number;
    mes?: number | null;
    semana?: number | null;
    fechaReferencia: string;
    periodoDesde: string;
    periodoHasta: string;
    fechaLimite: string;
  }): string {
    const id = params.id || `${params.tipo}-${params.fechaReferencia}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO periodos_captura
        (id, tipo, ano, mes, semana, fecha_referencia, periodo_desde, periodo_hasta, fecha_limite, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        periodo_desde = excluded.periodo_desde,
        periodo_hasta = excluded.periodo_hasta,
        fecha_limite = excluded.fecha_limite
    `).run(
      id,
      params.tipo,
      params.ano,
      params.mes ?? null,
      params.semana ?? null,
      params.fechaReferencia,
      params.periodoDesde,
      params.periodoHasta,
      params.fechaLimite,
      now
    );
    return id;
  }

  private static mapCapturaPeriodicaRow(r: any) {
    if (!r) return null;
    let payload: any = null;
    try {
      payload = r.payload_json ? JSON.parse(r.payload_json) : null;
    } catch {
      payload = null;
    }
    const fechaReferencia = String(r.fecha_referencia || '');
    return {
      id: r.id as string,
      tipoPeriodo: r.tipo_periodo as 'DIARIA' | 'MENSUAL_DIRECTA',
      periodoId: r.periodo_id as string,
      enteId: r.ente_id as string,
      fechaReferencia,
      periodoDesde: r.periodo_desde as string,
      periodoHasta: r.periodo_hasta as string,
      semana: undefined as number | undefined,
      ano: Number(fechaReferencia.slice(0, 4)) || undefined,
      mes: Number(fechaReferencia.slice(5, 7)) || undefined,
      corteEstado: null as string | null,
      usuarioId: r.usuario_id as string,
      auditHash: r.audit_hash as string,
      payload,
      estado: (r.estado || 'BORRADOR') as string,
      version: Number(r.version || 1),
      enviadoPor: (r.enviado_por || null) as string | null,
      enviadoAt: (r.enviado_at || null) as string | null,
      revisadoPor: (r.revisado_por || null) as string | null,
      revisadoAt: (r.revisado_at || null) as string | null,
      observaciones: (r.observaciones || null) as string | null,
      aprobadoPor: (r.aprobado_por || null) as string | null,
      aprobadoAt: (r.aprobado_at || null) as string | null,
      createdAt: r.created_at as string,
      updatedAt: r.updated_at as string
    };
  }

  static saveCapturaPeriodica(params: {
    tipoPeriodo: 'DIARIA' | 'MENSUAL_DIRECTA';
    periodoId: string;
    enteId: string;
    fechaReferencia: string;
    periodoDesde: string;
    periodoHasta: string;
    usuarioId: string;
    idempotencyKey: string;
    auditHash: string;
    payload: any;
    indicadores?: Array<{ codigo: string; valor: number; variables: any; estatus: string }>;
    auditContext?: { actorRole?: string; sessionId?: string };
  }): {
    success: boolean;
    message: string;
    id: string;
    duplicado?: boolean;
    actualizado?: boolean;
    estado?: string;
    tipoPeriodo?: string;
  } {
    const {
      tipoPeriodo,
      periodoId,
      enteId,
      fechaReferencia,
      periodoDesde,
      periodoHasta,
      usuarioId,
      idempotencyKey,
      auditHash,
      payload,
      indicadores
    } = params;

    const capturaId = tipoPeriodo === 'DIARIA'
      ? `CAP-DIARIA-${fechaReferencia}-${enteId}`
      : `CAP-MENSUAL-${fechaReferencia}-${enteId}`;

    const insertarIndicadores = (id: string) => {
      if (!indicadores || indicadores.length === 0) return;
      const stmt = db.prepare(`
        INSERT INTO valores_indicador_periodica
          (captura_id, codigo_indicador, valor_calculado, variables_json, estatus_evaluacion)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const ind of indicadores) {
        stmt.run(id, ind.codigo, ind.valor, JSON.stringify(ind.variables || {}), ind.estatus);
      }
    };

    return withTransaction(() => {
      const existing = db.prepare(`
        SELECT id, estado, version, audit_hash
        FROM registros_captura_periodica
        WHERE tipo_periodo = ? AND fecha_referencia = ? AND ente_id = ?
      `).get(tipoPeriodo, fechaReferencia, enteId) as
        | { id: string; estado: string; version: number; audit_hash: string }
        | undefined;

      const payloadJson = JSON.stringify(payload);

      if (existing) {
        if (existing.estado === 'EN_REVISION') {
          return {
            success: false,
            id: existing.id,
            estado: existing.estado,
            tipoPeriodo,
            message: 'La captura periódica se encuentra EN_REVISION y no admite edición hasta la decisión del coordinador.'
          };
        }
        if (existing.estado === 'APROBADO') {
          return {
            success: false,
            id: existing.id,
            estado: existing.estado,
            tipoPeriodo,
            message: 'La captura periódica ya fue APROBADA y cargada definitivamente. No admite modificaciones.'
          };
        }
        if (existing.audit_hash === auditHash) {
          return {
            success: true,
            duplicado: true,
            estado: existing.estado,
            tipoPeriodo,
            message: `Idempotencia activada: la captura ${tipoPeriodo} de ${enteId} (${fechaReferencia}) ya está registrada.`,
            id: existing.id
          };
        }

        const nextEstado = existing.estado === 'OBSERVADO' ? 'CORREGIDO' : existing.estado;
        db.prepare(`
          UPDATE registros_captura_periodica
          SET usuario_id = ?, idempotency_key = ?, audit_hash = ?, payload_json = ?,
              estado = ?, version = version + 1, updated_at = ?
          WHERE id = ?
        `).run(usuarioId, idempotencyKey, auditHash, payloadJson, nextEstado, new Date().toISOString(), existing.id);

        db.prepare('DELETE FROM valores_indicador_periodica WHERE captura_id = ?').run(existing.id);
        insertarIndicadores(existing.id);

        this.logCapturaHistory({
          capturaId: existing.id,
          estadoAnterior: existing.estado,
          estadoNuevo: nextEstado,
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          comentario: existing.estado === 'OBSERVADO'
            ? 'Captura periódica corregida tras observación del coordinador.'
            : 'Borrador periódico actualizado por el operador del ente.'
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_ACTUALIZADA',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          sessionId: params.auditContext?.sessionId,
          entityType: 'registro_captura_periodica',
          entityId: existing.id,
          result: 'SUCCESS',
          details: { tipoPeriodo, fechaReferencia, enteId, version: existing.version + 1, estado: nextEstado }
        });

        return {
          success: true,
          duplicado: false,
          actualizado: true,
          estado: nextEstado,
          tipoPeriodo,
          id: existing.id,
          message: `Captura ${tipoPeriodo} ${existing.id} actualizada correctamente (${nextEstado}).`
        };
      }

      try {
        const now = new Date().toISOString();
        db.prepare(`
          INSERT INTO registros_captura_periodica (
            id, tipo_periodo, periodo_id, ente_id, fecha_referencia,
            periodo_desde, periodo_hasta, usuario_id, idempotency_key,
            audit_hash, payload_json, estado, version, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BORRADOR', 1, ?, ?)
        `).run(
          capturaId,
          tipoPeriodo,
          periodoId,
          enteId,
          fechaReferencia,
          periodoDesde,
          periodoHasta,
          usuarioId,
          idempotencyKey,
          auditHash,
          payloadJson,
          now,
          now
        );

        insertarIndicadores(capturaId);

        this.logCapturaHistory({
          capturaId,
          estadoAnterior: null,
          estadoNuevo: 'BORRADOR',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          comentario: `Borrador ${tipoPeriodo} creado por el operador del ente (${fechaReferencia}).`
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_REGISTRADA',
          actorId: usuarioId,
          actorRole: params.auditContext?.actorRole,
          sessionId: params.auditContext?.sessionId,
          entityType: 'registro_captura_periodica',
          entityId: capturaId,
          result: 'SUCCESS',
          details: { tipoPeriodo, fechaReferencia, enteId, indicadores: indicadores?.length || 0, estado: 'BORRADOR' }
        });

        return {
          success: true,
          estado: 'BORRADOR',
          tipoPeriodo,
          message: `Captura ${tipoPeriodo} ${capturaId} registrada como BORRADOR.`,
          id: capturaId
        };
      } catch (err: any) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return {
            success: true,
            duplicado: true,
            tipoPeriodo,
            message: `Idempotencia activada para la captura ${tipoPeriodo} de ${enteId} (${fechaReferencia}).`,
            id: capturaId
          };
        }
        throw err;
      }
    });
  }

  static getCapturaPeriodicaById(capturaId: string) {
    if (!capturaId || !capturaId.startsWith('CAP-DIARIA-') && !capturaId.startsWith('CAP-MENSUAL-')) {
      // Búsqueda explícita igualmente por si el identificador es personalizado.
    }
    const row = db.prepare('SELECT * FROM registros_captura_periodica WHERE id = ?').get(capturaId);
    return this.mapCapturaPeriodicaRow(row);
  }

  static getCapturaPeriodica(
    tipoPeriodo: 'DIARIA' | 'MENSUAL_DIRECTA',
    fechaReferencia: string,
    enteId: string
  ) {
    const row = db.prepare(`
      SELECT * FROM registros_captura_periodica
      WHERE tipo_periodo = ? AND fecha_referencia = ? AND ente_id = ?
    `).get(tipoPeriodo, fechaReferencia, enteId);
    return this.mapCapturaPeriodicaRow(row);
  }

  static getCapturasPeriodicas(filtros: {
    tipoPeriodo?: 'DIARIA' | 'MENSUAL_DIRECTA';
    enteId?: string;
    estado?: string;
    fechaReferencia?: string;
    fechaDesde?: string;
    fechaHasta?: string;
    ano?: number;
    mes?: number;
  } = {}) {
    const where: string[] = [];
    const values: any[] = [];

    if (filtros.tipoPeriodo) {
      where.push('tipo_periodo = ?');
      values.push(filtros.tipoPeriodo);
    }
    if (filtros.enteId) {
      where.push('ente_id = ?');
      values.push(filtros.enteId);
    }
    if (filtros.estado) {
      where.push('estado = ?');
      values.push(filtros.estado);
    }
    if (filtros.fechaReferencia) {
      where.push('fecha_referencia = ?');
      values.push(filtros.fechaReferencia);
    }
    if (filtros.fechaDesde) {
      where.push('fecha_referencia >= ?');
      values.push(filtros.fechaDesde);
    }
    if (filtros.fechaHasta) {
      where.push('fecha_referencia <= ?');
      values.push(filtros.fechaHasta);
    }
    if (filtros.ano !== undefined) {
      where.push('substr(fecha_referencia, 1, 4) = ?');
      values.push(String(filtros.ano));
    }
    if (filtros.mes !== undefined) {
      where.push('substr(fecha_referencia, 6, 2) = ?');
      values.push(String(filtros.mes).padStart(2, '0'));
    }

    const sql = `
      SELECT * FROM registros_captura_periodica
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY fecha_referencia DESC, ente_id ASC
    `;

    return (db.prepare(sql).all(...values) as any[]).map(row => this.mapCapturaPeriodicaRow(row));
  }

  static enviarCapturaPeriodicaARevision(params: {
    capturaId: string;
    actorId: string;
    actorRole?: string;
    sessionId?: string;
  }) {
    const { capturaId, actorId } = params;
    return withTransaction(() => {
      const captura = this.getCapturaPeriodicaById(capturaId);
      if (!captura) {
        return { success: false, message: 'La captura periódica indicada no existe.' };
      }
      if (!['BORRADOR', 'OBSERVADO', 'CORREGIDO'].includes(captura.estado)) {
        return {
          success: false,
          message: `Solo se puede enviar a revisión una captura en BORRADOR, OBSERVADO o CORREGIDO (actual: ${captura.estado}).`
        };
      }
      const enviadoAt = new Date().toISOString();
      db.prepare(`
        UPDATE registros_captura_periodica
        SET estado = 'EN_REVISION', enviado_por = ?, enviado_at = ?,
            version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(actorId, enviadoAt, enviadoAt, capturaId);

      this.logCapturaHistory({
        capturaId,
        estadoAnterior: captura.estado,
        estadoNuevo: 'EN_REVISION',
        actorId,
        actorRole: params.actorRole,
        comentario: `Captura ${captura.tipoPeriodo} enviada a revisión institucional.`
      });

      AuditService.logEvent({
        eventType: 'CAPTURA_ENVIADA_REVISION',
        actorId,
        actorRole: params.actorRole,
        sessionId: params.sessionId,
        entityType: 'registro_captura_periodica',
        entityId: capturaId,
        result: 'SUCCESS',
        details: {
          tipoPeriodo: captura.tipoPeriodo,
          fechaReferencia: captura.fechaReferencia,
          enteId: captura.enteId
        }
      });

      return {
        success: true,
        message: `Captura ${captura.tipoPeriodo} ${capturaId} enviada a revisión del coordinador del ente ${captura.enteId}.`,
        captura: this.getCapturaPeriodicaById(capturaId)
      };
    });
  }

  static revisarCapturaPeriodica(params: {
    capturaId: string;
    revisorId: string;
    revisorRole?: string;
    sessionId?: string;
    decision: 'APROBAR' | 'OBSERVAR';
    comentario?: string;
  }) {
    const { capturaId, revisorId, decision } = params;
    const comentario = String(params.comentario || '').trim();

    return withTransaction(() => {
      const captura = this.getCapturaPeriodicaById(capturaId);
      if (!captura) {
        return { success: false, message: 'La captura periódica indicada no existe.' };
      }
      if (captura.estado !== 'EN_REVISION') {
        return {
          success: false,
          message: `Solo se puede revisar una captura EN_REVISION (actual: ${captura.estado}).`
        };
      }
      if (captura.usuarioId === revisorId || captura.enviadoPor === revisorId) {
        return {
          success: false,
          message: 'Separación de funciones: el operador que capturó o envió la captura no puede revisarla ni aprobarla.'
        };
      }
      if (decision === 'OBSERVAR' && !comentario) {
        return { success: false, message: 'Debe indicar el motivo de la observación.' };
      }

      const revisadoAt = new Date().toISOString();

      if (decision === 'OBSERVAR') {
        db.prepare(`
          UPDATE registros_captura_periodica
          SET estado = 'OBSERVADO', revisado_por = ?, revisado_at = ?,
              observaciones = ?, version = version + 1, updated_at = ?
          WHERE id = ?
        `).run(revisorId, revisadoAt, comentario, revisadoAt, capturaId);

        this.logCapturaHistory({
          capturaId,
          estadoAnterior: captura.estado,
          estadoNuevo: 'OBSERVADO',
          actorId: revisorId,
          actorRole: params.revisorRole,
          comentario
        });

        AuditService.logEvent({
          eventType: 'CAPTURA_OBSERVADA',
          actorId: revisorId,
          actorRole: params.revisorRole,
          sessionId: params.sessionId,
          entityType: 'registro_captura_periodica',
          entityId: capturaId,
          result: 'SUCCESS',
          details: { tipoPeriodo: captura.tipoPeriodo, fechaReferencia: captura.fechaReferencia, enteId: captura.enteId, comentario }
        });

        return {
          success: true,
          message: `Captura ${captura.tipoPeriodo} ${capturaId} observada y devuelta al ente ${captura.enteId}.`,
          captura: this.getCapturaPeriodicaById(capturaId)
        };
      }

      db.prepare(`
        UPDATE registros_captura_periodica
        SET estado = 'APROBADO', revisado_por = ?, revisado_at = ?,
            aprobado_por = ?, aprobado_at = ?, observaciones = ?,
            version = version + 1, updated_at = ?
        WHERE id = ?
      `).run(revisorId, revisadoAt, revisorId, revisadoAt, comentario || null, revisadoAt, capturaId);

      this.logCapturaHistory({
        capturaId,
        estadoAnterior: captura.estado,
        estadoNuevo: 'APROBADO',
        actorId: revisorId,
        actorRole: params.revisorRole,
        comentario: comentario || 'Aprobación de carga definitiva.'
      });

      AuditService.logEvent({
        eventType: 'CAPTURA_APROBADA',
        actorId: revisorId,
        actorRole: params.revisorRole,
        sessionId: params.sessionId,
        entityType: 'registro_captura_periodica',
        entityId: capturaId,
        result: 'SUCCESS',
        details: { tipoPeriodo: captura.tipoPeriodo, fechaReferencia: captura.fechaReferencia, enteId: captura.enteId }
      });

      return {
        success: true,
        message: `Captura ${captura.tipoPeriodo} ${capturaId} APROBADA y cargada definitivamente para el ente ${captura.enteId}.`,
        captura: this.getCapturaPeriodicaById(capturaId)
      };
    });
  }

  // =========================================================================
  // GESTIÓN SOBERANA DE USUARIOS, FORMALIZACIÓN Y CREDENCIALES
  // =========================================================================

  /**
   * Inicializa la tabla de usuarios institucionales con datos semilla si está vacía
   */
  static seedUsuariosIfEmpty(): void {
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM usuarios_institucionales').get() as { cnt: number };
    if (countRow.cnt > 0) return;

    const stmt = db.prepare(`
      INSERT INTO usuarios_institucionales (
        id, cedula, nombre, apellido, email, telefono, telegram, ente_adscrito,
        cargo, dependencia, rol_sistema, raci_role, estado, nivel_acceso, permisos_modulos,
        estatus_enrolamiento, password_hash, password_salt, bound_device_id, bound_device_nombre,
        foto_perfil_url, fecha_enrolamiento, ultimo_acceso, avatar_bg
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;

    for (const u of INITIAL_USERS) {
      let enrolamiento: EnrollmentStatus = 'PRECARGADO';
      let passHash: string | null = null;
      let passSalt: string | null = null;
      let deviceId: string | null = null;
      let deviceNombre: string | null = null;
      let fechaEnr: string | null = null;

      // El primer SUPER_ADMIN solo se crea con una contraseña de bootstrap
      // explícita. No se aceptan credenciales por defecto.
      if (
        u.rolSistema === 'SUPER_ADMIN' &&
        bootstrapPassword &&
        bootstrapPassword.length >= 12
      ) {
        enrolamiento = 'PRECARGADO';
        const hashed = PasswordCryptoService.hashPassword(bootstrapPassword);
        passHash = hashed.hash;
        passSalt = hashed.salt;
        // Sin dispositivo vinculado: el primer ingreso debe formalizar el equipo.
        deviceId = null;
        deviceNombre = null;
        fechaEnr = null;
      }

      stmt.run(
        u.id,
        u.cedula,
        u.nombre,
        u.apellido,
        u.email,
        u.telefono,
        u.telegram || null,
        u.enteAdscrito,
        u.cargo,
        u.dependencia,
        u.rolSistema,
        u.raciRole,
        u.estado,
        u.nivelAcceso,
        JSON.stringify(u.permisosModulos),
        enrolamiento,
        passHash,
        passSalt,
        deviceId,
        deviceNombre,
        null,
        fechaEnr,
        u.ultimoAcceso,
        u.avatarBg || null
      );
    }

    // Los roles históricos se traducen a asignaciones RACI por ente.
    backfillLegacyEnteAssignments();
  }

  /**
   * Obtiene todos los usuarios institucionales con estatus de enrolamiento
   */
  static getUsuarios(): any[] {
    this.seedUsuariosIfEmpty();
    const rows = db.prepare('SELECT * FROM usuarios_institucionales ORDER BY id ASC').all() as any[];
    return rows.map(r => ({
      ...r,
      permisosModulos: JSON.parse(r.permisos_modulos || '[]'),
      estatusEnrolamiento: r.estatus_enrolamiento,
      boundDeviceId: r.bound_device_id,
      boundDeviceNombre: r.bound_device_nombre,
      fotoPerfilUrl: r.foto_perfil_url,
      fechaEnrolamiento: r.fecha_enrolamiento,
      ultimoAcceso: r.ultimo_acceso,
      intentosFallidos: r.intentos_fallidos,
      avatarBg: r.avatar_bg
    }));
  }

  /**
   * Busca un usuario por cédula, email o ID
   */
  static getUsuarioByIdentifier(term: string): any | null {
    this.seedUsuariosIfEmpty();
    const clean = term.trim().toLowerCase();
    if (!clean) return null;

    const cleanDigits = clean.replace(/\D/g, '');

    const users = db.prepare('SELECT * FROM usuarios_institucionales').all() as any[];
    const found = users.find(u => {
      const uDigits = u.cedula.replace(/\D/g, '');
      if (cleanDigits && uDigits === cleanDigits) return true;
      if (u.cedula.toLowerCase() === clean || u.cedula.toLowerCase() === `v-${clean}`) return true;
      if (u.email.toLowerCase() === clean) return true;
      if (u.id.toLowerCase() === clean) return true;
      return false;
    });

    if (!found) return null;

    return {
      ...found,
      permisosModulos: JSON.parse(found.permisos_modulos || '[]'),
      estatusEnrolamiento: found.estatus_enrolamiento,
      boundDeviceId: found.bound_device_id,
      boundDeviceNombre: found.bound_device_nombre,
      fotoPerfilUrl: found.foto_perfil_url,
      fechaEnrolamiento: found.fecha_enrolamiento,
      ultimoAcceso: found.ultimo_acceso,
      intentosFallidos: found.intentos_fallidos,
      avatarBg: found.avatar_bg
    };
  }

  /**
   * Formalización inicial multi-dispositivo de un usuario precargado.
   * Puede completar los datos faltantes de la ficha (cédula, teléfono, cargo y
   * dependencia) y consume la invitación de un solo uso cuando existe.
   */
  static formalizeUsuario(params: {
    userId: string;
    password: string;
    fotoPerfilUrl: string;
    boundDeviceId?: string | null;
    boundDeviceNombre?: string;
    cedula?: string;
    telefono?: string;
    cargo?: string;
    dependencia?: string;
  }): { success: boolean; message: string; user?: any } {
    this.seedUsuariosIfEmpty();
    const {
      userId,
      password,
      fotoPerfilUrl,
      boundDeviceId,
      boundDeviceNombre,
      cedula,
      telefono,
      cargo,
      dependencia
    } = params;

    const user = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
    if (!user) {
      return { success: false, message: 'Funcionario no encontrado para formalización.' };
    }

    if (user.estatus_enrolamiento !== 'PRECARGADO') {
      return {
        success: false,
        message: 'La cuenta ya se encuentra formalizada. Solicite un restablecimiento administrativo si necesita re-enrolarla.'
      };
    }

    const currentCedula = String(user.cedula || '');
    const placeholderCedula = currentCedula.toUpperCase().startsWith('PENDIENTE-');

    let finalCedula = currentCedula;
    if (cedula !== undefined && String(cedula).trim() !== '') {
      const normalized = normalizeCedula(cedula);
      if (!normalized) {
        return { success: false, message: 'La cédula ingresada no es válida. Use el formato V-12345678 o E-12345678.' };
      }

      const duplicate = db.prepare(
        'SELECT id FROM usuarios_institucionales WHERE lower(cedula) = lower(?) AND id <> ?'
      ).get(normalized, userId) as { id: string } | undefined;

      if (duplicate) {
        return { success: false, message: 'La cédula ya está registrada en otra cuenta institucional.' };
      }

      finalCedula = normalized;
    } else if (placeholderCedula) {
      return { success: false, message: 'Debe ingresar su cédula de identidad para completar la formalización.' };
    }

    const currentTelefono = String(user.telefono || '');
    const finalTelefono = telefono !== undefined && String(telefono).trim() !== ''
      ? String(telefono).trim()
      : currentTelefono;

    if (!finalTelefono || finalTelefono.toUpperCase() === 'PENDIENTE') {
      return { success: false, message: 'Debe ingresar un teléfono de contacto para completar la formalización.' };
    }

    const finalCargo = cargo !== undefined && String(cargo).trim() !== '' ? String(cargo).trim() : user.cargo;
    const finalDependencia = dependencia !== undefined && String(dependencia).trim() !== ''
      ? String(dependencia).trim()
      : user.dependencia;

    const { hash, salt } = PasswordCryptoService.hashPassword(password);
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    withTransaction(() => {
      db.prepare(`
        UPDATE usuarios_institucionales
        SET
          cedula = ?,
          telefono = ?,
          cargo = ?,
          dependencia = ?,
          estatus_enrolamiento = 'ENROLADO',
          password_hash = ?,
          password_salt = ?,
          bound_device_id = ?,
          bound_device_nombre = ?,
          foto_perfil_url = ?,
          fecha_enrolamiento = ?,
          formalization_invite_used_at = CASE
            WHEN formalization_invite_hash IS NOT NULL THEN datetime('now')
            ELSE formalization_invite_used_at
          END,
          intentos_fallidos = 0,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        finalCedula,
        finalTelefono,
        finalCargo,
        finalDependencia,
        hash,
        salt,
        boundDeviceId || null,
        boundDeviceNombre || null,
        fotoPerfilUrl,
        now,
        userId
      );
    });

    return {
      success: true,
      message: 'Formalización completada exitosamente.',
      user: this.getUsuarioByIdentifier(userId)
    };
  }

  /**
   * Agrupa las cuentas PRECARGADO con invitación vigente para el selector
   * público ente → funcionario. No expone correo, cédula ni teléfono.
   */
  static getPreloadedFormalizationGroups(): Array<{
    code: string;
    nombre: string;
    usuarios: Array<{ id: string; nombre: string; apellido: string; cargo: string }>;
  }> {
    const rows = db.prepare(`
      SELECT id, nombre, apellido, ente_adscrito, dependencia, cargo
      FROM usuarios_institucionales
      WHERE estatus_enrolamiento = 'PRECARGADO'
        AND formalization_invite_hash IS NOT NULL
        AND formalization_invite_used_at IS NULL
        AND formalization_invite_exp IS NOT NULL
        AND formalization_invite_exp > ?
      ORDER BY ente_adscrito ASC, apellido ASC, nombre ASC
    `).all(Date.now()) as Array<{
      id: string;
      nombre: string;
      apellido: string;
      ente_adscrito: string;
      dependencia: string;
      cargo: string;
    }>;

    const groups = new Map<string, {
      code: string;
      nombre: string;
      usuarios: Array<{ id: string; nombre: string; apellido: string; cargo: string }>;
    }>();

    for (const row of rows) {
      const code = row.ente_adscrito || 'SIN_ENTE';
      if (!groups.has(code)) {
        groups.set(code, {
          code,
          nombre: row.dependencia || code,
          usuarios: []
        });
      }
      groups.get(code)!.usuarios.push({
        id: row.id,
        nombre: row.nombre,
        apellido: row.apellido,
        cargo: row.cargo
      });
    }

    return Array.from(groups.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  /**
   * Verifica una invitación de formalización sin consumirla. El código se
   * compara por HMAC y se exige que la cuenta siga PRECARGADO y vigente.
   */
  static verifyFormalizationInvite(
    userId: string,
    inviteCode: string
  ): { success: boolean; error?: string; user?: any } {
    this.seedUsuariosIfEmpty();

    const user = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
    if (!user) {
      return { success: false, error: 'La cuenta seleccionada no existe.' };
    }

    if (user.estatus_enrolamiento !== 'PRECARGADO') {
      return { success: false, error: 'La cuenta ya no está pendiente de formalización.' };
    }

    if (!user.formalization_invite_hash || user.formalization_invite_used_at) {
      return { success: false, error: 'El código de invitación no es válido o ya fue utilizado.' };
    }

    if (!user.formalization_invite_exp || Number(user.formalization_invite_exp) <= Date.now()) {
      return { success: false, error: 'El código de invitación ha vencido. Solicite uno nuevo al administrador.' };
    }

    const expected = String(user.formalization_invite_hash).toLowerCase();
    const actual = hashFormalizationInvite(user.id, inviteCode).toLowerCase();

    if (!safeCompareHex(expected, actual)) {
      return { success: false, error: 'Código de invitación inválido.' };
    }

    return { success: true, user: this.getUsuarioByIdentifier(user.id) };
  }

  /**
   * Marca una invitación como utilizada (idempotente).
   */
  static markFormalizationInviteUsed(userId: string): void {
    db.prepare(`
      UPDATE usuarios_institucionales
      SET formalization_invite_used_at = COALESCE(formalization_invite_used_at, datetime('now')),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(userId);
  }

  // =========================================================================
  // SOLICITUDES PÚBLICAS DE REGISTRO
  // =========================================================================

  private static nextRegistrationRequestId(): string {
    const row = db.prepare(
      "SELECT id FROM solicitudes_registro ORDER BY id DESC LIMIT 1"
    ).get() as { id: string } | undefined;
    const last = row?.id ? Number(String(row.id).replace(/\D/g, '')) || 0 : 0;
    return `SOL-${String(last + 1).padStart(4, '0')}`;
  }

  private static nextUserId(): string {
    const row = db.prepare(
      "SELECT id FROM usuarios_institucionales WHERE id LIKE 'USR-%' ORDER BY id DESC LIMIT 1"
    ).get() as { id: string } | undefined;
    const last = row?.id ? Number(String(row.id).replace(/\D/g, '')) || 0 : 0;
    return `USR-${String(last + 1).padStart(3, '0')}`;
  }

  /**
   * Registra una solicitud pública. No crea la cuenta ni concede acceso.
   */
  static createRegistrationRequest(params: {
    enteAdscrito: string;
    nombre: string;
    apellido: string;
    cedula: string;
    email: string;
    telefono: string;
    cargo: string;
    dependencia?: string;
    password: string;
  }): { success: boolean; message: string; requestId?: string } {
    const ente = getRegistrationEnte(String(params.enteAdscrito || '').trim());
    if (!ente) {
      return { success: false, message: 'El ente seleccionado no está habilitado para registro.' };
    }

    const nombre = String(params.nombre || '').trim();
    const apellido = String(params.apellido || '').trim();
    const cargo = String(params.cargo || '').trim();
    const email = String(params.email || '').trim().toLowerCase();
    const telefono = String(params.telefono || '').trim();
    const cedula = normalizeCedula(params.cedula);
    const password = String(params.password || '');

    if (!nombre || !apellido || !cargo) {
      return { success: false, message: 'Complete nombre, apellido y cargo.' };
    }

    if (!cedula) {
      return { success: false, message: 'La cédula debe tener el formato V-12345678 o E-12345678.' };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, message: 'Ingrese un correo electrónico válido.' };
    }

    if (telefono.replace(/\D/g, '').length < 7) {
      return { success: false, message: 'Ingrese un teléfono de contacto válido.' };
    }

    if (password.length < 10) {
      return { success: false, message: 'La contraseña debe contener al menos 10 caracteres.' };
    }

    const existingUser = db.prepare(`
      SELECT id FROM usuarios_institucionales
      WHERE lower(email) = lower(?) OR lower(cedula) = lower(?)
    `).get(email, cedula) as { id: string } | undefined;

    if (existingUser) {
      return {
        success: false,
        message: 'Ya existe una cuenta con ese correo o cédula. Use la formalización por invitación o contacte al administrador.'
      };
    }

    const existingRequest = db.prepare(`
      SELECT id FROM solicitudes_registro
      WHERE estado = 'PENDIENTE' AND (lower(email) = lower(?) OR lower(cedula) = lower(?))
    `).get(email, cedula) as { id: string } | undefined;

    if (existingRequest) {
      return { success: false, message: 'Ya existe una solicitud pendiente con esos datos.' };
    }

    const requestId = this.nextRegistrationRequestId();
    const now = new Date().toISOString();
    const { hash, salt } = PasswordCryptoService.hashPassword(password);

    db.prepare(`
      INSERT INTO solicitudes_registro (
        id, ente_adscrito, nombre, apellido, cedula, email, telefono,
        cargo, dependencia, estado, password_hash, password_salt, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDIENTE', ?, ?, ?, ?)
    `).run(
      requestId,
      ente.id,
      nombre,
      apellido,
      cedula,
      email,
      telefono,
      cargo,
      String(params.dependencia || ente.nombre).trim() || ente.nombre,
      hash,
      salt,
      now,
      now
    );

    return {
      success: true,
      message: 'Solicitud registrada. Queda pendiente de revisión por el administrador institucional.',
      requestId
    };
  }

  static getRegistrationRequests(estado?: string): any[] {
    const rows = estado
      ? db.prepare(
          'SELECT * FROM solicitudes_registro WHERE estado = ? ORDER BY created_at DESC'
        ).all(estado) as any[]
      : db.prepare(
          'SELECT * FROM solicitudes_registro ORDER BY created_at DESC'
        ).all() as any[];

    return rows.map(row => {
      const { password_hash, password_salt, ...safe } = row;
      return safe;
    });
  }

  /**
   * Aprueba una solicitud pública: crea una cuenta ENROLADO lista para iniciar
   * sesión con la contraseña definida al solicitar el registro. No emite código
   * de formalización; los códigos quedan reservados para cuentas PRECARGADO
   * (precargas existentes y altas directas de SUPER_ADMIN).
   */
  static approveRegistrationRequest(
    requestId: string,
    reviewerId: string
  ): {
    success: boolean;
    message: string;
    user?: any;
  } {
    const request = db.prepare(
      'SELECT * FROM solicitudes_registro WHERE id = ?'
    ).get(requestId) as any;

    if (!request) {
      return { success: false, message: 'La solicitud no existe.' };
    }

    if (request.estado !== 'PENDIENTE') {
      return { success: false, message: 'La solicitud ya fue revisada.' };
    }

    const ente = getRegistrationEnte(request.ente_adscrito);
    if (!ente) {
      return { success: false, message: 'El ente de la solicitud no está habilitado.' };
    }

    if (!request.password_hash || !request.password_salt) {
      return {
        success: false,
        message: 'La solicitud no registra contraseña. Rechácela y solicite un nuevo registro para poder aprobarla.'
      };
    }

    const duplicate = db.prepare(`
      SELECT id FROM usuarios_institucionales
      WHERE lower(email) = lower(?) OR lower(cedula) = lower(?)
    `).get(request.email, request.cedula) as { id: string } | undefined;

    if (duplicate) {
      return {
        success: false,
        message: 'Ya existe una cuenta con el correo o la cédula de esta solicitud. Revise el directorio antes de aprobar.'
      };
    }

    const userId = this.nextUserId();
    const now = new Date().toISOString();
    const avatarPalette = [
      'bg-blue-700 text-white border-blue-500',
      'bg-emerald-700 text-white border-emerald-500',
      'bg-indigo-700 text-white border-indigo-500',
      'bg-teal-700 text-white border-teal-500',
      'bg-cyan-700 text-white border-cyan-500',
      'bg-amber-700 text-white border-amber-500',
      'bg-rose-700 text-white border-rose-500'
    ];
    const avatarBg = avatarPalette[Number(userId.replace(/\D/g, '')) % avatarPalette.length];

    withTransaction(() => {
      db.prepare(`
        INSERT INTO usuarios_institucionales (
          id, cedula, nombre, apellido, email, telefono, telegram, ente_adscrito,
          cargo, dependencia, rol_sistema, raci_role, estado, nivel_acceso, permisos_modulos,
          estatus_enrolamiento, password_hash, password_salt, bound_device_id, bound_device_nombre,
          foto_perfil_url, fecha_enrolamiento, ultimo_acceso, avatar_bg,
          formalization_invite_hash, formalization_invite_exp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        request.cedula,
        request.nombre,
        request.apellido,
        request.email,
        request.telefono,
        null,
        ente.id,
        request.cargo,
        request.dependencia || ente.nombre,
        'SALA_OPERATIVA_ENTE',
        'DIRECTOR_OPERACIONES',
        'ACTIVO',
        'CAPTURA_EDICION',
        JSON.stringify(defaultPermissionsForEnte(ente)),
        'ENROLADO',
        request.password_hash,
        request.password_salt,
        null,
        null,
        null,
        now,
        null,
        avatarBg,
        null,
        null
      );

      db.prepare(`
        UPDATE solicitudes_registro
        SET estado = 'APROBADA', reviewed_by = ?, reviewed_at = ?, updated_at = ?
        WHERE id = ?
      `).run(reviewerId, now, now, requestId);

      // La cuenta aprobada nace como operador RACI de su ente.
      backfillLegacyEnteAssignments();
    });

    return {
      success: true,
      message: `Solicitud aprobada. Cuenta ${userId} creada y habilitada para iniciar sesión con la contraseña registrada.`,
      user: this.getUsuarioByIdentifier(userId)
    };
  }

  /**
   * Alta administrativa directa: crea una cuenta PRECARGADO y una invitación
   * de formalización de un solo uso. Opcionalmente registra una contraseña
   * provisional (scrypt) que el funcionario deberá reemplazar al formalizar.
   */
  static adminCreatePreloadedUser(params: {
    enteAdscrito: string;
    nombre: string;
    apellido: string;
    cedula: string;
    email: string;
    telefono: string;
    telegram?: string;
    cargo: string;
    dependencia?: string;
    rolSistema?: string;
    raciRole?: string;
    estado?: string;
    nivelAcceso?: string;
    permisosModulos?: string[];
    initialPassword?: string | null;
  }): {
    success: boolean;
    message: string;
    user?: any;
    inviteCode?: string;
    inviteExpiresAt?: string;
  } {
    this.seedUsuariosIfEmpty();

    const ente = getProvisioningEnte(String(params.enteAdscrito || '').trim());
    if (!ente) {
      return { success: false, message: 'El ente seleccionado no está habilitado para alta administrativa.' };
    }

    const nombre = String(params.nombre || '').trim();
    const apellido = String(params.apellido || '').trim();
    const cargo = String(params.cargo || '').trim();
    const email = String(params.email || '').trim().toLowerCase();
    const telefono = String(params.telefono || '').trim();
    const cedula = normalizeCedula(params.cedula);

    if (!nombre || !apellido || !cargo) {
      return { success: false, message: 'Complete nombre, apellido y cargo.' };
    }
    if (!cedula) {
      return { success: false, message: 'La cédula debe tener el formato V-12345678 o E-12345678.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, message: 'Ingrese un correo electrónico válido.' };
    }
    if (telefono.replace(/\D/g, '').length < 7) {
      return { success: false, message: 'Ingrese un teléfono de contacto válido.' };
    }

    const rolSistema = String(params.rolSistema || 'SALA_OPERATIVA_ENTE').trim();
    if (!ADMIN_ALLOWED_SYSTEM_ROLES.has(rolSistema)) {
      return { success: false, message: 'El rol de sistema seleccionado no es válido.' };
    }

    const raciRole = String(params.raciRole || 'DIRECTOR_OPERACIONES').trim();
    if (!ADMIN_ALLOWED_RACI_ROLES.has(raciRole)) {
      return { success: false, message: 'El rol RACI seleccionado no es válido.' };
    }

    const estado = String(params.estado || 'ACTIVO').trim();
    if (!ADMIN_ALLOWED_STATES.has(estado)) {
      return { success: false, message: 'El estado de cuenta seleccionado no es válido.' };
    }

    const nivelAcceso = String(params.nivelAcceso || 'CAPTURA_EDICION').trim();
    if (!ADMIN_ALLOWED_ACCESS_LEVELS.has(nivelAcceso)) {
      return { success: false, message: 'El nivel de acceso seleccionado no es válido.' };
    }

    if (params.permisosModulos !== undefined && !Array.isArray(params.permisosModulos)) {
      return { success: false, message: 'La lista de permisos por módulo no es válida.' };
    }
    const rawPermissions = params.permisosModulos !== undefined
      ? params.permisosModulos
      : defaultPermissionsForEnte(ente);
    const permisosModulos = Array.from(
      new Set(rawPermissions.map(modulo => String(modulo || '').trim()).filter(Boolean))
    );
    if (permisosModulos.some(modulo => !ADMIN_ALLOWED_MODULES.has(modulo))) {
      return { success: false, message: 'La lista de permisos contiene un módulo no reconocido.' };
    }

    const initialPassword = params.initialPassword ? String(params.initialPassword) : null;
    if (initialPassword && initialPassword.length < 10) {
      return { success: false, message: 'La contraseña provisional debe contener al menos 10 caracteres.' };
    }

    const duplicate = db.prepare(`
      SELECT id FROM usuarios_institucionales
      WHERE lower(email) = lower(?) OR lower(cedula) = lower(?)
    `).get(email, cedula) as { id: string } | undefined;
    if (duplicate) {
      return {
        success: false,
        message: 'Ya existe una cuenta con ese correo o cédula. Revise el directorio antes de registrar.'
      };
    }

    const pendingRequest = db.prepare(`
      SELECT id FROM solicitudes_registro
      WHERE estado = 'PENDIENTE' AND (lower(email) = lower(?) OR lower(cedula) = lower(?))
    `).get(email, cedula) as { id: string } | undefined;
    if (pendingRequest) {
      return {
        success: false,
        message: 'Existe una solicitud pendiente con esos datos. Apruébela en Solicitudes de Registro para evitar duplicados.'
      };
    }

    const userId = this.nextUserId();
    const inviteCode = generateFormalizationInviteCode();
    const inviteHash = hashFormalizationInvite(userId, inviteCode);
    const inviteExpiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const avatarPalette = [
      'bg-blue-700 text-white border-blue-500',
      'bg-emerald-700 text-white border-emerald-500',
      'bg-indigo-700 text-white border-indigo-500',
      'bg-teal-700 text-white border-teal-500',
      'bg-cyan-700 text-white border-cyan-500',
      'bg-amber-700 text-white border-amber-500',
      'bg-rose-700 text-white border-rose-500'
    ];
    const avatarBg = avatarPalette[Number(userId.replace(/\D/g, '')) % avatarPalette.length];

    let passwordHash: string | null = null;
    let passwordSalt: string | null = null;
    if (initialPassword) {
      const hashed = PasswordCryptoService.hashPassword(initialPassword);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    const dependencia = String(params.dependencia || '').trim() || ente.nombre;
    const telegram = String(params.telegram || '').trim() || null;

    withTransaction(() => {
      db.prepare(`
        INSERT INTO usuarios_institucionales (
          id, cedula, nombre, apellido, email, telefono, telegram, ente_adscrito,
          cargo, dependencia, rol_sistema, raci_role, estado, nivel_acceso, permisos_modulos,
          estatus_enrolamiento, password_hash, password_salt, bound_device_id, bound_device_nombre,
          foto_perfil_url, fecha_enrolamiento, ultimo_acceso, avatar_bg,
          formalization_invite_hash, formalization_invite_exp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userId,
        cedula,
        nombre,
        apellido,
        email,
        telefono,
        telegram,
        ente.id,
        cargo,
        dependencia,
        rolSistema,
        raciRole,
        estado,
        nivelAcceso,
        JSON.stringify(permisosModulos),
        'PRECARGADO',
        passwordHash,
        passwordSalt,
        null,
        null,
        null,
        null,
        null,
        avatarBg,
        inviteHash,
        inviteExpiresAt
      );

      // Alta de la cuenta con asignación RACI heredada según su rol de sistema.
      backfillLegacyEnteAssignments();
    });

    return {
      success: true,
      message: `Funcionario ${nombre} ${apellido} registrado como ${userId} en estado PRECARGADO.`,
      user: this.getUsuarioByIdentifier(userId),
      inviteCode,
      inviteExpiresAt: new Date(inviteExpiresAt).toISOString()
    };
  }

  /**
   * Edición administrativa persistente de un funcionario. No modifica la
   * contraseña (se gestiona con adminSetPassword) ni el enrolamiento.
   * Informa si cambiaron atributos de seguridad para revocar sesiones activas.
   */
  static adminUpdateUser(
    userId: string,
    params: {
      enteAdscrito?: string;
      nombre?: string;
      apellido?: string;
      cedula?: string;
      email?: string;
      telefono?: string;
      telegram?: string;
      cargo?: string;
      dependencia?: string;
      rolSistema?: string;
      raciRole?: string;
      estado?: string;
      nivelAcceso?: string;
      permisosModulos?: string[];
    },
    actorId?: string
  ): {
    success: boolean;
    message: string;
    user?: any;
    securityChanged?: boolean;
    changedFields?: string[];
  } {
    this.seedUsuariosIfEmpty();
    const id = String(userId || '').trim();
    const current = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(id) as any;
    if (!current) {
      return { success: false, message: 'Funcionario no encontrado.' };
    }

    const ente = getProvisioningEnte(String(params.enteAdscrito ?? current.ente_adscrito ?? '').trim());
    if (!ente) {
      return { success: false, message: 'El ente seleccionado no está habilitado para alta administrativa.' };
    }

    const nombre = String(params.nombre ?? current.nombre ?? '').trim();
    const apellido = String(params.apellido ?? current.apellido ?? '').trim();
    const cargo = String(params.cargo ?? current.cargo ?? '').trim();
    const email = String(params.email ?? current.email ?? '').trim().toLowerCase();
    const telefono = String(params.telefono ?? current.telefono ?? '').trim();
    const cedula = normalizeCedula(params.cedula ?? current.cedula);

    if (!nombre || !apellido || !cargo) {
      return { success: false, message: 'Complete nombre, apellido y cargo.' };
    }
    if (!cedula) {
      return { success: false, message: 'La cédula debe tener el formato V-12345678 o E-12345678.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { success: false, message: 'Ingrese un correo electrónico válido.' };
    }
    if (telefono.replace(/\D/g, '').length < 7) {
      return { success: false, message: 'Ingrese un teléfono de contacto válido.' };
    }

    const rolSistema = String(params.rolSistema ?? current.rol_sistema ?? '').trim();
    if (!ADMIN_ALLOWED_SYSTEM_ROLES.has(rolSistema)) {
      return { success: false, message: 'El rol de sistema seleccionado no es válido.' };
    }

    const raciRole = String(params.raciRole ?? current.raci_role ?? '').trim();
    if (!ADMIN_ALLOWED_RACI_ROLES.has(raciRole)) {
      return { success: false, message: 'El rol RACI seleccionado no es válido.' };
    }

    const estado = String(params.estado ?? current.estado ?? '').trim();
    if (!ADMIN_ALLOWED_STATES.has(estado)) {
      return { success: false, message: 'El estado de cuenta seleccionado no es válido.' };
    }

    const nivelAcceso = String(params.nivelAcceso ?? current.nivel_acceso ?? '').trim();
    if (!ADMIN_ALLOWED_ACCESS_LEVELS.has(nivelAcceso)) {
      return { success: false, message: 'El nivel de acceso seleccionado no es válido.' };
    }

    const currentPermissions = (() => {
      try {
        const parsed = JSON.parse(current.permisos_modulos || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })();
    if (params.permisosModulos !== undefined && !Array.isArray(params.permisosModulos)) {
      return { success: false, message: 'La lista de permisos por módulo no es válida.' };
    }
    const permisosModulos: string[] = Array.from(
      new Set(
        (params.permisosModulos !== undefined ? params.permisosModulos : currentPermissions)
          .map(modulo => String(modulo || '').trim())
          .filter(Boolean)
      )
    );
    if (permisosModulos.some(modulo => !ADMIN_ALLOWED_MODULES.has(modulo))) {
      return { success: false, message: 'La lista de permisos contiene un módulo no reconocido.' };
    }

    const duplicate = db.prepare(`
      SELECT id FROM usuarios_institucionales
      WHERE id <> ? AND (lower(email) = lower(?) OR lower(cedula) = lower(?))
    `).get(id, email, cedula) as { id: string } | undefined;
    if (duplicate) {
      return {
        success: false,
        message: 'Ya existe otra cuenta con ese correo o cédula. Revise el directorio antes de guardar.'
      };
    }

    const securityFields = [
      'ente_adscrito',
      'rol_sistema',
      'raci_role',
      'estado',
      'nivel_acceso',
      'permisos_modulos'
    ];
    const canonicalPerms = (values: string[]) => JSON.stringify([...values].sort());
    const changedFields: string[] = [];
    if (String(current.nombre || '') !== nombre) changedFields.push('nombre');
    if (String(current.apellido || '') !== apellido) changedFields.push('apellido');
    if (String(current.cedula || '') !== cedula) changedFields.push('cedula');
    if (String(current.email || '') !== email) changedFields.push('email');
    if (String(current.telefono || '') !== telefono) changedFields.push('telefono');
    if (String(current.telegram || '') !== String(params.telegram ?? current.telegram ?? '').trim()) changedFields.push('telegram');
    if (String(current.ente_adscrito || '') !== ente.id) changedFields.push('ente_adscrito');
    if (String(current.cargo || '') !== cargo) changedFields.push('cargo');
    if (String(current.dependencia || '') !== (String(params.dependencia ?? current.dependencia ?? '').trim() || ente.nombre)) changedFields.push('dependencia');
    if (String(current.rol_sistema || '') !== rolSistema) changedFields.push('rol_sistema');
    if (String(current.raci_role || '') !== raciRole) changedFields.push('raci_role');
    if (String(current.estado || '') !== estado) changedFields.push('estado');
    if (String(current.nivel_acceso || '') !== nivelAcceso) changedFields.push('nivel_acceso');
    if (canonicalPerms(currentPermissions) !== canonicalPerms(permisosModulos)) changedFields.push('permisos_modulos');

    const securityChanged = changedFields.some(field => securityFields.includes(field));

    if (actorId && String(actorId) === id && securityChanged) {
      return {
        success: false,
        message: 'No puede modificar sus propios privilegios o estado desde esta sesión. Solicite el cambio a otro SUPER_ADMIN.'
      };
    }

    if (
      String(current.rol_sistema || '') === 'SUPER_ADMIN' &&
      String(current.estado || '') === 'ACTIVO' &&
      (rolSistema !== 'SUPER_ADMIN' || estado !== 'ACTIVO')
    ) {
      const others = db.prepare(`
        SELECT COUNT(*) AS count FROM usuarios_institucionales
        WHERE rol_sistema = 'SUPER_ADMIN' AND estado = 'ACTIVO' AND id <> ?
      `).get(id) as { count: number };
      if (!others || Number(others.count) === 0) {
        return {
          success: false,
          message: 'Debe permanecer al menos un SUPER_ADMIN activo en el sistema.'
        };
      }
    }

    const telegram = String(params.telegram ?? current.telegram ?? '').trim() || null;
    const dependencia =
      String(params.dependencia ?? current.dependencia ?? '').trim() || ente.nombre;

    withTransaction(() => {
      db.prepare(`
        UPDATE usuarios_institucionales
        SET cedula = ?,
            nombre = ?,
            apellido = ?,
            email = ?,
            telefono = ?,
            telegram = ?,
            ente_adscrito = ?,
            cargo = ?,
            dependencia = ?,
            rol_sistema = ?,
            raci_role = ?,
            estado = ?,
            nivel_acceso = ?,
            permisos_modulos = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(
        cedula,
        nombre,
        apellido,
        email,
        telefono,
        telegram,
        ente.id,
        cargo,
        dependencia,
        rolSistema,
        raciRole,
        estado,
        nivelAcceso,
        JSON.stringify(permisosModulos),
        id
      );
    });

    return {
      success: true,
      message: `Funcionario ${nombre} ${apellido} actualizado correctamente.`,
      user: this.getUsuarioByIdentifier(id),
      securityChanged,
      changedFields
    };
  }

  static rejectRegistrationRequest(
    requestId: string,
    reviewerId: string,
    motivo: string
  ): { success: boolean; message: string } {
    const now = new Date().toISOString();
    const info = db.prepare(`
      UPDATE solicitudes_registro
      SET estado = 'RECHAZADA', motivo_rechazo = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ? AND estado = 'PENDIENTE'
    `).run(String(motivo || 'Sin motivo indicado').slice(0, 500), reviewerId, now, now, requestId);

    if (!info.changes) {
      return { success: false, message: 'La solicitud no existe o ya fue revisada.' };
    }

    return { success: true, message: 'Solicitud rechazada.' };
  }


  /**
   * Paso 1 de Recuperación: verificación de identidad con cédula y datos de nómina (email o teléfono)
   */
  static requestPasswordRecovery(cedula: string, emailOrPhone: string, serverSecret: string): {
    success: boolean;
    message: string;
    recoveryCode?: string;
    recoveryToken?: string;
    exp?: number;
  } {
    this.seedUsuariosIfEmpty();
    const cleanCed = cedula.trim().toLowerCase();
    const cleanDigits = cleanCed.replace(/\D/g, '');
    const cleanContact = emailOrPhone.trim().toLowerCase();

    const users = db.prepare('SELECT * FROM usuarios_institucionales').all() as any[];
    const user = users.find(u => {
      const uDigits = u.cedula.replace(/\D/g, '');
      return (cleanDigits && uDigits === cleanDigits) || u.cedula.toLowerCase() === cleanCed;
    });

    if (!user) {
      return { success: false, message: 'Cédula no encontrada en el registro de nómina.' };
    }

    // Verificar coincidencia exacta con correo o teléfono institucional registrado
    const emailMatch = user.email.toLowerCase() === cleanContact;
    const phoneClean = user.telefono.replace(/\D/g, '');
    const inputPhoneClean = cleanContact.replace(/\D/g, '');
    const phoneMatch = !!phoneClean && !!inputPhoneClean && phoneClean === inputPhoneClean;

    if (!emailMatch && !phoneMatch) {
      return {
        success: false,
        message: 'Los datos de contacto provistos no coinciden con el registro oficial de este funcionario.'
      };
    }

    const recoveryCode = PasswordCryptoService.generateRecoveryOTP();
    const { token, exp } = PasswordCryptoService.generateRecoveryToken(user.cedula, serverSecret, 15);

    db.prepare(`
      UPDATE usuarios_institucionales
      SET recovery_code = ?, recovery_token_exp = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(recoveryCode, exp, user.id);

    return {
      success: true,
      message: `Código de verificación emitido exitosamente. Válido por 15 minutos.`,
      recoveryCode, // En producción se envía por SMS/Email soberano
      recoveryToken: token,
      exp
    };
  }

  /**
   * Paso 2 de Recuperación: validación de token/código OTP y reasignación de contraseña institucional
   */
  static resetPasswordWithRecovery(params: {
    cedula: string;
    recoveryCode: string;
    newPassword: string;
    recoveryToken: string;
    serverSecret: string;
  }): { success: boolean; message: string } {
    this.seedUsuariosIfEmpty();
    const { cedula, recoveryCode, newPassword, recoveryToken, serverSecret } = params;

    const tokenVerification = PasswordCryptoService.verifyRecoveryToken(recoveryToken, serverSecret);
    if (!tokenVerification.valid) {
      return { success: false, message: tokenVerification.error || 'Token inválido o expirado.' };
    }

    const cleanCed = cedula.trim().toLowerCase();
    const cleanDigits = cleanCed.replace(/\D/g, '');

    const users = db.prepare('SELECT * FROM usuarios_institucionales').all() as any[];
    const user = users.find(u => {
      const uDigits = u.cedula.replace(/\D/g, '');
      return (cleanDigits && uDigits === cleanDigits) || u.cedula.toLowerCase() === cleanCed;
    });

    if (!user) {
      return { success: false, message: 'Funcionario no encontrado.' };
    }

    if (!user.recovery_code || user.recovery_code !== recoveryCode.trim()) {
      return { success: false, message: 'El código de seguridad ingresado es incorrecto.' };
    }

    if (!user.recovery_token_exp || Date.now() > user.recovery_token_exp) {
      return { success: false, message: 'El código de recuperación ha expirado.' };
    }

    const { hash, salt } = PasswordCryptoService.hashPassword(newPassword);

    db.prepare(`
      UPDATE usuarios_institucionales
      SET 
        password_hash = ?,
        password_salt = ?,
        recovery_code = NULL,
        recovery_token_exp = NULL,
        estado = CASE WHEN estado = 'BLOQUEADO' THEN 'ACTIVO' ELSE estado END,
        intentos_fallidos = 0,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(hash, salt, user.id);

    return {
      success: true,
      message: 'Contraseña institucional reasignada exitosamente con hashing scrypt. Puede iniciar sesión.'
    };
  }

  /**
   * Panel Administrativo: Asignación manual de contraseña por directores/administradores
   */
  static adminSetPassword(userId: string, newPassword: string): { success: boolean; message: string } {
    this.seedUsuariosIfEmpty();
    const user = db.prepare('SELECT id, nombre, apellido FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
    if (!user) {
      return { success: false, message: 'Funcionario no encontrado.' };
    }

    const { hash, salt } = PasswordCryptoService.hashPassword(newPassword);

    db.prepare(`
      UPDATE usuarios_institucionales
      SET 
        password_hash = ?,
        password_salt = ?,
        estado = 'ACTIVO',
        intentos_fallidos = 0,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(hash, salt, userId);

    return {
      success: true,
      message: `Contraseña actualizada para ${user.nombre} ${user.apellido}.`
    };
  }

  /**
   * Panel Administrativo: Restablecimiento de funcionario a estatus PRECARGADO para forzar enrolamiento inicial
   */
  static adminResetToPrecargado(userId: string): { success: boolean; message: string } {
    this.seedUsuariosIfEmpty();
    const user = db.prepare('SELECT id, nombre, apellido FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
    if (!user) {
      return { success: false, message: 'Funcionario no encontrado.' };
    }

    db.prepare(`
      UPDATE usuarios_institucionales
      SET 
        estatus_enrolamiento = 'PRECARGADO',
        password_hash = NULL,
        password_salt = NULL,
        bound_device_id = NULL,
        bound_device_nombre = NULL,
        foto_perfil_url = NULL,
        fecha_enrolamiento = NULL,
        intentos_fallidos = 0,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(userId);

    return {
      success: true,
      message: `Funcionario ${user.nombre} ${user.apellido} restablecido al estatus PRECARGADO. Se forzará la formalización de dispositivo y foto en su próximo ingreso.`
    };
  }

  /**
   * Registra un intento fallido y bloquea la cuenta tras cinco intentos.
   */
  static registerFailedLogin(userId: string, maxAttempts = 5): { bloqueado: boolean } {
    const row = db.prepare('SELECT intentos_fallidos FROM usuarios_institucionales WHERE id = ?')
      .get(userId) as { intentos_fallidos: number } | undefined;
    if (!row) return { bloqueado: false };

    const attempts = (row.intentos_fallidos || 0) + 1;
    const bloqueado = attempts >= maxAttempts;
    db.prepare(`
      UPDATE usuarios_institucionales
      SET intentos_fallidos = ?,
          estado = CASE WHEN ? THEN 'BLOQUEADO' ELSE estado END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(attempts, bloqueado ? 1 : 0, userId);

    return { bloqueado };
  }

  /**
   * Reinicia el contador de intentos y registra el último acceso.
   */
  static registerSuccessfulLogin(userId: string): void {
    db.prepare(`
      UPDATE usuarios_institucionales
      SET intentos_fallidos = 0,
          ultimo_acceso = datetime('now'),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(userId);
  }

  /**
   * Invalida credenciales históricas conocidas (admin123, mppci2026, 123456).
   * Se ejecuta una sola vez sobre bases preexistentes para eliminar los seeds
   * inseguros de versiones anteriores.
   */
  static invalidateKnownDefaultCredentials(): void {
    const migrationKey = 'security_migration_default_creds_v1';
    const done = db.prepare('SELECT value FROM system_state WHERE key = ?').get(migrationKey);
    if (done) return;

    const defaults = ['admin123', 'mppci2026', '123456'];
    const users = db.prepare(`
      SELECT id, password_hash, password_salt
      FROM usuarios_institucionales
      WHERE password_hash IS NOT NULL AND password_salt IS NOT NULL
    `).all() as Array<{ id: string; password_hash: string; password_salt: string }>;

    for (const user of users) {
      const usesDefault = defaults.some(secret =>
        PasswordCryptoService.verifyPassword(secret, user.password_hash, user.password_salt)
      );
      if (usesDefault) {
        db.prepare(`
          UPDATE usuarios_institucionales
          SET password_hash = NULL,
              password_salt = NULL,
              estatus_enrolamiento = 'PRECARGADO',
              bound_device_id = NULL,
              bound_device_nombre = NULL,
              intentos_fallidos = 0,
              updated_at = datetime('now')
          WHERE id = ?
        `).run(user.id);
      }
    }

    db.prepare(`
      INSERT INTO system_state (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(migrationKey, new Date().toISOString());
  }
}
