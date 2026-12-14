import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { duracionSalida, fmtFechaHora } from '../../dominio/fechas';
import { ETIQUETA_TRANSPORTE, textoObservacion } from '../../dominio/utilidades';
import { NOMBRE_UNIVERSIDAD, RUTA_LOGO } from '../../config';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Cargando } from '../../componentes/Comunes';

const Fila = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="flex border-b border-neutral-300 py-1.5">
    <div className="w-48 shrink-0 font-bold">{k}</div>
    <div className="grow">{children || '—'}</div>
  </div>
);

/** Detalle imprimible de una salida APROBADA (para Servicios Generales y el conductor). RF15. */
export default function ImprimirSalida() {
  const { id } = useParams() as { id: string };
  const { data: s, isLoading, error } = useQuery({ queryKey: ['salida', id], queryFn: () => repos.salidas.obtener(id) });

  if (isLoading) return <Cargando />;
  if (error || !s) return <Alert variant="destructive" className="m-4"><AlertDescription>{error ? mensajeDeError(error) : 'No se encontró la salida.'}</AlertDescription></Alert>;
  if (s.estado !== 'aprobada') return <Alert variant="warning" className="m-4"><AlertDescription>Solo se puede imprimir el detalle de una salida aprobada.</AlertDescription></Alert>;

  const vehiculos = [...new Set(s.asignaciones.map((a) => a.vehiculoNombre))];

  return (
    <div className="mx-auto max-w-[820px] bg-white p-6 text-sm text-black">
      <style>{'@page { margin: 14mm; }'}</style>
      <div className="no-imprimir mb-4 flex gap-2">
        <Button onClick={() => window.print()}>Imprimir / guardar como PDF</Button>
        <Button variant="ghost" onClick={() => window.history.back()}>Volver</Button>
      </div>

      <div className="mb-4 flex items-center gap-4">
        <img src={RUTA_LOGO} alt="" className="h-14" />
        <div>
          <div className="text-lg font-bold leading-tight">{NOMBRE_UNIVERSIDAD.toUpperCase()}</div>
          <div>Vicerrectoría Académica – Salida de práctica estudiantil aprobada</div>
        </div>
      </div>
      <hr className="mb-2 border-neutral-400" />

      <Fila k="Facultad(es)">{[...new Set(s.programas.map((p) => p.facultadNombre))].join(' · ')}</Fila>
      <Fila k="Programa(s)">{s.programas.map((p) => p.nombre).join(' · ')}</Fila>
      <Fila k="Asignatura(s)">{s.asignaturas.map((a) => a.nombre).join(' · ')}</Fila>
      <Fila k="Docente(s) tutor(es)">{s.docentes.map((d) => d.nombreCompleto).join(' · ')}</Fila>
      <Fila k="Ciudad(es)">{s.ciudades.map((c) => c.nombre).join(' · ')}</Fila>
      <Fila k="Lugar de práctica">{s.lugar}</Fila>
      <Fila k="Pasajeros">{s.numEstudiantes} estudiantes + {s.numDocentes} docentes = {s.numEstudiantes + s.numDocentes}</Fila>
      <Fila k="Fechas">
        {s.fechas.map((f, i) => (
          <div key={i}>Salida {fmtFechaHora(f.fechaHoraSalida)} – Regreso {fmtFechaHora(f.fechaHoraRegreso)} ({duracionSalida(f.fechaHoraSalida, f.fechaHoraRegreso)})</div>
        ))}
      </Fila>
      <Fila k="Transporte">{s.requiereTransporteInstitucional ? ETIQUETA_TRANSPORTE[s.tipoTransporte] : ETIQUETA_TRANSPORTE.ninguno}</Fila>
      {vehiculos.length > 0 && <Fila k="Vehículo(s) asignado(s)">{vehiculos.join(', ')}</Fila>}
      <Fila k="Conductor adicional">{s.requiereConductorAdicional ? 'SÍ – destino fuera de la región Caribe (dos conductores)' : 'No'}</Fila>
      <Fila k="Póliza">{s.requierePoliza ? 'Activar póliza de estudiantes y docente(s)' : 'No indicada'}</Fila>
      <Fila k="Objetivo"><span className="whitespace-pre-wrap">{s.objetivo}</span></Fila>
      <Fila k="Observaciones">
        {s.observaciones.map((o) => <div key={o.observacionId}>• {textoObservacion(o.texto, o.valor)}</div>)}
        {s.observacionLibre && <div>• {s.observacionLibre}</div>}
      </Fila>
      <Fila k="Aprobada">{fmtFechaHora(s.fechaRevision)}</Fila>
      <p className="mt-4 text-xs text-neutral-600">Generado el {fmtFechaHora(new Date().toISOString())}. Solo una salida aprobada aparta vehículo.</p>
    </div>
  );
}
