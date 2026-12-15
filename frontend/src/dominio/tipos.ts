// Tipos del dominio, compartidos por las dos implementaciones de backend (Supabase y PHP).
// Los nombres de campo van en camelCase; la capa de datos convierte desde/hacia snake_case.

export type Rol = 'jefe_departamento' | 'vicerrectoria' | 'servicios_generales' | 'admin';
export type EstadoSolicitud = 'registrada' | 'aprobada' | 'rechazada' | 'devuelta' | 'cancelada';
export type TipoTransporte = 'propio' | 'externo' | 'ninguno';
export type MedioTransporte = 'aereo' | 'terrestre';
export type NivelAlerta = 'roja' | 'amarilla' | 'azul';
export type TipoSolicitud = 'salida' | 'tutoria';

export interface Usuario {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
  programas: string[]; // ids de programa
  /** Preferencias de la cuenta (tema, texto, accesibilidad); null si nunca las guardó. */
  preferencias?: { tema?: 'claro' | 'oscuro' | 'sistema'; texto?: 'normal' | 'grande' | 'extra'; sinMovimiento?: boolean; daltonismo?: boolean } | null;
}

// ---------- Catálogos ----------
export interface Periodo { id: string; nombre: string; fechaInicio: string; fechaFin: string; activo: boolean }
export interface Facultad { id: string; nombre: string; sigla: string | null; activo: boolean }
export interface Programa { id: string; facultadId: string; nombre: string; nivel: 'pregrado' | 'especializacion' | 'maestria'; activo: boolean }
export interface Asignatura { id: string; programaId: string; codigo: string | null; nombre: string; activo: boolean }
export interface Docente { id: string; nombreCompleto: string; primerNombre?: string | null; segundoNombre?: string | null; primerApellido?: string | null; segundoApellido?: string | null; identificacion: string | null; correo: string | null; programaId: string | null; /** Programas en cuyas listas aparece (un docente puede estar en varios). */ programaIds?: string[]; activo: boolean }
export interface Departamento { id: string; nombre: string; regionCaribe: boolean }
export interface Ciudad { id: string; departamentoId: string; nombre: string }
export interface Observacion {
  id: string; clave: string; aplicaA: TipoSolicitud; texto: string;
  requiereValor: boolean; tipoValor: 'entero' | 'moneda' | null; orden: number; activo: boolean;
}
export interface Parametro { clave: string; valor: string; descripcion: string | null }
export interface FranjaHorario { id: string; diaSemana: number; horaInicio: string; horaFin: string }
export interface Festivo { fecha: string; descripcion: string }

export type Recurso =
  | 'periodos' | 'facultades' | 'programas' | 'asignaturas' | 'docentes' | 'departamentos'
  | 'ciudades' | 'observaciones' | 'festivos' | 'horario-laboral' | 'parametros';

// ---------- Flota ----------
export interface Vehiculo {
  id: string; nombre: string; placa: string; tipo: 'bus' | 'buseta';
  capacidadTotal: number; capacidadUtil: number; activo: boolean;
}
export interface Contrato {
  id: string; proveedor: string; numero: string; objeto: string; valor: number;
  fechaInicio: string; fechaFin: string; activo: boolean;
}
export interface Bloqueo { id: string; vehiculoId: string; vehiculoNombre?: string; desde: string; hasta: string; motivo: string }
export interface ReservaSG {
  id: string; motivo: string; descripcion: string | null; ciudadId: string | null; ciudadNombre?: string | null;
  numPersonas: number; fechaHoraSalida: string; fechaHoraRegreso: string;
  estado: 'registrada' | 'aprobada' | 'rechazada' | 'cancelada'; vehiculos: string[];
}
export interface EventoOcupacion {
  id: string; vehiculoId: string; vehiculoNombre: string; origen: 'salida' | 'reserva_sg' | 'bloqueo';
  descripcion: string; desde: string; finViaje: string; hasta: string;
  /** Id de la salida (solo origen «salida»); el `id` del evento es el de la asignación del vehículo. */
  salidaId?: string | null;
  /** Estudiantes de la salida (solo origen «salida»). */
  estudiantes?: number | null;
}

// ---------- Salidas ----------
export interface FechaSalida { id?: string; fechaHoraSalida: string; fechaHoraRegreso: string }
export interface ObservacionValor { observacionId: string; valor: string | null }

export interface AsignacionVehiculo {
  vehiculoId: string; vehiculoNombre: string; salidaFechaId: string; ocupadoDesde: string; ocupadoHasta: string;
}

/** Datos del lugar de la práctica, calculados al registrar (dirección, coordenadas, distancia y tiempo en bus desde Valledupar). */
export interface LugarDetalle {
  direccion?: string | null;
  lat?: number | null;
  lng?: number | null;
  km?: number | null;
  minutos?: number | null;
  /** Escrito a mano por el usuario (sin sugerencia del mapa). */
  manual?: boolean;
  /** La ruta se calculó hasta el centro de la ciudad, no hasta el lugar exacto. */
  aproximado?: boolean;
}

