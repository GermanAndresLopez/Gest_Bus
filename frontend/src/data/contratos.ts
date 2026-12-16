// Contratos de la capa de datos. Los componentes SOLO dependen de estas interfaces;
// `data/supabase/*` y `data/php/*` las implementan y `data/index.ts` elige según VITE_BACKEND.
import type {
  AlertasPayload, Bloqueo, Contrato, DatosPanel, DetalleAprobacion, EstadoSolicitud, EventoOcupacion,
  FilaComparativo, FiltrosSolicitudes, Notificacion, RegistroAuditoria, Recurso, ReservaSG, ResultadoAlertas,
  ResultadoGuardado, Salida, SalidaPayload, Tutoria, TutoriaPayload, TipoSolicitud, Usuario, Vehiculo, Rol,
} from '../dominio/tipos';

export interface AuthRepo {
  iniciarSesion(correo: string, password: string): Promise<Usuario>;
  cerrarSesion(): Promise<void>;
  usuarioActual(): Promise<Usuario | null>;
  recuperarPassword(correo: string): Promise<void>;
  /** Establece una nueva contraseña (tras el enlace de recuperación o desde "cambiar contraseña"). */
  cambiarPassword(nueva: string, actual?: string): Promise<void>;
  /** El propio usuario corrige su nombre y su correo. Devuelve el usuario ya actualizado. */
  actualizarPerfil(datos: { nombre: string; correo: string }): Promise<Usuario>;
  /** Guarda las preferencias de la cuenta (tema, texto, accesibilidad) para cualquier dispositivo. */
  guardarPreferencias(prefs: { tema: string; texto: string; sinMovimiento: boolean; daltonismo: boolean }): Promise<void>;
  /** Avisa cuando cambia la sesión. Devuelve la función para cancelar. */
  alCambiarSesion(cb: (evento: 'cerrada' | 'recuperacion' | 'activa') => void): () => void;
}

export type FiltrosCatalogo = Record<string, string | boolean | undefined>;

export interface CatalogosRepo {
  listar<T = any>(recurso: Recurso, filtros?: FiltrosCatalogo): Promise<T[]>;
  /** Crea (sin id/clave existente) o actualiza. Lanza ErrorNegocio('DUPLICADO') si el nombre ya existe. */
  guardar<T = any>(recurso: Recurso, fila: Record<string, unknown>, esNuevo: boolean): Promise<T>;
  eliminar(recurso: Recurso, clave: string): Promise<void>;
  /** Busca duplicados sin distinguir tildes ni mayúsculas (para "crear si no existe"). */
  buscarExistente(recurso: 'asignaturas' | 'docentes', nombre: string, programaId?: string): Promise<any | null>;
  /** Agrega un docente existente a la lista de un programa (un docente puede estar en varios). */
  vincularDocente(docenteId: string, programaId: string): Promise<void>;
  /** Quita un docente de la lista de un programa (no lo elimina). */
  quitarDocente(docenteId: string, programaId: string): Promise<void>;
}

export interface UsuariosRepo {
  listar(): Promise<Usuario[]>;
  guardar(u: { id?: string; nombre: string; correo: string; rol: Rol; activo: boolean; programas: string[]; password?: string }): Promise<void>;
}

export interface SalidasRepo {
  listar(filtros?: FiltrosSolicitudes): Promise<Salida[]>;
  obtener(id: string): Promise<Salida>;
  guardar(payload: SalidaPayload): Promise<ResultadoGuardado>;
  alertas(payload: AlertasPayload): Promise<ResultadoAlertas>;
}

export interface TutoriasRepo {
  listar(filtros?: FiltrosSolicitudes): Promise<Tutoria[]>;
  obtener(id: string): Promise<Tutoria>;
  guardar(payload: TutoriaPayload): Promise<ResultadoGuardado>;
  alertas(p: { tutoriaId?: string | null; docenteId: string; fechaSalida: string; fechaRegreso: string }): Promise<{ alertas: ResultadoAlertas['alertas'] }>;
}

