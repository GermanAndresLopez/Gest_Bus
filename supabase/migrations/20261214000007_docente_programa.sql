-- 021 · Un docente puede pertenecer a varios programas (y facultades).
-- docente_programa dice en qué listas aparece cada docente; docente.programa_id queda como el programa de origen.
create table if not exists docente_programa (
  docente_id  uuid not null references docente(id) on delete cascade,
  programa_id uuid not null references programa(id) on delete cascade,
  primary key (docente_id, programa_id)
);
create index if not exists ix_docente_programa_programa on docente_programa (programa_id);

insert into docente_programa (docente_id, programa_id)
select id, programa_id from docente where programa_id is not null
on conflict do nothing;

alter table docente_programa enable row level security;
create policy docente_programa_lectura on docente_programa for select to authenticated using (true);
create policy docente_programa_admin on docente_programa for all to authenticated
  using (fn_rol() = 'admin') with check (fn_rol() = 'admin');
-- El jefe agrega docentes solo a sus propios programas.
create policy docente_programa_jefe_agrega on docente_programa for insert to authenticated
  with check (fn_rol() = 'jefe_departamento' and programa_id in (select fn_programas_usuario()));
