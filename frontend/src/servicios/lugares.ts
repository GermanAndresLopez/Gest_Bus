// Búsqueda de lugares y cálculo de rutas con servicios abiertos de OpenStreetMap (sin llave):
//  · Photon (photon.komoot.io): sugerencias mientras se escribe, como el autocompletado de un mapa.
//  · OSRM (router.project-osrm.org): distancia y tiempo por carretera.
// Solo viajan el texto buscado y coordenadas; ningún dato de personas.
import { FACTOR_TIEMPO_BUS, ORIGEN_RUTA } from '../config';
import type { LugarDetalle } from '../dominio/tipos';

export interface Punto { lat: number; lng: number }
export interface LugarSugerido { id: string; nombre: string; direccion: string; lat: number; lng: number }

interface RasgoPhoton {
  geometry: { coordinates: [number, number] };
  properties: { osm_id?: number; osm_type?: string; name?: string; street?: string; housenumber?: string; district?: string; locality?: string; city?: string; county?: string; state?: string };
}

/** «Calle 16 # 12, Barrio, Ciudad» a partir de las partes que Photon devuelva. */
function armarDireccion(p: RasgoPhoton['properties']): string {
  const via = [p.street, p.housenumber].filter(Boolean).join(' ');
  const partes = [via, p.district ?? p.locality, p.city ?? p.county].filter(Boolean) as string[];
  return [...new Set(partes)].join(', ');
}

/** Sugerencias de lugares dentro de unos 30 km de la ciudad elegida. */
export async function buscarLugares(consulta: string, ciudad: Punto & { nombre: string }, señal?: AbortSignal): Promise<LugarSugerido[]> {
  const d = 0.28; // ≈ 30 km
  const bbox = [ciudad.lng - d, ciudad.lat - d, ciudad.lng + d, ciudad.lat + d].join(',');
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${consulta} ${ciudad.nombre}`)}&limit=8&lat=${ciudad.lat}&lon=${ciudad.lng}&bbox=${bbox}`;
  const r = await fetch(url, { signal: señal });
  if (!r.ok) throw new Error('No se pudo buscar el lugar.');
  const datos = (await r.json()) as { features: RasgoPhoton[] };
  const vistos = new Set<string>();
  const salida: LugarSugerido[] = [];
  for (const f of datos.features) {
    const p = f.properties;
    const direccion = armarDireccion(p);
    const nombre = p.name ?? direccion;
    if (!nombre) continue;
    const clave = `${nombre}|${direccion}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push({ id: `${p.osm_type ?? ''}${p.osm_id ?? clave}`, nombre, direccion: p.name ? direccion : '', lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] });
  }
  return salida;
}

export interface Ruta { km: number; minutos: number }

/** Distancia (km) y tiempo aproximado en bus (min) por carretera desde Valledupar. */
export async function calcularRuta(destino: Punto, señal?: AbortSignal): Promise<Ruta> {
  const url = `https://router.project-osrm.org/route/v1/driving/${ORIGEN_RUTA.lng},${ORIGEN_RUTA.lat};${destino.lng},${destino.lat}?overview=false`;
  const r = await fetch(url, { signal: señal });
  if (!r.ok) throw new Error('No se pudo calcular la ruta.');
  const d = (await r.json()) as { routes?: { distance: number; duration: number }[] };
  const ruta = d.routes?.[0];
  if (!ruta) throw new Error('No hay ruta por carretera hasta ese lugar.');
  return { km: Math.round(ruta.distance / 100) / 10, minutos: Math.round((ruta.duration / 60) * FACTOR_TIEMPO_BUS / 5) * 5 };
}

/** «4 h 30 min», «45 min». */
export function textoDuracion(minutos: number): string {
  const h = Math.floor(minutos / 60), m = minutos % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const textoKm = (km: number) => `${km.toLocaleString('es-CO', { maximumFractionDigits: 1 })} km`;

export function detalleConRuta(base: Omit<LugarDetalle, 'km' | 'minutos'>, ruta?: Ruta | null): LugarDetalle {
  return { ...base, km: ruta?.km ?? null, minutos: ruta?.minutos ?? null };
}

/** Centro de una ciudad que no está en la librería de municipios (corregimientos, veredas). */
export async function geocodificarCiudad(nombre: string, departamento: string, señal?: AbortSignal): Promise<Punto | null> {
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(`${nombre}, ${departamento}, Colombia`)}&limit=1`, { signal: señal });
  if (!r.ok) return null;
  const d = (await r.json()) as { features: RasgoPhoton[] };
  const c = d.features[0]?.geometry.coordinates;
  return c ? { lat: c[1], lng: c[0] } : null;
}
