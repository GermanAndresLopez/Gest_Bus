import type { ReactNode } from 'react';
import { formatInTimeZone } from 'date-fns-tz';
import { Bus, CalendarDays, MapPin, Users, type LucideIcon } from 'lucide-react';
import type { Salida } from '../dominio/tipos';
import { duracionSalida, fmtFecha, fmtFechaHora, fmtHora, ZONA } from '../dominio/fechas';
import { textoObservacion } from '../dominio/utilidades';
import { textoDuracion, textoKm } from '../servicios/lugares';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { EstadoChip, Seccion } from './Comunes';

export function resumenFechas(s: Pick<Salida, 'fechas'>): string {
  if (!s.fechas.length) return '';
  const primera = fmtFecha(s.fechas[0].fechaHoraSalida);
  return s.fechas.length > 1 ? `${primera} (+${s.fechas.length - 1} fechas)` : primera;
}

export const unicos = (xs: (string | null | undefined)[]) => [...new Set(xs.filter(Boolean) as string[])];
const MAYUS = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** «lunes 14 de diciembre» */
export const diaLargo = (iso: string) => MAYUS(new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).format(new Date(iso)));
/** «lun 9 mar» */
export const diaCorta = (iso: string) => new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONA }).format(new Date(iso)).replace(/\./g, '');
const mismoDia = (a: string, b: string) => formatInTimeZone(a, ZONA, 'yyyy-MM-dd') === formatInTimeZone(b, ZONA, 'yyyy-MM-dd');

/** Dato clave de la salida: ícono, valor grande y una línea de apoyo. */
export function Clave({ icono: Icono, etiqueta, valor, apoyo }: { icono: LucideIcon; etiqueta: string; valor: ReactNode; apoyo?: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl bg-muted/50 p-3">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Icono className="size-[18px]" /></span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{etiqueta}</p>
        <p className="font-semibold leading-snug">{valor}</p>
        {apoyo && <p className="mt-0.5 text-sm text-muted-foreground">{apoyo}</p>}
      </div>
    </div>
  );
}

export function Lista({ titulo, items }: { titulo: string; items: string[] }) {
  return (
    <div className="grid content-start gap-1">
      <h3 className="text-xs font-medium text-muted-foreground">{titulo}</h3>
      {items.length ? (
        <ul className="flex flex-wrap content-start items-start gap-1.5">{items.map((t) => <li key={t} className="rounded-full bg-secondary px-2.5 py-0.5 text-sm">{t}</li>)}</ul>
      ) : <p className="text-sm text-muted-foreground">—</p>}
    </div>
  );
}

