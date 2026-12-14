-- Expone el id de la salida en v_ocupacion_flota para que el calendario de flota pueda abrir su detalle.
-- Hasta ahora `id` era el de la asignación del vehículo, que no sirve para /salidas/:id.
-- La columna nueva va al final (requisito de CREATE OR REPLACE VIEW); conserva permisos y security_invoker = false.
create or replace view v_ocupacion_flota as
  select a.id, a.vehiculo_id, v.nombre as vehiculo_nombre, 'salida'::text as origen,
         fn_descripcion_salida(s.id) as descripcion,
         a.ocupado_desde as desde, sf.fecha_hora_regreso as fin_viaje, a.ocupado_hasta as hasta,
         s.id as salida_id
    from asignacion_vehiculo a
    join vehiculo v      on v.id = a.vehiculo_id
    join salida_fecha sf on sf.id = a.salida_fecha_id
    join salida s        on s.id = sf.salida_id
  union all
  select a.id, a.vehiculo_id, v.nombre, 'reserva_sg'::text,
         'Servicios Generales – ' || r.motivo,
         a.ocupado_desde, r.fecha_hora_regreso, a.ocupado_hasta,
         null::uuid
    from asignacion_vehiculo a
    join vehiculo v   on v.id = a.vehiculo_id
    join reserva_sg r on r.id = a.reserva_sg_id
  union all
  select b.id, b.vehiculo_id, v.nombre, 'bloqueo'::text,
         'Bloqueo – ' || b.motivo,
         b.desde, b.hasta, b.hasta,
         null::uuid
    from bloqueo_vehiculo b
    join vehiculo v on v.id = b.vehiculo_id;
