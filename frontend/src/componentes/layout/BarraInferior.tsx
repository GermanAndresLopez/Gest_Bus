import { Link, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { cn } from '@/lib/utils';
import { useSidebar } from '@/components/ui/sidebar';
import { BARRA_MOVIL, enlacesDe, rutaActiva } from './navegacion';

const ITEM = 'flex min-h-[3.25rem] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:bg-accent [&_svg]:transition-transform [&_svg]:duration-300 [&_svg]:ease-[var(--spring)] active:[&_svg]:scale-90';

/** Barra de pestañas inferior (solo móvil): cuatro destinos según el rol y «Más», que abre el menú completo. */
export default function BarraInferior() {
  const { usuario } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const enlaces = enlacesDe(usuario?.rol);
  const activa = rutaActiva(enlaces, pathname);
  const items = usuario ? BARRA_MOVIL[usuario.rol].map((a) => enlaces.find((e) => e.a === a)).filter((e) => !!e) : [];

  return (
    <nav aria-label="Navegación principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 pb-[env(safe-area-inset-bottom)] material md:hidden no-imprimir">
      <ul className="grid grid-cols-5">
        {items.map((e) => (
          <li key={e!.a}>
            <Link to={e!.a} aria-current={activa === e!.a ? 'page' : undefined} className={cn(ITEM, activa === e!.a ? 'text-primary' : 'text-muted-foreground')}>
              {(() => { const I = e!.icono; return <I className={cn('h-5 w-5', activa === e!.a && '[&_*]:stroke-[2.4]')} aria-hidden="true" />; })()}
              {e!.corto ?? e!.texto}
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => setOpenMobile(true)} className={cn(ITEM, 'text-muted-foreground')}>
            <Menu className="h-5 w-5" aria-hidden="true" />
            Más
          </button>
        </li>
      </ul>
    </nav>
  );
}
