import type { Repositorios } from '../contratos';
import { authSupabase } from './auth';
import { auditoriaSupabase, catalogosSupabase, usuariosSupabase } from './catalogos';
import { aprobacionesSupabase, salidasSupabase, tutoriasSupabase } from './solicitudes';
import { flotaSupabase } from './flota';
import { notificacionesSupabase, reportesSupabase } from './reportes';

export function crearRepositoriosSupabase(): Repositorios {
  return {
    auth: authSupabase,
    catalogos: catalogosSupabase,
    usuarios: usuariosSupabase,
    salidas: salidasSupabase,
    tutorias: tutoriasSupabase,
    aprobaciones: aprobacionesSupabase,
    flota: flotaSupabase,
    reportes: reportesSupabase,
    notificaciones: notificacionesSupabase,
    auditoria: auditoriaSupabase,
  };
}
