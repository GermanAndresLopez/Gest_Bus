-- =====================================================================
-- 006 · Reservas de Servicios Generales, asignaciones y bloqueos
-- =====================================================================

create table reserva_sg (
  id                 uuid primary key default gen_random_uuid(),
  creado_por         uuid not null references perfil(id),
  motivo             varchar(200) not null,          -- ej. 'Juegos'
  descripcion        text,
  ciudad_id          uuid references ciudad(id),
  num_personas       int not null,
  fecha_hora_salida  timestamptz not null,
  fecha_hora_regreso timestamptz not null,
  estado             varchar(12) not null default 'aprobada',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint ck_reserva_personas check (num_personas > 0),
  constraint ck_reserva_fechas check (fecha_hora_regreso > fecha_hora_salida),
  constraint ck_reserva_estado check (estado in ('registrada', 'aprobada', 'rechazada', 'cancelada'))
);
create index ix_reserva_estado on reserva_sg (estado);
create index ix_reserva_rango  on reserva_sg (fecha_hora_salida, fecha_hora_regreso);
create trigger trg_reserva_updated before update on reserva_sg
  for each row execute function fn_tocar_updated_at();

-- Una fila por vehículo y por rango de fechas. Solo existen para salidas APROBADAS
-- y reservas de SG aprobadas: las solicitudes `registrada` no apartan vehículo.
create table asignacion_vehiculo (
  id              uuid primary key default gen_random_uuid(),
  vehiculo_id     uuid not null references vehiculo(id),
  salida_fecha_id uuid references salida_fecha(id) on delete cascade,
  reserva_sg_id   uuid references reserva_sg(id) on delete cascade,
  ocupado_desde   timestamptz not null,
  ocupado_hasta   timestamptz not null,   -- regreso + horas_revision en horario laboral
  created_at      timestamptz not null default now(),
  constraint ck_asignacion_origen check ((salida_fecha_id is null) <> (reserva_sg_id is null)),
  constraint ck_asignacion_rango check (ocupado_hasta > ocupado_desde),
  -- RNF02: imposible asignar el mismo vehículo dos veces en rangos que se solapan.
  constraint ex_asignacion_sin_solape exclude using gist (
    vehiculo_id with =,
    tstzrange(ocupado_desde, ocupado_hasta) with &&
  )
);
create index ix_asignacion_vehiculo_rango on asignacion_vehiculo (vehiculo_id, ocupado_desde, ocupado_hasta);
create index ix_asignacion_salida_fecha   on asignacion_vehiculo (salida_fecha_id);
create index ix_asignacion_reserva        on asignacion_vehiculo (reserva_sg_id);

create table bloqueo_vehiculo (
  id          uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references vehiculo(id),
  desde       timestamptz not null,
  hasta       timestamptz not null,
  motivo      varchar(250) not null,
  creado_por  uuid not null references perfil(id),
  created_at  timestamptz not null default now(),
  constraint ck_bloqueo_rango check (hasta > desde)
);
create index ix_bloqueo_vehiculo_rango on bloqueo_vehiculo (vehiculo_id, desde, hasta);
