-- 016 · El propio usuario corrige su nombre y su correo.
-- Solo toca la fila del usuario autenticado (auth.uid()). El correo se actualiza también en Supabase Auth
-- (usuario e identidad), para que el inicio de sesión use el correo nuevo de inmediato.
create or replace function fn_actualizar_mi_perfil(p_nombre text, p_correo text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_correo text := lower(btrim(coalesce(p_correo, '')));
  v_antes  jsonb;
begin
  if v_uid is null then
    raise exception 'Su sesión expiró. Inicie sesión de nuevo.' using errcode = 'P0001';
  end if;
  if v_nombre = '' or length(v_nombre) > 150 then
    raise exception 'Escriba su nombre (máximo 150 caracteres).' using errcode = 'P0001';
  end if;
  if v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_correo) > 150 then
    raise exception 'Escriba un correo válido.' using errcode = 'P0001';
  end if;
  if exists (select 1 from perfil where lower(correo) = v_correo and id <> v_uid) then
    raise exception 'Ya existe un usuario con ese correo.' using errcode = 'P0001';
  end if;

  select jsonb_build_object('nombre', nombre, 'correo', correo) into v_antes from perfil where id = v_uid;
  update perfil set nombre = v_nombre, correo = v_correo where id = v_uid;
  update auth.users set email = v_correo, updated_at = now() where id = v_uid;
  update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_correo)), updated_at = now()
   where user_id = v_uid and provider = 'email';

  insert into auditoria (usuario_id, accion, tabla, registro_id, detalle)
  values (v_uid, 'UPDATE', 'perfil', v_uid, jsonb_build_object('antes', v_antes, 'despues', jsonb_build_object('nombre', v_nombre, 'correo', v_correo)));

  return jsonb_build_object('nombre', v_nombre, 'correo', v_correo);
end $$;

revoke execute on function fn_actualizar_mi_perfil(text, text) from public, anon;
grant execute on function fn_actualizar_mi_perfil(text, text) to authenticated;
