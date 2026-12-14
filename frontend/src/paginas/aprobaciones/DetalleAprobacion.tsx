import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ChevronDown } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import type { Salida, TipoSolicitud, TipoTransporte, Tutoria } from '../../dominio/tipos';
import { fmtFechaHora } from '../../dominio/fechas';
import { useVehiculos } from '../../hooks/useCatalogos';
import { useAvisos } from '../../componentes/Avisos';
import AlertasPanel from '../../componentes/AlertasPanel';
import AsignacionTransporte, { analizarFlota, motivoBloqueo } from '../../componentes/AsignacionTransporte';
import { Cargando, DialogoConfirmar, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import ResumenSalida from '../../componentes/ResumenSalida';
import ResumenTutoria from '../../componentes/ResumenTutoria';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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

  // Ocupación real de la flota en TODAS las fechas de la salida (los buses ocupados quedan bloqueados).
  const personasSalida = salida ? salida.numEstudiantes + salida.numDocentes : 0;
  const dispQ = useQuery({
    queryKey: ['disponibilidad-aprobacion', id, salida?.fechas.map((f) => `${f.fechaHoraSalida}|${f.fechaHoraRegreso}`).join(',')],
    queryFn: () => repos.flota.disponibilidad(salida!.fechas.map((f) => ({ desde: f.fechaHoraSalida, hasta: f.fechaHoraRegreso })), personasSalida),
    enabled: !!salida && salida.requiereTransporteInstitucional && salida.fechas.length > 0,
    staleTime: 0,
  });
  const analisis = analizarFlota(vehiculos, dispQ.data, personasSalida);

  // Precarga la sugerencia del servidor (menor número de vehículos, capacidad más ajustada).
  useEffect(() => {
    if (!detalle || !salida) return;
    setElegidos(detalle.vehiculosSugeridos);
    setTipoTransporte(
      !salida.requiereTransporteInstitucional ? 'ninguno'
        : detalle.vehiculosSugeridos.length ? 'propio' : detalle.transporteExternoDisponible ? 'externo' : 'ninguno',
    );
  }, [detalle, salida?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Si al cargar la ocupación algún bus preseleccionado resulta ocupado, se quita solo (y se deja de sugerirlo).
  useEffect(() => {
    if (!dispQ.data) return;
    setElegidos((l) => { const libres = l.filter((x) => !analisis.ocupados.has(x)); return libres.length === l.length ? l : libres; });
  }, [dispQ.data]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const bloqueo = salida ? motivoBloqueo(analisis, tipoTransporte, elegidos, salida.requiereTransporteInstitucional, detalle.transporteExternoDisponible) : null;
  const esperandoFlota = !!salida && salida.requiereTransporteInstitucional && tipoTransporte === 'propio' && dispQ.isLoading;
  const ocupado = aprobar.isPending || rechazar.isPending || devolver.isPending;

  return (
    <>
      <EncabezadoPagina
        titulo={esSalida ? 'Aprobación de salida de práctica' : 'Aprobación de tutoría o supervisión'}
        subtitulo={`Registrada el ${fmtFechaHora(detalle.registradaEl)}`}
        acciones={<Button variant="ghost" onClick={() => navegar('/aprobaciones')}><ArrowLeft />Volver a la bandeja</Button>}
      />
      <div className="grid gap-4">
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        {/* Dos columnas: la solicitud y el transporte (izquierda); avisos y decisión (derecha). */}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid gap-4">
        {salida ? <ResumenSalida s={salida} compacto /> : <ResumenTutoria t={tutoria!} compacto />}

        {salida && salida.requiereTransporteInstitucional && (
          <AsignacionTransporte
            analisis={analisis} cargando={dispQ.isLoading} tipo={tipoTransporte} onTipo={setTipoTransporte}
            elegidos={elegidos} onElegidos={setElegidos} sugeridos={detalle.vehiculosSugeridos}
            externoDisponible={detalle.transporteExternoDisponible} requiereConductorAdicional={detalle.requiereConductorAdicional} bloqueo={bloqueo}
          />
        )}

        {salida && detalle.competidores.length > 0 && (
          <details className="group rounded-2xl bg-card shadow-s1 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span>
                <span className="text-base font-semibold">Solicitudes que compiten por la flota</span>
                <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium tabular-nums">{detalle.competidores.length}</span>
                <span className="block text-sm text-muted-foreground">Ordenadas por fecha de registro. Toque para ver el detalle.</span>
              </span>
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180" aria-hidden />
            </summary>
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
          </details>
        )}

        </div>

        <div className="grid gap-4">
        <AlertasPanel alertas={detalle.alertas} />

        {/* Decisión: lo último que se hace. Un solo botón relleno (Aprobar); lo demás, jerarquía menor. */}
        <Seccion titulo="Decisión" descripcion="Comentario opcional; obligatorio al rechazar o devolver.">
          <Textarea id="comentario-aprobacion" aria-label="Comentario de la decisión" placeholder="Comentario para el jefe de departamento" rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          <div className="mt-3 grid gap-2">
            <Button size="lg" className="w-full" disabled={ocupado || !!bloqueo || esperandoFlota} onClick={() => aprobar.mutate()}>
              {aprobar.isPending ? 'Aprobando…' : 'Aprobar'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" disabled={ocupado} onClick={() => setAccion('devolver')}>Devolver</Button>
              <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={ocupado} onClick={() => setAccion('rechazar')}>Rechazar</Button>
            </div>
          </div>
          {bloqueo && <p className="mt-2 text-center text-xs text-muted-foreground">Aprobar se activa cuando se resuelva el aviso de transporte.</p>}
        </Seccion>
        </div>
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
