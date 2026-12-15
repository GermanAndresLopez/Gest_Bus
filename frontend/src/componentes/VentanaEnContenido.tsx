import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Zona de contenido de la aplicación (sin la barra lateral) donde se muestran las ventanas. */
export const RaizVentana = createContext<HTMLElement | null>(null);

/**
 * Ventana centrada dentro del área de contenido: oscurece solo esa zona (la barra lateral queda igual y sigue siendo usable).
 * El fondo se fija a la altura de la pantalla aunque la página haga scroll.
 */
export function VentanaEnContenido({ titulo, descripcion, alCerrar, bloqueada, className, children }: {
  titulo: string; descripcion?: string; alCerrar: () => void; bloqueada?: boolean; className?: string; children: ReactNode;
}) {
  const raiz = useContext(RaizVentana);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => { caja.current?.focus({ preventScroll: true }); }, [raiz]);

  // El fondo ocupa exactamente el área de contenido (sin la barra lateral), aunque la barra se abra o se cierre.
  const [marco, setMarco] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    if (!raiz) return;
    const medir = () => { const r = raiz.getBoundingClientRect(); setMarco({ left: r.left, width: r.width }); };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(raiz);
    window.addEventListener('resize', medir);
    return () => { ro.disconnect(); window.removeEventListener('resize', medir); };
  }, [raiz]);
  if (!raiz || !marco) return null;

  return createPortal(
    <div
      style={{ left: marco.left, width: marco.width }}
      className="no-imprimir fixed inset-y-0 z-50 grid place-items-center bg-black/60 p-3 animate-in fade-in duration-200 md:p-6"
    >
      <div
        ref={caja} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1}
        onKeyDown={(e) => {
          // Las listas desplegables se montan fuera de la ventana pero propagan el evento: su Esc solo las cierra a ellas.
          if (e.key === 'Escape' && !bloqueada && !e.defaultPrevented && caja.current?.contains(e.target as Node)) alCerrar();
        }}
        className={cn('relative flex h-full max-h-[46rem] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-background shadow-2xl outline-none focus:outline-none focus-visible:!outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0 animate-in zoom-in-95 duration-200', className)}
      >
        <button
          type="button" onClick={alCerrar} disabled={bloqueada} aria-label="Cerrar"
          className="absolute right-2 top-2 z-10 rounded-full p-3 text-muted-foreground fine:right-3 fine:top-3 fine:p-2 transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <X className="size-4" />
        </button>
        <span className="sr-only">{descripcion}</span>
        {children}
      </div>
    </div>,
    document.body,
  );
}
