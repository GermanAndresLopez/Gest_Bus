import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Loader2, MapPin, PencilLine, Route, Search } from 'lucide-react';
import type { LugarDetalle } from '../dominio/tipos';
import { useDebounce } from '../hooks/useDebounce';
import { buscarLugares, textoDuracion, textoKm, type LugarSugerido, type Punto, type Ruta } from '../servicios/lugares';
import { ORIGEN_RUTA } from '../config';
import { CAMPO } from '../lib/campo';
import { cn } from '@/lib/utils';
import { Command, CommandGroup, CommandItem, CommandList } from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

interface Ciudad extends Punto { nombre: string }

/**
 * Lugar de la práctica. Por defecto sugiere lugares de la ciudad elegida mientras se escribe (como un mapa);
 * el botón de la derecha cambia a escritura manual, donde el texto queda tal cual lo escribe la persona.
 */
export function SelectorLugar({ id, valor, detalle, ciudad, onCambio, ...aria }: {
  id?: string; valor: string; detalle: LugarDetalle | null; ciudad: Ciudad | null;
  onCambio: (lugar: string, detalle: LugarDetalle | null) => void;
  'aria-invalid'?: boolean; 'aria-describedby'?: string;
}) {
  const [manual, setManual] = useState(detalle?.manual === true);
  const [abierto, setAbierto] = useState(false);
  const [activoId, setActivoId] = useState('');
  const escribio = useRef(false); // solo se buscan sugerencias cuando la persona escribe, no al cargar un valor guardado
  const consulta = useDebounce(valor.trim(), 350);
  const buscar = !manual && escribio.current && !!ciudad && consulta.length >= 3;

  const q = useQuery({
    queryKey: ['lugares', ciudad?.lat, ciudad?.lng, consulta],
    queryFn: ({ signal }) => buscarLugares(consulta, ciudad!, signal),
    enabled: buscar, staleTime: 5 * 60_000, retry: 0,
  });
  const sugerencias = buscar ? (q.data ?? []) : [];

  useEffect(() => { if (manual) setAbierto(false); }, [manual]);
  useEffect(() => { setActivoId(''); }, [consulta]);

  // Teclado: ↑ ↓ recorren las sugerencias y Enter elige (sin enviar el formulario); Esc las cierra.
  const alTeclear = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!abierto || sugerencias.length === 0) return;
    const i = sugerencias.findIndex((x) => x.id === activoId);
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivoId(sugerencias[(i + 1) % sugerencias.length].id); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivoId(sugerencias[(i - 1 + sugerencias.length) % sugerencias.length].id); }
    else if (e.key === 'Enter' && i >= 0) { e.preventDefault(); elegir(sugerencias[i]); }
    else if (e.key === 'Escape') setAbierto(false);
  };

  const elegir = (s: LugarSugerido) => {
    escribio.current = false;
    onCambio(s.nombre, { direccion: s.direccion || null, lat: s.lat, lng: s.lng, manual: false });
    setAbierto(false);
  };
  const alternarManual = () => {
    const siguiente = !manual;
    setManual(siguiente);
    // Al pasar a manual el texto se conserva, pero ya no corresponde a un punto del mapa.
    onCambio(valor, siguiente ? { manual: true } : null);
  };

  return (
    <div className="flex items-start gap-2">
      <Popover open={abierto && sugerencias.length > 0} onOpenChange={setAbierto}>
        <PopoverAnchor asChild>
          <div className="relative min-w-0 flex-1">
            {!manual && <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />}
            <Input
              id={id} value={valor} autoComplete="off" maxLength={250} {...aria}
              className={cn(!manual && 'pl-9')}
              disabled={!manual && !ciudad}
              placeholder={manual ? 'Escriba el lugar tal como quiere que aparezca' : ciudad ? `Busque un lugar en ${ciudad.nombre}…` : 'Primero elija la ciudad'}
              onChange={(e) => { escribio.current = true; setAbierto(true); onCambio(e.target.value, manual ? { manual: true } : null); }}
              onFocus={() => setAbierto(true)} onKeyDown={alTeclear}
            />
            {q.isFetching && buscar && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />}
          </div>
        </PopoverAnchor>
        <PopoverContent align="start" onOpenAutoFocus={(e) => e.preventDefault()} className="w-[--radix-popover-trigger-width] min-w-[260px] p-0">
          <Command shouldFilter={false} value={activoId} onValueChange={setActivoId}>
            <CommandList>
              <CommandGroup>
                {sugerencias.map((s) => (
                  <CommandItem key={s.id} value={s.id} onSelect={() => elegir(s)} className="items-start gap-2">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0"><span className="block truncate font-medium">{s.nombre}</span>{s.direccion && <span className="block truncate text-xs text-muted-foreground">{s.direccion}</span>}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <button type="button" aria-pressed={manual} onClick={alternarManual}
        title={manual ? 'Volver a buscar en el mapa' : 'Escribir el lugar manualmente'}
        className={cn(CAMPO, 'w-auto shrink-0 justify-center gap-1.5 font-medium hover:bg-muted', manual && 'border-primary/40 bg-primary/10 text-primary hover:bg-primary/15')}>
        {manual ? <><Search className="h-4 w-4" />Buscar</> : <><PencilLine className="h-4 w-4" />Manual</>}
      </button>
    </div>
  );
}

/** Dirección, distancia y tiempo en bus hasta el destino, calculados desde Valledupar. */
export function InfoRuta({ detalle, ruta, cargando, error, ciudad }: { detalle: LugarDetalle | null; ruta?: Ruta | null; cargando?: boolean; error?: boolean; ciudad: string }) {
  const aproximado = detalle?.lat == null;
  const datos: { Icono: typeof MapPin; texto: string }[] = [];
  if (detalle?.direccion) datos.push({ Icono: MapPin, texto: detalle.direccion });
  const mismaCiudad = !!ruta && ruta.km < 1 && aproximado;
  if (mismaCiudad) datos.push({ Icono: MapPin, texto: `Dentro de ${ORIGEN_RUTA.nombre}: sin traslado entre ciudades` });
  else if (ruta) {
    datos.push({ Icono: Route, texto: textoKm(ruta.km) });
    datos.push({ Icono: Clock, texto: `≈ ${textoDuracion(ruta.minutos)} en bus` });
  }
  if (!datos.length && !cargando && !error) return null;
  return (
    <div className="mt-3 rounded-xl bg-muted/50 px-3 py-2.5" aria-live="polite">
      {cargando && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Calculando la ruta…</p>}
      {error && !cargando && <p className="text-sm text-muted-foreground">No se pudo calcular la distancia ahora; puede continuar con el registro.</p>}
      {datos.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
          {datos.map(({ Icono, texto }) => <li key={texto} className="flex items-center gap-1.5"><Icono className="size-4 shrink-0 text-primary" aria-hidden />{texto}</li>)}
        </ul>
      )}
      {ruta && !mismaCiudad && <p className="mt-1.5 text-xs text-muted-foreground">Desde {ORIGEN_RUTA.nombre} por carretera{aproximado ? ` · hasta el centro de ${ciudad}` : ''} · estimado</p>}
    </div>
  );
}
