import { SelectorFecha } from './SelectorFecha';

/** Fecha de filtro: píldora compacta con prefijo («Desde», «Hasta»). Se puede escribir o abrir el calendario;
 *  `vistaInicial` (p. ej. el inicio o el fin del periodo elegido) decide en qué mes y año abre. */
export function FiltroFecha({ etiqueta, value, onChange, vistaInicial, className }: { etiqueta: string; value: string; onChange: (v: string) => void; vistaInicial?: string; className?: string }) {
  return <SelectorFecha variante="filtro" etiqueta={etiqueta} value={value} onChange={onChange} vistaInicial={vistaInicial} className={className} />;
}
