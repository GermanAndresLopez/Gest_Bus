import { createContext, useContext, type ComponentProps } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';

/**
 * Ventana para formularios: diálogo centrado en escritorio y hoja inferior (Drawer) en móvil, como en iOS.
 * Las confirmaciones destructivas siguen siendo diálogo centrado (`DialogoConfirmar`): Apple las presenta como alerta.
 */
const MovilCtx = createContext(false);

export function Modal({ open, onOpenChange, children }: { open: boolean; onOpenChange: (abierto: boolean) => void; children: React.ReactNode }) {
  const movil = useIsMobile();
  return (
    <MovilCtx.Provider value={movil}>
      {movil ? <Drawer open={open} onOpenChange={onOpenChange}>{children}</Drawer> : <Dialog open={open} onOpenChange={onOpenChange}>{children}</Dialog>}
    </MovilCtx.Provider>
  );
}

export function ModalContent({ className, children }: { className?: string; children: React.ReactNode }) {
  const movil = useContext(MovilCtx);
  if (!movil) return <DialogContent className={cn('max-h-[90vh] overflow-y-auto', className)}>{children}</DialogContent>;
  return (
    <DrawerContent className="max-h-[92dvh]">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
    </DrawerContent>
  );
}

export const ModalHeader = (p: ComponentProps<'div'>) => (useContext(MovilCtx) ? <DrawerHeader className="p-0 text-left" {...p} /> : <DialogHeader {...p} />);
export const ModalFooter = (p: ComponentProps<'div'>) => (useContext(MovilCtx) ? <DrawerFooter className="p-0" {...p} /> : <DialogFooter {...p} />);
export const ModalTitle = (p: ComponentProps<typeof DialogTitle>) => (useContext(MovilCtx) ? <DrawerTitle {...(p as ComponentProps<typeof DrawerTitle>)} /> : <DialogTitle {...p} />);
export const ModalDescription = (p: ComponentProps<typeof DialogDescription>) => (useContext(MovilCtx) ? <DrawerDescription {...(p as ComponentProps<typeof DrawerDescription>)} /> : <DialogDescription {...p} />);
