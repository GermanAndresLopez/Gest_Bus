// ÚNICO lugar del frontend que importa supabase-js.
import { createClient, type PostgrestError } from '@supabase/supabase-js';
import { aErrorNegocio } from '../errores';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !key) {
  // Solo se lanza si realmente se usa el backend Supabase (la fábrica crea los repos de forma perezosa).
  console.warn('Falta VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY (ver frontend/.env.example).');
}

export const supabase = createClient(url ?? 'http://localhost', key ?? 'sin-clave', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Llama a una función RPC y traduce el error a ErrorNegocio. */
export async function rpc<T = any>(nombre: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(nombre, args);
  if (error) throw aErrorNegocio(error);
  return data as T;
}

/** Desenvuelve una respuesta de PostgREST lanzando ErrorNegocio si falló. */
export function ok<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw aErrorNegocio(res.error);
  return res.data as T;
}

export async function idUsuarioActual(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw aErrorNegocio({ codigo: 'AUTH', mensaje: 'Su sesión expiró. Inicie sesión de nuevo.' });
  return data.user.id;
}
