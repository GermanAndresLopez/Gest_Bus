import { useState } from 'react';
import { Check, ChevronsUpDown, Loader2, Plus, X } from 'lucide-react';
import { normalizar } from '../dominio/utilidades';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);

  const n = normalizar(busqueda);
  const filtradas = opciones.filter((o) => normalizar(o.etiqueta).includes(n));
  const puedeCrear = !!onCrear && busqueda.trim() !== '' && !opciones.some((o) => normalizar(o.etiqueta) === n);
  const seleccionadas = opciones.filter((o) => valor.includes(o.id));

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
    ? (seleccionadas.length ? `${seleccionadas.length} seleccionada${seleccionadas.length === 1 ? '' : 's'}` : 'Seleccione…')
    : (seleccionadas[0]?.etiqueta ?? 'Seleccione…');

  return (
    <div className="grid gap-1.5">
      <Popover open={abierto} onOpenChange={(a) => { setAbierto(a); if (!a) setBusqueda(''); }}>
        <PopoverTrigger asChild>
          <Button
            id={id} type="button" variant="outline" role="combobox" aria-expanded={abierto} disabled={deshabilitado || creando}
            className={cn('w-full justify-between font-normal active:scale-100', !seleccionadas.length && 'text-muted-foreground', aria['aria-invalid'] && 'border-destructive')}
            {...aria}
          >
            <span className="truncate">{textoBoton}</span>
            {cargando || creando ? <Loader2 className="animate-spin opacity-60" /> : <ChevronsUpDown className="opacity-50" />}
          </Button>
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
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {multiple && seleccionadas.length > 0 && (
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
    <Campo label={p.label} requerido={p.requerido} {...textos(p)}>
      <Combo multiple opciones={p.opciones} valor={p.valor} alCambiar={p.onChange} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

/** Selección múltiple con opción «Crear "texto"» si no existe (sin distinguir mayúsculas ni tildes). */
export function SelectorMultipleCrear(p: CreacionProps & { valor: string[]; onChange: (ids: string[]) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} {...textos(p)}>
      <Combo multiple opciones={p.opciones} valor={p.valor} alCambiar={p.onChange} onCrear={p.onCrear} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

/** Selección única con opción «Crear "texto"». */
export function SelectorUnicoCrear(p: CreacionProps & { valor: string; onChange: (id: string) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} {...textos(p)}>
      <Combo multiple={false} opciones={p.opciones} valor={p.valor ? [p.valor] : []} alCambiar={(ids) => p.onChange(ids[0] ?? '')}
        onCrear={p.onCrear} deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}

export function SelectorUnico(p: Base & { valor: string; onChange: (id: string) => void }) {
  return (
    <Campo label={p.label} requerido={p.requerido} {...textos(p)}>
      <Combo multiple={false} opciones={p.opciones} valor={p.valor ? [p.valor] : []} alCambiar={(ids) => p.onChange(ids[0] ?? '')}
        deshabilitado={p.deshabilitado} cargando={p.cargando} />
    </Campo>
  );
}