export interface AprobacionesRepo {
  detalle(tipo: TipoSolicitud, id: string): Promise<DetalleAprobacion>;
  aprobarSalida(id: string, vehiculos: string[], tipoTransporte: string, comentario?: string): Promise<void>;
  aprobarTutoria(id: string, comentario?: string): Promise<void>;
  rechazar(tipo: TipoSolicitud, id: string, comentario: string): Promise<void>;
  devolver(tipo: TipoSolicitud, id: string, comentario: string): Promise<void>;
  cancelar(tipo: TipoSolicitud, id: string, comentario?: string): Promise<void>;
}

export interface DisponibilidadResultado {
  capacidadFlotaUtil: number;
  suficiente: boolean;
  rangos: { desde: string; hasta: string; ocupadoHasta: string; suficiente: boolean; capacidadLibre: number;
    vehiculosLibres: { id: string; nombre: string; capacidadUtil: number }[]; ocupaciones: any[] }[];
}

export interface FlotaRepo {
  vehiculos(): Promise<Vehiculo[]>;
  guardarVehiculo(v: Partial<Vehiculo> & { nombre: string }): Promise<void>;
  bloqueos(): Promise<Bloqueo[]>;
  guardarBloqueo(b: { vehiculoId: string; desde: string; hasta: string; motivo: string }): Promise<void>;
  eliminarBloqueo(id: string): Promise<void>;
  reservas(): Promise<ReservaSG[]>;
  guardarReserva(r: { id?: string | null; motivo: string; descripcion: string | null; ciudadId: string | null; numPersonas: number;
    fechaHoraSalida: string; fechaHoraRegreso: string; vehiculos: string[] }): Promise<{ id: string; estado: string }>;
  aprobarReserva(id: string, vehiculos: string[]): Promise<void>;
  cancelarReserva(id: string): Promise<void>;
  ocupacion(desdeIso: string, hastaIso: string): Promise<EventoOcupacion[]>;
  disponibilidad(rangos: { desde: string; hasta: string }[], personas: number): Promise<DisponibilidadResultado>;
  contratos(): Promise<Contrato[]>;
  guardarContrato(c: Partial<Contrato> & { proveedor: string }): Promise<void>;
  activarContrato(id: string, activo: boolean): Promise<void>;
}

export interface FilaExportSalida {
  facultad: string; programa: string; asignatura: string; ciudad: string; lugar: string; numEstudiantes: number;
  docentes: string; objetivo: string; fechaSalida: string; fechaRegreso: string; duracion: string; observaciones: string;
  facultadOrden: string;
}
export interface FilaExportTutoria {
  facultad: string; docente: string; programa: string; asignatura: string; ciudad: string; lugar: string;
  estudiantes: string; fechaSalida: string; fechaRegreso: string; duracion: string; observaciones: string;
}

export interface ReportesRepo {
  /** Filas planas (una por salida y programa) para armar el Excel oficial en el frontend. */
  exportacionSalidas(periodoId: string, estados: EstadoSolicitud[]): Promise<Salida[]>;
  exportacionTutorias(periodoId: string, estados: EstadoSolicitud[]): Promise<Tutoria[]>;
  comparativo(periodoA: string, periodoB: string): Promise<FilaComparativo[]>;
  panel(rol: Rol, usuarioId: string): Promise<DatosPanel>;
}

export interface NotificacionesRepo {
  listar(soloNoLeidas?: boolean): Promise<Notificacion[]>;
  marcarLeida(id: string): Promise<void>;
  marcarTodas(): Promise<void>;
  /** Realtime (Supabase) o polling cada 60 s (PHP). Devuelve la función para cancelar. */
  suscribir(usuarioId: string, cb: () => void): () => void;
}

export interface AuditoriaRepo {
  listar(f: { tabla?: string; desde?: string; hasta?: string; limite?: number; desplazamiento?: number }): Promise<RegistroAuditoria[]>;
}

export interface Repositorios {
  auth: AuthRepo;
  catalogos: CatalogosRepo;
  usuarios: UsuariosRepo;
  salidas: SalidasRepo;
  tutorias: TutoriasRepo;
  aprobaciones: AprobacionesRepo;
  flota: FlotaRepo;
  reportes: ReportesRepo;
  notificaciones: NotificacionesRepo;
  auditoria: AuditoriaRepo;
}
