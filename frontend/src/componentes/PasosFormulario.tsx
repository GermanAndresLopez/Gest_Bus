import { Children, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Check, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DefPaso { titulo: string; icono: LucideIcon; /** Nombre breve para la barra de pasos, si el título no cabe. */ corto?: string }

const SUAVE = 'duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]';

/**
 * Barra de pasos con posiciones fijas: cada paso ocupa siempre la misma columna, con su ícono y su nombre.
 * Al cambiar de paso solo se desliza el resalte y se funden los colores; nada cambia de lugar ni de tamaño.
 */
export function BarraPasos({ pasos, actual, maximo, onIr }: { pasos: DefPaso[]; actual: number; maximo: number; onIr: (i: number) => void }) {
  const n = pasos.length;
  return (
    <nav aria-label="Pasos del formulario" className="rounded-2xl border bg-card p-1.5 shadow-sm">
      <p className="sr-only" aria-live="polite">Paso {actual + 1} de {n}: {pasos[actual].titulo}</p>
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <span
          aria-hidden="true"
          className={cn('pointer-events-none absolute inset-y-0 left-0 rounded-xl bg-primary/10 transition-transform', SUAVE)}
          style={{ width: `${100 / n}%`, transform: `translateX(${actual * 100}%)` }}
        />
        {pasos.map((p, i) => {
          const esActual = i === actual;
          const hecho = i < actual;
          const alcanzable = i <= maximo && !esActual;
          const Icono = p.icono;
          return (
            <li key={p.titulo} className="relative">
              <button
                type="button" disabled={!alcanzable} onClick={() => onIr(i)}
                aria-current={esActual ? 'step' : undefined} aria-label={`Paso ${i + 1} de ${n}: ${p.titulo}`}
                className={cn(
                  'flex w-full min-w-0 items-center justify-center gap-2.5 rounded-xl px-2 py-1.5 outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ring sm:justify-start',
                  alcanzable ? 'hover:bg-accent/60' : 'cursor-default',
                )}
              >
                <span className={cn(
                  'relative grid size-10 shrink-0 place-items-center rounded-full transition-colors', SUAVE,
                  esActual ? 'bg-primary text-primary-foreground' : hecho ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                )}>
                  <Icono className={cn('absolute size-5 transition-opacity', SUAVE, hecho ? 'opacity-0' : 'opacity-100')} aria-hidden="true" />
                  <Check className={cn('absolute size-5 transition-opacity', SUAVE, hecho ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                </span>
                <span className="hidden min-w-0 text-left leading-tight sm:block">
                  <span className={cn('block text-xs font-medium transition-colors', SUAVE, esActual ? 'text-primary' : 'text-muted-foreground')}>Paso {i + 1}</span>
                  <span className={cn('block truncate text-sm font-semibold transition-colors', SUAVE, esActual ? 'text-foreground' : 'text-muted-foreground')}>{p.corto ?? p.titulo}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-1.5 text-center text-sm font-medium sm:hidden" aria-hidden="true">Paso {actual + 1}/{n} · {pasos[actual].titulo}</p>
    </nav>
  );
}

/** Contenido de un paso: una línea que lo introduce (el nombre ya está en la barra de pasos) y debajo los grupos de campos. */
export function Paso({ titulo, descripcion, direccion = 1, children }: { titulo: string; descripcion?: string; direccion?: 1 | -1; children: ReactNode }) {
  // El paso entra desde donde se avanza y sus bloques aparecen uno tras otro (escalonado), no todos de golpe.
  return (
    <section aria-label={titulo} className={cn('grid gap-4 animate-in duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]', direccion === 1 ? 'slide-in-from-right-6' : 'slide-in-from-left-6')}>
      {descripcion && <p className="text-base text-muted-foreground">{descripcion}</p>}
      {Children.toArray(children).map((hijo, i) => <Aparece key={i} retraso={i * 120}>{hijo}</Aparece>)}
    </section>
  );
}

/** Aparece con desvanecido y un pequeño ascenso, tras `retraso` ms. */
export function Aparece({ retraso = 0, className, children }: { retraso?: number; className?: string; children: ReactNode }) {
  return (
    <div className={cn('animate-in fade-in slide-in-from-bottom-3 duration-700 ease-[cubic-bezier(0.4,0,0.2,1)]', className)} style={{ animationDelay: `${retraso}ms`, animationFillMode: 'backwards' }}>
      {children}
    </div>
  );
}

/** Bloque dentro de un paso: título pequeño con ícono, una línea que explica y los campos. */
export function Grupo({ titulo, descripcion, icono: Icono, accion, children }: { titulo: string; descripcion?: string; icono: LucideIcon; accion?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid content-start gap-4 rounded-2xl bg-muted/40 p-4">
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-primary shadow-sm"><Icono className="size-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-semibold leading-tight tracking-tight">{titulo}</h3>
          {descripcion && <p className="mt-0.5 text-sm text-muted-foreground">{descripcion}</p>}
        </div>
        {accion}
      </div>
      {children}
    </div>
  );
}

/** Lista ordenada «etiqueta · valor» del resumen: filas separadas por una línea, la etiqueta siempre en la misma columna. */
export function Filas({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="divide-y divide-border/70 overflow-hidden rounded-xl bg-background">
      {filas.map(([k, val]) => (
        <div key={k + val} className="grid gap-x-4 px-3.5 py-1.5 sm:grid-cols-[5.5rem_1fr]">
          <dt className="text-sm text-muted-foreground sm:pt-px">{k}</dt>
          <dd className={cn('min-w-0 break-words text-[15px] font-medium leading-snug', k === 'Objetivo' && 'line-clamp-2')} title={k === 'Objetivo' ? val : undefined}>{val}</dd>
        </div>
      ))}
    </dl>
  );
}
export const EditarPaso = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><Pencil className="size-3.5" aria-hidden />Editar</button>
);
