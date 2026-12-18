/**
 * Calendario institucional de periodos de captura (SGDO-VSCC).
 *
 * Zona horaria oficial: America/Caracas (VET, UTC-4).
 * Reglas aprobadas:
 *  - DIARIA: todos los días, únicamente la fecha en curso, hasta las 23:59.
 *  - SEMANAL: únicamente los viernes, hasta las 23:59.
 *  - MENSUAL_DIRECTA: únicamente el último viernes del mes, hasta las 23:59.
 */

export const INSTITUTIONAL_TIMEZONE = 'America/Caracas';
export const INSTITUTIONAL_TIMEZONE_LABEL = 'America/Caracas (VET UTC-4)';
export const DAILY_DEADLINE = '23:59:59';

export type CapturePeriodType = 'DIARIA' | 'SEMANAL' | 'MENSUAL_DIRECTA';

export interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dateIso: string;
  timeHHmm: string;
  weekdayShort: string;
  weekdayName: string;
}

export interface EpiWeekInfo {
  semana: number;
  ano: number;
  periodoDesde: string;
  periodoHasta: string;
  viernesReferencia: string;
}

export interface MonthWeekInfo extends EpiWeekInfo {
  viernes: string;
}

export interface CalendarWindowInfo {
  tipo: CapturePeriodType;
  habilitada: boolean;
  fechaReferencia: string;
  periodoDesde: string;
  periodoHasta: string;
  fechaLimite: string;
  mensaje: string;
}

export interface CalendarSnapshot {
  zonaHoraria: string;
  fechaActual: string;
  horaActual: string;
  diaSemana: string;
  esViernes: boolean;
  esUltimoViernesDelMes: boolean;
  semanaActual: EpiWeekInfo;
  mesActual: { ano: number; mes: number; ultimoViernes: string };
  ventanas: Record<CapturePeriodType, CalendarWindowInfo>;
  semanasDelMes: MonthWeekInfo[];
}

export interface WindowValidationResult {
  allowed: boolean;
  code?: 'FUERA_DE_VENTANA' | 'FECHA_FUTURA' | 'FECHA_INVALIDA' | 'TIPO_INVALIDO';
  message: string;
}

const WEEKDAY_NAMES: Record<string, string> = {
  Sun: 'Domingo',
  Mon: 'Lunes',
  Tue: 'Martes',
  Wed: 'Miércoles',
  Thu: 'Jueves',
  Fri: 'Viernes',
  Sat: 'Sábado'
};

const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d, 12));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function weekdayOfIsoDate(value: string): number {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function addDaysIso(value: string, days: number): string {
  const [y, m, d] = value.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days, 12));
  return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
}

function epiWeek1StartUtc(year: number): number {
  const jan1 = new Date(Date.UTC(year, 0, 1, 12));
  const jan1Dow = jan1.getUTCDay();
  if (jan1Dow <= 3) {
    return Date.UTC(year, 0, 1 - jan1Dow, 12);
  }
  return Date.UTC(year, 0, 1 + (7 - jan1Dow), 12);
}

/**
 * Calcula la semana epidemiológica OPS/OMS (Domingo a Sábado) de una fecha ISO.
 */
export function getEpiWeekForIsoDate(dateIso: string): EpiWeekInfo {
  const [y, m, d] = dateIso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const dow = date.getUTCDay();
  const sundayMs = Date.UTC(y, m - 1, d - dow, 12);

  let epiAno = y;
  let epiStart = epiWeek1StartUtc(y);
  if (sundayMs < epiStart) {
    epiAno = y - 1;
    epiStart = epiWeek1StartUtc(epiAno);
  } else if (sundayMs >= epiWeek1StartUtc(y + 1)) {
    epiAno = y + 1;
    epiStart = epiWeek1StartUtc(epiAno);
  }

  const semana = Math.floor((sundayMs - epiStart) / (7 * DAY_MS)) + 1;
  const sundayIso = new Date(sundayMs).toISOString().slice(0, 10);

  return {
    semana,
    ano: epiAno,
    periodoDesde: sundayIso,
    periodoHasta: addDaysIso(sundayIso, 6),
    viernesReferencia: addDaysIso(sundayIso, 5)
  };
}

export function getIsoRangeForEpiWeek(
  semana: number,
  ano: number
): { periodoDesde: string; periodoHasta: string; viernesReferencia: string } {
  const startMs = epiWeek1StartUtc(ano) + (semana - 1) * 7 * DAY_MS;
  const sundayIso = new Date(startMs).toISOString().slice(0, 10);
  return {
    periodoDesde: sundayIso,
    periodoHasta: addDaysIso(sundayIso, 6),
    viernesReferencia: addDaysIso(sundayIso, 5)
  };
}

