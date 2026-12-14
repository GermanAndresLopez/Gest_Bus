import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bus, Plus } from 'lucide-react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { FiltrosSolicitudes } from '../../dominio/tipos';
import { usePeriodoActivo } from '../../hooks/useCatalogos';
import { mensajeDeError } from '../../data/errores';
import { fmtHora, ZONA } from '../../dominio/fechas';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EncabezadoPagina, EstadoChip, FilasCargando } from '../../componentes/Comunes';
import FiltrosSolicitudesBarra from '../../componentes/FiltrosSolicitudes';
import { ItemMovil, ListaMovil, MensajeMovil } from '../../componentes/ListaMovil';
import { resumenFechas } from '../../componentes/ResumenSalida';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { fechaRelevante, useOrden, type Columnas } from '../../lib/orden';
import type { Salida } from '../../dominio/tipos';

/** «lun, 14 dic» */
const diaCorto = (iso: string) => new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONA }).format(new Date(iso)).replace(/\./g, '');

const COLUMNAS: Columnas<Salida> = {
  programa: { valor: (s) => s.programas.map((p) => p.nombre).join(', ') },
  asignatura: { valor: (s) => s.asignaturas.map((a) => a.nombre).join(', ') },
  ciudad: { valor: (s) => s.ciudades.map((c) => c.nombre).join(', ') },
  estudiantes: { valor: (s) => s.numEstudiantes },
  fecha: { valor: (s) => fechaRelevante(s.fechas.map((f) => f.fechaHoraSalida)), fecha: true },
  estado: { valor: (s) => s.estado },
};

export default function ListaSalidas() {
  const { tieneRol } = useAuth();
  const navegar = useNavigate();
  const { periodo } = usePeriodoActivo();
  const [filtros, setFiltros] = useState<FiltrosSolicitudes>({});
  const [inicializado, setInicializado] = useState(false);

  // Por defecto, el periodo activo.
  useEffect(() => {
    if (periodo && !inicializado) { setFiltros((f) => ({ ...f, periodoId: periodo.id })); setInicializado(true); }
  }, [periodo, inicializado]);

  const { data: datos = [], isLoading, error } = useQuery({ queryKey: ['salidas', filtros], queryFn: () => repos.salidas.listar(filtros), enabled: inicializado || !periodo });
  const { ordenados: data, col, dir, alternar } = useOrden(datos, COLUMNAS, { col: 'fecha' });
  const soloAprobadas = tieneRol('servicios_generales');

  return (
    <>
      <EncabezadoPagina
        titulo={soloAprobadas ? 'Salidas aprobadas' : 'Salidas de práctica'}
        subtitulo={soloAprobadas ? 'Salidas aprobadas y su asignación de vehículos.' : undefined}
        acciones={tieneRol('jefe_departamento', 'admin') && (
          <Button asChild><Link to="/salidas/nueva"><Plus />Nueva salida</Link></Button>
        )}
      />
      <FiltrosSolicitudesBarra valor={filtros} onChange={setFiltros} ocultarEstado={soloAprobadas} />
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      <Card className="overflow-hidden">
        {isLoading && <MensajeMovil>Cargando…</MensajeMovil>}
        <ListaMovil>
          {data.map((s) => (
            <ItemMovil key={s.id} a={`/salidas/${s.id}`} titulo={s.programas.map((p) => p.nombre).join(', ')}
              detalle={[s.ciudades.map((c) => c.nombre).join(', '), `${resumenFechas(s)} · ${s.numEstudiantes} estudiantes`]}
              pie={<><EstadoChip estado={s.estado} />{s.requiereConductorAdicional && <Badge variant="warning">2 conductores</Badge>}</>} />
          ))}
        </ListaMovil>
        {!isLoading && data.length === 0 && <MensajeMovil>No hay salidas con esos filtros.</MensajeMovil>}
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <CabeceraOrden id="programa" col={col} dir={dir} onOrden={alternar}>Práctica</CabeceraOrden>
                <CabeceraOrden id="ciudad" col={col} dir={dir} onOrden={alternar}>Destino</CabeceraOrden>
                <CabeceraOrden id="fecha" fecha col={col} dir={dir} onOrden={alternar}>Fecha</CabeceraOrden>
                <CabeceraOrden id="estudiantes" col={col} dir={dir} onOrden={alternar} className="text-right">Estudiantes</CabeceraOrden>
                <TableHead>Transporte</TableHead>
                <CabeceraOrden id="estado" col={col} dir={dir} onOrden={alternar}>Estado</CabeceraOrden>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <FilasCargando columnas={6} />}
              {data.map((s) => {
                const f = s.fechas[0];
                const vehiculos = [...new Set(s.asignaciones.map((a) => a.vehiculoNombre))];
                return (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => navegar(`/salidas/${s.id}`)}>
                    <TableCell className="max-w-[22rem]">
                      <Link to={`/salidas/${s.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                        {s.programas.map((p) => p.nombre).join(', ')}
                      </Link>
                      <div className="truncate text-xs text-muted-foreground">
                        {[...new Set(s.programas.map((p) => p.facultadSigla ?? p.facultadNombre))].join(', ')}
                        {s.asignaturas.length > 0 && ` · ${s.asignaturas.map((a) => a.nombre).join(', ')}`}
                      </div>
                    </TableCell>
                    <TableCell>{s.ciudades.map((c) => c.nombre).join(', ')}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {f && <>
                        <div className="font-medium">{diaCorto(f.fechaHoraSalida)}</div>
                        <div className="text-xs text-muted-foreground">
                          {fmtHora(f.fechaHoraSalida)}{s.fechas.length > 1 && ` · +${s.fechas.length - 1} ${s.fechas.length === 2 ? 'fecha' : 'fechas'}`}
                        </div>
                      </>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{s.numEstudiantes}</TableCell>
                    <TableCell>
                      {!s.requiereTransporteInstitucional ? <span className="text-muted-foreground">—</span> : (
                        <span className="inline-flex items-center gap-1.5">
                          <Bus className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <span>
                            {s.tipoTransporte === 'propio' ? 'Propio' : s.tipoTransporte === 'externo' ? 'Externo' : 'Por definir'}
                            {vehiculos.length > 0 && <span className="block text-xs text-muted-foreground">{vehiculos.join(', ')}</span>}
                          </span>
                        </span>
                      )}
                      {s.requiereConductorAdicional && <Badge variant="warning" className="ml-1.5">2 conductores</Badge>}
                    </TableCell>
                    <TableCell><EstadoChip estado={s.estado} /></TableCell>
                  </TableRow>
                );
              })}
              {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No hay salidas con esos filtros.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
