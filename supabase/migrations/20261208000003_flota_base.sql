-- =====================================================================
-- 003 · Flota base: vehículos y contratos de transporte externo
-- =====================================================================

create table vehiculo (
  id             uuid primary key default gen_random_uuid(),
  nombre         varchar(60) not null unique,
  placa          varchar(15) not null unique,
  tipo           varchar(10) not null,
  capacidad_total int not null,
  capacidad_util  int not null,   -- deja cupo para docentes y tutores; configurable
  activo         boolean not null default true,
  constraint ck_vehiculo_tipo check (tipo in ('bus', 'buseta')),
  constraint ck_vehiculo_cap check (capacidad_util > 0 and capacidad_util <= capacidad_total)
);

create table contrato_transporte (
  id           uuid primary key default gen_random_uuid(),
  proveedor    varchar(200) not null,
  numero       varchar(60) not null,
  objeto       text not null,
  valor        numeric(14, 2) not null default 0,
  fecha_inicio date not null,
  fecha_fin    date not null,
  activo       boolean not null default false,   -- lo maneja Vicerrectoría
  constraint ck_contrato_fechas check (fecha_fin >= fecha_inicio),
  constraint ck_contrato_valor check (valor >= 0)
);
create index ix_contrato_vigencia on contrato_transporte (activo, fecha_inicio, fecha_fin);
