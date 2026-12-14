-- =====================================================================
-- 002 · Usuarios (perfil ligado a Supabase Auth)
-- En MySQL esta tabla se llama `usuarios`.
-- =====================================================================

create table perfil (
  id         uuid primary key references auth.users(id) on delete cascade,
  nombre     varchar(150) not null,
  correo     varchar(150) not null unique,
  rol        varchar(30) not null,
  activo     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ck_perfil_rol check (rol in ('jefe_departamento', 'vicerrectoria', 'servicios_generales', 'admin'))
);
create trigger trg_perfil_updated before update on perfil
  for each row execute function fn_tocar_updated_at();

create table usuario_programa (
  usuario_id  uuid not null references perfil(id) on delete cascade,
  programa_id uuid not null references programa(id) on delete cascade,
  primary key (usuario_id, programa_id)
);
create index ix_usuario_programa_programa on usuario_programa (programa_id);

-- Crea el perfil al crearse un usuario en auth.users.
-- SEGURIDAD: el rol se lee de raw_app_meta_data (solo lo puede fijar el servidor /
-- service_role), NUNCA de raw_user_meta_data (editable por el propio usuario).
-- Si no viene rol, el perfil queda como jefe_departamento INACTIVO hasta que un admin lo habilite.
create or replace function fn_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfil (id, nombre, correo, rol, activo)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_app_meta_data ->> 'rol', 'jefe_departamento'),
    (new.raw_app_meta_data ->> 'rol') is not null
  );
  return new;
end $$;

create trigger trg_auth_nuevo_usuario
  after insert on auth.users
  for each row execute function fn_nuevo_usuario();
