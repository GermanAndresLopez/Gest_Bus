import { fmtFechaHora } from '../dominio/fechas';

/** Traduce los registros de auditoría (tabla + INSERT/UPDATE/DELETE + antes/después) a frases y cambios que cualquiera entienda. */

interface Entidad { nombre: string; art: 'un' | 'una'; /** Nombre del tipo para el filtro. */ etiqueta: string }
export const ENTIDADES: Record<string, Entidad> = {
  salida: { nombre: 'solicitud de salida de práctica', art: 'una', etiqueta: 'Salidas de práctica' },
  tutoria: { nombre: 'solicitud de tutoría o supervisión', art: 'una', etiqueta: 'Tutorías y supervisiones' },
  reserva_sg: { nombre: 'reserva de Servicios Generales', art: 'una', etiqueta: 'Reservas de Servicios Generales' },
  asignacion_vehiculo: { nombre: 'asignación de vehículo', art: 'una', etiqueta: 'Asignaciones de vehículos' },
  bloqueo_vehiculo: { nombre: 'bloqueo de vehículo', art: 'un', etiqueta: 'Bloqueos de vehículos' },
  contrato_transporte: { nombre: 'contrato de transporte', art: 'un', etiqueta: 'Contratos de transporte' },
  vehiculo: { nombre: 'vehículo', art: 'un', etiqueta: 'Vehículos' },
  perfil: { nombre: 'usuario', art: 'un', etiqueta: 'Usuarios' },
  usuarios: { nombre: 'usuario', art: 'un', etiqueta: 'Usuarios' },
  usuario_programa: { nombre: 'programa de un usuario', art: 'un', etiqueta: 'Programas de usuarios' },
  parametro: { nombre: 'parámetro del sistema', art: 'un', etiqueta: 'Parámetros' },
  periodo_academico: { nombre: 'periodo académico', art: 'un', etiqueta: 'Periodos académicos' },
  facultad: { nombre: 'facultad', art: 'una', etiqueta: 'Facultades' },
  programa: { nombre: 'programa', art: 'un', etiqueta: 'Programas' },
  asignatura: { nombre: 'asignatura', art: 'una', etiqueta: 'Asignaturas' },
  docente: { nombre: 'docente', art: 'un', etiqueta: 'Docentes' },
  docente_programa: { nombre: 'programa de un docente', art: 'un', etiqueta: 'Programas de docentes' },
  departamento: { nombre: 'departamento', art: 'un', etiqueta: 'Departamentos' },
  ciudad: { nombre: 'ciudad', art: 'una', etiqueta: 'Ciudades' },
  horario_laboral: { nombre: 'horario laboral', art: 'un', etiqueta: 'Horario laboral' },
  festivo: { nombre: 'día festivo', art: 'un', etiqueta: 'Festivos' },
  observacion_predefinida: { nombre: 'observación predefinida', art: 'una', etiqueta: 'Observaciones predefinidas' },
};
const entidad = (t: string): Entidad => ENTIDADES[t] ?? { nombre: t.replace(/_/g, ' '), art: 'un', etiqueta: t.replace(/_/g, ' ') };
export const OPCIONES_TABLA = Object.entries(ENTIDADES).filter(([k]) => k !== 'usuarios').map(([value, e]) => ({ value, label: e.etiqueta }));

