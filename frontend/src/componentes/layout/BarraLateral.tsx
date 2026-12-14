import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { RUTA_LOGO } from '../../config';
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import { enlacesDe, GRUPOS, rutaActiva } from './navegacion';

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
            <SidebarMenuButton size="lg" asChild tooltip="Inicio" className="h-12">
              <Link to="/" onClick={() => setOpenMobile(false)}>
                <img src={RUTA_LOGO} alt="" className="h-8 w-8 shrink-0 object-contain" />
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold">UPCGEST</span>
                  <span className="truncate text-xs text-muted-foreground">Universidad Popular del Cesar</span>
                </div>
              </Link>
            </SidebarMenuButton>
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
                    <SidebarMenuButton asChild isActive={activa === e.a} tooltip={e.texto} className="h-11 fine:h-8 relative data-[active=true]:font-semibold data-[active=true]:text-primary data-[active=true]:before:absolute data-[active=true]:before:-left-2 data-[active=true]:before:top-2 data-[active=true]:before:bottom-2 data-[active=true]:before:w-[3px] data-[active=true]:before:rounded-full data-[active=true]:before:bg-primary">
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
