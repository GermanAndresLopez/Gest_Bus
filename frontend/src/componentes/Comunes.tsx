import { useState, type ReactNode } from 'react';
import type { EstadoSolicitud } from '../dominio/tipos';
import { COLOR_ESTADO, ETIQUETA_ESTADO } from '../dominio/utilidades';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLocation } from 'react-router-dom';
import { TONOS, type Tono } from '../lib/acentos';
import { ENLACES, rutaActiva, TONO_GRUPO } from './layout/navegacion';
import { Skeleton } from '@/components/ui/skeleton';
import { TableCell, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const CHIP_ESTADO = {
  default: { caja: 'border-border bg-muted/60', punto: 'bg-muted-foreground' },
  success: { caja: 'border-success/30 bg-success/10', punto: 'bg-success' },
  error: { caja: 'border-destructive/30 bg-destructive/10', punto: 'bg-destructive' },
  warning: { caja: 'border-warning/35 bg-warning/10', punto: 'bg-warning' },
  info: { caja: 'border-info/30 bg-info/10', punto: 'bg-info' },
} as const;

/** Estado con punto de color + texto (nunca solo color): el color orienta, el texto informa. */
export function EstadoChip({ estado }: { estado: EstadoSolicitud; size?: 'small' | 'medium' }) {
  const c = CHIP_ESTADO[COLOR_ESTADO[estado]];
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium text-foreground', c.caja)}>
      <span aria-hidden className={cn('size-2 rounded-full', c.punto)} />
      {ETIQUETA_ESTADO[estado]}
    </span>
  );
}

/**
 * Carga de página: esqueleto con la forma del contenido (algo aparece de inmediato; HIG: loading).
 * «panel» = tarjetas de cifras + dos listas; «lista» = filtros + tabla. Ocupa la misma altura que la vista real para no dar saltos.
 */
