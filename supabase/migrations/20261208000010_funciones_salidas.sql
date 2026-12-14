-- =====================================================================
-- 010 · Operaciones sobre salidas (guardar, aprobar, rechazar, devolver, cancelar)
-- Las escrituras de los jefes pasan SIEMPRE por estas funciones: así las reglas críticas
-- se validan en el servidor y el guardado es atómico (cabecera + tablas puente).
-- Gemelas en PHP: SalidaController/AprobacionService.
-- =====================================================================

-- INTERNA. Asigna vehículos a un rango verificando cruces con asignaciones y bloqueos.
-- Debe llamarse con las filas de `vehiculo` ya bloqueadas (SELECT ... FOR UPDATE).
create or replace function fn_asignar_vehiculos(
  p_vehiculos uuid[], p_desde timestamptz, p_regreso timestamptz,
  p_salida_fecha_id uuid, p_reserva_sg_id uuid, p_excluir_salida uuid default null
) returns void
language plpgsql set search_path = public as $$
declare
  v_hasta  timestamptz := fn_sumar_horas_laborales(p_regreso, fn_parametro_num('horas_revision', 4));
  v_v      uuid;
  v_conf   text;
  v_nombre text;
begin
  foreach v_v in array p_vehiculos loop
    select nombre into v_nombre from vehiculo where id = v_v;

    select string_agg(distinct o.descripcion, '; ') into v_conf
      from fn_ocupaciones(p_desde, v_hasta, p_excluir_salida) o
     where o.vehiculo_id = v_v;

    if v_conf is not null then
      raise exception 'SIN_CUPO: % ya no está disponible del % al %. Ocupado por: %.',
        v_nombre, fn_fmt_fecha(p_desde), fn_fmt_fecha(p_regreso), v_conf;
    end if;

    begin
      insert into asignacion_vehiculo (vehiculo_id, salida_fecha_id, reserva_sg_id, ocupado_desde, ocupado_hasta)
      values (v_v, p_salida_fecha_id, p_reserva_sg_id, p_desde, v_hasta);
    exception when exclusion_violation then
      raise exception 'SIN_CUPO: % no está disponible en esas fechas (conflicto de asignación).', v_nombre;
    end;
  end loop;
end $$;