export function getLastFridayOfMonth(year: number, month: number): string {
  const lastDay = getDaysInMonth(year, month);
  for (let day = lastDay; day >= 1; day -= 1) {
    const iso = `${year}-${pad2(month)}-${pad2(day)}`;
    if (weekdayOfIsoDate(iso) === 5) return iso;
  }
  return `${year}-${pad2(month)}-${pad2(lastDay)}`;
}

export function isLastFridayOfMonth(dateIso: string): boolean {
  if (!isValidIsoDate(dateIso)) return false;
  if (weekdayOfIsoDate(dateIso) !== 5) return false;
  const [y, m] = dateIso.split('-').map(Number);
  return getLastFridayOfMonth(y, m) === dateIso;
}

/**
 * Devuelve las semanas epidemiológicas del mes (una por cada viernes del mes).
 */
export function getWeeksOfMonth(year: number, month: number): MonthWeekInfo[] {
  const days = getDaysInMonth(year, month);
  const seen = new Set<string>();
  const weeks: MonthWeekInfo[] = [];

  for (let day = 1; day <= days; day += 1) {
    const iso = `${year}-${pad2(month)}-${pad2(day)}`;
    if (weekdayOfIsoDate(iso) !== 5) continue;
    const info = getEpiWeekForIsoDate(iso);
    const key = `${info.ano}-W${info.semana}`;
    if (seen.has(key)) continue;
    seen.add(key);
    weeks.push({ ...info, viernes: iso });
  }

  return weeks.sort((a, b) => a.viernes.localeCompare(b.viernes));
}

export class PeriodCalendarService {
  /**
   * Reloj institucional. En pruebas permite fijar la fecha con SGDO_TEST_NOW.
   */
  static getNow(): Date {
    if (process.env.NODE_ENV === 'test' && process.env.SGDO_TEST_NOW) {
      const fixed = new Date(process.env.SGDO_TEST_NOW);
      if (!Number.isNaN(fixed.getTime())) return fixed;
    }
    return new Date();
  }

