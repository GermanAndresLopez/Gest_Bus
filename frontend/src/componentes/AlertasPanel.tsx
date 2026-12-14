import { AlertCircle, AlertTriangle, Info } from 'lucide-react';
import type { Alerta, NivelAlerta } from '../dominio/tipos';
import { Alert, AlertDescription } from '@/components/ui/alert';

// Las alertas nunca dependen solo del color: llevan ícono y un título textual (RNF03).
const CONFIG: Record<NivelAlerta, { variante: 'destructive' | 'warning' | 'info'; titulo: string; icono: JSX.Element }> = {
  roja: { variante: 'destructive', titulo: 'Bloquea el transporte propio', icono: <AlertCircle className="size-4" /> },
  amarilla: { variante: 'warning', titulo: 'Atención', icono: <AlertTriangle className="size-4" /> },
  azul: { variante: 'info', titulo: 'Para tener en cuenta', icono: <Info className="size-4" /> },
};

const ORDEN: NivelAlerta[] = ['roja', 'amarilla', 'azul'];

export default function AlertasPanel({ alertas, compacto = false }: { alertas: Alerta[]; compacto?: boolean }) {
  if (!alertas.length) return null;
  const ordenadas = [...alertas].sort((a, b) => ORDEN.indexOf(a.nivel) - ORDEN.indexOf(b.nivel));
  return (
    <div className="grid gap-1.5" role="region" aria-label="Alertas de la solicitud" aria-live="polite">
      {ordenadas.map((a, i) => {
        const c = CONFIG[a.nivel];
        return (
          <Alert key={`${a.codigo}-${i}`} variant={c.variante}>
            {c.icono}
            <AlertDescription>{!compacto && <strong className="font-semibold">{c.titulo}: </strong>}{a.mensaje}</AlertDescription>
          </Alert>
        );
      })}
    </div>
  );
}
