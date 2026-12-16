import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Bus, CalendarCheck, CalendarRange, ChevronDown, GraduationCap, Minus, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { mensajeDeError } from '../../data/errores';
import { ETIQUETA_ESTADO } from '../../dominio/utilidades';
import type { EstadoSolicitud } from '../../dominio/tipos';
import { useFacultades, usePeriodoActivo, usePeriodos, useProgramas } from '../../hooks/useCatalogos';
import { EncabezadoPagina } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { PILDORA } from '../../lib/pildora';
import { ESTADOS, useEstadisticas, type Dimension, type Metrica, type StatsPeriodo } from './datos';
import { colorSerie, Columnas, Dona, Lineas, type Porcion } from './graficos';

const MAX_PERIODOS = 4;
const MAX_CATEGORIAS = 8;
const MES = new Intl.DateTimeFormat('es-CO', { month: 'short' });
const METRICAS: Record<Metrica, { texto: string; unidad: string }> = {
  salidas: { texto: 'Salidas', unidad: 'salidas' },
  estudiantes: { texto: 'Estudiantes', unidad: 'estudiantes' },
  tutorias: { texto: 'Tutorías', unidad: 'tutorías' },
};
const DIMENSIONES: Record<Dimension, string> = { facultad: 'Facultad', programa: 'Programa', ciudad: 'Destino' };
const PLURAL_ESTADO: Record<EstadoSolicitud, string> = { registrada: 'en espera', aprobada: 'aprobadas', rechazada: 'rechazadas', devuelta: 'devueltas', cancelada: 'canceladas' };
const COLOR_ESTADO: Record<EstadoSolicitud, { trazo: string; punto: string }> = {
  registrada: { trazo: 'stroke-info', punto: 'bg-info' },
  aprobada: { trazo: 'stroke-success', punto: 'bg-success' },
  devuelta: { trazo: 'stroke-warning', punto: 'bg-warning' },
  rechazada: { trazo: 'stroke-destructive', punto: 'bg-destructive' },
  cancelada: { trazo: 'stroke-muted-foreground', punto: 'bg-muted-foreground' },
};
const COLOR_TRANSPORTE = [
  { trazo: 'stroke-primary', punto: 'bg-primary' }, { trazo: 'stroke-primary/60', punto: 'bg-primary/60' },
  { trazo: 'stroke-muted-foreground', punto: 'bg-muted-foreground' }, { trazo: 'stroke-muted-foreground/50', punto: 'bg-muted-foreground/50' },
];

function Variacion({ actual, previo }: { actual: number; previo: number | null }) {
  if (previo === null || previo === 0) return null;
  const d = Math.round(((actual - previo) / previo) * 100);
  const Icono = d > 0 ? ArrowUpRight : d < 0 ? ArrowDownRight : Minus;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium', d > 0 ? 'text-success' : d < 0 ? 'text-destructive' : 'text-muted-foreground')}>
      <Icono className="size-3.5" aria-hidden />{d > 0 ? '+' : ''}{d} %
    </span>
  );
}

