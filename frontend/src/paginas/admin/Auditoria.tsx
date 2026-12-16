import { Fragment, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { diaAIso, fmtFechaHora } from '../../dominio/fechas';
import { cn } from '@/lib/utils';
import { describirAuditoria, OPCIONES_TABLA } from '../../lib/auditoria';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { FiltroFecha } from '../../componentes/FiltroFecha';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const POR_PAGINA = 50;
const COLUMNAS: Columnas<any> = {
  fecha: { valor: (r) => ms(r.createdAt), fecha: true },
  usuario: { valor: (r) => r.usuarioNombre ?? null },
  accion: { valor: (r) => r.accion },
  tabla: { valor: (r) => r.tabla },
};

function Fila({ r }: { r: any }) {
  const [abierto, setAbierto] = useState(false);
  const x = describirAuditoria(r);
  return (
    <Fragment>
      <TableRow>
        <TableCell className="whitespace-nowrap">{fmtFechaHora(r.createdAt)}</TableCell>
        <TableCell>{r.usuarioNombre ?? (r.usuarioId ? 'Usuario eliminado' : 'Sistema')}</TableCell>
        <TableCell><span className="font-semibold">{x.verbo}</span> {x.resto}</TableCell>
        <TableCell className="text-muted-foreground">{x.seccion}</TableCell>
        <TableCell className="w-px py-1">
          <BotonIcono etiqueta={abierto ? 'Ocultar detalle' : 'Ver detalle'} aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
            <ChevronDown className={cn('transition-transform duration-150 ease-out', abierto && 'rotate-180')} />
          </BotonIcono>
        </TableCell>
      </TableRow>
      {abierto && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={5} className="bg-muted/40">
            {x.cambios.length === 0 ? <p className="text-sm text-muted-foreground">No hay datos para mostrar.</p> : (
              <div className="max-w-3xl rounded-md bg-card">
                <p className="border-b px-3 py-2 text-sm font-medium">{x.datos ? (r.accion === 'DELETE' ? 'Datos que tenía' : 'Datos registrados') : 'Qué cambió'}</p>
                <dl className="divide-y text-sm">
                  {x.cambios.map((c) => (
                    <div key={c.campo} className="grid gap-1 px-3 py-2 sm:grid-cols-[12rem_1fr]">
                      <dt className="text-muted-foreground">{c.campo}</dt>
                      <dd>{x.datos ? c.despues : <><span className="text-muted-foreground line-through">{c.antes}</span><span className="mx-2 text-muted-foreground">→</span><strong className="font-medium">{c.despues}</strong></>}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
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
  const [pagina, setPagina] = useState(0);
  const { data: traidos = [], isLoading, error, isFetching } = useQuery({
    queryKey: ['auditoria', tabla, desde, hasta, pagina], placeholderData: keepPreviousData,
    queryFn: () => repos.auditoria.listar({
      tabla: tabla || undefined, desde: desde ? diaAIso(desde) : undefined, hasta: hasta ? diaAIso(hasta, true) : undefined, limite: POR_PAGINA + 1, desplazamiento: pagina * POR_PAGINA, // uno de más para saber si hay página siguiente
    }),
  });
  const hayMas = traidos.length > POR_PAGINA;
  const datos = useMemo(() => traidos.slice(0, POR_PAGINA), [traidos]);

  // Si alguien abrió «editar» y guardó sin cambiar nada, no hay nada que mostrar.
  const conCambios = useMemo(() => datos.filter((r) => r.accion !== 'UPDATE' || describirAuditoria(r).cambios.length > 0), [datos]);
  const o = useOrden(conCambios, COLUMNAS, { col: 'fecha' });
  const data = o.ordenados;

  return (
    <>
      <EncabezadoPagina titulo="Auditoría" subtitulo="Quién hizo qué y cuándo; abra un movimiento para ver qué cambió (los más recientes primero, de 50 en 50)." />
      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtros">
        <SelectSimple filtro="Sección" value={tabla} onChange={(x) => { setTabla(x); setPagina(0); }} vacio="Todas" opciones={OPCIONES_TABLA} />
        <FiltroFecha etiqueta="Desde" value={desde} onChange={(x) => { setDesde(x); setPagina(0); }} />
        <FiltroFecha etiqueta="Hasta" value={hasta} onChange={(x) => { setHasta(x); setPagina(0); }} />
      </div>
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <CabeceraOrden id="fecha" fecha col={o.col} dir={o.dir} onOrden={o.alternar}>Fecha</CabeceraOrden><CabeceraOrden id="usuario" col={o.col} dir={o.dir} onOrden={o.alternar}>Usuario</CabeceraOrden><CabeceraOrden id="accion" col={o.col} dir={o.dir} onOrden={o.alternar}>Qué hizo</CabeceraOrden><CabeceraOrden id="tabla" col={o.col} dir={o.dir} onOrden={o.alternar}>Sección</CabeceraOrden>
              <TableHead><span className="sr-only">Detalle</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <FilasCargando columnas={5} />}
            {data.map((r) => <Fila key={r.id} r={r} />)}
            {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Sin movimientos para este filtro.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Página {pagina + 1}{isFetching ? ' · cargando…' : ''}</p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={pagina === 0 || isFetching} onClick={() => setPagina((p) => p - 1)}><ChevronLeft />Anterior</Button>
          <Button variant="outline" disabled={!hayMas || isFetching} onClick={() => setPagina((p) => p + 1)}>Siguiente<ChevronRight /></Button>
        </div>
      </div>
    </>
  );
}
