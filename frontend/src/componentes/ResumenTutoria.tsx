import type { Tutoria } from '../dominio/tipos';
import { fmtDias, fmtFecha } from '../dominio/fechas';
import { textoObservacion } from '../dominio/utilidades';
import { Dato, EstadoChip, Seccion } from './Comunes';

/** Vista completa de una tutoría o supervisión. Nunca muestra vehículos: no usan flota institucional. */
export default function ResumenTutoria({ t }: { t: Tutoria }) {
  const hayObservaciones = t.observaciones.length > 0 || !!t.observacionLibre;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid content-start gap-4 lg:col-span-2">
        <Seccion titulo="Datos" acciones={<EstadoChip estado={t.estado} />}>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <Dato etiqueta="Facultad">{t.facultadNombre}</Dato>
            <Dato etiqueta="Programa">{t.programaNombre}</Dato>
            <Dato etiqueta="Asignatura">{t.asignaturaNombre}</Dato>
            <Dato etiqueta="Docente tutor / supervisor">{t.docenteNombre}</Dato>
            <Dato etiqueta="Ciudad(es)">{t.ciudades.map((c) => c.nombre).join(' · ')}</Dato>
            <Dato etiqueta="Lugar de tutoría o supervisión">{t.lugar}</Dato>
          </div>
        </Seccion>

        <Seccion titulo={`Estudiantes supervisados (${t.estudiantes.length})`}>
          <ul className="divide-y rounded-lg border text-sm">
            {t.estudiantes.map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span>{e.nombre}</span>
                {e.identificacion && <span className="text-muted-foreground tabular-nums">{e.identificacion}</span>}
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion titulo="Observaciones">
          {hayObservaciones ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {t.observaciones.map((o) => <li key={o.observacionId}>{textoObservacion(o.texto, o.valor)}</li>)}
              {t.observacionLibre && <li>{t.observacionLibre}</li>}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Sin observaciones.</p>}
        </Seccion>
      </div>

      <div className="grid content-start gap-4">
        <Seccion titulo="Fechas">
          <Dato etiqueta="Salida → regreso">{fmtFecha(t.fechaSalida)} → {fmtFecha(t.fechaRegreso)}</Dato>
          <Dato etiqueta="Duración">{fmtDias(t.duracionDias)} días</Dato>
          <Dato etiqueta="Medio de transporte">{t.medioTransporte === 'aereo' ? 'Aéreo' : 'Terrestre'} <span className="text-muted-foreground">(informativo)</span></Dato>
        </Seccion>
        <Seccion titulo="Registro">
          <Dato etiqueta="Registrada por">{t.creadoPorNombre ?? '—'}<div className="text-xs text-muted-foreground">{fmtFecha(t.createdAt)}</div></Dato>
          {t.comentarioRevision && <Dato etiqueta="Comentario de Vicerrectoría">{t.comentarioRevision}</Dato>}
        </Seccion>
      </div>
    </div>
  );
}
