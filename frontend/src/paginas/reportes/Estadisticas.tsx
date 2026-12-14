import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bus, CalendarCheck, GraduationCap, Info, MapPinned, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { useAuth } from '../../auth/AuthContext';
import type { EstadoSolicitud, Salida } from '../../dominio/tipos';
import { ETIQUETA_ESTADO } from '../../dominio/utilidades';
import { TONOS, type Tono } from '../../lib/acentos';
import { ms } from '../../lib/orden';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Seccion } from '../../componentes/Comunes';

const ESTADOS: EstadoSolicitud[] = ['registrada', 'aprobada', 'devuelta', 'rechazada', 'cancelada'];
const COLOR_BARRA: Record<EstadoSolicitud, string> = { registrada: 'bg-info', aprobada: 'bg-success', devuelta: 'bg-warning', rechazada: 'bg-destructive', cancelada: 'bg-muted-foreground' };
const MES = new Intl.DateTimeFormat('es-CO', { month: 'short' });
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)} %` : '—');

interface Dato { etiqueta: string; valor: number; barra?: string }

function contar<T>(items: T[], claves: (t: T) => string[]): Dato[] {
  const m = new Map<string, number>();
  for (const it of items) for (const k of new Set(claves(it))) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([etiqueta, valor]) => ({ etiqueta, valor })).sort((a, b) => b.valor - a.valor || a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

/** Tarjeta de indicador: número grande con cifras tabulares y un ícono tenue. */
function Indicador({ valor, texto, nota, icono: Icono, tono }: { valor: string | number; texto: string; nota?: string; icono: LucideIcon; tono: Tono }) {
  return (
    <Card className={cn('border-t-2 p-5 shadow-s1 transition-shadow duration-300 fine:hover:shadow-s2', TONOS[tono].borde)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-3xl font-semibold tabular-nums tracking-tight">{valor}</div>
          <div className="mt-1 text-sm text-muted-foreground">{texto}</div>
        </div>
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', TONOS[tono].chip)}><Icono className="size-[18px]" aria-hidden /></span>
      </div>
      {nota && <div className="mt-3 border-t pt-2 text-xs text-muted-foreground">{nota}</div>}
    </Card>
  );
}

/** Barras horizontales con valor directo en cada fila (no hace falta leer el eje). Una sola serie: un solo color. */
function Barras({ datos, unidad, vacio, tono = 'verde' }: { datos: Dato[]; unidad: string; vacio: string; tono?: Tono }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  const total = datos.reduce((a, d) => a + d.valor, 0);
  if (!datos.length) return <p className="py-6 text-center text-sm text-muted-foreground">{vacio}</p>;
  return (
    <ul className="space-y-1">
      {datos.map((d) => (
        <li key={d.etiqueta}>
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3 rounded-md px-1 py-1.5 fine:hover:bg-muted/60 sm:grid-cols-[minmax(0,14rem)_1fr_2.5rem]" tabIndex={0}>
                <span className="truncate text-sm">{d.etiqueta}</span>
                <span className="h-2 rounded-full bg-muted">
                  <span className={cn('block h-2 rounded-full', d.barra ?? TONOS[tono].barra)} style={{ width: `${(d.valor / max) * 100}%` }} />
                </span>
                <span className="text-right text-sm font-medium tabular-nums">{d.valor}</span>
              </div>
            </TooltipTrigger>
            <TooltipContent>{d.etiqueta}: {d.valor} {unidad} ({pct(d.valor, total)})</TooltipContent>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}

/** Columnas por mes, ancladas a la base, con el valor encima. */
function ColumnasMes({ datos }: { datos: { clave: string; etiqueta: string; valor: number }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.valor));
  if (!datos.length) return <p className="py-6 text-center text-sm text-muted-foreground">Sin salidas aprobadas con fecha en este periodo.</p>;
  return (
    <ul className="flex h-44 items-end gap-2 sm:gap-3" aria-label="Salidas aprobadas por mes">
      {datos.map((d) => (
        <li key={d.clave} className="flex h-full min-w-0 flex-1 flex-col justify-end">
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex h-full flex-col justify-end gap-1" tabIndex={0}>
                <span className="text-center text-xs font-medium tabular-nums">{d.valor}</span>
                <span className="block min-h-[2px] w-full rounded-t-[4px] bg-acento-violeta" style={{ height: `${(d.valor / max) * 100}%` }} />
              </div>
            </TooltipTrigger>
            <TooltipContent>{d.etiqueta}: {d.valor} {d.valor === 1 ? 'salida' : 'salidas'}</TooltipContent>
          </Tooltip>
          <span className="mt-1.5 text-center text-xs capitalize text-muted-foreground">{d.etiqueta}</span>
        </li>
      ))}
    </ul>
  );
}

/** Panel de estadísticas. Se calcula con lo que el rol ya puede ver (RLS); el jefe, además, solo con sus programas. */
export default function Estadisticas({ periodoId }: { periodoId: string }) {
  const { usuario, tieneRol } = useAuth();
  const esJefe = tieneRol('jefe_departamento') && !tieneRol('vicerrectoria', 'admin');
  const propios = useMemo(() => new Set(usuario?.programas ?? []), [usuario]);

  const salidasQ = useQuery({ queryKey: ['stats', 'salidas', periodoId], queryFn: () => repos.salidas.listar({ periodoId }), enabled: !!periodoId });
  const tutoriasQ = useQuery({ queryKey: ['stats', 'tutorias', periodoId], queryFn: () => repos.tutorias.listar({ periodoId }), enabled: !!periodoId });

  const d = useMemo(() => {
    // Alcance: el jefe solo cuenta sus programas (una salida compartida con otro programa no suma a los ajenos).
    const programasDe = (s: Salida) => s.programas.filter((p) => !esJefe || propios.has(p.id));
    const salidas = (salidasQ.data ?? []).filter((s) => programasDe(s).length > 0);
    const tutorias = (tutoriasQ.data ?? []).filter((t) => !esJefe || propios.has(t.programaId));
    const aprobadas = salidas.filter((s) => s.estado === 'aprobada');
    const resueltas = salidas.filter((s) => s.estado !== 'registrada');

    const porMes = new Map<string, number>();
    for (const s of aprobadas) {
      const t = Math.min(...s.fechas.map((f) => ms(f.fechaHoraSalida) ?? Infinity));
      if (!Number.isFinite(t)) continue;
      const f = new Date(t);
      const k = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
      porMes.set(k, (porMes.get(k) ?? 0) + 1);
    }
    const meses = [...porMes].sort(([a], [b]) => a.localeCompare(b)).map(([clave, valor]) => {
      const [a, m] = clave.split('-').map(Number);
      return { clave, valor, etiqueta: MES.format(new Date(a, m - 1, 1)).replace('.', '') };
    });

    const transporte = contar(aprobadas, (s) => [!s.requiereTransporteInstitucional ? 'Sin transporte institucional' : s.tipoTransporte === 'propio' ? 'Vehículo propio' : s.tipoTransporte === 'externo' ? 'Transporte externo' : 'Transporte sin asignar']);
    return {
      salidas, tutorias, aprobadas,
      estudiantes: aprobadas.reduce((a, s) => a + s.numEstudiantes, 0),
      tasa: pct(aprobadas.length, resueltas.length),
      meses,
      estados: ESTADOS.map((e) => ({ etiqueta: ETIQUETA_ESTADO[e], valor: salidas.filter((s) => s.estado === e).length, barra: COLOR_BARRA[e] })),
      programas: contar(aprobadas, (s) => programasDe(s).map((p) => p.nombre)).slice(0, 8),
      facultades: contar(aprobadas, (s) => programasDe(s).map((p) => p.facultadSigla ?? p.facultadNombre)),
      ciudades: contar(aprobadas, (s) => s.ciudades.map((c) => c.nombre)).slice(0, 8),
      transporte,
      tutoriasAprobadas: tutorias.filter((t) => t.estado === 'aprobada').length,
    };
  }, [salidasQ.data, tutoriasQ.data, esJefe, propios]);

  const cargando = salidasQ.isLoading || tutoriasQ.isLoading;
  const error = salidasQ.error ?? tutoriasQ.error;

  return (
    <div className="space-y-4">
      <Alert variant="info">
        <Info className="h-4 w-4" />
        <AlertDescription>
          {esJefe ? 'Estadísticas solo de sus programas. Cuentan salidas aprobadas, salvo donde se indica.' : 'Estadísticas de todas las facultades. Cuentan salidas aprobadas, salvo donde se indica.'}
        </AlertDescription>
      </Alert>
      {error && <Alert variant="destructive"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}

      {cargando ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Indicador valor={d.aprobadas.length} texto="Salidas aprobadas" icono={CalendarCheck} tono="verde" nota={`${d.salidas.length} registradas en total · ${d.tasa} de las resueltas`} />
            <Indicador valor={d.estudiantes.toLocaleString('es-CO')} texto="Estudiantes en salidas aprobadas" icono={Users} tono="azul" />
            <Indicador valor={d.tutorias.length} texto="Tutorías registradas" icono={GraduationCap} tono="violeta" nota={`${d.tutoriasAprobadas} aprobadas`} />
            <Indicador valor={d.aprobadas.filter((s) => s.requiereTransporteInstitucional).length} texto="Con transporte institucional" icono={Bus} tono="cian" nota={pct(d.aprobadas.filter((s) => s.requiereTransporteInstitucional).length, d.aprobadas.length) + ' de las aprobadas'} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Seccion tono="violeta" titulo="Salidas aprobadas por mes" descripcion="Según la primera fecha de salida.">
              <ColumnasMes datos={d.meses} />
            </Seccion>
            <Seccion tono="verde" titulo="Solicitudes por estado" descripcion="Todas las salidas del periodo.">
              <Barras datos={d.estados} unidad="salidas" vacio="Sin salidas en este periodo." />
            </Seccion>
            <Seccion tono="azul" titulo={esJefe ? 'Salidas por programa' : 'Salidas por programa (los 8 con más)'}>
              <Barras tono="azul" datos={d.programas} unidad="salidas" vacio="Sin salidas aprobadas." />
            </Seccion>
            {!esJefe && (
              <Seccion tono="rosa" titulo="Salidas por facultad">
                <Barras tono="rosa" datos={d.facultades} unidad="salidas" vacio="Sin salidas aprobadas." />
              </Seccion>
            )}
            <Seccion tono="cian" titulo="Destinos más frecuentes" descripcion="Ciudades con más salidas aprobadas.">
              <Barras tono="cian" datos={d.ciudades} unidad="salidas" vacio="Sin salidas aprobadas." />
            </Seccion>
            <Seccion tono="ambar" titulo="Tipo de transporte" descripcion="Solo salidas aprobadas.">
              <Barras tono="ambar" datos={d.transporte} unidad="salidas" vacio="Sin salidas aprobadas." />
            </Seccion>
          </div>
          <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground"><MapPinned className="size-3.5" aria-hidden />Una salida con varios programas cuenta una vez en cada programa.</p>
        </>
      )}
    </div>
  );
}
