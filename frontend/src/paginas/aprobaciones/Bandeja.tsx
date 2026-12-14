import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import type { FiltrosSolicitudes } from '../../dominio/tipos';
import { fmtDias, fmtFecha, fmtFechaHora } from '../../dominio/fechas';
import { usePeriodoActivo } from '../../hooks/useCatalogos';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncabezadoPagina, EstadoChip } from '../../componentes/Comunes';
import FiltrosSolicitudesBarra from '../../componentes/FiltrosSolicitudes';
import { ItemMovil, ListaMovil, MensajeMovil } from '../../componentes/ListaMovil';
import { resumenFechas } from '../../componentes/ResumenSalida';
import CabeceraOrden from '../../componentes/CabeceraOrden';
import { fechaRelevante, ms, useOrden, type Columnas } from '../../lib/orden';
import type { Salida, Tutoria } from '../../dominio/tipos';

// «registrada» es el orden de prioridad del negocio (llegada); «fecha» es la fecha de salida, próximas primero.
const COL_SALIDAS: Columnas<Salida> = {
  registrada: { valor: (s) => ms(s.createdAt) },
  programa: { valor: (s) => s.programas.map((p) => p.nombre).join(', ') },
  asignatura: { valor: (s) => s.asignaturas.map((a) => a.nombre).join(', ') },
  ciudad: { valor: (s) => s.ciudades.map((c) => c.nombre).join(', ') },
  personas: { valor: (s) => s.numEstudiantes + s.numDocentes },
  fecha: { valor: (s) => fechaRelevante(s.fechas.map((f) => f.fechaHoraSalida)), fecha: true },
  estado: { valor: (s) => s.estado },
};
const COL_TUTORIAS: Columnas<Tutoria> = {
  registrada: { valor: (t) => ms(t.createdAt) },
  docente: { valor: (t) => t.docenteNombre },
  programa: { valor: (t) => t.programaNombre },
  ciudad: { valor: (t) => t.ciudades.map((c) => c.nombre).join(', ') },
  fecha: { valor: (t) => ms(t.fechaSalida), fecha: true },
  estado: { valor: (t) => t.estado },
};

