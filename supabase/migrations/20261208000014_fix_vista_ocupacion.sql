-- 014 · Corrige "permission denied for function fn_descripcion_salida" al leer v_ocupacion_flota.
-- La vista llama a fn_descripcion_salida; el rol que consulta necesita EXECUTE sobre ella.
-- La función solo devuelve programa y facultad (sin objetivo, docentes ni cifras), igual que la vista.
-- Además se fija explícitamente que la vista corra con los permisos de su dueño (ver todas las ocupaciones).
grant execute on function fn_descripcion_salida(uuid) to authenticated;
alter view v_ocupacion_flota set (security_invoker = false);
