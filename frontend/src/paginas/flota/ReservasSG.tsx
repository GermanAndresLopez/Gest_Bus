import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, ClipboardCheck, Armchair, MapPin, Plus, Bus } from 'lucide-react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { ReservaSG } from '../../dominio/tipos';
import { ahoraIso, fmtFechaHora, inputLocalAIso, isoAInputLocal } from '../../dominio/fechas';
import { mensajeDeError } from '../../data/errores';
import { useVehiculos } from '../../hooks/useCatalogos';
import { useTerritorio, type OpcionCiudad } from '../../hooks/useTerritorio';
import { calcularRuta, geocodificarCiudad } from '../../servicios/lugares';
import { InfoRuta } from '../../componentes/SelectorLugar';
import { SelectorUbicacion } from '../../componentes/SelectorUbicacion';
import { useAvisos } from '../../componentes/Avisos';
import { Campo, ReservaMensajes } from '../../componentes/Campo';
import { Aparece, BarraPasos, EditarPaso, Filas, Grupo, Paso, type DefPaso } from '../../componentes/PasosFormulario';
import { VentanaEnContenido } from '../../componentes/VentanaEnContenido';
import { useSalirSinGuardar } from '../../hooks/useSalirSinGuardar';
import { DialogoConfirmar, EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

interface Ed { id?: string | null; motivo: string; descripcion: string; ciudadId: string; numPersonas: string; salida: string; regreso: string; vehiculos: string[] }
const VACIA: Ed = { motivo: '', descripcion: '', ciudadId: '', numPersonas: '', salida: '', regreso: '', vehiculos: [] };

const PASOS: DefPaso[] = [
  { titulo: 'La reserva', icono: Armchair }, { titulo: 'Fechas y vehículos', corto: 'Fechas', icono: CalendarDays }, { titulo: 'Resumen', icono: ClipboardCheck },
];

const COLUMNAS: Columnas<ReservaSG> = {
  motivo: { valor: (r) => r.motivo },
  destino: { valor: (r) => r.ciudadNombre ?? null },
  personas: { valor: (r) => r.numPersonas },
  salida: { valor: (r) => ms(r.fechaHoraSalida), fecha: true },
  regreso: { valor: (r) => ms(r.fechaHoraRegreso), fecha: true },
  estado: { valor: (r) => r.estado },
};

export default function ReservasSG() {
  const { tieneRol } = useAuth();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [ed, setEd] = useState<Ed | null>(null);
  const [aCancelar, setACancelar] = useState<ReservaSG | null>(null);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [paso, setPaso] = useState(0);
  const [maxPaso, setMaxPaso] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [intento, setIntento] = useState(false); // ya intentó avanzar: se muestran los errores del paso
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const cuerpo = useRef<HTMLDivElement>(null);
  const eligioBus = useRef(false); // si la persona ya escogió buses a mano, el sistema deja de sugerir
  const { data: vehiculos = [] } = useVehiculos();
  const { departamentos, opciones: opcionesCiudades, cargando: cargandoCiudades, asegurarCiudad } = useTerritorio();
  const [opCiudad, setOpCiudad] = useState<OpcionCiudad | null>(null);
  const [creandoCiudad, setCreandoCiudad] = useState(false);
  const { data: reservasDatos = [], isLoading } = useQuery({ queryKey: ['flota', 'reservas'], queryFn: () => repos.flota.reservas() });
  const o = useOrden(reservasDatos, COLUMNAS, { col: 'salida' });
  const reservas = o.ordenados;
  const puedeEditar = tieneRol('servicios_generales', 'admin');
  const puedeAprobar = tieneRol('vicerrectoria');
  const refrescar = () => { for (const k of ['flota', 'ocupacion']) void qc.invalidateQueries({ queryKey: [k] }); };

  const guardar = useMutation({
    mutationFn: (x: Ed) => repos.flota.guardarReserva({
      id: x.id ?? null, motivo: x.motivo.trim(), descripcion: x.descripcion.trim() || null, ciudadId: x.ciudadId || null,
      numPersonas: Number(x.numPersonas), fechaHoraSalida: inputLocalAIso(x.salida), fechaHoraRegreso: inputLocalAIso(x.regreso), vehiculos: x.vehiculos,
    }),
    onSuccess: (r) => {
      avisos.exito(r.estado === 'aprobada' ? 'Reserva registrada y aprobada.' : 'Reserva registrada; pendiente de aprobación.');
      setEd(null); setErrorServidor(null); refrescar();
    },
    onError: (e) => setErrorServidor(mensajeDeError(e)),
  });
  const aprobar = useMutation({
    mutationFn: (r: ReservaSG) => repos.flota.aprobarReserva(r.id, r.vehiculos),
    onSuccess: () => { avisos.exito('Reserva aprobada.'); refrescar(); }, onError: avisos.error,
  });
  const cancelar = useMutation({
    mutationFn: (id: string) => repos.flota.cancelarReserva(id),
    onSuccess: () => { avisos.exito('Reserva cancelada.'); setACancelar(null); refrescar(); },
    onError: (e) => { setACancelar(null); avisos.error(e); },
  });

  const ciudadActual = opCiudad ?? opcionesCiudades.find((o) => o.ciudadId && o.ciudadId === ed?.ciudadId) ?? null;
  const elegirCiudad = async (op: OpcionCiudad) => {
    setOpCiudad(op); setCreandoCiudad(true);
    try { const ciudadId = await asegurarCiudad(op); setEd((x) => x && { ...x, ciudadId }); }
    catch (e) { setOpCiudad(null); avisos.error(e); } finally { setCreandoCiudad(false); }
  };
  const geoQ = useQuery({
    queryKey: ['geo-ciudad', ciudadActual?.nombre, ciudadActual?.departamento],
    queryFn: ({ signal }) => geocodificarCiudad(ciudadActual!.nombre, ciudadActual!.departamento, signal),
    enabled: !!ciudadActual && ciudadActual.lat == null, staleTime: Infinity, retry: 0,
  });
  const centro = ciudadActual?.lat != null ? { lat: ciudadActual.lat, lng: ciudadActual.lng! } : geoQ.data ?? null;
  const rutaQ = useQuery({
    queryKey: ['ruta', centro?.lat.toFixed(4), centro?.lng.toFixed(4)], queryFn: ({ signal }) => calcularRuta(centro!, signal),
    enabled: !!centro, staleTime: Infinity, retry: 1,
  });
  /** Buses que cubren a las personas: los de mayor capacidad primero y, al final, el más pequeño que alcance. */
  const sugerir = (personas: number): string[] => {
    if (!(personas > 0)) return [];
    const activos = vehiculos.filter((v) => v.activo).sort((a, b) => b.capacidadUtil - a.capacidadUtil);
    const elegidos: string[] = []; let falta = personas;
    while (falta > 0 && elegidos.length < activos.length) {
      const libres = activos.filter((v) => !elegidos.includes(v.id));
      const unico = [...libres].reverse().find((v) => v.capacidadUtil >= falta); // el más pequeño que cubre lo que falta
      const v = unico ?? libres[0];
      elegidos.push(v.id); falta -= v.capacidadUtil;
    }
    return elegidos;
  };
  const cambiarPersonas = (texto: string) => {
    setEd((x) => x && { ...x, numPersonas: texto, vehiculos: eligioBus.current ? x.vehiculos : sugerir(Number(texto)) });
  };
  const capacidad = (ed?.vehiculos ?? []).reduce((t, id) => t + (vehiculos.find((v) => v.id === id)?.capacidadUtil ?? 0), 0);
  const personas = Number(ed?.numPersonas) || 0;
  const abrir = () => { eligioBus.current = false; setOpCiudad(null); setErrorServidor(null); setEd(VACIA); setPaso(0); setMaxPaso(0); setDir(1); setIntento(false); };
  const sucio = !!ed && JSON.stringify(ed) !== JSON.stringify(VACIA);
  const { cerrar, dialogo: dialogoSalir } = useSalirSinGuardar(sucio, guardar.isPending, () => setEd(null));
  const capacidadFlota = vehiculos.filter((v) => v.activo).reduce((t, v) => t + v.capacidadUtil, 0);
  const errMotivo = !ed ? undefined : !ed.motivo.trim() ? 'Indique el motivo' : ed.motivo.trim().length < 3 ? 'Escriba al menos 3 caracteres' : ed.motivo.length > 120 ? 'Máximo 120 caracteres' : undefined;
  const errDescripcion = ed && ed.descripcion.length > 500 ? 'Máximo 500 caracteres' : undefined;
  const nPers = Number(ed?.numPersonas);
  const errPersonas = !ed ? undefined : !ed.numPersonas.trim() ? 'Indique cuántas personas' : !Number.isInteger(nPers) || nPers < 1 ? 'Debe ser un número entero mayor que 0'
    : capacidadFlota > 0 && nPers > capacidadFlota ? `Supera la capacidad de la flota (${capacidadFlota} plazas)` : undefined;
  const errCiudad = ed && !ed.ciudadId ? 'Elija la ciudad de destino' : undefined;
  const paso0Ok = !!ed && !errMotivo && !errDescripcion && !errPersonas && !errCiudad;
  const regresoMal = !!ed && !!ed.salida && !!ed.regreso && ed.regreso <= ed.salida;
  const ahora = isoAInputLocal(ahoraIso());
  const salidaPasada = !!ed?.salida && ed.salida < ahora;
  const paso1Ok = !!ed && !!ed.salida && !salidaPasada && !!ed.regreso && !regresoMal && ed.vehiculos.length > 0 && capacidad >= personas;
  const ultimo = paso === PASOS.length - 1;
  const irA = (i: number) => { setDir(i >= paso ? 1 : -1); setPaso(i); setIntento(false); cuerpo.current?.scrollTo({ top: 0 }); };
  const siguiente = () => {
    if (!(paso === 0 ? paso0Ok : paso1Ok)) { setIntento(true); return; }
    setMaxPaso((m) => Math.max(m, paso + 1));
    irA(paso + 1);
  };
  const fmt = (v: string) => (v ? fmtFechaHora(inputLocalAIso(v)) : '—');
  const colSpan = puedeEditar || puedeAprobar ? 8 : 7;

  return (
    <>
      <EncabezadoPagina titulo="Reservas de Servicios Generales" subtitulo="Uso de los vehículos para actividades propias de la universidad."
        acciones={puedeEditar && <Button onClick={abrir}><Plus />Nueva reserva</Button>} />
      <Card>
        <Table>
          <TableHeader><TableRow>
            <CabeceraOrden id="motivo" col={o.col} dir={o.dir} onOrden={o.alternar}>Motivo</CabeceraOrden><CabeceraOrden id="destino" col={o.col} dir={o.dir} onOrden={o.alternar}>Destino</CabeceraOrden><CabeceraOrden id="personas" col={o.col} dir={o.dir} onOrden={o.alternar} className="text-right">Personas</CabeceraOrden>
            <CabeceraOrden id="salida" fecha col={o.col} dir={o.dir} onOrden={o.alternar}>Salida</CabeceraOrden><CabeceraOrden id="regreso" fecha col={o.col} dir={o.dir} onOrden={o.alternar}>Regreso</CabeceraOrden><TableHead>Vehículos</TableHead><CabeceraOrden id="estado" col={o.col} dir={o.dir} onOrden={o.alternar}>Estado</CabeceraOrden>
            {(puedeEditar || puedeAprobar) && <TableHead className="text-right">Acciones</TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {isLoading && <FilasCargando columnas={colSpan} />}
            {reservas.map((r) => (
              <TableRow key={r.id}>
                <TableCell>{r.motivo}</TableCell><TableCell>{r.ciudadNombre ?? '—'}</TableCell><TableCell className="text-right">{r.numPersonas}</TableCell>
                <TableCell>{fmtFechaHora(r.fechaHoraSalida)}</TableCell><TableCell>{fmtFechaHora(r.fechaHoraRegreso)}</TableCell>
                <TableCell>{r.vehiculos.map((id) => vehiculos.find((v) => v.id === id)?.nombre ?? id).join(', ')}</TableCell>
                <TableCell><Badge variant={r.estado === 'aprobada' ? 'success' : r.estado === 'registrada' ? 'info' : 'muted'}>{r.estado}</Badge></TableCell>
                {(puedeEditar || puedeAprobar) && (
                  <TableCell className="text-right">
                    {r.estado === 'registrada' && puedeAprobar && <Button size="sm" variant="ghost" onClick={() => aprobar.mutate(r)}>Aprobar</Button>}
                    {puedeEditar && (r.estado === 'registrada' || r.estado === 'aprobada') && (
                      <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setACancelar(r)}>Cancelar</Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
            {!isLoading && reservas.length === 0 && <TableRow><TableCell colSpan={colSpan}>No hay reservas.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>

      {ed && (
        <VentanaEnContenido titulo="Nueva reserva de Servicios Generales" alCerrar={cerrar} bloqueada={guardar.isPending || creandoCiudad} className="max-w-3xl max-h-[34rem]">
          <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={(e) => { e.preventDefault(); if (ultimo) setConfirmarEnvio(true); else siguiente(); }}>
            <div className="shrink-0 border-b px-5 pb-4 pt-4 sm:px-7">
              <h1 className="mb-3 pr-10 text-2xl font-bold leading-tight tracking-tight">Nueva reserva de Servicios Generales</h1>
              <BarraPasos pasos={PASOS} actual={paso} maximo={maxPaso} onIr={irA} />
            </div>
            <ReservaMensajes.Provider value>
            <div ref={cuerpo} className="campos-uniformes grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-3.5 sm:px-7">
              {errorServidor && <Alert variant="destructive"><AlertDescription>{errorServidor}</AlertDescription></Alert>}

              {paso === 0 && (
                <Paso direccion={dir} titulo="La reserva">
                  <Grupo icono={Armchair} titulo="Actividad">
                    <div className="grid gap-x-4 gap-y-6">
                      <Campo label="Motivo" requerido error={ed.motivo && errMotivo ? errMotivo : intento ? errMotivo : undefined}><Input maxLength={150} value={ed.motivo} onChange={(e) => setEd({ ...ed, motivo: e.target.value })} /></Campo>
                      <Campo label="Descripción (opcional)" error={errDescripcion}><Textarea rows={2} maxLength={600} value={ed.descripcion} onChange={(e) => setEd({ ...ed, descripcion: e.target.value })} /></Campo>
                    </div>
                  </Grupo>
                  <Grupo icono={MapPin} titulo="Destino y personas">
                    <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
                      <SelectorUbicacion departamentos={departamentos} opciones={opcionesCiudades} actual={ciudadActual} cargando={cargandoCiudades || creandoCiudad} error={intento ? errCiudad : undefined}
                        onElegir={(op) => void elegirCiudad(op)} onLimpiar={() => { setOpCiudad(null); setEd({ ...ed, ciudadId: '' }); }} />
                      <Campo label="Número de personas" requerido error={ed.numPersonas && errPersonas ? errPersonas : intento ? errPersonas : undefined}>
                        <Input type="number" inputMode="numeric" min={1} step={1} max={capacidadFlota || undefined} value={ed.numPersonas} onChange={(e) => cambiarPersonas(e.target.value)} />
                      </Campo>
                    </div>
                    <div className="min-h-[5.5rem]">{ciudadActual ? <InfoRuta detalle={null} ruta={rutaQ.data ?? null} cargando={(rutaQ.isFetching || geoQ.isFetching) && !rutaQ.data} error={rutaQ.isError && !rutaQ.data} ciudad={ciudadActual.nombre} /> : (
                      <p className="mt-3 text-[13px] text-muted-foreground">Elija la ciudad para ver la distancia desde Valledupar y el tiempo estimado en bus.</p>
                    )}</div>
                  </Grupo>
                </Paso>
              )}

              {paso === 1 && (
                <Paso direccion={dir} titulo="Fechas y vehículos">
                  <Grupo icono={CalendarDays} titulo="Fechas">
                    <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
                      <Campo label="Salida" requerido error={salidaPasada ? 'No puede ser anterior a hoy' : intento && !ed.salida ? 'Indique la salida' : undefined}><SelectorFecha conHora min={ahora} value={ed.salida} onChange={(x) => setEd({ ...ed, salida: x })} /></Campo>
                      <Campo label="Regreso" requerido error={regresoMal ? 'Debe ser posterior a la salida' : intento && !ed.regreso ? 'Indique el regreso' : undefined}>
                        <SelectorFecha conHora min={ed.salida || ahora} value={ed.regreso} onChange={(x) => setEd({ ...ed, regreso: x })} />
                      </Campo>
                    </div>
                  </Grupo>
                  <Grupo icono={Bus} titulo="Vehículos">
                    <fieldset className="grid gap-2">
                      <legend className="sr-only">Vehículos</legend>
                      <div className="grid gap-x-4 gap-y-1 md:grid-cols-2">
                        {vehiculos.filter((v) => v.activo).map((v, i) => (
                          <Aparece key={v.id} retraso={200 + i * 70}>
                            <div className="flex min-h-11 items-center gap-3 fine:min-h-9">
                              <Checkbox id={`rsg-${v.id}`} checked={ed.vehiculos.includes(v.id)} disabled={capacidad >= personas && !ed.vehiculos.includes(v.id)}
                                onCheckedChange={(c) => { eligioBus.current = true; setEd({ ...ed, vehiculos: c === true ? [...ed.vehiculos, v.id] : ed.vehiculos.filter((x) => x !== v.id) }); }} />
                              <Label htmlFor={`rsg-${v.id}`} className={`flex-1 cursor-pointer py-2 text-[15px] font-normal ${capacidad >= personas && !ed.vehiculos.includes(v.id) ? 'cursor-not-allowed opacity-50' : ''}`}>{`${v.nombre} (${v.capacidadUtil} plazas)`}</Label>
                            </div>
                          </Aparece>
                        ))}
                      </div>
                      <p className={intento && capacidad < personas ? 'text-[13px] text-destructive' : 'text-[13px] text-muted-foreground'}>
                        <span className="font-medium tabular-nums">{capacidad} / {personas} plazas</span>
                        {capacidad < personas ? ` · faltan ${personas - capacidad}: elija más buses.` : capacidad >= personas ? ' · ya alcanza: para cambiar de bus, desmarque uno.' : ' · elija más buses.'}
                      </p>
                    </fieldset>
                  </Grupo>
                </Paso>
              )}

              {paso === 2 && (
                <Paso direccion={dir} titulo="Resumen">
                  <div className="grid gap-5 md:grid-cols-2">
                    <Grupo icono={Armchair} titulo="La reserva" accion={<EditarPaso onClick={() => irA(0)} />}>
                      <Filas filas={[
                        ['Motivo', ed.motivo.trim() || '—'],
                        ['Descripción', ed.descripcion.trim() || '—'],
                        ['Destino', ciudadActual ? `${ciudadActual.nombre}, ${ciudadActual.departamento}` : '—'],
                        ['Personas', ed.numPersonas || '—'],
                      ]} />
                    </Grupo>
                    <Grupo icono={CalendarDays} titulo="Fechas y vehículos" accion={<EditarPaso onClick={() => irA(1)} />}>
                      <Filas filas={[
                        ['Salida', fmt(ed.salida)],
                        ['Regreso', fmt(ed.regreso)],
                        ['Vehículos', ed.vehiculos.map((id) => vehiculos.find((v) => v.id === id)?.nombre ?? id).join(', ') || '—'],
                      ]} />
                    </Grupo>
                  </div>
                </Paso>
              )}
            </div>
            </ReservaMensajes.Provider>
            <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
              {paso === 0 ? (
                <Button type="button" variant="ghost" size="lg" onClick={cerrar} disabled={guardar.isPending}>Cancelar</Button>
              ) : (
                <Button type="button" variant="ghost" size="lg" onClick={() => irA(paso - 1)} disabled={guardar.isPending}><ArrowLeft />Atrás</Button>
              )}
              {ultimo ? (
                <Button key="enviar" type="button" size="lg" disabled={guardar.isPending} onClick={() => setConfirmarEnvio(true)}>{guardar.isPending ? 'Guardando…' : 'Registrar reserva'}</Button>
              ) : (
                <Button key="siguiente" type="button" size="lg" onClick={siguiente}>Siguiente</Button>
              )}
            </div>
          </form>
        </VentanaEnContenido>
      )}
      <DialogoConfirmar abierto={confirmarEnvio && !!ed} titulo="Revise antes de enviar" textoConfirmar="Sí, registrar reserva" textoCancelar="Revisar de nuevo"
        mensaje="Verifique que todos los datos de la reserva estén correctos. Al registrarla se apartan los vehículos elegidos en esas fechas."
        ocupado={guardar.isPending} onCancelar={() => setConfirmarEnvio(false)} onConfirmar={() => { setConfirmarEnvio(false); if (ed && paso0Ok && paso1Ok) guardar.mutate(ed); }} />
      {dialogoSalir}

      <DialogoConfirmar abierto={!!aCancelar} titulo="Cancelar reserva" mensaje="Se liberarán los vehículos de esta reserva." colorConfirmar="error" textoConfirmar="Cancelar reserva"
        ocupado={cancelar.isPending} onCancelar={() => setACancelar(null)} onConfirmar={() => aCancelar && cancelar.mutate(aCancelar.id)} />
    </>
  );
}
