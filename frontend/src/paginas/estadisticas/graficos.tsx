// Gráficas propias en SVG/CSS, de colores planos (sin degradados) y sin barras horizontales.
import { useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** Colores de serie (periodos): el más reciente va en el verde de marca y los anteriores en grises, del más claro al más oscuro. */
const PALETA = [
  { bg: 'bg-muted-foreground/50', stroke: 'stroke-muted-foreground/50', fill: 'fill-muted-foreground/50' },
  { bg: 'bg-muted-foreground/70', stroke: 'stroke-muted-foreground/70', fill: 'fill-muted-foreground/70' },
  { bg: 'bg-muted-foreground', stroke: 'stroke-muted-foreground', fill: 'fill-muted-foreground' },
  { bg: 'bg-primary', stroke: 'stroke-primary', fill: 'fill-primary' },
];
/** Color de la serie `i` (0 = la más antigua) cuando hay `n` en total. */
export const colorSerie = (i: number, n: number) => PALETA[PALETA.length - n + i] ?? PALETA[PALETA.length - 1];

export interface Serie { nombre: string; valores: number[] }

/** Curva suave que pasa por todos los puntos. */
function curva(p: [number, number][]): string {
  if (p.length < 2) return p.length ? `M${p[0][0]},${p[0][1]}` : '';
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** Líneas con puntos: una por periodo. Al pasar el cursor por un mes aparece una guía y una tarjeta con el valor de cada periodo. */
export function Lineas({ etiquetas, series, unidad }: { etiquetas: string[]; series: Serie[]; unidad: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640; const H = 240; const m = { l: 34, r: 16, t: 14, b: 28 };
  const max = Math.max(1, ...series.flatMap((s) => s.valores));
  const tope = Math.ceil(max / 4) * 4 || 4;
  const paso = etiquetas.length <= 1 ? W - m.l - m.r : (W - m.l - m.r) / (etiquetas.length - 1);
  const x = (i: number) => m.l + (etiquetas.length <= 1 ? paso / 2 : i * paso);
  const y = (v: number) => m.t + (1 - v / tope) * (H - m.t - m.b);
  const izq = hover !== null ? (x(hover) / W) * 100 : 0;
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Evolución mensual">
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (tope / 4) * k;
          return (
            <g key={k}>
              <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className="stroke-border" strokeDasharray={k ? '3 4' : undefined} />
              <text x={m.l - 8} y={y(v) + 3.5} textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">{v}</text>
            </g>
          );
        })}
        {etiquetas.map((e, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className={cn('text-[11px] capitalize', hover === i ? 'fill-foreground font-semibold' : 'fill-muted-foreground')}>{e}</text>)}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={H - m.b} className="stroke-muted-foreground/40" strokeDasharray="4 4" />}
        {series.map((s, j) => {
          const pts = s.valores.map((v, i) => [x(i), y(v)] as [number, number]);
          return (
            <g key={s.nombre}>
              <path key={s.valores.join()} d={curva(pts)} pathLength={1} fill="none" strokeWidth={2.5} strokeLinecap="round" className={cn('linea-dibuja', colorSerie(j, series.length).stroke)} />
              {pts.map(([px, py], i) => <circle key={`${i}-${s.valores[i]}`} cx={px} cy={py} r={hover === i ? 6 : 4} strokeWidth={2} className={cn('punto-aparece stroke-card transition-[r] duration-150', colorSerie(j, series.length).fill)} />)}
            </g>
          );
        })}
        {etiquetas.map((_, i) => (
          <rect key={i} x={x(i) - paso / 2} y={0} width={paso} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onMouseMove={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <div role="status" className="pointer-events-none absolute top-1 z-10 min-w-36 -translate-x-1/2 animate-in fade-in-0 rounded-xl border bg-popover px-3 py-2 text-xs shadow-s2 duration-150" style={{ left: `${Math.min(Math.max(izq, 14), 86)}%` }}>
          <div className="mb-1 font-semibold capitalize">{etiquetas[hover]}</div>
          {series.map((s, j) => (
            <div key={s.nombre} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden className={cn('size-2 rounded-full', colorSerie(j, series.length).bg)} />{s.nombre}</span>
              <span className="font-semibold tabular-nums">{s.valores[hover]} <span className="font-normal text-muted-foreground">{unidad}</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Columnas verticales agrupadas (una por serie dentro de cada categoría), de color sólido. */
export function Columnas({ categorias, series, unidad, alto = 220 }: { categorias: string[]; series: Serie[]; unidad: string; alto?: number }) {
  const max = Math.max(1, ...series.flatMap((s) => s.valores));
  return (
    <div className="overflow-x-auto pb-1">
      <ul className="flex min-w-max items-end gap-5 border-b px-1 sm:gap-7" style={{ height: alto }} aria-label="Comparación por categoría">
        {categorias.map((c, i) => (
          <li key={c} className="flex h-full w-14 items-end justify-center gap-1 sm:w-16">
            {series.map((s, j) => (
              <Tooltip key={s.nombre}>
                <TooltipTrigger asChild>
                  <div className="flex h-full min-w-2 flex-1 flex-col items-center justify-end gap-1" tabIndex={0}>
                    <span className="text-[10px] font-semibold tabular-nums">{s.valores[i]}</span>
                    <span key={s.valores[i]} className={cn('columna-crece block min-h-0.5 w-full rounded-t-md', colorSerie(j, series.length).bg)} style={{ height: `${(s.valores[i] / max) * 82}%`, animationDelay: `${i * 45 + j * 30}ms` }} />
                  </div>
                </TooltipTrigger>
                <TooltipContent>{c} · {s.nombre}: {s.valores[i]} {unidad}</TooltipContent>
              </Tooltip>
            ))}
          </li>
        ))}
      </ul>
      <ul className="flex min-w-max gap-5 px-1 pt-2 sm:gap-7">
        {categorias.map((c) => <li key={c} className="line-clamp-3 w-14 text-center text-[11px] leading-tight text-muted-foreground sm:w-16" title={c}>{c}</li>)}
      </ul>
    </div>
  );
}

export interface Porcion { etiqueta: string; valor: number; trazo: string; punto: string }

/** Dona de colores planos. Al pasar el cursor por un tramo (o su fila) se resalta y el centro muestra su detalle. */
export function Dona({ porciones, centro, vacio }: { porciones: Porcion[]; centro: string; vacio: string }) {
  const [activa, setActiva] = useState<string | null>(null);
  const total = porciones.reduce((a, p) => a + p.valor, 0);
  if (!total) return <p className="py-10 text-center text-sm text-muted-foreground">{vacio}</p>;
  const R = 15.915;
  let acum = 0;
  const act = porciones.find((p) => p.etiqueta === activa);
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-8" onMouseLeave={() => setActiva(null)}>
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" role="img" aria-label={centro}>
          <circle cx="18" cy="18" r={R} fill="none" strokeWidth="4.5" className="stroke-muted" />
          {porciones.filter((p) => p.valor > 0).map((p, idx) => {
            const largo = (p.valor / total) * 100;
            const dibujo = Math.max(largo - 1, 0.6);
            const el = (
              <circle key={p.etiqueta} cx="18" cy="18" r={R} fill="none" strokeWidth={activa === p.etiqueta ? 5.5 : 4.5} className={cn(p.trazo, 'tramo-barre cursor-pointer transition-[stroke-width,opacity] duration-150', activa && activa !== p.etiqueta && 'opacity-35')} style={{ animationDelay: `${idx * 90}ms` }}
                strokeDasharray={`${dibujo} ${100 - dibujo}`} strokeDashoffset={-acum} onMouseEnter={() => setActiva(p.etiqueta)} />
            );
            acum += largo;
            return el;
          })}
        </svg>
        <div key={act?.etiqueta ?? "total"} className="vista-entra pointer-events-none absolute inset-0 grid place-content-center px-6 text-center">
          {act ? (
            <>
              <div className="text-3xl font-semibold tabular-nums">{act.valor}</div>
              <div className="line-clamp-2 text-[11px] leading-tight text-muted-foreground">{act.etiqueta}</div>
              <div className="text-xs font-medium tabular-nums">{Math.round((act.valor / total) * 100)} %</div>
            </>
          ) : (
            <><div className="text-3xl font-semibold tabular-nums">{total}</div><div className="text-xs text-muted-foreground">{centro}</div></>
          )}
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {porciones.map((p) => (
          <li key={p.etiqueta} onMouseEnter={() => setActiva(p.etiqueta)} className={cn('flex items-center gap-2 rounded-md px-2 py-1 text-sm transition-colors', activa === p.etiqueta && 'bg-muted')}>
            <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', p.punto)} />
            <span className="min-w-0 flex-1 truncate">{p.etiqueta}</span>
            <span className="tabular-nums text-muted-foreground">{p.valor}</span>
            <span className="w-10 text-right font-medium tabular-nums">{Math.round((p.valor / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
