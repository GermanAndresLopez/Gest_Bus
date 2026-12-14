import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bus, CheckCircle2, Info } from 'lucide-react';
import type { DisponibilidadResultado } from '../data/contratos';
import type { TipoTransporte, Vehiculo } from '../dominio/tipos';
import { fmtFechaHora } from '../dominio/fechas';
import { Campo } from './Campo';
import { Seccion } from './Comunes';
import { OpcionCaja } from './OpcionCaja';
import { SelectSimple } from './SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';

export interface Ocupante { origen: string; descripcion: string; desde: string; hasta: string }

export interface AnalisisFlota {
  /** Vehículos activos, de mayor a menor capacidad. */
  activos: Vehiculo[];
  /** Quién ocupa cada vehículo ocupado en algún tramo de la salida. Los que no aparecen están libres. */
  ocupados: Map<string, Ocupante>;
  libres: Vehiculo[];
  capacidadLibre: number;
  /** Menor cantidad de buses libres que cubre a todas las personas; null si no alcanzan. */
  necesarios: number | null;
  /** Los buses libres, ordenados como los usa el cálculo (mayor capacidad primero). */
  personas: number;
}

/** Cruza los vehículos con la disponibilidad de TODOS los tramos de la salida (si es recurrente, un bus ocupado en cualquiera cuenta como ocupado). */
export function analizarFlota(vehiculos: Vehiculo[], disp: DisponibilidadResultado | undefined, personas: number): AnalisisFlota {
  const activos = vehiculos.filter((v) => v.activo).sort((a, b) => b.capacidadUtil - a.capacidadUtil || a.nombre.localeCompare(b.nombre));
  const ocupados = new Map<string, Ocupante>();
  for (const r of disp?.rangos ?? []) {
    for (const o of r.ocupaciones ?? []) {
      const id = o.vehiculoId ?? o.vehiculo_id;
      if (id && !ocupados.has(id)) ocupados.set(id, { origen: o.origen, descripcion: o.descripcion, desde: o.desde, hasta: o.hasta });
    }
    // Un vehículo que no figura como libre en este tramo también está ocupado, aunque no llegue su detalle.
    const libresTramo = new Set((r.vehiculosLibres ?? []).map((v) => v.id));
    for (const v of activos) if (!libresTramo.has(v.id) && !ocupados.has(v.id)) ocupados.set(v.id, { origen: '', descripcion: '', desde: '', hasta: '' });
  }
  const libres = activos.filter((v) => !ocupados.has(v.id));
  let acum = 0; let necesarios: number | null = null;
  libres.forEach((v, i) => { acum += v.capacidadUtil; if (necesarios === null && acum >= Math.max(personas, 1)) necesarios = i + 1; });
  return { activos, ocupados, libres, capacidadLibre: libres.reduce((a, v) => a + v.capacidadUtil, 0), necesarios, personas };
}

/** Primer motivo que impide aprobar con la selección actual (null = se puede aprobar). Es la misma regla que ve la persona en pantalla. */
export function motivoBloqueo(a: AnalisisFlota, tipo: TipoTransporte, elegidos: string[], requiereTransporte: boolean, externoDisponible: boolean): string | null {
  if (!requiereTransporte) return null;
  if (tipo === 'externo') return externoDisponible ? null : 'No hay un contrato de transporte externo vigente para estas fechas.';
  if (tipo !== 'propio') return null;
  if (a.libres.length === 0) return 'Ningún bus está libre en las fechas de esta salida. Elija transporte externo o devuélvala para cambiar las fechas.';
  const sel = a.activos.filter((v) => elegidos.includes(v.id));
  if (sel.some((v) => a.ocupados.has(v.id))) return 'Hay un bus seleccionado que ya está ocupado en esas fechas.';
  if (sel.length === 0) return 'Elija al menos un bus.';
  const cap = sel.reduce((x, v) => x + v.capacidadUtil, 0);
  if (cap < a.personas) return `Faltan ${a.personas - cap} plazas: los buses elegidos no alcanzan para ${a.personas} personas.`;
  const menor = Math.min(...sel.map((v) => v.capacidadUtil));
  if (sel.length > 1 && cap - menor >= a.personas) return 'Eligió más buses de los necesarios. Quite uno para poder aprobar.';
  return null;
}

