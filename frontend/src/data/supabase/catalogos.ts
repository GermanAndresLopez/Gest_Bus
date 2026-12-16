import type { CatalogosRepo, UsuariosRepo, AuditoriaRepo } from '../contratos';
import type { Recurso, RegistroAuditoria, Usuario } from '../../dominio/tipos';
import { aCamel, aSnake, normalizar } from '../../dominio/utilidades';
import { aErrorNegocio, ErrorNegocio } from '../errores';
import { supabase, ok, rpc } from './cliente';

const TABLAS: Record<Recurso, { tabla: string; pk: string; orden: string }> = {
  periodos: { tabla: 'periodo_academico', pk: 'id', orden: 'nombre' },
  facultades: { tabla: 'facultad', pk: 'id', orden: 'nombre' },
  programas: { tabla: 'programa', pk: 'id', orden: 'nombre' },
  asignaturas: { tabla: 'asignatura', pk: 'id', orden: 'nombre' },
  docentes: { tabla: 'docente', pk: 'id', orden: 'nombre_completo' },
  departamentos: { tabla: 'departamento', pk: 'id', orden: 'nombre' },
  ciudades: { tabla: 'ciudad', pk: 'id', orden: 'nombre' },
  observaciones: { tabla: 'observacion_predefinida', pk: 'id', orden: 'orden' },
  festivos: { tabla: 'festivo', pk: 'fecha', orden: 'fecha' },
  'horario-laboral': { tabla: 'horario_laboral', pk: 'id', orden: 'dia_semana' },
  parametros: { tabla: 'parametro', pk: 'clave', orden: 'clave' },
};

/** '' -> null y sin undefined, para que las columnas opcionales queden nulas. */
function limpiar(fila: Record<string, unknown>): Record<string, unknown> {
  const salida: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fila)) {
    if (v === undefined) continue;
    salida[k] = v === '' ? null : v;
  }
  return salida;
}

export const catalogosSupabase: CatalogosRepo = {
  async listar(recurso, filtros = {}) {
    const t = TABLAS[recurso];
    // Los docentes llevan los programas en cuyas listas aparecen (un docente puede estar en varios).
    let q = supabase.from(t.tabla).select(recurso === 'docentes' ? '*, docente_programa(programa_id)' : '*').order(t.orden, { ascending: true });
    for (const [k, v] of Object.entries(filtros)) {
      if (v === undefined || v === '') continue;
      const columna = k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
      q = q.eq(columna, v as any);
    }
    let res = await q;
    // Si la tabla docente_programa aún no existe (migración sin aplicar), se usa solo el programa de origen del docente.
    if (res.error && recurso === 'docentes') {
      let q2 = supabase.from(t.tabla).select('*').order(t.orden, { ascending: true });
      for (const [k, v] of Object.entries(filtros)) { if (v !== undefined && v !== '') q2 = q2.eq(k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v as any); }
      res = await q2;
    }
    const filas = ok(res) as any[];
    if (recurso === 'docentes') {
      return aCamel(filas.map(({ docente_programa, ...d }) => ({ ...d, programa_ids: (docente_programa ?? []).map((x: any) => x.programa_id) }))) as any[];
    }
    return aCamel(filas) as any[];
  },

  async guardar(recurso, fila, esNuevo) {
    const t = TABLAS[recurso];
    const datos = limpiar(aSnake(fila));
    try {
      let guardada: any;
      if (esNuevo) {
        if (t.pk === 'id') delete datos.id;
        guardada = ok(await supabase.from(t.tabla).insert(datos).select().single());
      } else {
        const clave = datos[t.pk];
        delete datos[t.pk];
        guardada = ok(await supabase.from(t.tabla).update(datos).eq(t.pk, clave as any).select().single());
      }
      // El programa elegido para un docente también lo agrega a la lista de ese programa.
      if (recurso === 'docentes' && guardada?.programa_id) await this.vincularDocente(guardada.id, guardada.programa_id);
      return aCamel(guardada);
    } catch (e) {
      const err = aErrorNegocio(e);
      if (err.codigo === 'DUPLICADO') throw new ErrorNegocio('DUPLICADO', 'Ya existe un registro con ese nombre (sin distinguir mayúsculas ni tildes).');
      throw err;
    }
  },

  async eliminar(recurso, clave) {
    const t = TABLAS[recurso];
    ok(await supabase.from(t.tabla).delete().eq(t.pk, clave));
  },

  async vincularDocente(docenteId, programaId) {
    const { error } = await supabase.from('docente_programa').insert({ docente_id: docenteId, programa_id: programaId });
    if (error && error.code !== '23505') throw aErrorNegocio(error); // 23505: ya estaba en la lista
  },

  async quitarDocente(docenteId, programaId) {
    await rpc('fn_quitar_docente_programa', { p_docente: docenteId, p_programa: programaId });
  },

  async buscarExistente(recurso, nombre, programaId) {
    const n = normalizar(nombre);
    if (recurso === 'asignaturas') {
      let q = supabase.from('asignatura').select('*');
      if (programaId) q = q.eq('programa_id', programaId);
      const filas = aCamel(ok(await q)) as any[];
      return filas.find((a) => normalizar(a.nombre) === n) ?? null;
    }
    const filas = aCamel(ok(await supabase.from('docente').select('*'))) as any[];
    return filas.find((d) => normalizar(d.nombreCompleto) === n) ?? null;
  },
};

export const usuariosSupabase: UsuariosRepo = {
  async listar() {
    const perfiles = ok(await supabase.from('perfil').select('*').order('nombre'));
    const relaciones = ok(await supabase.from('usuario_programa').select('usuario_id,programa_id'));
    return (perfiles ?? []).map((p: any): Usuario => ({
      id: p.id, nombre: p.nombre, correo: p.correo, rol: p.rol, activo: p.activo,
      programas: (relaciones ?? []).filter((r: any) => r.usuario_id === p.id).map((r: any) => r.programa_id),
    }));
  },

  /** Crear/editar usuarios requiere privilegios de servicio: lo hace la Edge Function `admin-usuarios`. */
  async guardar(u) {
    const { data, error } = await supabase.functions.invoke('admin-usuarios', { body: aSnake(u) });
    if (error) {
      let mensaje = error.message;
      try {
        const cuerpo = await (error as any).context?.json?.();
        if (cuerpo?.mensaje) mensaje = cuerpo.mensaje;
      } catch { /* sin cuerpo */ }
      throw aErrorNegocio({ message: mensaje });
    }
    if (data?.mensaje && data?.error) throw aErrorNegocio({ message: data.mensaje });
  },
};

export const auditoriaSupabase: AuditoriaRepo = {
  async listar({ tabla, desde, hasta, limite = 200, desplazamiento = 0 }) {
    let q = supabase.from('auditoria').select('*').order('created_at', { ascending: false }).range(desplazamiento, desplazamiento + limite - 1);
    if (tabla) q = q.eq('tabla', tabla);
    if (desde) q = q.gte('created_at', desde);
    if (hasta) q = q.lte('created_at', hasta);
    const filas = ok(await q) ?? [];
    const perfiles = ok(await supabase.from('perfil').select('id,nombre')) ?? [];
    const nombres = new Map<string, string>((perfiles as any[]).map((p) => [p.id, p.nombre]));
    return (filas as any[]).map((f): RegistroAuditoria => ({
      id: f.id, usuarioId: f.usuario_id, usuarioNombre: f.usuario_id ? nombres.get(f.usuario_id) ?? null : null,
      accion: f.accion, tabla: f.tabla, registroId: f.registro_id, detalle: f.detalle, createdAt: f.created_at,
    }));
  },
};
