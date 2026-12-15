import type { EstadoSolicitud, Rol } from './tipos';

/** Normaliza texto para comparar sin distinguir mayúsculas ni tildes (igual que fn_normalizar). */
/** Programas en cuyas listas aparece un docente: los agregados y su programa de origen. */
export const programasDeDocente = (d: { programaId?: string | null; programaIds?: string[] }): string[] =>
  [...new Set([...(d.programaIds ?? []), ...(d.programaId ? [d.programaId] : [])])];

export function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  jefe_departamento: 'Jefe de departamento',
  vicerrectoria: 'Vicerrectoría Académica',
  servicios_generales: 'Servicios Generales',
  admin: 'Administrador',
};

export const ETIQUETA_ESTADO: Record<EstadoSolicitud, string> = {
  registrada: 'Registrada (en espera)',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  devuelta: 'Devuelta para corrección',
  cancelada: 'Cancelada',
};

export const COLOR_ESTADO: Record<EstadoSolicitud, 'default' | 'success' | 'error' | 'warning' | 'info'> = {
  registrada: 'info',
  aprobada: 'success',
  rechazada: 'error',
  devuelta: 'warning',
  cancelada: 'default',
};

export const ETIQUETA_TRANSPORTE = { propio: 'Transporte propio (vehículos UPC)', externo: 'Transporte externo (contrato)', ninguno: 'Sin transporte institucional' } as const;

/** Reemplaza el marcador {valor} de una observación predeterminada. */
export function textoObservacion(texto: string, valor: string | null | undefined): string {
  if (valor == null || valor === '') return texto.replace('{valor}', '____');
  const esMoneda = texto.includes('${valor}');
  const v = esMoneda ? Number(valor).toLocaleString('es-CO') : valor;
  return texto.replace('${valor}', `$${v}`).replace('{valor}', String(v));
}

/** Convierte una fila snake_case de la BD a camelCase (profundo). */
export function aCamel<T = any>(valor: unknown): T {
  if (Array.isArray(valor)) return valor.map(aCamel) as unknown as T;
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    const salida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = aCamel(v);
    }
    return salida as T;
  }
  return valor as T;
}

/** Convierte camelCase a snake_case (profundo). */
export function aSnake<T = any>(valor: unknown): T {
  if (Array.isArray(valor)) return valor.map(aSnake) as unknown as T;
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    const salida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)] = aSnake(v);
    }
    return salida as T;
  }
  return valor as T;
}
