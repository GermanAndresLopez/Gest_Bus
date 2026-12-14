-- Utilidades compartidas por las pruebas. Se incluyen con \ir dentro de una transacción
-- que siempre termina en ROLLBACK, así que nada de esto persiste.

create schema tu;
grant usage on schema tu to public;

-- Simula una sesión autenticada de Supabase para el usuario con ese correo.
create function tu.entrar(p_correo text) returns void language plpgsql as $$
declare v_id uuid;
begin
  reset role;
  select id into v_id from perfil where correo = p_correo;
  if v_id is null then
    raise exception 'ASSERT FALLÓ: el usuario de prueba % no existe (¿ejecutó el seed?)', p_correo;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_id::text, true);
  set local role authenticated;
end $$;

-- Vuelve a ser el dueño de la base (para preparar datos saltando RLS).
create function tu.salir() returns void language plpgsql as $$
begin
  reset role;
end $$;

create function tu.afirmar(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is not true then
    raise exception 'ASSERT FALLÓ: %', p_msg;
  end if;
end $$;

-- Ejecuta p_sql y exige que falle con un mensaje que empiece por p_prefijo (ej. 'SIN_CUPO').
create function tu.esperar_error(p_sql text, p_prefijo text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'ASSERT FALLÓ: se esperaba el error "%" pero la sentencia terminó bien: %', p_prefijo, p_sql;
exception when others then
  if sqlerrm like 'ASSERT FALLÓ%' then
    raise;
  end if;
  if sqlerrm not like p_prefijo || '%' then
    raise exception 'ASSERT FALLÓ: se esperaba "%" y se obtuvo: %', p_prefijo, sqlerrm;
  end if;
end $$;

-- ¿La respuesta de alertas contiene una alerta de ese nivel y código?
create function tu.alerta(p_res jsonb, p_nivel text, p_codigo text) returns boolean language sql as $$
  select exists (select 1 from jsonb_array_elements(p_res -> 'alertas') a
                  where a ->> 'nivel' = p_nivel and a ->> 'codigo' = p_codigo)
$$;

-- Payload de fn_alertas_salida.
create function tu.pl_alertas(p_programa text, p_ciudad text, p_est int, p_doc int, p_ini text, p_fin text)
returns jsonb language sql as $$
  select jsonb_build_object(
    'programas', jsonb_build_array((select id from programa where nombre = p_programa)),
    'ciudades',  jsonb_build_array((select id from ciudad where nombre = p_ciudad)),
    'num_estudiantes', p_est,
    'num_docentes', p_doc,
    'requiere_transporte_institucional', true,
    'fechas', jsonb_build_array(jsonb_build_object('fecha_hora_salida', p_ini, 'fecha_hora_regreso', p_fin)))
$$;

-- Payload de fn_guardar_salida (1 docente, 1 asignatura, 1 ciudad, 1 rango de fechas).
create function tu.pl_guardar(
  p_programa text, p_ciudad text, p_est int, p_ini text, p_fin text,
  p_requiere boolean, p_tipo text, p_obs jsonb default '[]'::jsonb, p_id uuid default null
) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', p_id,
    'programas',    jsonb_build_array((select id from programa where nombre = p_programa)),
    'asignaturas',  jsonb_build_array((select a.id from asignatura a join programa p on p.id = a.programa_id
                                        where p.nombre = p_programa order by a.nombre limit 1)),
    'docentes',     jsonb_build_array((select id from docente order by nombre_completo limit 1)),
    'ciudades',     jsonb_build_array((select id from ciudad where nombre = p_ciudad)),
    'lugar', 'Lugar de prueba',
    'objetivo', 'Objetivo de prueba',
    'num_estudiantes', p_est,
    'requiere_transporte_institucional', p_requiere,
    'tipo_transporte', p_tipo,
    'observaciones', p_obs,
    'fechas', jsonb_build_array(jsonb_build_object('fecha_hora_salida', p_ini, 'fecha_hora_regreso', p_fin)))
$$;

create function tu.obs(p_clave text, p_valor text default null) returns jsonb language sql as $$
  select jsonb_build_object('observacion_id', (select id from observacion_predefinida where clave = p_clave), 'valor', p_valor)
$$;
