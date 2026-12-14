import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Pencil, Plus } from 'lucide-react';
import { repos } from '../../data';
import type { Contrato } from '../../dominio/tipos';
import { fmtFecha } from '../../dominio/fechas';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../../componentes/Modal';
import { EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

type Ed = Partial<Omit<Contrato, 'valor'>> & { valor?: string };

const COLUMNAS: Columnas<Contrato> = {
  proveedor: { valor: (x) => x.proveedor },
  numero: { valor: (x) => x.numero },
  valor: { valor: (x) => x.valor },
  // Vigencia: por fecha de fin; los que vencen primero arriba y los ya vencidos al final.
  vigencia: { valor: (x) => ms(x.fechaFin + 'T23:59:59'), fecha: true },
  activo: { valor: (x) => (x.activo ? 0 : 1) },
};

export default function Contratos() {
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [c, setC] = useState<Ed | null>(null);
  const { data: datos = [], isLoading } = useQuery({ queryKey: ['flota', 'contratos'], queryFn: () => repos.flota.contratos() });
  const o = useOrden(datos, COLUMNAS, { col: 'vigencia' });
  const data = o.ordenados;
  const refrescar = () => void qc.invalidateQueries({ queryKey: ['flota'] });

  const guardar = useMutation({
    mutationFn: (x: Ed) => repos.flota.guardarContrato({
      ...x, proveedor: x.proveedor!.trim(), numero: x.numero!.trim(), objeto: x.objeto?.trim() ?? '', valor: Number(x.valor || 0),
      fechaInicio: x.fechaInicio!, fechaFin: x.fechaFin!,
    }),
    onSuccess: () => { avisos.exito('Contrato guardado.'); setC(null); refrescar(); },
    onError: avisos.error,
  });
  const activar = useMutation({
    mutationFn: (p: { id: string; activo: boolean }) => repos.flota.activarContrato(p.id, p.activo),
    onSuccess: refrescar, onError: avisos.error,
  });

  const hoy = new Date().toISOString().slice(0, 10);
  const fechasInvalidas = !!c?.fechaInicio && !!c.fechaFin && c.fechaFin < c.fechaInicio;
  const valido = !!c && !!c.proveedor?.trim() && !!c.numero?.trim() && !!c.fechaInicio && !!c.fechaFin && !fechasInvalidas;

  return (
    <>
      <EncabezadoPagina titulo="Contratos de transporte externo"
        subtitulo="El transporte externo solo se ofrece si hay un contrato activo cuya vigencia cubra las fechas de la salida."
        acciones={<Button onClick={() => setC({ activo: false })}><Plus />Nuevo contrato</Button>} />
      <Alert variant="info" className="mb-4">
        <Info className="h-4 w-4" />
        <AlertDescription>Active el contrato con el interruptor cuando esté vigente. Sin contrato activo, solo se permite transporte propio o registrar sin transporte.</AlertDescription>
      </Alert>
      <Card className="overflow-hidden">
        <Table>
          <TableHeader><TableRow>
            <CabeceraOrden id="proveedor" col={o.col} dir={o.dir} onOrden={o.alternar}>Proveedor</CabeceraOrden><CabeceraOrden id="numero" col={o.col} dir={o.dir} onOrden={o.alternar}>Número</CabeceraOrden><TableHead>Objeto</TableHead><CabeceraOrden id="valor" col={o.col} dir={o.dir} onOrden={o.alternar} className="text-right">Valor (COP)</CabeceraOrden>
            <CabeceraOrden id="vigencia" fecha col={o.col} dir={o.dir} onOrden={o.alternar}>Vigencia</CabeceraOrden><CabeceraOrden id="activo" col={o.col} dir={o.dir} onOrden={o.alternar}>Activo</CabeceraOrden><TableHead><span className="sr-only">Editar</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {isLoading && <FilasCargando columnas={7} />}
            {data.map((x) => {
              const vigente = x.fechaInicio <= hoy && hoy <= x.fechaFin;
              return (
                <TableRow key={x.id}>
                  <TableCell className="font-medium">{x.proveedor}</TableCell>
                  <TableCell>{x.numero}</TableCell>
                  <TableCell className="max-w-xs text-muted-foreground">{x.objeto}</TableCell>
                  <TableCell className="text-right tabular-nums">{x.valor.toLocaleString('es-CO')}</TableCell>
                  <TableCell>
                    <div className="whitespace-nowrap">{fmtFecha(x.fechaInicio + 'T12:00:00Z')} – {fmtFecha(x.fechaFin + 'T12:00:00Z')}</div>
                    <Badge variant={vigente ? 'success' : 'muted'} className="mt-1">{vigente ? 'Vigente' : 'Fuera de vigencia'}</Badge>
                  </TableCell>
                  <TableCell>
                    <Switch checked={x.activo} onCheckedChange={(activo) => activar.mutate({ id: x.id, activo })} aria-label={`Activar contrato ${x.numero}`} />
                  </TableCell>
                  <TableCell className="w-px py-1">
                    <BotonIcono etiqueta={`Editar contrato ${x.numero}`} onClick={() => setC({ ...x, valor: String(x.valor) })}><Pencil /></BotonIcono>
                  </TableCell>
                </TableRow>
              );
            })}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No hay contratos registrados.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>

      <Modal open={!!c} onOpenChange={(a) => { if (!a) setC(null); }}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>{c?.id ? 'Editar contrato' : 'Nuevo contrato'}</ModalTitle>
            <ModalDescription>Los datos del contrato con el proveedor de transporte externo.</ModalDescription>
          </ModalHeader>
          <div className="grid gap-3">
            <Campo label="Proveedor" requerido><Input value={c?.proveedor ?? ''} onChange={(e) => setC({ ...c, proveedor: e.target.value })} /></Campo>
            <Campo label="Número de contrato" requerido><Input value={c?.numero ?? ''} onChange={(e) => setC({ ...c, numero: e.target.value })} /></Campo>
            <Campo label="Objeto"><Textarea rows={2} value={c?.objeto ?? ''} onChange={(e) => setC({ ...c, objeto: e.target.value })} /></Campo>
            <Campo label="Valor (COP)"><Input type="number" inputMode="numeric" min={0} value={c?.valor ?? ''} onChange={(e) => setC({ ...c, valor: e.target.value })} /></Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo label="Inicio" requerido><SelectorFecha value={c?.fechaInicio ?? ''} onChange={(x) => setC({ ...c, fechaInicio: x })} /></Campo>
              <Campo label="Fin" requerido error={fechasInvalidas ? 'Debe ser igual o posterior al inicio' : undefined}>
                <SelectorFecha value={c?.fechaFin ?? ''} onChange={(x) => setC({ ...c, fechaFin: x })} />
              </Campo>
            </div>
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setC(null)}>Cancelar</Button>
            <Button disabled={!valido || guardar.isPending} onClick={() => guardar.mutate(c!)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
