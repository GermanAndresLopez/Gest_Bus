import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { ReservaSG } from '../../dominio/tipos';
import { fmtFechaHora, inputLocalAIso } from '../../dominio/fechas';
import { mensajeDeError } from '../../data/errores';
import { useCiudades, useVehiculos } from '../../hooks/useCatalogos';
import { useAvisos } from '../../componentes/Avisos';
import { Campo } from '../../componentes/Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../../componentes/Modal';
import { DialogoConfirmar, EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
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
  const { data: vehiculos = [] } = useVehiculos();
  const { data: ciudades = [] } = useCiudades();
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

  const valido = !!ed && !!ed.motivo.trim() && Number(ed.numPersonas) > 0 && !!ed.salida && !!ed.regreso && ed.regreso > ed.salida && ed.vehiculos.length > 0;
  const colSpan = puedeEditar || puedeAprobar ? 8 : 7;

  return (
    <>
      <EncabezadoPagina titulo="Reservas de Servicios Generales" subtitulo="Uso de los vehículos para actividades propias de la universidad."
        acciones={puedeEditar && <Button onClick={() => { setErrorServidor(null); setEd(VACIA); }}><Plus />Nueva reserva</Button>} />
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

      <Modal open={!!ed} onOpenChange={(a) => { if (!a) setEd(null); }}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>Nueva reserva de Servicios Generales</ModalTitle>
            <ModalDescription>Seleccione los vehículos: la reserva los aparta en esas fechas.</ModalDescription>
          </ModalHeader>
          <div className="grid gap-3">
            {errorServidor && <Alert variant="destructive"><AlertDescription>{errorServidor}</AlertDescription></Alert>}
            <Campo label="Motivo" requerido><Input value={ed?.motivo ?? ''} onChange={(e) => setEd({ ...ed!, motivo: e.target.value })} /></Campo>
            <Campo label="Descripción"><Textarea rows={2} value={ed?.descripcion ?? ''} onChange={(e) => setEd({ ...ed!, descripcion: e.target.value })} /></Campo>
            <Campo label="Ciudad de destino">
              <SelectSimple value={ed?.ciudadId ?? ''} vacio="Sin ciudad" onChange={(x) => setEd({ ...ed!, ciudadId: x })} opciones={ciudades.map((c) => ({ value: c.id, label: c.nombre }))} />
            </Campo>
            <Campo label="Número de personas" requerido><Input type="number" inputMode="numeric" min={1} value={ed?.numPersonas ?? ''} onChange={(e) => setEd({ ...ed!, numPersonas: e.target.value })} /></Campo>
            <Campo label="Salida" requerido><SelectorFecha conHora value={ed?.salida ?? ''} onChange={(x) => setEd({ ...ed!, salida: x })} /></Campo>
            <Campo label="Regreso" requerido error={ed?.salida && ed.regreso && ed.regreso <= ed.salida ? 'Debe ser posterior a la salida' : undefined}>
              <SelectorFecha conHora value={ed?.regreso ?? ''} onChange={(x) => setEd({ ...ed!, regreso: x })} />
            </Campo>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Vehículos</legend>
              {vehiculos.filter((v) => v.activo).map((v) => (
                <div key={v.id} className="flex min-h-11 items-center gap-3 fine:min-h-9">
                  <Checkbox id={`rsg-${v.id}`} checked={ed?.vehiculos.includes(v.id) ?? false}
                    onCheckedChange={(c) => setEd({ ...ed!, vehiculos: c === true ? [...ed!.vehiculos, v.id] : ed!.vehiculos.filter((x) => x !== v.id) })} />
                  <Label htmlFor={`rsg-${v.id}`} className="flex-1 cursor-pointer py-2 font-normal">{`${v.nombre} (${v.capacidadUtil} plazas)`}</Label>
                </div>
              ))}
            </fieldset>
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setEd(null)}>Cancelar</Button>
            <Button disabled={!valido || guardar.isPending} onClick={() => guardar.mutate(ed!)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <DialogoConfirmar abierto={!!aCancelar} titulo="Cancelar reserva" mensaje="Se liberarán los vehículos de esta reserva." colorConfirmar="error" textoConfirmar="Cancelar reserva"
        ocupado={cancelar.isPending} onCancelar={() => setACancelar(null)} onConfirmar={() => aCancelar && cancelar.mutate(aCancelar.id)} />
    </>
  );
}
