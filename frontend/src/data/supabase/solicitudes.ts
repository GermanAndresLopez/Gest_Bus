import type { AprobacionesRepo, SalidasRepo, TutoriasRepo } from '../contratos';
import type {
  DetalleAprobacion, EstadoSolicitud, FiltrosSolicitudes, ResultadoAlertas, Salida, Tutoria,
} from '../../dominio/tipos';
import { aCamel, aSnake } from '../../dominio/utilidades';
import { diaAIso } from '../../dominio/fechas';
import { ok, rpc, supabase } from './cliente';

// ---------------------------------------------------------------- Salidas
const SEL_SALIDA = `
  *,
  creador:perfil!salida_creado_por_fkey(nombre),
  salida_programa(programa(id,nombre,facultad_id,facultad(nombre,sigla))),
  salida_asignatura(asignatura(id,nombre)),
  salida_docente(docente(id,nombre_completo)),
  salida_ciudad(ciudad(id,nombre,departamento_id,departamento(nombre,region_caribe))),
  salida_fecha(id,fecha_hora_salida,fecha_hora_regreso,asignacion_vehiculo(vehiculo_id,ocupado_desde,ocupado_hasta,vehiculo(nombre))),
  salida_observacion(observacion_id,valor,observacion_predefinida(texto,clave))
`;

function mapSalida(r: any): Salida {
  const fechas = (r.salida_fecha ?? [])
    .map((f: any) => ({ id: f.id, fechaHoraSalida: f.fecha_hora_salida, fechaHoraRegreso: f.fecha_hora_regreso }))
    .sort((a: any, b: any) => a.fechaHoraSalida.localeCompare(b.fechaHoraSalida));
  return {
    id: r.id,
    periodoId: r.periodo_id,
    estado: r.estado,
    creadoPor: r.creado_por,
    creadoPorNombre: r.creador?.nombre ?? null,
    objetivo: r.objetivo,
    lugar: r.lugar,
    lugarDetalle: r.lugar_detalle ?? null,
    numEstudiantes: r.num_estudiantes,
    numDocentes: r.num_docentes,
    requiereTransporteInstitucional: r.requiere_transporte_institucional,
    tipoTransporte: r.tipo_transporte,
    contratoId: r.contrato_id,
    requiereConductorAdicional: r.requiere_conductor_adicional,
    requierePoliza: r.requiere_poliza,
    numDocentesViaticos: r.num_docentes_viaticos,
    inscripcionPorEstudiante: r.inscripcion_por_estudiante == null ? null : Number(r.inscripcion_por_estudiante),
    observacionLibre: r.observacion_libre,
    comentarioRevision: r.comentario_revision,
    fechaRevision: r.fecha_revision,
    createdAt: r.created_at,
    programas: (r.salida_programa ?? []).map((sp: any) => ({
      id: sp.programa.id, nombre: sp.programa.nombre, facultadId: sp.programa.facultad_id,
      facultadNombre: sp.programa.facultad?.nombre ?? '', facultadSigla: sp.programa.facultad?.sigla ?? null,
    })),
    asignaturas: (r.salida_asignatura ?? []).map((x: any) => ({ id: x.asignatura.id, nombre: x.asignatura.nombre })),
    docentes: (r.salida_docente ?? []).map((x: any) => ({ id: x.docente.id, nombreCompleto: x.docente.nombre_completo })),
    ciudades: (r.salida_ciudad ?? []).map((x: any) => ({
      id: x.ciudad.id, nombre: x.ciudad.nombre, departamentoId: x.ciudad.departamento_id,
      departamentoNombre: x.ciudad.departamento?.nombre ?? '', regionCaribe: !!x.ciudad.departamento?.region_caribe,
    })),
    fechas,
    observaciones: (r.salida_observacion ?? []).map((o: any) => ({
      observacionId: o.observacion_id, valor: o.valor, texto: o.observacion_predefinida?.texto ?? '', clave: o.observacion_predefinida?.clave ?? '',
    })),
    asignaciones: (r.salida_fecha ?? []).flatMap((f: any) =>
      (f.asignacion_vehiculo ?? []).map((a: any) => ({
        vehiculoId: a.vehiculo_id, vehiculoNombre: a.vehiculo?.nombre ?? '', salidaFechaId: f.id,
        ocupadoDesde: a.ocupado_desde, ocupadoHasta: a.ocupado_hasta,
      })),
    ),
  };
}

function filtrarSalidas(lista: Salida[], f: FiltrosSolicitudes): Salida[] {
  return lista.filter((s) => {
    if (f.facultadId && !s.programas.some((p) => p.facultadId === f.facultadId)) return false;
    if (f.programaId && !s.programas.some((p) => p.id === f.programaId)) return false;
    if (f.desde && !s.fechas.some((x) => x.fechaHoraRegreso >= diaAIso(f.desde!))) return false;
    if (f.hasta && !s.fechas.some((x) => x.fechaHoraSalida <= diaAIso(f.hasta!, true))) return false;
    return true;
  });
}

export async function consultarSalidas(f: FiltrosSolicitudes = {}, estados?: EstadoSolicitud[]): Promise<Salida[]> {
  let q = supabase.from('salida').select(SEL_SALIDA).order('created_at', { ascending: false });
  if (f.estado) q = q.eq('estado', f.estado);
  if (estados?.length) q = q.in('estado', estados);
  if (f.periodoId) q = q.eq('periodo_id', f.periodoId);
  return filtrarSalidas((ok(await q) as any[]).map(mapSalida), f);
}

