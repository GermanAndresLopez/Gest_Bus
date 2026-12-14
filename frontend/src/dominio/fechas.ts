// Fechas: todo se guarda en UTC y se muestra/edita en America/Bogota (RNF07).
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz';
import { differenceInCalendarDays, differenceInMinutes } from 'date-fns';

export const ZONA = 'America/Bogota';

/** ISO UTC -> "dd/mm/aaaa" */
export function fmtFecha(iso: string | null | undefined): string {
  return iso ? formatInTimeZone(iso, ZONA, 'dd/MM/yyyy') : '';
}

/** ISO UTC -> "dd/mm/aaaa 3:05 p. m." (12 h con a. m./p. m.) */
export function fmtFechaHora(iso: string | null | undefined): string {
  if (!iso) return '';
  const hora24 = Number(formatInTimeZone(iso, ZONA, 'H'));
  const sufijo = hora24 < 12 ? 'a. m.' : 'p. m.';
  return `${formatInTimeZone(iso, ZONA, 'dd/MM/yyyy h:mm')} ${sufijo}`;
}

/** ISO UTC -> "h:mm a. m." */
export function fmtHora(iso: string | null | undefined): string {
  if (!iso) return '';
  const hora24 = Number(formatInTimeZone(iso, ZONA, 'H'));
  return `${formatInTimeZone(iso, ZONA, 'h:mm')} ${hora24 < 12 ? 'a. m.' : 'p. m.'}`;
}

/** ISO UTC -> valor de <input type="datetime-local"> (hora de Bogotá). */
export function isoAInputLocal(iso: string | null | undefined): string {
  return iso ? formatInTimeZone(iso, ZONA, "yyyy-MM-dd'T'HH:mm") : '';
}

/** Valor de <input type="datetime-local"> (hora de Bogotá) -> ISO UTC. */
export function inputLocalAIso(valor: string): string {
  return valor ? fromZonedTime(valor, ZONA).toISOString() : '';
}

/** ISO UTC -> yyyy-MM-dd (día en Bogotá). */
export function isoADia(iso: string): string {
  return formatInTimeZone(iso, ZONA, 'yyyy-MM-dd');
}

/** yyyy-MM-dd (día de Bogotá) -> ISO UTC al inicio o fin del día. */
export function diaAIso(dia: string, fin = false): string {
  return fromZonedTime(`${dia}T${fin ? '23:59:59' : '00:00:00'}`, ZONA).toISOString();
}

export function ahoraIso(): string {
  return new Date().toISOString();
}

/**
 * Duración de una salida (solo para mostrar):
 *  - mismo día: "8 horas" (o "1 hora", "8 horas 30 min")
 *  - varios días: "3 días – 2 noches"
 */
export function duracionSalida(salidaIso: string, regresoIso: string): string {
  const ini = toZonedTime(salidaIso, ZONA);
  const fin = toZonedTime(regresoIso, ZONA);
  const dias = differenceInCalendarDays(fin, ini);
  if (dias <= 0) {
    const min = Math.max(differenceInMinutes(fin, ini), 0);
    const h = Math.floor(min / 60);
    const m = min % 60;
    const horas = `${h} ${h === 1 ? 'hora' : 'horas'}`;
    return m ? `${horas} ${m} min` : horas;
  }
  const totalDias = dias + 1;
  return `${totalDias} días – ${dias} ${dias === 1 ? 'noche' : 'noches'}`;
}

/** Duración por defecto de una tutoría: días calendario inclusivos. */
export function diasTutoria(salidaIso: string, regresoIso: string): number {
  return differenceInCalendarDays(toZonedTime(regresoIso, ZONA), toZonedTime(salidaIso, ZONA)) + 1;
}

/** Formatea días con coma decimal: 2,5 */
export function fmtDias(n: number): string {
  return String(n).replace('.', ',');
}
