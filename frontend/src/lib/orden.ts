import { useMemo, useState } from 'react';

/** Marca de tiempo (ms) de una fecha ISO; null si no hay fecha. */
export const ms = (iso?: string | null): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
};

/** Inicio del día de hoy (ms): lo de hoy cuenta como «próximo». */
const inicioHoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * Orden «próximas primero»: las fechas de hoy en adelante, de la más cercana a la más lejana; después las
 * pasadas, de la más reciente a la más antigua. Sin fecha, al final.
 */
export function compararProximas(a: number | null, b: number | null, hoy = inicioHoy()): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const fa = a >= hoy, fb = b >= hoy;
  if (fa !== fb) return fa ? -1 : 1;
  return fa ? a - b : b - a;
}

/** De una lista de fechas toma la «más relevante»: la próxima futura; si todas pasaron, la más reciente. */
export function fechaRelevante(fechas: (string | null | undefined)[]): number | null {
  const hoy = inicioHoy();
  const v = fechas.map(ms).filter((x): x is number => x !== null).sort((a, b) => compararProximas(a, b, hoy));
  return v[0] ?? null;
}

export type Dir = 'asc' | 'desc';
export interface Columna<T> { valor: (fila: T) => string | number | null; fecha?: boolean }
export type Columnas<T> = Record<string, Columna<T>>;

const comparar = <T,>(c: Columna<T>, a: T, b: T): number => {
  const va = c.valor(a), vb = c.valor(b);
  if (c.fecha) return compararProximas(va as number | null, vb as number | null);
  if (va === null && vb === null) return 0;
  if (va === null) return 1;
  if (vb === null) return -1;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  return String(va).localeCompare(String(vb), 'es', { numeric: true, sensitivity: 'base' });
};

/**
 * Orden de tabla con cabeceras clicables. En columnas de fecha «asc» = próximas primero (el valor por defecto);
 * «desc» invierte (más lejanas primero). Las filas sin fecha quedan siempre al final.
 */
export function useOrden<T>(datos: T[], columnas: Columnas<T>, inicial: { col: string; dir?: Dir }) {
  const [col, setCol] = useState(inicial.col);
  const [dir, setDir] = useState<Dir>(inicial.dir ?? 'asc');

  const ordenados = useMemo(() => {
    const c = columnas[col];
    if (!c) return datos;
    const signo = dir === 'asc' ? 1 : -1;
    return [...datos].sort((a, b) => {
      const va = c.valor(a), vb = c.valor(b);
      if (va === null || vb === null) return comparar(c, a, b); // sin valor: siempre al final
      return signo * comparar(c, a, b);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, col, dir]);

  const alternar = (nueva: string) => {
    if (nueva === col) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setCol(nueva); setDir('asc'); }
  };
  return { ordenados, col, dir, alternar };
}
