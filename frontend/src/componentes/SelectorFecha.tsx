import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PILDORA, PILDORA_ACTIVA } from '../lib/pildora';

/* Selector de fecha (y hora): se puede escribir («15/12/2026 14:30») o elegir en un calendario al estilo de iOS, con acceso
   rápido a meses y años. Los valores son los de <input type="date"> («aaaa-mm-dd») y <input type="datetime-local">
   («aaaa-mm-ddThh:mm»), así que reemplaza a esos campos sin cambiar los datos. */

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MES_ANIO = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' });
const MES_CORTO = new Intl.DateTimeFormat('es-CO', { month: 'short' });
const FORMATO_DIA = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dos = (n: number) => String(n).padStart(2, '0');
const aClave = (a: number, m: number, d: number) => `${a}-${dos(m + 1)}-${dos(d)}`;
const HORAS = Array.from({ length: 12 }, (_, i) => i + 1);
/** Reloj de 12 horas: 0 y 12 son «12»; `pm` suma 12. */
const a12 = (h: number) => (h % 12 === 0 ? 12 : h % 12);
const a24 = (h12: number, pm: boolean) => (h12 % 12) + (pm ? 12 : 0);
const SUFIJO = (h: number) => (h < 12 ? 'a. m.' : 'p. m.');
const MINUTOS = Array.from({ length: 12 }, (_, i) => i * 5);
const NOMBRES_MES = Array.from({ length: 12 }, (_, i) => MES_CORTO.format(new Date(2000, i, 1)).replace('.', ''));

interface Partes { a: number; m: number; d: number; h: number; min: number }
function leer(valor: string): Partes | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(valor);
  return r ? { a: +r[1], m: +r[2] - 1, d: +r[3], h: r[4] ? +r[4] : 8, min: r[5] ? +r[5] : 0 } : null;
}
const primeroDeMes = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Texto que se muestra en el campo: dd/mm/aaaa [hh:mm a. m.]. */
const aTexto = (valor: string, conHora: boolean) => {
  const p = leer(valor);
  return p ? `${dos(p.d)}/${dos(p.m + 1)}/${p.a}${conHora ? ` ${dos(a12(p.h))}:${dos(p.min)} ${SUFIJO(p.h)}` : ''}` : '';
};
/** Da formato a lo que se teclea: solo dígitos, con las barras, los dos puntos y el espacio puestos solos. */
function mascara(entrada: string, conHora: boolean, borrando = false): string {
  const n = entrada.replace(/\D/g, '').slice(0, conHora ? 12 : 8);
  let s = n.slice(0, 2);
  if (n.length > 2) s += `/${n.slice(2, 4)}`;
  if (n.length > 4) s += `/${n.slice(4, 8)}`;
  if (conHora && n.length > 8) s += ` ${n.slice(8, 10)}`;
  if (conHora && n.length > 10) s += `:${n.slice(10, 12)}`;
  // a. m. / p. m.: se escribe «a» o «p» y el resto se completa solo (al borrar no se vuelve a poner).
  const letra = /[ap]/i.exec(entrada.replace(/^[\d/ :]*/, ''))?.[0]?.toLowerCase();
  if (conHora && n.length >= 12 && letra && !borrando) s += ` ${letra}. m.`;
  return s;
}
/** Texto completo y válido -> valor interno; si no, null. */
function aValor(texto: string, conHora: boolean): string | null {
  const r = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}) ([ap])\. m\.)?$/.exec(texto);
  if (!r || (conHora && !r[4])) return null;
  if (r[4] && (+r[4] < 1 || +r[4] > 12)) return null;
  const [d, m, a, h, min] = [+r[1], +r[2], +r[3], r[4] ? a24(+r[4], r[6] === 'p') : 0, r[5] ? +r[5] : 0];
  const f = new Date(a, m - 1, d);
  if (a < 1900 || f.getMonth() !== m - 1 || f.getDate() !== d || min > 59) return null;
  return conHora ? `${aClave(a, m - 1, d)}T${dos(h)}:${dos(min)}` : aClave(a, m - 1, d);
}

type Vista = 'dias' | 'meses' | 'anios';

