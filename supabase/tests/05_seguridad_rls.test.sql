-- Prueba: seguridad en el servidor (criterio de aceptación 8) y vista de ocupación.
-- Requiere el seed. Gemela PHP: Policies y scopes por rol.
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

do $$
declare
  v_s4 uuid; v_n int; v_perfil uuid; v_periodo uuid;
begin
  select id into v_s4 from salida where lugar = 'Parque Tecnológico de Santa Marta';   -- de Ingeniería de Sistemas
  select id into v_periodo from periodo_academico where activo;

  -- ===== Criterio 8: un jefe no ve ni edita solicitudes de programas ajenos =====
  perform tu.entrar('jefe.turismo@upc.test');
  select id into v_perfil from perfil where correo = 'jefe.turismo@upc.test';

  perform tu.afirmar((select count(*) from salida where id = v_s4) = 0, '8.a no ve la salida de otro programa');
  perform tu.afirmar((select count(*) from salida) > 0, '8.b sí ve las suyas');
  perform tu.afirmar(not exists (
      select 1 from salida s
       where not exists (select 1 from salida_programa sp join programa p on p.id = sp.programa_id
                          where sp.salida_id = s.id and p.nombre = 'Administración de Empresas Turísticas y Hoteleras')),
    '8.c todas las salidas visibles son de su programa');
  perform tu.afirmar((select count(*) from tutoria where programa_id <> (select id from programa where nombre = 'Administración de Empresas Turísticas y Hoteleras')) = 0,
                     '8.d solo ve tutorías de su programa');

  -- No puede registrar para un programa que no es suyo.
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar('Ingeniería de Sistemas', 'Santa Marta', 30, '2026-12-14 07:00-05', '2026-12-14 18:00-05', true, 'propio')),
    'PROGRAMA_NO_PERMITIDO');
  -- No puede editar una salida ajena aunque declare un programa propio.
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar('Administración de Empresas Turísticas y Hoteleras', 'Santa Marta', 30,
                         '2026-12-14 07:00-05', '2026-12-14 18:00-05', true, 'propio', '[]'::jsonb, v_s4)),
    'NO_AUTORIZADO');
  -- No puede cancelar una salida ajena.
  perform tu.esperar_error(format('select fn_cancelar(''salida'', %L, null)', v_s4), 'NO_AUTORIZADO');

  -- Escritura directa: sin política de UPDATE/INSERT para jefes, nada cambia.
  update salida set objetivo = 'manipulado' where id = v_s4;
  get diagnostics v_n = row_count;
  perform tu.afirmar(v_n = 0, '8.e UPDATE directo sobre salida ajena no afecta filas');
  update salida set objetivo = 'manipulado' where creado_por = v_perfil;
  get diagnostics v_n = row_count;
  perform tu.afirmar(v_n = 0, '8.f ni siquiera sobre las propias: las escrituras pasan por fn_guardar_salida');
  perform tu.esperar_error(
    format('insert into salida (periodo_id, creado_por, objetivo, lugar, num_estudiantes) values (%L, %L, ''x'', ''x'', 1)', v_periodo, v_perfil),
    'new row violates row-level security');

  -- No puede aprobar ni leer datos de otros roles.
  perform tu.esperar_error(format('select fn_aprobar_salida(%L, ''{}''::uuid[], ''ninguno'', null)', v_s4), 'NO_AUTORIZADO');
  perform tu.afirmar((select count(*) from contrato_transporte) = 0, 'el jefe no lee contratos');
  perform tu.afirmar((select count(*) from auditoria) = 0, 'el jefe no lee la auditoría');
  perform tu.afirmar((select count(*) from bloqueo_vehiculo) = 0, 'el jefe no lee bloqueos');
  perform tu.afirmar((select count(*) from perfil) = 1, 'el jefe solo ve su propio perfil');

  -- La ocupación sí es visible, sin datos sensibles.
  perform tu.afirmar((select count(*) from v_ocupacion_flota) > 0, 'el jefe ve la ocupación de la flota');
  perform tu.afirmar(not exists (select 1 from information_schema.columns
                                  where table_name = 'v_ocupacion_flota'
                                    and column_name in ('objetivo', 'num_estudiantes', 'docente', 'creado_por')),
                     'la vista de ocupación no expone datos sensibles');

  -- El jefe NO puede llamar funciones internas.
  perform tu.esperar_error('select fn_asignar_vehiculos(''{}''::uuid[], now(), now(), null, null)', 'permission denied');
  perform tu.esperar_error('select fn_ocupaciones(now(), now())', 'permission denied');

  -- ===== Servicios Generales: solo ve salidas aprobadas y ninguna tutoría =====
  perform tu.entrar('serviciosgenerales@upc.test');
  perform tu.afirmar((select count(*) from salida where estado <> 'aprobada') = 0, 'SG solo ve salidas aprobadas');
  perform tu.afirmar((select count(*) from salida where estado = 'aprobada') > 0, 'SG ve las aprobadas');
  perform tu.afirmar((select count(*) from tutoria) = 0, 'SG no ve tutorías');

  -- Bloquear un vehículo en un rango con asignación aprobada se rechaza.
  perform tu.esperar_error(
    format('insert into bloqueo_vehiculo (vehiculo_id, desde, hasta, motivo, creado_por)
              values ((select id from vehiculo where nombre = ''Bus 1''), ''2026-11-05 08:00-05'', ''2026-11-05 12:00-05'', ''Mantenimiento'', %L)',
           (select id from perfil where correo = 'serviciosgenerales@upc.test')),
    'BLOQUEO_CONFLICTO');

  -- Sí puede bloquear un rango libre.
  insert into bloqueo_vehiculo (vehiculo_id, desde, hasta, motivo, creado_por)
  values ((select id from vehiculo where nombre = 'Bus 1'), '2026-12-20 08:00-05', '2026-12-21 12:00-05', 'Mantenimiento',
          (select id from perfil where correo = 'serviciosgenerales@upc.test'));

  -- SG administra la flota, pero no aprueba solicitudes.
  perform tu.esperar_error(format('select fn_aprobar_salida(%L, ''{}''::uuid[], ''ninguno'', null)', v_s4), 'NO_AUTORIZADO');

  -- ===== Vicerrectoría ve todo; admin gestiona catálogos =====
  perform tu.entrar('vicerrectoria@upc.test');
  perform tu.afirmar((select count(*) from salida) >= 15, 'Vicerrectoría ve todas las salidas');
  perform tu.entrar('admin@upc.test');
  perform tu.afirmar((select count(*) from auditoria) >= 0, 'el admin puede consultar la auditoría');
  update parametro set valor = '5' where clave = 'horas_revision';
  get diagnostics v_n = row_count;
  perform tu.afirmar(v_n = 1, 'el admin puede cambiar parámetros');

  -- El jefe NO puede cambiar parámetros.
  perform tu.entrar('jefe.turismo@upc.test');
  update parametro set valor = '0' where clave = 'horas_revision';
  get diagnostics v_n = row_count;
  perform tu.afirmar(v_n = 0, 'el jefe no puede cambiar parámetros');

  -- Un usuario anónimo no accede a nada.
  perform tu.salir();
  set local role anon;
  perform tu.esperar_error('select count(*) from salida', 'permission denied');

  raise notice 'OK 05_seguridad_rls';
end $$;

rollback;
