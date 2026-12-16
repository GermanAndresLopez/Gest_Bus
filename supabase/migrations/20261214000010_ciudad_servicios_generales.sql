-- 025 · Servicios Generales puede crear la ciudad de destino al hacer una reserva (igual que el jefe de departamento):
-- la lista de municipios sale de una librería del frontend y la ciudad se guarda en la base solo cuando se usa.
create policy ciudad_sg_crea on ciudad for insert to authenticated
  with check (fn_rol() = 'servicios_generales');
