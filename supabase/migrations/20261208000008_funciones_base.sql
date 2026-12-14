-- =====================================================================
-- 008 · Funciones base: parámetros, roles, horario laboral y descripciones
-- Convención de errores de negocio: RAISE EXCEPTION 'CODIGO: mensaje en español'.
-- La capa de datos del frontend toma el texto previo a ':' como código.
-- =====================================================================

-- ---------- Parámetros ------------------------------------------------
create or replace function fn_parametro(p_clave text) returns text
language sql stable set search_path = public as $$
  select valor from parametro where clave = p_clave
$$;

create or replace function fn_parametro_num(p_clave text, p_defecto numeric) returns numeric
language sql stable set search_path = public as $$
  select coalesce((select valor::numeric from parametro where clave = p_clave), p_defecto)
$$;

create or replace function fn_parametro_bool(p_clave text, p_defecto boolean) returns boolean
language sql stable set search_path = public as $$
  select coalesce((select lower(valor) in ('true', 't', '1', 'si', 'sí') from parametro where clave = p_clave), p_defecto)
$$;

-- ---------- Rol y programas del usuario autenticado --------------------
create or replace function fn_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from perfil where id = auth.uid() and activo
$$;

create or replace function fn_programas_usuario() returns setof uuid
language sql stable security definer set search_path = public as $$
  select programa_id from usuario_programa where usuario_id = auth.uid()
$$;

-- Visibilidad de una salida según rol (se usa en RLS; security definer evita recursión de políticas).
create or replace function fn_puede_ver_salida(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_rol text := fn_rol();
begin
  if v_rol in ('admin', 'vicerrectoria') then
    return true;
  elsif v_rol = 'servicios_generales' then
    return exists (select 1 from salida where id = p_id and estado = 'aprobada');
  elsif v_rol = 'jefe_departamento' then
    return exists (
      select 1 from salida s
       where s.id = p_id
         and (s.creado_por = auth.uid()
              or exists (select 1 from salida_programa sp
                          where sp.salida_id = s.id
                            and sp.programa_id in (select programa_id from usuario_programa where usuario_id = auth.uid())))
    );
  end if;
  return false;
end $$;

create or replace function fn_puede_ver_tutoria(p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v_rol text := fn_rol();
begin
  if v_rol in ('admin', 'vicerrectoria') then
    return true;
  elsif v_rol = 'jefe_departamento' then
    return exists (
      select 1 from tutoria t
       where t.id = p_id
         and (t.creado_por = auth.uid()
              or t.programa_id in (select programa_id from usuario_programa where usuario_id = auth.uid()))
    );
  end if;
  return false;   -- Servicios Generales no ve tutorías: no usan flota.
end $$;

-- ---------- Horario laboral ---------------------------------------------
-- Suma `p_horas` HORAS LABORALES a `p_ts`. Solo cuentan las franjas de `horario_laboral`
-- (hora local America/Bogota) de los días que no son festivo.
-- Ejemplo: regreso jueves 21:00 + 4 h  => viernes 11:00.
-- Gemela en PHP: HorarioLaboralService::sumarHoras().
create or replace function fn_sumar_horas_laborales(p_ts timestamptz, p_horas numeric)
returns timestamptz
language plpgsql stable set search_path = public as $$
declare
  v_local     timestamp := p_ts at time zone 'America/Bogota';
  v_restante  interval  := make_interval(secs => (p_horas * 3600)::double precision);
  v_fecha     date;
  v_franja    record;
  v_ini       timestamp;
  v_fin       timestamp;
  v_disp      interval;
  v_dias      int := 0;
begin
  if p_horas is null or p_horas <= 0 then
    return p_ts;
  end if;

  loop
    v_dias := v_dias + 1;
    if v_dias > 3650 then
      raise exception 'HORARIO_LABORAL_INVALIDO: no se encontraron horas laborales configuradas (revise horario_laboral y festivo).';
    end if;

    v_fecha := v_local::date;

    if not exists (select 1 from festivo where fecha = v_fecha) then
      for v_franja in
        select hora_inicio, hora_fin
          from horario_laboral
         where dia_semana = extract(isodow from v_fecha)::int
         order by hora_inicio
      loop
        v_ini := greatest(v_local, v_fecha + v_franja.hora_inicio);
        v_fin := v_fecha + v_franja.hora_fin;
        if v_ini < v_fin then
          v_disp := v_fin - v_ini;
          if v_disp >= v_restante then
            return (v_ini + v_restante) at time zone 'America/Bogota';
          end if;
          v_restante := v_restante - v_disp;
        end if;
      end loop;
    end if;

    v_local := (v_fecha + 1)::timestamp;   -- siguiente día, 00:00
  end loop;
end $$;

-- ---------- Descripción pública de una salida (para alertas y calendario) ----
-- Solo dependencia: programas y facultad. Sin objetivo, docentes ni cifras.
create or replace function fn_descripcion_salida(p_salida_id uuid) returns text
language sql stable set search_path = public as $$
  select 'salida aprobada de '
         || coalesce(string_agg(distinct p.nombre, ', '), 'programa sin definir')
         || ' (' || coalesce(string_agg(distinct f.nombre, ', '), 'sin facultad') || ')'
    from salida_programa sp
    join programa p on p.id = sp.programa_id
    join facultad f on f.id = p.facultad_id
   where sp.salida_id = p_salida_id
$$;

-- Formato de fecha/hora para mensajes (hora local de Bogotá).
create or replace function fn_fmt_fecha(p_ts timestamptz) returns text
language sql stable set search_path = public as $$
  select to_char(p_ts at time zone 'America/Bogota', 'DD/MM/YYYY HH24:MI')
$$;
