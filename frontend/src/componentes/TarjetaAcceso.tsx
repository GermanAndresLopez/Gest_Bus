import type { ReactNode } from 'react';
import { NOMBRE_UNIVERSIDAD } from '../config';

/** Pantalla de acceso (login, recuperar y restablecer contraseña): formulario a la izquierda y, a la derecha, una imagen
 *  de la universidad con la esquina inferior izquierda curva. En pantallas angostas solo se muestra el formulario. */
export default function TarjetaAcceso({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <div className="flex min-h-dvh flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-12 lg:px-16 xl:px-24">
        <header className="mx-auto w-full max-w-[26rem]">
          <img src="/logo_unicesar.png" alt={NOMBRE_UNIVERSIDAD} className="h-14 w-auto object-contain object-left" />
        </header>
        <main className="flex flex-1 items-center py-10">
          <div className="pagina-entra mx-auto w-full max-w-[26rem]">{children}</div>
        </main>
        <footer className="mx-auto w-full max-w-[26rem] text-xs text-muted-foreground">© {new Date().getFullYear()} {NOMBRE_UNIVERSIDAD}.</footer>
      </div>

      <div className="relative hidden lg:block" aria-hidden>
        <div className="absolute inset-0 overflow-hidden rounded-bl-[10rem] bg-primary">
          <img src="/upc_entrada" alt="" className="imagen-entra size-full object-cover" />
        </div>
      </div>
    </div>
  );
}
