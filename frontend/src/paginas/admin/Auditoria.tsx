import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { diaAIso, fmtFechaHora } from '../../dominio/fechas';
import { cn } from '@/lib/utils';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const TABLAS = ['salida', 'tutoria', 'asignacion_vehiculo', 'reserva_sg', 'bloqueo_vehiculo', 'contrato_transporte',
  'vehiculo', 'perfil', 'usuario_programa', 'parametro', 'periodo_academico', 'facultad', 'programa', 'horario_laboral', 'festivo', 'observacion_predefinida'];

const COLUMNAS: Columnas<any> = {
  fecha: { valor: (r) => ms(r.createdAt), fecha: true },
  usuario: { valor: (r) => r.usuarioNombre ?? null },
  accion: { valor: (r) => r.accion },
  tabla: { valor: (r) => r.tabla },
};

function Fila({ r }: { r: any }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Fragment>
      <TableRow>
        <TableCell className="whitespace-nowrap">{fmtFechaHora(r.createdAt)}</TableCell>
        <TableCell>{r.usuarioNombre ?? (r.usuarioId ? r.usuarioId.slice(0, 8) : 'Sistema')}</TableCell>
        <TableCell>{r.accion}</TableCell>
        <TableCell>{r.tabla}</TableCell>
        <TableCell className="font-mono text-xs">{r.registroId?.slice(0, 8)}</TableCell>
        <TableCell className="w-px py-1">
          <BotonIcono etiqueta={abierto ? 'Ocultar detalle' : 'Ver detalle'} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
            <ChevronDown className={cn('transition-transform duration-150 ease-out', abierto && 'rotate-180')} />
          </BotonIcono>
        </TableCell>
      </TableRow>
      {abierto && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={6} className="bg-muted/40">
            <pre className="max-h-72 overflow-auto rounded-md bg-card p-3 font-mono text-xs leading-relaxed">{JSON.stringify(r.detalle, null, 2)}</pre>
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}

export default function Auditoria() {
  const [tabla, setTabla] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const { data: datos = [], isLoading, error } = useQuery({
    queryKey: ['auditoria', tabla, desde, hasta],
    queryFn: () => repos.auditoria.listar({
      tabla: tabla || undefined, desde: desde ? diaAIso(desde) : undefined, hasta: hasta ? diaAIso(hasta, true) : undefined, limite: 300,
    }),
  });

  const o = useOrden(datos, COLUMNAS, { col: 'fecha' });
  const data = o.ordenados;

  return (
    <>
      <EncabezadoPagina titulo="Auditoría" subtitulo="Quién hizo qué y cuándo (últimos 300 movimientos del filtro)." />
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,260px)_minmax(0,180px)_minmax(0,180px)]">
        <Campo label="Tabla">
          <SelectSimple value={tabla} onChange={setTabla} vacio="Todas" opciones={TABLAS.map((t) => ({ value: t, label: t }))} />
        </Campo>
        <Campo label="Desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
        <Campo label="Hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
      </div>
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <CabeceraOrden id="fecha" fecha col={o.col} dir={o.dir} onOrden={o.alternar}>Fecha</CabeceraOrden><CabeceraOrden id="usuario" col={o.col} dir={o.dir} onOrden={o.alternar}>Usuario</CabeceraOrden><CabeceraOrden id="accion" col={o.col} dir={o.dir} onOrden={o.alternar}>Acción</CabeceraOrden><CabeceraOrden id="tabla" col={o.col} dir={o.dir} onOrden={o.alternar}>Tabla</CabeceraOrden><TableHead>Registro</TableHead>
              <TableHead><span className="sr-only">Detalle</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <FilasCargando columnas={6} />}
            {data.map((r) => <Fila key={r.id} r={r} />)}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Sin movimientos para este filtro.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