/** Vista completa de una salida (detalle y aprobación). De arriba abajo: qué es → los cuatro datos clave → el porqué y los detalles. */
export default function ResumenSalida({ s, compacto = false }: { s: Salida; compacto?: boolean }) {
  const vehiculos = unicos(s.asignaciones.map((a) => a.vehiculoNombre));
  const personas = s.numEstudiantes + s.numDocentes;
  const f = s.fechas[0];
  const varias = s.fechas.length > 1;
  const hayObservaciones = s.observaciones.length > 0 || !!s.observacionLibre;
  const transporte = !s.requiereTransporteInstitucional ? 'Sin transporte institucional' : s.tipoTransporte === 'propio' ? 'Transporte propio' : s.tipoTransporte === 'externo' ? 'Transporte externo' : 'Transporte por definir';
  const ciudades = s.ciudades.map((c) => c.nombre).join(', ');

  return (
    <div className={cn('grid', compacto ? 'gap-3' : 'gap-4')}>
      {/* 1. Qué es y en qué estado está. */}
      <section className={cn('bg-card shadow-s1', compacto ? 'rounded-2xl p-4' : 'rounded-3xl p-5 sm:p-6')} aria-label="Resumen de la salida">
        <div className="flex flex-wrap items-center gap-2">
          <EstadoChip estado={s.estado} />
          {varias && <Badge variant="outline">Recurrente · {s.fechas.length} fechas</Badge>}
          {s.requiereConductorAdicional && <Badge variant="warning">2 conductores</Badge>}
          {s.requierePoliza && <Badge variant="info">Activar póliza</Badge>}
        </div>
        <h2 className={cn('font-bold leading-tight tracking-tight', compacto ? 'mt-2.5 text-xl' : 'mt-3 text-2xl')}>{s.programas.map((p) => p.nombre).join(' · ')}</h2>
        <p className={cn('text-muted-foreground', compacto ? 'text-sm' : 'mt-1')}>{unicos(s.programas.map((p) => p.facultadNombre)).join(' · ')}</p>

        {/* 2. Los cuatro datos que se buscan primero: cuándo, dónde, cuántos y en qué. */}
        <div className={cn(compacto ? 'mt-3 grid gap-2.5 sm:grid-cols-2' : 'mt-4 grid gap-3 sm:grid-cols-2', !compacto && 'xl:grid-cols-4')}>
          {f && (
            <Clave icono={CalendarDays} etiqueta={varias ? 'Primera fecha' : 'Fecha'} valor={diaLargo(f.fechaHoraSalida)}
              apoyo={mismoDia(f.fechaHoraSalida, f.fechaHoraRegreso)
                ? `${fmtHora(f.fechaHoraSalida)} → ${fmtHora(f.fechaHoraRegreso)} · ${duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)}`
                : `Regresa el ${fmtFechaHora(f.fechaHoraRegreso)} · ${duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)}`} />
          )}
          <Clave icono={MapPin} etiqueta="Destino" valor={ciudades || '—'}
            apoyo={<>
              {s.lugar}
              {s.lugarDetalle?.direccion && <span className="block text-xs">{s.lugarDetalle.direccion}</span>}
              {s.lugarDetalle?.km != null && s.lugarDetalle.minutos != null && (
                <span className="mt-0.5 block text-xs font-medium text-foreground/80">
                  {textoKm(s.lugarDetalle.km)} · ≈ {textoDuracion(s.lugarDetalle.minutos)} en bus desde Valledupar{s.lugarDetalle.aproximado ? ' (hasta el centro de la ciudad)' : ''}
                </span>
              )}
            </>} />
          <Clave icono={Users} etiqueta="Personas" valor={`${s.numEstudiantes} ${s.numEstudiantes === 1 ? 'estudiante' : 'estudiantes'}`}
            apoyo={`${s.numDocentes} ${s.numDocentes === 1 ? 'docente' : 'docentes'} · ${personas} en total`} />
          <Clave icono={Bus} etiqueta="Transporte" valor={transporte}
            apoyo={vehiculos.length ? vehiculos.join(', ') : s.requiereTransporteInstitucional && s.tipoTransporte === 'ninguno' ? 'Pendiente de asignar' : undefined} />
        </div>
      </section>

      {compacto ? (
        /* Versión condensada (aprobación): una tarjeta aparte, del mismo estilo que el resumen, con rejilla de dos columnas y poco aire. */
        <section className="rounded-2xl bg-card p-4 shadow-s1" aria-label="Detalles de la práctica">
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <h3 className="text-xs font-medium text-muted-foreground">Objetivo</h3>
              <p className="mt-0.5 whitespace-pre-wrap text-sm leading-snug">{s.objetivo}</p>
            </div>
            <Lista titulo="Asignaturas" items={s.asignaturas.map((a) => a.nombre)} />
            <Lista titulo="Docentes tutores" items={s.docentes.map((d) => d.nombreCompleto)} />
            {varias && (
              <div className={cn(!hayObservaciones && 'sm:col-span-2')}>
                <Lista titulo="Fechas" items={s.fechas.map((x) => `${diaCorta(x.fechaHoraSalida)} · ${fmtHora(x.fechaHoraSalida)} → ${fmtHora(x.fechaHoraRegreso)}`)} />
              </div>
            )}
            {hayObservaciones && (
              <div className={cn(!varias && 'sm:col-span-2')}>
                <h3 className="text-xs font-medium text-muted-foreground">Observaciones</h3>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-sm">
                  {s.observaciones.map((o) => <li key={o.observacionId}>{textoObservacion(o.texto, o.valor)}</li>)}
                  {s.observacionLibre && <li>{s.observacionLibre}</li>}
                </ul>
              </div>
            )}
            <p className="border-t pt-3 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Registrada por </span><span className="font-medium">{s.creadoPorNombre ?? '—'}</span>
              <span className="text-muted-foreground"> · {fmtFechaHora(s.createdAt)}</span>
              {s.comentarioRevision && <span className="mt-2 block rounded-lg bg-warning/10 px-3 py-2"><span className="text-xs font-medium text-muted-foreground">Vicerrectoría: </span>{s.comentarioRevision}</span>}
            </p>
          </div>
        </section>
      ) : (
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 3. El porqué y quiénes. */}
        <div className="grid content-start gap-4 lg:col-span-2">
          <Seccion titulo="Sobre la práctica">
            <div className="grid gap-5">
              <div className="grid gap-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">Objetivo</h3>
                <p className="whitespace-pre-wrap leading-relaxed">{s.objetivo}</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <Lista titulo="Asignaturas" items={s.asignaturas.map((a) => a.nombre)} />
                <Lista titulo="Docentes tutores" items={s.docentes.map((d) => d.nombreCompleto)} />
              </div>
            </div>
          </Seccion>

          {hayObservaciones && (
            <Seccion titulo="Observaciones">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {s.observaciones.map((o) => <li key={o.observacionId}>{textoObservacion(o.texto, o.valor)}</li>)}
                {s.observacionLibre && <li>{s.observacionLibre}</li>}
              </ul>
            </Seccion>
          )}
        </div>

        {/* 4. Lo secundario: fechas adicionales y quién la registró. */}
        <div className="grid content-start gap-4">
          {varias && (
            <Seccion titulo="Todas las fechas">
              <ol className="grid gap-3">
                {s.fechas.map((x, i) => (
                  <li key={x.id ?? i} className="text-sm">
                    <p className="font-medium">{diaLargo(x.fechaHoraSalida)}</p>
                    <p className="text-muted-foreground">{fmtHora(x.fechaHoraSalida)} → {fmtHora(x.fechaHoraRegreso)}</p>
                  </li>
                ))}
              </ol>
            </Seccion>
          )}

          <Seccion titulo="Registro">
            <p className="text-sm font-medium">{s.creadoPorNombre ?? '—'}</p>
            <p className="text-sm text-muted-foreground">{fmtFechaHora(s.createdAt)}</p>
            {s.comentarioRevision && (
              <div className="mt-4 rounded-xl bg-warning/10 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground">Comentario de Vicerrectoría</p>
                <p className="mt-0.5">{s.comentarioRevision}</p>
              </div>
            )}
          </Seccion>
        </div>
      </div>
      )}
    </div>
  );
}