function Panel({ titulo, nota, derecha, className, children }: { titulo: string; nota?: string; derecha?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <Card className={cn('rounded-2xl border-0 p-5 shadow-s1', className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div><h2 className="text-base font-semibold">{titulo}</h2>{nota && <p className="mt-0.5 text-sm text-muted-foreground">{nota}</p>}</div>
        {derecha}
      </div>
      {children}
    </Card>
  );
}

function Indicador({ texto, icono: Icono, valores, periodos }: { texto: string; icono: LucideIcon; valores: number[]; periodos: StatsPeriodo[] }) {
  const uno = periodos.length === 1;
  return (
    <Card className="rounded-2xl border-0 p-5 shadow-s1">
      <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
        <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary"><Icono className="size-4" aria-hidden /></span>{texto}
      </div>
      <ul className="space-y-1.5">
        {periodos.map((p, i) => (
          <li key={p.periodo.id} className="flex items-baseline justify-between gap-3">
            {!uno && <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden className={cn('size-2 rounded-full', colorSerie(i, periodos.length).bg)} />{p.periodo.nombre}</span>}
            <span className="flex items-baseline gap-2">
              <span className={cn('font-semibold tabular-nums tracking-tight', uno ? 'text-3xl' : 'text-xl')}>{valores[i].toLocaleString('es-CO')}</span>
              {!uno && <Variacion actual={valores[i]} previo={i === 0 ? null : valores[i - 1]} />}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function PaginaEstadisticas() {
  const { usuario } = useAuth();
  const { data: periodos = [] } = usePeriodos();
  const { data: facultades = [] } = useFacultades();
  const { data: programas = [] } = useProgramas();
  const { periodo: activo } = usePeriodoActivo();

  const [elegidos, setElegidos] = useState<string[] | null>(null);
  const [facultadId, setFacultadId] = useState('');
  const [programaId, setProgramaId] = useState('');
  const [metrica, setMetrica] = useState<Metrica>('salidas');
  const [estado, setEstado] = useState<EstadoSolicitud | ''>('');
  const [dimension, setDimension] = useState<Dimension>('facultad');

  const ordenados = useMemo(() => [...periodos].sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio)), [periodos]);
  const porDefecto = useMemo(() => {
    const i = ordenados.findIndex((p) => p.id === activo?.id);
    return (i > 0 ? [ordenados[i - 1], ordenados[i]] : ordenados.slice(-1)).map((p) => p.id);
  }, [ordenados, activo]);
  const sel = ordenados.filter((p) => (elegidos ?? porDefecto).includes(p.id));
  const alternar = (id: string, on: boolean) => {
    const base = elegidos ?? porDefecto;
    const nuevo = on ? [...base, id] : base.filter((x) => x !== id);
    if (nuevo.length) setElegidos(nuevo.slice(-MAX_PERIODOS));
  };

  const { datos, cargando, error, esJefe } = useEstadisticas(sel, { facultadId, programaId, metrica, estado });
  const propios = new Set(usuario?.programas ?? []);
  const programasVisibles = programas.filter((p) => (!facultadId || p.facultadId === facultadId) && (!esJefe || propios.has(p.id)));
  const { unidad } = METRICAS[metrica];
  const ref = datos[datos.length - 1];
  const dimensionesVisibles = (Object.keys(DIMENSIONES) as Dimension[]).filter((d) => !(esJefe && d === 'facultad'));
  const dim = dimensionesVisibles.includes(dimension) ? dimension : dimensionesVisibles[0];

  // Eje de meses: nombres según el primer periodo elegido.
  const nMeses = Math.max(6, ...datos.map((d) => d.meses.length));
  const etiquetasMes = Array.from({ length: nMeses }, (_, i) => {
    const ini = sel[0] ? new Date(`${sel[0].fechaInicio.slice(0, 10)}T00:00:00`) : new Date();
    return MES.format(new Date(ini.getFullYear(), ini.getMonth() + i, 1)).replace('.', '');
  });
  const seriesMes = datos.map((d) => ({ nombre: d.periodo.nombre, valores: Array.from({ length: nMeses }, (_, i) => d.meses[i] ?? 0) }));

  const categorias = useMemo(() => {
    const suma = new Map<string, number>();
    for (const d of datos) for (const [k, v] of d.dimensiones[dim]) suma.set(k, (suma.get(k) ?? 0) + v);
    return [...suma].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([k]) => k);
  }, [datos, dim]);
  const visibles = categorias.slice(0, MAX_CATEGORIAS);
  const seriesDim = datos.map((d) => ({ nombre: d.periodo.nombre, valores: visibles.map((c) => d.dimensiones[dim].get(c) ?? 0) }));

  const estados: Porcion[] = ref ? ESTADOS.map((e) => ({ etiqueta: ETIQUETA_ESTADO[e], valor: ref.estados[e], ...COLOR_ESTADO[e] })) : [];
  const transporte: Porcion[] = ref ? [...ref.transporte].sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({ etiqueta: k, valor: v, ...COLOR_TRANSPORTE[i % COLOR_TRANSPORTE.length] })) : [];

  const sufijo = estado ? ` ${PLURAL_ESTADO[estado]}` : ''; // «Salidas aprobadas»; sin filtro, «Salidas»
  const textoPeriodos = sel.length === 1 ? sel[0].nombre : `${sel.length} periodos`;

  // Una sola barra: título a la izquierda y todos los filtros a la derecha.
  const filtros = (
    <div className="flex flex-wrap items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className={cn(PILDORA, 'justify-between gap-2')}><CalendarRange className="size-4" aria-hidden />{textoPeriodos}<ChevronDown className="size-4 opacity-60" aria-hidden /></Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-60 space-y-2">
          <p className="text-xs text-muted-foreground">Elija hasta {MAX_PERIODOS} para compararlos.</p>
          {[...ordenados].reverse().map((p) => {
            const i = sel.findIndex((x) => x.id === p.id);
            return (
              <div key={p.id} className="flex items-center gap-2">
                <Checkbox id={`per-${p.id}`} checked={i >= 0} onCheckedChange={(v) => alternar(p.id, v === true)} />
                <Label htmlFor={`per-${p.id}`} className="flex flex-1 items-center gap-1.5 font-normal">
                  {i >= 0 && <span aria-hidden className={cn('size-2 rounded-full', colorSerie(i, sel.length).bg)} />}{p.nombre}{p.activo && <span className="text-xs text-muted-foreground">(activo)</span>}
                </Label>
              </div>
            );
          })}
        </PopoverContent>
      </Popover>
      {!esJefe && (
        <SelectSimple filtro="Facultad" value={facultadId} vacio="Todas" onChange={(v) => { setFacultadId(v); setProgramaId(''); }}
          opciones={facultades.map((f) => ({ value: f.id, label: f.sigla ?? f.nombre }))} />
      )}
      <SelectSimple filtro="Programa" value={programaId} vacio="Todos" onChange={setProgramaId} opciones={programasVisibles.map((p) => ({ value: p.id, label: p.nombre }))} />
      <SelectSimple filtro="Estado" value={estado} vacio="Todos" onChange={(v) => setEstado(v as EstadoSolicitud | '')} opciones={ESTADOS.map((e) => ({ value: e, label: ETIQUETA_ESTADO[e] }))} />
      <ToggleGroup type="single" value={metrica} onValueChange={(v) => v && setMetrica(v as Metrica)} aria-label="Qué medir">
        {(Object.keys(METRICAS) as Metrica[]).map((m) => <ToggleGroupItem key={m} value={m} className="px-3 text-xs">{METRICAS[m].texto}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );

  return (
    <>
      <EncabezadoPagina titulo="Estadísticas" subtitulo={esJefe ? 'Salidas y tutorías de sus programas, en todos los estados; filtre por estado si lo necesita.' : 'Salidas y tutorías de todas las facultades, en todos los estados; filtre por estado si lo necesita.'} acciones={filtros} />
      <div className="space-y-5">
        {error && <Alert variant="destructive"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
        {cargando || !ref ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
        ) : (
          <>
            <div className="escalonado grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <Indicador periodos={datos} texto={`Salidas${sufijo}`} icono={CalendarCheck} valores={datos.map((d) => d.contadas)} />
              <Indicador periodos={datos} texto="Estudiantes" icono={Users} valores={datos.map((d) => d.estudiantes)} />
              <Indicador periodos={datos} texto={`Tutorías${sufijo}`} icono={GraduationCap} valores={datos.map((d) => d.tutoriasContadas)} />
              <Indicador periodos={datos} texto="Con transporte institucional" icono={Bus} valores={datos.map((d) => d.conTransporte)} />
            </div>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Panel titulo={`${METRICAS[metrica].texto} por mes`} nota={`Mes del periodo en que sale cada solicitud${estado ? ` (${PLURAL_ESTADO[estado]})` : ""}.`}
                derecha={datos.length > 1 ? (
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {datos.map((d, i) => <li key={d.periodo.id} className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden className={cn('size-2.5 rounded-full', colorSerie(i, datos.length).bg)} />{d.periodo.nombre}</li>)}
                  </ul>
                ) : undefined}>
                <Lineas etiquetas={etiquetasMes} series={seriesMes} unidad={unidad} />
              </Panel>
              <Panel titulo="Solicitudes por estado" nota={`Salidas de ${ref.periodo.nombre}.`}>
                <Dona porciones={estados} centro="salidas" vacio="Sin salidas en este periodo." />
              </Panel>
            </div>

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Panel titulo={`${METRICAS[metrica].texto} por ${DIMENSIONES[dim].toLowerCase()}`} nota={categorias.length > MAX_CATEGORIAS ? `Los ${MAX_CATEGORIAS} con más; el resto está en la tabla.` : undefined}
                derecha={
                  <ToggleGroup type="single" value={dim} onValueChange={(v) => v && setDimension(v as Dimension)} size="sm" aria-label="Agrupar por">
                    {dimensionesVisibles.map((d) => <ToggleGroupItem key={d} value={d} className="px-3 text-xs">{DIMENSIONES[d]}</ToggleGroupItem>)}
                  </ToggleGroup>
                }>
                {visibles.length
                  ? <Columnas categorias={visibles} series={seriesDim} unidad={unidad} />
                  : <p className="py-10 text-center text-sm text-muted-foreground">Sin datos con estos filtros.</p>}
              </Panel>
              <Panel titulo="Tipo de transporte" nota={`Salidas${sufijo} de ${ref.periodo.nombre}.`}>
                <Dona porciones={transporte} centro="salidas" vacio="Sin salidas con estos filtros." />
              </Panel>
            </div>

            {categorias.length > 0 && (
              <Panel titulo={`Detalle por ${DIMENSIONES[dim].toLowerCase()}`} nota="Una solicitud con varios programas cuenta una vez en cada uno.">
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>{DIMENSIONES[dim]}</TableHead>{datos.map((d) => <TableHead key={d.periodo.id} className="text-right">{d.periodo.nombre}</TableHead>)}</TableRow>
                  </TableHeader>
                  <TableBody>
                    {categorias.map((c) => (
                      <TableRow key={c}><TableCell>{c}</TableCell>{datos.map((d) => <TableCell key={d.periodo.id} className="text-right tabular-nums">{d.dimensiones[dim].get(c) ?? 0}</TableCell>)}</TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Panel>
            )}
          </>
        )}
      </div>
    </>
  );
}
