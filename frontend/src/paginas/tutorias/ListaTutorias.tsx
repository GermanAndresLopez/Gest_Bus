import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import type { FiltrosSolicitudes } from '../../dominio/tipos';
import { fmtDias, fmtFecha } from '../../dominio/fechas';
import { usePeriodoActivo } from '../../hooks/useCatalogos';
import { mensajeDeError } from '../../data/errores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EncabezadoPagina, EstadoChip, FilasCargando } from '../../componentes/Comunes';
import FiltrosSolicitudesBarra from '../../componentes/FiltrosSolicitudes';
import { ItemMovil, ListaMovil, MensajeMovil } from '../../componentes/ListaMovil';

import CabeceraOrden from '../../componentes/CabeceraOrden';
import { ms, useOrden, type Columnas } from '../../lib/orden';
import type { Tutoria } from '../../dominio/tipos';

const COLUMNAS: Columnas<Tutoria> = {
  docente: { valor: (t) => t.docenteNombre },
  programa: { valor: (t) => t.programaNombre },
  asignatura: { valor: (t) => t.asignaturaNombre },
  ciudad: { valor: (t) => t.ciudades.map((c) => c.nombre).join(', ') },
  fecha: { valor: (t) => ms(t.fechaSalida), fecha: true },
  estado: { valor: (t) => t.estado },
};

export default function ListaTutorias() {
  const { tieneRol } = useAuth();
  const navegar = useNavigate();
  const { periodo } = usePeriodoActivo();
  const [filtros, setFiltros] = useState<FiltrosSolicitudes>({});
  const [inicializado, setInicializado] = useState(false);

  useEffect(() => {
    if (periodo && !inicializado) { setFiltros((f) => ({ ...f, periodoId: periodo.id })); setInicializado(true); }
  }, [periodo, inicializado]);

  const { data: datos = [], isLoading, error } = useQuery({
    queryKey: ['tutorias', filtros], queryFn: () => repos.tutorias.listar(filtros), enabled: inicializado || !periodo,
  });

  const { ordenados: data, col, dir, alternar } = useOrden(datos, COLUMNAS, { col: 'fecha' });

  return (
    <>
      <EncabezadoPagina
        titulo="Tutorías y supervisiones"
        subtitulo="Desplazamientos de docentes a supervisar prácticas. No usan vehículos institucionales."
        acciones={tieneRol('jefe_departamento', 'admin') && (
          <Button asChild><Link to="/tutorias/nueva"><Plus />Nueva tutoría</Link></Button>
        )}
      />
      <FiltrosSolicitudesBarra valor={filtros} onChange={setFiltros} />
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      <Card className="overflow-hidden">
        {isLoading && <MensajeMovil>Cargando…</MensajeMovil>}
        <ListaMovil>
          {data.map((t) => (
            <ItemMovil key={t.id} a={`/tutorias/${t.id}`} titulo={`${t.docenteNombre} · ${t.programaNombre}`}
              detalle={[t.ciudades.map((c) => c.nombre).join(', '), `${fmtFecha(t.fechaSalida)} → ${fmtFecha(t.fechaRegreso)} · ${fmtDias(t.duracionDias)} días`]}
              pie={<EstadoChip estado={t.estado} />} />
          ))}
        </ListaMovil>
        {!isLoading && data.length === 0 && <MensajeMovil>No hay tutorías con esos filtros.</MensajeMovil>}
        <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No.</TableHead>
                <CabeceraOrden id="docente" col={col} dir={dir} onOrden={alternar}>Docente</CabeceraOrden>
                <CabeceraOrden id="programa" col={col} dir={dir} onOrden={alternar}>Programa</CabeceraOrden>
                <CabeceraOrden id="asignatura" col={col} dir={dir} onOrden={alternar}>Asignatura</CabeceraOrden>
                <CabeceraOrden id="ciudad" col={col} dir={dir} onOrden={alternar}>Ciudad(es)</CabeceraOrden>
                <CabeceraOrden id="fecha" fecha col={col} dir={dir} onOrden={alternar}>Fechas</CabeceraOrden>
                <CabeceraOrden id="estado" col={col} dir={dir} onOrden={alternar}>Estado</CabeceraOrden>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <FilasCargando columnas={7} />}
              {data.map((t, i) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => navegar(`/tutorias/${t.id}`)}>
                  <TableCell className="tabular-nums">{i + 1}</TableCell>
                  <TableCell>
                    <Link to={`/tutorias/${t.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{t.docenteNombre}</Link>
                  </TableCell>
                  <TableCell>{t.programaNombre}</TableCell>
                  <TableCell>{t.asignaturaNombre}</TableCell>
                  <TableCell>{t.ciudades.map((c) => c.nombre).join(', ')}</TableCell>
                  <TableCell>{fmtFecha(t.fechaSalida)} → {fmtFecha(t.fechaRegreso)} ({fmtDias(t.duracionDias)} días)</TableCell>
                  <TableCell><EstadoChip estado={t.estado} /></TableCell>
                </TableRow>
              ))}
              {!isLoading && data.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No hay tutorías con esos filtros.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Card>
    </>
  );
}