export const salidasSupabase: SalidasRepo = {
  listar: (filtros = {}) => consultarSalidas(filtros),

  async obtener(id) {
    return mapSalida(ok(await supabase.from('salida').select(SEL_SALIDA).eq('id', id).single()));
  },

  async guardar(payload) {
    const r = await rpc<any>('fn_guardar_salida', { p_payload: aSnake(payload) });
    return { id: r.salida_id, estado: r.estado, alertas: r.alertas ?? [] };
  },

  async alertas(payload) {
    const r = await rpc<any>('fn_alertas_salida', { p_payload: aSnake(payload) });
    return aCamel<ResultadoAlertas>(r);
  },
};

// ---------------------------------------------------------------- Tutorías
const SEL_TUTORIA = `
  *,
  creador:perfil!tutoria_creado_por_fkey(nombre),
  programa(id,nombre,facultad_id,facultad(nombre,sigla)),
  asignatura(id,nombre),
  docente(id,nombre_completo),
  tutoria_ciudad(ciudad(id,nombre)),
  tutoria_estudiante(nombre,identificacion),
  tutoria_observacion(observacion_id,valor,observacion_predefinida(texto,clave))
`;

function mapTutoria(r: any): Tutoria {
  return {
    id: r.id,
    periodoId: r.periodo_id,
    estado: r.estado,
    creadoPor: r.creado_por,
    creadoPorNombre: r.creador?.nombre ?? null,
    programaId: r.programa.id,
    programaNombre: r.programa.nombre,
    facultadId: r.programa.facultad_id,
    facultadNombre: r.programa.facultad?.nombre ?? '',
    facultadSigla: r.programa.facultad?.sigla ?? null,
    asignaturaId: r.asignatura.id,
    asignaturaNombre: r.asignatura.nombre,
    docenteId: r.docente.id,
    docenteNombre: r.docente.nombre_completo,
    ciudades: (r.tutoria_ciudad ?? []).map((x: any) => ({ id: x.ciudad.id, nombre: x.ciudad.nombre })),
    lugar: r.lugar,
    estudiantes: (r.tutoria_estudiante ?? []).map((e: any) => ({ nombre: e.nombre, identificacion: e.identificacion })),
    fechaSalida: r.fecha_salida,
    fechaRegreso: r.fecha_regreso,
    duracionDias: Number(r.duracion_dias),
    medioTransporte: r.medio_transporte,
    observaciones: (r.tutoria_observacion ?? []).map((o: any) => ({
      observacionId: o.observacion_id, valor: o.valor, texto: o.observacion_predefinida?.texto ?? '', clave: o.observacion_predefinida?.clave ?? '',
    })),
    observacionLibre: r.observacion_libre,
    comentarioRevision: r.comentario_revision,
    createdAt: r.created_at,
  };
}

export async function consultarTutorias(f: FiltrosSolicitudes = {}, estados?: EstadoSolicitud[]): Promise<Tutoria[]> {
  let q = supabase.from('tutoria').select(SEL_TUTORIA).order('created_at', { ascending: false });
  if (f.estado) q = q.eq('estado', f.estado);
  if (estados?.length) q = q.in('estado', estados);
  if (f.periodoId) q = q.eq('periodo_id', f.periodoId);
  if (f.programaId) q = q.eq('programa_id', f.programaId);
  if (f.desde) q = q.gte('fecha_regreso', diaAIso(f.desde));
  if (f.hasta) q = q.lte('fecha_salida', diaAIso(f.hasta, true));
  let lista = (ok(await q) as any[]).map(mapTutoria);
  if (f.facultadId) lista = lista.filter((t) => t.facultadId === f.facultadId);
  return lista;
}

export const tutoriasSupabase: TutoriasRepo = {
  listar: (filtros = {}) => consultarTutorias(filtros),

  async obtener(id) {
    return mapTutoria(ok(await supabase.from('tutoria').select(SEL_TUTORIA).eq('id', id).single()));
  },

  async guardar(payload) {
    const r = await rpc<any>('fn_guardar_tutoria', { p_payload: aSnake(payload) });
    return { id: r.tutoria_id, estado: r.estado, alertas: r.alertas ?? [] };
  },

  async alertas(p) {
    const r = await rpc<any>('fn_alertas_tutoria', { p_payload: aSnake(p) });
    return { alertas: r.alertas ?? [] };
  },
};

// ---------------------------------------------------------------- Aprobaciones
export const aprobacionesSupabase: AprobacionesRepo = {
  async detalle(tipo, id) {
    const r = await rpc<any>('fn_detalle_aprobacion', { p_tipo: tipo, p_id: id });
    return aCamel<DetalleAprobacion>(r);
  },

  async aprobarSalida(id, vehiculos, tipoTransporte, comentario) {
    await rpc('fn_aprobar_salida', {
      p_salida_id: id, p_vehiculos: vehiculos, p_tipo_transporte: tipoTransporte, p_comentario: comentario ?? null,
    });
  },

  async aprobarTutoria(id, comentario) {
    await rpc('fn_aprobar_tutoria', { p_id: id, p_comentario: comentario ?? null });
  },

  async rechazar(tipo, id, comentario) {
    await rpc('fn_rechazar', { p_tipo: tipo, p_id: id, p_comentario: comentario });
  },

  async devolver(tipo, id, comentario) {
    await rpc('fn_devolver', { p_tipo: tipo, p_id: id, p_comentario: comentario });
  },

  async cancelar(tipo, id, comentario) {
    await rpc('fn_cancelar', { p_tipo: tipo, p_id: id, p_comentario: comentario ?? null });
  },
};
