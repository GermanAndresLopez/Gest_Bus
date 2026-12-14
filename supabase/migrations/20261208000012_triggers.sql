-- =====================================================================
-- 012 · Triggers: notificaciones, auditoría y bloqueos
-- =====================================================================

-- ---------- Helpers de notificación (INTERNOS) ---------------------------------
create or replace function fn_notificar_rol(
  p_rol text, p_titulo text, p_mensaje text, p_tipo text, p_ref_tipo text, p_ref_id uuid
) returns void
language sql security definer set search_path = public as $$
  insert into notificacion (usuario_id, titulo, mensaje, tipo, referencia_tipo, referencia_id)
  select id, p_titulo, p_mensaje, p_tipo, p_ref_tipo, p_ref_id
    from perfil where rol = p_rol and activo
$$;

create or replace function fn_notificar_usuario(
  p_usuario uuid, p_titulo text, p_mensaje text, p_tipo text, p_ref_tipo text, p_ref_id uuid
) returns void
language sql security definer set search_path = public as $$
  insert into notificacion (usuario_id, titulo, mensaje, tipo, referencia_tipo, referencia_id)
  select id, p_titulo, p_mensaje, p_tipo, p_ref_tipo, p_ref_id
    from perfil where id = p_usuario and activo
$$;

-- ---------- Notificaciones de salidas -------------------------------------------
-- nueva solicitud -> Vicerrectoría; aprobada/rechazada/devuelta -> autor;
-- aprobada y cancelada-tras-aprobar -> Servicios Generales.
create or replace function fn_salida_notificar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_veh text;
begin
  if tg_op = 'INSERT' then
    if new.estado = 'registrada' then
      perform fn_notificar_rol('vicerrectoria', 'Nueva salida registrada',
        format('Nueva solicitud de salida a %s (%s estudiantes) en espera de aprobación.', new.lugar, new.num_estudiantes),
        'nueva_solicitud', 'salida', new.id);
    end if;
    return null;
  end if;

  if new.estado is not distinct from old.estado then
    return null;
  end if;

  if new.estado = 'registrada' then                 -- devuelta -> corregida y reenviada
    perform fn_notificar_rol('vicerrectoria', 'Salida corregida y reenviada',
      format('La solicitud de salida a %s fue corregida y está de nuevo en espera de aprobación.', new.lugar),
      'nueva_solicitud', 'salida', new.id);

  elsif new.estado = 'aprobada' then
    perform fn_notificar_usuario(new.creado_por, 'Salida aprobada',
      format('Su solicitud de salida a %s fue aprobada.', new.lugar), 'aprobada', 'salida', new.id);
    select string_agg(distinct v.nombre, ', ') into v_veh
      from asignacion_vehiculo a
      join vehiculo v      on v.id = a.vehiculo_id
      join salida_fecha sf on sf.id = a.salida_fecha_id
     where sf.salida_id = new.id;
    perform fn_notificar_rol('servicios_generales', 'Salida aprobada',
      format('Salida a %s aprobada. Transporte: %s%s.', new.lugar, new.tipo_transporte,
             case when v_veh is not null then ' (' || v_veh || ')' else '' end),
      'aprobada', 'salida', new.id);

  elsif new.estado = 'rechazada' then
    perform fn_notificar_usuario(new.creado_por, 'Salida rechazada',
      format('Su solicitud de salida a %s fue rechazada. Motivo: %s', new.lugar, coalesce(new.comentario_revision, 'sin comentario')),
      'rechazada', 'salida', new.id);

  elsif new.estado = 'devuelta' then
    perform fn_notificar_usuario(new.creado_por, 'Salida devuelta para corrección',
      format('Su solicitud de salida a %s fue devuelta. Comentario: %s', new.lugar, coalesce(new.comentario_revision, 'sin comentario')),
      'devuelta', 'salida', new.id);

  elsif new.estado = 'cancelada' then
    if old.estado = 'aprobada' then
      perform fn_notificar_rol('servicios_generales', 'Salida aprobada cancelada',
        format('Se canceló la salida a %s. Los vehículos asignados quedaron libres.', new.lugar),
        'cancelada', 'salida', new.id);
    end if;
    if auth.uid() is distinct from new.creado_por then
      perform fn_notificar_usuario(new.creado_por, 'Salida cancelada',
        format('Su solicitud de salida a %s fue cancelada.', new.lugar), 'cancelada', 'salida', new.id);
    end if;
  end if;
  return null;
