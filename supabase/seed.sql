-- =====================================================================
-- SEED · Solo para desarrollo/pruebas.
-- Catálogos oficiales, flota, observaciones, horario laboral, festivos 2026-2027,
-- usuarios de prueba (contraseña Upc2026*) y casos de ejemplo que provocan cada alerta.
-- Todo nombre de docente que aparece aquí es FICTICIO.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Parámetros ----------------------------------------------------------------
insert into parametro (clave, valor, descripcion) values
  ('horas_revision', '4', 'Horas laborales de revisión del vehículo después del regreso'),
  ('permitir_registro_sin_cupo', 'true', 'Permite registrar una salida sin cupo ni contrato, sin transporte, para revisión (supuesto S3)'),
  ('reservas_sg_requieren_aprobacion', 'false', 'Si es true, las reservas de Servicios Generales requieren aprobación de Vicerrectoría (supuesto S2)'),
  ('correo_notificaciones_vicerrectoria', 'vicerrectoria@upc.test', 'Correo de Vicerrectoría para notificaciones'),
  ('correo_notificaciones_sg', 'serviciosgenerales@upc.test', 'Correo de Servicios Generales para notificaciones');

-- ---------- Horario laboral (supuesto S1): L-V 07:00-12:00 y 14:00-18:00 -------------------
insert into horario_laboral (dia_semana, hora_inicio, hora_fin)
select d, h.ini, h.fin
  from generate_series(1, 5) d,
       (values ('07:00'::time, '12:00'::time), ('14:00'::time, '18:00'::time)) h(ini, fin);

-- ---------- Festivos de Colombia 2026 y 2027 (Ley Emiliani) ------------------------------------
insert into festivo (fecha, descripcion) values
  ('2026-01-01', 'Año Nuevo'),
  ('2026-01-12', 'Día de los Reyes Magos'),
  ('2026-03-23', 'Día de San José'),
  ('2026-04-02', 'Jueves Santo'),
  ('2026-04-03', 'Viernes Santo'),
  ('2026-05-01', 'Día del Trabajo'),
  ('2026-05-18', 'Ascensión del Señor'),
  ('2026-06-08', 'Corpus Christi'),
  ('2026-06-15', 'Sagrado Corazón de Jesús'),
  ('2026-06-29', 'San Pedro y San Pablo'),
  ('2026-07-20', 'Día de la Independencia'),
  ('2026-08-07', 'Batalla de Boyacá'),
  ('2026-08-17', 'Asunción de la Virgen'),
  ('2026-10-12', 'Día de la Raza'),
  ('2026-11-02', 'Todos los Santos'),
  ('2026-11-16', 'Independencia de Cartagena'),
  ('2026-12-08', 'Inmaculada Concepción'),
  ('2026-12-25', 'Navidad'),
  ('2027-01-01', 'Año Nuevo'),
  ('2027-01-11', 'Día de los Reyes Magos'),
  ('2027-03-22', 'Día de San José'),
  ('2027-03-25', 'Jueves Santo'),
  ('2027-03-26', 'Viernes Santo'),
  ('2027-05-10', 'Ascensión del Señor'),
  ('2027-05-31', 'Corpus Christi'),
  ('2027-06-07', 'Sagrado Corazón de Jesús'),
  ('2027-07-05', 'San Pedro y San Pablo'),
  ('2027-07-20', 'Día de la Independencia'),
  ('2027-08-16', 'Asunción de la Virgen'),
  ('2027-10-18', 'Día de la Raza'),
  ('2027-11-01', 'Todos los Santos'),
  ('2027-11-15', 'Independencia de Cartagena'),
  ('2027-12-08', 'Inmaculada Concepción');
-- (1 may 2027, 7 ago 2027 y 25 dic 2027 caen en sábado: no se trasladan.)

-- ---------- Departamentos (región Caribe configurable) ----------------------------------------------
insert into departamento (nombre, region_caribe) values
  ('Amazonas', false), ('Antioquia', false), ('Arauca', false), ('Atlántico', true), ('Bolívar', true),
  ('Boyacá', false), ('Caldas', false), ('Caquetá', false), ('Casanare', false), ('Cauca', false),
  ('Cesar', true), ('Chocó', false), ('Córdoba', true), ('Cundinamarca', false), ('Guainía', false),
  ('Guaviare', false), ('Huila', false), ('La Guajira', true), ('Magdalena', true), ('Meta', false),
  ('Nariño', false), ('Norte de Santander', false), ('Putumayo', false), ('Quindío', false),
  ('Risaralda', false), ('San Andrés y Providencia', true), ('Santander', false), ('Sucre', true),
  ('Tolima', false), ('Valle del Cauca', false), ('Vaupés', false), ('Vichada', false), ('Bogotá D.C.', false);

