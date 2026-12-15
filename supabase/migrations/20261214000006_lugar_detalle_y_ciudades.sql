-- 020 · Detalle del lugar de la salida y ciudades a demanda.
--  · salida.lugar_detalle: dirección, coordenadas, distancia (km) y tiempo en bus, calculados al registrar.
--  · ciudad: el jefe de departamento puede crear la ciudad que elija (la lista completa de municipios sale de una
--    librería del frontend; en la base solo quedan las ciudades que de verdad se usan).
--  · fn_guardar_salida: guarda lugar_detalle y deja de exigir tipo de transporte (lo asigna Vicerrectoría).
alter table salida add column if not exists lugar_detalle jsonb;

create policy ciudad_jefe_crea on ciudad for insert to authenticated
  with check (fn_rol() = 'jefe_departamento');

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
  v_detalle    jsonb := case when jsonb_typeof(p_payload -> 'lugar_detalle') = 'object' then p_payload -> 'lugar_detalle' end;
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
    -- Quien registra solo indica si requiere transporte; el vehículo lo asigna Vicerrectoría al aprobar.
  end if;
  v_conductor := coalesce((v_alertas ->> 'requiere_conductor_adicional')::boolean, false);

  -- Persistencia
  if v_id is null then
    insert into salida (periodo_id, creado_por, objetivo, lugar, num_estudiantes,
                        requiere_transporte_institucional, tipo_transporte, contrato_id,
                        requiere_conductor_adicional, requiere_poliza, num_docentes_viaticos,
                        inscripcion_por_estudiante, observacion_libre, estado, lugar_detalle)
    values (v_periodo, v_uid, v_objetivo, v_lugar, v_est,
            v_requiere, v_tipo, v_contrato,
            v_conductor, v_poliza, v_viaticos,
            v_inscripcion, nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''), 'registrada', v_detalle)
    returning id into v_id;
  else
    update salida
       set objetivo = v_objetivo, lugar = v_lugar, num_estudiantes = v_est,
           requiere_transporte_institucional = v_requiere, tipo_transporte = v_tipo, contrato_id = v_contrato,
           requiere_conductor_adicional = v_conductor, requiere_poliza = v_poliza,
           num_docentes_viaticos = v_viaticos, inscripcion_por_estudiante = v_inscripcion,
           observacion_libre = nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''),
           estado = 'registrada', lugar_detalle = v_detalle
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
