// Error de negocio uniforme para ambos backends: { codigo, mensaje }.
export class ErrorNegocio extends Error {
  codigo: string;
  constructor(codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorNegocio';
    this.codigo = codigo;
  }
}

const TRADUCCIONES: Record<string, string> = {
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'Email not confirmed': 'El correo aún no está confirmado.',
  'New password should be different from the old password.': 'La nueva contraseña debe ser distinta de la actual.',
};

/** Convierte un error de Supabase ("CODIGO: mensaje") o de la API PHP en ErrorNegocio. */
export function aErrorNegocio(e: unknown): ErrorNegocio {
  if (e instanceof ErrorNegocio) return e;
  const anyE = e as { message?: string; code?: string; codigo?: string; mensaje?: string };
  if (anyE?.codigo && anyE?.mensaje) return new ErrorNegocio(anyE.codigo, anyE.mensaje);
  const msg = anyE?.message ?? 'Error desconocido';
  if (TRADUCCIONES[msg]) return new ErrorNegocio('AUTH', TRADUCCIONES[msg]);
  const m = /^([A-Z][A-Z_]{2,}):\s*([\s\S]*)$/.exec(msg);
  if (m) return new ErrorNegocio(m[1], m[2]);
  if (anyE?.code === '23505') return new ErrorNegocio('DUPLICADO', 'Ya existe un registro con ese nombre o valor.');
  if (anyE?.code === '23503') return new ErrorNegocio('EN_USO', 'No se puede eliminar: el registro está en uso.');
  if (anyE?.code === '42501') return new ErrorNegocio('NO_AUTORIZADO', 'No tiene permiso para realizar esta acción.');
  return new ErrorNegocio('ERROR', msg);
}

export function mensajeDeError(e: unknown): string {
  return aErrorNegocio(e).message;
}
