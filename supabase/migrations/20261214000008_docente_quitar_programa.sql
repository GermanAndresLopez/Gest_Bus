-- 022 · El jefe de departamento puede quitar docentes de la lista de sus programas.
-- No se elimina el docente (puede estar en otros programas): solo se retira de la lista de este programa.
create or replace function fn_quitar_docente_programa(p_docente uuid, p_programa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (fn_rol() = 'admin' or (fn_rol() = 'jefe_departamento' and p_programa in (select fn_programas_usuario()))) then
    raise exception 'Solo puede quitar docentes de sus programas.' using errcode = 'P0001';
  end if;
  delete from docente_programa where docente_id = p_docente and programa_id = p_programa;
  -- Si ese era su programa de origen, se limpia para que no siga apareciendo en la lista.
  update docente set programa_id = null where id = p_docente and programa_id = p_programa;
end $$;
revoke execute on function fn_quitar_docente_programa(uuid, uuid) from public, anon;
grant execute on function fn_quitar_docente_programa(uuid, uuid) to authenticated;