-- ---------- Ciudades (las de los Excel + corregimientos conocidos + Cali) ------------------------------
insert into ciudad (departamento_id, nombre)
select d.id, c.nombre
  from (values
    ('Cesar', 'Valledupar'), ('Cesar', 'Agustín Codazzi'), ('Cesar', 'Manaure'), ('Cesar', 'Pueblo Bello'),
    ('Cesar', 'La Paz'), ('Cesar', 'El Copey'), ('Cesar', 'La Jagua de Ibirico'), ('Cesar', 'Aguachica'),
    ('Cesar', 'Bosconia'), ('Cesar', 'La Gloria'), ('Cesar', 'San Diego'), ('Cesar', 'Curumaní'),
    ('Cesar', 'Atánquez'), ('Cesar', 'Guatapurí'), ('Cesar', 'La Mina'), ('Cesar', 'Mariangola'),
    ('Magdalena', 'Santa Marta'), ('Magdalena', 'Ciénaga'),
    ('Atlántico', 'Barranquilla'),
    ('Bolívar', 'Cartagena'), ('Bolívar', 'San Basilio de Palenque'), ('Bolívar', 'San Jacinto'),
    ('Sucre', 'Sincelejo'),
    ('La Guajira', 'Riohacha'), ('La Guajira', 'Villanueva'), ('La Guajira', 'Urumita'),
    ('La Guajira', 'San Juan del Cesar'), ('La Guajira', 'Palomino'),
    ('Antioquia', 'Medellín'), ('Caldas', 'Manizales'), ('Bogotá D.C.', 'Bogotá'),
    ('Cundinamarca', 'Cajicá'), ('Cundinamarca', 'Gachancipá'), ('Cundinamarca', 'Simijaca'), ('Cundinamarca', 'La Mesa'),
    ('Santander', 'San Gil'), ('Santander', 'Bucaramanga'),
    ('Norte de Santander', 'Ocaña'), ('Tolima', 'Ibagué'), ('Risaralda', 'Dosquebradas'),
    ('Valle del Cauca', 'Tuluá'), ('Valle del Cauca', 'Zarzal'), ('Valle del Cauca', 'Palmira'),
    ('Valle del Cauca', 'Buga'), ('Valle del Cauca', 'Cali')
  ) c(departamento, nombre)
  join departamento d on d.nombre = c.departamento;
-- Pendiente (BITACORA): confirmar departamento de los lugares "Río Seco" y "Las Palmitas".

-- ---------- Facultades y programas oficiales ---------------------------------------------------------------
insert into facultad (nombre, sigla) values
  ('Facultad de Ciencias Administrativas, Contables y Económicas', 'FACE'),
  ('Facultad de Ciencias de la Salud', null),
  ('Facultad de Bellas Artes', null),
  ('Facultad de Ciencias Básicas', null),
  ('Facultad de Derecho, Ciencias Políticas y Sociales', null),
  ('Facultad de Ciencias de la Educación', null),
  ('Facultad de Ingenierías y Tecnologías', null);

insert into programa (facultad_id, nombre, nivel)
select f.id, p.nombre, 'pregrado'
  from (values
    ('Facultad de Ciencias Administrativas, Contables y Económicas', 'Administración de Empresas'),
    ('Facultad de Ciencias Administrativas, Contables y Económicas', 'Administración de Empresas Turísticas y Hoteleras'),
    ('Facultad de Ciencias Administrativas, Contables y Económicas', 'Comercio Internacional'),
    ('Facultad de Ciencias Administrativas, Contables y Económicas', 'Contaduría Pública'),
    ('Facultad de Ciencias Administrativas, Contables y Económicas', 'Economía'),
    ('Facultad de Ciencias de la Salud', 'Enfermería'),
    ('Facultad de Ciencias de la Salud', 'Fisioterapia'),
    ('Facultad de Ciencias de la Salud', 'Instrumentación Quirúrgica'),
    ('Facultad de Bellas Artes', 'Licenciatura en Artes'),
    ('Facultad de Bellas Artes', 'Música'),
    ('Facultad de Ciencias Básicas', 'Microbiología'),
    ('Facultad de Derecho, Ciencias Políticas y Sociales', 'Derecho'),
    ('Facultad de Derecho, Ciencias Políticas y Sociales', 'Psicología'),
    ('Facultad de Derecho, Ciencias Políticas y Sociales', 'Sociología'),
    ('Facultad de Ciencias de la Educación', 'Licenciatura en Ciencias Naturales y Educación Ambiental'),
    ('Facultad de Ciencias de la Educación', 'Licenciatura en Español e Inglés'),
    ('Facultad de Ciencias de la Educación', 'Licenciatura en Literatura y Lengua Castellana'),
    ('Facultad de Ciencias de la Educación', 'Licenciatura en Matemáticas'),
    ('Facultad de Ciencias de la Educación', 'Licenciatura en Educación Física, Recreación y Deportes'),
    ('Facultad de Ingenierías y Tecnologías', 'Ingeniería Agroindustrial'),
    ('Facultad de Ingenierías y Tecnologías', 'Ingeniería Ambiental y Sanitaria'),
    ('Facultad de Ingenierías y Tecnologías', 'Ingeniería Electrónica'),
    ('Facultad de Ingenierías y Tecnologías', 'Ingeniería de Sistemas')
  ) p(facultad, nombre)
  join facultad f on f.nombre = p.facultad;

