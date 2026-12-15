import { Suspense, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { BACKEND_ACTIVO } from '../data';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import BarraInferior from './layout/BarraInferior';
import BarraLateral from './layout/BarraLateral';
import Migas from './layout/Migas';
import BarraSuperior from './layout/BarraSuperior';
import { Cargando } from './Comunes';
import { RaizVentana } from './VentanaEnContenido';

/** Marco de la aplicación: sidebar + cabecera ligera con migas (escritorio) o barra de pestañas inferior (móvil). */
export default function LayoutApp() {
  const { pathname } = useLocation();
  const [raiz, setRaiz] = useState<HTMLElement | null>(null);
  return (
    <SidebarProvider className="bg-muted/30 bg-[radial-gradient(60rem_24rem_at_50%_-8rem,hsl(var(--primary)/0.07),transparent)]">
      <BarraLateral />
      <SidebarInset ref={setRaiz} className="min-w-0 bg-transparent">
        <RaizVentana.Provider value={raiz}>
        <header className="no-imprimir flex min-h-14 shrink-0 items-center gap-2 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] md:px-6">
          <SidebarTrigger className="-ml-1 hidden md:inline-flex" aria-label="Mostrar u ocultar el menú" />
          <Separator orientation="vertical" className="mr-1 hidden h-4 md:block" />
          <Migas />
          <div className="ml-auto flex items-center gap-3">
            {BACKEND_ACTIVO === 'supabase' && <Badge variant="outline" className="hidden lg:inline-flex">Entorno de pruebas</Badge>}
            <BarraSuperior />
          </div>
        </header>
        <main className="flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-6 md:pb-8 pt-4">
          <div className="mx-auto w-full max-w-7xl"><div key={pathname} className="pagina-entra"><Suspense fallback={<Cargando />}><Outlet /></Suspense></div></div>
        </main>
        </RaizVentana.Provider>
      </SidebarInset>
      <BarraInferior />
    </SidebarProvider>
  );
}
