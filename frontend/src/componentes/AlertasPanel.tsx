import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import type { Alerta, NivelAlerta } from '../dominio/tipos';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

// Las alertas nunca dependen solo del color: llevan ícono y un título textual (RNF03).
const CONFIG: Record<NivelAlerta, { variante: 'destructive' | 'warning' | 'info'; titulo: string; icono: JSX.Element }> = {
  roja: { variante: 'destructive', titulo: 'Alerta roja – bloqueante para transporte propio', icono: <AlertCircle className="h-4 w-4" /> },
  amarilla: { variante: 'warning', titulo: 'Alerta amarilla – advertencia', icono: <AlertTriangle className="h-4 w-4" /> },
  azul: { variante: 'info', titulo: 'Información', icono: <Info className="h-4 w-4" /> },
};

const ORDEN: NivelAlerta[] = ['roja', 'amarilla', 'azul'];

export default function AlertasPanel({ alertas, compacto = false }: { alertas: Alerta[]; compacto?: boolean }) {
  if (!alertas.length) return null;
  const ordenadas = [...alertas].sort((a, b) => ORDEN.indexOf(a.nivel) - ORDEN.indexOf(b.nivel));
  return (
    <div className="grid gap-2" role="region" aria-label="Alertas de la solicitud" aria-live="polite">
      {ordenadas.map((a, i) => {
        const c = CONFIG[a.nivel];
        return (
          <Alert key={`${a.codigo}-${i}`} variant={c.variante}>
            {c.icono}
            {!compacto && <AlertTitle>{c.titulo}</AlertTitle>}
            <AlertDescription>{a.mensaje}</AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}
