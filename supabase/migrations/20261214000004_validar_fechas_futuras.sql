-- Las salidas y tutorías no se pueden registrar (ni reenviar tras una devolución) con fechas ya pasadas.
-- Se valida en la base de datos para que valga igual desde la web, la API o cualquier otro cliente.
-- Sin sesión de usuario (auth.uid() nulo: seed, mantenimiento desde SQL) no se valida, para poder cargar datos históricos.
-- Los triggers solo se disparan al insertar o al cambiar la fecha de salida: aprobar, cancelar o devolver no los activan.

create or replace function fn_validar_fecha_salida() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and new.fecha_hora_salida <= now() then
    raise exception 'FECHAS_INVALIDAS: la fecha y hora de salida deben ser posteriores a la hora actual.';
  end if;
  return new;
end $$;

drop trigger if exists tr_salida_fecha_futura on salida_fecha;
create trigger tr_salida_fecha_futura
  before insert or update of fecha_hora_salida on salida_fecha
  for each row execute function fn_validar_fecha_salida();

create or replace function fn_validar_fecha_tutoria() returns trigger
language plpgsql set search_path = public as $$
begin
  -- La tutoría se programa por días: hoy sí se permite, ayer no.
  if auth.uid() is not null and (new.fecha_salida at time zone 'America/Bogota')::date < (now() at time zone 'America/Bogota')::date then
    raise exception 'FECHAS_INVALIDAS: la fecha de salida no puede ser anterior a hoy.';
  end if;
  return new;
end $$;

drop trigger if exists tr_tutoria_fecha_futura on tutoria;
create trigger tr_tutoria_fecha_futura
  before insert or update of fecha_salida on tutoria
  for each row execute function fn_validar_fecha_tutoria();
