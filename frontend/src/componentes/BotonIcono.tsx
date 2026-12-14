import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Nombre de la acción: es el aria-label y el texto del tooltip (todo control de solo ícono lleva texto). */
  etiqueta: string;
  children: ReactNode;
}

/** Botón de solo ícono. El tamaño táctil (44 pt) lo da `size="icon"` (HIG: accessibility › Controls). */
export const BotonIcono = forwardRef<HTMLButtonElement, Props>(({ etiqueta, className, children, ...props }, ref) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <Button ref={ref} type="button" variant="ghost" size="icon" aria-label={etiqueta}
        className={cn(className)} {...props}>
        {children}
      </Button>
    </TooltipTrigger>
    <TooltipContent>{etiqueta}</TooltipContent>
  </Tooltip>
));
BotonIcono.displayName = 'BotonIcono';
