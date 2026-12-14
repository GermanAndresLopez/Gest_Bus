-- Prueba: fn_guardar_salida valida en el SERVIDOR las reglas de transporte, observaciones y fechas
-- (criterios 1, 4 y 6). Requiere el seed. Gemela PHP: SalidaController + AlertasService.
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

do $$
declare
  v_res jsonb; v_id uuid; v_s1 uuid;
  v_sis text := 'Ingeniería de Sistemas';
begin
  perform tu.entrar('jefe.sistemas@upc.test');

  -- ===== Transporte propio en fechas libres: se guarda como `registrada` y NO aparta vehículo =====
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-14 07:00-05', '2026-12-14 18:00-05', true, 'propio'));
  v_id := (v_res ->> 'salida_id')::uuid;
  perform tu.afirmar(v_res ->> 'estado' = 'registrada', 'queda registrada');
  perform tu.afirmar((select num_docentes from salida where id = v_id) = 1, 'num_docentes se calcula desde salida_docente');
  perform tu.salir();
  perform tu.afirmar((select count(*) from asignacion_vehiculo a join salida_fecha sf on sf.id = a.salida_fecha_id
                       where sf.salida_id = v_id) = 0, 'una solicitud registrada NO ocupa vehículo');
  perform tu.entrar('jefe.sistemas@upc.test');

  -- ===== Criterio 1: sin cupo no se permite transporte propio (validado en servidor) =====
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-11-05 07:00-05', '2026-11-08 18:00-05', true, 'propio')),
    'SIN_CUPO: No hay vehículos institucionales disponibles');

  -- ... pero sí se puede guardar sin transporte para revisión (permitir_registro_sin_cupo = true).
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-11-05 07:00-05', '2026-11-08 18:00-05', true, 'ninguno'));
  perform tu.afirmar(v_res ->> 'tipo_transporte' = 'ninguno', 'se guardó sin transporte');

  -- Con el parámetro en false ya no se permite.
  perform tu.salir();
  update parametro set valor = 'false' where clave = 'permitir_registro_sin_cupo';
  perform tu.entrar('jefe.sistemas@upc.test');
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-11-05 07:00-05', '2026-11-08 18:00-05', true, 'ninguno')),
    'TRANSPORTE_REQUERIDO');
  perform tu.salir();
  update parametro set valor = 'true' where clave = 'permitir_registro_sin_cupo';
  perform tu.entrar('jefe.sistemas@upc.test');

  -- ===== Criterio 6: transporte externo solo con contrato activo =====
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-11-05 07:00-05', '2026-11-08 18:00-05', true, 'externo')),
    'SIN_CONTRATO_ACTIVO');
  perform tu.salir();
  update contrato_transporte set activo = true;
  perform tu.entrar('jefe.sistemas@upc.test');
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-11-05 07:00-05', '2026-11-08 18:00-05', true, 'externo'));
  perform tu.afirmar(v_res ->> 'tipo_transporte' = 'externo', 'con contrato activo se acepta transporte externo');
  perform tu.afirmar((select contrato_id from salida where id = (v_res ->> 'salida_id')::uuid) is not null,
                     'la salida queda ligada al contrato');

  -- ===== Criterio 4: conductor adicional calculado en servidor =====
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Medellín', 20, '2026-12-15 05:00-05', '2026-12-15 20:00-05', true, 'propio'));
  perform tu.afirmar((select requiere_conductor_adicional from salida where id = (v_res ->> 'salida_id')::uuid),
                     'Medellín marca conductor adicional');
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 20, '2026-12-16 05:00-05', '2026-12-16 20:00-05', true, 'propio'));
  perform tu.afirmar(not (select requiere_conductor_adicional from salida where id = (v_res ->> 'salida_id')::uuid),
                     'Santa Marta no marca conductor adicional');

  -- ===== Sin transporte institucional el tipo se fuerza a `ninguno` =====
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Valledupar', 22, '2026-12-17 08:00-05', '2026-12-17 12:00-05', false, 'propio'));
  perform tu.afirmar(v_res ->> 'tipo_transporte' = 'ninguno', 'sin transporte institucional => ninguno');

  -- ===== Observaciones predeterminadas =====
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-18 07:00-05', '2026-12-18 18:00-05', true, 'propio',
                         jsonb_build_array(tu.obs('bus_institucional'), tu.obs('sin_bus')))),
    'OBSERVACIONES_EXCLUYENTES');
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-18 07:00-05', '2026-12-18 18:00-05', true, 'propio',
                         jsonb_build_array(tu.obs('sin_bus')))),
    'OBSERVACION_TRANSPORTE_INCONSISTENTE');
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-18 07:00-05', '2026-12-18 18:00-05', true, 'propio',
                         jsonb_build_array(tu.obs('viaticos_docentes')))),
    'VALIDACION');

  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-18 07:00-05', '2026-12-18 18:00-05', true, 'propio',
            jsonb_build_array(tu.obs('poliza'), tu.obs('viaticos_docentes', '2'), tu.obs('inscripcion', '85000'))));
  v_id := (v_res ->> 'salida_id')::uuid;
  perform tu.afirmar((select requiere_poliza from salida where id = v_id), 'requiere_poliza se deriva de la observación');
  perform tu.afirmar((select num_docentes_viaticos from salida where id = v_id) = 2, 'num_docentes_viaticos se deriva del valor');
  perform tu.afirmar((select inscripcion_por_estudiante from salida where id = v_id) = 85000, 'inscripcion_por_estudiante se deriva del valor');

  -- ===== Fechas y datos inválidos =====
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 30, '2026-12-18 18:00-05', '2026-12-18 07:00-05', true, 'propio')),
    'FECHAS_INVALIDAS');
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar(v_sis, 'Santa Marta', 0, '2026-12-18 07:00-05', '2026-12-18 18:00-05', true, 'propio')),
    'VALIDACION');

  -- ===== Edición: permitida en registrada, bloqueada en aprobada =====
  v_res := fn_guardar_salida(tu.pl_guardar(v_sis, 'Santa Marta', 35, '2026-12-14 07:00-05', '2026-12-14 18:00-05', true, 'propio',
                                           '[]'::jsonb, v_id));
  perform tu.afirmar((select num_estudiantes from salida where id = v_id) = 35, 'la edición actualiza la salida');

  perform tu.entrar('jefe.turismo@upc.test');
  select id into v_s1 from salida where lugar = 'Centro de Convenciones Cartagena de Indias';
  perform tu.esperar_error(
    format('select fn_guardar_salida(%L::jsonb)',
           tu.pl_guardar('Administración de Empresas Turísticas y Hoteleras', 'Cartagena', 38,
                         '2026-11-04 07:00-05', '2026-11-06 18:00-05', true, 'propio', '[]'::jsonb, v_s1)),
    'ESTADO_INVALIDO');

  raise notice 'OK 04_guardar_salida';
end $$;

rollback;