/** Bandeja de Vicerrectoría: por defecto las solicitudes registradas, de la más antigua a la más reciente. */
export default function Bandeja() {
  const navegar = useNavigate();
  const { periodo } = usePeriodoActivo();
  const [tab, setTab] = useState<'salida' | 'tutoria'>('salida');
  const [filtros, setFiltros] = useState<FiltrosSolicitudes>({ estado: 'registrada' });
  const [inicializado, setInicializado] = useState(false);

  useEffect(() => {
    if (periodo && !inicializado) { setFiltros((f) => ({ ...f, periodoId: periodo.id })); setInicializado(true); }
  }, [periodo, inicializado]);
  const listo = inicializado || !periodo;

  const salidasQ = useQuery({ queryKey: ['salidas', 'bandeja', filtros], queryFn: () => repos.salidas.listar(filtros), enabled: listo });
  const tutoriasQ = useQuery({ queryKey: ['tutorias', 'bandeja', filtros], queryFn: () => repos.tutorias.listar(filtros), enabled: listo });

  // Orden de llegada: la solicitud registrada primero tiene prioridad al competir por vehículos.
  // Se conserva como orden inicial; los encabezados permiten ver también «próximas salidas primero».
  const os = useOrden(salidasQ.data ?? [], COL_SALIDAS, { col: 'registrada' });
  const ot = useOrden(tutoriasQ.data ?? [], COL_TUTORIAS, { col: 'registrada' });
  const salidas = os.ordenados;
  const tutorias = ot.ordenados;
  const error = tab === 'salida' ? salidasQ.error : tutoriasQ.error;

  return (
    <>
      <EncabezadoPagina titulo="Bandeja de aprobación" subtitulo="Por defecto, por orden de llegada (la más antigua primero): es la prioridad al competir por vehículos. Ordene por «Fechas» para ver las próximas salidas primero." />
      <FiltrosSolicitudesBarra valor={filtros} onChange={setFiltros} />
      <Tabs value={tab} onValueChange={(t) => setTab(t as 'salida' | 'tutoria')} className="mb-2">
        <TabsList>
          <TabsTrigger value="salida">Salidas ({salidas.length})</TabsTrigger>
          <TabsTrigger value="tutoria">Tutorías ({tutorias.length})</TabsTrigger>
        </TabsList>
      </Tabs>
      {error && <Alert variant="destructive" className="mb-2"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      <Card className="overflow-hidden">
        {tab === 'salida' ? (
          <>
            <ListaMovil>
              {salidas.map((s) => (
                <ItemMovil key={s.id} a={`/aprobaciones/salida/${s.id}`} titulo={s.programas.map((p) => p.nombre).join(', ')}
                  detalle={[s.ciudades.map((c) => c.nombre).join(', '), `${resumenFechas(s)} · ${s.numEstudiantes + s.numDocentes} personas`, `Registrada ${fmtFechaHora(s.createdAt)}`]}
                  pie={<>{s.requiereTransporteInstitucional && <Badge variant="outline">Transporte institucional</Badge>}{s.requiereConductorAdicional && <Badge variant="warning">2 conductores</Badge>}</>} />
              ))}
            </ListaMovil>
            {!salidasQ.isLoading && salidas.length === 0 && <MensajeMovil>No hay salidas con esos filtros.</MensajeMovil>}
            <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow>
                  <CabeceraOrden id="registrada" col={os.col} dir={os.dir} onOrden={os.alternar}>Registrada</CabeceraOrden>
                  <CabeceraOrden id="programa" col={os.col} dir={os.dir} onOrden={os.alternar}>Programa(s)</CabeceraOrden>
                  <CabeceraOrden id="asignatura" col={os.col} dir={os.dir} onOrden={os.alternar}>Asignatura(s)</CabeceraOrden>
                  <CabeceraOrden id="ciudad" col={os.col} dir={os.dir} onOrden={os.alternar}>Ciudad(es)</CabeceraOrden>
                  <CabeceraOrden id="personas" col={os.col} dir={os.dir} onOrden={os.alternar} className="text-right">Personas</CabeceraOrden>
                  <CabeceraOrden id="fecha" fecha col={os.col} dir={os.dir} onOrden={os.alternar}>Fechas</CabeceraOrden>
                  <TableHead>Transporte</TableHead>
                  <CabeceraOrden id="estado" col={os.col} dir={os.dir} onOrden={os.alternar}>Estado</CabeceraOrden>
                </TableRow></TableHeader>
                <TableBody>
                  {salidas.map((s) => (
                    <TableRow key={s.id} className="cursor-pointer" onClick={() => navegar(`/aprobaciones/salida/${s.id}`)}>
                      <TableCell>
                        <Link to={`/aprobaciones/salida/${s.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{fmtFechaHora(s.createdAt)}</Link>
                      </TableCell>
                      <TableCell>{s.programas.map((p) => p.nombre).join(', ')}</TableCell>
                      <TableCell>{s.asignaturas.map((a) => a.nombre).join(', ')}</TableCell>
                      <TableCell>{s.ciudades.map((c) => c.nombre).join(', ')}</TableCell>
                      <TableCell className="text-right tabular-nums">{s.numEstudiantes + s.numDocentes}</TableCell>
                      <TableCell>{resumenFechas(s)}</TableCell>
                      <TableCell>
                        {s.requiereTransporteInstitucional ? 'Institucional' : '—'}
                        {s.requiereConductorAdicional && <Badge variant="warning" className="ml-1">2 conductores</Badge>}
                      </TableCell>
                      <TableCell><EstadoChip estado={s.estado} /></TableCell>
                    </TableRow>
                  ))}
                  {!salidasQ.isLoading && salidas.length === 0 && <TableRow><TableCell colSpan={8} className="py-8 text-center text-muted-foreground">No hay salidas con esos filtros.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </>
        ) : (
          <>
            <ListaMovil>
              {tutorias.map((t) => (
                <ItemMovil key={t.id} a={`/aprobaciones/tutoria/${t.id}`} titulo={`${t.docenteNombre} · ${t.programaNombre}`}
                  detalle={[t.ciudades.map((c) => c.nombre).join(', '), `${fmtFecha(t.fechaSalida)} → ${fmtFecha(t.fechaRegreso)} · ${fmtDias(t.duracionDias)} días`, `Registrada ${fmtFechaHora(t.createdAt)}`]} />
              ))}
            </ListaMovil>
            {!tutoriasQ.isLoading && tutorias.length === 0 && <MensajeMovil>No hay tutorías con esos filtros.</MensajeMovil>}
            <div className="hidden md:block">
              <Table>
                <TableHeader><TableRow>
                  <CabeceraOrden id="registrada" col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Registrada</CabeceraOrden>
                  <CabeceraOrden id="docente" col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Docente</CabeceraOrden>
                  <CabeceraOrden id="programa" col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Programa</CabeceraOrden>
                  <CabeceraOrden id="ciudad" col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Ciudad(es)</CabeceraOrden>
                  <CabeceraOrden id="fecha" fecha col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Fechas</CabeceraOrden>
                  <CabeceraOrden id="estado" col={ot.col} dir={ot.dir} onOrden={ot.alternar}>Estado</CabeceraOrden>
                </TableRow></TableHeader>
                <TableBody>
                  {tutorias.map((t) => (
                    <TableRow key={t.id} className="cursor-pointer" onClick={() => navegar(`/aprobaciones/tutoria/${t.id}`)}>
                      <TableCell>
                        <Link to={`/aprobaciones/tutoria/${t.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{fmtFechaHora(t.createdAt)}</Link>
                      </TableCell>
                      <TableCell>{t.docenteNombre}</TableCell>
                      <TableCell>{t.programaNombre}</TableCell>
                      <TableCell>{t.ciudades.map((c) => c.nombre).join(', ')}</TableCell>
                      <TableCell>{fmtFecha(t.fechaSalida)} → {fmtFecha(t.fechaRegreso)} ({fmtDias(t.duracionDias)} días)</TableCell>
                      <TableCell><EstadoChip estado={t.estado} /></TableCell>
                    </TableRow>
                  ))}
                  {!tutoriasQ.isLoading && tutorias.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No hay tutorías con esos filtros.</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
