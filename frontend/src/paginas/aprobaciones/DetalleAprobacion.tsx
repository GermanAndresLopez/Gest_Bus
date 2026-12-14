import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowLeft } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import type { Salida, TipoSolicitud, TipoTransporte, Tutoria } from '../../dominio/tipos';
import { fmtFechaHora } from '../../dominio/fechas';
import { ETIQUETA_TRANSPORTE } from '../../dominio/utilidades';
import { useVehiculos } from '../../hooks/useCatalogos';
import { useAvisos } from '../../componentes/Avisos';
import AlertasPanel from '../../componentes/AlertasPanel';
import { Campo } from '../../componentes/Campo';
import { Cargando, DialogoConfirmar, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { OpcionCaja } from '../../componentes/OpcionCaja';
import ResumenSalida from '../../componentes/ResumenSalida';
import ResumenTutoria from '../../componentes/ResumenTutoria';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

type Accion = 'rechazar' | 'devolver' | null;

export default function DetalleAprobacion() {
  const { tipo, id } = useParams() as { tipo: TipoSolicitud; id: string };
  const navegar = useNavigate();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const { data: vehiculos = [] } = useVehiculos();
  const [accion, setAccion] = useState<Accion>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [tipoTransporte, setTipoTransporte] = useState<TipoTransporte>('ninguno');
  const [comentario, setComentario] = useState('');
  const [errorServidor, setErrorServidor] = useState<string | null>(null);

  const esSalida = tipo === 'salida';
  const solicitudQ = useQuery<Salida | Tutoria>({
    queryKey: [esSalida ? 'salida' : 'tutoria', id],
    queryFn: () => (esSalida ? repos.salidas.obtener(id) : repos.tutorias.obtener(id)),
  });
  const detalleQ = useQuery({ queryKey: ['aprobacion', tipo, id], queryFn: () => repos.aprobaciones.detalle(tipo, id), staleTime: 0 });
  const salida = esSalida ? (solicitudQ.data as Salida | undefined) : undefined;
  const tutoria = !esSalida ? (solicitudQ.data as Tutoria | undefined) : undefined;
  const detalle = detalleQ.data;

  // Precarga la sugerencia del servidor (menor número de vehículos, capacidad más ajustada).
  useEffect(() => {
    if (!detalle || !salida) return;
    setElegidos(detalle.vehiculosSugeridos);
    setTipoTransporte(
      !salida.requiereTransporteInstitucional ? 'ninguno'
        : detalle.vehiculosSugeridos.length ? 'propio' : detalle.transporteExternoDisponible ? 'externo' : 'ninguno',
    );
  }, [detalle, salida?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refrescar = () => {
    for (const k of ['salidas', 'tutorias', 'salida', 'tutoria', 'aprobacion', 'flota', 'ocupacion']) void qc.invalidateQueries({ queryKey: [k] });
  };
  const alExito = (msg: string) => () => { refrescar(); avisos.exito(msg); navegar('/aprobaciones'); };
  const alError = (e: unknown) => { setAccion(null); setErrorServidor(mensajeDeError(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const aprobar = useMutation({
    mutationFn: () => (esSalida
      ? repos.aprobaciones.aprobarSalida(id, tipoTransporte === 'propio' ? elegidos : [], tipoTransporte, comentario.trim() || undefined)
      : repos.aprobaciones.aprobarTutoria(id, comentario.trim() || undefined)),
    onSuccess: alExito('Solicitud aprobada.'), onError: alError,
  });
  const rechazar = useMutation({ mutationFn: (c: string) => repos.aprobaciones.rechazar(tipo, id, c), onSuccess: alExito('Solicitud rechazada.'), onError: alError });
  const devolver = useMutation({ mutationFn: (c: string) => repos.aprobaciones.devolver(tipo, id, c), onSuccess: alExito('Solicitud devuelta al jefe de departamento.'), onError: alError });

  if (solicitudQ.isLoading || detalleQ.isLoading) return <Cargando />;
  const error = solicitudQ.error ?? detalleQ.error;
  if (error || !detalle || (!salida && !tutoria)) {
    return <Alert variant="destructive"><AlertDescription>{error ? mensajeDeError(error) : 'No se encontró la solicitud.'}</AlertDescription></Alert>;
  }

  const estado = (salida ?? tutoria)!.estado;
  if (estado !== 'registrada') {
    return (
      <Alert variant="info">
        <AlertDescription className="flex items-center justify-between gap-4">
          Esta solicitud ya no está pendiente (estado: {estado}).
          <Button variant="outline" size="sm" onClick={() => navegar(`/${esSalida ? 'salidas' : 'tutorias'}/${id}`)}>Ver detalle</Button>
        </AlertDescription>
      </Alert>
    );
  }

  const personas = salida ? salida.numEstudiantes + salida.numDocentes : 0;
  const capacidadElegida = vehiculos.filter((v) => elegidos.includes(v.id)).reduce((a, v) => a + v.capacidadUtil, 0);
  const faltaCapacidad = !!salida && salida.requiereTransporteInstitucional && tipoTransporte === 'propio' && capacidadElegida < personas;
  const sinVehiculos = !!salida && salida.requiereTransporteInstitucional && tipoTransporte === 'propio' && elegidos.length === 0;
  const ocupado = aprobar.isPending || rechazar.isPending || devolver.isPending;

  return (
    <>
      <EncabezadoPagina
        titulo={esSalida ? 'Aprobación de salida de práctica' : 'Aprobación de tutoría o supervisión'}
        subtitulo={`Registrada el ${fmtFechaHora(detalle.registradaEl)}`}
        acciones={<Button variant="ghost" onClick={() => navegar('/aprobaciones')}><ArrowLeft />Volver a la bandeja</Button>}
      />
      <div className="grid gap-6">
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}
        <AlertasPanel alertas={detalle.alertas} />
        {salida ? <ResumenSalida s={salida} /> : <ResumenTutoria t={tutoria!} />}

        {salida && detalle.competidores.length > 0 && (
          <Seccion titulo="Solicitudes que compiten por la flota" descripcion="Ordenadas por fecha de registro." contenidoClassName="p-0">
            <div className="border-t">
              <Table>
                <TableHeader><TableRow><TableHead>Registrada</TableHead><TableHead>Programa(s)</TableHead><TableHead className="text-right">Personas</TableHead><TableHead>Fechas</TableHead></TableRow></TableHeader>
                <TableBody>
                  {detalle.competidores.map((c) => (
                    <TableRow key={c.salidaId} className="cursor-pointer" onClick={() => navegar(`/aprobaciones/salida/${c.salidaId}`)}>
                      <TableCell><Link to={`/aprobaciones/salida/${c.salidaId}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{fmtFechaHora(c.registradaEl)}</Link></TableCell>
                      <TableCell>{c.programas}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.numPersonas}</TableCell>
                      <TableCell>{c.fechas.map((f) => fmtFechaHora(f.fechaHoraSalida)).join(' · ')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Seccion>
        )}

        {salida && salida.requiereTransporteInstitucional && (
          <Seccion titulo="Asignación de transporte">
            <Campo label="Tipo de transporte" className="mb-4 max-w-sm">
              <SelectSimple value={tipoTransporte} onChange={(x) => setTipoTransporte(x as TipoTransporte)} opciones={[
                { value: 'propio', label: ETIQUETA_TRANSPORTE.propio },
                { value: 'externo', label: `${ETIQUETA_TRANSPORTE.externo}${detalle.transporteExternoDisponible ? '' : ' — sin contrato activo'}` },
                { value: 'ninguno', label: 'Sin transporte asignado' },
              ]} />
            </Campo>
            {tipoTransporte === 'propio' && (
              <div className="grid gap-3">
                <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
                  Sugerencia del sistema: <strong>{detalle.vehiculosSugeridos.length
                    ? detalle.vehiculosSugeridos.map((vid) => vehiculos.find((v) => v.id === vid)?.nombre ?? vid).join(' + ')
                    : 'ninguna combinación disponible'}</strong>.
                  {' '}Seleccionado: <strong>{capacidadElegida}</strong> plazas útiles para <strong>{personas}</strong> personas.
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {vehiculos.filter((v) => v.activo).map((v) => (
                    <OpcionCaja key={v.id} htmlFor={`veh-${v.id}`}>
                      <Checkbox id={`veh-${v.id}`} className="mt-0.5" checked={elegidos.includes(v.id)}
                        onCheckedChange={(c) => setElegidos((l) => (c === true ? [...l, v.id] : l.filter((x) => x !== v.id)))} />
                      <span><span className="font-medium">{v.nombre}</span><span className="block text-muted-foreground">{v.placa} · {v.capacidadUtil} plazas útiles</span></span>
                    </OpcionCaja>
                  ))}
                </div>
                {(faltaCapacidad || sinVehiculos) && <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription>La capacidad seleccionada no alcanza para todas las personas.</AlertDescription></Alert>}
              </div>
            )}
            {detalle.requiereConductorAdicional && <Alert variant="warning" className="mt-3"><AlertTriangle className="h-4 w-4" /><AlertDescription>Esta salida requiere conductor adicional.</AlertDescription></Alert>}
          </Seccion>
        )}

        <Seccion titulo="Decisión" descripcion="El comentario es opcional al aprobar y obligatorio al rechazar o devolver.">
          <Textarea id="comentario-aprobacion" aria-label="Comentario de la decisión" rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </Seccion>

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur max-md:bottom-[calc(3.25rem+env(safe-area-inset-bottom))] md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <Button variant="ghost" className="mr-auto text-destructive hover:text-destructive" disabled={ocupado} onClick={() => setAccion('rechazar')}>Rechazar</Button>
          <Button variant="outline" disabled={ocupado} onClick={() => setAccion('devolver')}>Devolver para corrección</Button>
          <Button size="lg" disabled={ocupado || faltaCapacidad || sinVehiculos} onClick={() => aprobar.mutate()}>
            {aprobar.isPending ? 'Aprobando…' : 'Aprobar'}
          </Button>
        </div>
      </div>

      <DialogoConfirmar
        abierto={accion === 'rechazar'} titulo="Rechazar solicitud" colorConfirmar="error" textoConfirmar="Rechazar"
        mensaje="El jefe de departamento recibirá el motivo." pideComentario ocupado={rechazar.isPending}
        onCancelar={() => setAccion(null)} onConfirmar={(c) => rechazar.mutate(c)}
      />
      <DialogoConfirmar
        abierto={accion === 'devolver'} titulo="Devolver para corrección" colorConfirmar="warning" textoConfirmar="Devolver"
        mensaje="El jefe podrá editar la solicitud y reenviarla." pideComentario ocupado={devolver.isPending}
        onCancelar={() => setAccion(null)} onConfirmar={(c) => devolver.mutate(c)}
      />
    </>
  );
}
