-- Prueba: fn_sumar_horas_laborales (sección 3.4 del prompt; criterio de aceptación 3).
-- Gemela PHP: HorarioLaboralService::sumarHoras() con los MISMOS casos.
\set ON_ERROR_STOP on
begin;
\ir _helpers.sql

do $$
declare r timestamptz;
begin
  -- Caso 1: regresa el jueves 5 nov 21:00 -> la revisión empieza el viernes 07:00 -> disponible 11:00.
  r := fn_sumar_horas_laborales('2026-11-05 21:00-05', 4);
  perform tu.afirmar(r = '2026-11-06 11:00-05'::timestamptz, 'caso 1 (jueves 21:00 -> viernes 11:00): ' || r);

  -- Caso 2: regresa el viernes 6 nov 17:00 -> 1 h el viernes + 3 h el lunes -> lunes 10:00.
  r := fn_sumar_horas_laborales('2026-11-06 17:00-05', 4);
  perform tu.afirmar(r = '2026-11-09 10:00-05'::timestamptz, 'caso 2 (viernes 17:00 -> lunes 10:00): ' || r);

  -- Caso 3: regresa a las 11:00 de un día laboral -> 1 h hasta las 12:00 + 3 h desde las 14:00 -> 17:00.
  r := fn_sumar_horas_laborales('2026-11-04 11:00-05', 4);
  perform tu.afirmar(r = '2026-11-04 17:00-05'::timestamptz, 'caso 3 (11:00 -> 17:00): ' || r);

  -- Caso 4a: víspera de festivo. Lunes 7 dic 17:00; martes 8 dic es festivo -> 1 h el lunes + 3 h el miércoles 9.
  r := fn_sumar_horas_laborales('2026-12-07 17:00-05', 4);
  perform tu.afirmar(r = '2026-12-09 10:00-05'::timestamptz, 'caso 4a (víspera de festivo): ' || r);

  -- Caso 4b: viernes 17 jul 17:00; lunes 20 jul es festivo -> 1 h el viernes + 3 h el martes 21.
  r := fn_sumar_horas_laborales('2026-07-17 17:00-05', 4);
  perform tu.afirmar(r = '2026-07-21 10:00-05'::timestamptz, 'caso 4b (festivo después del fin de semana): ' || r);

  -- Caso 5: regreso en sábado -> la revisión cuenta desde el lunes 07:00.
  r := fn_sumar_horas_laborales('2026-11-07 10:00-05', 4);
  perform tu.afirmar(r = '2026-11-09 11:00-05'::timestamptz, 'caso 5 (sábado -> lunes 11:00): ' || r);

  -- Caso 6: justo dentro de la franja, termina exactamente a las 12:00.
  r := fn_sumar_horas_laborales('2026-11-04 08:00-05', 4);
  perform tu.afirmar(r = '2026-11-04 12:00-05'::timestamptz, 'caso 6 (08:00 -> 12:00): ' || r);

  -- Caso 7: 0 horas devuelve la misma marca de tiempo.
  r := fn_sumar_horas_laborales('2026-11-05 21:00-05', 0);
  perform tu.afirmar(r = '2026-11-05 21:00-05'::timestamptz, 'caso 7 (0 horas)');

  -- Caso 8: horas_revision configurable (8 h desde las 07:00 -> 5 h de la mañana + 3 h de la tarde).
  r := fn_sumar_horas_laborales('2026-11-04 07:00-05', 8);
  perform tu.afirmar(r = '2026-11-04 17:00-05'::timestamptz, 'caso 8 (8 horas): ' || r);

  -- Caso 9 (RNF04): el horario es configurable. Con jornada continua 08:00-17:00, jueves 21:00 + 4 h -> viernes 12:00.
  delete from horario_laboral;
  insert into horario_laboral (dia_semana, hora_inicio, hora_fin)
    select d, '08:00', '17:00' from generate_series(1, 5) d;
  r := fn_sumar_horas_laborales('2026-11-05 21:00-05', 4);
  perform tu.afirmar(r = '2026-11-06 12:00-05'::timestamptz, 'caso 9 (horario configurable): ' || r);

  -- Caso 10: festivo configurable. Si el viernes 6 nov se declara festivo, la revisión pasa al lunes.
  insert into festivo (fecha, descripcion) values ('2026-11-06', 'Festivo de prueba');
  r := fn_sumar_horas_laborales('2026-11-05 21:00-05', 4);
  perform tu.afirmar(r = '2026-11-09 12:00-05'::timestamptz, 'caso 10 (festivo configurable): ' || r);

  raise notice 'OK 01_horario_laboral: 10 casos';
end $$;

rollback;
