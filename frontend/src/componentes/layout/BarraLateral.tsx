import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { RUTA_LOGO } from '../../config';
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import { enlacesDe, GRUPOS, rutaActiva } from './navegacion';

/* Ítem: al pasar el cursor por cualquier parte de la opción el ícono crece y se pinta de verde; la activa conserva ese estado,
   sin fondo oscuro ni borde, solo con una sombra suave. Todo en 300 ms. */
const ITEM = [
  'h-11 fine:h-8 transition-all duration-300 ease-in-out',
  '[&>svg]:transition-all [&>svg]:duration-300 [&>svg]:ease-in-out',
  '[&:hover>svg]:scale-125 [&:hover>svg]:text-primary',
  'data-[active=true]:rounded-xl data-[active=true]:bg-transparent data-[active=true]:font-semibold data-[active=true]:text-primary data-[active=true]:shadow-md data-[active=true]:hover:bg-transparent',
  '[&[data-active=true]>svg]:scale-125 [&[data-active=true]>svg]:text-primary',
].join(' ');

/** Menú lateral oficial de shadcn: colapsable a íconos en escritorio; en móvil es la hoja que abre «Más». */
export default function BarraLateral() {
  const { usuario } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const enlaces = enlacesDe(usuario?.rol);
  const activa = rutaActiva(enlaces, pathname);
  const grupos = GRUPOS.map((g) => ({ g, items: enlaces.filter((e) => e.grupo === g) })).filter((x) => x.items.length > 0);

  return (
    <>
    <Sidebar collapsible="icon" className="overflow-hidden rounded-r-[15px]">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Es la marca, no una opción: no se enfoca, no resalta y no lleva a ningún lado. */}
            <div className="flex h-12 select-none items-center gap-2 overflow-hidden px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
              <img src={RUTA_LOGO} alt="" draggable={false} className="h-8 w-8 shrink-0 object-contain" />
              <div className="grid flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate text-sm font-semibold">UPCGEST</span>
                <span className="truncate text-xs text-muted-foreground">Universidad Popular del Cesar</span>
              </div>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {grupos.map(({ g, items }) => (
          <SidebarGroup key={g}>
            {g !== 'Inicio' && <SidebarGroupLabel>{g}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {items.map((e) => (
                  <SidebarMenuItem key={e.a}>
                    <SidebarMenuButton asChild isActive={activa === e.a} tooltip={e.texto} className={ITEM}>
                      <Link to={e.a} onClick={() => setOpenMobile(false)} aria-current={activa === e.a ? 'page' : undefined}>
                        <e.icono />
                        <span>{e.texto}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
    </>
  );
}