export interface Salida {
  id: string;
  periodoId: string;
  estado: EstadoSolicitud;
  creadoPor: string;
  creadoPorNombre: string | null;
  objetivo: string;
  lugar: string;
  lugarDetalle?: LugarDetalle | null;
  numEstudiantes: number;
  numDocentes: number;
  requiereTransporteInstitucional: boolean;
  tipoTransporte: TipoTransporte;
  contratoId: string | null;
  requiereConductorAdicional: boolean;
  requierePoliza: boolean;
  numDocentesViaticos: number | null;
  inscripcionPorEstudiante: number | null;
  observacionLibre: string | null;
  comentarioRevision: string | null;
  fechaRevision: string | null;
  createdAt: string;
  programas: { id: string; nombre: string; facultadId: string; facultadNombre: string; facultadSigla: string | null }[];
  asignaturas: { id: string; nombre: string }[];
  docentes: { id: string; nombreCompleto: string }[];
  ciudades: { id: string; nombre: string; departamentoId: string; departamentoNombre: string; regionCaribe: boolean }[];
  fechas: FechaSalida[];
  observaciones: (ObservacionValor & { texto: string; clave: string })[];
  asignaciones: AsignacionVehiculo[];
}

export interface SalidaPayload {
  id?: string | null;
  programas: string[];
  asignaturas: string[];
  docentes: string[];
  ciudades: string[];
  lugar: string;
  lugarDetalle?: LugarDetalle | null;
  objetivo: string;
  numEstudiantes: number;
  requiereTransporteInstitucional: boolean;
  tipoTransporte: TipoTransporte;
  observaciones: ObservacionValor[];
  observacionLibre: string | null;
  fechas: { fechaHoraSalida: string; fechaHoraRegreso: string }[];
}

export interface FiltrosSolicitudes {
  estado?: EstadoSolicitud | '';
  periodoId?: string;
  facultadId?: string;
  programaId?: string;
  desde?: string; // yyyy-MM-dd
  hasta?: string;
}

// ---------- Alertas ----------
export interface Ocupacion { vehiculo_id?: string; vehiculoId?: string; vehiculoNombre?: string; origen: string; descripcion: string; desde: string; hasta: string }
export interface Alerta {
  nivel: NivelAlerta;
  codigo: string;
  mensaje: string;
  ocupaciones?: Ocupacion[];
  cruces?: unknown[];
}
export interface ResultadoAlertas {
  alertas: Alerta[];
  transportePropioPermitido: boolean;
  transporteExternoDisponible: boolean;
  contratoId: string | null;
  vehiculosNecesarios: number | null;
  capacidadFlotaUtil: number;
  requiereConductorAdicional: boolean;
}
export interface AlertasPayload {
  salidaId?: string | null;
  programas: string[];
  ciudades: string[];
  numEstudiantes: number;
  numDocentes: number;
  requiereTransporteInstitucional: boolean;
  fechas: { fechaHoraSalida: string; fechaHoraRegreso: string }[];
}

export interface ResultadoGuardado { id: string; estado: EstadoSolicitud; alertas: Alerta[] }

// ---------- Tutorías ----------
export interface Tutoria {
  id: string;
  periodoId: string;
  estado: EstadoSolicitud;
  creadoPor: string;
  creadoPorNombre: string | null;
  programaId: string;
  programaNombre: string;
  facultadId: string;
  facultadNombre: string;
  facultadSigla: string | null;
  asignaturaId: string;
  asignaturaNombre: string;
  docenteId: string;
  docenteNombre: string;
  ciudades: { id: string; nombre: string }[];
  lugar: string;
  estudiantes: { nombre: string; identificacion: string | null }[];
  fechaSalida: string;
  fechaRegreso: string;
  duracionDias: number;
  medioTransporte: MedioTransporte;
  observaciones: (ObservacionValor & { texto: string; clave: string })[];
  observacionLibre: string | null;
  comentarioRevision: string | null;
  createdAt: string;
}
export interface TutoriaPayload {
  id?: string | null;
  programaId: string;
  asignaturaId: string;
  docenteId: string;
  ciudades: string[];
  lugar: string;
  estudiantes: { nombre: string; identificacion: string | null }[];
  fechaSalida: string;
  fechaRegreso: string;
  duracionDias: number;
  medioTransporte: MedioTransporte;
  observaciones: ObservacionValor[];
  observacionLibre: string | null;
}

// ---------- Aprobación ----------
export interface Competidor {
  salidaId: string; registradaEl: string; programas: string | null; numPersonas: number;
  fechas: { fechaHoraSalida: string; fechaHoraRegreso: string }[];
}
export interface DetalleAprobacion {
  tipo: TipoSolicitud;
  registradaEl: string;
  alertas: Alerta[];
  transporteExternoDisponible: boolean;
  contratoId: string | null;
  requiereConductorAdicional: boolean;
  competidores: Competidor[];
  vehiculosSugeridos: string[];
}

// ---------- Notificaciones y auditoría ----------
export interface Notificacion {
  id: string; titulo: string; mensaje: string; tipo: string;
  referenciaTipo: string | null; referenciaId: string | null; leida: boolean; createdAt: string;
}
export interface RegistroAuditoria {
  id: string; usuarioId: string | null; usuarioNombre: string | null; accion: string; tabla: string;
  registroId: string | null; detalle: unknown; createdAt: string;
}

// ---------- Reportes ----------
export interface FilaComparativo { facultad: string; programa: string; periodoA: number; periodoB: number; diferencia: number }
export interface DatosPanel {
  pendientes: number;
  proximas: Salida[];
  ocupacionSemana: EventoOcupacion[];
  polizasPorActivar: number;
  conductorAdicional: number;
}
