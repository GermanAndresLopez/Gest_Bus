// Fábrica: elige la implementación según VITE_BACKEND. Ningún componente importa supabase-js.
import type { Repositorios } from './contratos';
import { crearRepositoriosSupabase } from './supabase';
import { crearRepositoriosPhp } from './php';

const backend = (import.meta.env.VITE_BACKEND ?? 'supabase') as 'supabase' | 'php';

export const repos: Repositorios = backend === 'php' ? crearRepositoriosPhp() : crearRepositoriosSupabase();
export const BACKEND_ACTIVO = backend;
