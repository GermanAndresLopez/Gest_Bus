-- =====================================================================
-- 013 · RLS en TODAS las tablas, vista de ocupación y permisos de ejecución
--
-- Modelo: lectura según rol; escritura de salidas/tutorías/reservas/aprobaciones SOLO por
-- las funciones RPC (security definer, con verificación de rol adentro). Las políticas de
-- escritura directa quedan solo para admin (mantenimiento) y para catálogos/flota.
-- Equivalencia en PHP: Policies y scopes por rol.
-- =====================================================================

-- ---------- Activar RLS ----------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'periodo_academico', 'facultad', 'programa', 'asignatura', 'docente', 'departamento', 'ciudad',
    'observacion_predefinida', 'parametro', 'horario_laboral', 'festivo',
    'perfil', 'usuario_programa',
    'vehiculo', 'contrato_transporte',
    'salida', 'salida_programa', 'salida_asignatura', 'salida_docente', 'salida_ciudad',
    'salida_fecha', 'salida_observacion',
    'tutoria', 'tutoria_ciudad', 'tutoria_estudiante', 'tutoria_observacion',
    'reserva_sg', 'asignacion_vehiculo', 'bloqueo_vehiculo',
    'notificacion', 'auditoria'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- ---------- Catálogos: lectura para todos los autenticados, escritura admin -------------
