import type { Salida } from '../dominio/tipos';
import { duracionSalida, fmtFecha, fmtFechaHora } from '../dominio/fechas';
import { ETIQUETA_TRANSPORTE, textoObservacion } from '../dominio/utilidades';
import { Badge } from '@/components/ui/badge';
import { Dato, EstadoChip, Seccion } from './Comunes';

export function resumenFechas(s: Pick<Salida, 'fechas'>): string {
  if (!s.fechas.length) return '';
  const primera = fmtFecha(s.fechas[0].fechaHoraSalida);
  return s.fechas.length > 1 ? `${primera} (+${s.fechas.length - 1} fechas)` : primera;
}

/** Vista completa de una salida (detalle, aprobación): datos y observaciones a la izquierda; fechas, transporte y registro a la derecha. */
export default function ResumenSalida({ s }: { s: Salida }) {
  const personas = s.numEstudiantes + s.numDocentes;
  const vehiculos = [...new Set(s.asignaciones.map((a) => a.vehiculoNombre))];
  const hayObservaciones = s.observaciones.length > 0 || !!s.observacionLibre;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="grid content-start gap-4 lg:col-span-2">
        <Seccion titulo="Datos de la práctica" acciones={<EstadoChip estado={s.estado} />}>
          <div className="grid gap-x-8 sm:grid-cols-2">
            <Dato etiqueta="Facultad(es)">{[...new Set(s.programas.map((p) => p.facultadNombre))].join(' · ')}</Dato>
            <Dato etiqueta="Programa(s)">{s.programas.map((p) => p.nombre).join(' · ')}</Dato>
            <Dato etiqueta="Asignatura(s)">{s.asignaturas.map((a) => a.nombre).join(' · ')}</Dato>
            <Dato etiqueta="Docente(s) tutor(es)">{s.docentes.map((d) => d.nombreCompleto).join(' · ')}</Dato>
            <Dato etiqueta="Ciudad(es) de práctica">{s.ciudades.map((c) => `${c.nombre} (${c.departamentoNombre})`).join(' · ')}</Dato>
            <Dato etiqueta="Lugar de práctica">{s.lugar}</Dato>
            <Dato etiqueta="Personas">{s.numEstudiantes} estudiantes + {s.numDocentes} docentes = <strong>{personas}</strong></Dato>
          </div>
          <Dato etiqueta="Objetivo de la práctica"><p className="whitespace-pre-wrap">{s.objetivo}</p></Dato>
        </Seccion>

        <Seccion titulo="Observaciones">
          {hayObservaciones ? (
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {s.observaciones.map((o) => <li key={o.observacionId}>{textoObservacion(o.texto, o.valor)}</li>)}
              {s.observacionLibre && <li>{s.observacionLibre}</li>}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Sin observaciones.</p>}
        </Seccion>
      </div>

      <div className="grid content-start gap-4">
        <Seccion titulo={s.fechas.length > 1 ? 'Fechas (salida recurrente)' : 'Fecha'}>
          <ul className="grid gap-3">
            {s.fechas.map((f, i) => (
              <li key={f.id ?? i} className="text-sm">
                <div className="font-medium">{fmtFechaHora(f.fechaHoraSalida)}</div>
                <div className="text-muted-foreground">→ {fmtFechaHora(f.fechaHoraRegreso)}</div>
                <div className="text-xs text-muted-foreground">Duración: {duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)}</div>
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion titulo="Transporte">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{s.requiereTransporteInstitucional ? ETIQUETA_TRANSPORTE[s.tipoTransporte] : ETIQUETA_TRANSPORTE.ninguno}</Badge>
            {s.requiereConductorAdicional && <Badge variant="warning">Conductor adicional</Badge>}
            {s.requierePoliza && <Badge variant="info">Activar póliza</Badge>}
          </div>
          {s.requiereTransporteInstitucional && s.tipoTransporte === 'ninguno' && (
            <p className="mt-2 text-xs text-muted-foreground">Sin transporte asignado: pendiente de revisión de Vicerrectoría.</p>
          )}
          {vehiculos.length > 0 && <div className="mt-3"><Dato etiqueta="Vehículo(s) asignado(s)">{vehiculos.join(', ')}</Dato></div>}
        </Seccion>

        <Seccion titulo="Registro">
          <Dato etiqueta="Registrada por">{s.creadoPorNombre ?? '—'}<div className="text-xs text-muted-foreground">{fmtFechaHora(s.createdAt)}</div></Dato>
          {s.comentarioRevision && <Dato etiqueta="Comentario de Vicerrectoría">{s.comentarioRevision}</Dato>}
        </Seccion>
      </div>
    </div>
  );
}