  static getLocalParts(now: Date = this.getNow()): LocalDateTimeParts {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: INSTITUTIONAL_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hourCycle: 'h23'
    });

    const parts: Record<string, string> = {};
    for (const part of formatter.formatToParts(now)) {
      if (part.type !== 'literal') parts[part.type] = part.value;
    }

    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const hour = Number(parts.hour);
    const minute = Number(parts.minute);
    const second = Number(parts.second);
    const weekdayShort = parts.weekday || 'Mon';

    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      dateIso: `${year}-${pad2(month)}-${pad2(day)}`,
      timeHHmm: `${pad2(hour)}:${pad2(minute)}`,
      weekdayShort,
      weekdayName: WEEKDAY_NAMES[weekdayShort] || weekdayShort
    };
  }

  static isWithinDailyDeadline(parts: LocalDateTimeParts): boolean {
    // Límite institucional 23:59:59: cualquier instante del día calendario local.
    return parts.hour >= 0 && parts.hour <= 23;
  }

  static getCalendarSnapshot(now: Date = this.getNow()): CalendarSnapshot {
    const local = this.getLocalParts(now);
    const esViernes = weekdayOfIsoDate(local.dateIso) === 5;
    const esUltimoViernes = isLastFridayOfMonth(local.dateIso);
    const semanaActual = getEpiWeekForIsoDate(local.dateIso);
    const ultimoViernes = getLastFridayOfMonth(local.year, local.month);
    const mesRef = `${local.year}-${pad2(local.month)}`;
    const periodoMesDesde = `${mesRef}-01`;
    const periodoMesHasta = `${mesRef}-${pad2(getDaysInMonth(local.year, local.month))}`;
    const limite = `${local.dateIso} ${DAILY_DEADLINE}`;

    const semanalHabilitada = esViernes && this.isWithinDailyDeadline(local);
    const mensualHabilitada = esViernes && esUltimoViernes && this.isWithinDailyDeadline(local);

    return {
      zonaHoraria: INSTITUTIONAL_TIMEZONE_LABEL,
      fechaActual: local.dateIso,
      horaActual: local.timeHHmm,
      diaSemana: local.weekdayName,
      esViernes,
      esUltimoViernesDelMes: esUltimoViernes,
      semanaActual,
      mesActual: { ano: local.year, mes: local.month, ultimoViernes },
      ventanas: {
        DIARIA: {
          tipo: 'DIARIA',
          habilitada: this.isWithinDailyDeadline(local),
          fechaReferencia: local.dateIso,
          periodoDesde: local.dateIso,
          periodoHasta: local.dateIso,
          fechaLimite: limite,
          mensaje: `Captura diaria abierta para ${local.dateIso} hasta las 23:59 (${INSTITUTIONAL_TIMEZONE_LABEL}).`
        },
        SEMANAL: {
          tipo: 'SEMANAL',
          habilitada: semanalHabilitada,
          fechaReferencia: semanaActual.viernesReferencia,
          periodoDesde: semanaActual.periodoDesde,
          periodoHasta: semanaActual.periodoHasta,
          fechaLimite: limite,
          mensaje: semanalHabilitada
            ? `Captura semanal habilitada el viernes ${local.dateIso} hasta las 23:59.`
            : `La captura semanal solo está habilitada los viernes hasta las 23:59. Hoy es ${local.weekdayName}.`
        },
        MENSUAL_DIRECTA: {
          tipo: 'MENSUAL_DIRECTA',
          habilitada: mensualHabilitada,
          fechaReferencia: mesRef,
          periodoDesde: periodoMesDesde,
          periodoHasta: periodoMesHasta,
          fechaLimite: limite,
          mensaje: mensualHabilitada
            ? `Carga mensual directa habilitada el último viernes ${local.dateIso} hasta las 23:59.`
            : `La carga mensual directa solo está habilitada el último viernes del mes (${ultimoViernes}) hasta las 23:59.`
        }
      },
      semanasDelMes: getWeeksOfMonth(local.year, local.month)
    };
  }

  static validateWindow(
    tipo: CapturePeriodType,
    params: { fechaReferencia?: string } = {},
    now: Date = this.getNow()
  ): WindowValidationResult {
    const local = this.getLocalParts(now);
    const snapshot = this.getCalendarSnapshot(now);

    if (tipo === 'DIARIA') {
      const target = params.fechaReferencia ? String(params.fechaReferencia) : local.dateIso;
      if (!isValidIsoDate(target)) {
        return { allowed: false, code: 'FECHA_INVALIDA', message: 'La fecha de referencia diaria no es válida (use AAAA-MM-DD).' };
      }
      if (target > local.dateIso) {
        return { allowed: false, code: 'FECHA_FUTURA', message: 'No se permiten capturas diarias con fecha futura.' };
      }
      if (target < local.dateIso) {
        return {
          allowed: false,
          code: 'FUERA_DE_VENTANA',
          message: `La ventana de captura diaria de ${target} cerró a las 23:59 del mismo día.`
        };
      }
      if (!this.isWithinDailyDeadline(local)) {
        return { allowed: false, code: 'FUERA_DE_VENTANA', message: 'La ventana de captura diaria cerró a las 23:59.' };
      }
      return { allowed: true, message: 'Ventana diaria habilitada hasta las 23:59.' };
    }

    if (tipo === 'SEMANAL') {
      if (!snapshot.esViernes) {
        return { allowed: false, code: 'FUERA_DE_VENTANA', message: snapshot.ventanas.SEMANAL.mensaje };
      }
      if (!this.isWithinDailyDeadline(local)) {
        return { allowed: false, code: 'FUERA_DE_VENTANA', message: 'La ventana semanal cerró a las 23:59.' };
      }
      return { allowed: true, message: 'Ventana semanal (viernes) habilitada hasta las 23:59.' };
    }

    if (tipo === 'MENSUAL_DIRECTA') {
      const targetMonth = params.fechaReferencia
        ? String(params.fechaReferencia)
        : `${local.year}-${pad2(local.month)}`;
      if (!/^\d{4}-\d{2}$/.test(targetMonth)) {
        return { allowed: false, code: 'FECHA_INVALIDA', message: 'El mes de referencia debe tener formato AAAA-MM.' };
      }
      const currentMonth = `${local.year}-${pad2(local.month)}`;
      if (targetMonth !== currentMonth) {
        return {
          allowed: false,
          code: 'FUERA_DE_VENTANA',
          message: 'La carga mensual directa solo puede referirse al mes en curso.'
        };
      }
      if (!snapshot.esUltimoViernesDelMes) {
        return { allowed: false, code: 'FUERA_DE_VENTANA', message: snapshot.ventanas.MENSUAL_DIRECTA.mensaje };
      }
      if (!this.isWithinDailyDeadline(local)) {
        return { allowed: false, code: 'FUERA_DE_VENTANA', message: 'La ventana mensual directa cerró a las 23:59.' };
      }
      return { allowed: true, message: 'Ventana mensual directa (último viernes) habilitada hasta las 23:59.' };
    }

    return { allowed: false, code: 'TIPO_INVALIDO', message: `Tipo de periodo inválido: ${String(tipo)}.` };
  }
}