const ORIGEN = { salida: 'Salida', reserva_sg: 'Servicios Generales', bloqueo: 'Mantenimiento' } as Record<string, string>;
const corto = (iso: string) => fmtFechaHora(iso).replace(/\/\d{4}/, '');

interface Props {
  analisis: AnalisisFlota;
  cargando: boolean;
  tipo: TipoTransporte;
  onTipo: (t: TipoTransporte) => void;
  elegidos: string[];
  onElegidos: (ids: string[]) => void;
  sugeridos: string[];
  externoDisponible: boolean;
  requiereConductorAdicional: boolean;
  bloqueo: string | null;
}

/** Asignación de transporte al aprobar una salida: muestra qué buses están libres u ocupados y no deja elegir de más ni uno ocupado. */
export default function AsignacionTransporte({ analisis: a, cargando, tipo, onTipo, elegidos, onElegidos, sugeridos, externoDisponible, requiereConductorAdicional, bloqueo }: Props) {
  const sel = a.activos.filter((v) => elegidos.includes(v.id));
  const capacidad = sel.reduce((x, v) => x + v.capacidadUtil, 0);
  const completo = capacidad >= a.personas;           // ya alcanza: no se pueden sumar más buses
  const pct = Math.min(100, Math.round((capacidad / Math.max(a.personas, 1)) * 100));
  const sinLibres = !cargando && a.libres.length === 0;
  const noAlcanzan = !cargando && a.libres.length > 0 && a.necesarios === null;

  // Al elegir «Transporte propio» el siguiente paso es escoger buses: la vista baja sola hasta ahí y la zona se resalta un momento.
  const zonaRef = useRef<HTMLDivElement>(null);
  const [pidioBuses, setPidioBuses] = useState(0);
  const [resaltar, setResaltar] = useState(false);
  const cambiarTipo = (x: TipoTransporte) => { onTipo(x); if (x === 'propio') setPidioBuses((n) => n + 1); };
  useEffect(() => {
    if (!pidioBuses) return;
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.movimiento === 'reducido';
    const t = window.setTimeout(() => {
      zonaRef.current?.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'center' });
      setResaltar(true);
    }, 80);
    const fin = window.setTimeout(() => setResaltar(false), 1600);
    return () => { window.clearTimeout(t); window.clearTimeout(fin); };
  }, [pidioBuses]);

  const alternar = (id: string, marcado: boolean) => onElegidos(marcado ? [...elegidos, id] : elegidos.filter((x) => x !== id));

  return (
    <Seccion titulo="Asignación de transporte" className="rounded-2xl shadow-s1 [&>*]:px-4 [&>div:first-child]:pb-3 [&>div:first-child]:pt-4 [&>div:last-child]:pb-4">
      <Campo label="Tipo de transporte" className="mb-4 max-w-sm">
        <SelectSimple value={tipo} onChange={(x) => cambiarTipo(x as TipoTransporte)} opciones={[
          { value: 'propio', label: 'Transporte propio (buses UPC)' },
          { value: 'externo', label: `Transporte externo${externoDisponible ? '' : ' — sin contrato vigente'}`, disabled: !externoDisponible },
          { value: 'ninguno', label: 'Sin transporte asignado' },
        ]} />
      </Campo>

      {tipo === 'propio' && (
        <div className="grid gap-3">
          {sinLibres && (
            <Alert variant="warning"><AlertTriangle className="size-4" /><AlertDescription>
              Ningún bus está libre en las fechas de esta salida. {externoDisponible ? 'Puede usar transporte externo' : 'No hay contrato externo vigente'}, o devolver la solicitud para cambiar las fechas.
            </AlertDescription></Alert>
          )}
          {noAlcanzan && (
            <Alert variant="warning"><AlertTriangle className="size-4" /><AlertDescription>
              Los buses libres suman <strong>{a.capacidadLibre}</strong> plazas y se necesitan <strong>{a.personas}</strong>. {externoDisponible ? 'Considere transporte externo.' : 'Devuelva la solicitud para ajustar fechas o personas.'}
            </AlertDescription></Alert>
          )}

          {/* Cuántos buses hacen falta y cuánto llevan elegido. */}
          {!cargando && a.libres.length > 0 && (
            <div className="rounded-xl bg-muted/50 p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <p>
                  {a.necesarios !== null
                    ? <>Para <strong>{a.personas} personas</strong> se necesita{a.necesarios === 1 ? '' : 'n'} <strong>{a.necesarios} {a.necesarios === 1 ? 'bus' : 'buses'}</strong>.</>
                    : <>Para <strong>{a.personas} personas</strong> no alcanzan los buses libres.</>}
                </p>
                <p className={cn('font-medium tabular-nums', completo ? 'text-success' : 'text-muted-foreground')}>{capacidad} / {a.personas} plazas</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-border" role="progressbar" aria-valuemin={0} aria-valuemax={a.personas} aria-valuenow={Math.min(capacidad, a.personas)} aria-label="Plazas cubiertas">
                <div className={cn('h-full rounded-full transition-[width] duration-300', completo ? 'bg-success' : 'bg-primary')} style={{ width: `${pct}%` }} />
              </div>
              {sugeridos.length > 0 && sel.length === 0 && <p className="mt-2 text-xs text-muted-foreground">Sugerencia del sistema: {sugeridos.map((id) => a.activos.find((v) => v.id === id)?.nombre ?? id).join(' + ')}.</p>}
            </div>
          )}

          <div ref={zonaRef} className={cn('-m-2 scroll-mt-24 rounded-2xl p-2 transition-shadow duration-500', resaltar && 'shadow-[0_0_0_2px_hsl(var(--primary)/0.45)]')}>
          {!cargando && a.libres.length > 0 && <p className="mb-2 text-sm font-semibold">Elija los buses para esta salida</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {a.activos.map((v) => {
              const ocupante = a.ocupados.get(v.id);
              const marcado = elegidos.includes(v.id);
              const sobra = !ocupante && !marcado && completo;      // ya alcanza: no se suman más
              const bloqueado = !!ocupante || sobra;
              return (
                <OpcionCaja key={v.id} htmlFor={`veh-${v.id}`} className={cn(ocupante && 'bg-muted/40 hover:bg-muted/40 has-[:disabled]:opacity-100', sobra && 'has-[:disabled]:opacity-60')}>
                  <Checkbox id={`veh-${v.id}`} className="mt-0.5" checked={marcado} disabled={bloqueado} onCheckedChange={(c) => alternar(v.id, c === true)} />
                  <span className="min-w-0">
                    <span className={cn('flex items-center gap-1.5 font-medium', ocupante && 'text-muted-foreground')}><Bus className="size-3.5 text-muted-foreground" aria-hidden />{v.nombre}</span>
                    <span className="block text-muted-foreground">{v.placa} · {v.capacidadUtil} plazas</span>
                    {ocupante ? (
                      <span className="mt-1 block text-xs font-medium text-destructive">
                        Ocupado{ocupante.origen ? ` · ${ORIGEN[ocupante.origen] ?? ocupante.origen}` : ''}
                        {ocupante.desde && <span className="block text-muted-foreground">{corto(ocupante.desde)} → {corto(ocupante.hasta)}</span>}
                      </span>
                    ) : sobra ? (
                      <span className="mt-1 block text-xs text-muted-foreground">No hace falta: ya alcanza</span>
                    ) : (
                      <span className="mt-1 flex items-center gap-1 text-xs text-success"><CheckCircle2 className="size-3" aria-hidden />Libre</span>
                    )}
                  </span>
                </OpcionCaja>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {tipo === 'externo' && externoDisponible && (
        <Alert variant="info"><Info className="size-4" /><AlertDescription>Se asignará el transporte externo del contrato vigente. No se aparta ningún bus de la flota.</AlertDescription></Alert>
      )}
      {tipo === 'ninguno' && (
        <Alert variant="info"><Info className="size-4" /><AlertDescription>La salida se aprobará sin transporte asignado: no apartará buses y quedará pendiente de definir.</AlertDescription></Alert>
      )}
      {requiereConductorAdicional && <Alert variant="warning" className="mt-3"><AlertTriangle className="size-4" /><AlertDescription>Esta salida requiere conductor adicional.</AlertDescription></Alert>}
      {bloqueo && !sinLibres && <p role="alert" className="mt-3 flex items-start gap-2 text-sm font-medium text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{bloqueo}</p>}
    </Seccion>
  );
}
