-- 023 · Docente con primer/segundo nombre, primer/segundo apellido y correo institucional.
-- nombre_completo se conserva (lo arma la aplicación con las cuatro partes) para listas, búsquedas e impresión.
-- Los docentes ya registrados quedan con las partes vacías hasta que se editen.
alter table docente
  add column if not exists primer_nombre    varchar(60),
  add column if not exists segundo_nombre   varchar(60),
  add column if not exists primer_apellido  varchar(60),
  add column if not exists segundo_apellido varchar(60);
