-- =====================================================================
-- 009 · Disponibilidad de flota y alertas de salidas (sección 3.2 del prompt)
-- REGLA CLAVE: solo cuentan las salidas APROBADAS, las reservas de Servicios Generales
-- aprobadas y los bloqueos. Las solicitudes `registrada` NO apartan vehículo.
-- Gemelas en PHP: DisponibilidadService y AlertasService.
-- =====================================================================

-- Ocupaciones (con la franja de revisión) que se cruzan con [p_desde, p_hasta).
-- INTERNA: no se concede a `authenticated`; la usan las funciones security definer.
create or replace function fn_ocupaciones(p_desde timestamptz, p_hasta timestamptz, p_excluir_salida uuid default null)
returns table (vehiculo_id uuid, vehiculo_nombre text, origen text, descripcion text, desde timestamptz, hasta timestamptz)
language sql stable security definer set search_path = public as $$
  select a.vehiculo_id, v.nombre::text, 'salida'::text,
         fn_descripcion_salida(s.id),
         a.ocupado_desde, a.ocupado_hasta
    from asignacion_vehiculo a
    join vehiculo v      on v.id = a.vehiculo_id
    join salida_fecha sf on sf.id = a.salida_fecha_id
    join salida s        on s.id = sf.salida_id
   where s.id is distinct from p_excluir_salida
     and tstzrange(a.ocupado_desde, a.ocupado_hasta) && tstzrange(p_desde, p_hasta)
  union all
  select a.vehiculo_id, v.nombre::text, 'reserva_sg'::text,
         'reserva de Servicios Generales – ' || r.motivo,
         a.ocupado_desde, a.ocupado_hasta
    from asignacion_vehiculo a
    join vehiculo v    on v.id = a.vehiculo_id
    join reserva_sg r  on r.id = a.reserva_sg_id
   where tstzrange(a.ocupado_desde, a.ocupado_hasta) && tstzrange(p_desde, p_hasta)
  union all
  select b.vehiculo_id, v.nombre::text, 'bloqueo'::text,
         'bloqueo de vehículo – ' || b.motivo,
         b.desde, b.hasta
    from bloqueo_vehiculo b
    join vehiculo v on v.id = b.vehiculo_id
   where tstzrange(b.desde, b.hasta) && tstzrange(p_desde, p_hasta)
$$;

-- Contrato externo activo cuya vigencia cubre [p_desde, p_hasta] (fechas locales de Bogotá).
create or replace function fn_contrato_para(p_desde date, p_hasta date) returns uuid
language sql stable security definer set search_path = public as $$
  select id from contrato_transporte
   where activo and fecha_inicio <= p_desde and fecha_fin >= p_hasta
   order by fecha_fin desc, id
   limit 1
$$;

-- API: ¿hay contrato vigente para esas fechas? (la opción "transporte externo" depende de esto)
create or replace function fn_contrato_vigente(p_desde timestamptz, p_hasta timestamptz)
returns table (id uuid, proveedor text, numero text, fecha_fin date)
language sql stable security definer set search_path = public as $$
  select c.id, c.proveedor::text, c.numero::text, c.fecha_fin
    from contrato_transporte c
   where fn_rol() is not null
     and c.id = fn_contrato_para((p_desde at time zone 'America/Bogota')::date,
                                 (p_hasta at time zone 'America/Bogota')::date)
$$;