-- ---------- Observaciones predeterminadas ({valor} se reemplaza al exportar) ------------------------------------
insert into observacion_predefinida (clave, aplica_a, texto, requiere_valor, tipo_valor, orden) values
  ('poliza',                   'salida', 'Activar póliza de estudiantes y docente(s).', false, null, 1),
  ('bus_institucional',        'salida', 'Se requiere bus institucional.', false, null, 2),
  ('sin_bus',                  'salida', 'No se requiere bus institucional; cada persona debe llegar al sitio.', false, null, 3),
  ('costo_estudiante',         'salida', 'El costo de la actividad (entrada, hotel, circuito o inscripción) lo asume cada estudiante.', false, null, 4),
  ('viaticos_docentes',        'salida', 'Se requieren viáticos para {valor} docente(s).', true, 'entero', 5),
  ('apoyo_transporte_viaticos','salida', 'Se requiere apoyo de transporte y viáticos al docente por parte de la universidad.', false, null, 6),
  ('horario_clase',            'salida', 'La actividad se desarrolla en el día y horario de clase.', false, null, 7),
  ('inscripcion',              'salida', 'Pago de inscripción por estudiante: ${valor}.', true, 'moneda', 8),
  ('t_seguimiento',                    'tutoria', 'Verificar y realizar seguimiento al desarrollo de las prácticas de los estudiantes en los diferentes municipios.', false, null, 1),
  ('t_tiquetes_aereos_viaticos',       'tutoria', 'Se requieren tiquetes aéreos y viáticos para el docente.', false, null, 2),
  ('t_tiquetes_intermunicipal_viaticos','tutoria', 'Se requieren tiquetes aéreos, transporte intermunicipal y viáticos para el docente.', false, null, 3),
  ('t_terrestre_viaticos',             'tutoria', 'Se requiere transporte terrestre y viáticos para el docente.', false, null, 4);

-- ---------- Periodos (fechas del 2026-2 por confirmar; ver BITACORA) ---------------------------------------------
insert into periodo_academico (nombre, fecha_inicio, fecha_fin, activo) values
  ('2025-2', '2025-08-04', '2025-12-12', false),
  ('2026-1', '2026-02-02', '2026-06-12', false),
  ('2026-2', '2026-08-03', '2026-12-18', true);

-- ---------- Flota (placas de ejemplo; ver BITACORA) ------------------------------------------------------------------
insert into vehiculo (nombre, placa, tipo, capacidad_total, capacidad_util) values
  ('Bus 1',  'UPC-001', 'bus',    42, 40),
  ('Bus 2',  'UPC-002', 'bus',    42, 40),
  ('Buseta', 'UPC-003', 'buseta', 29, 27);

-- ---------- Contrato de transporte externo de ejemplo (INACTIVO: Vicerrectoría lo activa) ---------------------------------
insert into contrato_transporte (proveedor, numero, objeto, valor, fecha_inicio, fecha_fin, activo) values
  ('Transportes de Ejemplo S.A.S.', 'CT-2026-014',
   'Servicio de transporte terrestre de pasajeros para salidas académicas', 120000000, '2026-08-01', '2026-12-31', false);

