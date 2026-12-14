import type { FlotaRepo, DisponibilidadResultado } from '../contratos';
import type { Bloqueo, Contrato, EventoOcupacion, ReservaSG, Vehiculo } from '../../dominio/tipos';
import { aCamel, aSnake } from '../../dominio/utilidades';
import { idUsuarioActual, ok, rpc, supabase } from './cliente';

export const flotaSupabase: FlotaRepo = {
  async vehiculos() {
    return aCamel<Vehiculo[]>(ok(await supabase.from('vehiculo').select('*').order('nombre')));
  },

  async guardarVehiculo(v) {
    const datos: Record<string, unknown> = aSnake(v);
    const id = datos.id as string | undefined;
    delete datos.id;
    if (id) ok(await supabase.from('vehiculo').update(datos).eq('id', id));
    else ok(await supabase.from('vehiculo').insert(datos));
  },

  async bloqueos() {
    const filas = ok(await supabase.from('bloqueo_vehiculo').select('*, vehiculo(nombre)').order('desde', { ascending: false })) as any[];
    return filas.map((b): Bloqueo => ({
      id: b.id, vehiculoId: b.vehiculo_id, vehiculoNombre: b.vehiculo?.nombre, desde: b.desde, hasta: b.hasta, motivo: b.motivo,
    }));
  },

  async guardarBloqueo(b) {
    ok(await supabase.from('bloqueo_vehiculo').insert({
      vehiculo_id: b.vehiculoId, desde: b.desde, hasta: b.hasta, motivo: b.motivo, creado_por: await idUsuarioActual(),
    }));
  },

  async eliminarBloqueo(id) {
    ok(await supabase.from('bloqueo_vehiculo').delete().eq('id', id));
  },

  async reservas() {
    const filas = ok(await supabase.from('reserva_sg')
      .select('*, ciudad(nombre), asignacion_vehiculo(vehiculo_id)')
      .order('fecha_hora_salida', { ascending: false })) as any[];
    return filas.map((r): ReservaSG => ({
      id: r.id, motivo: r.motivo, descripcion: r.descripcion, ciudadId: r.ciudad_id, ciudadNombre: r.ciudad?.nombre ?? null,
      numPersonas: r.num_personas, fechaHoraSalida: r.fecha_hora_salida, fechaHoraRegreso: r.fecha_hora_regreso,
      estado: r.estado, vehiculos: (r.asignacion_vehiculo ?? []).map((a: any) => a.vehiculo_id),
    }));
  },

  async guardarReserva(r) {
    const res = await rpc<any>('fn_guardar_reserva_sg', { p_payload: aSnake({
      id: r.id ?? null, motivo: r.motivo, descripcion: r.descripcion, ciudadId: r.ciudadId, numPersonas: r.numPersonas,
      fechaHoraSalida: r.fechaHoraSalida, fechaHoraRegreso: r.fechaHoraRegreso, vehiculos: r.vehiculos,
    }) });
    return { id: res.reserva_id, estado: res.estado };
  },

  async aprobarReserva(id, vehiculos) {
    await rpc('fn_aprobar_reserva_sg', { p_id: id, p_vehiculos: vehiculos });
  },

  async cancelarReserva(id) {
    await rpc('fn_cancelar_reserva_sg', { p_id: id });
  },

  async ocupacion(desdeIso, hastaIso) {
    const filas = ok(await supabase.from('v_ocupacion_flota').select('*')
      .lte('desde', hastaIso).gte('hasta', desdeIso).order('desde')) as any[];
    return filas.map((e): EventoOcupacion => ({
      id: `${e.origen}-${e.id}`, vehiculoId: e.vehiculo_id, vehiculoNombre: e.vehiculo_nombre, origen: e.origen,
      descripcion: e.descripcion, desde: e.desde, finViaje: e.fin_viaje, hasta: e.hasta, salidaId: e.salida_id ?? null, estudiantes: e.estudiantes ?? null,
    }));
  },

  async disponibilidad(rangos, personas) {
    const r = await rpc<any>('fn_disponibilidad', { p_rangos: rangos, p_personas: personas });
    return aCamel<DisponibilidadResultado>(r);
  },

  async contratos() {
    const filas = ok(await supabase.from('contrato_transporte').select('*').order('fecha_inicio', { ascending: false })) as any[];
    return aCamel<Contrato[]>(filas).map((c) => ({ ...c, valor: Number(c.valor) }));
  },

  async guardarContrato(c) {
    const datos: Record<string, unknown> = aSnake(c);
    const id = datos.id as string | undefined;
    delete datos.id;
    if (id) ok(await supabase.from('contrato_transporte').update(datos).eq('id', id));
    else ok(await supabase.from('contrato_transporte').insert(datos));
  },

  async activarContrato(id, activo) {
    ok(await supabase.from('contrato_transporte').update({ activo }).eq('id', id));
  },
};