export function Cargando({ etiqueta = 'Cargando', className, tipo = 'lista' }: { etiqueta?: string; className?: string; tipo?: 'lista' | 'panel' }) {
  return (
    <div role="status" aria-busy="true" aria-label={etiqueta} className={cn('grid gap-5', className)}>
      <div className="grid gap-2"><Skeleton className="h-8 w-56" /><Skeleton className="h-4 w-80 max-w-full" /></div>
      {tipo === 'panel' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[7.25rem] rounded-xl" />)}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="rounded-xl border bg-card p-5">
                <Skeleton className="mb-4 h-5 w-40" />
                {[0, 1, 2, 3].map((j) => <div key={j} className="flex items-center gap-3 py-3"><Skeleton className="size-2.5 rounded-full" /><div className="grid flex-1 gap-2"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-2/5" /></div></div>)}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex gap-3 rounded-xl border bg-card p-4"><Skeleton className="h-9 w-40" /><Skeleton className="h-9 w-40" /><Skeleton className="hidden h-9 w-40 sm:block" /></div>
          <div className="rounded-xl border bg-card">
            <div className="border-b p-4"><Skeleton className="h-4 w-1/3" /></div>
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="flex items-center gap-4 border-b p-4 last:border-0"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-6 w-20 rounded-full" /></div>)}
          </div>
        </>
      )}
      <span className="sr-only">{etiqueta}…</span>
    </div>
  );
}

/** Filas de esqueleto para una tabla mientras carga. */
export function FilasCargando({ columnas, filas = 4 }: { columnas: number; filas?: number }) {
  return (
    <>
      {Array.from({ length: filas }, (_, i) => (
        <TableRow key={i} className="hover:bg-transparent" aria-hidden="true">
          {Array.from({ length: columnas }, (_, j) => <TableCell key={j}><Skeleton className="h-4 w-full max-w-[10rem]" /></TableCell>)}
        </TableRow>
      ))}
    </>
  );
}

export function EncabezadoPagina({ titulo, subtitulo, acciones }: { titulo: string; subtitulo?: string; acciones?: ReactNode }) {
  // Ficha de color de la sección actual (la misma del menú): orienta de un vistazo dónde se está.
  const { pathname } = useLocation();
  const enlace = ENLACES.find((e) => e.a === rutaActiva(ENLACES, pathname));
  const Icono = enlace?.icono;
  const tono = enlace ? TONOS[TONO_GRUPO[enlace.grupo]] : null;
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex items-start gap-3">
        {Icono && tono && <span aria-hidden className={cn('mt-0.5 hidden size-11 shrink-0 place-items-center rounded-xl sm:grid', tono.chip)}><Icono className="size-5" /></span>}
        <div className="grid gap-1">
        <h1 className="text-balance text-2xl font-semibold leading-[1.1] tracking-tight md:text-[2rem]">{titulo}</h1>
        {subtitulo && <p className="max-w-3xl text-sm text-muted-foreground">{subtitulo}</p>}
        </div>
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

interface DialogoProps {
  abierto: boolean;
  titulo: string;
  mensaje?: string;
  /** Si es true pide un comentario (obligatorio por defecto: rechazar, devolver). */
  pideComentario?: boolean;
  etiquetaComentario?: string;
  comentarioObligatorio?: boolean;
  textoConfirmar?: string;
  /** Texto del botón que cierra sin confirmar (por defecto «Cancelar»). */
  textoCancelar?: string;
  colorConfirmar?: 'primary' | 'error' | 'warning';
  ocupado?: boolean;
  onCancelar: () => void;
  onConfirmar: (comentario: string) => void;
}

const VARIANTE_CONFIRMAR = { primary: 'default', error: 'destructive', warning: 'warning' } as const;

export function DialogoConfirmar({
  abierto, titulo, mensaje, pideComentario, etiquetaComentario = 'Comentario', comentarioObligatorio = true,
  textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', colorConfirmar = 'primary', ocupado, onCancelar, onConfirmar,
}: DialogoProps) {
  const [comentario, setComentario] = useState('');
  const invalido = !!pideComentario && comentarioObligatorio && !comentario.trim();
  return (
    <Dialog open={abierto} onOpenChange={(a) => { if (!a && !ocupado) onCancelar(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {mensaje ? <DialogDescription>{mensaje}</DialogDescription> : <DialogDescription className="sr-only">{titulo}</DialogDescription>}
        </DialogHeader>
        {pideComentario && (
          <div className="grid gap-1.5">
            <Label htmlFor="comentario-dialogo">{etiquetaComentario}{comentarioObligatorio ? ' (obligatorio)' : ''}</Label>
            <Textarea id="comentario-dialogo" autoFocus rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onCancelar} disabled={ocupado}>{textoCancelar}</Button>
          <Button
            variant={VARIANTE_CONFIRMAR[colorConfirmar]} disabled={invalido || ocupado}
            onClick={() => { onConfirmar(comentario.trim()); setComentario(''); }}
          >
            {textoConfirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Par etiqueta/valor para vistas de detalle. */
export function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="mb-4 grid gap-1">
      <div className="text-xs font-medium text-muted-foreground">{etiqueta}</div>
      <div className="text-sm leading-relaxed">{children || '—'}</div>
    </div>
  );
}

/** Sección de una página: tarjeta con título, descripción opcional y acciones a la derecha. */
export function Seccion({ titulo, descripcion, acciones, children, className, contenidoClassName, tono }: {
  tono?: Tono; titulo?: string; descripcion?: string; acciones?: ReactNode; children: ReactNode; className?: string; contenidoClassName?: string;
}) {
  return (
    <Card className={className}>
      {(titulo || acciones) && (
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0 pb-4">
          <div className="grid gap-1">
            {titulo && <CardTitle className="flex items-center gap-2 text-base">{titulo}</CardTitle>}
            {descripcion && <CardDescription>{descripcion}</CardDescription>}
          </div>
          {acciones && <div className="flex shrink-0 items-center gap-2">{acciones}</div>}
        </CardHeader>
      )}
      <CardContent className={cn(titulo || acciones ? 'pt-0' : '', contenidoClassName)}>{children}</CardContent>
    </Card>
  );
}