-- =====================================================================
-- fn_guardar_salida: crea o edita una salida. Devuelve {salida_id, estado, alertas, ...}
-- =====================================================================
create or replace function fn_guardar_salida(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid        uuid := auth.uid();
  v_rol        text := fn_rol();
  v_id         uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_programas  uuid[];
  v_asignaturas uuid[];
  v_docentes   uuid[];
  v_ciudades   uuid[];
  v_est        int  := coalesce((p_payload ->> 'num_estudiantes')::int, 0);
  v_requiere   boolean := coalesce((p_payload ->> 'requiere_transporte_institucional')::boolean, false);
  v_tipo       text := coalesce(nullif(p_payload ->> 'tipo_transporte', ''), 'ninguno');
  v_contrato   uuid;
  v_periodo    uuid;
  v_lugar      text := btrim(coalesce(p_payload ->> 'lugar', ''));
  v_objetivo   text := btrim(coalesce(p_payload ->> 'objetivo', ''));
  v_actual     salida%rowtype;
  v_alertas    jsonb;
  v_msg        text;
  v_claves     text[] := '{}';
  v_obs_ok     jsonb  := '[]'::jsonb;
  v_o          jsonb;
  v_row        record;
  v_valor      text;
  v_poliza     boolean := false;
  v_viaticos   int;
  v_inscripcion numeric;
  v_f          jsonb;
  v_conductor  boolean;
begin
  if coalesce(v_rol, '') not in ('jefe_departamento', 'admin') then
    raise exception 'NO_AUTORIZADO: solo los jefes de departamento pueden registrar salidas.';
  end if;

  -- Conjuntos de ids (sin repetidos)
  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_programas
    from jsonb_array_elements_text(coalesce(p_payload -> 'programas', '[]'::jsonb)) x;
  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_asignaturas
    from jsonb_array_elements_text(coalesce(p_payload -> 'asignaturas', '[]'::jsonb)) x;
  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_docentes
    from jsonb_array_elements_text(coalesce(p_payload -> 'docentes', '[]'::jsonb)) x;
  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_ciudades
    from jsonb_array_elements_text(coalesce(p_payload -> 'ciudades', '[]'::jsonb)) x;

  -- Validaciones de forma
  if cardinality(v_programas) = 0 then raise exception 'VALIDACION: Debe seleccionar al menos un programa.'; end if;
  if cardinality(v_asignaturas) = 0 then raise exception 'VALIDACION: Debe seleccionar al menos una asignatura.'; end if;
  if cardinality(v_ciudades) = 0 then raise exception 'VALIDACION: Debe seleccionar al menos una ciudad de práctica.'; end if;
  if cardinality(v_docentes) = 0 then raise exception 'VALIDACION: Debe seleccionar al menos un docente tutor.'; end if;
  if v_lugar = '' then raise exception 'VALIDACION: El lugar de práctica es obligatorio.'; end if;
  if v_objetivo = '' then raise exception 'VALIDACION: El objetivo de la práctica es obligatorio.'; end if;
  if v_est <= 0 then raise exception 'VALIDACION: El número de estudiantes debe ser mayor que 0.'; end if;

  -- Programas permitidos (verificado en servidor, no solo en la interfaz)
  if v_rol = 'jefe_departamento'
     and exists (select 1 from unnest(v_programas) p
                  where p not in (select programa_id from usuario_programa where usuario_id = v_uid)) then
    raise exception 'PROGRAMA_NO_PERMITIDO: no puede registrar salidas de programas que no tiene asignados.';
  end if;

  -- Fechas: al menos una, regreso > salida y sin solaparse entre sí
  if jsonb_typeof(p_payload -> 'fechas') is distinct from 'array' or jsonb_array_length(p_payload -> 'fechas') = 0 then
    raise exception 'FECHAS_INVALIDAS: debe indicar al menos una fecha de salida y regreso.';
  end if;
  for v_f in select value from jsonb_array_elements(p_payload -> 'fechas') loop
    if (v_f ->> 'fecha_hora_salida') is null or (v_f ->> 'fecha_hora_regreso') is null
       or (v_f ->> 'fecha_hora_regreso')::timestamptz <= (v_f ->> 'fecha_hora_salida')::timestamptz then
      raise exception 'FECHAS_INVALIDAS: la fecha de regreso debe ser posterior a la de salida.';
    end if;
  end loop;
  if exists (
    select 1
      from jsonb_array_elements(p_payload -> 'fechas') with ordinality as a(value, i)
      join jsonb_array_elements(p_payload -> 'fechas') with ordinality as b(value, j) on a.i < b.j
     where tstzrange((a.value ->> 'fecha_hora_salida')::timestamptz, (a.value ->> 'fecha_hora_regreso')::timestamptz)
        && tstzrange((b.value ->> 'fecha_hora_salida')::timestamptz, (b.value ->> 'fecha_hora_regreso')::timestamptz)
  ) then
    raise exception 'FECHAS_INVALIDAS: las fechas de una misma salida no pueden solaparse.';
  end if;

  -- Edición: la salida debe existir, ser visible y estar registrada o devuelta
  if v_id is not null then
    select * into v_actual from salida where id = v_id for update;
    if not found then raise exception 'NO_ENCONTRADO: la salida no existe.'; end if;
    if not fn_puede_ver_salida(v_id) then
      raise exception 'NO_AUTORIZADO: no tiene permiso sobre esta salida.';
    end if;
    if v_actual.estado not in ('registrada', 'devuelta') then
      raise exception 'ESTADO_INVALIDO: solo se pueden editar salidas en estado registrada o devuelta (estado actual: %).', v_actual.estado;
    end if;
    v_periodo := v_actual.periodo_id;
  else
    select id into v_periodo from periodo_academico
     where id = coalesce(nullif(p_payload ->> 'periodo_id', '')::uuid, (select id from periodo_academico where activo));
    if v_periodo is null then raise exception 'SIN_PERIODO_ACTIVO: no hay un periodo académico activo.'; end if;
  end if;

  -- Observaciones predeterminadas: validación, exclusiones y campos derivados
  for v_o in select value from jsonb_array_elements(coalesce(p_payload -> 'observaciones', '[]'::jsonb)) loop
    select * into v_row from observacion_predefinida
     where id = (v_o ->> 'observacion_id')::uuid and activo and aplica_a = 'salida';
    if not found then
      raise exception 'OBSERVACION_INVALIDA: una de las observaciones seleccionadas no existe o no aplica a salidas.';
    end if;
    continue when v_row.clave = any(v_claves);
    v_claves := v_claves || v_row.clave::text;
    v_valor := nullif(btrim(coalesce(v_o ->> 'valor', '')), '');

    if v_row.requiere_valor then
      if v_valor is null then
        raise exception 'VALIDACION: la observación "%" requiere un valor.', v_row.texto;
      end if;
      if v_row.tipo_valor = 'entero' then
        if v_valor !~ '^\d+$' then
          raise exception 'VALIDACION: la observación "%" requiere un número entero.', v_row.texto;
        end if;
      else
        if v_valor !~ '^\d+(\.\d+)?$' then
          raise exception 'VALIDACION: la observación "%" requiere un valor numérico.', v_row.texto;
        end if;
      end if;
      if v_valor::numeric <= 0 then
        raise exception 'VALIDACION: la observación "%" requiere un valor mayor que 0.', v_row.texto;
      end if;
      if v_row.clave = 'viaticos_docentes' then v_viaticos := v_valor::int; end if;
      if v_row.clave = 'inscripcion'       then v_inscripcion := v_valor::numeric; end if;
    else
      v_valor := null;
    end if;
    if v_row.clave = 'poliza' then v_poliza := true; end if;

    v_obs_ok := v_obs_ok || jsonb_build_array(jsonb_build_object('observacion_id', v_row.id, 'valor', v_valor));
  end loop;

  -- Las observaciones "bus institucional" / "sin bus" son excluyentes y deben coincidir con el campo.
  if 'bus_institucional' = any(v_claves) and 'sin_bus' = any(v_claves) then
    raise exception 'OBSERVACIONES_EXCLUYENTES: no puede marcar a la vez "se requiere bus institucional" y "no se requiere bus institucional".';
  end if;
  if ('bus_institucional' = any(v_claves) and not v_requiere)
     or ('sin_bus' = any(v_claves) and v_requiere) then
    raise exception 'OBSERVACION_TRANSPORTE_INCONSISTENTE: la observación de bus institucional no coincide con "¿Requiere transporte institucional?".';
  end if;

  -- Alertas y reglas de transporte (siempre en servidor)
  v_alertas := fn_alertas_salida(
    p_payload || jsonb_build_object('salida_id', v_id, 'num_docentes', cardinality(v_docentes),
                                    'programas', to_jsonb(v_programas), 'ciudades', to_jsonb(v_ciudades)));

  if not v_requiere then
    v_tipo := 'ninguno';
  else
    if v_tipo not in ('propio', 'externo', 'ninguno') then
      raise exception 'VALIDACION: tipo de transporte inválido.';
    end if;
    if v_tipo = 'propio' and not (v_alertas ->> 'transporte_propio_permitido')::boolean then
      select a ->> 'mensaje' into v_msg
        from jsonb_array_elements(v_alertas -> 'alertas') a
       where a ->> 'nivel' = 'roja' limit 1;
      raise exception 'SIN_CUPO: %', coalesce(v_msg, 'No hay vehículos institucionales disponibles para esas fechas.');
    end if;
    if v_tipo = 'externo' then
      v_contrato := nullif(v_alertas ->> 'contrato_id', '')::uuid;
      if v_contrato is null then
        raise exception 'SIN_CONTRATO_ACTIVO: no hay contrato de transporte externo activo para esas fechas.';
      end if;
    end if;
    if v_tipo = 'ninguno' and not fn_parametro_bool('permitir_registro_sin_cupo', true) then
      raise exception 'TRANSPORTE_REQUERIDO: si requiere transporte institucional debe elegir transporte propio o externo.';
    end if;
  end if;
  v_conductor := coalesce((v_alertas ->> 'requiere_conductor_adicional')::boolean, false);

  -- Persistencia
  if v_id is null then
    insert into salida (periodo_id, creado_por, objetivo, lugar, num_estudiantes,
                        requiere_transporte_institucional, tipo_transporte, contrato_id,
                        requiere_conductor_adicional, requiere_poliza, num_docentes_viaticos,
                        inscripcion_por_estudiante, observacion_libre, estado)
    values (v_periodo, v_uid, v_objetivo, v_lugar, v_est,
            v_requiere, v_tipo, v_contrato,
            v_conductor, v_poliza, v_viaticos,
            v_inscripcion, nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''), 'registrada')
    returning id into v_id;
  else
    update salida
       set objetivo = v_objetivo, lugar = v_lugar, num_estudiantes = v_est,
           requiere_transporte_institucional = v_requiere, tipo_transporte = v_tipo, contrato_id = v_contrato,
           requiere_conductor_adicional = v_conductor, requiere_poliza = v_poliza,
           num_docentes_viaticos = v_viaticos, inscripcion_por_estudiante = v_inscripcion,
           observacion_libre = nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''),
           estado = 'registrada'
     where id = v_id;
    delete from salida_programa    where salida_id = v_id;
    delete from salida_asignatura  where salida_id = v_id;
    delete from salida_docente     where salida_id = v_id;
    delete from salida_ciudad      where salida_id = v_id;
    delete from salida_fecha       where salida_id = v_id;
    delete from salida_observacion where salida_id = v_id;
  end if;

  insert into salida_programa   (salida_id, programa_id)   select v_id, x from unnest(v_programas) x;
  insert into salida_asignatura (salida_id, asignatura_id) select v_id, x from unnest(v_asignaturas) x;
  insert into salida_docente    (salida_id, docente_id)    select v_id, x from unnest(v_docentes) x;
  insert into salida_ciudad     (salida_id, ciudad_id)     select v_id, x from unnest(v_ciudades) x;
  insert into salida_fecha      (salida_id, fecha_hora_salida, fecha_hora_regreso)
    select v_id, (f.value ->> 'fecha_hora_salida')::timestamptz, (f.value ->> 'fecha_hora_regreso')::timestamptz
      from jsonb_array_elements(p_payload -> 'fechas') as f(value);
  insert into salida_observacion (salida_id, observacion_id, valor)
    select v_id, (o.value ->> 'observacion_id')::uuid, nullif(o.value ->> 'valor', '')
      from jsonb_array_elements(v_obs_ok) as o(value);

  return jsonb_build_object(
    'salida_id', v_id,
    'estado', 'registrada',
    'tipo_transporte', v_tipo,
    'requiere_conductor_adicional', v_conductor,
    'alertas', v_alertas -> 'alertas'
  );
