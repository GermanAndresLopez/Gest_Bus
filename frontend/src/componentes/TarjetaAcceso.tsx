import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

/** Fondo verde institucional con una tarjeta centrada (login, recuperar y restablecer contraseña). */
export default function TarjetaAcceso({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <Card className="w-full max-w-[420px] shadow-sm"><CardContent className="p-6 sm:p-8">{children}</CardContent></Card>
    </div>
  );
}
