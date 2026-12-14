import type React from 'react';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bus, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, SearchCheck, Users, Wrench, type LucideIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { useVehiculos } from '../../hooks/useCatalogos';
import { fmtFechaHora } from '../../dominio/fechas';
import type { EventoOcupacion } from '../../dominio/tipos';
import { EncabezadoPagina } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type Origen = EventoOcupacion['origen'];

/** Un color por tipo de ocupación (no por vehículo): así la leyenda es corta y la grilla se lee de un vistazo.
 *  `solido` = viaje u ocupación en curso; `suave` = revisión posterior al regreso. */
const TIPOS: Record<Origen, { nombre: string; icono: LucideIcon; solido: string; suave: string; textoSuave: string; punto: string; chip: string }> = {
  salida: { nombre: 'Salida', icono: Bus, solido: 'bg-primary text-primary-foreground', suave: 'bg-primary/20', textoSuave: 'text-primary', punto: 'bg-primary', chip: 'bg-primary/10 text-primary' },
  reserva_sg: { nombre: 'Servicios Generales', icono: Bus, solido: 'bg-info text-info-foreground', suave: 'bg-info/20', textoSuave: 'text-info', punto: 'bg-info', chip: 'bg-info/10 text-info' },
  bloqueo: { nombre: 'Mantenimiento', icono: Wrench, solido: 'bg-muted-foreground text-background', suave: 'bg-muted-foreground/20', textoSuave: 'text-muted-foreground', punto: 'bg-muted-foreground', chip: 'bg-muted text-muted-foreground' },
};
/** La revisión tras el regreso tiene su propio ícono, para distinguirla del viaje aunque el color sea el mismo. */
const ICONO_REVISION = SearchCheck;

/** Lo que importa de la descripción: la carrera. Quita «salida aprobada de», la facultad entre paréntesis y «Servicios Generales –». */
const nombreCorto = (e: EventoOcupacion) => e.descripcion
  .replace(/^salida aprobada de\s+/i, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/^Servicios Generales\s+[–-]\s+/i, '').replace(/^Bloqueo\s+[–-]\s+/i, '');
const textoEstudiantes = (n?: number | null) => (n ? `${n} estudiante${n === 1 ? '' : 's'}` : null);

/** «15 dic, 6:00 p. m.» */
const fmtCorto = (iso: string) => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Bogota' }).format(new Date(iso));
/** Destino al pulsar una celda: la salida completa o las reservas de SG. El mantenimiento no tiene página de detalle. */
const rutaDe = (e: EventoOcupacion) => (e.origen === 'salida' ? (e.salidaId ? `/salidas/${e.salidaId}` : null) : e.origen === 'reserva_sg' ? '/flota/reservas' : null);

const HORA_MS = 3_600_000;
const DIA_MS = 24 * HORA_MS;
/** Colombia no tiene horario de verano: medianoche local = 05:00 UTC todo el año. */
const inicioDia = (a: number, m: number, d: number) => Date.UTC(a, m, d, 5);

function hoyColombia() {
  const [a, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date()).split('-').map(Number);
  return { a, m: m - 1, d };
}

type Estado = 'viaje' | 'revision' | null;
/** Estado de un evento dentro de un intervalo [desde, hasta) en ms. */
function estadoEn(e: EventoOcupacion, desde: number, hasta: number): Estado {
  const ini = Date.parse(e.desde), fin = Date.parse(e.finViaje), rev = Date.parse(e.hasta);
  if (ini < hasta && Math.max(fin, ini) > desde) return 'viaje';
  if (e.origen !== 'bloqueo' && fin < hasta && rev > desde) return 'revision';
  return null;
}

