import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, FileText, Info, Loader2 } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import type { EstadoSolicitud, FiltrosSolicitudes, Salida, Tutoria } from '../../dominio/tipos';
import { ETIQUETA_ESTADO } from '../../dominio/utilidades';
import { useFacultades, usePeriodoActivo, usePeriodos, useProgramas } from '../../hooks/useCatalogos';
import { useAvisos } from '../../componentes/Avisos';
import { FiltroFecha } from '../../componentes/FiltroFecha';
import { EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { armarTabla, columnasDe, filtrarDatos, type TipoReporte } from '../../reportes/columnas';
import { descargar, generarExcelComparativo, generarExcelSalidas, generarExcelTutorias, lineasSalidas, lineasTutorias } from '../../reportes/excel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const ESTADOS = Object.keys(ETIQUETA_ESTADO) as EstadoSolicitud[];
type Pestana = TipoReporte | 'comparativo';

/** Casilla con etiqueta clicable. */
function Casilla({ id, marcada, onChange, texto }: { id: string; marcada: boolean; onChange: (v: boolean) => void; texto: string }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={marcada} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="font-normal">{texto}</Label>
    </div>
  );
}

/** Reportes descargables en Excel o PDF: el usuario elige periodo, filtros, estados y columnas. */
export default function Reportes() {
  const avisos = useAvisos();
  const { data: periodos = [] } = usePeriodos();
  const { data: facultades = [] } = useFacultades();
  const { data: programas = [] } = useProgramas();
  const { periodo: activo } = usePeriodoActivo();

  const [tab, setTab] = useState<Pestana>('salidas');
  const [filtros, setFiltros] = useState<FiltrosSolicitudes>({});
  const [periodoB, setPeriodoB] = useState('');
  const [estados, setEstados] = useState<EstadoSolicitud[]>(['aprobada']);
  const [seleccion, setSeleccion] = useState<Record<TipoReporte, string[]>>({
    salidas: columnasDe('salidas').map((c) => c.id), tutorias: columnasDe('tutorias').map((c) => c.id),
  });
  const [generando, setGenerando] = useState<'xlsx' | 'pdf' | null>(null);

  const set = (p: FiltrosSolicitudes) => setFiltros((f) => ({ ...f, ...p }));
  const pid = filtros.periodoId || activo?.id || '';
  const nombre = (id: string) => periodos.find((p) => p.id === id)?.nombre ?? '';
  const periodoElegido = periodos.find((p) => p.id === pid);
  const esTabla = tab !== 'comparativo';
  const tipo: TipoReporte = tab === 'tutorias' ? 'tutorias' : 'salidas';
  const columnas = columnasDe(tipo);
  const ids = seleccion[tipo];
  const programasDeFacultad = programas.filter((p) => !filtros.facultadId || p.facultadId === filtros.facultadId);

  const datosQ = useQuery<(Salida | Tutoria)[]>({
    queryKey: ['exportacion', tipo, pid, estados],
    queryFn: () => (tipo === 'salidas' ? repos.reportes.exportacionSalidas(pid, estados) : repos.reportes.exportacionTutorias(pid, estados)),
    enabled: esTabla && !!pid && estados.length > 0,
  });
  const datos = useMemo(() => filtrarDatos(tipo, (datosQ.data ?? []) as any[], filtros), [tipo, datosQ.data, filtros]);

  const comparativoQ = useQuery({
    queryKey: ['comparativo', pid, periodoB], queryFn: () => repos.reportes.comparativo(pid, periodoB), enabled: tab === 'comparativo' && !!pid && !!periodoB,
  });
  const filas = comparativoQ.data ?? [];
  const total = (k: 'periodoA' | 'periodoB' | 'diferencia') => filas.reduce((a, f) => a + f[k], 0);
  const signo = (n: number) => (n > 0 ? `+${n}` : String(n));

  const alternarColumna = (id: string, on: boolean) =>
    setSeleccion((s) => ({ ...s, [tipo]: columnas.map((c) => c.id).filter((c) => (c === id ? on : s[tipo].includes(c))) }));
  const alternarEstado = (e: EstadoSolicitud, on: boolean) => setEstados((x) => ESTADOS.filter((k) => (k === e ? on : x.includes(k))));

  /** Texto con los filtros aplicados (va en el encabezado del PDF). */
  const resumenFiltros = () => {
    const partes = [`Estados: ${estados.map((e) => ETIQUETA_ESTADO[e]).join(', ')}`];
    if (filtros.facultadId) partes.push(`Facultad: ${facultades.find((f) => f.id === filtros.facultadId)?.nombre}`);
    if (filtros.programaId) partes.push(`Programa: ${programas.find((p) => p.id === filtros.programaId)?.nombre}`);
    if (filtros.desde || filtros.hasta) partes.push(`Fechas: ${filtros.desde || '…'} a ${filtros.hasta || '…'}`);
    return [partes.join('  ·  '), `${datos.length} registros`];
  };

  const generar = async (formato: 'xlsx' | 'pdf') => {
    setGenerando(formato);
    try {
      let blob: Blob; let archivo: string;
      if (tab === 'comparativo') {
        blob = formato === 'xlsx'
          ? await generarExcelComparativo(filas, nombre(pid), nombre(periodoB))
          : await (await import('../../reportes/pdf')).generarPdfComparativo(filas, nombre(pid), nombre(periodoB));
        archivo = `comparativo-${nombre(pid)}-vs-${nombre(periodoB)}`;
      } else {
        if (formato === 'xlsx') blob = await (tipo === 'salidas' ? generarExcelSalidas(datos, nombre(pid), ids) : generarExcelTutorias(datos, nombre(pid), ids));
        else blob = await (await import('../../reportes/pdf')).generarPdfTabla(tipo === 'salidas' ? lineasSalidas(nombre(pid)) : lineasTutorias(nombre(pid)), resumenFiltros(), armarTabla(tipo, datos, ids));
        archivo = `${tipo}-${nombre(pid)}`;
      }
      descargar(blob, `${archivo}.${formato}`);
      avisos.exito('Archivo generado.');
    } catch (e) { avisos.error(e); } finally { setGenerando(null); }
  };

  const sinDatos = esTabla ? !datos.length || !ids.length : !filas.length;
  const boton = (formato: 'xlsx' | 'pdf') => (
    <Button key={formato} variant={formato === 'xlsx' ? 'default' : 'outline'} onClick={() => void generar(formato)} disabled={!!generando || !pid || sinDatos}>
      {generando === formato ? <Loader2 className="animate-spin" /> : formato === 'xlsx' ? <FileSpreadsheet /> : <FileText />}
      {generando === formato ? 'Generando…' : formato === 'xlsx' ? 'Descargar Excel' : 'Descargar PDF'}
    </Button>
  );

  return (
    <>
      <EncabezadoPagina titulo="Reportes y exportación" subtitulo="Genere reportes en Excel o PDF eligiendo los filtros y las columnas que quiere incluir." />
      <Tabs value={tab} onValueChange={(t) => setTab(t as Pestana)} className="mb-4">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="salidas">Salidas</TabsTrigger>
          <TabsTrigger value="tutorias">Tutorías</TabsTrigger>
          <TabsTrigger value="comparativo">Comparativo por periodo</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="space-y-4">
        <Seccion titulo="Filtros" descripcion={esTabla ? 'Solo entrarán al reporte los registros que cumplan todos los filtros.' : 'Elija los dos periodos que quiere comparar.'}>
          {esTabla ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <SelectSimple filtro="Periodo" value={pid} onChange={(v) => set({ periodoId: v })} opciones={periodos.map((p) => ({ value: p.id, label: `${p.nombre}${p.activo ? ' (activo)' : ''}` }))} />
                <SelectSimple filtro="Facultad" value={filtros.facultadId ?? ''} vacio="Todas" onChange={(v) => set({ facultadId: v, programaId: '' })} opciones={facultades.map((f) => ({ value: f.id, label: f.sigla ?? f.nombre }))} />
                <SelectSimple filtro="Programa" value={filtros.programaId ?? ''} vacio="Todos" onChange={(v) => set({ programaId: v })} opciones={programasDeFacultad.map((p) => ({ value: p.id, label: p.nombre }))} />
                <FiltroFecha etiqueta="Desde" vistaInicial={periodoElegido?.fechaInicio} value={filtros.desde ?? ''} onChange={(v) => set({ desde: v })} />
                <FiltroFecha etiqueta="Hasta" vistaInicial={periodoElegido?.fechaFin} value={filtros.hasta ?? ''} onChange={(v) => set({ hasta: v })} />
              </div>
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Estados a incluir</legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {ESTADOS.map((e) => <Casilla key={e} id={`estado-${e}`} marcada={estados.includes(e)} onChange={(v) => alternarEstado(e, v)} texto={ETIQUETA_ESTADO[e]} />)}
                </div>
              </fieldset>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <SelectSimple filtro="Periodo base (A)" value={pid} onChange={(v) => set({ periodoId: v })} opciones={periodos.map((p) => ({ value: p.id, label: `${p.nombre}${p.activo ? ' (activo)' : ''}` }))} />
              <SelectSimple filtro="Comparar con (B)" value={periodoB} onChange={setPeriodoB} placeholder="Elegir periodo" opciones={periodos.filter((p) => p.id !== pid).map((p) => ({ value: p.id, label: p.nombre }))} />
            </div>
          )}
        </Seccion>

        {esTabla && (
          <Seccion titulo="Columnas del reporte" descripcion="Marque las que quiere que aparezcan; por defecto, todas."
            acciones={<><Button variant="ghost" size="sm" onClick={() => setSeleccion((s) => ({ ...s, [tipo]: columnas.map((c) => c.id) }))}>Todas</Button><Button variant="ghost" size="sm" onClick={() => setSeleccion((s) => ({ ...s, [tipo]: [] }))}>Ninguna</Button></>}>
            <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {columnas.map((c) => <Casilla key={c.id} id={`col-${tipo}-${c.id}`} marcada={ids.includes(c.id)} onChange={(v) => alternarColumna(c.id, v)} texto={c.titulo} />)}
            </div>
          </Seccion>
        )}

        {esTabla && datosQ.error && <Alert variant="destructive"><AlertDescription>{mensajeDeError(datosQ.error)}</AlertDescription></Alert>}
        {tab === 'comparativo' && comparativoQ.error && <Alert variant="destructive"><AlertDescription>{mensajeDeError(comparativoQ.error)}</AlertDescription></Alert>}
        {tab === 'comparativo' && !periodoB && <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>Seleccione el periodo con el que desea comparar.</AlertDescription></Alert>}

        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {esTabla
              ? (estados.length === 0 ? 'Marque al menos un estado.' : datosQ.isLoading ? 'Contando registros…' : `${datos.length} ${datos.length === 1 ? 'registro' : 'registros'} · ${ids.length} ${ids.length === 1 ? 'columna' : 'columnas'}`)
              : periodoB ? `${filas.length} programas en el comparativo` : ''}
          </p>
          <div className="flex flex-wrap gap-2">{boton('xlsx')}{boton('pdf')}</div>
        </Card>

        {tab === 'comparativo' && periodoB && (
          <>
            <Card className="overflow-hidden">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Facultad</TableHead><TableHead>Programa</TableHead>
                  <TableHead className="text-right">{nombre(pid)}</TableHead><TableHead className="text-right">{nombre(periodoB)}</TableHead><TableHead className="text-right">Diferencia</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {filas.map((f, i) => (
                    <TableRow key={i}>
                      <TableCell>{f.facultad}</TableCell><TableCell>{f.programa}</TableCell>
                      <TableCell className="text-right tabular-nums">{f.periodoA}</TableCell>
                      <TableCell className="text-right tabular-nums">{f.periodoB}</TableCell>
                      <TableCell className="text-right tabular-nums">{signo(f.diferencia)}</TableCell>
                    </TableRow>
                  ))}
                  {filas.length > 0 && (
                    <TableRow className="bg-muted/50 font-semibold hover:bg-muted/50">
                      <TableCell colSpan={2}>Total</TableCell>
                      <TableCell className="text-right tabular-nums">{total('periodoA')}</TableCell>
                      <TableCell className="text-right tabular-nums">{total('periodoB')}</TableCell>
                      <TableCell className="text-right tabular-nums">{signo(total('diferencia'))}</TableCell>
                    </TableRow>
                  )}
                  {filas.length === 0 && !comparativoQ.isLoading && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">Sin salidas aprobadas en estos periodos.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </Card>
            <p className="px-1 text-xs text-muted-foreground">Cuenta solo salidas aprobadas (una por programa participante). Para ver gráficas comparativas, use Estadísticas.</p>
          </>
        )}
      </div>
    </>
  );
}