-- ---------- Usuarios de prueba (contraseña Upc2026*) ---------------------------------------------------------------------------
do $$
declare u record;
begin
  for u in select * from (values
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@upc.test',               'Administrador UPC',            'admin'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'vicerrectoria@upc.test',       'Vicerrectoría Académica',      'vicerrectoria'),
    ('a0000000-0000-4000-8000-000000000003'::uuid, 'serviciosgenerales@upc.test',  'Servicios Generales',          'servicios_generales'),
    ('a0000000-0000-4000-8000-000000000004'::uuid, 'jefe.sistemas@upc.test',       'Jefe Ingeniería de Sistemas',  'jefe_departamento'),
    ('a0000000-0000-4000-8000-000000000005'::uuid, 'jefe.turismo@upc.test',        'Jefe Turismo y Hotelería',     'jefe_departamento'),
    ('a0000000-0000-4000-8000-000000000006'::uuid, 'jefe.sociologia@upc.test',     'Jefe Sociología',              'jefe_departamento'),
    ('a0000000-0000-4000-8000-000000000007'::uuid, 'jefe.derecho@upc.test',        'Jefe Derecho',                 'jefe_departamento')
  ) as t(id, correo, nombre, rol)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token)
    values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.correo,
      extensions.crypt('Upc2026*', extensions.gen_salt('bf')), now(),
      jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'rol', u.rol),
      jsonb_build_object('nombre', u.nombre), now(), now(), '', '', '', '');

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
            jsonb_build_object('sub', u.id::text, 'email', u.correo, 'email_verified', true),
            'email', now(), now(), now());
  end loop;
end $$;
-- El trigger trg_auth_nuevo_usuario crea cada `perfil` a partir de raw_app_meta_data.

insert into usuario_programa (usuario_id, programa_id)
select pf.id, pr.id
  from (values
    ('jefe.sistemas@upc.test',   'Ingeniería de Sistemas'),
    ('jefe.turismo@upc.test',    'Administración de Empresas Turísticas y Hoteleras'),
    ('jefe.sociologia@upc.test', 'Sociología'),
    ('jefe.derecho@upc.test',    'Derecho')
  ) m(correo, programa)
  join perfil pf   on pf.correo = m.correo
  join programa pr on pr.nombre = m.programa;

-- =====================================================================
-- Datos de ejemplo (basados en casos reales de los Excel)
-- =====================================================================

-- Helper temporal: crea una salida completa. Las asignaciones solo se crean si está aprobada
-- con transporte propio (las registradas NO apartan vehículo).
create function pg_temp.sembrar_salida(
  p_correo text, p_estado text, p_programa text, p_asignatura text, p_docentes text[], p_ciudades text[],
  p_lugar text, p_estudiantes int, p_objetivo text, p_fechas jsonb,
  p_requiere boolean, p_tipo text, p_vehiculos text[], p_claves text[], p_valores text[],
  p_comentario text, p_registrada timestamptz
) returns uuid language plpgsql as $$
declare
  v_user uuid; v_vice uuid; v_prog uuid; v_id uuid; v_sf uuid; v_veh uuid;
  v_nombre text; v_f record; v_i int; v_cond boolean; v_idx int;
begin
  select id into v_user from perfil where correo = p_correo;
  select id into v_vice from perfil where rol = 'vicerrectoria' limit 1;
  select id into v_prog from programa where nombre = p_programa;

  insert into asignatura (programa_id, nombre) values (v_prog, p_asignatura)
    on conflict (programa_id, (fn_normalizar(nombre))) do nothing;

  select coalesce(bool_or(not d.region_caribe), false) into v_cond
    from ciudad c join departamento d on d.id = c.departamento_id where c.nombre = any(p_ciudades);
  v_cond := p_requiere and v_cond;

  insert into salida (periodo_id, creado_por, objetivo, lugar, num_estudiantes,
                      requiere_transporte_institucional, tipo_transporte, requiere_conductor_adicional,
                      requiere_poliza, num_docentes_viaticos, inscripcion_por_estudiante,
                      estado, revisado_por, fecha_revision, comentario_revision, created_at)
  values ((select id from periodo_academico where activo), v_user, p_objetivo, p_lugar, p_estudiantes,
          p_requiere, p_tipo, v_cond,
          'poliza' = any(p_claves),
          (select p_valores[array_position(p_claves, 'viaticos_docentes')]::int where 'viaticos_docentes' = any(p_claves)),
          (select p_valores[array_position(p_claves, 'inscripcion')]::numeric where 'inscripcion' = any(p_claves)),
          p_estado,
          case when p_estado in ('aprobada', 'rechazada', 'devuelta') then v_vice end,
          case when p_estado in ('aprobada', 'rechazada', 'devuelta') then p_registrada + interval '2 days' end,
          p_comentario, p_registrada)
  returning id into v_id;

  insert into salida_programa (salida_id, programa_id) values (v_id, v_prog);
  insert into salida_asignatura (salida_id, asignatura_id)
    select v_id, id from asignatura where programa_id = v_prog and fn_normalizar(nombre) = fn_normalizar(p_asignatura);
  insert into salida_ciudad (salida_id, ciudad_id) select v_id, id from ciudad where nombre = any(p_ciudades);

  foreach v_nombre in array p_docentes loop
    insert into docente (nombre_completo, programa_id) values (v_nombre, v_prog)
      on conflict ((fn_normalizar(nombre_completo))) do nothing;
    insert into salida_docente (salida_id, docente_id)
      select v_id, id from docente where fn_normalizar(nombre_completo) = fn_normalizar(v_nombre)
      on conflict do nothing;
  end loop;

  for v_f in select (e ->> 0)::timestamptz as desde, (e ->> 1)::timestamptz as hasta
               from jsonb_array_elements(p_fechas) e loop
    insert into salida_fecha (salida_id, fecha_hora_salida, fecha_hora_regreso)
    values (v_id, v_f.desde, v_f.hasta) returning id into v_sf;

    if p_estado = 'aprobada' and p_tipo = 'propio' then
      foreach v_nombre in array p_vehiculos loop
        select id into v_veh from vehiculo where nombre = v_nombre;
        insert into asignacion_vehiculo (vehiculo_id, salida_fecha_id, ocupado_desde, ocupado_hasta)
        values (v_veh, v_sf, v_f.desde, fn_sumar_horas_laborales(v_f.hasta, 4));
      end loop;
    end if;
  end loop;

  for v_i in 1 .. coalesce(cardinality(p_claves), 0) loop
    insert into salida_observacion (salida_id, observacion_id, valor)
    select v_id, id, p_valores[v_i] from observacion_predefinida where clave = p_claves[v_i];
  end loop;

  return v_id;
