import type { NotificacionesRepo, ReportesRepo } from '../contratos';
import type { DatosPanel, FilaComparativo, Notificacion } from '../../dominio/tipos';
import { aCamel } from '../../dominio/utilidades';
import { ok, supabase } from './cliente';
import { consultarSalidas, consultarTutorias } from './solicitudes';
import { flotaSupabase } from './flota';

export const reportesSupabase: ReportesRepo = {
  exportacionSalidas: (periodoId, estados) => consultarSalidas({ periodoId }, estados),
  exportacionTutorias: (periodoId, estados) => consultarTutorias({ periodoId }, estados),

  async comparativo(periodoA, periodoB) {
    const programas = ok(await supabase.from('programa').select('id,nombre,facultad(nombre)').order('nombre')) as any[];
    const filas = ok(await supabase.from('salida_programa')
      .select('programa_id, salida!inner(periodo_id, estado)')
      .eq('salida.estado', 'aprobada')
      .in('salida.periodo_id', [periodoA, periodoB])) as any[];

    const cuenta = new Map<string, { a: number; b: number }>();
    for (const f of filas) {
      const c = cuenta.get(f.programa_id) ?? { a: 0, b: 0 };
      if (f.salida.periodo_id === periodoA) c.a++;
      if (f.salida.periodo_id === periodoB) c.b++;
      cuenta.set(f.programa_id, c);
    }
    return programas
      .map((p): FilaComparativo => {
        const c = cuenta.get(p.id) ?? { a: 0, b: 0 };
        return { facultad: p.facultad?.nombre ?? '', programa: p.nombre, periodoA: c.a, periodoB: c.b, diferencia: c.b - c.a };
      })
      .sort((x, y) => x.facultad.localeCompare(y.facultad) || x.programa.localeCompare(y.programa));
  },

  async panel(rol, usuarioId): Promise<DatosPanel> {
    const ahora = new Date().toISOString();
    const en7 = new Date(Date.now() + 7 * 86400000).toISOString();
    const salidas = await consultarSalidas({}, ['registrada', 'aprobada', 'devuelta']);
    const futuras = salidas.filter((s) => s.estado === 'aprobada' && s.fechas.some((f) => f.fechaHoraRegreso >= ahora));
    const tutoriasPend = rol === 'vicerrectoria' ? await consultarTutorias({}, ['registrada']) : [];

    let pendientes = 0;
    if (rol === 'vicerrectoria') pendientes = salidas.filter((s) => s.estado === 'registrada').length + tutoriasPend.length;
    else if (rol === 'jefe_departamento') pendientes = salidas.filter((s) => s.estado === 'devuelta').length;

    const ocupacionSemana = ['vicerrectoria', 'servicios_generales', 'jefe_departamento', 'admin'].includes(rol)
      ? await flotaSupabase.ocupacion(ahora, en7) : [];

    return {
      pendientes,
      proximas: futuras
        .sort((a, b) => a.fechas[0].fechaHoraSalida.localeCompare(b.fechas[0].fechaHoraSalida))
        .slice(0, 8),
      ocupacionSemana,
      polizasPorActivar: futuras.filter((s) => s.requierePoliza).length,
      conductorAdicional: futuras.filter((s) => s.requiereConductorAdicional).length,
    };
  },
};

export const notificacionesSupabase: NotificacionesRepo = {
  async listar(soloNoLeidas = false) {
    let q = supabase.from('notificacion').select('*').order('created_at', { ascending: false }).limit(50);
    if (soloNoLeidas) q = q.eq('leida', false);
    return aCamel<Notificacion[]>(ok(await q));
  },

  async marcarLeida(id) {
    ok(await supabase.from('notificacion').update({ leida: true }).eq('id', id));
  },

  async marcarTodas() {
    ok(await supabase.from('notificacion').update({ leida: true }).eq('leida', false));
  },

  suscribir(usuarioId, cb) {
    const canal = supabase
      .channel(`notificaciones-${usuarioId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'notificacion', filter: `usuario_id=eq.${usuarioId}` },
        () => cb())
      .subscribe();
    return () => { void supabase.removeChannel(canal); };
  },
};
