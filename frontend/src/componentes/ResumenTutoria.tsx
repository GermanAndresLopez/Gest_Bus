import { CalendarDays, GraduationCap, MapPin, Plane, Bus } from 'lucide-react';
import type { Tutoria } from '../dominio/tipos';
import { fmtDias, fmtFecha } from '../dominio/fechas';
import { textoObservacion } from '../dominio/utilidades';
import { cn } from '@/lib/utils';
import { EstadoChip, Seccion } from './Comunes';
import { Clave, diaCorta, diaLargo, Lista } from './ResumenSalida';

const ESTUDIANTES = (n: number) => `${n} ${n === 1 ? 'estudiante' : 'estudiantes'}`;

/** Vista completa de una tutoría o supervisión (misma estructura que la de una salida). Nunca muestra vehículos: no usan flota institucional. */
export default function ResumenTutoria({ t, compacto = false }: { t: Tutoria; compacto?: boolean }) {
  const hayObservaciones = t.observaciones.length > 0 || !!t.observacionLibre;
  const mismoDia = t.fechaSalida.slice(0, 10) === t.fechaRegreso.slice(0, 10);
  const aereo = t.medioTransporte === 'aereo';
  const ciudades = t.ciudades.map((c) => c.nombre).join(', ');
  const dias = `${fmtDias(t.duracionDias)} ${t.duracionDias === 1 ? 'día' : 'días'}`;

  const estudiantes = (
    <ul className={cn('grid text-sm', compacto ? 'gap-x-6 sm:grid-cols-2' : 'divide-y rounded-xl border')}>
      {t.estudiantes.map((e, i) => (
        <li key={i} className={cn('flex items-center justify-between gap-3', compacto ? 'py-1' : 'px-3 py-2')}>
          <span className="min-w-0 truncate">{e.nombre}</span>
          {e.identificacion && <span className="shrink-0 text-muted-foreground tabular-nums">{e.identificacion}</span>}
        </li>
      ))}
    </ul>
  );
  const observaciones = (
    <ul className="list-disc space-y-0.5 pl-5 text-sm">
      {t.observaciones.map((o) => <li key={o.observacionId}>{textoObservacion(o.texto, o.valor)}</li>)}
      {t.observacionLibre && <li>{t.observacionLibre}</li>}
    </ul>
  );

  return (
    <div className={cn('grid', compacto ? 'gap-3' : 'gap-4')}>
      {/* 1. Qué es y en qué estado está. */}
      <section className={cn('bg-card shadow-s1', compacto ? 'rounded-2xl p-4' : 'rounded-3xl p-5 sm:p-6')} aria-label="Resumen de la tutoría">
        <div className="flex flex-wrap items-center gap-2"><EstadoChip estado={t.estado} /></div>
        <h2 className={cn('font-bold leading-tight tracking-tight', compacto ? 'mt-2.5 text-xl' : 'mt-3 text-2xl')}>{t.programaNombre}</h2>
        <p className={cn('text-muted-foreground', compacto ? 'text-sm' : 'mt-1')}>{t.facultadNombre}</p>

        {/* 2. Los cuatro datos que se buscan primero. */}
        <div className={cn('grid sm:grid-cols-2', compacto ? 'mt-3 gap-2.5' : 'mt-4 gap-3 xl:grid-cols-4')}>
          <Clave icono={CalendarDays} etiqueta="Fechas" valor={mismoDia ? diaLargo(t.fechaSalida) : `${diaCorta(t.fechaSalida)} → ${diaCorta(t.fechaRegreso)}`}
            apoyo={dias} />
          <Clave icono={MapPin} etiqueta="Destino" valor={ciudades || '—'} apoyo={t.lugar} />
          <Clave icono={GraduationCap} etiqueta="Docente supervisor" valor={t.docenteNombre} apoyo={t.asignaturaNombre} />
          <Clave icono={aereo ? Plane : Bus} etiqueta="Desplazamiento" valor={aereo ? 'Aéreo' : 'Terrestre'} apoyo="Informativo: no usa vehículos UPC" />
        </div>
      </section>

      {compacto ? (
        /* Versión condensada (aprobación): una sola tarjeta aparte. */
        <section className="rounded-2xl bg-card p-4 shadow-s1" aria-label="Detalles de la tutoría">
          <div className="grid gap-y-3">
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">{`Estudiantes supervisados (${t.estudiantes.length})`}</h3>
              {estudiantes}
            </div>
            {hayObservaciones && (
              <div>
                <h3 className="mb-0.5 text-xs font-medium text-muted-foreground">Observaciones</h3>
                {observaciones}
              </div>
            )}
            <p className="border-t pt-3 text-sm">
              <span className="text-muted-foreground">Registrada por </span><span className="font-medium">{t.creadoPorNombre ?? '—'}</span>
              <span className="text-muted-foreground"> · {fmtFecha(t.createdAt)}</span>
              {t.comentarioRevision && <span className="mt-2 block rounded-lg bg-warning/10 px-3 py-2"><span className="text-xs font-medium text-muted-foreground">Vicerrectoría: </span>{t.comentarioRevision}</span>}
            </p>
          </div>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid content-start gap-4 lg:col-span-2">
            <Seccion titulo={`Estudiantes supervisados (${t.estudiantes.length})`}>{estudiantes}</Seccion>
            {hayObservaciones && <Seccion titulo="Observaciones">{observaciones}</Seccion>}
          </div>
          <div className="grid content-start gap-4">
            <Seccion titulo="Registro">
              <p className="text-sm font-medium">{t.creadoPorNombre ?? '—'}</p>
              <p className="text-sm text-muted-foreground">{fmtFecha(t.createdAt)}</p>
              {t.comentarioRevision && (
                <div className="mt-4 rounded-xl bg-warning/10 p-3 text-sm">
                  <p className="text-xs font-medium text-muted-foreground">Comentario de Vicerrectoría</p>
                  <p className="mt-0.5">{t.comentarioRevision}</p>
                </div>
              )}
            </Seccion>
          </div>
        </div>
      )}
    </div>
  );
}