end $$;

create trigger trg_salida_notificar
  after insert or update of estado on salida
  for each row execute function fn_salida_notificar();

-- ---------- Notificaciones de tutorías (sin Servicios Generales: no usan flota) ----
create or replace function fn_tutoria_notificar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.estado = 'registrada' then
      perform fn_notificar_rol('vicerrectoria', 'Nueva tutoría registrada',
        format('Nueva tutoría/supervisión en %s en espera de aprobación.', new.lugar),
        'nueva_solicitud', 'tutoria', new.id);
    end if;
    return null;
  end if;

  if new.estado is not distinct from old.estado then
    return null;
  end if;

  if new.estado = 'registrada' then
    perform fn_notificar_rol('vicerrectoria', 'Tutoría corregida y reenviada',
      format('La tutoría en %s fue corregida y está de nuevo en espera de aprobación.', new.lugar),
      'nueva_solicitud', 'tutoria', new.id);
  elsif new.estado = 'aprobada' then
    perform fn_notificar_usuario(new.creado_por, 'Tutoría aprobada',
      format('Su solicitud de tutoría en %s fue aprobada.', new.lugar), 'aprobada', 'tutoria', new.id);
  elsif new.estado = 'rechazada' then
    perform fn_notificar_usuario(new.creado_por, 'Tutoría rechazada',
      format('Su solicitud de tutoría en %s fue rechazada. Motivo: %s', new.lugar, coalesce(new.comentario_revision, 'sin comentario')),
      'rechazada', 'tutoria', new.id);
  elsif new.estado = 'devuelta' then
    perform fn_notificar_usuario(new.creado_por, 'Tutoría devuelta para corrección',
      format('Su solicitud de tutoría en %s fue devuelta. Comentario: %s', new.lugar, coalesce(new.comentario_revision, 'sin comentario')),
      'devuelta', 'tutoria', new.id);
  elsif new.estado = 'cancelada' and auth.uid() is distinct from new.creado_por then
    perform fn_notificar_usuario(new.creado_por, 'Tutoría cancelada',
      format('Su solicitud de tutoría en %s fue cancelada.', new.lugar), 'cancelada', 'tutoria', new.id);
  end if;
  return null;
end $$;

create trigger trg_tutoria_notificar
  after insert or update of estado on tutoria
  for each row execute function fn_tutoria_notificar();

-- ---------- Auditoría genérica ------------------------------------------------------
create or replace function fn_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_reg uuid;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;

  -- Tablas sin columna `id` uuid (parametro, festivo, tablas puente) quedan con registro_id nulo.
  begin
    v_reg := (coalesce(v_new, v_old) ->> 'id')::uuid;
  exception when others then
    v_reg := null;
  end;

  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (auth.uid(), tg_op, tg_table_name, v_reg, jsonb_build_object('antes', v_old, 'despues', v_new));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'salida', 'tutoria', 'asignacion_vehiculo', 'reserva_sg', 'bloqueo_vehiculo',
    'contrato_transporte', 'vehiculo', 'perfil', 'usuario_programa', 'parametro',
    'periodo_academico', 'facultad', 'programa', 'horario_laboral', 'festivo',
    'observacion_predefinida'
  ] loop
    execute format(
      'create trigger trg_auditoria_%1$s after insert or update or delete on %1$I
         for each row execute function fn_auditar()', t);
  end loop;
end $$;

-- ---------- Bloqueos: no se puede bloquear un rango con asignaciones aprobadas -------
create or replace function fn_bloqueo_sin_conflicto() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_conf text;
begin
  select string_agg(distinct o.descripcion, '; ') into v_conf
    from fn_ocupaciones(new.desde, new.hasta, null) o
   where o.vehiculo_id = new.vehiculo_id and o.origen <> 'bloqueo';
  if v_conf is not null then
    raise exception 'BLOQUEO_CONFLICTO: el vehículo ya está ocupado en ese rango por: %. Cancele esas asignaciones antes de bloquearlo.', v_conf;
  end if;
  return new;
end $$;

create trigger trg_bloqueo_sin_conflicto
  before insert or update of vehiculo_id, desde, hasta on bloqueo_vehiculo
  for each row execute function fn_bloqueo_sin_conflicto();

-- ---------- Realtime: campanita de notificaciones --------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table notificacion;
  end if;
end $$;
