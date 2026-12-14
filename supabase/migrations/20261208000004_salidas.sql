-- =====================================================================
-- 004 · Salidas de práctica
-- =====================================================================

create table salida (
  id                                uuid primary key default gen_random_uuid(),
  periodo_id                        uuid not null references periodo_academico(id),
  creado_por                        uuid not null references perfil(id),
  objetivo                          text not null,
  lugar                             varchar(250) not null,
  num_estudiantes                   int not null,
  num_docentes                      int not null default 0,     -- mantenido por trigger desde salida_docente
  requiere_transporte_institucional boolean not null default false,
  tipo_transporte                   varchar(10) not null default 'ninguno',
  contrato_id                       uuid references contrato_transporte(id),
  requiere_conductor_adicional      boolean not null default false,
  requiere_poliza                   boolean not null default false,
  num_docentes_viaticos             int,
  inscripcion_por_estudiante        numeric(12, 2),
  observacion_libre                 text,
  estado                            varchar(12) not null default 'registrada',
  revisado_por                      uuid references perfil(id),
  fecha_revision                    timestamptz,
  comentario_revision               text,
  created_at                        timestamptz not null default now(),
  updated_at                        timestamptz not null default now(),
  constraint ck_salida_estudiantes check (num_estudiantes > 0),
  constraint ck_salida_estado check (estado in ('registrada', 'aprobada', 'rechazada', 'devuelta', 'cancelada')),
  constraint ck_salida_tipo check (tipo_transporte in ('propio', 'externo', 'ninguno')),
  -- sin transporte institucional => tipo 'ninguno'. Con transporte y tipo 'ninguno' = "sin transporte
  -- asignado por falta de cupo" (parámetro permitir_registro_sin_cupo).
  constraint ck_salida_tipo_requiere check (requiere_transporte_institucional or tipo_transporte = 'ninguno'),
  constraint ck_salida_externo_contrato check (tipo_transporte <> 'externo' or contrato_id is not null),
  constraint ck_salida_viaticos check (num_docentes_viaticos is null or num_docentes_viaticos >= 0),
  constraint ck_salida_inscripcion check (inscripcion_por_estudiante is null or inscripcion_por_estudiante >= 0)
);
create index ix_salida_estado   on salida (estado);
create index ix_salida_periodo  on salida (periodo_id);
create index ix_salida_creador  on salida (creado_por);
create index ix_salida_creada   on salida (created_at);
create trigger trg_salida_updated before update on salida
  for each row execute function fn_tocar_updated_at();

create table salida_programa (
  salida_id   uuid not null references salida(id) on delete cascade,
  programa_id uuid not null references programa(id),
  primary key (salida_id, programa_id)
);
create index ix_salida_programa_programa on salida_programa (programa_id);

create table salida_asignatura (
  salida_id     uuid not null references salida(id) on delete cascade,
  asignatura_id uuid not null references asignatura(id),
  primary key (salida_id, asignatura_id)
);

create table salida_docente (
  salida_id  uuid not null references salida(id) on delete cascade,
  docente_id uuid not null references docente(id),
  primary key (salida_id, docente_id)
);
create index ix_salida_docente_docente on salida_docente (docente_id);

create table salida_ciudad (
  salida_id uuid not null references salida(id) on delete cascade,
  ciudad_id uuid not null references ciudad(id),
  primary key (salida_id, ciudad_id)
);

create table salida_fecha (
  id                  uuid primary key default gen_random_uuid(),
  salida_id           uuid not null references salida(id) on delete cascade,
  fecha_hora_salida   timestamptz not null,
  fecha_hora_regreso  timestamptz not null,
  constraint ck_salida_fecha check (fecha_hora_regreso > fecha_hora_salida)
);
create index ix_salida_fecha_salida on salida_fecha (salida_id);
create index ix_salida_fecha_rango  on salida_fecha (fecha_hora_salida, fecha_hora_regreso);

create table salida_observacion (
  salida_id      uuid not null references salida(id) on delete cascade,
  observacion_id uuid not null references observacion_predefinida(id),
  valor          varchar(50),
  primary key (salida_id, observacion_id)
);

-- Mantiene salida.num_docentes (cuenta para la capacidad del vehículo).
create or replace function fn_salida_recalcular_docentes() returns trigger
language plpgsql as $$
declare v_id uuid := coalesce(new.salida_id, old.salida_id);
begin
  update salida
     set num_docentes = (select count(*) from salida_docente where salida_id = v_id)
   where id = v_id;
  return null;
end $$;
create trigger trg_salida_docente_count
  after insert or delete on salida_docente
  for each row execute function fn_salida_recalcular_docentes();