end $$;

create function pg_temp.sembrar_tutoria(
  p_correo text, p_estado text, p_programa text, p_asignatura text, p_docente text, p_ciudades text[],
  p_lugar text, p_estudiantes text[], p_ini timestamptz, p_fin timestamptz, p_dur numeric,
  p_medio text, p_claves text[], p_comentario text, p_registrada timestamptz
) returns uuid language plpgsql as $$
declare
  v_user uuid; v_vice uuid; v_prog uuid; v_id uuid; v_doc uuid; v_asig uuid; v_est text; v_clave text;
begin
  select id into v_user from perfil where correo = p_correo;
  select id into v_vice from perfil where rol = 'vicerrectoria' limit 1;
  select id into v_prog from programa where nombre = p_programa;

  insert into asignatura (programa_id, nombre) values (v_prog, p_asignatura)
    on conflict (programa_id, (fn_normalizar(nombre))) do nothing;
  select id into v_asig from asignatura where programa_id = v_prog and fn_normalizar(nombre) = fn_normalizar(p_asignatura);

  insert into docente (nombre_completo, programa_id) values (p_docente, v_prog)
    on conflict ((fn_normalizar(nombre_completo))) do nothing;
  select id into v_doc from docente where fn_normalizar(nombre_completo) = fn_normalizar(p_docente);

  insert into tutoria (periodo_id, creado_por, programa_id, asignatura_id, docente_id, lugar, medio_transporte,
                       fecha_salida, fecha_regreso, duracion_dias, estado, revisado_por, fecha_revision,
                       comentario_revision, created_at)
  values ((select id from periodo_academico where activo), v_user, v_prog, v_asig, v_doc, p_lugar, p_medio,
          p_ini, p_fin, p_dur, p_estado,
          case when p_estado in ('aprobada', 'rechazada', 'devuelta') then v_vice end,
          case when p_estado in ('aprobada', 'rechazada', 'devuelta') then p_registrada + interval '2 days' end,
          p_comentario, p_registrada)
  returning id into v_id;

  insert into tutoria_ciudad (tutoria_id, ciudad_id) select v_id, id from ciudad where nombre = any(p_ciudades);
  foreach v_est in array p_estudiantes loop
    insert into tutoria_estudiante (tutoria_id, nombre) values (v_id, v_est);
  end loop;
  foreach v_clave in array p_claves loop
    insert into tutoria_observacion (tutoria_id, observacion_id)
    select v_id, id from observacion_predefinida where clave = v_clave;
  end loop;
  return v_id;
end $$;

-- ---- Salidas -----------------------------------------------------------------------------------------------------------

-- S1-S3: tres vehículos APROBADOS del 4 al 6 de noviembre (provocan la alerta roja del 5 al 8).
select pg_temp.sembrar_salida('jefe.turismo@upc.test', 'aprobada', 'Administración de Empresas Turísticas y Hoteleras',
  'Gestión de Destinos Turísticos', array['Carlos Mendoza Pérez', 'Ana Lucía Gómez Rojas'], array['Cartagena'],
  'Centro de Convenciones Cartagena de Indias', 38,
  'Conocer la operación de un destino turístico consolidado y su cadena de valor.',
  '[["2026-11-04 07:00-05","2026-11-06 18:00-05"]]'::jsonb, true, 'propio', array['Bus 1'],
  array['poliza', 'bus_institucional', 'costo_estudiante'], array[null, null, null]::text[], null, '2026-10-05 08:00-05');

