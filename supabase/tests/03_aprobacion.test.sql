-- Prueba: aprobación atómica, ocupación con revisión, rechazo/devolución/cancelación
-- (criterios 2, 3 y 7; RNF02). Requiere el seed. Gemela PHP: AprobacionService.
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

do $$
declare
  v_s4 uuid; v_s5 uuid; v_s6 uuid; v_s7 uuid; v_s9 uuid; v_t5 uuid;
  v_bus1 uuid; v_bus2 uuid; v_buseta uuid;
  v_res jsonb; v_hasta timestamptz; v_n_antes int; v_n_despues int; v_msg text;
begin
  select id into v_s4 from salida where lugar = 'Parque Tecnológico de Santa Marta';
  select id into v_s5 from salida where lugar = 'Alcaldía de Aguachica';
  select id into v_s6 from salida where lugar = 'Juzgado Promiscuo Municipal de La Paz';
  select id into v_s7 from salida where lugar = 'Hotel de la zona turística de Santa Marta';
  select id into v_s9 from salida where lugar = 'Ruta N – Medellín';
  select id into v_t5 from tutoria where lugar = 'Empresa de tecnología de Ocaña';
  select id into v_bus1 from vehiculo where nombre = 'Bus 1';
  select id into v_bus2 from vehiculo where nombre = 'Bus 2';
  select id into v_buseta from vehiculo where nombre = 'Buseta';

  perform tu.entrar('vicerrectoria@upc.test');

  -- Una solicitud del 5 al 8 nov no puede aprobarse con transporte propio: Bus 1 está ocupado.
  perform tu.esperar_error(
    format('select fn_aprobar_salida(%L, array[%L]::uuid[], ''propio'', null)', v_s4, v_bus1), 'SIN_CUPO');
  perform tu.afirmar((select estado from salida where id = v_s4) = 'registrada', 'la aprobación fallida no cambia el estado');

  -- ===== Criterio 3: ocupación + revisión de 4 horas laborales =====
  -- S5 regresa el jueves 12 nov 17:00 -> 1 h el jueves + 3 h el viernes -> libre el viernes 13 a las 10:00.
  v_res := fn_aprobar_salida(v_s5, array[v_bus1], 'propio', 'Aprobada');
  perform tu.afirmar(v_res ->> 'estado' = 'aprobada', 'S5 queda aprobada');
  select max(a.ocupado_hasta) into v_hasta
    from asignacion_vehiculo a join salida_fecha sf on sf.id = a.salida_fecha_id where sf.salida_id = v_s5;
  perform tu.afirmar(v_hasta = '2026-11-13 10:00-05'::timestamptz, 'ocupado_hasta = regreso + 4 h laborales: ' || v_hasta);

  -- ===== Criterio 2: dos solicitudes compiten por el mismo vehículo; aprobada la primera, la segunda FALLA =====
  begin
    perform fn_aprobar_salida(v_s6, array[v_bus1], 'propio', null);
    raise exception 'ASSERT FALLÓ: la segunda aprobación con el mismo vehículo debía fallar';
  exception when others then
    if sqlerrm like 'ASSERT FALLÓ%' then raise; end if;
    perform tu.afirmar(sqlerrm like 'SIN_CUPO:%Bus 1%ya no está disponible%Ocupado por:%',
                       'mensaje claro de SIN_CUPO, se obtuvo: ' || sqlerrm);
  end;
  perform tu.afirmar((select estado from salida where id = v_s6) = 'registrada', 'S6 sigue registrada tras el fallo');

  -- Con otro vehículo libre sí se puede.
  perform fn_aprobar_salida(v_s6, array[v_bus2], 'propio', null);
  perform tu.afirmar((select estado from salida where id = v_s6) = 'aprobada', 'S6 aprobada con Bus 2');

  -- No se puede aprobar dos veces.
  perform tu.esperar_error(
    format('select fn_aprobar_salida(%L, array[%L]::uuid[], ''propio'', null)', v_s5, v_bus1), 'ESTADO_INVALIDO');

  -- Capacidad: 78 personas no caben en la buseta sola; sí en Bus 1 + Bus 2.
  perform tu.esperar_error(
    format('select fn_aprobar_salida(%L, array[%L]::uuid[], ''propio'', null)', v_s7, v_buseta), 'CAPACIDAD_INSUFICIENTE');
  perform fn_aprobar_salida(v_s7, array[v_bus1, v_bus2], 'propio', null);
  perform tu.afirmar((select count(*) from asignacion_vehiculo a join salida_fecha sf on sf.id = a.salida_fecha_id
                       where sf.salida_id = v_s7) = 2, 'S7 tiene 2 asignaciones (una por vehículo)');

  -- Sin contrato activo no se puede aprobar con transporte externo.
  perform tu.esperar_error(
    format('select fn_aprobar_salida(%L, ''{}''::uuid[], ''externo'', null)', v_s9), 'SIN_CONTRATO_ACTIVO');

  -- ===== Rechazar / devolver: comentario obligatorio =====
  perform tu.esperar_error(format('select fn_rechazar(''salida'', %L, '''')', v_s9), 'COMENTARIO_OBLIGATORIO');
  perform tu.esperar_error(format('select fn_devolver(''salida'', %L, ''   '')', v_s9), 'COMENTARIO_OBLIGATORIO');
  perform fn_devolver('salida', v_s9, 'Ajuste las fechas.');
  perform tu.afirmar((select estado from salida where id = v_s9) = 'devuelta', 'S9 devuelta');
  perform tu.afirmar((select comentario_revision from salida where id = v_s9) = 'Ajuste las fechas.', 'queda el comentario');

  -- ===== Cancelar una salida aprobada libera los vehículos =====
  perform fn_cancelar('salida', v_s5, 'Cancelada por Vicerrectoría');
  perform tu.afirmar((select estado from salida where id = v_s5) = 'cancelada', 'S5 cancelada');
  perform tu.afirmar((select count(*) from asignacion_vehiculo a join salida_fecha sf on sf.id = a.salida_fecha_id
                       where sf.salida_id = v_s5) = 0, 'se liberaron los vehículos de S5');
  v_res := fn_disponibilidad('[{"desde":"2026-11-12T07:00:00-05:00","hasta":"2026-11-12T17:00:00-05:00"}]'::jsonb, 10);
  perform tu.afirmar(exists (select 1 from jsonb_array_elements(v_res -> 'rangos' -> 0 -> 'vehiculos_libres') v
                              where v ->> 'nombre' = 'Bus 1'),
                     'Bus 1 vuelve a estar libre el 12 de noviembre');

  -- ===== Notificaciones =====
  perform tu.salir();
  perform tu.afirmar((select count(*) from notificacion n join perfil p on p.id = n.usuario_id
                       where p.correo = 'serviciosgenerales@upc.test' and n.tipo = 'aprobada') >= 3,
                     'Servicios Generales recibe notificación de cada aprobación');
  perform tu.afirmar((select count(*) from notificacion n join perfil p on p.id = n.usuario_id
                       where p.correo = 'jefe.derecho@upc.test' and n.tipo = 'aprobada') >= 1,
                     'el jefe recibe notificación de la aprobación');
  perform tu.afirmar((select count(*) from notificacion n join perfil p on p.id = n.usuario_id
                       where p.correo = 'jefe.sociologia@upc.test' and n.tipo = 'cancelada') >= 1,
                     'el jefe es notificado si Vicerrectoría cancela su salida');

  -- ===== Criterio 7: las tutorías nunca ocupan la flota =====
  perform tu.entrar('vicerrectoria@upc.test');
  select count(*) into v_n_antes from asignacion_vehiculo;
  perform fn_aprobar_tutoria(v_t5, 'Aprobada');
  select count(*) into v_n_despues from asignacion_vehiculo;
  perform tu.afirmar((select estado from tutoria where id = v_t5) = 'aprobada', 'la tutoría queda aprobada');
  perform tu.afirmar(v_n_antes = v_n_despues, 'aprobar una tutoría no crea asignaciones de vehículo');
  perform tu.afirmar(not exists (select 1 from information_schema.columns
                                  where table_name = 'tutoria' and column_name in ('vehiculo_id', 'tipo_transporte')),
                     'la tabla tutoria no se relaciona con la flota');

  -- ===== RNF02: la base de datos impide el doble apartado aunque se salte la función =====
  perform tu.salir();
  perform tu.esperar_error(
    'insert into asignacion_vehiculo (vehiculo_id, salida_fecha_id, ocupado_desde, ocupado_hasta)
       select vehiculo_id, salida_fecha_id, ocupado_desde, ocupado_hasta from asignacion_vehiculo limit 1',
    'conflicting key value violates exclusion constraint');

  raise notice 'OK 03_aprobacion';
end $$;

rollback;
