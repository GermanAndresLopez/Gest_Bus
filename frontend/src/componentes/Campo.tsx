import { cloneElement, createContext, isValidElement, useContext, useId, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

/** Dentro de una ventana de tamaño fijo, cada campo reserva la línea del mensaje para que nada se mueva al validar. */
export const ReservaMensajes = createContext(false);

interface CampoProps {
  label?: string;
  requerido?: boolean;
  /** Mensaje de error (si existe, se muestra en rojo y marca el control como inválido). */
  error?: string;
  ayuda?: string;
  /** Acción pequeña a la derecha de la etiqueta (p. ej. «Agregar docente»). */
  accion?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Etiqueta + control + ayuda/error, con ids enlazados para lectores de pantalla. El control debe aceptar `id`. */
export function Campo({ label, requerido, error, ayuda, accion, className, children }: CampoProps) {
  const id = useId();
  const reservar = useContext(ReservaMensajes);
  const textoId = `${id}-texto`;
  const hijo = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error || ayuda ? textoId : undefined,
    })
    : children;
  return (
    <div className={cn('grid content-start gap-1.5', reservar && 'relative', className)}>
      {label && (
        <div className="flex min-h-5 items-center justify-between gap-3">
          <Label htmlFor={id}>
            {label}
            {requerido && <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>}
          </Label>
          {accion}
        </div>
      )}
      {hijo}
      {(error || ayuda) && (
        // En una ventana de tamaño fijo el mensaje flota en el hueco entre filas: no empuja nada ni deja espacios vacíos.
        <p id={textoId} className={cn(reservar ? 'absolute left-0 top-full mt-1 text-[13px] leading-4' : 'text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>{error ?? ayuda}</p>
      )}
    </div>
  );
}