select pg_temp.sembrar_salida('jefe.sociologia@upc.test', 'aprobada', 'Sociología',
  'Sociología Urbana', array['Jorge Herrera Díaz', 'Marta Cecilia Ruiz'], array['Barranquilla'],
  'Seminario de Sociología – universidad anfitriona', 36,
  'Participar en el seminario regional de sociología urbana.',
  '[["2026-11-04 06:00-05","2026-11-06 19:00-05"]]'::jsonb, true, 'propio', array['Bus 2'],
  array['poliza', 'bus_institucional'], array[null, null]::text[], null, '2026-10-06 10:15-05');

select pg_temp.sembrar_salida('jefe.derecho@upc.test', 'aprobada', 'Derecho',
  'Práctica Jurídica I', array['Luis Fernando Peña'], array['Riohacha'],
  'Palacio de Justicia de Riohacha', 24,
  'Observar audiencias y el funcionamiento de los despachos judiciales.',
  '[["2026-11-04 08:00-05","2026-11-06 17:00-05"]]'::jsonb, true, 'propio', array['Buseta'],
  array['poliza', 'bus_institucional'], array[null, null]::text[], null, '2026-10-07 14:40-05');

-- S4: nueva solicitud del 5 al 8 de noviembre SIN cupo (el jefe no la pudo guardar con transporte propio).
select pg_temp.sembrar_salida('jefe.sistemas@upc.test', 'registrada', 'Ingeniería de Sistemas',
  'Redes de Computadores', array['Diana Carolina Ospino'], array['Santa Marta'],
  'Parque Tecnológico de Santa Marta', 30,
  'Visitar un centro de datos y conocer infraestructura de redes regional.',
  '[["2026-11-05 07:00-05","2026-11-08 18:00-05"]]'::jsonb, true, 'ninguno', '{}'::text[],
  array['bus_institucional'], array[null]::text[], null, '2026-10-20 09:30-05');

-- S5-S6: Sociología y Derecho el mismo día (cruce intra facultad + competencia).
select pg_temp.sembrar_salida('jefe.sociologia@upc.test', 'registrada', 'Sociología',
  'Metodología de la Investigación Social', array['Jorge Herrera Díaz'], array['Aguachica'],
  'Alcaldía de Aguachica', 30,
  'Aplicar instrumentos de recolección de información con la comunidad.',
  '[["2026-11-12 07:00-05","2026-11-12 17:00-05"]]'::jsonb, true, 'propio', '{}'::text[],
  array['bus_institucional', 'horario_clase'], array[null, null]::text[], null, '2026-10-21 08:00-05');

select pg_temp.sembrar_salida('jefe.derecho@upc.test', 'registrada', 'Derecho',
  'Derecho Constitucional', array['Luis Fernando Peña'], array['La Paz'],
  'Juzgado Promiscuo Municipal de La Paz', 20,
  'Acompañar una jornada de justicia móvil.',
  '[["2026-11-12 08:00-05","2026-11-12 16:00-05"]]'::jsonb, true, 'propio', '{}'::text[],
  array['bus_institucional'], array[null]::text[], null, '2026-10-21 11:20-05');

-- S7: 76 estudiantes + 2 docentes = 78 personas -> necesita 2 vehículos.
select pg_temp.sembrar_salida('jefe.turismo@upc.test', 'registrada', 'Administración de Empresas Turísticas y Hoteleras',
  'Operación Turística', array['Carlos Mendoza Pérez', 'Ana Lucía Gómez Rojas'], array['Santa Marta'],
  'Hotel de la zona turística de Santa Marta', 76,
  'Recorrido técnico por la operación hotelera y de agencias.',
  '[["2026-11-19 06:00-05","2026-11-19 20:00-05"]]'::jsonb, true, 'propio', '{}'::text[],
  array['poliza', 'bus_institucional', 'costo_estudiante'], array[null, null, null]::text[], null, '2026-10-22 16:00-05');

-- S8: 108 estudiantes + 3 docentes = 111 personas -> EXCEDE la capacidad útil de la flota (107).
select pg_temp.sembrar_salida('jefe.derecho@upc.test', 'registrada', 'Derecho',
  'Derechos Humanos', array['Luis Fernando Peña', 'Pedro Pablo Cuello', 'Yolanda Castro Ariza'], array['Santa Marta'],
  'Congreso Nacional de Derecho', 108,
  'Asistir al congreso nacional con todos los grupos de la asignatura.',
  '[["2026-11-20 05:00-05","2026-11-20 21:00-05"]]'::jsonb, true, 'ninguno', '{}'::text[],
  array['bus_institucional'], array[null]::text[], null, '2026-10-23 09:00-05');

