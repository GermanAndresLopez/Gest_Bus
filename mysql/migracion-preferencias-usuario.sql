-- Preferencias de cada cuenta (tema, tamaño de texto, accesibilidad). Solo para bases de datos ya creadas.
ALTER TABLE usuarios ADD COLUMN preferencias JSON NULL AFTER activo;
