// Columnas disponibles en los reportes de salidas y tutorías. Las usan por igual el Excel y el PDF.
import type { FiltrosSolicitudes, Salida, Tutoria } from '../dominio/tipos';
import { duracionSalida, fmtDias, fmtFecha, fmtFechaHora, isoADia } from '../dominio/fechas';
import { textoObservacion } from '../dominio/utilidades';

export type TipoReporte = 'salidas' | 'tutorias';
export interface Columna<T> { id: string; titulo: string; ancho: number; valor: (x: T, n: number) => string | number }

const obs = (o: { texto: string; valor: string | null }[], libre: string | null) =>
  [...o.map((x) => textoObservacion(x.texto, x.valor)), ...(libre ? [libre] : [])].join('. ');
const facultadesDe = (s: Salida) => [...new Set(s.programas.map((p) => p.facultadNombre))].sort().join(' / ');

export const COLUMNAS_SALIDAS: Columna<Salida>[] = [
  { id: 'facultad', titulo: 'Facultad', ancho: 28, valor: (s) => facultadesDe(s) },
  { id: 'n', titulo: 'No.', ancho: 6, valor: (_s, n) => n },
  { id: 'programa', titulo: 'Programa', ancho: 32, valor: (s) => s.programas.map((p) => p.nombre).join('\n') },
  { id: 'asignatura', titulo: 'Asignatura', ancho: 30, valor: (s) => s.asignaturas.map((a) => a.nombre).join('\n') },
  { id: 'ciudad', titulo: 'Ciudad de Práctica', ancho: 24, valor: (s) => s.ciudades.map((c) => c.nombre).join(', ') },
  { id: 'lugar', titulo: 'Lugar de Práctica', ancho: 30, valor: (s) => s.lugar },
  { id: 'estudiantes', titulo: 'No. Estud.', ancho: 10, valor: (s) => s.numEstudiantes },
  { id: 'docente', titulo: 'Docente Tutor', ancho: 30, valor: (s) => s.docentes.map((d) => d.nombreCompleto).join('\n') },
  { id: 'objetivo', titulo: 'Objetivo Práctica', ancho: 45, valor: (s) => s.objetivo },
  { id: 'salida', titulo: 'Fecha Salida', ancho: 20, valor: (s) => s.fechas.map((f) => fmtFechaHora(f.fechaHoraSalida)).join('\n') },
  { id: 'regreso', titulo: 'Fecha Regreso', ancho: 20, valor: (s) => s.fechas.map((f) => fmtFechaHora(f.fechaHoraRegreso)).join('\n') },
  { id: 'duracion', titulo: 'Duración', ancho: 18, valor: (s) => s.fechas.map((f) => duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)).join('\n') },
  { id: 'observ', titulo: 'Observ.', ancho: 45, valor: (s) => obs(s.observaciones, s.observacionLibre) },
  { id: 'estado', titulo: 'Estado', ancho: 14, valor: (s) => s.estado },
  { id: 'transporte', titulo: 'Transporte', ancho: 22, valor: (s) => (!s.requiereTransporteInstitucional ? 'Sin transporte institucional' : s.tipoTransporte) },
];

export const COLUMNAS_TUTORIAS: Columna<Tutoria>[] = [
  { id: 'facultad', titulo: 'Facultad', ancho: 28, valor: (t) => t.facultadNombre },
  { id: 'n', titulo: 'No.', ancho: 6, valor: (_t, n) => n },
  { id: 'docente', titulo: 'Docente Tutor/Superv.', ancho: 30, valor: (t) => t.docenteNombre },
  { id: 'programa', titulo: 'Programa', ancho: 32, valor: (t) => t.programaNombre },
  { id: 'asignatura', titulo: 'Asignatura', ancho: 30, valor: (t) => t.asignaturaNombre },
  { id: 'ciudad', titulo: 'Ciudad de Práctica', ancho: 24, valor: (t) => t.ciudades.map((c) => c.nombre).join(', ') },
  { id: 'lugar', titulo: 'Lugar de Tutoría/Supervisión', ancho: 32, valor: (t) => t.lugar },
  { id: 'estudiantes', titulo: 'Nombre Estudiantes', ancho: 36, valor: (t) => t.estudiantes.map((e) => e.nombre).join('\n') },
  { id: 'salida', titulo: 'Fecha Salida', ancho: 14, valor: (t) => fmtFecha(t.fechaSalida) },
  { id: 'regreso', titulo: 'Fecha Regreso', ancho: 14, valor: (t) => fmtFecha(t.fechaRegreso) },
  { id: 'duracion', titulo: 'Duración', ancho: 12, valor: (t) => `${fmtDias(t.duracionDias)} días` },
  { id: 'observ', titulo: 'Observación', ancho: 45, valor: (t) => obs(t.observaciones, t.observacionLibre) },
  { id: 'estado', titulo: 'Estado', ancho: 14, valor: (t) => t.estado },
];

export const columnasDe = (tipo: TipoReporte): Columna<any>[] => (tipo === 'salidas' ? COLUMNAS_SALIDAS : COLUMNAS_TUTORIAS);

/** Aplica los filtros que la exportación no resuelve en el servidor (facultad, programa y fechas). */
export function filtrarDatos<T extends Salida | Tutoria>(tipo: TipoReporte, datos: T[], f: FiltrosSolicitudes): T[] {
  return datos.filter((x) => {
    const programas = tipo === 'salidas' ? (x as Salida).programas : [{ id: (x as Tutoria).programaId, facultadId: (x as Tutoria).facultadId }];
    if (f.facultadId && !programas.some((p) => p.facultadId === f.facultadId)) return false;
    if (f.programaId && !programas.some((p) => p.id === f.programaId)) return false;
    const inicio = tipo === 'salidas' ? (x as Salida).fechas[0]?.fechaHoraSalida : (x as Tutoria).fechaSalida;
    const dia = inicio ? isoADia(inicio) : '';
    if (f.desde && dia < f.desde) return false;
    if (f.hasta && dia > f.hasta) return false;
    return true;
  });
}

export interface TablaReporte { titulos: string[]; anchos: number[]; filas: (string | number)[][]; indiceFacultad: number }

/** Ordena por facultad, numera y deja el nombre de la facultad solo en la primera fila de cada grupo. */
export function armarTabla(tipo: TipoReporte, datos: (Salida | Tutoria)[], ids: string[]): TablaReporte {
  const todas = columnasDe(tipo);
  const cols = todas.filter((c) => ids.includes(c.id));
  const fac = (x: any) => (tipo === 'salidas' ? facultadesDe(x) : x.facultadNombre) as string;
  const inicio = (x: any) => (tipo === 'salidas' ? x.fechas[0]?.fechaHoraSalida : x.fechaSalida) ?? '';
  const orden = [...datos].sort((a, b) => fac(a).localeCompare(fac(b), 'es') || inicio(a).localeCompare(inicio(b)));
  let previa = '';
  const filas = orden.map((x, i) => {
    const f = fac(x);
    const fila = cols.map((c) => (c.id === 'facultad' ? (f !== previa ? f : '') : c.valor(x, i + 1)));
    previa = f;
    return fila;
  });
  return { titulos: cols.map((c) => c.titulo), anchos: cols.map((c) => c.ancho), filas, indiceFacultad: cols.findIndex((c) => c.id === 'facultad') };
}