type Tramo = { desde: number; hasta: number; tipo: 'viaje' | 'revision'; e: EventoOcupacion };
/** Tramos (viaje y revisión) de los eventos recortados al día [ini, fin). */
function tramosDelDia(eventos: EventoOcupacion[], ini: number, fin: number): Tramo[] {
  const lista: Tramo[] = [];
  const meter = (desde: number, hasta: number, tipo: Tramo['tipo'], e: EventoOcupacion) => {
    const d = Math.max(desde, ini), h = Math.min(hasta, fin);
    if (h > d) lista.push({ desde: d, hasta: h, tipo, e });
  };
  for (const e of eventos) {
    const a = Date.parse(e.desde), f = Date.parse(e.finViaje), r = Date.parse(e.hasta);
    meter(a, Math.max(f, a), 'viaje', e);
    if (e.origen !== 'bloqueo' && r > f) meter(f, r, 'revision', e);
  }
  return lista.sort((x, y) => x.desde - y.desde);
}
/** Huecos de al menos 15 minutos dentro del día que no ocupa ningún tramo. */
function ventanasLibres(tramos: Tramo[], ini: number, fin: number): { desde: number; hasta: number }[] {
  const huecos: { desde: number; hasta: number }[] = [];
  let cursor = ini;
  for (const t of tramos) {
    if (t.desde - cursor >= 15 * 60_000) huecos.push({ desde: cursor, hasta: t.desde });
    cursor = Math.max(cursor, t.hasta);
  }
  if (fin - cursor >= 15 * 60_000) huecos.push({ desde: cursor, hasta: fin });
  return huecos;
}
const HORA = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Bogota' });
const diaBogota = (ms: number) => Math.floor((ms - 5 * HORA_MS) / DIA_MS);
const horaConArticulo = (ms: number) => `${Math.floor(((ms - 5 * HORA_MS) % DIA_MS) / HORA_MS) % 12 === 1 ? 'la' : 'las'} ${HORA.format(ms)}`;
const enMedianoche = (ms: number) => (ms - 5 * HORA_MS) % DIA_MS === 0;
/** «El bus estará disponible después de las 3:00 p. m.» / «…antes de las 8:00 a. m.» / «…entre las 7:00 a. m. y las 8:00 a. m.» */
function textoLibres(h: { desde: number; hasta: number }[]): string {
  const ahora = Date.now();
  // «Antes de las X» no se muestra: solo importa a partir de qué hora vuelve a estar libre el bus.
  return h.filter((x) => !(enMedianoche(x.desde) && !enMedianoche(x.hasta))).slice(0, 2).map((x) => {
    const v = x.hasta <= ahora ? 'estuvo' : 'estará'; // si la ventana ya pasó, el verbo va en pasado
    const empiezaDia = enMedianoche(x.desde), terminaDia = enMedianoche(x.hasta);
    if (empiezaDia && terminaDia) return `El bus ${v} disponible todo el día`;
    if (terminaDia) return `El bus ${v} disponible después de ${horaConArticulo(x.desde)}`;
    return `El bus ${v} disponible entre ${horaConArticulo(x.desde)} y ${horaConArticulo(x.hasta)}`;
  }).join('. ');
}

function Leyenda() {
  return (
    <ul aria-label="Leyenda" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
      {(Object.keys(TIPOS) as Origen[]).map((o) => {
        const I = TIPOS[o].icono;
        return <li key={o} className="flex items-center gap-2"><span aria-hidden className={cn('grid size-5 place-items-center rounded-md', TIPOS[o].solido)}><I className="size-3" /></span>{TIPOS[o].nombre}</li>;
      })}
      <li className="flex items-center gap-2"><span aria-hidden className="grid size-5 place-items-center rounded-md bg-foreground/15 text-foreground"><ICONO_REVISION className="size-3" /></span>Revisión tras el regreso (horas hábiles)</li>
      <li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-[4px] border border-dashed border-muted-foreground/60" />Libre</li>
    </ul>
  );
}

