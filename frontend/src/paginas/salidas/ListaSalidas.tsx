import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { FiltrosSolicitudes } from '../../dominio/tipos';
import { usePeriodoActivo } from '../../hooks/useCatalogos';
import { mensajeDeError } from '../../data/errores';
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
                <TableHead>No.</TableHead>
                <CabeceraOrden id="programa" col={col} dir={dir} onOrden={alternar}>Facultad / Programa(s)</CabeceraOrden>
                <CabeceraOrden id="asignatura" col={col} dir={dir} onOrden={alternar}>Asignatura(s)</CabeceraOrden>
                <CabeceraOrden id="ciudad" col={col} dir={dir} onOrden={alternar}>Ciudad(es)</CabeceraOrden>
                <CabeceraOrden id="estudiantes" col={col} dir={dir} onOrden={alternar} className="text-right">Estudiantes</CabeceraOrden>
                <CabeceraOrden id="fecha" fecha col={col} dir={dir} onOrden={alternar}>Fechas</CabeceraOrden>
                <TableHead>Transporte</TableHead>
                <CabeceraOrden id="estado" col={col} dir={dir} onOrden={alternar}>Estado</CabeceraOrden>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <FilasCargando columnas={8} />}
              {data.map((s, i) => (
                <TableRow key={s.id} className="cursor-pointer" onClick={() => navegar(`/salidas/${s.id}`)}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell>
                    <Link to={`/salidas/${s.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                      {[...new Set(s.programas.map((p) => p.facultadSigla ?? p.facultadNombre))].join(', ')}
                    </Link>
                    <div className="text-xs text-muted-foreground">{s.programas.map((p) => p.nombre).join(', ')}</div>
                  </TableCell>
                  <TableCell>{s.asignaturas.map((a) => a.nombre).join(', ')}</TableCell>
                  <TableCell>{s.ciudades.map((c) => c.nombre).join(', ')}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.numEstudiantes}</TableCell>
                  <TableCell>{resumenFechas(s)}</TableCell>
                  <TableCell>
                    {!s.requiereTransporteInstitucional ? '—' : s.tipoTransporte === 'propio' ? 'Propio' : s.tipoTransporte === 'externo' ? 'Externo' : 'Sin asignar'}
                    {s.requiereConductorAdicional && <Badge variant="warning" className="ml-1">2 conductores</Badge>}
                  </TableCell>
                  <TableCell><EstadoChip estado={s.estado} /></TableCell>
                </TableRow>
              ))}
              {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No hay salidas con esos filtros.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