const CAMPOS: Record<string, string> = {
  nombre: 'Nombre', correo: 'Correo', rol: 'Rol', activo: 'Activo', estado: 'Estado', objetivo: 'Objetivo', lugar: 'Lugar', motivo: 'Motivo',
  descripcion: 'Descripción', placa: 'Placa', tipo: 'Tipo', capacidad_total: 'Capacidad total', capacidad_util: 'Capacidad útil',
  num_estudiantes: 'Número de estudiantes', num_docentes: 'Número de docentes', num_personas: 'Número de personas',
  requiere_transporte_institucional: 'Pide transporte institucional', tipo_transporte: 'Tipo de transporte', requiere_conductor_adicional: 'Conductor adicional',
  requiere_poliza: 'Requiere póliza', num_docentes_viaticos: 'Docentes con viáticos', inscripcion_por_estudiante: 'Inscripción por estudiante',
  observacion_libre: 'Otra observación', comentario_revision: 'Comentario de la revisión', fecha_revision: 'Fecha de revisión',
  fecha_hora_salida: 'Salida', fecha_hora_regreso: 'Regreso', fecha_salida: 'Salida', fecha_regreso: 'Regreso', duracion_dias: 'Duración (días)', medio_transporte: 'Medio de transporte',
  desde: 'Desde', hasta: 'Hasta', fecha: 'Fecha', valor: 'Valor', clave: 'Parámetro', texto: 'Texto', numero: 'Número', empresa: 'Empresa',
  fecha_inicio: 'Inicio', fecha_fin: 'Fin', vigente: 'Vigente', codigo: 'Código', primer_nombre: 'Primer nombre', segundo_nombre: 'Segundo nombre',
  primer_apellido: 'Primer apellido', segundo_apellido: 'Segundo apellido', identificacion: 'Identificación', telefono: 'Teléfono', region_caribe: 'Región Caribe',
  hora_inicio: 'Hora de inicio', hora_fin: 'Hora de fin', dia_semana: 'Día de la semana', motivo_bloqueo: 'Motivo', requiere_valor: 'Pide un valor',
};
const ESTADOS: Record<string, string> = { registrada: 'Registrada', aprobada: 'Aprobada', rechazada: 'Rechazada', devuelta: 'Devuelta', cancelada: 'Cancelada' };
const VALORES: Record<string, string> = {
  ...ESTADOS, propio: 'Bus de la universidad', externo: 'Transporte externo', ninguno: 'Ninguno', bus: 'Bus', buseta: 'Buseta', terrestre: 'Terrestre', aereo: 'Aéreo',
  admin: 'Administrador', jefe_departamento: 'Jefe de departamento', vicerrectoria: 'Vicerrectoría', servicios_generales: 'Servicios Generales',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OCULTOS = new Set(['id', 'created_at', 'updated_at', 'creado_por', 'revisado_por', 'password', 'password_hash', 'remember_token', 'usuario_id']);
const bonito = (k: string) => { const t = k.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const etiquetaCampo = (k: string) => CAMPOS[k] ?? bonito(k);

function valorLegible(k: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'number') return String(v).replace('.', ',');
  if (typeof v === 'string') {
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtFechaHora(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/');
    return VALORES[v] ?? v;
  }
  if (Array.isArray(v)) return v.length ? v.map((x) => valorLegible(k, x)).join(', ') : '—';
  return '—';
}

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const visible = (k: string, v: unknown) => !OCULTOS.has(k) && !k.endsWith('_id') && !(typeof v === 'string' && UUID.test(v)) && !esObj(v);

export interface Cambio { campo: string; antes: string; despues: string }
export interface AuditoriaLegible { verbo: string; resto: string; seccion: string; cambios: Cambio[]; /** Para INSERT/DELETE: los datos del registro. */ datos: boolean }

export function describirAuditoria(r: { accion: string; tabla: string; detalle: unknown }): AuditoriaLegible {
  const e = entidad(r.tabla);
  const d = esObj(r.detalle) ? r.detalle : {};
  const antes = esObj(d.antes) ? d.antes : {};
  const despues = esObj(d.despues) ? d.despues : {};
  const base = r.accion === 'DELETE' ? antes : despues;
  const nombreDe = (o: Obj) => {
    const n = o.nombre ?? o.motivo ?? o.lugar ?? o.objetivo ?? o.placa ?? o.clave ?? o.titulo;
    return typeof n === 'string' && n.trim() ? `«${n.trim().length > 70 ? `${n.trim().slice(0, 70)}…` : n.trim()}»` : '';
  };
  const objeto = `${e.art === 'una' ? 'la' : 'el'} ${e.nombre} ${nombreDe(base) || nombreDe(antes)}`.trim();
  const nuevo = `${e.art} ${e.nombre} ${nombreDe(base)}`.trim();

  let cambios: Cambio[] = [];
  let datos = false;
  if (r.accion === 'UPDATE') {
    const claves = new Set([...Object.keys(antes), ...Object.keys(despues)]);
    cambios = [...claves].filter((k) => visible(k, despues[k] ?? antes[k]) && JSON.stringify(antes[k]) !== JSON.stringify(despues[k]))
      .map((k) => ({ campo: etiquetaCampo(k), antes: valorLegible(k, antes[k]), despues: valorLegible(k, despues[k]) }));
  } else {
    datos = true;
    cambios = Object.entries(base).filter(([k, v]) => visible(k, v) && v !== null && v !== '')
      .map(([k, v]) => ({ campo: etiquetaCampo(k), antes: '', despues: valorLegible(k, v) }));
  }

  let verbo = r.accion === 'INSERT' ? 'Creó' : r.accion === 'DELETE' ? 'Eliminó' : 'Modificó';
  let resto = r.accion === 'INSERT' ? nuevo : objeto;
  if (r.accion === 'UPDATE') {
    const est = despues.estado;
    if (est !== antes.estado && typeof est === 'string' && ['salida', 'tutoria', 'reserva_sg'].includes(r.tabla)) {
      verbo = ({ aprobada: 'Aprobó', rechazada: 'Rechazó', devuelta: 'Devolvió', cancelada: 'Canceló', registrada: 'Registró de nuevo' } as Record<string, string>)[est] ?? 'Cambió el estado de';
      resto = objeto;
    } else if (typeof despues.activo === 'boolean' && despues.activo !== antes.activo && cambios.length === 1) {
      verbo = despues.activo ? 'Activó' : 'Desactivó';
    } else if (cambios.length === 1) {
      resto = `${objeto}: ${cambios[0].campo.toLowerCase()}`;
    }
  }
  if (r.tabla === 'salida' && r.accion === 'INSERT') { verbo = 'Registró'; resto = `${nuevo}`; }
  if (r.tabla === 'tutoria' && r.accion === 'INSERT') { verbo = 'Registró'; resto = `${nuevo}`; }
  if (r.tabla === 'reserva_sg' && r.accion === 'INSERT') { verbo = 'Hizo'; resto = `${nuevo}`; }
  return { verbo, resto, seccion: e.etiqueta, cambios, datos };
}
