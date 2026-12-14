import type { LucideIcon } from 'lucide-react';
import { Armchair, BarChart3, Bus, CalendarDays, ClipboardCheck, FileText, Folders, GraduationCap, History, House, Users, Warehouse } from 'lucide-react';
import type { Rol } from '../../dominio/tipos';

export type Grupo = 'Inicio' | 'Solicitudes' | 'Flota' | 'Reportes' | 'Administración';
export const GRUPOS: Grupo[] = ['Inicio', 'Solicitudes', 'Flota', 'Reportes', 'Administración'];

import type { Tono } from '../../lib/acentos';

/** Color de cada grupo del menú (identifica la zona de un vistazo). */
export const TONO_GRUPO: Record<Grupo, Tono> = { Inicio: 'verde', Solicitudes: 'azul', Flota: 'cian', Reportes: 'violeta', 'Administración': 'rosa' };

export interface Enlace { a: string; texto: string; corto?: string; icono: LucideIcon; roles: Rol[]; grupo: Grupo }

const TODOS: Rol[] = ['jefe_departamento', 'vicerrectoria', 'servicios_generales', 'admin'];

export const ENLACES: Enlace[] = [
  { a: '/', texto: 'Inicio', icono: House, roles: TODOS, grupo: 'Inicio' },
  { a: '/aprobaciones', texto: 'Bandeja de aprobación', corto: 'Bandeja', icono: ClipboardCheck, roles: ['vicerrectoria'], grupo: 'Solicitudes' },
  { a: '/salidas', texto: 'Salidas de práctica', corto: 'Salidas', icono: Bus, roles: TODOS, grupo: 'Solicitudes' },
  { a: '/tutorias', texto: 'Tutorías y supervisiones', corto: 'Tutorías', icono: GraduationCap, roles: ['jefe_departamento', 'vicerrectoria', 'admin'], grupo: 'Solicitudes' },
  { a: '/flota', texto: 'Calendario de flota', corto: 'Calendario', icono: CalendarDays, roles: TODOS, grupo: 'Flota' },
  { a: '/flota/vehiculos', texto: 'Vehículos y bloqueos', corto: 'Vehículos', icono: Warehouse, roles: ['servicios_generales', 'admin'], grupo: 'Flota' },
  { a: '/flota/reservas', texto: 'Reservas de Servicios Generales', corto: 'Reservas', icono: Armchair, roles: ['servicios_generales', 'vicerrectoria', 'admin'], grupo: 'Flota' },
  { a: '/contratos', texto: 'Contratos de transporte', corto: 'Contratos', icono: FileText, roles: ['vicerrectoria', 'admin'], grupo: 'Flota' },
  { a: '/reportes', texto: 'Reportes y exportación', corto: 'Reportes', icono: BarChart3, roles: ['jefe_departamento', 'vicerrectoria', 'admin'], grupo: 'Reportes' },
  { a: '/admin/usuarios', texto: 'Usuarios', icono: Users, roles: ['admin'], grupo: 'Administración' },
  { a: '/admin/catalogos', texto: 'Catálogos y parámetros', corto: 'Catálogos', icono: Folders, roles: ['admin'], grupo: 'Administración' },
  { a: '/admin/auditoria', texto: 'Auditoría', icono: History, roles: ['admin'], grupo: 'Administración' },
];

/** Las cuatro pestañas de la barra inferior en móvil, según el rol; el resto queda en «Más» (HIG: tab-bars, máx. 5). */
export const BARRA_MOVIL: Record<Rol, string[]> = {
  jefe_departamento: ['/', '/salidas', '/tutorias', '/flota'],
  vicerrectoria: ['/', '/aprobaciones', '/salidas', '/flota'],
  servicios_generales: ['/', '/salidas', '/flota', '/flota/vehiculos'],
  admin: ['/', '/salidas', '/tutorias', '/flota'],
};

export const enlacesDe = (rol: Rol | undefined): Enlace[] => ENLACES.filter((e) => rol && e.roles.includes(rol));

/** Enlace activo: el más específico que coincide (p. ej. /flota/vehiculos no resalta /flota). */
export function rutaActiva(enlaces: Enlace[], pathname: string): string | undefined {
  const coincide = (a: string) => (a === '/' ? pathname === '/' : pathname === a || pathname.startsWith(a + '/'));
  return enlaces.filter((e) => coincide(e.a)).sort((x, y) => y.a.length - x.a.length)[0]?.a;
}
