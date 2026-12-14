import { Monitor, Moon, RotateCcw, Sun } from 'lucide-react';
import { usePreferencias, type TamanoTexto, type Tema } from '../contexto/Preferencias';
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from './Modal';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const TEMAS: { v: Tema; t: string; i: typeof Sun }[] = [
  { v: 'claro', t: 'Claro', i: Sun },
  { v: 'oscuro', t: 'Oscuro', i: Moon },
  { v: 'sistema', t: 'Sistema', i: Monitor },
];
const TEXTOS: { v: TamanoTexto; t: string; muestra: string }[] = [
  { v: 'normal', t: 'Normal', muestra: 'text-sm' },
  { v: 'grande', t: 'Grande', muestra: 'text-base' },
  { v: 'extra', t: 'Extra grande', muestra: 'text-lg' },
];

function Fila({ id, titulo, descripcion, children }: { id: string; titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">{titulo}</Label>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </div>
      {children}
    </div>
  );
}

/** Panel de Configuración: apariencia y accesibilidad. Se guarda en este dispositivo y se aplica al instante. */
export default function PanelConfiguracion({ abierto, onCambio }: { abierto: boolean; onCambio: (a: boolean) => void }) {
  const { prefs, cambiar, restablecer } = usePreferencias();
  return (
    <Modal open={abierto} onOpenChange={onCambio}>
      <ModalContent className="sm:max-w-md">
        <ModalHeader>
          <ModalTitle>Configuración</ModalTitle>
          <ModalDescription>Se guarda en este dispositivo y se aplica al instante.</ModalDescription>
        </ModalHeader>

        <div className="space-y-5">
          <section aria-labelledby="cfg-tema" className="space-y-2">
            <h3 id="cfg-tema" className="text-sm font-medium">Tema</h3>
            <ToggleGroup type="single" variant="outline" value={prefs.tema} onValueChange={(v) => v && cambiar({ tema: v as Tema })}
              className="grid grid-cols-3 gap-2" aria-label="Tema">
              {TEMAS.map(({ v, t, i: Icono }) => (
                <ToggleGroupItem key={v} value={v} className="h-auto flex-col gap-1.5 py-3 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary">
                  <Icono className="size-5" />
                  <span className="text-sm">{t}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section aria-labelledby="cfg-texto" className="space-y-2">
            <h3 id="cfg-texto" className="text-sm font-medium">Tamaño de texto</h3>
            <ToggleGroup type="single" variant="outline" value={prefs.texto} onValueChange={(v) => v && cambiar({ texto: v as TamanoTexto })}
              className="grid grid-cols-3 gap-2" aria-label="Tamaño de texto">
              {TEXTOS.map(({ v, t, muestra }) => (
                <ToggleGroupItem key={v} value={v} className="h-auto flex-col gap-0.5 py-3 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary">
                  <span className={`${muestra} font-semibold leading-none`}>Aa</span>
                  <span className="text-xs">{t}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </section>

          <section aria-labelledby="cfg-acc" className="divide-y rounded-lg border px-4">
            <h3 id="cfg-acc" className="sr-only">Accesibilidad</h3>
            <Fila id="cfg-mov" titulo="Reducir movimiento" descripcion="Sin animaciones ni transiciones.">
              <Switch id="cfg-mov" checked={prefs.sinMovimiento} onCheckedChange={(v) => cambiar({ sinMovimiento: v })} />
            </Fila>
            <Fila id="cfg-dal" titulo="Daltonismo" descripcion="Estados en azul, ámbar y bermellón en lugar de verde y rojo.">
              <Switch id="cfg-dal" checked={prefs.daltonismo} onCheckedChange={(v) => cambiar({ daltonismo: v })} />
            </Fila>
          </section>

          <Button variant="ghost" size="sm" onClick={restablecer} className="text-muted-foreground"><RotateCcw />Restablecer valores</Button>
        </div>
      </ModalContent>
    </Modal>
  );
}
