-- Docente con primer/segundo nombre, primer/segundo apellido. Solo para bases ya creadas.
ALTER TABLE docente
  ADD COLUMN primer_nombre VARCHAR(60) NULL AFTER nombre_completo,
  ADD COLUMN segundo_nombre VARCHAR(60) NULL AFTER primer_nombre,
  ADD COLUMN primer_apellido VARCHAR(60) NULL AFTER segundo_nombre,
  ADD COLUMN segundo_apellido VARCHAR(60) NULL AFTER primer_apellido;
