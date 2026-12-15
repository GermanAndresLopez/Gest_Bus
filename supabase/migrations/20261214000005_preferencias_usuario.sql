-- 019 · Preferencias de cada cuenta (tema, tamaño de texto, accesibilidad).
-- Se guardan en el perfil del usuario para que lo acompañen en cualquier dispositivo.
alter table perfil add column if not exists preferencias jsonb;

create or replace function fn_guardar_mis_preferencias(p_preferencias jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tema text := p_preferencias ->> 'tema';
  v_texto text := p_preferencias ->> 'texto';
  v_limpio jsonb;
begin
  if v_uid is null then
    raise exception 'Su sesión expiró. Inicie sesión de nuevo.' using errcode = 'P0001';
  end if;
  if v_tema not in ('claro', 'oscuro', 'sistema') or v_texto not in ('normal', 'grande', 'extra')
     or jsonb_typeof(p_preferencias -> 'sinMovimiento') <> 'boolean' or jsonb_typeof(p_preferencias -> 'daltonismo') <> 'boolean' then
    raise exception 'Las preferencias no son válidas.' using errcode = 'P0001';
  end if;
  -- Solo se guardan las claves conocidas.
  v_limpio := jsonb_build_object('tema', v_tema, 'texto', v_texto,
                                 'sinMovimiento', p_preferencias -> 'sinMovimiento', 'daltonismo', p_preferencias -> 'daltonismo');
  update perfil set preferencias = v_limpio where id = v_uid;
  return v_limpio;
end $$;

revoke execute on function fn_guardar_mis_preferencias(jsonb) from public, anon;
grant execute on function fn_guardar_mis_preferencias(jsonb) to authenticated;
