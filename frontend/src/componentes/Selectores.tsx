import { useContext, type ReactNode } from 'react';
import { ReservaMensajes } from './Campo';
import { useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, X } from 'lucide-react';
import { normalizar } from '../dominio/utilidades';
import { CAMPO } from '../lib/campo';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Campo } from './Campo';

export interface Opcion { id: string; etiqueta: string; crear?: boolean }

interface Base {
  label: string;
  opciones: Opcion[];
  error?: boolean;
  ayuda?: string;
  requerido?: boolean;
  deshabilitado?: boolean;
  cargando?: boolean;
  accion?: ReactNode;
}

interface CreacionProps extends Base {
  /** Crea (o encuentra) el elemento y devuelve su opción; si ya existía debe devolver el existente. */
  onCrear: (nombre: string) => Promise<Opcion>;
}

interface ComboProps {
  id?: string;
  multiple: boolean;
  opciones: Opcion[];
  valor: string[];
  alCambiar: (ids: string[]) => void;
  onCrear?: (nombre: string) => Promise<Opcion>;
  deshabilitado?: boolean;
  cargando?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/**
 * Combobox de shadcn (Popover + Command). Busca sin distinguir tildes ni mayúsculas y, si se pasa `onCrear`,
 * ofrece «Crear "texto"» cuando no existe una opción igual. En modo múltiple deja el listado abierto.
 */
function Combo({ id, multiple, opciones, valor, alCambiar, onCrear, deshabilitado, cargando, ...aria }: ComboProps) {
  const enVentana = useContext(ReservaMensajes); // en una ventana de tamaño fijo las elegidas se ven dentro del selector, sin fila de etiquetas
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);

  const n = normalizar(busqueda);
  // Se normaliza cada nombre una sola vez (no en cada tecla) y se muestran a lo sumo 50: con miles de docentes la lista seguía lenta.
  const indice = useMemo(() => opciones.map((o) => ({ o, n: normalizar(o.etiqueta) })), [opciones]);
  const { filtradas, total, exacta } = useMemo(() => {
    const coinciden = n ? indice.filter((x) => x.n.includes(n)) : indice;
    return { filtradas: coinciden.slice(0, 50).map((x) => x.o), total: coinciden.length, exacta: n !== '' && indice.some((x) => x.n === n) };
  }, [indice, n]);
  const puedeCrear = !!onCrear && busqueda.trim() !== '' && !exacta;
  const seleccionadas = useMemo(() => opciones.filter((o) => valor.includes(o.id)), [opciones, valor]);

  const elegir = (id: string) => {
    if (multiple) alCambiar(valor.includes(id) ? valor.filter((x) => x !== id) : [...valor, id]);
    else { alCambiar(valor[0] === id ? [] : [id]); setAbierto(false); }
  };

  const crear = async () => {
    if (!onCrear) return;
    setCreando(true);
    try {
      const nueva = await onCrear(busqueda.trim());
      alCambiar(multiple ? [...new Set([...valor, nueva.id])] : [nueva.id]);
      setBusqueda('');
      if (!multiple) setAbierto(false);
    } catch { /* quien llama ya mostró el error */ } finally { setCreando(false); }
  };

  const textoBoton = multiple
    ? (seleccionadas.length ? (enVentana ? seleccionadas.map((o) => o.etiqueta).join(', ') : `${seleccionadas.length} seleccionada${seleccionadas.length === 1 ? '' : 's'}`) : 'Seleccione…')
    : (seleccionadas[0]?.etiqueta ?? 'Seleccione…');

  return (
    <div className="grid content-start gap-1.5">
      <Popover open={abierto} onOpenChange={(a) => { setAbierto(a); if (!a) setBusqueda(''); }}>
        <PopoverTrigger asChild>
          <button
            id={id} type="button" role="combobox" aria-expanded={abierto} disabled={deshabilitado || creando}
            className={cn(CAMPO, !seleccionadas.length && 'text-muted-foreground', aria['aria-invalid'] && 'border-destructive')}
            {...aria}
          >
            <span className="truncate">{textoBoton}</span>
            {cargando || creando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin opacity-60" /> : <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[240px] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder={onCrear ? 'Buscar o escribir para crear…' : 'Buscar…'} value={busqueda} onValueChange={setBusqueda} />
            <CommandList>
              {!filtradas.length && !puedeCrear && <CommandEmpty>Sin resultados</CommandEmpty>}
              <CommandGroup>
                {filtradas.map((o) => (
                  <CommandItem key={o.id} value={o.id} onSelect={() => elegir(o.id)}>
                    <Check className={cn('h-4 w-4', valor.includes(o.id) ? 'opacity-100' : 'opacity-0')} />
                    {o.etiqueta}
                  </CommandItem>
                ))}
                {puedeCrear && (
                  <CommandItem value="__crear__" onSelect={() => void crear()} className="text-primary">
                    <Plus className="h-4 w-4" />Crear «{busqueda.trim()}»
                  </CommandItem>
                )}
              </CommandGroup>
              {total > filtradas.length && <p className="px-3 py-2 text-xs text-muted-foreground">Mostrando {filtradas.length} de {total}: escriba para acotar.</p>}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {multiple && !enVentana && seleccionadas.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Elementos seleccionados">
          {seleccionadas.map((o) => (
            <li key={o.id}>
              <Badge variant="outline" className="gap-1 bg-card pr-1 font-normal">
                {o.etiqueta}
                <button
                  type="button" aria-label={`Quitar ${o.etiqueta}`} disabled={deshabilitado}
                  className="rounded-full p-0.5 transition-colors hover:bg-muted"
                  onClick={() => alCambiar(valor.filter((x) => x !== o.id))}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const textos = (b: Base) => ({ error: b.error ? b.ayuda : undefined, ayuda: b.error ? undefined : b.ayuda });

/** Selección múltiple simple (programas, ciudades). */
export function SelectorMultiple(p: Base & { valor: string[]; onChange: (ids: string[]) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} accion={p.accion} {...textos(p)}>
      <Combo multiple opciones={p.opciones} valor={p.valor} alCambiar={p.onChange} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

/** Selección múltiple con opción «Crear "texto"» si no existe (sin distinguir mayúsculas ni tildes). */
export function SelectorMultipleCrear(p: CreacionProps & { valor: string[]; onChange: (ids: string[]) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} accion={p.accion} {...textos(p)}>
      <Combo multiple opciones={p.opciones} valor={p.valor} alCambiar={p.onChange} onCrear={p.onCrear} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

/** Selección única con opción «Crear "texto"». */
export function SelectorUnicoCrear(p: CreacionProps & { valor: string; onChange: (id: string) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} accion={p.accion} {...textos(p)}>
      <Combo multiple={false} opciones={p.opciones} valor={p.valor ? [p.valor] : []} alCambiar={(ids) => p.onChange(ids[0] ?? '')}
        onCrear={p.onCrear} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

export function SelectorUnico(p: Base & { valor: string; onChange: (id: string) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} accion={p.accion} {...textos(p)}>
      <Combo multiple={false} opciones={p.opciones} valor={p.valor ? [p.valor] : []} alCambiar={(ids) => p.onChange(ids[0] ?? '')}
        deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}
