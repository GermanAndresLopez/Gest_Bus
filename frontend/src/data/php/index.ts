// Implementación de los repositorios contra la API PHP (docs/api.md). Misma forma de datos que la de Supabase:
// la API devuelve snake_case y aquí solo se convierte a camelCase.
import type {
  AprobacionesRepo, AuditoriaRepo, AuthRepo, CatalogosRepo, FlotaRepo, NotificacionesRepo, Repositorios, ReportesRepo,
  SalidasRepo, TutoriasRepo, UsuariosRepo,
} from '../contratos';
import type {
  Bloqueo, Contrato, DatosPanel, EventoOcupacion, FilaComparativo, Notificacion, RegistroAuditoria, Recurso, ReservaSG, Salida,
  Tutoria, Usuario, Vehiculo,
} from '../../dominio/tipos';
import { aCamel, normalizar } from '../../dominio/utilidades';
import { ErrorNegocio } from '../errores';
import { api, sesion } from './cliente';

// ---------------------------------------------------------------- Autenticación
/** El enlace del correo trae ?token=...&correo=...: así se restablece la contraseña sin sesión. */
function datosRecuperacion(): { token: string; correo: string } | null {
  const p = new URLSearchParams(window.location.search);
  const token = p.get('token');
  const correo = p.get('correo');
  return token && correo ? { token, correo } : null;
}

/** El API guarda las preferencias como texto JSON: aquí pasan a objeto. */
function aUsuario(crudo: unknown): Usuario {
  const u = aCamel<Usuario>(crudo);
  if (typeof u.preferencias === 'string') { try { u.preferencias = JSON.parse(u.preferencias); } catch { u.preferencias = null; } }
  return u;
}

const authPhp: AuthRepo = {
  async iniciarSesion(correo, password) {
    const r = await api<{ token: string; usuario: unknown }>('POST', '/auth/login', { correo, password });
    sesion.guardar(r.token);
    sesion.avisar('activa');
    return aUsuario(r.usuario);
  },
  async cerrarSesion() {
    try { await api('POST', '/auth/logout'); } catch { /* el token pudo haber vencido */ }
    sesion.borrar();
  },
  async usuarioActual() {
    if (!sesion.token()) return null;
    try {
      const u = aUsuario(await api('GET', '/auth/me'));
      return u.activo ? u : null;
    } catch (e) {
      if (e instanceof ErrorNegocio && (e.codigo === 'AUTH' || e.codigo === 'NO_AUTORIZADO')) { sesion.borrar(); return null; }
      throw e;
    }
  },
  async recuperarPassword(correo) {
    await api('POST', '/auth/recuperar', { correo });
  },
  async actualizarPerfil(datos) {
    return aUsuario(await api('PUT', '/auth/perfil', datos));
  },
  async guardarPreferencias(prefs) {
    // Se envía como texto para que la conversión a snake_case no cambie los nombres de las claves.
    await api('PUT', '/auth/preferencias', { preferencias: JSON.stringify(prefs) });
  },
  async cambiarPassword(nueva, actual) {
    if (actual) {
      await api('POST', '/auth/cambiar-password', { actual, nueva });
      return;
    }
    const d = datosRecuperacion();
    if (!d) throw new ErrorNegocio('AUTH', 'El enlace de recuperación no es válido. Solicite uno nuevo.');
    await api('POST', '/auth/restablecer', { token: d.token, correo: d.correo, password: nueva });
  },
  alCambiarSesion(cb) {
    return sesion.suscribir(cb);
  },
};

// ---------------------------------------------------------------- Catálogos y usuarios
const PK: Partial<Record<Recurso, string>> = { festivos: 'fecha', parametros: 'clave' };

