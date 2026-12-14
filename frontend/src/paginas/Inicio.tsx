import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, ChevronRight, ClipboardCheck, FileWarning, Pencil, UsersRound, type LucideIcon } from 'lucide-react';
import { repos } from '../data';
import { useAuth } from '../auth/AuthContext';
import { mensajeDeError } from '../data/errores';
import { fmtFechaHora } from '../dominio/fechas';
import { ETIQUETA_ROL } from '../dominio/utilidades';
import { cn } from '@/lib/utils';
import { Cargando, EncabezadoPagina, Seccion } from '../componentes/Comunes';
import { resumenFechas } from '../componentes/ResumenSalida';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

/** Indicador del panel: neutro y tipográfico. La cifra manda; el ícono es solo un apoyo. Con destino, toda la tarjeta es el enlace. */
function Indicador({ valor, texto, icono: Icono, a, alerta }: { valor: number; texto: string; icono: LucideIcon; a?: string; alerta?: boolean }) {
  const atencion = !!alerta && valor > 0;
  const contenido: ReactNode = (
    <div className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <div className="text-[2.5rem] font-semibold leading-none tracking-tight tabular-nums">{valor}</div>
        <div className="mt-2 text-sm leading-snug text-muted-foreground">{texto}</div>
        {atencion && <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-foreground">Requiere atención{a && <ArrowUpRight aria-hidden="true" className="size-3.5" />}</div>}
      </div>
      <Icono aria-hidden="true" className="size-9 shrink-0 stroke-[1.25] text-muted-foreground/50 transition-colors duration-200 group-hover:text-foreground/70" />
    </div>
  );
  return (
    <Card className="overflow-hidden transition-shadow duration-300 ease-out fine:hover:shadow-s2">
      {a
        ? <Link to={a} className="group block p-5 transition-colors duration-150 hover:bg-accent/50 active:bg-accent">{contenido}</Link>
        : <div className="group p-5">{contenido}</div>}
    </Card>
  );
}

const Vacio = ({ icono: Icono, children }: { icono: LucideIcon; children: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
    <Icono className="h-8 w-8 opacity-40" aria-hidden="true" />
    {children}
  </div>
);

/** Panel de inicio por rol (RF14). */
export default function Inicio() {
  const { usuario, tieneRol } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['panel', usuario?.rol, usuario?.id], queryFn: () => repos.reportes.panel(usuario!.rol, usuario!.id), enabled: !!usuario, refetchInterval: 60_000,
  });
  if (!usuario) return null;

  const primerNombre = usuario.nombre.split(' ')[0];

  return (
    <>
      <EncabezadoPagina titulo={`Hola, ${primerNombre}`} subtitulo={ETIQUETA_ROL[usuario.rol]} />
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(error)}</AlertDescription></Alert>}
      {isLoading && <Cargando tipo="panel" />}
      {data && (
        <div className="grid gap-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tieneRol('vicerrectoria') && <Indicador valor={data.pendientes} texto="Solicitudes por aprobar" icono={ClipboardCheck} a="/aprobaciones" alerta />}
            {tieneRol('jefe_departamento') && <Indicador valor={data.pendientes} texto="Devueltas para corregir" icono={Pencil} a="/salidas" alerta />}
            {tieneRol('servicios_generales', 'vicerrectoria', 'admin') && <Indicador valor={data.polizasPorActivar} texto="Pólizas por activar (próximas salidas)" icono={FileWarning} alerta />}
            {tieneRol('servicios_generales', 'vicerrectoria', 'admin') && <Indicador valor={data.conductorAdicional} texto="Con conductor adicional (próximas)" icono={UsersRound} />}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Seccion tono="azul" titulo="Próximas salidas aprobadas" descripcion="Las que siguen en el calendario." contenidoClassName="p-0">
              {data.proximas.length === 0 ? <Vacio icono={CalendarDays}>No hay salidas aprobadas próximas.</Vacio> : (
                <ul className="divide-y border-t">
                  {data.proximas.map((s) => (
                    <li key={s.id}>
                      <Link to={`/salidas/${s.id}`} className="group flex min-h-11 items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-accent/60 active:bg-accent">
                        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-acento-azul" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{s.programas.map((p) => p.nombre).join(', ')}</div>
                          <div className="truncate text-sm text-muted-foreground">{s.ciudades.map((c) => c.nombre).join(', ')}</div>
                          <div className="text-xs text-muted-foreground">{`${resumenFechas(s)} · ${s.numEstudiantes + s.numDocentes} personas`}</div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {s.requiereConductorAdicional && <Badge variant="warning">2 conductores</Badge>}
                          {s.requierePoliza && <Badge variant="info">Póliza</Badge>}
                        </div>
                        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>

            <Seccion tono="cian" titulo="Flota esta semana" descripcion="Ocupación de los próximos 7 días."
              acciones={<Button asChild variant="outline" size="sm"><Link to="/flota"><CalendarDays />Abrir calendario</Link></Button>} contenidoClassName="p-0">
              {data.ocupacionSemana.length === 0 ? <Vacio icono={CalendarDays}>La flota está libre los próximos 7 días.</Vacio> : (
                <ul className="divide-y border-t">
                  {data.ocupacionSemana.map((o) => (
                    <li key={o.id} className="px-5 py-3 text-sm">
                      <div className="flex items-center gap-2 font-medium"><span aria-hidden className="size-2.5 shrink-0 rounded-full bg-acento-cian" />{o.vehiculoNombre}</div>
                      <div className="text-muted-foreground">{fmtFechaHora(o.desde)} → {fmtFechaHora(o.hasta)}</div>
                      <div className="truncate text-xs text-muted-foreground">{o.descripcion}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Seccion>
          </div>
        </div>
      )}
    </>
  );
}
