import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

/** Lista agrupada para pantallas estrechas (reemplaza a la tabla bajo `md`). Cada fila es un enlace de 44 pt o más. */
export function ListaMovil({ children }: { children: ReactNode }) {
  return <ul className="divide-y md:hidden">{children}</ul>;
}

export function ItemMovil({ a, titulo, detalle, pie }: { a: string; titulo: string; detalle?: (string | undefined)[]; pie?: ReactNode }) {
  return (
    <li>
      <Link to={a} className="group flex min-h-11 items-center gap-3 px-4 py-3 transition-[background-color,transform] duration-150 ease-out fine:hover:bg-accent/60 active:scale-[0.985] active:bg-accent">
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-sm font-medium">{titulo}</div>
          {detalle?.filter(Boolean).map((d, i) => <div key={i} className="text-sm text-muted-foreground">{d}</div>)}
          {pie && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{pie}</div>}
        </div>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-active:translate-x-0.5 fine:group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
}

/** Mensaje de lista vacía o cargando, solo visible en la vista móvil. */
export const MensajeMovil = ({ children }: { children: ReactNode }) => (
  <p className="p-6 text-center text-sm text-muted-foreground md:hidden">{children}</p>
);
