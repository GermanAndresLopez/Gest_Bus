import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

interface CampoProps {
  label?: string;
  requerido?: boolean;
  /** Mensaje de error (si existe, se muestra en rojo y marca el control como inválido). */
  error?: string;
  ayuda?: string;
  className?: string;
  children: ReactNode;
}

/** Etiqueta + control + ayuda/error, con ids enlazados para lectores de pantalla. El control debe aceptar `id`. */
export function Campo({ label, requerido, error, ayuda, className, children }: CampoProps) {
  const id = useId();
  const textoId = `${id}-texto`;
  const hijo = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error || ayuda ? textoId : undefined,
    })
    : children;
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      {label && (
        <Label htmlFor={id}>
          {label}
          {requerido && <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>}
        </Label>
      )}
      {hijo}
      {(error || ayuda) && (
        <p id={textoId} className={cn('text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>{error ?? ayuda}</p>
      )}
    </div>
  );
}