-- S9: destino fuera de la región Caribe (Medellín) -> conductor adicional.
select pg_temp.sembrar_salida('jefe.sistemas@upc.test', 'registrada', 'Ingeniería de Sistemas',
  'Ingeniería de Software', array['Ricardo Daza Maestre'], array['Medellín'],
  'Ruta N – Medellín', 35,
  'Visitar empresas de desarrollo de software y centros de innovación.',
  '[["2026-11-25 05:00-05","2026-11-29 20:00-05"]]'::jsonb, true, 'propio', '{}'::text[],
  array['poliza', 'bus_institucional', 'viaticos_docentes'], array[null, null, '1']::text[], null, '2026-10-26 15:30-05');

-- S10: salida local de 4 horas sin bus.
select pg_temp.sembrar_salida('jefe.turismo@upc.test', 'aprobada', 'Administración de Empresas Turísticas y Hoteleras',
  'Servicio al Cliente', array['Ana Lucía Gómez Rojas'], array['Valledupar'],
  'Hotel de la ciudad de Valledupar', 22,
  'Observar el servicio de recepción y alimentos y bebidas.',
  '[["2026-11-10 08:00-05","2026-11-10 12:00-05"]]'::jsonb, false, 'ninguno', '{}'::text[],
  array['sin_bus', 'horario_clase'], array[null, null]::text[], null, '2026-10-12 08:30-05');

-- S11: salida recurrente con 3 fechas (1 sesión por mes), aprobada con Bus 1.
select pg_temp.sembrar_salida('jefe.sociologia@upc.test', 'aprobada', 'Sociología',
  'Sociología Rural', array['Marta Cecilia Ruiz'], array['Pueblo Bello'],
  'Comunidad rural de Pueblo Bello', 28,
  'Trabajo de campo mensual con comunidades rurales.',
  '[["2026-09-26 07:00-05","2026-09-26 17:00-05"],["2026-10-24 07:00-05","2026-10-24 17:00-05"],["2026-11-21 07:00-05","2026-11-21 17:00-05"]]'::jsonb,
  true, 'propio', array['Bus 1'], array['poliza', 'bus_institucional'], array[null, null]::text[], null, '2026-08-20 09:00-05');

-- S12: aprobada con Bus 2, fuera de la región Caribe (conductor adicional), con inscripción y viáticos.
select pg_temp.sembrar_salida('jefe.sistemas@upc.test', 'aprobada', 'Ingeniería de Sistemas',
  'Seguridad Informática', array['Diana Carolina Ospino'], array['Bucaramanga'],
  'Congreso de Ciberseguridad', 30,
  'Participar en el congreso nacional de ciberseguridad.',
  '[["2026-10-14 05:00-05","2026-10-17 20:00-05"]]'::jsonb, true, 'propio', array['Bus 2'],
  array['poliza', 'bus_institucional', 'viaticos_docentes', 'inscripcion'], array[null, null, '1', '85000']::text[],
  null, '2026-09-15 10:00-05');

-- S13: rechazada.
select pg_temp.sembrar_salida('jefe.turismo@upc.test', 'rechazada', 'Administración de Empresas Turísticas y Hoteleras',
  'Servicios Hoteleros', array['Carlos Mendoza Pérez'], array['Santa Marta'],
  'Hotel de Santa Marta', 45,
  'Conocer la gestión de alojamiento de un hotel de gran formato.',
  '[["2026-11-27 07:00-05","2026-11-28 18:00-05"]]'::jsonb, true, 'ninguno', '{}'::text[],
  array['bus_institucional'], array[null]::text[], 'Las fechas coinciden con las evaluaciones parciales del programa.', '2026-10-27 08:00-05');

-- S14: devuelta para corrección (Ocaña: fuera de la región Caribe).
select pg_temp.sembrar_salida('jefe.sociologia@upc.test', 'devuelta', 'Sociología',
  'Sociología de la Salud', array['Marta Cecilia Ruiz'], array['Ocaña'],
  'Por definir', 32,
  'Por definir.',
  '[["2026-12-02 06:00-05","2026-12-04 19:00-05"]]'::jsonb, true, 'propio', '{}'::text[],
  array['bus_institucional'], array[null]::text[], 'Falta precisar el lugar de práctica y el objetivo.', '2026-10-28 13:00-05');

-- S15: cancelada.
select pg_temp.sembrar_salida('jefe.derecho@upc.test', 'cancelada', 'Derecho',
  'Derecho Penal', array['Pedro Pablo Cuello'], array['Valledupar'],
  'Sala de audiencias de Valledupar', 18,
  'Asistir a una audiencia pública.',
  '[["2026-11-09 08:00-05","2026-11-09 12:00-05"]]'::jsonb, false, 'ninguno', '{}'::text[],
  array['sin_bus'], array[null]::text[], null, '2026-10-29 09:45-05');

