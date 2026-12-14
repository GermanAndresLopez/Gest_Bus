-- =====================================================================
-- 011 · Tutorías (sin flota) y reservas de Servicios Generales
-- =====================================================================

-- ---------- Alertas de tutoría ------------------------------------------------
-- Solo cruce informativo por docente. NUNCA consulta ni ocupa la flota.
-- Payload: {tutoria_id?, docente_id, fecha_salida, fecha_regreso}
create or replace function fn_alertas_tutoria(p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_tut     uuid := nullif(p_payload ->> 'tutoria_id', '')::uuid;
  v_doc     uuid := nullif(p_payload ->> 'docente_id', '')::uuid;
  v_ini     timestamptz := (p_payload ->> 'fecha_salida')::timestamptz;
  v_fin     timestamptz := (p_payload ->> 'fecha_regreso')::timestamptz;
  v_d1      date;
  v_d2      date;
  v_nombre  text;
  v_alertas jsonb := '[]'::jsonb;
  v_txt     text := '';
  v_n       int := 0;
  v_rec     record;
begin
  if coalesce(fn_rol(), '') not in ('jefe_departamento', 'vicerrectoria', 'admin') then
    raise exception 'NO_AUTORIZADO: su rol no puede consultar alertas de tutorías.';
  end if;
  if v_doc is null or v_ini is null or v_fin is null then
    return jsonb_build_object('alertas', v_alertas);
  end if;
  if v_fin < v_ini then
    raise exception 'FECHAS_INVALIDAS: la fecha de regreso no puede ser anterior a la de salida.';
  end if;

  v_d1 := (v_ini at time zone 'America/Bogota')::date;
  v_d2 := (v_fin at time zone 'America/Bogota')::date;
  select nombre_completo into v_nombre from docente where id = v_doc;

  for v_rec in
    select 'tutoría'::text as tipo, t.estado::text as estado, t.fecha_salida as desde, t.fecha_regreso as hasta
      from tutoria t
     where t.docente_id = v_doc
       and t.estado in ('registrada', 'aprobada')
       and t.id is distinct from v_tut
       and daterange((t.fecha_salida  at time zone 'America/Bogota')::date,
                     (t.fecha_regreso at time zone 'America/Bogota')::date, '[]') && daterange(v_d1, v_d2, '[]')
    union all
    select 'salida'::text, s.estado::text, min(sf.fecha_hora_salida), max(sf.fecha_hora_regreso)
      from salida s
      join salida_docente sd on sd.salida_id = s.id
      join salida_fecha sf   on sf.salida_id = s.id
     where sd.docente_id = v_doc
       and s.estado in ('registrada', 'aprobada')
       and daterange((sf.fecha_hora_salida  at time zone 'America/Bogota')::date,
                     (sf.fecha_hora_regreso at time zone 'America/Bogota')::date, '[]') && daterange(v_d1, v_d2, '[]')
     group by s.id, s.estado
    order by desde
  loop
    v_n := v_n + 1;
    v_txt := v_txt || case when v_txt = '' then '' else '; ' end
             || v_rec.tipo || ' ' || v_rec.estado || ' del '
             || to_char(v_rec.desde at time zone 'America/Bogota', 'DD/MM/YYYY') || ' al '
             || to_char(v_rec.hasta at time zone 'America/Bogota', 'DD/MM/YYYY');
  end loop;

  if v_n > 0 then
    v_alertas := jsonb_build_array(jsonb_build_object(
      'nivel', 'azul', 'codigo', 'CRUCE_DOCENTE',
      'mensaje', format('El docente %s ya tiene %s actividad(es) en fechas que se cruzan: %s. (Aviso informativo; no bloquea el registro.)',
                        coalesce(v_nombre, ''), v_n, v_txt)));
  end if;

  return jsonb_build_object('alertas', v_alertas);
end $$;

-- ---------- Guardar tutoría ---------------------------------------------------
create or replace function fn_guardar_tutoria(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid       uuid := auth.uid();
  v_rol       text := fn_rol();
  v_id        uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_programa  uuid := nullif(p_payload ->> 'programa_id', '')::uuid;
  v_asignatura uuid := nullif(p_payload ->> 'asignatura_id', '')::uuid;
  v_docente   uuid := nullif(p_payload ->> 'docente_id', '')::uuid;
  v_ciudades  uuid[];
  v_lugar     text := btrim(coalesce(p_payload ->> 'lugar', ''));
  v_medio     text := p_payload ->> 'medio_transporte';
  v_ini       timestamptz := (p_payload ->> 'fecha_salida')::timestamptz;
  v_fin       timestamptz := (p_payload ->> 'fecha_regreso')::timestamptz;
  v_dur       numeric;
  v_periodo   uuid;
  v_actual    tutoria%rowtype;
  v_estudiantes jsonb := coalesce(p_payload -> 'estudiantes', '[]'::jsonb);
  v_e         jsonb;
  v_obs_ok    jsonb := '[]'::jsonb;
  v_o         jsonb;
  v_row       record;
  v_valor     text;
  v_alertas   jsonb;
begin
  if coalesce(v_rol, '') not in ('jefe_departamento', 'admin') then
    raise exception 'NO_AUTORIZADO: solo los jefes de departamento pueden registrar tutorías.';
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_ciudades
    from jsonb_array_elements_text(coalesce(p_payload -> 'ciudades', '[]'::jsonb)) x;

  if v_programa is null    then raise exception 'VALIDACION: Debe seleccionar el programa.'; end if;
  if v_asignatura is null  then raise exception 'VALIDACION: Debe seleccionar la asignatura.'; end if;
  if v_docente is null     then raise exception 'VALIDACION: Debe seleccionar el docente tutor o supervisor.'; end if;
  if cardinality(v_ciudades) = 0 then raise exception 'VALIDACION: Debe seleccionar al menos una ciudad de práctica.'; end if;
  if v_lugar = ''          then raise exception 'VALIDACION: El lugar de tutoría o supervisión es obligatorio.'; end if;
  if v_medio is null or v_medio not in ('aereo', 'terrestre') then
    raise exception 'VALIDACION: El medio de transporte debe ser aéreo o terrestre.';
  end if;
  if v_ini is null or v_fin is null or v_fin < v_ini then
    raise exception 'FECHAS_INVALIDAS: la fecha de regreso no puede ser anterior a la de salida.';
  end if;

  if jsonb_typeof(v_estudiantes) <> 'array' or jsonb_array_length(v_estudiantes) = 0 then
    raise exception 'VALIDACION: Debe registrar al menos un estudiante supervisado.';
  end if;
  for v_e in select value from jsonb_array_elements(v_estudiantes) loop
    if btrim(coalesce(v_e ->> 'nombre', '')) = '' then
      raise exception 'VALIDACION: todos los estudiantes supervisados deben tener nombre.';
    end if;
  end loop;

  if v_rol = 'jefe_departamento'
     and v_programa not in (select programa_id from usuario_programa where usuario_id = v_uid) then
    raise exception 'PROGRAMA_NO_PERMITIDO: no puede registrar tutorías de programas que no tiene asignados.';
  end if;

  if not exists (select 1 from asignatura where id = v_asignatura and programa_id = v_programa) then
    raise exception 'VALIDACION: la asignatura no pertenece al programa seleccionado.';
  end if;

  -- Duración en días (admite medio día). Por defecto: días calendario inclusivos.
  v_dur := coalesce(nullif(p_payload ->> 'duracion_dias', '')::numeric,
                    ((v_fin at time zone 'America/Bogota')::date - (v_ini at time zone 'America/Bogota')::date) + 1);
  if v_dur <= 0 or (v_dur * 2) <> trunc(v_dur * 2) then
    raise exception 'VALIDACION: la duración debe ser mayor que 0 y en pasos de 0,5 días.';
  end if;

  if v_id is not null then
    select * into v_actual from tutoria where id = v_id for update;
    if not found then raise exception 'NO_ENCONTRADO: la tutoría no existe.'; end if;
    if not fn_puede_ver_tutoria(v_id) then
      raise exception 'NO_AUTORIZADO: no tiene permiso sobre esta tutoría.';
    end if;
    if v_actual.estado not in ('registrada', 'devuelta') then
      raise exception 'ESTADO_INVALIDO: solo se pueden editar tutorías en estado registrada o devuelta (estado actual: %).', v_actual.estado;
    end if;
    v_periodo := v_actual.periodo_id;
  else
    select id into v_periodo from periodo_academico
     where id = coalesce(nullif(p_payload ->> 'periodo_id', '')::uuid, (select id from periodo_academico where activo));
    if v_periodo is null then raise exception 'SIN_PERIODO_ACTIVO: no hay un periodo académico activo.'; end if;
  end if;

  for v_o in select value from jsonb_array_elements(coalesce(p_payload -> 'observaciones', '[]'::jsonb)) loop
    select * into v_row from observacion_predefinida
     where id = (v_o ->> 'observacion_id')::uuid and activo and aplica_a = 'tutoria';
    if not found then
      raise exception 'OBSERVACION_INVALIDA: una de las observaciones seleccionadas no existe o no aplica a tutorías.';
    end if;
    v_valor := case when v_row.requiere_valor then nullif(btrim(coalesce(v_o ->> 'valor', '')), '') else null end;
    if v_row.requiere_valor and v_valor is null then
      raise exception 'VALIDACION: la observación "%" requiere un valor.', v_row.texto;
    end if;
    v_obs_ok := v_obs_ok || jsonb_build_array(jsonb_build_object('observacion_id', v_row.id, 'valor', v_valor));
  end loop;

  v_alertas := fn_alertas_tutoria(jsonb_build_object(
    'tutoria_id', v_id, 'docente_id', v_docente, 'fecha_salida', v_ini, 'fecha_regreso', v_fin));

  if v_id is null then
    insert into tutoria (periodo_id, creado_por, programa_id, asignatura_id, docente_id, lugar, medio_transporte,
                         fecha_salida, fecha_regreso, duracion_dias, observacion_libre, estado)
    values (v_periodo, v_uid, v_programa, v_asignatura, v_docente, v_lugar, v_medio,
            v_ini, v_fin, v_dur, nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''), 'registrada')
    returning id into v_id;
  else
    update tutoria
       set programa_id = v_programa, asignatura_id = v_asignatura, docente_id = v_docente,
           lugar = v_lugar, medio_transporte = v_medio, fecha_salida = v_ini, fecha_regreso = v_fin,
           duracion_dias = v_dur,
           observacion_libre = nullif(btrim(coalesce(p_payload ->> 'observacion_libre', '')), ''),
           estado = 'registrada'
     where id = v_id;
    delete from tutoria_ciudad      where tutoria_id = v_id;
    delete from tutoria_estudiante  where tutoria_id = v_id;
    delete from tutoria_observacion where tutoria_id = v_id;
  end if;

  insert into tutoria_ciudad (tutoria_id, ciudad_id) select v_id, x from unnest(v_ciudades) x;
  insert into tutoria_estudiante (tutoria_id, nombre, identificacion)
    select v_id, btrim(e.value ->> 'nombre'), nullif(btrim(coalesce(e.value ->> 'identificacion', '')), '')
      from jsonb_array_elements(v_estudiantes) as e(value);
  insert into tutoria_observacion (tutoria_id, observacion_id, valor)
    select v_id, (o.value ->> 'observacion_id')::uuid, nullif(o.value ->> 'valor', '')
      from jsonb_array_elements(v_obs_ok) as o(value)
    on conflict do nothing;

  return jsonb_build_object('tutoria_id', v_id, 'estado', 'registrada', 'duracion_dias', v_dur,
                            'alertas', v_alertas -> 'alertas');
end $$;

create or replace function fn_aprobar_tutoria(p_id uuid, p_comentario text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(fn_rol(), '') <> 'vicerrectoria' then
    raise exception 'NO_AUTORIZADO: solo Vicerrectoría puede aprobar solicitudes.';
  end if;
  update tutoria
     set estado = 'aprobada', revisado_por = auth.uid(), fecha_revision = now(),
         comentario_revision = nullif(btrim(coalesce(p_comentario, '')), '')
   where id = p_id and estado = 'registrada';
  if not found then
    raise exception 'ESTADO_INVALIDO: la tutoría no existe o no está en estado registrada.';
  end if;
end $$;

-- =====================================================================
-- Reservas de Servicios Generales
-- =====================================================================
-- Payload: {id?, motivo, descripcion?, ciudad_id?, num_personas, fecha_hora_salida,
--           fecha_hora_regreso, vehiculos:[uuid]}
-- Si reservas_sg_requieren_aprobacion = false (por defecto) la reserva queda APROBADA y ocupa
-- los vehículos de inmediato; si es true queda `registrada` y Vicerrectoría asigna al aprobar.
create or replace function fn_guardar_reserva_sg(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid       uuid := auth.uid();
  v_rol       text := fn_rol();
  v_id        uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_motivo    text := btrim(coalesce(p_payload ->> 'motivo', ''));
  v_personas  int  := coalesce((p_payload ->> 'num_personas')::int, 0);
  v_ini       timestamptz := (p_payload ->> 'fecha_hora_salida')::timestamptz;
  v_fin       timestamptz := (p_payload ->> 'fecha_hora_regreso')::timestamptz;
  v_vehiculos uuid[];
  v_aprobacion boolean := fn_parametro_bool('reservas_sg_requieren_aprobacion', false);
  v_estado    text;
  v_cap       int;
  v_actual    reserva_sg%rowtype;
begin
  if coalesce(v_rol, '') not in ('servicios_generales', 'admin') then
    raise exception 'NO_AUTORIZADO: solo Servicios Generales puede registrar reservas.';
  end if;
  if v_motivo = '' then raise exception 'VALIDACION: el motivo de la reserva es obligatorio.'; end if;
  if v_personas <= 0 then raise exception 'VALIDACION: el número de personas debe ser mayor que 0.'; end if;
  if v_ini is null or v_fin is null or v_fin <= v_ini then
    raise exception 'FECHAS_INVALIDAS: la fecha de regreso debe ser posterior a la de salida.';
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}'::uuid[]) into v_vehiculos
    from jsonb_array_elements_text(coalesce(p_payload -> 'vehiculos', '[]'::jsonb)) x;

  if v_id is not null then
    select * into v_actual from reserva_sg where id = v_id for update;
    if not found then raise exception 'NO_ENCONTRADO: la reserva no existe.'; end if;
    if v_actual.estado not in ('registrada', 'aprobada') then
      raise exception 'ESTADO_INVALIDO: no se puede editar una reserva en estado %.', v_actual.estado;
    end if;
    delete from asignacion_vehiculo where reserva_sg_id = v_id;   -- se vuelven a crear abajo
  end if;

  v_estado := case when v_aprobacion then 'registrada' else 'aprobada' end;

  if v_id is null then
    insert into reserva_sg (creado_por, motivo, descripcion, ciudad_id, num_personas,
                            fecha_hora_salida, fecha_hora_regreso, estado)
    values (v_uid, v_motivo, nullif(btrim(coalesce(p_payload ->> 'descripcion', '')), ''),
            nullif(p_payload ->> 'ciudad_id', '')::uuid, v_personas, v_ini, v_fin, v_estado)
    returning id into v_id;
  else
    update reserva_sg
       set motivo = v_motivo, descripcion = nullif(btrim(coalesce(p_payload ->> 'descripcion', '')), ''),
           ciudad_id = nullif(p_payload ->> 'ciudad_id', '')::uuid, num_personas = v_personas,
           fecha_hora_salida = v_ini, fecha_hora_regreso = v_fin, estado = v_estado
     where id = v_id;
  end if;

  if v_estado = 'aprobada' then
    if cardinality(v_vehiculos) = 0 then
      raise exception 'VALIDACION: debe seleccionar al menos un vehículo para la reserva.';
    end if;
    if (select count(*) from vehiculo where id = any(v_vehiculos) and activo) <> cardinality(v_vehiculos) then
      raise exception 'VEHICULO_INVALIDO: alguno de los vehículos no existe o está inactivo.';
    end if;
    perform 1 from vehiculo where id = any(v_vehiculos) order by id for update;
    select coalesce(sum(capacidad_util), 0) into v_cap from vehiculo where id = any(v_vehiculos);
    if v_cap < v_personas then
      raise exception 'CAPACIDAD_INSUFICIENTE: los vehículos seleccionados suman % cupos útiles y se requieren %.', v_cap, v_personas;
    end if;
    perform fn_asignar_vehiculos(v_vehiculos, v_ini, v_fin, null, v_id, null);
  end if;

  return jsonb_build_object('reserva_id', v_id, 'estado', v_estado);
end $$;

-- Aprobación de una reserva (solo aplica si reservas_sg_requieren_aprobacion = true).
create or replace function fn_aprobar_reserva_sg(p_id uuid, p_vehiculos uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_r   reserva_sg%rowtype;
  v_veh uuid[];
  v_cap int;
begin
  if coalesce(fn_rol(), '') <> 'vicerrectoria' then
    raise exception 'NO_AUTORIZADO: solo Vicerrectoría puede aprobar reservas.';
  end if;
  select * into v_r from reserva_sg where id = p_id for update;
  if not found then raise exception 'NO_ENCONTRADO: la reserva no existe.'; end if;
  if v_r.estado <> 'registrada' then
    raise exception 'ESTADO_INVALIDO: solo se pueden aprobar reservas registradas (estado actual: %).', v_r.estado;
  end if;

  select coalesce(array_agg(distinct x), '{}'::uuid[]) into v_veh from unnest(coalesce(p_vehiculos, '{}'::uuid[])) x;
  if cardinality(v_veh) = 0 then raise exception 'VALIDACION: debe seleccionar al menos un vehículo.'; end if;
  if (select count(*) from vehiculo where id = any(v_veh) and activo) <> cardinality(v_veh) then
    raise exception 'VEHICULO_INVALIDO: alguno de los vehículos no existe o está inactivo.';
  end if;
  perform 1 from vehiculo where id = any(v_veh) order by id for update;
  select coalesce(sum(capacidad_util), 0) into v_cap from vehiculo where id = any(v_veh);
  if v_cap < v_r.num_personas then
    raise exception 'CAPACIDAD_INSUFICIENTE: los vehículos seleccionados suman % cupos útiles y se requieren %.', v_cap, v_r.num_personas;
  end if;

  perform fn_asignar_vehiculos(v_veh, v_r.fecha_hora_salida, v_r.fecha_hora_regreso, null, p_id, null);
  update reserva_sg set estado = 'aprobada' where id = p_id;
end $$;

create or replace function fn_cancelar_reserva_sg(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(fn_rol(), '') not in ('servicios_generales', 'vicerrectoria', 'admin') then
    raise exception 'NO_AUTORIZADO: su rol no puede cancelar reservas.';
  end if;
  update reserva_sg set estado = 'cancelada' where id = p_id and estado in ('registrada', 'aprobada');
  if not found then
    raise exception 'ESTADO_INVALIDO: la reserva no existe o ya está cancelada o rechazada.';
  end if;
  delete from asignacion_vehiculo where reserva_sg_id = p_id;   -- libera los vehículos
end $$;
