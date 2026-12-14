import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { repos } from '../../data';
import type { Vehiculo } from '../../dominio/tipos';
import { fmtFechaHora, inputLocalAIso } from '../../dominio/fechas';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../../componentes/Modal';
import { DialogoConfirmar, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

type EdVehiculo = Partial<Vehiculo>;
interface EdBloqueo { vehiculoId: string; desde: string; hasta: string; motivo: string }

const COL_BLOQUEOS: Columnas<any> = {
  vehiculo: { valor: (x) => x.vehiculoNombre ?? null },
  desde: { valor: (x) => ms(x.desde), fecha: true },
  hasta: { valor: (x) => ms(x.hasta), fecha: true },
};

export default function Vehiculos() {
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [v, setV] = useState<EdVehiculo | null>(null);
  const [b, setB] = useState<EdBloqueo | null>(null);
  const [aEliminar, setAEliminar] = useState<string | null>(null);

  const vehiculosQ = useQuery({ queryKey: ['vehiculos'], queryFn: () => repos.flota.vehiculos() });
  const bloqueosQ = useQuery({ queryKey: ['flota', 'bloqueos'], queryFn: () => repos.flota.bloqueos() });
  const vehiculos = vehiculosQ.data ?? [];
  const ob = useOrden(bloqueosQ.data ?? [], COL_BLOQUEOS, { col: 'desde' });
  const refrescar = () => { for (const k of ['vehiculos', 'flota', 'ocupacion']) void qc.invalidateQueries({ queryKey: [k] }); };

  const guardarV = useMutation({
    mutationFn: (x: EdVehiculo) => repos.flota.guardarVehiculo({
      ...x, nombre: x.nombre!.trim(), placa: x.placa!.trim().toUpperCase(), tipo: x.tipo ?? 'bus',
      capacidadTotal: Number(x.capacidadTotal), capacidadUtil: Number(x.capacidadUtil), activo: x.activo !== false,
    }),
    onSuccess: () => { avisos.exito('Vehículo guardado.'); setV(null); refrescar(); },
    onError: avisos.error,
  });
  const guardarB = useMutation({
    mutationFn: (x: EdBloqueo) => repos.flota.guardarBloqueo({ vehiculoId: x.vehiculoId, desde: inputLocalAIso(x.desde), hasta: inputLocalAIso(x.hasta), motivo: x.motivo.trim() }),
    onSuccess: () => { avisos.exito('Bloqueo registrado.'); setB(null); refrescar(); },
    onError: avisos.error,
  });
  const eliminarB = useMutation({
    mutationFn: (id: string) => repos.flota.eliminarBloqueo(id),
    onSuccess: () => { avisos.exito('Bloqueo eliminado.'); setAEliminar(null); refrescar(); },
    onError: (e) => { setAEliminar(null); avisos.error(e); },
  });

  const validoV = !!v && !!v.nombre?.trim() && !!v.placa?.trim() && Number(v.capacidadTotal) > 0 && Number(v.capacidadUtil) > 0
    && Number(v.capacidadUtil) <= Number(v.capacidadTotal);
  const validoB = !!b && !!b.vehiculoId && !!b.desde && !!b.hasta && b.hasta > b.desde && !!b.motivo.trim();

  return (
    <>
      <EncabezadoPagina titulo="Vehículos y bloqueos" subtitulo="La capacidad útil deja cupo para docentes y tutores."
        acciones={<Button onClick={() => setV({ tipo: 'bus', activo: true })}><Plus />Nuevo vehículo</Button>} />
      <Card className="mb-6 overflow-hidden">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Nombre</TableHead><TableHead>Placa</TableHead><TableHead>Tipo</TableHead>
            <TableHead className="text-right">Capacidad total</TableHead><TableHead className="text-right">Capacidad útil</TableHead><TableHead>Estado</TableHead><TableHead><span className="sr-only">Editar</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {vehiculos.map((x) => (
              <TableRow key={x.id}>
                <TableCell>{x.nombre}</TableCell><TableCell>{x.placa}</TableCell><TableCell>{x.tipo === 'bus' ? 'Bus' : 'Buseta'}</TableCell>
                <TableCell className="text-right">{x.capacidadTotal}</TableCell><TableCell className="text-right">{x.capacidadUtil}</TableCell>
                <TableCell><Badge variant={x.activo ? 'success' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</Badge></TableCell>
                <TableCell className="w-px py-1"><BotonIcono etiqueta={`Editar ${x.nombre}`} onClick={() => setV(x)}><Pencil /></BotonIcono></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Seccion titulo="Bloqueos por mantenimiento" descripcion="El vehículo no se puede asignar mientras dure el bloqueo." contenidoClassName="p-0"
        acciones={<Button variant="outline" size="sm" onClick={() => setB({ vehiculoId: '', desde: '', hasta: '', motivo: '' })}><Plus />Nuevo bloqueo</Button>}>
        <div className="border-t">
        <Table>
          <TableHeader><TableRow><CabeceraOrden id="vehiculo" col={ob.col} dir={ob.dir} onOrden={ob.alternar}>Vehículo</CabeceraOrden><CabeceraOrden id="desde" fecha col={ob.col} dir={ob.dir} onOrden={ob.alternar}>Desde</CabeceraOrden><CabeceraOrden id="hasta" fecha col={ob.col} dir={ob.dir} onOrden={ob.alternar}>Hasta</CabeceraOrden><TableHead>Motivo</TableHead><TableHead><span className="sr-only">Quitar</span></TableHead></TableRow></TableHeader>
          <TableBody>
            {ob.ordenados.map((x) => (
              <TableRow key={x.id}>
                <TableCell>{x.vehiculoNombre ?? vehiculos.find((q) => q.id === x.vehiculoId)?.nombre}</TableCell>
                <TableCell>{fmtFechaHora(x.desde)}</TableCell><TableCell>{fmtFechaHora(x.hasta)}</TableCell><TableCell>{x.motivo}</TableCell>
                <TableCell className="w-px py-1"><BotonIcono etiqueta="Eliminar bloqueo" className="text-destructive hover:text-destructive" onClick={() => setAEliminar(x.id)}><Trash2 /></BotonIcono></TableCell>
              </TableRow>
            ))}
            {bloqueosQ.data?.length === 0 && <TableRow><TableCell colSpan={5}>No hay bloqueos registrados.</TableCell></TableRow>}
          </TableBody>
        </Table>
        </div>
      </Seccion>

      <Modal open={!!v} onOpenChange={(a) => { if (!a) setV(null); }}>
        <ModalContent className="max-w-sm">
          <ModalHeader>
            <ModalTitle>{v?.id ? 'Editar vehículo' : 'Nuevo vehículo'}</ModalTitle>
            <ModalDescription>La capacidad útil es la que se ofrece a estudiantes; no puede superar la total.</ModalDescription>
          </ModalHeader>
          <div className="grid gap-3">
            <Campo label="Nombre" requerido><Input value={v?.nombre ?? ''} onChange={(e) => setV({ ...v, nombre: e.target.value })} /></Campo>
            <Campo label="Placa" requerido><Input value={v?.placa ?? ''} onChange={(e) => setV({ ...v, placa: e.target.value })} /></Campo>
            <Campo label="Tipo">
              <SelectSimple value={v?.tipo ?? 'bus'} onChange={(x) => setV({ ...v, tipo: x as Vehiculo['tipo'] })} opciones={[{ value: 'bus', label: 'Bus' }, { value: 'buseta', label: 'Buseta' }]} />
            </Campo>
            <Campo label="Capacidad total" requerido><Input type="number" inputMode="numeric" value={v?.capacidadTotal ?? ''} onChange={(e) => setV({ ...v, capacidadTotal: Number(e.target.value) })} /></Campo>
            <Campo label="Capacidad útil" requerido error={!!v && Number(v.capacidadUtil) > Number(v.capacidadTotal) ? 'No puede superar la capacidad total.' : undefined}>
              <Input type="number" inputMode="numeric" value={v?.capacidadUtil ?? ''} onChange={(e) => setV({ ...v, capacidadUtil: Number(e.target.value) })} />
            </Campo>
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
              <Label htmlFor="veh-activo" className="font-normal">Vehículo activo</Label>
              <Switch id="veh-activo" checked={v?.activo !== false} onCheckedChange={(activo) => setV({ ...v, activo })} />
            </div>
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setV(null)}>Cancelar</Button>
            <Button disabled={!validoV || guardarV.isPending} onClick={() => guardarV.mutate(v!)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal open={!!b} onOpenChange={(a) => { if (!a) setB(null); }}>
        <ModalContent className="max-w-sm">
          <ModalHeader>
            <ModalTitle>Bloqueo por mantenimiento</ModalTitle>
            <ModalDescription>El vehículo no podrá asignarse a salidas ni reservas en ese rango.</ModalDescription>
          </ModalHeader>
          <div className="grid gap-3">
            <Campo label="Vehículo" requerido>
              <SelectSimple value={b?.vehiculoId ?? ''} onChange={(x) => setB({ ...b!, vehiculoId: x })} opciones={vehiculos.map((x) => ({ value: x.id, label: x.nombre }))} />
            </Campo>
            <Campo label="Desde" requerido><SelectorFecha conHora value={b?.desde ?? ''} onChange={(x) => setB({ ...b!, desde: x })} /></Campo>
            <Campo label="Hasta" requerido error={b?.desde && b.hasta && b.hasta <= b.desde ? 'Debe ser posterior al inicio' : undefined}>
              <SelectorFecha conHora value={b?.hasta ?? ''} onChange={(x) => setB({ ...b!, hasta: x })} />
            </Campo>
            <Campo label="Motivo" requerido><Textarea rows={2} value={b?.motivo ?? ''} onChange={(e) => setB({ ...b!, motivo: e.target.value })} /></Campo>
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setB(null)}>Cancelar</Button>
            <Button disabled={!validoB || guardarB.isPending} onClick={() => guardarB.mutate(b!)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <DialogoConfirmar abierto={!!aEliminar} titulo="Eliminar bloqueo" mensaje="El vehículo volverá a estar disponible en ese rango." colorConfirmar="error" textoConfirmar="Eliminar"
        ocupado={eliminarB.isPending} onCancelar={() => setAEliminar(null)} onConfirmar={() => aEliminar && eliminarB.mutate(aEliminar)} />
    </>
  );
}