const catalogosPhp: CatalogosRepo = {
  async listar(recurso, filtros = {}) {
    return aCamel(await api<any[]>('GET', `/${recurso}`, undefined, filtros as any)) as any[];
  },
  async guardar(recurso, fila, esNuevo) {
    const datos: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fila)) if (v !== undefined) datos[k] = v === '' ? null : v;
    try {
      if (esNuevo) {
        if (!PK[recurso]) delete datos.id;
        return aCamel(await api('POST', `/${recurso}`, datos));
      }
      const clave = String(datos[PK[recurso] ?? 'id']);
      return aCamel(await api('PUT', `/${recurso}/${encodeURIComponent(clave)}`, datos));
    } catch (e) {
      if (e instanceof ErrorNegocio && e.codigo === 'DUPLICADO') throw new ErrorNegocio('DUPLICADO', 'Ya existe un registro con ese nombre (sin distinguir mayúsculas ni tildes).');
      throw e;
    }
  },
  async eliminar(recurso, clave) {
    await api('DELETE', `/${recurso}/${encodeURIComponent(clave)}`);
  },
  async vincularDocente(docenteId, programaId) {
    await api('POST', `/docentes/${encodeURIComponent(docenteId)}/programas`, { programa_id: programaId });
  },
  async quitarDocente(docenteId, programaId) {
    await api('DELETE', `/docentes/${encodeURIComponent(docenteId)}/programas/${encodeURIComponent(programaId)}`);
  },
  async buscarExistente(recurso, nombre, programaId) {
    const n = normalizar(nombre);
    if (recurso === 'asignaturas') {
      const filas = aCamel(await api<any[]>('GET', '/asignaturas', undefined, programaId ? { programa_id: programaId } : undefined)) as any[];
      return filas.find((a) => normalizar(a.nombre) === n) ?? null;
    }
    const filas = aCamel(await api<any[]>('GET', '/docentes')) as any[];
    return filas.find((d) => normalizar(d.nombreCompleto) === n) ?? null;
  },
};

const usuariosPhp: UsuariosRepo = {
  async listar() {
    return aCamel<Usuario[]>(await api('GET', '/usuarios'));
  },
  async guardar(u) {
    if (u.id) await api('PUT', `/usuarios/${u.id}`, u);
    else await api('POST', '/usuarios', u);
  },
};

// ---------------------------------------------------------------- Salidas, tutorías y aprobación
const salidasPhp: SalidasRepo = {
  async listar(filtros = {}) {
    return aCamel<Salida[]>(await api('GET', '/salidas', undefined, filtros as any));
  },
  async obtener(id) {
    return aCamel<Salida>(await api('GET', `/salidas/${id}`));
  },
  async guardar(payload) {
    const r = payload.id
      ? await api<any>('PUT', `/salidas/${payload.id}`, payload)
      : await api<any>('POST', '/salidas', payload);
    return { id: r.salida_id, estado: r.estado, alertas: aCamel(r.alertas ?? []) };
  },
  async alertas(payload) {
    return aCamel(await api('POST', '/salidas/alertas', payload));
  },
};

const tutoriasPhp: TutoriasRepo = {
  async listar(filtros = {}) {
    return aCamel<Tutoria[]>(await api('GET', '/tutorias', undefined, filtros as any));
  },
  async obtener(id) {
    return aCamel<Tutoria>(await api('GET', `/tutorias/${id}`));
  },
  async guardar(payload) {
    const r = payload.id
      ? await api<any>('PUT', `/tutorias/${payload.id}`, payload)
      : await api<any>('POST', '/tutorias', payload);
    return { id: r.tutoria_id, estado: r.estado, alertas: aCamel(r.alertas ?? []) };
  },
  async alertas(p) {
    const r = await api<any>('POST', '/tutorias/alertas', p);
    return { alertas: aCamel(r.alertas ?? []) };
  },
};

const ruta = (tipo: 'salida' | 'tutoria') => (tipo === 'salida' ? 'salidas' : 'tutorias');

const aprobacionesPhp: AprobacionesRepo = {
  async detalle(tipo, id) {
    return aCamel(await api('GET', `/aprobaciones/${tipo}/${id}`));
  },
  async aprobarSalida(id, vehiculos, tipoTransporte, comentario) {
    await api('POST', `/salidas/${id}/aprobar`, { vehiculos, tipoTransporte, comentario: comentario ?? null });
  },
  async aprobarTutoria(id, comentario) {
    await api('POST', `/tutorias/${id}/aprobar`, { comentario: comentario ?? null });
  },
  async rechazar(tipo, id, comentario) {
    await api('POST', `/${ruta(tipo)}/${id}/rechazar`, { comentario });
  },
  async devolver(tipo, id, comentario) {
    await api('POST', `/${ruta(tipo)}/${id}/devolver`, { comentario });
  },
  async cancelar(tipo, id, comentario) {
    await api('POST', `/${ruta(tipo)}/${id}/cancelar`, { comentario: comentario ?? null });
  },
};

// ---------------------------------------------------------------- Flota
function aEventos(filas: any[]): EventoOcupacion[] {
  return filas.map((e) => ({
    id: `${e.origen}-${e.id}`, vehiculoId: e.vehiculo_id, vehiculoNombre: e.vehiculo_nombre, origen: e.origen,
    descripcion: e.descripcion, desde: e.desde, finViaje: e.fin_viaje, hasta: e.hasta, salidaId: e.salida_id ?? null, estudiantes: e.estudiantes ?? null,
  }));
}