-- API: disponibilidad por rango.
-- p_rangos: [{"desde": "...Z", "hasta": "...Z"}]  (hasta = regreso; la revisión se suma aquí)
create or replace function fn_disponibilidad(p_rangos jsonb, p_personas int, p_excluir_salida uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_horas     numeric := fn_parametro_num('horas_revision', 4);
  v_rango     jsonb;
  v_desde     timestamptz;
  v_regreso   timestamptz;
  v_hasta     timestamptz;
  v_res       jsonb := '[]'::jsonb;
  v_libres    jsonb;
  v_ocup      jsonb;
  v_cap_libre int;
  v_n         int;
  v_cap_flota int;
  v_n_flota   int;
  v_todo      boolean := true;
begin
  if fn_rol() is null then
    raise exception 'NO_AUTORIZADO: debe iniciar sesión con un usuario activo.';
  end if;

  select coalesce(sum(capacidad_util), 0) into v_cap_flota from vehiculo where activo;

  -- Vehículos necesarios usando TODA la flota (sin importar ocupación).
  select min(t.n) into v_n_flota
    from (select row_number() over (order by capacidad_util desc, id) as n,
                 sum(capacidad_util) over (order by capacidad_util desc, id) as acum
            from vehiculo where activo) t
   where t.acum >= greatest(p_personas, 1);

  for v_rango in select value from jsonb_array_elements(coalesce(p_rangos, '[]'::jsonb)) loop
    v_desde   := (v_rango ->> 'desde')::timestamptz;
    v_regreso := (v_rango ->> 'hasta')::timestamptz;
    if v_desde is null or v_regreso is null or v_regreso <= v_desde then
      raise exception 'FECHAS_INVALIDAS: la fecha de regreso debe ser posterior a la de salida.';
    end if;
    v_hasta := fn_sumar_horas_laborales(v_regreso, v_horas);

    select coalesce(jsonb_agg(to_jsonb(o) order by o.desde), '[]'::jsonb) into v_ocup
      from fn_ocupaciones(v_desde, v_hasta, p_excluir_salida) o;

    select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'nombre', v.nombre, 'capacidad_util', v.capacidad_util)
                              order by v.capacidad_util desc, v.nombre), '[]'::jsonb),
           coalesce(sum(v.capacidad_util), 0)
      into v_libres, v_cap_libre
      from vehiculo v
     where v.activo
       and not exists (select 1 from fn_ocupaciones(v_desde, v_hasta, p_excluir_salida) o where o.vehiculo_id = v.id);

    -- Menor número de vehículos LIBRES que cubren a las personas (greedy por capacidad).
    select min(t.n) into v_n
      from (select row_number() over (order by v.capacidad_util desc, v.id) as n,
                   sum(v.capacidad_util) over (order by v.capacidad_util desc, v.id) as acum
              from vehiculo v
             where v.activo
               and not exists (select 1 from fn_ocupaciones(v_desde, v_hasta, p_excluir_salida) o where o.vehiculo_id = v.id)) t
     where t.acum >= greatest(p_personas, 1);

    if v_n is null then v_todo := false; end if;

    v_res := v_res || jsonb_build_array(jsonb_build_object(
      'desde', v_desde,
      'hasta', v_regreso,
      'ocupado_hasta', v_hasta,
      'suficiente', v_n is not null,
      'capacidad_libre', v_cap_libre,
      'vehiculos_necesarios', v_n,
      'vehiculos_libres', v_libres,
      'ocupaciones', v_ocup
    ));
  end loop;

  return jsonb_build_object(
    'capacidad_flota_util', v_cap_flota,
    'vehiculos_necesarios_flota', v_n_flota,
    'suficiente', v_todo,
    'rangos', v_res
  );
end $$;

-- Sugerencia de vehículos: menor número que cubra la capacidad requerida, prefiriendo la
-- combinación de capacidad más ajustada. Solo vehículos libres en TODOS los rangos.
-- INTERNA (la expone fn_detalle_aprobacion).
create or replace function fn_sugerir_vehiculos(p_personas int, p_rangos jsonb, p_excluir_salida uuid default null)
returns uuid[]
language plpgsql stable security definer set search_path = public as $$
declare
  v_horas  numeric := fn_parametro_num('horas_revision', 4);
  v_ids    uuid[];
  v_caps   int[];
  v_n      int;
  v_mask   int;
  v_i      int;
  v_k      int;
  v_sum    int;
  v_best_k int;
  v_best_s int;
  v_best_m int := 0;
begin
  select array_agg(v.id order by v.capacidad_util, v.nombre),
         array_agg(v.capacidad_util order by v.capacidad_util, v.nombre)
    into v_ids, v_caps
    from vehiculo v
   where v.activo
     and not exists (
       select 1
         from jsonb_array_elements(coalesce(p_rangos, '[]'::jsonb)) as r(value),
              fn_ocupaciones((r.value ->> 'desde')::timestamptz,
                             fn_sumar_horas_laborales((r.value ->> 'hasta')::timestamptz, v_horas),
                             p_excluir_salida) o
        where o.vehiculo_id = v.id);

  if v_ids is null then
    return '{}'::uuid[];
  end if;
  v_n := cardinality(v_ids);

  for v_mask in 1 .. ((1 << v_n) - 1) loop
    v_k := 0; v_sum := 0;
    for v_i in 1 .. v_n loop
      if (v_mask >> (v_i - 1)) & 1 = 1 then
        v_k := v_k + 1;
        v_sum := v_sum + v_caps[v_i];
      end if;
    end loop;
    if v_sum >= p_personas
       and (v_best_m = 0 or v_k < v_best_k or (v_k = v_best_k and v_sum < v_best_s)) then
      v_best_m := v_mask; v_best_k := v_k; v_best_s := v_sum;
    end if;
  end loop;

  if v_best_m = 0 then
    return '{}'::uuid[];
  end if;

  return array(select v_ids[i] from generate_series(1, v_n) i where (v_best_m >> (i - 1)) & 1 = 1 order by i);
