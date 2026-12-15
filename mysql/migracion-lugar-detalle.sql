-- Detalle del lugar de la salida (dirección, coordenadas, km y tiempo en bus). Solo para bases ya creadas.
ALTER TABLE salida ADD COLUMN lugar_detalle JSON NULL AFTER lugar;