const flotaPhp: FlotaRepo = {
  async vehiculos() {
    return aCamel<Vehiculo[]>(await api('GET', '/vehiculos'));
  },
  async guardarVehiculo(v) {
    if (v.id) await api('PUT', `/vehiculos/${v.id}`, v);
    else await api('POST', '/vehiculos', v);
  },
  async bloqueos() {
    return aCamel<Bloqueo[]>(await api('GET', '/bloqueos'));
  },
  async guardarBloqueo(b) {
    await api('POST', '/bloqueos', b);
  },
  async eliminarBloqueo(id) {
    await api('DELETE', `/bloqueos/${id}`);
  },
  async reservas() {
    return aCamel<ReservaSG[]>(await api('GET', '/reservas-sg'));
  },
  async guardarReserva(r) {
    const res = r.id ? await api<any>('PUT', `/reservas-sg/${r.id}`, r) : await api<any>('POST', '/reservas-sg', r);
    return { id: res.reserva_id, estado: res.estado };
  },
  async aprobarReserva(id, vehiculos) {
    await api('POST', `/reservas-sg/${id}/aprobar`, { vehiculos });
  },
  async cancelarReserva(id) {
    await api('POST', `/reservas-sg/${id}/cancelar`);
  },
  async ocupacion(desdeIso, hastaIso) {
    return aEventos(await api<any[]>('GET', '/flota/ocupacion', undefined, { desde: desdeIso, hasta: hastaIso }));
  },
  async disponibilidad(rangos, personas) {
    return aCamel(await api('POST', '/flota/disponibilidad', { rangos, personas }));
  },
  async contratos() {
    return aCamel<Contrato[]>(await api('GET', '/contratos'));
  },
  async guardarContrato(c) {
    if (c.id) await api('PUT', `/contratos/${c.id}`, c);
    else await api('POST', '/contratos', c);
  },
  async activarContrato(id, activo) {
    await api('POST', `/contratos/${id}/${activo ? 'activar' : 'desactivar'}`);
  },
};

// ---------------------------------------------------------------- Reportes, notificaciones y auditoría
const reportesPhp: ReportesRepo = {
  async exportacionSalidas(periodoId, estados) {
    return aCamel<Salida[]>(await api('GET', '/reportes/exportacion/salidas', undefined, { periodoId, estados }));
  },
  async exportacionTutorias(periodoId, estados) {
    return aCamel<Tutoria[]>(await api('GET', '/reportes/exportacion/tutorias', undefined, { periodoId, estados }));
  },
  async comparativo(periodoA, periodoB) {
    return aCamel<FilaComparativo[]>(await api('GET', '/reportes/comparativo', undefined, { periodoA, periodoB }));
  },
  async panel() {
    const r = await api<any>('GET', '/panel');
    return {
      pendientes: r.pendientes,
      proximas: aCamel<Salida[]>(r.proximas ?? []),
      ocupacionSemana: aEventos(r.ocupacion_semana ?? []),
      polizasPorActivar: r.polizas_por_activar,
      conductorAdicional: r.conductor_adicional,
    } as DatosPanel;
  },
};

const notificacionesPhp: NotificacionesRepo = {
  async listar(soloNoLeidas = false) {
    return aCamel<Notificacion[]>(await api('GET', '/notificaciones', undefined, soloNoLeidas ? { leida: 'false' } : undefined));
  },
  async marcarLeida(id) {
    await api('POST', `/notificaciones/${id}/leer`);
  },
  async marcarTodas() {
    await api('POST', '/notificaciones/leer-todas');
  },
  /** Polling cada 60 s (en Supabase se usa Realtime). */
  suscribir(_usuarioId, cb) {
    const t = window.setInterval(cb, 60_000);
    return () => window.clearInterval(t);
  },
};

const auditoriaPhp: AuditoriaRepo = {
  async listar({ tabla, desde, hasta, limite = 200, desplazamiento = 0 }) {
    const filas = await api<any[]>('GET', '/auditoria', undefined, { tabla, desde, hasta, limite, desplazamiento });
    return filas.map((f): RegistroAuditoria => ({
      id: f.id, usuarioId: f.usuario_id, usuarioNombre: f.usuario_nombre, accion: f.accion, tabla: f.tabla,
      registroId: f.registro_id, detalle: f.detalle, createdAt: f.created_at,
    }));
  },
};

export function crearRepositoriosPhp(): Repositorios {
  return {
    auth: authPhp,
    catalogos: catalogosPhp,
    usuarios: usuariosPhp,
    salidas: salidasPhp,
    tutorias: tutoriasPhp,
    aprobaciones: aprobacionesPhp,
    flota: flotaPhp,
    reportes: reportesPhp,
    notificaciones: notificacionesPhp,
    auditoria: auditoriaPhp,
  };
}
