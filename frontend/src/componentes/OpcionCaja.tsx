import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Opción seleccionable en forma de caja (casilla o radio dentro). Toda la caja es el área de toque (≥ 44 pt)
 * y se resalta con el verde UPC cuando está marcada. El control debe llevar el mismo `id` que `htmlFor`.
 */
export function OpcionCaja({ htmlFor, children, className }: { htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(
        'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 text-sm transition-colors duration-150 hover:bg-accent/60',
        'has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
        className,
      )}
    >
      {children}
    </label>
  );
}