/** Calendario de flota: una fila por vehículo y una columna por día. Se lee como «¿está libre el bus tal día?». */
export default function CalendarioFlota() {
  const navegar = useNavigate();
  const { data: vehiculos = [] } = useVehiculos();
  const hoy = hoyColombia();
  const [mes, setMes] = useState({ a: hoy.a, m: hoy.m });
  const [vehiculoId, setVehiculoId] = useState('');

  const dias = new Date(Date.UTC(mes.a, mes.m + 1, 0)).getUTCDate();
  const desde = inicioDia(mes.a, mes.m, 1);
  const hasta = inicioDia(mes.a, mes.m, dias + 1);
  const esMesActual = mes.a === hoy.a && mes.m === hoy.m;

  const q = useQuery({
    queryKey: ['ocupacion', desde, hasta],
    queryFn: () => repos.flota.ocupacion(new Date(desde - 2 * DIA_MS).toISOString(), new Date(hasta).toISOString()),
  });
  // Estado «ahora»: consulta aparte para que siga correcto aunque se navegue a otro mes.
  const ahoraQ = useQuery({
    queryKey: ['ocupacion-ahora'],
    queryFn: () => { const t = Date.now(); return repos.flota.ocupacion(new Date(t - 2 * DIA_MS).toISOString(), new Date(t + DIA_MS).toISOString()); },
    refetchInterval: 60_000,
  });

  const visibles = vehiculos.filter((v) => !vehiculoId || v.id === vehiculoId);
  const eventos = q.data ?? [];

  const tituloMes = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(mes.a, mes.m, 1)));
  const mover = (n: number) => setMes((x) => { const f = new Date(Date.UTC(x.a, x.m + n, 1)); return { a: f.getUTCFullYear(), m: f.getUTCMonth() }; });

  // Detalle del mes: lo que ocupa algún vehículo dentro del mes mostrado, en orden de fecha.
  const detalle = useMemo(
    () => eventos
      .filter((e) => (!vehiculoId || e.vehiculoId === vehiculoId) && estadoEn(e, desde, hasta))
      .sort((x, y) => Date.parse(x.desde) - Date.parse(y.desde)),
    [eventos, vehiculoId, desde, hasta],
  );

  const ahora = Date.now();
  const estadoAhora = (vehiculoId: string) => {
    const ev = (ahoraQ.data ?? []).filter((e) => e.vehiculoId === vehiculoId);
    const enViaje = ev.find((e) => estadoEn(e, ahora, ahora + 1) === 'viaje');
    if (enViaje) return { texto: enViaje.origen === 'bloqueo' ? 'En mantenimiento' : 'Ocupado', detalle: `hasta ${fmtCorto(enViaje.finViaje)}`, tipo: enViaje.origen, libre: false };
    const enRev = ev.find((e) => estadoEn(e, ahora, ahora + 1) === 'revision');
    if (enRev) return { texto: 'En revisión', detalle: `hasta ${fmtCorto(enRev.hasta)}`, tipo: enRev.origen, libre: false };
    return { texto: 'Disponible', detalle: '', tipo: null, libre: true };
  };

  return (
    <>
      <EncabezadoPagina titulo="Calendario de flota" subtitulo="Qué vehículo está libre y cuál ocupado, día por día." />

      {/* 1. Estado de hoy: la pregunta más frecuente, respondida primero. */}
      <section aria-label="Estado de la flota ahora" className="mb-5">
        <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Hoy</h2>
        <ul className="flex flex-wrap gap-2">
          {vehiculos.map((v) => {
            const s = estadoAhora(v.id);
            return (
              <li key={v.id} className="flex items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-sm shadow-s1">
                <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', s.tipo ? TIPOS[s.tipo].punto : 'bg-success')} />
                <span className="font-semibold">{v.nombre}</span>
                <span className={cn('font-medium', s.libre ? 'text-success' : 'text-foreground')}>{s.texto}</span>
                {!s.libre && <span className="text-xs text-muted-foreground">{s.detalle}</span>}
              </li>
            );
          })}
        </ul>
      </section>

      {/* 2. Controles: mes y vehículo. */}
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => mover(-1)} aria-label="Mes anterior"><ChevronLeft /></Button>
          <h2 aria-live="polite" className="min-w-40 text-center text-lg font-bold first-letter:uppercase">{tituloMes}</h2>
          <Button variant="outline" size="icon" onClick={() => mover(1)} aria-label="Mes siguiente"><ChevronRight /></Button>
        </div>
        {!esMesActual && <Button variant="secondary" size="sm" onClick={() => setMes({ a: hoy.a, m: hoy.m })}>Ir a hoy</Button>}
        <div className="sm:ml-auto">
          <SelectSimple filtro="Vehículo" value={vehiculoId} onChange={setVehiculoId} vacio="Todos" opciones={vehiculos.map((v) => ({ value: v.id, label: v.nombre }))} />
        </div>
      </div>
      {(q.error || ahoraQ.error) && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(q.error ?? ahoraQ.error)}</AlertDescription></Alert>}

      {/* 3. Grilla: filas = vehículos, columnas = días. */}
      <Card className="mb-3 overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-xs" aria-label={`Ocupación de vehículos en ${tituloMes}`}>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-32 bg-card px-4 py-3 text-left text-sm font-semibold">Vehículo</th>
                {Array.from({ length: dias }, (_, i) => {
                  const f = new Date(Date.UTC(mes.a, mes.m, i + 1));
                  const finde = f.getUTCDay() === 0 || f.getUTCDay() === 6;
                  const esHoy = esMesActual && hoy.d === i + 1;
                  return (
                    <th key={i} scope="col" className={cn('min-w-7 px-0.5 pb-2 pt-3 text-center font-medium', finde ? 'text-muted-foreground/70' : 'text-muted-foreground')}>
                      <span className="block text-[10px] uppercase">{new Intl.DateTimeFormat('es', { weekday: 'narrow', timeZone: 'UTC' }).format(f)}</span>
                      <span className={cn('mx-auto mt-0.5 grid size-6 place-items-center rounded-full text-xs', esHoy && 'bg-primary font-bold text-primary-foreground')}>{i + 1}</span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibles.map((v) => (
                <tr key={v.id}>
                  <th scope="row" className="sticky left-0 z-10 border-t bg-card px-4 py-2 text-left text-sm font-medium">
                    {v.nombre}<span className="block text-xs font-normal text-muted-foreground">{v.placa}</span>
                  </th>
                  {(() => {
                    const evs = eventos.filter((e) => e.vehiculoId === v.id);
                    // Se calcula cada día; los días seguidos con lo mismo (un viaje de 3 días, un mantenimiento largo) se funden en una sola celda con un solo ícono.
                    const info = Array.from({ length: dias }, (_, i) => {
                      const ini = inicioDia(mes.a, mes.m, i + 1), fin = ini + DIA_MS;
                      const delDia = evs.map((e) => ({ e, s: estadoEn(e, ini, fin) })).filter((x) => x.s);
                      const libres = ventanasLibres(tramosDelDia(delDia.map((x) => x.e), ini, fin), ini, fin);
                      const principal = delDia.find((x) => x.s === 'viaje') ?? delDia[0];
                      // Solo se parte la celda cuando el mismo día hay un mantenimiento y un viaje (u otra reserva).
                      const mant = delDia.find((x) => x.e.origen === 'bloqueo');
                      const otro = delDia.find((x) => x.e.origen !== 'bloqueo');
                      const partes = mant && otro ? [mant, otro].sort((x, y) => Date.parse(x.e.desde) - Date.parse(y.e.desde)) : principal ? [principal] : [];
                      const firma = partes.length === 1 && principal ? `${principal.e.id}|${principal.s}` : null;
                      return { i, delDia, libres, principal, partes, firma };
                    });
                    const grupos: { firma: string | null; celdas: typeof info }[] = [];
                    for (const c of info) {
                      const u = grupos[grupos.length - 1];
                      if (u && c.firma && c.firma === u.firma) u.celdas.push(c); else grupos.push({ firma: c.firma, celdas: [c] });
                    }
                    return grupos.map(({ celdas }) => {
                      const primera = celdas[0], ultima = celdas[celdas.length - 1];
                      const n = celdas.length;
                      const terminado = inicioDia(mes.a, mes.m, ultima.i + 1) + DIA_MS <= Date.now();
                      const { delDia, principal, partes } = primera;
                      const dia = (c: typeof primera) => `${c.i + 1} de ${tituloMes}`;
                      const lineasLibres = (n > 1 ? [primera, ultima] : [primera])
                        .map((c) => ({ c, t: textoLibres(c.libres) }))
                        .filter((x) => x.t)
                        .map(({ c, t }) => (n > 1 ? `${dia(c)}: ` : '') + t);
                      const sinHoras = [primera, ultima].every((c) => !c.libres.length);
                      const texto = principal
                        ? `${v.nombre}, ${n > 1 ? `del ${primera.i + 1} al ${dia(ultima)}` : dia(primera)}: ${delDia.map((x) => `${TIPOS[x.e.origen].nombre} – ${nombreCorto(x.e)}`).join('; ')}${lineasLibres.length ? `. ${lineasLibres.join('. ')}` : ''}`
                        : `${v.nombre}, ${dia(primera)}: libre todo el día`;
                      const finde = [0, 6].includes(new Date(Date.UTC(mes.a, mes.m, primera.i + 1)).getUTCDay());
                      const hoyCol = esMesActual && celdas.some((c) => hoy.d === c.i + 1);
                      const ruta = principal ? rutaDe(principal.e) : null;
                      const base = cn('relative flex h-9 w-full overflow-hidden rounded-md transition-[filter,box-shadow] duration-150',
                        !principal && 'border border-dashed border-border/80');
                      const contenido = <>{partes.map((x, k) => {
                        const T = TIPOS[x.e.origen]; const I = x.s === 'revision' ? ICONO_REVISION : T.icono;
                        return (
                          <span key={k} aria-hidden className={cn('grid h-full flex-1 place-items-center', x.s === 'viaje' ? T.solido : T.suave)}>
                            <I className={cn(partes.length > 1 ? 'size-3.5' : 'size-4', x.s === 'viaje' ? T.solido.split(' ').find((c) => c.startsWith('text-')) : T.textoSuave)} />
                          </span>
                        );
                      })}</>;
                      return (
                        <td key={primera.i} colSpan={n} className={cn('border-t p-0.5', hoyCol && 'bg-primary/5', finde && !hoyCol && 'bg-muted/40')}>
                          {!principal ? <div className={base} role="img" aria-label={texto} /> : (
                            <Tooltip delayDuration={80}>
                              <TooltipTrigger asChild>
                                {ruta ? (
                                  <button type="button" aria-label={`${texto}. Ver detalle`} onClick={() => navegar(ruta)}
                                    className={cn(base, 'cursor-pointer hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}>{contenido}</button>
                                ) : (
                                  <div role="img" aria-label={texto} className={base}>{contenido}</div>
                                )}
                              </TooltipTrigger>
                              <TooltipContent side="top" className="w-64 rounded-xl border-0 bg-popover p-3 text-popover-foreground shadow-s3">
                                {/* Todo el tooltip comparte dos columnas: ícono a la izquierda y texto a la derecha, así cada línea empieza en el mismo punto. */}
                                <div className="grid gap-2.5">
                                  {delDia.slice(0, 2).map(({ e, s: estado }) => {
                                    const T = TIPOS[e.origen]; const I = T.icono;
                                    // La revisión se ve en sus propios días: en los del viaje solo se menciona si cae el mismo día del regreso.
                                    const conRevision = e.origen !== 'bloqueo' && Date.parse(e.hasta) > Date.parse(e.finViaje) && (estado === 'revision' || diaBogota(Date.parse(e.hasta)) === diaBogota(Date.parse(e.finViaje)));
                                    const detalles: { Icono: LucideIcon; texto: string }[] = [];
                                    if (textoEstudiantes(e.estudiantes)) detalles.push({ Icono: Users, texto: textoEstudiantes(e.estudiantes)! });
                                    if (estado === 'viaje') detalles.push({ Icono: CalendarClock, texto: `${fmtCorto(e.desde)} → ${fmtCorto(e.finViaje)}` });
                                    if (conRevision) detalles.push({ Icono: ICONO_REVISION, texto: `Revisión hasta ${fmtCorto(e.hasta)}` });
                                    return (
                                      <div key={e.id} className="grid grid-cols-[2rem_1fr] gap-x-2.5 gap-y-1">
                                        <span aria-hidden className={cn('grid size-8 place-items-center rounded-full', T.chip)}><I className="size-4" /></span>
                                        <p className="self-center text-left text-sm font-semibold leading-snug">{nombreCorto(e)}</p>
                                        {detalles.map(({ Icono, texto }) => (
                                          <p key={texto} className="col-span-2 grid grid-cols-subgrid items-start text-left text-xs text-muted-foreground">
                                            <Icono className="mx-auto mt-px size-3.5" aria-hidden /><span>{texto}</span>
                                          </p>
                                        ))}
                                      </div>
                                    );
                                  })}
                                  {delDia.length > 2 && <p className="pl-[2.625rem] text-xs text-muted-foreground">+{delDia.length - 2} más ese día</p>}
                                  {(lineasLibres.length > 0 || sinHoras) && (
                                    <div className={cn('grid grid-cols-[2rem_1fr] items-start gap-x-2.5 gap-y-1 border-t pt-2 text-left text-xs font-medium', lineasLibres.length ? 'text-success' : 'text-muted-foreground')}>
                                      {(lineasLibres.length ? lineasLibres : [`El bus ${terminado ? 'no estuvo' : 'no estará'} disponible ${n > 1 ? 'en estos días' : 'ese día'}`]).map((t) => (
                                        <p key={t} className="col-span-2 grid grid-cols-subgrid items-start"><CheckCircle2 className="mx-auto mt-px size-3.5" aria-hidden /><span>{t}</span></p>
                                      ))}
                                    </div>
                                  )}
                                  {ruta && <p className="pl-[2.625rem] text-left text-xs font-medium text-primary">{principal.e.origen === 'salida' ? 'Ver detalle de la salida' : 'Ver reservas'} ›</p>}
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </td>
                      );
                    });
                  })()}
                </tr>
              ))}
              {visibles.length === 0 && <tr><td colSpan={dias + 1} className="px-4 py-8 text-center text-sm text-muted-foreground">No hay vehículos para mostrar.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="mb-8"><Leyenda /></div>

      {/* 4. Detalle: el mismo mes en texto, para quien prefiere leer o usa el celular. */}
      <section aria-label="Detalle del mes">
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Este mes <span className="font-normal">({detalle.length})</span></h2>
        {q.isLoading ? <p className="text-sm text-muted-foreground">Cargando…</p> : detalle.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">Sin ocupación: toda la flota está libre.</Card>
        ) : (
          <Card className="divide-y p-0">
            {detalle.map((e) => {
              const ruta = rutaDe(e);
              const Fila: React.ElementType = ruta ? Link : 'div';
              return (
              <Fila key={`${e.id}-${e.vehiculoId}`} {...(ruta ? { to: ruta } : {})} className={cn('flex items-start gap-3 px-4 py-3', ruta && 'transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}>
                {(() => { const I = TIPOS[e.origen].icono; return <span aria-hidden className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full', TIPOS[e.origen].chip)}><I className="size-4" /></span>; })()}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{e.vehiculoNombre}</p>
                  <p className="text-sm">{nombreCorto(e)}{textoEstudiantes(e.estudiantes) && <span className="text-muted-foreground"> · {textoEstudiantes(e.estudiantes)}</span>}</p>
                  <p className="text-sm text-muted-foreground">{fmtFechaHora(e.desde)} → {fmtFechaHora(e.finViaje)}</p>
                  {e.origen !== 'bloqueo' && Date.parse(e.hasta) > Date.parse(e.finViaje) && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><ICONO_REVISION className="size-3" aria-hidden />Revisión hasta {fmtFechaHora(e.hasta)}</p>
                  )}
                </div>
                {ruta && <ChevronRight className="mt-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden />}
              </Fila>
              );
            })}
          </Card>
        )}
      </section>
    </>
  );
}
