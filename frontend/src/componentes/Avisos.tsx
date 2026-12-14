import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { mensajeDeError } from '../data/errores';

interface AvisosCtx {
  exito: (m: string) => void;
  info: (m: string) => void;
  error: (e: unknown) => void;
}

const Ctx = createContext<AvisosCtx | null>(null);

/** Avisos emergentes con Sonner. Los errores duran más para dar tiempo a leerlos. */
export function AvisosProvider({ children }: { children: ReactNode }) {
  const valor = useMemo<AvisosCtx>(() => ({
    exito: (m) => { toast.success(m); },
    info: (m) => { toast.info(m); },
    error: (e) => { toast.error(mensajeDeError(e), { duration: 9000 }); },
  }), []);

  return (
    <Ctx.Provider value={valor}>
      {children}
      <Toaster />
    </Ctx.Provider>
  );
}

export function useAvisos(): AvisosCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAvisos fuera de AvisosProvider');
  return c;
}
