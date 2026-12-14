import { Toaster as Sonner } from 'sonner';

/** Avisos emergentes (Sonner). Se monta una sola vez, dentro de AvisosProvider. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      richColors
      closeButton
      toastOptions={{ classNames: { toast: 'font-sans', description: 'text-sm' } }}
    />
  );
}
