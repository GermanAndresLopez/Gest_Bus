import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { BACKEND_ACTIVO } from '../data';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import BarraInferior from './layout/BarraInferior';
import BarraLateral from './layout/BarraLateral';
import Migas from './layout/Migas';
import Campanita from './Campanita';
import { Cargando } from './Comunes';

/** Marco de la aplicación: sidebar + cabecera ligera con migas (escritorio) o barra de pestañas inferior (móvil). */
export default function LayoutApp() {
  return (
    <SidebarProvider>
      <BarraLateral />
      <SidebarInset className="min-w-0 bg-muted/30 bg-[radial-gradient(60rem_24rem_at_50%_-8rem,hsl(var(--primary)/0.07),transparent)]">
        <header className="no-imprimir sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] shrink-0 items-center gap-2 border-b border-border/60 px-4 pt-[env(safe-area-inset-top)] material">
          <SidebarTrigger className="-ml-1 hidden md:inline-flex" aria-label="Mostrar u ocultar el menú" />
          <Separator orientation="vertical" className="mr-1 hidden h-4 md:block" />
          <Migas />
          <div className="ml-auto flex items-center gap-2">
            {BACKEND_ACTIVO === 'supabase' && <Badge variant="outline" className="hidden lg:inline-flex">Entorno de pruebas</Badge>}
            <Campanita />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-6 md:pb-8">
          <div className="mx-auto w-full max-w-7xl"><Suspense fallback={<Cargando />}><Outlet /></Suspense></div>
        </main>
      </SidebarInset>
      <BarraInferior />
    </SidebarProvider>
  );
}
