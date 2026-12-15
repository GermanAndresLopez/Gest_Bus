import { useMemo, useState } from 'react';
import { Check, ChevronDown, Loader2, X } from 'lucide-react';
import { normalizar } from '../dominio/utilidades';
import type { Departamento } from '../dominio/tipos';
import type { OpcionCiudad } from '../hooks/useTerritorio';
import { CAMPO } from '../lib/campo';
import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Campo } from './Campo';

interface Op { clave: string; etiqueta: string; detalle?: string }
const MAXIMO = 60;

/** Combobox con búsqueda (sin tildes ni mayúsculas). Muestra a lo sumo 60 resultados: con 1.100 ciudades sigue siendo instantáneo. */
function ComboBuscar({ id, valor, opciones, vacio, alElegir, alLimpiar, deshabilitado, cargando, ...aria }: {
  id?: string; valor: string; opciones: Op[]; vacio: string; alElegir: (clave: string) => void; alLimpiar?: () => void;
  deshabilitado?: boolean; cargando?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const elegida = opciones.find((o) => o.clave === valor);
  const { visibles, total } = useMemo(() => {
    const n = normalizar(busqueda);
    const coinciden = n ? opciones.filter((o) => normalizar(o.etiqueta).includes(n)) : opciones;
    // Las que empiezan por lo escrito van primero.
    const lista = n ? [...coinciden].sort((a, b) => Number(!normalizar(a.etiqueta).startsWith(n)) - Number(!normalizar(b.etiqueta).startsWith(n))) : coinciden;
    return { visibles: lista.slice(0, MAXIMO), total: coinciden.length };
  }, [opciones, busqueda]);

  return (
    <Popover open={abierto} onOpenChange={(a) => { setAbierto(a); if (!a) setBusqueda(''); }}>
      <div className="relative">
        <PopoverTrigger asChild>
          <button
            id={id} type="button" role="combobox" aria-expanded={abierto} disabled={deshabilitado} {...aria}
            className={cn(CAMPO, !elegida && 'text-muted-foreground', aria['aria-invalid'] && 'border-destructive', alLimpiar && elegida && 'pr-14')}
          >
            <span className="truncate">{elegida ? elegida.etiqueta : vacio}</span>
            {cargando ? <Loader2 className="h-4 w-4 shrink-0 animate-spin opacity-60" /> : <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />}
          </button>
        </PopoverTrigger>
        {alLimpiar && elegida && !deshabilitado && (
          <button type="button" aria-label="Quitar selección" onClick={alLimpiar}
            className="absolute right-8 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[240px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Buscar…" value={busqueda} onValueChange={setBusqueda} />
          <CommandList>
            {!visibles.length && <CommandEmpty>Sin resultados</CommandEmpty>}
            <CommandGroup>
              {visibles.map((o) => (
                <CommandItem key={o.clave} value={o.clave} onSelect={() => { alElegir(o.clave); setAbierto(false); }}>
                  <Check className={cn('size-4', o.clave === valor ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{o.etiqueta}</span>
                  {o.detalle && <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">{o.detalle}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
            {total > MAXIMO && <p className="px-3 py-2 text-xs text-muted-foreground">Mostrando {MAXIMO} de {total}: escriba para acotar.</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Departamento y ciudad enlazados, como en un mapa: al escribir una ciudad aparecen sugerencias y, al elegirla, se llena el
 * departamento; si se elige primero el departamento, la lista de ciudades se limita a ese departamento.
 */
export function SelectorUbicacion({ departamentos, opciones, actual, cargando, error, onElegir, onLimpiar }: {
  departamentos: Departamento[]; opciones: OpcionCiudad[]; actual: OpcionCiudad | null; cargando?: boolean; error?: string;
  onElegir: (op: OpcionCiudad) => void; onLimpiar: () => void;
}) {
  const [depElegido, setDepElegido] = useState('');
  const depId = depElegido || actual?.departamentoId || '';

  const opcionesDep = useMemo<Op[]>(() => departamentos.map((d) => ({ clave: d.id, etiqueta: d.nombre })).sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es')), [departamentos]);
  const opcionesCiudad = useMemo<Op[]>(
    () => opciones.filter((o) => !depId || o.departamentoId === depId).map((o) => ({ clave: o.clave, etiqueta: o.nombre, detalle: depId ? undefined : o.departamento })),
    [opciones, depId],
  );

  return (
    <>
      <Campo label="Departamento" requerido>
        <ComboBuscar valor={depId} opciones={opcionesDep} vacio="Seleccione…" cargando={cargando}
          alElegir={(id) => { setDepElegido(id); if (actual && actual.departamentoId !== id) onLimpiar(); }}
          alLimpiar={() => { setDepElegido(''); onLimpiar(); }} />
      </Campo>
      <Campo label="Ciudad o municipio" requerido error={error}>
        <ComboBuscar valor={actual?.clave ?? ''} opciones={opcionesCiudad} vacio={depId ? 'Busque la ciudad…' : 'Busque la ciudad (llena el departamento)…'} cargando={cargando}
          alElegir={(clave) => { const op = opciones.find((o) => o.clave === clave); if (op) { setDepElegido(op.departamentoId); onElegir(op); } }}
          alLimpiar={onLimpiar} />
      </Campo>
    </>
  );
}