end $$;

-- =====================================================================
-- fn_aprobar_salida: transacción atómica con verificación final de disponibilidad.
-- Concurrencia: se bloquean las filas de `vehiculo` involucradas (en orden de id, sin interbloqueos)
-- y además actúa la exclusion constraint de asignacion_vehiculo como red de seguridad.
-- =====================================================================
create or replace function fn_aprobar_salida(
  p_salida_id uuid, p_vehiculos uuid[], p_tipo_transporte text, p_comentario text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_s         salida%rowtype;
  v_tipo      text := coalesce(nullif(p_tipo_transporte, ''), 'ninguno');
  v_vehiculos uuid[];
  v_personas  int;
  v_cap       int;
  v_contrato  uuid;
  v_fecha     record;
  v_min       date;
  v_max       date;
begin
  if coalesce(fn_rol(), '') <> 'vicerrectoria' then
    raise exception 'NO_AUTORIZADO: solo Vicerrectoría puede aprobar solicitudes.';
  end if;

  select * into v_s from salida where id = p_salida_id for update;
  if not found then raise exception 'NO_ENCONTRADO: la salida no existe.'; end if;
  if v_s.estado <> 'registrada' then
    raise exception 'ESTADO_INVALIDO: solo se pueden aprobar salidas en estado registrada (estado actual: %).', v_s.estado;
  end if;

  if not v_s.requiere_transporte_institucional then
    v_tipo := 'ninguno';
  end if;
  if v_tipo not in ('propio', 'externo', 'ninguno') then
    raise exception 'VALIDACION: tipo de transporte inválido.';
  end if;

  if v_tipo = 'propio' then
    select coalesce(array_agg(distinct x), '{}'::uuid[]) into v_vehiculos from unnest(coalesce(p_vehiculos, '{}'::uuid[])) x;
    if cardinality(v_vehiculos) = 0 then
      raise exception 'VALIDACION: debe seleccionar al menos un vehículo para transporte propio.';
    end if;
    if (select count(*) from vehiculo where id = any(v_vehiculos) and activo) <> cardinality(v_vehiculos) then
      raise exception 'VEHICULO_INVALIDO: alguno de los vehículos no existe o está inactivo.';
    end if;

    -- Bloqueo ordenado de los vehículos para serializar aprobaciones concurrentes.
    perform 1 from vehiculo where id = any(v_vehiculos) order by id for update;

    v_personas := v_s.num_estudiantes + v_s.num_docentes;
    select coalesce(sum(capacidad_util), 0) into v_cap from vehiculo where id = any(v_vehiculos);
    if v_cap < v_personas then
      raise exception 'CAPACIDAD_INSUFICIENTE: los vehículos seleccionados suman % cupos útiles y se requieren % (estudiantes y docentes).', v_cap, v_personas;
    end if;

    -- Verificación final + creación de asignaciones por cada fecha.
    for v_fecha in select id, fecha_hora_salida, fecha_hora_regreso from salida_fecha
                    where salida_id = p_salida_id order by fecha_hora_salida loop
      perform fn_asignar_vehiculos(v_vehiculos, v_fecha.fecha_hora_salida, v_fecha.fecha_hora_regreso,
                                   v_fecha.id, null, p_salida_id);
    end loop;
    v_contrato := null;

  elsif v_tipo = 'externo' then
    select min((fecha_hora_salida  at time zone 'America/Bogota')::date),
           max((fecha_hora_regreso at time zone 'America/Bogota')::date)
      into v_min, v_max from salida_fecha where salida_id = p_salida_id;
    v_contrato := fn_contrato_para(v_min, v_max);
    if v_contrato is null then
      raise exception 'SIN_CONTRATO_ACTIVO: no hay contrato de transporte externo activo y vigente para esas fechas.';
    end if;
  end if;

  update salida
     set estado = 'aprobada', tipo_transporte = v_tipo, contrato_id = v_contrato,
         revisado_por = auth.uid(), fecha_revision = now(),
         comentario_revision = nullif(btrim(coalesce(p_comentario, '')), '')
   where id = p_salida_id;

  return jsonb_build_object(
    'salida_id', p_salida_id,
    'estado', 'aprobada',
    'tipo_transporte', v_tipo,
    'asignaciones', coalesce((
      select jsonb_agg(jsonb_build_object('vehiculo_id', a.vehiculo_id, 'salida_fecha_id', a.salida_fecha_id,
                                          'ocupado_desde', a.ocupado_desde, 'ocupado_hasta', a.ocupado_hasta))
        from asignacion_vehiculo a join salida_fecha sf on sf.id = a.salida_fecha_id
       where sf.salida_id = p_salida_id), '[]'::jsonb)
  );
end $$;

-- ---------- Rechazar / devolver (comentario obligatorio) -----------------
-- INTERNA
create or replace function fn_cambiar_estado_revision(p_tipo text, p_id uuid, p_nuevo text, p_comentario text)
returns void
language plpgsql set search_path = public as $$
begin
  if coalesce(fn_rol(), '') <> 'vicerrectoria' then
    raise exception 'NO_AUTORIZADO: solo Vicerrectoría puede revisar solicitudes.';
  end if;
  if btrim(coalesce(p_comentario, '')) = '' then
    raise exception 'COMENTARIO_OBLIGATORIO: debe escribir un comentario para %.',
      case p_nuevo when 'rechazada' then 'rechazar' else 'devolver' end;
  end if;

  if p_tipo = 'salida' then
    update salida set estado = p_nuevo, revisado_por = auth.uid(), fecha_revision = now(),
                      comentario_revision = btrim(p_comentario)
     where id = p_id and estado = 'registrada';
  elsif p_tipo = 'tutoria' then
    update tutoria set estado = p_nuevo, revisado_por = auth.uid(), fecha_revision = now(),
                       comentario_revision = btrim(p_comentario)
     where id = p_id and estado = 'registrada';
  else
    raise exception 'TIPO_INVALIDO: el tipo debe ser salida o tutoria.';
  end if;

  if not found then
    raise exception 'ESTADO_INVALIDO: la solicitud no existe o no está en estado registrada.';
  end if;
end $$;

create or replace function fn_rechazar(p_tipo text, p_id uuid, p_comentario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_cambiar_estado_revision(p_tipo, p_id, 'rechazada', p_comentario);
end $$;

create or replace function fn_devolver(p_tipo text, p_id uuid, p_comentario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform fn_cambiar_estado_revision(p_tipo, p_id, 'devuelta', p_comentario);
end $$;

-- ---------- Cancelar --------------------------------------------------------
-- El autor cancela mientras no esté aprobada; una aprobada solo la cancela Vicerrectoría
-- y libera los vehículos.
create or replace function fn_cancelar(p_tipo text, p_id uuid, p_comentario text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_rol    text := fn_rol();
  v_estado text;
  v_vice   boolean;
begin
  if p_tipo = 'salida' then
    select estado into v_estado from salida where id = p_id for update;
    if not found then raise exception 'NO_ENCONTRADO: la salida no existe.'; end if;
  elsif p_tipo = 'tutoria' then
    select estado into v_estado from tutoria where id = p_id for update;
    if not found then raise exception 'NO_ENCONTRADO: la tutoría no existe.'; end if;
  else
    raise exception 'TIPO_INVALIDO: el tipo debe ser salida o tutoria.';
  end if;

  v_vice := (v_rol = 'vicerrectoria');
  if v_vice then
    if v_estado not in ('registrada', 'devuelta', 'aprobada') then
      raise exception 'ESTADO_INVALIDO: no se puede cancelar una solicitud en estado %.', v_estado;
    end if;
  elsif v_rol in ('jefe_departamento', 'admin') then
    if not (case p_tipo when 'salida' then fn_puede_ver_salida(p_id) else fn_puede_ver_tutoria(p_id) end) then
      raise exception 'NO_AUTORIZADO: no tiene permiso sobre esta solicitud.';
    end if;
    if v_estado not in ('registrada', 'devuelta') then
      raise exception 'ESTADO_INVALIDO: una solicitud aprobada solo puede cancelarla Vicerrectoría.';
    end if;
  else
    raise exception 'NO_AUTORIZADO: su rol no puede cancelar solicitudes.';
  end if;

  if p_tipo = 'salida' then
    -- Libera los vehículos (solo existen asignaciones si estaba aprobada).
    delete from asignacion_vehiculo
     where salida_fecha_id in (select id from salida_fecha where salida_id = p_id);
    update salida
       set estado = 'cancelada',
           revisado_por        = case when v_vice then auth.uid() else revisado_por end,
           fecha_revision      = case when v_vice then now() else fecha_revision end,
           comentario_revision = case when v_vice then coalesce(nullif(btrim(coalesce(p_comentario, '')), ''), comentario_revision)
                                      else comentario_revision end
     where id = p_id;
  else
    update tutoria
       set estado = 'cancelada',
           revisado_por        = case when v_vice then auth.uid() else revisado_por end,
           fecha_revision      = case when v_vice then now() else fecha_revision end,
           comentario_revision = case when v_vice then coalesce(nullif(btrim(coalesce(p_comentario, '')), ''), comentario_revision)
                                      else comentario_revision end
     where id = p_id;
  end if;
end $$;

-- =====================================================================
-- fn_detalle_aprobacion: lo que ve Vicerrectoría al abrir una solicitud
-- (alertas vigentes, competidores por fecha de registro, vehículos sugeridos).
-- =====================================================================
create or replace function fn_detalle_aprobacion(p_tipo text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_s        salida%rowtype;
  v_t        tutoria%rowtype;
  v_horas    numeric := fn_parametro_num('horas_revision', 4);
  v_payload  jsonb;
  v_alertas  jsonb;
  v_comp     jsonb;
  v_rangos   jsonb;
  v_sug      uuid[];
begin
  if coalesce(fn_rol(), '') not in ('vicerrectoria', 'admin') then
    raise exception 'NO_AUTORIZADO: solo Vicerrectoría puede ver el detalle de aprobación.';
  end if;

  if p_tipo = 'salida' then
    select * into v_s from salida where id = p_id;
    if not found then raise exception 'NO_ENCONTRADO: la salida no existe.'; end if;

    v_payload := jsonb_build_object(
      'salida_id', v_s.id,
      'programas', coalesce((select jsonb_agg(programa_id) from salida_programa where salida_id = v_s.id), '[]'::jsonb),
      'ciudades',  coalesce((select jsonb_agg(ciudad_id)   from salida_ciudad   where salida_id = v_s.id), '[]'::jsonb),
      'num_estudiantes', v_s.num_estudiantes,
      'num_docentes', v_s.num_docentes,
      'requiere_transporte_institucional', v_s.requiere_transporte_institucional,
      'fechas', coalesce((select jsonb_agg(jsonb_build_object('fecha_hora_salida', fecha_hora_salida,
                                                              'fecha_hora_regreso', fecha_hora_regreso)
                                           order by fecha_hora_salida)
                            from salida_fecha where salida_id = v_s.id), '[]'::jsonb));
    v_alertas := fn_alertas_salida(v_payload);

    select coalesce(jsonb_agg(jsonb_build_object(
             'salida_id', s.id,
             'registrada_el', s.created_at,
             'programas', (select string_agg(distinct p.nombre, ', ')
                             from salida_programa sp join programa p on p.id = sp.programa_id where sp.salida_id = s.id),
             'num_personas', s.num_estudiantes + s.num_docentes,
             'fechas', (select jsonb_agg(jsonb_build_object('fecha_hora_salida', sf2.fecha_hora_salida,
                                                            'fecha_hora_regreso', sf2.fecha_hora_regreso)
                                         order by sf2.fecha_hora_salida)
                          from salida_fecha sf2 where sf2.salida_id = s.id)
           ) order by s.created_at), '[]'::jsonb)
      into v_comp
      from salida s
     where s.estado = 'registrada'
       and s.requiere_transporte_institucional
       and s.id <> v_s.id
       and exists (
         select 1
           from salida_fecha a
           join salida_fecha b on b.salida_id = v_s.id
          where a.salida_id = s.id
            and tstzrange(a.fecha_hora_salida, fn_sumar_horas_laborales(a.fecha_hora_regreso, v_horas))
             && tstzrange(b.fecha_hora_salida, fn_sumar_horas_laborales(b.fecha_hora_regreso, v_horas)));

    select jsonb_agg(jsonb_build_object('desde', fecha_hora_salida, 'hasta', fecha_hora_regreso))
      into v_rangos from salida_fecha where salida_id = v_s.id;
    v_sug := case when v_s.requiere_transporte_institucional
                  then fn_sugerir_vehiculos(v_s.num_estudiantes + v_s.num_docentes, v_rangos, v_s.id)
                  else '{}'::uuid[] end;

    return jsonb_build_object(
      'tipo', 'salida',
      'registrada_el', v_s.created_at,
      'alertas', v_alertas -> 'alertas',
      'transporte_externo_disponible', v_alertas -> 'transporte_externo_disponible',
      'contrato_id', v_alertas -> 'contrato_id',
      'requiere_conductor_adicional', v_s.requiere_conductor_adicional,
      'competidores', v_comp,
      'vehiculos_sugeridos', to_jsonb(v_sug)
    );

  elsif p_tipo = 'tutoria' then
    select * into v_t from tutoria where id = p_id;
    if not found then raise exception 'NO_ENCONTRADO: la tutoría no existe.'; end if;
    v_alertas := fn_alertas_tutoria(jsonb_build_object(
      'tutoria_id', v_t.id, 'docente_id', v_t.docente_id,
      'fecha_salida', v_t.fecha_salida, 'fecha_regreso', v_t.fecha_regreso));
    return jsonb_build_object('tipo', 'tutoria', 'registrada_el', v_t.created_at,
                              'alertas', v_alertas -> 'alertas',
                              'competidores', '[]'::jsonb, 'vehiculos_sugeridos', '[]'::jsonb);
  end if;

  raise exception 'TIPO_INVALIDO: el tipo debe ser salida o tutoria.';
end $$;