do $$
declare t text;
begin
  foreach t in array array[
    'periodo_academico', 'facultad', 'programa', 'asignatura', 'docente', 'departamento', 'ciudad',
    'observacion_predefinida', 'parametro', 'horario_laboral', 'festivo', 'vehiculo'
  ] loop
    execute format('create policy %1$s_lectura on %1$I for select to authenticated using (true)', t);
    execute format(
      'create policy %1$s_admin on %1$I for all to authenticated
         using (fn_rol() = ''admin'') with check (fn_rol() = ''admin'')', t);
  end loop;
end $$;

-- Asignaturas y docentes: el jefe puede crearlos ("crear si no existe") dentro de sus programas.
create policy asignatura_jefe_crea on asignatura for insert to authenticated
  with check (fn_rol() = 'jefe_departamento' and programa_id in (select fn_programas_usuario()));
create policy docente_jefe_crea on docente for insert to authenticated
  with check (fn_rol() = 'jefe_departamento'
              and (programa_id is null or programa_id in (select fn_programas_usuario())));

-- Servicios Generales administra la flota (vehículos y bloqueos).
create policy vehiculo_sg on vehiculo for all to authenticated
  using (fn_rol() = 'servicios_generales') with check (fn_rol() = 'servicios_generales');

-- ---------- Usuarios ------------------------------------------------------------------
create policy perfil_lectura on perfil for select to authenticated
  using (id = auth.uid() or fn_rol() in ('admin', 'vicerrectoria', 'servicios_generales'));
create policy perfil_admin on perfil for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

create policy usuario_programa_lectura on usuario_programa for select to authenticated
  using (usuario_id = auth.uid() or fn_rol() in ('admin', 'vicerrectoria'));
create policy usuario_programa_admin on usuario_programa for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

-- ---------- Salidas ---------------------------------------------------------------------
create policy salida_lectura on salida for select to authenticated using (fn_puede_ver_salida(id));
create policy salida_admin   on salida for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

do $$
declare t text;
begin
  foreach t in array array['salida_programa', 'salida_asignatura', 'salida_docente', 'salida_ciudad',
                           'salida_fecha', 'salida_observacion'] loop
    execute format('create policy %1$s_lectura on %1$I for select to authenticated using (fn_puede_ver_salida(salida_id))', t);
    execute format(
      'create policy %1$s_admin on %1$I for all to authenticated
         using (fn_rol() = ''admin'') with check (fn_rol() = ''admin'')', t);
  end loop;
end $$;

-- ---------- Tutorías ----------------------------------------------------------------------
create policy tutoria_lectura on tutoria for select to authenticated using (fn_puede_ver_tutoria(id));
create policy tutoria_admin   on tutoria for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

do $$
declare t text;
begin
  foreach t in array array['tutoria_ciudad', 'tutoria_estudiante', 'tutoria_observacion'] loop
    execute format('create policy %1$s_lectura on %1$I for select to authenticated using (fn_puede_ver_tutoria(tutoria_id))', t);
    execute format(
      'create policy %1$s_admin on %1$I for all to authenticated
         using (fn_rol() = ''admin'') with check (fn_rol() = ''admin'')', t);
  end loop;
end $$;

-- ---------- Flota, reservas y contratos ----------------------------------------------------
create policy reserva_sg_lectura on reserva_sg for select to authenticated
  using (fn_rol() in ('admin', 'vicerrectoria', 'servicios_generales'));
create policy reserva_sg_admin on reserva_sg for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

create policy asignacion_lectura on asignacion_vehiculo for select to authenticated
  using (fn_rol() in ('admin', 'vicerrectoria', 'servicios_generales')
         or (salida_fecha_id is not null
             and exists (select 1 from salida_fecha sf
                          where sf.id = asignacion_vehiculo.salida_fecha_id
                            and fn_puede_ver_salida(sf.salida_id))));
create policy asignacion_admin on asignacion_vehiculo for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');

create policy bloqueo_lectura on bloqueo_vehiculo for select to authenticated
  using (fn_rol() in ('admin', 'vicerrectoria', 'servicios_generales'));
create policy bloqueo_escritura on bloqueo_vehiculo for all to authenticated
  using (fn_rol() in ('admin', 'servicios_generales'))
  with check (fn_rol() in ('admin', 'servicios_generales') and creado_por = auth.uid());

create policy contrato_vicerrectoria on contrato_transporte for all to authenticated
  using (fn_rol() in ('admin', 'vicerrectoria')) with check (fn_rol() in ('admin', 'vicerrectoria'));

-- ---------- Notificaciones y auditoría -------------------------------------------------------
create policy notificacion_propias on notificacion for select to authenticated using (usuario_id = auth.uid());
create policy notificacion_marcar  on notificacion for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
-- Solo se puede cambiar `leida`; las inserciones las hacen los triggers.
revoke update on notificacion from authenticated;
grant  update (leida) on notificacion to authenticated;

create policy auditoria_admin on auditoria for select to authenticated using (fn_rol() = 'admin');

-- ---------- Vista de ocupación de la flota ------------------------------------------------------
-- Visible para TODOS los autenticados: solo ocupación (vehículo, rango y dependencia), sin objetivo,
-- docentes, cifras ni observaciones. Corre con los permisos del dueño (no aplica RLS del invocador).
create or replace view v_ocupacion_flota as
  select a.id, a.vehiculo_id, v.nombre as vehiculo_nombre, 'salida'::text as origen,
         fn_descripcion_salida(s.id) as descripcion,
         a.ocupado_desde as desde, sf.fecha_hora_regreso as fin_viaje, a.ocupado_hasta as hasta
    from asignacion_vehiculo a
    join vehiculo v      on v.id = a.vehiculo_id
    join salida_fecha sf on sf.id = a.salida_fecha_id
    join salida s        on s.id = sf.salida_id
  union all
  select a.id, a.vehiculo_id, v.nombre, 'reserva_sg'::text,
         'Servicios Generales – ' || r.motivo,
         a.ocupado_desde, r.fecha_hora_regreso, a.ocupado_hasta
    from asignacion_vehiculo a
    join vehiculo v   on v.id = a.vehiculo_id
    join reserva_sg r on r.id = a.reserva_sg_id
  union all
  select b.id, b.vehiculo_id, v.nombre, 'bloqueo'::text,
         'Bloqueo – ' || b.motivo,
         b.desde, b.hasta, b.hasta
    from bloqueo_vehiculo b
    join vehiculo v on v.id = b.vehiculo_id;

-- ---------- Permisos ---------------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on v_ocupacion_flota from public, anon;
grant select on v_ocupacion_flota to authenticated;

-- Funciones: nadie ejecuta nada por defecto; se concede solo la API y los helpers de RLS.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  fn_normalizar(text),
  fn_rol(),
  fn_programas_usuario(),
  fn_puede_ver_salida(uuid),
  fn_puede_ver_tutoria(uuid),
  fn_sumar_horas_laborales(timestamptz, numeric),
  fn_disponibilidad(jsonb, int, uuid),
  fn_alertas_salida(jsonb),
  fn_alertas_tutoria(jsonb),
  fn_contrato_vigente(timestamptz, timestamptz),
  fn_guardar_salida(jsonb),
  fn_aprobar_salida(uuid, uuid[], text, text),
  fn_rechazar(text, uuid, text),
  fn_devolver(text, uuid, text),
  fn_cancelar(text, uuid, text),
  fn_detalle_aprobacion(text, uuid),
  fn_guardar_tutoria(jsonb),
  fn_aprobar_tutoria(uuid, text),
  fn_guardar_reserva_sg(jsonb),
  fn_aprobar_reserva_sg(uuid, uuid[]),
  fn_cancelar_reserva_sg(uuid)
to authenticated;

-- El trigger de auth.users lo dispara el rol interno de Auth.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function fn_nuevo_usuario() to supabase_auth_admin;
  end if;
end $$;
