-- =====================================================================
-- 007 · Soporte: notificaciones y auditoría
-- =====================================================================

create table notificacion (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references perfil(id) on delete cascade,
  titulo          varchar(200) not null,
  mensaje         text not null,
  tipo            varchar(30) not null,        -- nueva_solicitud, aprobada, rechazada, devuelta, cancelada, ...
  referencia_tipo varchar(30),                 -- 'salida' | 'tutoria' | 'reserva_sg'
  referencia_id   uuid,
  leida           boolean not null default false,
  created_at      timestamptz not null default now()
);
create index ix_notificacion_usuario on notificacion (usuario_id, leida, created_at desc);

create table auditoria (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid,                             -- sin FK: la auditoría sobrevive al usuario
  accion      varchar(10) not null,             -- INSERT | UPDATE | DELETE
  tabla       varchar(60) not null,
  registro_id uuid,
  detalle     jsonb,                            -- único uso de JSON en el modelo: {antes, despues}
  created_at  timestamptz not null default now()
);
create index ix_auditoria_tabla   on auditoria (tabla, created_at desc);
create index ix_auditoria_usuario on auditoria (usuario_id, created_at desc);
