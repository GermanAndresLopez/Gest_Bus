import { Link } from 'react-router-dom';
import { LogOut, Moon, Settings, Sun } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { esOscuro, usePreferencias } from '../../contexto/Preferencias';
import { ETIQUETA_ROL } from '../../dominio/utilidades';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import Campanita from '../Campanita';

export const iniciales = (nombre?: string) => (nombre ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');

/** Cápsula de acciones de la esquina superior derecha: notificaciones, modo claro/oscuro y cuenta. */
export default function BarraSuperior() {
  const { usuario, cerrarSesion } = useAuth();
  const { prefs, cambiar } = usePreferencias();
  const oscuro = esOscuro(prefs.tema);
  return (
    <div className="flex items-center gap-0.5 rounded-full bg-card p-1.5 shadow-s1">
      <Campanita />
      <Button variant="ghost" size="icon" aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onClick={() => cambiar({ tema: oscuro ? 'claro' : 'oscuro' })}>
        {oscuro ? <Sun key="sol" className="icono-gira !size-5" /> : <Moon key="luna" className="icono-gira !size-5" />}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Cuenta de usuario" className="ml-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">{iniciales(usuario?.nombre)}</AvatarFallback>
            </Avatar>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <DropdownMenuLabel className="font-normal">
            <div className="text-sm font-medium">{usuario?.nombre}</div>
            <div className="text-xs text-muted-foreground">{usuario && ETIQUETA_ROL[usuario.rol]}</div>
            <div className="text-xs text-muted-foreground">{usuario?.correo}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link to="/configuracion"><Settings />Configuración</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void cerrarSesion()}><LogOut />Cerrar sesión</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
