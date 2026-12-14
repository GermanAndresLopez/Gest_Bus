import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { Dir } from '../lib/orden';

interface Props {
  id: string;
  col: string;
  dir: Dir;
  onOrden: (id: string) => void;
  children: React.ReactNode;
  /** Columna de fecha: describe el sentido como «próximas primero». */
  fecha?: boolean;
  className?: string;
}

/** Cabecera de tabla clicable. Anuncia el orden con aria-sort y lo muestra con un ícono (no solo color). */
export default function CabeceraOrden({ id, col, dir, onOrden, children, fecha, className }: Props) {
  const activa = col === id;
  const etiqueta = fecha ? (dir === 'asc' ? 'próximas primero' : 'más lejanas primero') : dir === 'asc' ? 'ascendente' : 'descendente';
  const Icono = !activa ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={activa ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onOrden(id)}
        className={cn('-mx-2 inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors fine:hover:bg-accent fine:hover:text-foreground', activa && 'text-foreground', className?.includes('text-right') && 'flex-row-reverse')}
        title={activa ? `Orden: ${etiqueta}. Clic para invertir` : 'Ordenar'}>
        {children}
        <Icono className={cn('size-3.5 shrink-0', activa ? 'opacity-100' : 'opacity-40')} aria-hidden />
        {activa && <span className="sr-only">, orden {etiqueta}</span>}
      </button>
    </TableHead>
  );
}
