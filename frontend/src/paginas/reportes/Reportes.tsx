import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Info, Loader2 } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import type { EstadoSolicitud } from '../../dominio/tipos';
import { usePeriodoActivo, usePeriodos } from '../../hooks/useCatalogos';
import { useAuth } from '../../auth/AuthContext';
import Estadisticas from './Estadisticas';
import { useAvisos } from '../../componentes/Avisos';
import { Campo } from '../../componentes/Campo';
import { EncabezadoPagina } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { descargar, generarExcelComparativo, generarExcelSalidas, generarExcelTutorias } from '../../reportes/excel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const TODOS: EstadoSolicitud[] = ['registrada', 'aprobada', 'rechazada', 'devuelta', 'cancelada'];
type Pestana = 'estadisticas' | 'salidas' | 'tutorias' | 'comparativo';

export default function Reportes() {
  const avisos = useAvisos();
  const { tieneRol } = useAuth();
  const puedeExportar = tieneRol('vicerrectoria', 'admin'); // el jefe de departamento solo ve estadísticas de sus programas
  const { data: periodos = [] } = usePeriodos();
  const { periodo: activo } = usePeriodoActivo();
  const [tab, setTab] = useState<Pestana>('estadisticas');
  const [periodoId, setPeriodoId] = useState('');
  const [periodoB, setPeriodoB] = useState('');
  const [todas, setTodas] = useState(false);
  const [generando, setGenerando] = useState(false);

  const pid = periodoId || activo?.id || '';
  const nombre = (id: string) => periodos.find((p) => p.id === id)?.nombre ?? '';
  const estados: EstadoSolicitud[] = todas ? TODOS : ['aprobada'];

  const comparativoQ = useQuery({
    queryKey: ['comparativo', pid, periodoB], queryFn: () => repos.reportes.comparativo(pid, periodoB), enabled: tab === 'comparativo' && !!pid && !!periodoB,
  });
  const filas = comparativoQ.data ?? [];

  const exportar = async () => {
    setGenerando(true);
    try {
      if (tab === 'salidas') {
        const datos = await repos.reportes.exportacionSalidas(pid, estados);
        descargar(await generarExcelSalidas(datos, nombre(pid)), `salidas-${nombre(pid)}.xlsx`);
      } else if (tab === 'tutorias') {
        const datos = await repos.reportes.exportacionTutorias(pid, estados);
        descargar(await generarExcelTutorias(datos, nombre(pid)), `tutorias-${nombre(pid)}.xlsx`);
      } else {
        descargar(await generarExcelComparativo(filas, nombre(pid), nombre(periodoB)), `comparativo-${nombre(pid)}-vs-${nombre(periodoB)}.xlsx`);
      }
      avisos.exito('Archivo generado.');
    } catch (e) { avisos.error(e); } finally { setGenerando(false); }
  };

  const total = (k: 'periodoA' | 'periodoB' | 'diferencia') => filas.reduce((a, f) => a + f[k], 0);
  const signo = (n: number) => (n > 0 ? `+${n}` : String(n));

  return (
    <>
      <EncabezadoPagina titulo="Reportes y exportación" subtitulo={puedeExportar ? 'Estadísticas y Excel con el formato oficial de Vicerrectoría Académica.' : 'Estadísticas de las salidas y tutorías de sus programas.'} />
      <Tabs value={tab} onValueChange={(t) => setTab(t as Pestana)} className="mb-4">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="estadisticas">Estadísticas</TabsTrigger>
          {puedeExportar && <TabsTrigger value="salidas">Salidas</TabsTrigger>}
          {puedeExportar && <TabsTrigger value="tutorias">Tutorías</TabsTrigger>}
          {puedeExportar && <TabsTrigger value="comparativo">Comparativo por periodo</TabsTrigger>}
        </TabsList>
      </Tabs>

      <Card className="mb-4">
        <CardContent className="flex flex-col gap-4 md:flex-row md:items-end">
          <Campo label={tab === 'comparativo' ? 'Periodo base (A)' : 'Periodo'} className="md:w-52">
            <SelectSimple value={pid} onChange={setPeriodoId} opciones={periodos.map((p) => ({ value: p.id, label: `${p.nombre}${p.activo ? ' (activo)' : ''}` }))} />
          </Campo>
          {tab === 'estadisticas' ? null : tab === 'comparativo' ? (
            <Campo label="Periodo a comparar (B)" className="md:w-52">
              <SelectSimple value={periodoB} onChange={setPeriodoB} opciones={periodos.filter((p) => p.id !== pid).map((p) => ({ value: p.id, label: p.nombre }))} />
            </Campo>
          ) : (
            <div className="flex items-center gap-3 md:pb-2">
              <Switch id="todos-estados" checked={todas} onCheckedChange={setTodas} />
              <Label htmlFor="todos-estados" className="font-normal">Incluir todos los estados <span className="text-muted-foreground">(por defecto, solo aprobadas)</span></Label>
            </div>
          )}
          {tab !== 'estadisticas' && <Button className="md:ml-auto" onClick={exportar} disabled={generando || !pid || (tab === 'comparativo' && !filas.length)}>
            {generando ? <Loader2 className="animate-spin" /> : <Download />}{generando ? 'Generando…' : 'Descargar Excel'}
          </Button>}
        </CardContent>
      </Card>

      {tab === 'estadisticas' && <Estadisticas periodoId={pid} />}

      {tab === 'comparativo' && puedeExportar && (
        <>
          {comparativoQ.error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(comparativoQ.error)}</AlertDescription></Alert>}
          {!periodoB && <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>Seleccione el periodo con el que desea comparar.</AlertDescription></Alert>}
          {periodoB && (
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
          )}
          <p className="mt-2 px-1 text-xs text-muted-foreground">Cuenta solo salidas aprobadas (una por programa participante).</p>
        </>
      )}
    </>
  );
}
