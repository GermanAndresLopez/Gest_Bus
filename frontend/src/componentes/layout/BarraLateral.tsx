import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronsUpDown, KeyRound, LogOut, Settings } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { ETIQUETA_ROL } from '../../dominio/utilidades';
import { RUTA_LOGO } from '../../config';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import PanelConfiguracion from '../PanelConfiguracion';
import { TONOS } from '../../lib/acentos';
import { enlacesDe, GRUPOS, rutaActiva, TONO_GRUPO } from './navegacion';

const iniciales = (nombre?: string) => (nombre ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');

/** Menú lateral oficial de shadcn: colapsable a íconos en escritorio; en móvil es la hoja que abre «Más». */
export default function BarraLateral() {
  const { usuario, cerrarSesion } = useAuth();
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const [config, setConfig] = useState(false);
  const enlaces = enlacesDe(usuario?.rol);
  const activa = rutaActiva(enlaces, pathname);
  const grupos = GRUPOS.map((g) => ({ g, items: enlaces.filter((e) => e.grupo === g) })).filter((x) => x.items.length > 0);

  return (
    <>
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Inicio" className="h-12">
              <Link to="/" onClick={() => setOpenMobile(false)}>
                <img src={RUTA_LOGO} alt="" className="h-8 w-8 shrink-0 object-contain" />
                <div className="grid flex-1 text-left leading-tight">
                  <span className="truncate text-sm font-semibold">UPC</span>
                  <span className="truncate text-xs text-muted-foreground">Vicerrectoría Académica</span>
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
                        <e.icono className={TONOS[TONO_GRUPO[e.grupo]].texto} />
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

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" className="h-12 data-[state=open]:bg-sidebar-accent" aria-label="Cuenta de usuario">
                  <Avatar className="h-8 w-8 rounded-lg">
                    <AvatarFallback className="rounded-lg bg-primary text-xs font-medium text-primary-foreground">{iniciales(usuario?.nombre)}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left leading-tight">
                    <span className="truncate text-sm font-medium">{usuario?.nombre}</span>
                    <span className="truncate text-xs text-muted-foreground">{usuario && ETIQUETA_ROL[usuario.rol]}</span>
                  </div>
                  <ChevronsUpDown className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" className="min-w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="text-sm font-medium">{usuario?.nombre}</div>
                  <div className="text-xs text-muted-foreground">{usuario?.correo}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setConfig(true)}><Settings />Configuración</DropdownMenuItem>
                <DropdownMenuItem asChild><Link to="/cuenta" onClick={() => setOpenMobile(false)}><KeyRound />Cambiar contraseña</Link></DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void cerrarSesion()}><LogOut />Cerrar sesión</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
    <PanelConfiguracion abierto={config} onCambio={setConfig} />
    </>
  );
}