function Calendario({ elegida, mes, onMes, onElegir, minDia }: { elegida: Partes | null; mes: Date; onMes: (d: Date) => void; onElegir: (a: number, m: number, d: number) => void; minDia?: string }) {
  const [vista, setVista] = useState<Vista>('dias');
  const hoy = new Date();
  const claveHoy = aClave(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const claveElegida = elegida ? aClave(elegida.a, elegida.m, elegida.d) : '';
  const celdas = useMemo(() => {
    const desfase = (primeroDeMes(mes).getDay() + 6) % 7; // semana desde el lunes
    return Array.from({ length: 42 }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), 1 - desfase + i));
  }, [mes]);
  const anio = mes.getFullYear();
  const bloque = anio - (((anio % 12) + 12) % 12); // años en bloques de 12
  const paso = vista === 'dias' ? (n: number) => onMes(new Date(anio, mes.getMonth() + n, 1)) : vista === 'meses' ? (n: number) => onMes(new Date(anio + n, mes.getMonth(), 1)) : (n: number) => onMes(new Date(anio + 12 * n, mes.getMonth(), 1));
  const titulo = vista === 'dias' ? MES_ANIO.format(mes) : vista === 'meses' ? String(anio) : `${bloque} – ${bloque + 11}`;
  const etiquetaAnterior = vista === 'dias' ? 'Mes anterior' : vista === 'meses' ? 'Año anterior' : 'Años anteriores';
  const etiquetaSiguiente = vista === 'dias' ? 'Mes siguiente' : vista === 'meses' ? 'Año siguiente' : 'Años siguientes';

  return (
    <div className="w-[17.5rem]">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button" disabled={vista === 'anios'} onClick={() => setVista(vista === 'dias' ? 'meses' : 'anios')} aria-live="polite"
          aria-label={vista === 'dias' ? `${titulo}. Elegir mes y año` : vista === 'meses' ? `${titulo}. Elegir año` : titulo}
          className="-ml-1 inline-flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[15px] font-semibold capitalize transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
        >
          {titulo}{vista !== 'anios' && <ChevronDown className={cn('size-4 text-primary transition-transform duration-200', vista === 'meses' && 'rotate-180')} aria-hidden />}
        </button>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="icon" className="size-8 fine:size-8" aria-label={etiquetaAnterior} onClick={() => paso(-1)}><ChevronLeft /></Button>
          <Button type="button" variant="ghost" size="icon" className="size-8 fine:size-8" aria-label={etiquetaSiguiente} onClick={() => paso(1)}><ChevronRight /></Button>
        </div>
      </div>

      <div key={vista} className="vista-entra min-h-[15.5rem]">
        {vista === 'dias' && (
          <div key={titulo} className="vista-entra grid grid-cols-7 text-center" role="grid" aria-label={titulo}>
            {DIAS.map((d, i) => <div key={i} className="grid h-8 place-items-center text-[11px] font-semibold uppercase text-muted-foreground" aria-hidden>{d}</div>)}
            {celdas.map((c) => {
              const clave = aClave(c.getFullYear(), c.getMonth(), c.getDate());
              const fuera = c.getMonth() !== mes.getMonth();
              const sel = clave === claveElegida;
              const pasado = !!minDia && clave < minDia;   // día anterior al mínimo permitido: no se puede elegir
              return (
                <button
                  key={clave} type="button" role="gridcell" aria-selected={sel} aria-current={clave === claveHoy ? 'date' : undefined}
                  aria-label={FORMATO_DIA.format(c)} disabled={pasado} onClick={() => onElegir(c.getFullYear(), c.getMonth(), c.getDate())}
                  className={cn(
                    'mx-auto grid size-9 place-items-center rounded-full text-sm tabular-nums transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    fuera ? 'text-muted-foreground/50' : 'text-foreground',
                    !sel && !pasado && 'hover:bg-secondary',
                    pasado && 'cursor-not-allowed text-muted-foreground/30 line-through',
                    clave === claveHoy && !sel && 'font-semibold text-primary',
                    sel && 'bg-primary font-semibold text-primary-foreground hover:bg-primary',
                  )}
                >{c.getDate()}</button>
              );
            })}
          </div>
        )}

        {vista === 'meses' && (
          <div className="grid h-[15.5rem] grid-cols-3 grid-rows-4 gap-1.5 pt-1">
            {NOMBRES_MES.map((n, i) => {
              const actual = i === mes.getMonth();
              const esteMes = anio === hoy.getFullYear() && i === hoy.getMonth();
              return (
                <button key={i} type="button" onClick={() => { onMes(new Date(anio, i, 1)); setVista('dias'); }} aria-pressed={actual}
                  className={cn('rounded-xl text-sm capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', actual ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-secondary', esteMes && !actual && 'font-semibold text-primary')}>
                  {n}
                </button>
              );
            })}
          </div>
        )}

        {vista === 'anios' && (
          <div className="grid h-[15.5rem] grid-cols-3 grid-rows-4 gap-1.5 pt-1">
            {Array.from({ length: 12 }, (_, i) => bloque + i).map((a) => {
              const actual = a === anio;
              return (
                <button key={a} type="button" onClick={() => { onMes(new Date(a, mes.getMonth(), 1)); setVista('meses'); }} aria-pressed={actual}
                  className={cn('rounded-xl text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', actual ? 'bg-primary font-semibold text-primary-foreground' : 'hover:bg-secondary', a === hoy.getFullYear() && !actual && 'font-semibold text-primary')}>
                  {a}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** Columna con desplazamiento (como la rueda de hora de iOS). */
function Columna({ valores, actual, onElegir, etiqueta, fmt = dos }: { valores: number[]; actual: number; onElegir: (n: number) => void; etiqueta: string; fmt?: (n: number) => string }) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => { ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' }); }, []);
  const lista = valores.includes(actual) ? valores : [...valores, actual].sort((a, b) => a - b);
  return (
    <ul ref={ref} role="listbox" aria-label={etiqueta} className="h-28 w-14 snap-y space-y-0.5 overflow-y-auto rounded-xl bg-secondary p-1 [scrollbar-width:none]">
      {lista.map((n) => (
        <li key={n} role="option" aria-selected={n === actual}>
          <button type="button" onClick={() => onElegir(n)} className={cn('grid h-8 w-full snap-center place-items-center rounded-lg text-sm tabular-nums transition-colors', n === actual ? 'bg-background font-semibold shadow-s1' : 'text-muted-foreground hover:text-foreground')}>{fmt(n)}</button>
        </li>
      ))}
    </ul>
  );
}

interface Props {
  value: string;
  onChange: (valor: string) => void;
  /** Incluye hora y minutos (valor «aaaa-mm-ddThh:mm»). */
  conHora?: boolean;
  /** `filtro`: píldora compacta con prefijo; `campo`: del alto y la forma de un campo de formulario. */
  variante?: 'campo' | 'filtro';
  etiqueta?: string;
  placeholder?: string;
  /** Fecha («aaaa-mm-dd») en la que se abre el calendario cuando no hay valor; p. ej. el inicio del periodo elegido. */
  vistaInicial?: string;
  /** Primer día elegible («aaaa-mm-dd»); los anteriores se muestran desactivados. */
  min?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export function SelectorFecha({ value, onChange, conHora, variante = 'campo', etiqueta, placeholder, vistaInicial, min, id, disabled, className, ...aria }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState(() => aTexto(value, !!conHora));
  const [enfocado, setEnfocado] = useState(false);
  const partes = leer(value);
  const base = () => {
    const v = partes ?? leer(vistaInicial ?? '');
    return v ? new Date(v.a, v.m, 1) : primeroDeMes(new Date());
  };
  const [mes, setMes] = useState(base);
  useEffect(() => { if (abierto) setMes(base()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [abierto]);
  // Si cambia el periodo (y no hay fecha elegida), el calendario abre en el nuevo año.
  useEffect(() => { if (!abierto && !partes) setMes(base()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [vistaInicial]);
  // El texto sigue al valor, salvo mientras se está escribiendo.
  useEffect(() => { if (!enfocado) setTexto(aTexto(value, !!conHora)); }, [value, conHora, enfocado]);

  const emitir = (a: number, m: number, d: number, h: number, min: number) => {
    const dia = aClave(a, m, d);
    onChange(conHora ? `${dia}T${dos(h)}:${dos(min)}` : dia);
    if (!conHora) setAbierto(false);
  };
  const elegirDia = (a: number, m: number, d: number) => emitir(a, m, d, partes?.h ?? 8, partes?.min ?? 0);
  const elegirHora = (h: number, min: number) => {
    const b = partes ?? { a: new Date().getFullYear(), m: new Date().getMonth(), d: new Date().getDate(), h: 8, min: 0 };
    emitir(b.a, b.m, b.d, h, min);
  };
  const irAHoy = () => { const t = new Date(); setMes(primeroDeMes(t)); emitir(t.getFullYear(), t.getMonth(), t.getDate(), partes?.h ?? 8, partes?.min ?? 0); };

  const alEscribir = (crudo: string) => {
    const t = mascara(crudo, !!conHora, crudo.length < texto.length);
    setTexto(t);
    const v = aValor(t, !!conHora);
    if (v !== null) { onChange(v); const p = leer(v); if (p) setMes(new Date(p.a, p.m, 1)); }
  };
  const alSalir = () => {
    setEnfocado(false);
    if (texto === '') { if (value) onChange(''); return; }
    const v = aValor(texto, !!conHora);
    if (v === null) setTexto(aTexto(value, !!conHora)); // texto incompleto o imposible (31/02): se vuelve al último valor bueno
  };

  const esFiltro = variante === 'filtro';
  const marcador = conHora ? 'dd/mm/aaaa hh:mm a. m.' : 'dd/mm/aaaa';
  const entrada = (
    <input
      id={id} type="text" inputMode="numeric" autoComplete="off" disabled={disabled} value={texto} placeholder={placeholder ?? marcador}
      onChange={(e) => alEscribir(e.target.value)} onFocus={() => setEnfocado(true)} onBlur={alSalir}
      onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); } if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
      className={cn('min-w-0 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground', esFiltro ? cn('text-sm font-medium', conHora ? 'w-[11rem]' : 'w-[5.9rem]') : 'flex-1 py-1')}
      {...aria}
    />
  );
  const boton = (
    <PopoverTrigger asChild>
      <button type="button" disabled={disabled} aria-label={`Abrir calendario${etiqueta ? ` (${etiqueta})` : ''}`}
        className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <CalendarDays className="size-4" aria-hidden />
      </button>
    </PopoverTrigger>
  );

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverAnchor asChild>
        <div
          className={cn(
            esFiltro
              ? cn(PILDORA, 'pr-1.5 focus-within:ring-2 focus-within:ring-ring', value && PILDORA_ACTIVA)
              : 'flex h-11 w-full items-center gap-1 rounded-[10px] border border-input bg-background pl-3 pr-1.5 text-base transition-colors focus-within:ring-2 focus-within:ring-ring has-[[aria-invalid=true]]:border-destructive fine:h-9 fine:text-sm',
            disabled && 'opacity-50',
            className,
          )}
        >
          {esFiltro && <span className="font-normal text-muted-foreground">{etiqueta}:</span>}
          {entrada}
          {boton}
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" onOpenAutoFocus={(e) => e.preventDefault()} className="w-auto rounded-2xl border-0 p-3 shadow-s3">
        <Calendario elegida={partes} mes={mes} onMes={setMes} onElegir={elegirDia} minDia={min?.slice(0, 10)} />
        {conHora && (
          <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3">
            <span className="pl-1 text-sm font-medium">Hora</span>
            <div className="flex items-center gap-1.5">
              <Columna etiqueta="Hora" valores={HORAS} actual={a12(partes?.h ?? 8)} onElegir={(h12) => elegirHora(a24(h12, (partes?.h ?? 8) >= 12), partes?.min ?? 0)} />
              <span aria-hidden className="font-semibold">:</span>
              <Columna etiqueta="Minutos" valores={MINUTOS} actual={partes?.min ?? 0} onElegir={(m) => elegirHora(partes?.h ?? 8, m)} />
              <Columna etiqueta="a. m. o p. m." valores={[0, 1]} actual={(partes?.h ?? 8) >= 12 ? 1 : 0} fmt={(n) => (n ? 'p. m.' : 'a. m.')}
                onElegir={(n) => elegirHora(a24(a12(partes?.h ?? 8), n === 1), partes?.min ?? 0)} />
            </div>
          </div>
        )}
        <div className="mt-2 flex items-center justify-between border-t pt-2">
          <Button type="button" variant="ghost" size="sm" onClick={irAHoy}>Hoy</Button>
          <div className="flex gap-1">
            {value && <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => { onChange(''); setTexto(''); setAbierto(false); }}>Borrar</Button>}
            {conHora && <Button type="button" size="sm" onClick={() => setAbierto(false)}>Listo</Button>}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
