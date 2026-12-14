// Cliente HTTP de la API PHP (Laravel). ÚNICO lugar del frontend que hace fetch a /api/v1.
import { ErrorNegocio } from '../errores';
import { aSnake } from '../../dominio/utilidades';

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '/api/v1').replace(/\/$/, '');
const CLAVE_TOKEN = 'upc_logistica_token';

type Oyente = (evento: 'cerrada' | 'recuperacion' | 'activa') => void;
const oyentes = new Set<Oyente>();

export const sesion = {
  token: (): string | null => localStorage.getItem(CLAVE_TOKEN),
  guardar: (t: string) => localStorage.setItem(CLAVE_TOKEN, t),
  borrar: () => localStorage.removeItem(CLAVE_TOKEN),
  avisar: (e: 'cerrada' | 'recuperacion' | 'activa') => oyentes.forEach((f) => f(e)),
  suscribir: (f: Oyente) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
};

export type Consulta = Record<string, string | number | boolean | undefined | null | string[]>;

function aQuery(consulta?: Consulta): string {
  if (!consulta) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(aSnake(consulta) as Consulta)) {
    if (v === undefined || v === null || v === '') continue;
    p.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Llama a la API y devuelve el JSON; traduce { mensaje, codigo } a ErrorNegocio. */
export async function api<T = any>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', ruta: string, cuerpo?: unknown, consulta?: Consulta): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const t = sesion.token();
  if (t) headers.Authorization = `Bearer ${t}`;
  let body: string | undefined;
  if (cuerpo !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(aSnake(cuerpo));
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${ruta}${aQuery(consulta)}`, { method: metodo, headers, body });
  } catch {
    throw new ErrorNegocio('RED', 'No se pudo conectar con el servidor. Revise su conexión e intente de nuevo.');
  }
  if (res.status === 204) return undefined as T;

  let datos: any = null;
  try { datos = await res.json(); } catch { /* respuesta sin JSON */ }

  if (!res.ok) {
    const codigo = datos?.codigo ?? 'ERROR';
    if (res.status === 401 && ruta !== '/auth/login' && t) {
      sesion.borrar();
      sesion.avisar('cerrada');
    }
    const err = new ErrorNegocio(codigo, datos?.mensaje ?? `Error del servidor (HTTP ${res.status}).`);
    if (datos?.existente) (err as any).existente = datos.existente;
    throw err;
  }
  return datos as T;
}
