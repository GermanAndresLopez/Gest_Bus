-- =====================================================================
-- 005 · Tutorías y supervisiones
-- Nunca usan vehículos institucionales: no hay relación con la flota.
-- =====================================================================

create table tutoria (
  id                  uuid primary key default gen_random_uuid(),
  periodo_id          uuid not null references periodo_academico(id),
  creado_por          uuid not null references perfil(id),
  programa_id         uuid not null references programa(id),
  asignatura_id       uuid not null references asignatura(id),
  docente_id          uuid not null references docente(id),
  lugar               varchar(250) not null,
  medio_transporte    varchar(10) not null,
  fecha_salida        timestamptz not null,
  fecha_regreso       timestamptz not null,
  duracion_dias       numeric(4, 1) not null,
  observacion_libre   text,
  estado              varchar(12) not null default 'registrada',
  revisado_por        uuid references perfil(id),
  fecha_revision      timestamptz,
  comentario_revision text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint ck_tutoria_medio check (medio_transporte in ('aereo', 'terrestre')),
  constraint ck_tutoria_estado check (estado in ('registrada', 'aprobada', 'rechazada', 'devuelta', 'cancelada')),
  constraint ck_tutoria_fechas check (fecha_regreso >= fecha_salida),
  -- duración positiva y en pasos de 0,5 (admite medio día, ej. 2,5)
  constraint ck_tutoria_duracion check (duracion_dias > 0 and (duracion_dias * 2) = trunc(duracion_dias * 2))
);
create index ix_tutoria_estado   on tutoria (estado);
create index ix_tutoria_periodo  on tutoria (periodo_id);
create index ix_tutoria_programa on tutoria (programa_id);
create index ix_tutoria_docente  on tutoria (docente_id);
create trigger trg_tutoria_updated before update on tutoria
  for each row execute function fn_tocar_updated_at();

create table tutoria_ciudad (
  tutoria_id uuid not null references tutoria(id) on delete cascade,
  ciudad_id  uuid not null references ciudad(id),
  primary key (tutoria_id, ciudad_id)
);

create table tutoria_estudiante (
  id             uuid primary key default gen_random_uuid(),
  tutoria_id     uuid not null references tutoria(id) on delete cascade,
  nombre         varchar(200) not null,
  identificacion varchar(30)
);
create index ix_tutoria_estudiante_tutoria on tutoria_estudiante (tutoria_id);

create table tutoria_observacion (
  tutoria_id     uuid not null references tutoria(id) on delete cascade,
  observacion_id uuid not null references observacion_predefinida(id),
  valor          varchar(50),
  primary key (tutoria_id, observacion_id)
);
