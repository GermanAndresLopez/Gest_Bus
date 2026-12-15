import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { repos } from '../data';
import type { Ciudad } from '../dominio/tipos';
import { normalizar } from '../dominio/utilidades';
import { useCiudades, useDepartamentos } from './useCatalogos';

export interface OpcionCiudad {
  /** Clave estable: departamento + nombre normalizado. */
  clave: string;
  nombre: string;
  departamentoId: string;
  departamento: string;
  /** Id en la base de datos; null si todavía no se ha usado esa ciudad (se crea al elegirla). */
  ciudadId: string | null;
  lat: number | null;
  lng: number | null;
}

// Nombres oficiales (DANE) que en la base de datos están con su nombre corriente.
const ALIAS_DEPARTAMENTO: Record<string, string> = {
  'bogota, d.c.': 'bogota d.c.',
  'archipielago de san andres, providencia y santa catalina': 'san andres y providencia',
};
const ALIAS_CIUDAD: Record<string, string> = {
  'bogota, d.c.': 'bogota', 'santiago de cali': 'cali', 'guadalajara de buga': 'buga',
  'cartagena de indias': 'cartagena', 'manaure balcon del cesar': 'manaure',
};
const nd = (s: string) => { const n = normalizar(s); return ALIAS_DEPARTAMENTO[n] ?? n; };
const nc = (s: string) => { const n = normalizar(s); return ALIAS_CIUDAD[n] ?? n; };

/**
 * Departamentos (de la base) y ciudades de Colombia. La lista completa de municipios, con coordenadas, sale de la librería
 * `@colombia-kit/divipola`, que se descarga solo al abrir el formulario; la base de datos guarda únicamente las ciudades usadas.
 */
export function useTerritorio() {
  const qc = useQueryClient();
  const { data: departamentos = [] } = useDepartamentos();
  const { data: ciudadesBd = [] } = useCiudades();
  const lib = useQuery({ queryKey: ['territorio', 'municipios'], queryFn: async () => (await import('@colombia-kit/divipola')).municipios(), staleTime: Infinity, gcTime: Infinity });

  const opciones = useMemo<OpcionCiudad[]>(() => {
    const depPorNombre = new Map(departamentos.map((d) => [nd(d.nombre), d]));
    const dbPorClave = new Map(ciudadesBd.map((c) => [`${c.departamentoId}|${nc(c.nombre)}`, c]));
    const usadas = new Set<string>();
    const lista: OpcionCiudad[] = [];
    for (const m of lib.data ?? []) {
      const dep = depPorNombre.get(nd(m.departamento));
      if (!dep) continue;
      const clave = `${dep.id}|${nc(m.nombre)}`;
      const bd = dbPorClave.get(clave);
      if (bd) usadas.add(bd.id);
      lista.push({ clave, nombre: bd?.nombre ?? m.nombre, departamentoId: dep.id, departamento: dep.nombre, ciudadId: bd?.id ?? null, lat: m.latitud, lng: m.longitud });
    }
    // Lugares que están en la base pero no son municipios (corregimientos, veredas): se conservan.
    for (const c of ciudadesBd) {
      if (usadas.has(c.id)) continue;
      const dep = departamentos.find((d) => d.id === c.departamentoId);
      lista.push({ clave: `${c.departamentoId}|${nc(c.nombre)}`, nombre: c.nombre, departamentoId: c.departamentoId, departamento: dep?.nombre ?? '', ciudadId: c.id, lat: null, lng: null });
    }
    return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [lib.data, departamentos, ciudadesBd]);

  /** Devuelve el id de la ciudad en la base de datos; la crea si todavía no existe. */
  const asegurarCiudad = useCallback(async (op: OpcionCiudad): Promise<string> => {
    if (op.ciudadId) return op.ciudadId;
    const nueva = await repos.catalogos.guardar<Ciudad>('ciudades', { departamentoId: op.departamentoId, nombre: op.nombre }, true);
    qc.setQueryData<Ciudad[]>(['catalogo', 'ciudades'], (a = []) => [...a, nueva]);
    return nueva.id;
  }, [qc]);

  return { departamentos, opciones, cargando: lib.isLoading, asegurarCiudad };
}