end $$;

-- =====================================================================
-- API: alertas en tiempo real de una salida (no guarda nada).
-- Payload: {salida_id?, programas[], ciudades[], num_estudiantes, num_docentes,
--           requiere_transporte_institucional, fechas:[{fecha_hora_salida, fecha_hora_regreso}]}
-- =====================================================================
create or replace function fn_alertas_salida(p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_salida_id   uuid    := nullif(p_payload ->> 'salida_id', '')::uuid;
  v_requiere    boolean := coalesce((p_payload ->> 'requiere_transporte_institucional')::boolean, false);
  v_est         int     := coalesce((p_payload ->> 'num_estudiantes')::int, 0);
  v_doc         int     := coalesce((p_payload ->> 'num_docentes')::int, 0);
  v_personas    int     := v_est + v_doc;
  v_horas       numeric := fn_parametro_num('horas_revision', 4);
  v_sin_cupo_ok boolean := fn_parametro_bool('permitir_registro_sin_cupo', true);
  v_fechas      jsonb   := coalesce(p_payload -> 'fechas', '[]'::jsonb);
  v_alertas     jsonb   := '[]'::jsonb;
  v_rangos      jsonb;
  v_disp        jsonb;
  v_rango       jsonb;
  v_cap_flota   int;
  v_propio      boolean := false;
  v_necesarios  int;
  v_contrato    uuid;
  v_conductor   boolean := false;
  v_min_fecha   date;
  v_max_fecha   date;
  v_comp        int := 0;
  v_programas   uuid[];
  v_ciudades    uuid[];
  v_facultades  uuid[];
  v_txt         text;
  v_cruce       record;
  v_intra       jsonb := '[]'::jsonb;
  v_inter       jsonb := '[]'::jsonb;
  v_txt_intra   text  := '';
  v_txt_inter   text  := '';
  v_item        text;
  v_f           jsonb;
begin
  if coalesce(fn_rol(), '') not in ('jefe_departamento', 'vicerrectoria', 'admin') then
    raise exception 'NO_AUTORIZADO: su rol no puede consultar alertas de salidas.';
  end if;

  select coalesce(sum(capacidad_util), 0) into v_cap_flota from vehiculo where activo;

  if jsonb_array_length(v_fechas) = 0 then
    return jsonb_build_object(
      'alertas', '[]'::jsonb, 'transporte_propio_permitido', false,
      'transporte_externo_disponible', false, 'contrato_id', null,
      'vehiculos_necesarios', null, 'capacidad_flota_util', v_cap_flota,
      'requiere_conductor_adicional', false);
  end if;

  for v_f in select value from jsonb_array_elements(v_fechas) loop
    if (v_f ->> 'fecha_hora_salida') is null or (v_f ->> 'fecha_hora_regreso') is null
       or (v_f ->> 'fecha_hora_regreso')::timestamptz <= (v_f ->> 'fecha_hora_salida')::timestamptz then
      raise exception 'FECHAS_INVALIDAS: la fecha de regreso debe ser posterior a la de salida.';
    end if;
  end loop;

  select coalesce(array_agg(x::uuid), '{}'::uuid[]) into v_programas
    from jsonb_array_elements_text(coalesce(p_payload -> 'programas', '[]'::jsonb)) x;
  select coalesce(array_agg(x::uuid), '{}'::uuid[]) into v_ciudades
    from jsonb_array_elements_text(coalesce(p_payload -> 'ciudades', '[]'::jsonb)) x;
  select coalesce(array_agg(distinct p.facultad_id), '{}'::uuid[]) into v_facultades
    from programa p where p.id = any(v_programas);

  select jsonb_agg(jsonb_build_object('desde', f.value ->> 'fecha_hora_salida', 'hasta', f.value ->> 'fecha_hora_regreso'))
    into v_rangos
    from jsonb_array_elements(v_fechas) as f(value);

  select min(((f.value ->> 'fecha_hora_salida')::timestamptz at time zone 'America/Bogota')::date),
         max(((f.value ->> 'fecha_hora_regreso')::timestamptz at time zone 'America/Bogota')::date)
    into v_min_fecha, v_max_fecha
    from jsonb_array_elements(v_fechas) as f(value);

  -- Contrato de transporte externo vigente (independiente de si hay cupo propio).
  v_contrato := fn_contrato_para(v_min_fecha, v_max_fecha);

  -- 5. Conductor adicional: algún destino fuera de la región Caribe (solo si requiere transporte).
  if v_requiere then
    select exists (select 1 from ciudad c join departamento d on d.id = c.departamento_id
                    where c.id = any(v_ciudades) and not d.region_caribe)
      into v_conductor;
  end if;
  if v_conductor then
    v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
      'nivel', 'azul', 'codigo', 'CONDUCTOR_ADICIONAL',
      'mensaje', 'Algún destino está fuera de la región Caribe: la salida requiere conductor adicional.'));
  end if;

  if v_requiere then
    v_disp := fn_disponibilidad(v_rangos, v_personas, v_salida_id);

    -- 4. Capacidad total de la flota.
    if v_personas > v_cap_flota then
      v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
        'nivel', 'roja', 'codigo', 'EXCEDE_CAPACIDAD_FLOTA',
        'mensaje', format('El grupo (%s estudiantes y %s docentes = %s personas) supera la capacidad útil total de la flota institucional (%s). Con la flota propia no es posible: divida el grupo o use transporte externo.',
                          v_est, v_doc, v_personas, v_cap_flota)));
    -- 1. Alerta roja: no hay vehículos libres suficientes en alguna fecha.
    elsif not (v_disp ->> 'suficiente')::boolean then
      for v_rango in select value from jsonb_array_elements(v_disp -> 'rangos') loop
        if not (v_rango ->> 'suficiente')::boolean then
          select string_agg(distinct o ->> 'descripcion', '; ') into v_txt
            from jsonb_array_elements(v_rango -> 'ocupaciones') o;
          v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
            'nivel', 'roja', 'codigo', 'SIN_VEHICULOS',
            'mensaje', 'No hay vehículos institucionales disponibles del '
                       || fn_fmt_fecha((v_rango ->> 'desde')::timestamptz) || ' al '
                       || fn_fmt_fecha((v_rango ->> 'hasta')::timestamptz)
                       || '. Ocupados por: ' || coalesce(v_txt, 'sin detalle') || '.',
            'ocupaciones', v_rango -> 'ocupaciones'));
        end if;
      end loop;
    else
      v_propio := true;
      select max((r ->> 'vehiculos_necesarios')::int) into v_necesarios
        from jsonb_array_elements(v_disp -> 'rangos') r;
      if v_necesarios > 1 then
        v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
          'nivel', 'azul', 'codigo', 'CAPACIDAD_MULTIPLE',
          'mensaje', format('Para %s personas se necesitan %s vehículos institucionales.', v_personas, v_necesarios)));
      end if;
    end if;

    -- Transporte externo (cuando no hay transporte propio posible, o como alternativa).
    if not v_propio then
      if v_contrato is null then
        v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
          'nivel', 'azul', 'codigo', 'SIN_CONTRATO_ACTIVO',
          'mensaje', 'No hay contrato de transporte externo activo.'
                     || case when v_sin_cupo_ok
                          then ' Puede cambiar las fechas, marcar que no requiere transporte institucional o guardar la solicitud sin transporte para que Vicerrectoría la revise.'
                          else ' Cambie las fechas o desmarque el transporte institucional.' end));
      else
        v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
          'nivel', 'azul', 'codigo', 'TRANSPORTE_EXTERNO_DISPONIBLE',
          'mensaje', 'Puede solicitar transporte externo: hay un contrato activo y vigente para esas fechas.'));
      end if;
    end if;

    -- 2. Alerta amarilla: otras solicitudes REGISTRADAS que compiten por vehículo en esas fechas.
    with req as (
      select tstzrange((f.value ->> 'fecha_hora_salida')::timestamptz,
                       fn_sumar_horas_laborales((f.value ->> 'fecha_hora_regreso')::timestamptz, v_horas)) as w
        from jsonb_array_elements(v_fechas) as f(value)
    )
    select count(distinct s.id) into v_comp
      from salida s
      join salida_fecha sf on sf.salida_id = s.id
      join req on req.w && tstzrange(sf.fecha_hora_salida, fn_sumar_horas_laborales(sf.fecha_hora_regreso, v_horas))
     where s.estado = 'registrada'
       and s.requiere_transporte_institucional
       and s.id is distinct from v_salida_id;

    if v_comp > 0 then
      v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
        'nivel', 'amarilla', 'codigo', 'COMPETENCIA',
        'mensaje', format('Hay %s solicitud(es) en espera de aprobación para esas fechas. El vehículo se asigna al aprobar; no está garantizado.', v_comp)));
    end if;

    -- 3. Cruces de fechas con otras salidas (registradas o aprobadas), por facultad.
    for v_cruce in
      with req as (
        select daterange(((f.value ->> 'fecha_hora_salida')::timestamptz  at time zone 'America/Bogota')::date,
                         ((f.value ->> 'fecha_hora_regreso')::timestamptz at time zone 'America/Bogota')::date, '[]') as d
          from jsonb_array_elements(v_fechas) as f(value)
      )
      select s.id as salida_id, s.estado,
             (select string_agg(distinct p.nombre, ', ')
                from salida_programa sp join programa p on p.id = sp.programa_id
               where sp.salida_id = s.id) as programas,
             exists (select 1 from salida_programa sp join programa p on p.id = sp.programa_id
                      where sp.salida_id = s.id and p.facultad_id = any(v_facultades)) as intra,
             min(sf.fecha_hora_salida) as desde,
             max(sf.fecha_hora_regreso) as hasta
        from salida s
        join salida_fecha sf on sf.salida_id = s.id
       where s.estado in ('registrada', 'aprobada')
         and s.id is distinct from v_salida_id
         and exists (select 1 from req
                      where req.d && daterange((sf.fecha_hora_salida  at time zone 'America/Bogota')::date,
                                               (sf.fecha_hora_regreso at time zone 'America/Bogota')::date, '[]'))
       group by s.id, s.estado
       order by min(sf.fecha_hora_salida)
    loop
      v_item := coalesce(v_cruce.programas, 'programa sin definir') || ' (' || v_cruce.estado || ', del '
                || to_char(v_cruce.desde at time zone 'America/Bogota', 'DD/MM') || ' al '
                || to_char(v_cruce.hasta at time zone 'America/Bogota', 'DD/MM') || ')';
      if v_cruce.intra then
        v_intra := v_intra || jsonb_build_array(jsonb_build_object(
          'salida_id', v_cruce.salida_id, 'programas', v_cruce.programas, 'estado', v_cruce.estado,
          'desde', v_cruce.desde, 'hasta', v_cruce.hasta));
        v_txt_intra := v_txt_intra || case when v_txt_intra = '' then '' else '; ' end || v_item;
      else
        v_inter := v_inter || jsonb_build_array(jsonb_build_object(
          'salida_id', v_cruce.salida_id, 'programas', v_cruce.programas, 'estado', v_cruce.estado,
          'desde', v_cruce.desde, 'hasta', v_cruce.hasta));
        v_txt_inter := v_txt_inter || case when v_txt_inter = '' then '' else '; ' end || v_item;
      end if;
    end loop;

    if jsonb_array_length(v_intra) > 0 then
      v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
        'nivel', 'azul', 'codigo', 'CRUCE_INTRA_FACULTAD',
        'mensaje', format('Cruce de fechas dentro de la misma facultad (%s): %s.', jsonb_array_length(v_intra), v_txt_intra),
        'cruces', v_intra));
    end if;
    if jsonb_array_length(v_inter) > 0 then
      v_alertas := v_alertas || jsonb_build_array(jsonb_build_object(
        'nivel', 'azul', 'codigo', 'CRUCE_INTER_FACULTAD',
        'mensaje', format('Cruce de fechas con otras facultades (%s): %s.', jsonb_array_length(v_inter), v_txt_inter),
        'cruces', v_inter));
    end if;
  end if;

  return jsonb_build_object(
    'alertas', v_alertas,
    'transporte_propio_permitido', v_requiere and v_propio,
    'transporte_externo_disponible', v_contrato is not null,
    'contrato_id', v_contrato,
    'vehiculos_necesarios', v_necesarios,
    'capacidad_flota_util', v_cap_flota,
    'requiere_conductor_adicional', v_conductor
  );
end $$;
