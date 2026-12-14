-- =====================================================================
-- 001 · Catálogos y configuración
-- Reglas de portabilidad PG <-> MySQL: UUID, sin ENUM nativos, sin arrays/JSONB
-- en tablas del dominio, fechas en UTC.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists unaccent  with schema extensions;

-- Normaliza texto para detectar duplicados sin distinguir tildes ni mayúsculas.
-- (En MySQL se logra con la colación utf8mb4_0900_ai_ci.)
create or replace function fn_normalizar(t text) returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, btrim(coalesce(t, ''))))
$$;

create or replace function fn_tocar_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
create table periodo_academico (
  id           uuid primary key default gen_random_uuid(),
  nombre       varchar(10) not null unique,           -- ej. '2026-2'
  fecha_inicio date not null,
  fecha_fin    date not null,
  activo       boolean not null default false,
  constraint ck_periodo_fechas check (fecha_fin > fecha_inicio)
);
create unique index uq_periodo_activo on periodo_academico (activo) where activo;

-- Al activar un periodo se desactivan los demás.
create or replace function fn_periodo_unico_activo() returns trigger
language plpgsql as $$
begin
  if new.activo then
    update periodo_academico set activo = false where id <> new.id and activo;
  end if;
  return new;
end $$;
create trigger trg_periodo_unico_activo
  before insert or update of activo on periodo_academico
  for each row execute function fn_periodo_unico_activo();

-- ---------------------------------------------------------------------
create table facultad (
  id     uuid primary key default gen_random_uuid(),
  nombre varchar(200) not null unique,
  sigla  varchar(20),
  activo boolean not null default true
);

create table programa (
  id          uuid primary key default gen_random_uuid(),
  facultad_id uuid not null references facultad(id),
  nombre      varchar(200) not null,
  nivel       varchar(20) not null default 'pregrado',
  activo      boolean not null default true,
  constraint ck_programa_nivel check (nivel in ('pregrado', 'especializacion', 'maestria')),
  constraint uq_programa unique (facultad_id, nombre)
);
create index ix_programa_facultad on programa (facultad_id);

create table asignatura (
  id          uuid primary key default gen_random_uuid(),
  programa_id uuid not null references programa(id),
  codigo      varchar(30),
  nombre      varchar(200) not null,
  activo      boolean not null default true
);
create unique index uq_asignatura_nombre on asignatura (programa_id, fn_normalizar(nombre));

create table docente (
  id              uuid primary key default gen_random_uuid(),
  nombre_completo varchar(200) not null,
  identificacion  varchar(30),
  correo          varchar(150),
  programa_id     uuid references programa(id),
  activo          boolean not null default true
);
create unique index uq_docente_nombre on docente (fn_normalizar(nombre_completo));

create table departamento (
  id            uuid primary key default gen_random_uuid(),
  nombre        varchar(100) not null unique,
  region_caribe boolean not null default false
);

create table ciudad (
  id              uuid primary key default gen_random_uuid(),
  departamento_id uuid not null references departamento(id),
  nombre          varchar(120) not null,
  constraint uq_ciudad unique (departamento_id, nombre)
);
create index ix_ciudad_departamento on ciudad (departamento_id);

-- `clave` es un identificador estable que usa el servidor para derivar campos
-- (póliza, viáticos, inscripción) y validar exclusiones sin depender del texto.
create table observacion_predefinida (
  id            uuid primary key default gen_random_uuid(),
  clave         varchar(50) not null unique,
  aplica_a      varchar(10) not null,
  texto         text not null,
  requiere_valor boolean not null default false,
  tipo_valor    varchar(10),
  orden         int not null default 0,
  activo        boolean not null default true,
  constraint ck_obs_aplica check (aplica_a in ('salida', 'tutoria')),
  constraint ck_obs_tipo_valor check (tipo_valor is null or tipo_valor in ('entero', 'moneda')),
  constraint ck_obs_valor check (requiere_valor = (tipo_valor is not null))
);

create table parametro (
  clave       varchar(100) primary key,
  valor       text not null,
  descripcion text
);

-- Horario laboral (hora local America/Bogota). Varias franjas por día.
create table horario_laboral (
  id          uuid primary key default gen_random_uuid(),
  dia_semana  smallint not null,                       -- 1 = lunes ... 7 = domingo (ISO)
  hora_inicio time not null,
  hora_fin    time not null,
  constraint ck_horario_dia check (dia_semana between 1 and 7),
  constraint ck_horario_horas check (hora_fin > hora_inicio)
);
create index ix_horario_dia on horario_laboral (dia_semana, hora_inicio);

create table festivo (
  fecha       date primary key,
  descripcion varchar(150) not null
);
