-- Prueba: alertas y disponibilidad (sección 3.2; criterios de aceptación 1, 4, 5 y 6).
-- Requiere el seed cargado (supabase db reset). Gemela PHP: AlertasService / DisponibilidadService.
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

do $$
declare r jsonb;
begin
  perform tu.entrar('jefe.sistemas@upc.test');

  -- ===== Criterio 1: alerta ROJA con salidas APROBADAS del 4 al 6 nov y solicitud del 5 al 8 nov =====
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2026-11-05 07:00-05', '2026-11-08 18:00-05'));
  perform tu.afirmar(tu.alerta(r, 'roja', 'SIN_VEHICULOS'), '1.a debe haber alerta roja SIN_VEHICULOS');
  perform tu.afirmar((r ->> 'transporte_propio_permitido')::boolean = false, '1.b no se permite transporte propio');
  perform tu.afirmar(r::text like '%Sociología%' and r::text like '%Derecho%',
                     '1.c la alerta indica quién ocupa los vehículos (Sociología y Derecho)');
  perform tu.afirmar(r::text like '%Facultad de Derecho, Ciencias Políticas y Sociales%', '1.d la alerta indica la facultad');

  -- Criterio 6 (parte 1): sin contrato activo NO hay transporte externo.
  perform tu.afirmar((r ->> 'transporte_externo_disponible')::boolean = false, '6.a sin contrato no hay externo');
  perform tu.afirmar(tu.alerta(r, 'azul', 'SIN_CONTRATO_ACTIVO'), '6.b mensaje "No hay contrato de transporte externo activo"');

  -- Reserva de Servicios Generales: la alerta lo dice explícitamente.
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2026-11-15 07:00-05', '2026-11-15 18:00-05'));
  perform tu.afirmar(tu.alerta(r, 'roja', 'SIN_VEHICULOS'), '1.e Bus 1 y Bus 2 reservados por SG: 31 personas no caben en la buseta');
  perform tu.afirmar(r::text like '%Servicios Generales – Juegos%', '1.f la alerta menciona la reserva de Servicios Generales');

  -- ===== Criterio 1 (variante): si esas salidas solo estuvieran REGISTRADAS -> amarilla y NO roja =====
  perform tu.salir();
  delete from asignacion_vehiculo
   where salida_fecha_id in (select sf.id from salida_fecha sf join salida s on s.id = sf.salida_id
                              where s.lugar in ('Centro de Convenciones Cartagena de Indias',
                                                'Seminario de Sociología – universidad anfitriona',
                                                'Palacio de Justicia de Riohacha'));
  update salida set estado = 'registrada'
   where lugar in ('Centro de Convenciones Cartagena de Indias',
                   'Seminario de Sociología – universidad anfitriona',
                   'Palacio de Justicia de Riohacha');
  perform tu.entrar('jefe.sistemas@upc.test');

  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2026-11-05 07:00-05', '2026-11-08 18:00-05'));
  perform tu.afirmar(not tu.alerta(r, 'roja', 'SIN_VEHICULOS'), '1.g registradas NO bloquean: sin alerta roja');
  perform tu.afirmar(tu.alerta(r, 'amarilla', 'COMPETENCIA'), '1.h registradas -> alerta amarilla de competencia');
  perform tu.afirmar((r ->> 'transporte_propio_permitido')::boolean, '1.i transporte propio permitido (aún no hay vehículos apartados)');

  -- ===== Criterio 4: conductor adicional (Medellín sí, Santa Marta no) =====
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Medellín', 20, 1, '2026-12-14 05:00-05', '2026-12-14 20:00-05'));
  perform tu.afirmar((r ->> 'requiere_conductor_adicional')::boolean, '4.a Medellín requiere conductor adicional');
  perform tu.afirmar(tu.alerta(r, 'azul', 'CONDUCTOR_ADICIONAL'), '4.b alerta informativa de conductor adicional');
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 20, 1, '2026-12-14 05:00-05', '2026-12-14 20:00-05'));
  perform tu.afirmar(not (r ->> 'requiere_conductor_adicional')::boolean, '4.c Santa Marta NO requiere conductor adicional');

  -- ===== Criterio 5: capacidad (flota útil total = 107) =====
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 76, 2, '2026-12-14 06:00-05', '2026-12-14 20:00-05'));
  perform tu.afirmar((r ->> 'vehiculos_necesarios')::int = 2, '5.a 76 estudiantes + 2 docentes necesitan 2 vehículos');
  perform tu.afirmar(tu.alerta(r, 'azul', 'CAPACIDAD_MULTIPLE'), '5.b se informa cuántos vehículos se necesitan');
  perform tu.afirmar((r ->> 'transporte_propio_permitido')::boolean, '5.c 78 personas caben en la flota libre');

  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 98, 2, '2026-12-14 06:00-05', '2026-12-14 20:00-05'));
  perform tu.afirmar((r ->> 'vehiculos_necesarios')::int = 3, '5.d 100 personas ocupan toda la flota (3 vehículos)');
  perform tu.afirmar((r ->> 'transporte_propio_permitido')::boolean, '5.e 100 personas todavía caben (107 útiles)');

  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 108, 3, '2026-12-14 06:00-05', '2026-12-14 20:00-05'));
  perform tu.afirmar(tu.alerta(r, 'roja', 'EXCEDE_CAPACIDAD_FLOTA'), '5.f 111 personas exceden la capacidad útil de la flota');
  perform tu.afirmar((r ->> 'transporte_propio_permitido')::boolean = false, '5.g con 111 no se permite transporte propio');

  -- ===== Cruces de fechas (3.2.3) =====
  perform tu.entrar('jefe.derecho@upc.test');
  r := fn_alertas_salida(tu.pl_alertas('Derecho', 'Aguachica', 20, 1, '2026-11-12 09:00-05', '2026-11-12 15:00-05'));
  perform tu.afirmar(tu.alerta(r, 'azul', 'CRUCE_INTRA_FACULTAD'), 'cruce intra facultad: Sociología y Derecho (misma facultad) el mismo día');
  perform tu.entrar('jefe.sistemas@upc.test');
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Aguachica', 20, 1, '2026-11-12 09:00-05', '2026-11-12 15:00-05'));
  perform tu.afirmar(tu.alerta(r, 'azul', 'CRUCE_INTER_FACULTAD'), 'cruce inter facultad: Sistemas vs Sociología/Derecho');
  perform tu.afirmar(not tu.alerta(r, 'azul', 'CRUCE_INTRA_FACULTAD'), 'Sistemas no comparte facultad con ellos');

  -- Sin transporte institucional las validaciones de flota no aplican.
  r := fn_alertas_salida(jsonb_set(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2026-11-05 07:00-05', '2026-11-08 18:00-05'),
                                   '{requiere_transporte_institucional}', 'false'));
  perform tu.afirmar(jsonb_array_length(r -> 'alertas') = 0, 'sin transporte institucional no hay alertas de flota');

  -- ===== Criterio 6 (parte 2): con contrato activo y vigente aparece el transporte externo =====
  perform tu.salir();
  update contrato_transporte set activo = true;
  perform tu.entrar('jefe.sistemas@upc.test');
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2026-11-05 07:00-05', '2026-11-08 18:00-05'));
  perform tu.afirmar((r ->> 'transporte_externo_disponible')::boolean, '6.c con contrato activo aparece el transporte externo');
  perform tu.afirmar(tu.alerta(r, 'azul', 'TRANSPORTE_EXTERNO_DISPONIBLE'), '6.d alerta informativa de externo disponible');
  -- Fuera de la vigencia del contrato (termina el 31/12/2026) no aplica.
  r := fn_alertas_salida(tu.pl_alertas('Ingeniería de Sistemas', 'Santa Marta', 30, 1, '2027-01-12 07:00-05', '2027-01-12 18:00-05'));
  perform tu.afirmar((r ->> 'transporte_externo_disponible')::boolean = false, '6.e fuera de la vigencia no hay externo');

  -- ===== Tutorías: alerta informativa por cruce de docente; nunca toca la flota (criterio 7) =====
  r := fn_alertas_tutoria(jsonb_build_object(
         'docente_id', (select id from docente where nombre_completo = 'Diana Carolina Ospino'),
         'fecha_salida', '2026-11-06 07:00-05', 'fecha_regreso', '2026-11-07 18:00-05'));
  perform tu.afirmar(tu.alerta(r, 'azul', 'CRUCE_DOCENTE'), 'la tutoría del docente que ya tiene una salida muestra alerta informativa');

  raise notice 'OK 02_alertas';
end $$;

rollback;
