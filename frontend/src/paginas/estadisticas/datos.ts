// Cálculo de estadísticas por periodo: lo que el rol ya puede ver (RLS), filtrado por facultad/programa.
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { EstadoSolicitud, Periodo, Salida, Tutoria } from '../../dominio/tipos';
import { ms } from '../../lib/orden';

export type Metrica = 'salidas' | 'estudiantes' | 'tutorias';
export type Dimension = 'facultad' | 'programa' | 'ciudad';
export const ESTADOS: EstadoSolicitud[] = ['registrada', 'aprobada', 'devuelta', 'rechazada', 'cancelada'];

/** `estado` vacío = todas las solicitudes, sin importar su estado. */
export interface Filtros { facultadId: string; programaId: string; metrica: Metrica; estado: EstadoSolicitud | '' }

export interface StatsPeriodo {
  periodo: Periodo;
  contadas: number; estudiantes: number; tutorias: number; tutoriasContadas: number; conTransporte: number; registradas: number; tasa: number | null;
  meses: number[]; // valor de la métrica por mes del periodo (0 = mes de inicio)
  dimensiones: Record<Dimension, Map<string, number>>;
  estados: Record<EstadoSolicitud, number>;
  transporte: Map<string, number>;
}

const claveTransporte = (s: Salida) =>
  !s.requiereTransporteInstitucional ? 'Sin transporte institucional' : s.tipoTransporte === 'propio' ? 'Vehículo propio' : s.tipoTransporte === 'externo' ? 'Transporte externo' : 'Sin asignar';

function mesesDesde(inicioPeriodo: string, fecha: number | null): number | null {
  if (fecha === null || !Number.isFinite(fecha)) return null;
  const i = new Date(inicioPeriodo.length <= 10 ? `${inicioPeriodo}T00:00:00` : inicioPeriodo);
  const f = new Date(fecha);
  return (f.getFullYear() - i.getFullYear()) * 12 + (f.getMonth() - i.getMonth());
}

export function useEstadisticas(periodos: Periodo[], filtros: Filtros) {
  const { usuario, tieneRol } = useAuth();
  const esJefe = tieneRol('jefe_departamento') && !tieneRol('vicerrectoria', 'admin');
  const alcance = useMemo(() => (esJefe ? new Set(usuario?.programas ?? []) : null), [esJefe, usuario]);

  const consultas = useQueries({
    queries: periodos.flatMap((p) => [
      { queryKey: ['stats', 'salidas', p.id], queryFn: () => repos.salidas.listar({ periodoId: p.id }) },
      { queryKey: ['stats', 'tutorias', p.id], queryFn: () => repos.tutorias.listar({ periodoId: p.id }) },
    ]),
  });
  const firma = consultas.map((q) => q.dataUpdatedAt).join();

  const datos = useMemo<StatsPeriodo[]>(() => periodos.map((periodo, i) => {
    const { facultadId, programaId, metrica, estado } = filtros;
    const programasDe = (s: Salida) => s.programas.filter((p) => (!alcance || alcance.has(p.id)) && (!facultadId || p.facultadId === facultadId) && (!programaId || p.id === programaId));
    const salidas = ((consultas[i * 2].data as Salida[] | undefined) ?? []).filter((s) => programasDe(s).length > 0);
    const tutorias = ((consultas[i * 2 + 1].data as Tutoria[] | undefined) ?? [])
      .filter((t) => (!alcance || alcance.has(t.programaId)) && (!facultadId || t.facultadId === facultadId) && (!programaId || t.programaId === programaId));
    const cuenta = (e: string) => !estado || e === estado; // las que cuentan según el filtro de estado
    const aprobadas = salidas.filter((s) => cuenta(s.estado));
    const tutAprob = tutorias.filter((t) => cuenta(t.estado));
    const resueltas = salidas.filter((s) => s.estado !== 'registrada').length;

    const meses: number[] = [];
    const dims: Record<Dimension, Map<string, number>> = { facultad: new Map(), programa: new Map(), ciudad: new Map() };
    const sumar = (m: Map<string, number>, claves: string[], v: number) => { for (const k of new Set(claves)) m.set(k, (m.get(k) ?? 0) + v); };
    const aMes = (off: number | null, v: number) => { if (off !== null && off >= 0 && off < 12) meses[off] = (meses[off] ?? 0) + v; };

    if (metrica === 'tutorias') {
      for (const t of tutAprob) {
        aMes(mesesDesde(periodo.fechaInicio, ms(t.fechaSalida)), 1);
        sumar(dims.facultad, [t.facultadSigla ?? t.facultadNombre], 1);
        sumar(dims.programa, [t.programaNombre], 1);
        sumar(dims.ciudad, t.ciudades.map((c) => c.nombre), 1);
      }
    } else {
      for (const s of aprobadas) {
        const v = metrica === 'estudiantes' ? s.numEstudiantes : 1;
        aMes(mesesDesde(periodo.fechaInicio, Math.min(...s.fechas.map((f) => ms(f.fechaHoraSalida) ?? Infinity))), v);
        const ps = programasDe(s);
        sumar(dims.facultad, ps.map((p) => p.facultadSigla ?? p.facultadNombre), v);
        sumar(dims.programa, ps.map((p) => p.nombre), v);
        sumar(dims.ciudad, s.ciudades.map((c) => c.nombre), v);
      }
    }
    const estados = Object.fromEntries(ESTADOS.map((e) => [e, salidas.filter((s) => s.estado === e).length])) as Record<EstadoSolicitud, number>;
    const transporte = new Map<string, number>();
    for (const s of aprobadas) transporte.set(claveTransporte(s), (transporte.get(claveTransporte(s)) ?? 0) + 1);
    return {
      periodo, meses, dimensiones: dims, estados, transporte,
      contadas: aprobadas.length, estudiantes: aprobadas.reduce((a, s) => a + s.numEstudiantes, 0), tutorias: tutorias.length, tutoriasContadas: tutAprob.length,
      conTransporte: aprobadas.filter((s) => s.requiereTransporteInstitucional).length, registradas: salidas.length, tasa: resueltas ? aprobadas.length / resueltas : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [firma, periodos.map((p) => p.id).join(), filtros.facultadId, filtros.programaId, filtros.metrica, filtros.estado, alcance]);

  return { datos, cargando: consultas.some((q) => q.isLoading), error: consultas.find((q) => q.error)?.error, esJefe };
}