-- ---- Tutorías (nunca usan vehículos institucionales) ------------------------------------------------------------------------------

select pg_temp.sembrar_tutoria('jefe.turismo@upc.test', 'aprobada', 'Administración de Empresas Turísticas y Hoteleras',
  'Práctica Profesional I', 'Hernán Pimienta', array['Tuluá', 'Zarzal', 'Palmira', 'Buga'],
  'Hoteles y operadores turísticos de la región', array['Laura Pérez', 'Andrés Mejía', 'Camila Ríos'],
  '2026-11-09 07:00-05', '2026-11-11 18:00-05', 2.5, 'terrestre',
  array['t_seguimiento', 't_terrestre_viaticos'], null, '2026-10-08 09:00-05');

select pg_temp.sembrar_tutoria('jefe.sistemas@upc.test', 'registrada', 'Ingeniería de Sistemas',
  'Práctica Profesional I', 'Liliana Orozco', array['Bogotá'],
  'Empresa de desarrollo de software', array['Sofía Gutiérrez', 'Mateo Arias'],
  '2026-11-16 07:00-05', '2026-11-18 18:00-05', 3, 'aereo',
  array['t_seguimiento', 't_tiquetes_aereos_viaticos'], null, '2026-10-24 10:00-05');

select pg_temp.sembrar_tutoria('jefe.sociologia@upc.test', 'aprobada', 'Sociología',
  'Práctica Profesional', 'Sandra Milena Vence', array['Medellín'],
  'Organización social de Medellín', array['Valentina Ortiz'],
  '2026-11-23 07:00-05', '2026-11-25 18:00-05', 3, 'aereo',
  array['t_tiquetes_aereos_viaticos'], null, '2026-10-09 11:30-05');

select pg_temp.sembrar_tutoria('jefe.derecho@upc.test', 'devuelta', 'Derecho',
  'Consultorio Jurídico', 'Pedro Pablo Cuello', array['Barranquilla'],
  'Consultorio jurídico aliado', array['Estudiante por identificar'],
  '2026-11-30 07:00-05', '2026-12-01 18:00-05', 2, 'terrestre',
  array['t_seguimiento'], 'Indique los nombres completos de los estudiantes supervisados.', '2026-10-25 08:00-05');

-- T5: el docente Diana Carolina Ospino ya tiene la salida S4 (5 al 8 nov): provoca la alerta informativa de cruce de docente.
select pg_temp.sembrar_tutoria('jefe.sistemas@upc.test', 'registrada', 'Ingeniería de Sistemas',
  'Práctica Profesional I', 'Diana Carolina Ospino', array['Ocaña'],
  'Empresa de tecnología de Ocaña', array['Daniela Torres'],
  '2026-11-06 07:00-05', '2026-11-07 18:00-05', 2, 'terrestre',
  array['t_seguimiento', 't_terrestre_viaticos'], null, '2026-10-30 08:30-05');

-- ---- Reserva de Servicios Generales: Juegos a Cali (60 deportistas), aprobada automáticamente ------------------------------------------
do $$
declare v_sg uuid; v_res uuid; v_veh uuid; v_nombre text;
begin
  select id into v_sg from perfil where correo = 'serviciosgenerales@upc.test';
  insert into reserva_sg (creado_por, motivo, descripcion, ciudad_id, num_personas, fecha_hora_salida, fecha_hora_regreso, estado)
  values (v_sg, 'Juegos', 'Juegos deportivos universitarios – 60 deportistas a Cali',
          (select id from ciudad where nombre = 'Cali'), 60,
          '2026-11-14 06:00-05', '2026-11-17 20:00-05', 'aprobada')
  returning id into v_res;
  foreach v_nombre in array array['Bus 1', 'Bus 2'] loop
    select id into v_veh from vehiculo where nombre = v_nombre;
    insert into asignacion_vehiculo (vehiculo_id, reserva_sg_id, ocupado_desde, ocupado_hasta)
    values (v_veh, v_res, '2026-11-14 06:00-05', fn_sumar_horas_laborales('2026-11-17 20:00-05', 4));
  end loop;

  -- Bloqueo de mantenimiento de la buseta.
  insert into bloqueo_vehiculo (vehiculo_id, desde, hasta, motivo, creado_por)
  values ((select id from vehiculo where nombre = 'Buseta'),
          '2026-11-30 07:00-05', '2026-12-01 18:00-05', 'Mantenimiento preventivo', v_sg);
end $$;

-- La siembra no debe llenar la auditoría con ruido de datos iniciales.
delete from auditoria;
