-- =====================================================================
-- Esquema MySQL 8 (equivalente al de Supabase/PostgreSQL). Pendiente #44.
-- Ejecutar:  mysql -u USUARIO -p BASE < mysql/schema.sql
-- Diferencias con PostgreSQL (la API las oculta):
--   * `perfil` se llama `usuarios` (con password_hash); es la única excepción de nombres.
--   * UUID en CHAR(36) con DEFAULT (UUID()); fechas DATETIME(3) en UTC (la app convierte a America/Bogota).
--   * Sin ENUM nativos: VARCHAR + CHECK (requiere MySQL >= 8.0.16).
--   * Sin EXCLUDE USING gist: la no-superposición de `asignacion_vehiculo` la garantiza
--     AprobacionService con SELECT ... FOR UPDATE sobre las filas de `vehiculo` (ver docs/despliegue.md).
--   * Sin unaccent: la app guarda `nombre_normalizado` (minúsculas, sin tildes) y es UNIQUE.
--   * Índice único parcial (un solo periodo activo) con columna generada.
-- =====================================================================
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE periodo_academico (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre VARCHAR(10) NOT NULL UNIQUE,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 0,
  activo_unico TINYINT(1) GENERATED ALWAYS AS (IF(activo = 1, 1, NULL)) STORED,
  UNIQUE KEY uq_periodo_activo (activo_unico),
  CONSTRAINT ck_periodo_fechas CHECK (fecha_fin > fecha_inicio)
) ENGINE=InnoDB;

CREATE TABLE facultad (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL UNIQUE,
  sigla VARCHAR(20),
  activo TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE programa (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  facultad_id CHAR(36) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  nivel VARCHAR(20) NOT NULL DEFAULT 'pregrado',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT ck_programa_nivel CHECK (nivel IN ('pregrado','especializacion','maestria')),
  CONSTRAINT uq_programa UNIQUE (facultad_id, nombre),
  CONSTRAINT fk_programa_facultad FOREIGN KEY (facultad_id) REFERENCES facultad(id)
) ENGINE=InnoDB;

CREATE TABLE asignatura (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  programa_id CHAR(36) NOT NULL,
  codigo VARCHAR(30),
  nombre VARCHAR(200) NOT NULL,
  nombre_normalizado VARCHAR(200) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT uq_asignatura_nombre UNIQUE (programa_id, nombre_normalizado),
  CONSTRAINT fk_asignatura_programa FOREIGN KEY (programa_id) REFERENCES programa(id)
) ENGINE=InnoDB;

CREATE TABLE docente (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre_completo VARCHAR(200) NOT NULL,
  primer_nombre VARCHAR(60),
  segundo_nombre VARCHAR(60),
  primer_apellido VARCHAR(60),
  segundo_apellido VARCHAR(60),
  nombre_normalizado VARCHAR(200) NOT NULL UNIQUE,
  identificacion VARCHAR(30),
  correo VARCHAR(150),
  programa_id CHAR(36),
  activo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_docente_programa FOREIGN KEY (programa_id) REFERENCES programa(id)
) ENGINE=InnoDB;

CREATE TABLE docente_programa (
  docente_id CHAR(36) NOT NULL,
  programa_id CHAR(36) NOT NULL,
  PRIMARY KEY (docente_id, programa_id),
  CONSTRAINT fk_dp_docente FOREIGN KEY (docente_id) REFERENCES docente(id) ON DELETE CASCADE,
  CONSTRAINT fk_dp_programa FOREIGN KEY (programa_id) REFERENCES programa(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE departamento (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL UNIQUE,
  region_caribe TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE ciudad (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  departamento_id CHAR(36) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  CONSTRAINT uq_ciudad UNIQUE (departamento_id, nombre),
  CONSTRAINT fk_ciudad_departamento FOREIGN KEY (departamento_id) REFERENCES departamento(id)
) ENGINE=InnoDB;

CREATE TABLE observacion_predefinida (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  clave VARCHAR(50) NOT NULL UNIQUE,
  aplica_a VARCHAR(10) NOT NULL,
  texto TEXT NOT NULL,
  requiere_valor TINYINT(1) NOT NULL DEFAULT 0,
  tipo_valor VARCHAR(10),
  orden INT NOT NULL DEFAULT 0,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT ck_obs_aplica CHECK (aplica_a IN ('salida','tutoria')),
  CONSTRAINT ck_obs_tipo_valor CHECK (tipo_valor IS NULL OR tipo_valor IN ('entero','moneda')),
  CONSTRAINT ck_obs_valor CHECK (requiere_valor = (tipo_valor IS NOT NULL))
) ENGINE=InnoDB;

CREATE TABLE parametro (
  clave VARCHAR(100) NOT NULL PRIMARY KEY,
  valor TEXT NOT NULL,
  descripcion TEXT
) ENGINE=InnoDB;

CREATE TABLE horario_laboral (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  dia_semana SMALLINT NOT NULL,          -- 1 = lunes ... 7 = domingo (ISO)
  hora_inicio TIME NOT NULL,
  hora_fin TIME NOT NULL,
  CONSTRAINT ck_horario_dia CHECK (dia_semana BETWEEN 1 AND 7),
  CONSTRAINT ck_horario_horas CHECK (hora_fin > hora_inicio),
  KEY ix_horario_dia (dia_semana, hora_inicio)
) ENGINE=InnoDB;

CREATE TABLE festivo (
  fecha DATE NOT NULL PRIMARY KEY,
  descripcion VARCHAR(150) NOT NULL
) ENGINE=InnoDB;

-- Usuarios (en Supabase: `perfil`, ligada a auth.users).
CREATE TABLE usuarios (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre VARCHAR(150) NOT NULL,
  correo VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  rol VARCHAR(30) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  preferencias JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_usuarios_rol CHECK (rol IN ('jefe_departamento','vicerrectoria','servicios_generales','admin'))
) ENGINE=InnoDB;

CREATE TABLE usuario_programa (
  usuario_id CHAR(36) NOT NULL,
  programa_id CHAR(36) NOT NULL,
  PRIMARY KEY (usuario_id, programa_id),
  CONSTRAINT fk_up_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_up_programa FOREIGN KEY (programa_id) REFERENCES programa(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Sanctum
CREATE TABLE personal_access_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tokenable_type VARCHAR(255) NOT NULL,
  tokenable_id CHAR(36) NOT NULL,
  name VARCHAR(255) NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  abilities TEXT,
  last_used_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  created_at TIMESTAMP NULL,
  updated_at TIMESTAMP NULL,
  KEY ix_pat_tokenable (tokenable_type, tokenable_id)
) ENGINE=InnoDB;

-- Recuperación de contraseña (Laravel Password broker)
CREATE TABLE password_reset_tokens (
  email VARCHAR(150) NOT NULL PRIMARY KEY,
  token VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE vehiculo (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  nombre VARCHAR(60) NOT NULL UNIQUE,
  placa VARCHAR(15) NOT NULL UNIQUE,
  tipo VARCHAR(10) NOT NULL,
  capacidad_total INT NOT NULL,
  capacidad_util INT NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT ck_vehiculo_tipo CHECK (tipo IN ('bus','buseta')),
  CONSTRAINT ck_vehiculo_cap CHECK (capacidad_util > 0 AND capacidad_util <= capacidad_total)
) ENGINE=InnoDB;

CREATE TABLE contrato_transporte (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  proveedor VARCHAR(200) NOT NULL,
  numero VARCHAR(60) NOT NULL,
  objeto TEXT NOT NULL,
  valor DECIMAL(14,2) NOT NULL DEFAULT 0,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 0,
  CONSTRAINT ck_contrato_fechas CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT ck_contrato_valor CHECK (valor >= 0),
  KEY ix_contrato_vigencia (activo, fecha_inicio, fecha_fin)
) ENGINE=InnoDB;

CREATE TABLE salida (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  periodo_id CHAR(36) NOT NULL,
  creado_por CHAR(36) NOT NULL,
  objetivo TEXT NOT NULL,
  lugar VARCHAR(250) NOT NULL,
  lugar_detalle JSON NULL,
  num_estudiantes INT NOT NULL,
  num_docentes INT NOT NULL DEFAULT 0,
  requiere_transporte_institucional TINYINT(1) NOT NULL DEFAULT 0,
  tipo_transporte VARCHAR(10) NOT NULL DEFAULT 'ninguno',
  contrato_id CHAR(36),
  requiere_conductor_adicional TINYINT(1) NOT NULL DEFAULT 0,
  requiere_poliza TINYINT(1) NOT NULL DEFAULT 0,
  num_docentes_viaticos INT,
  inscripcion_por_estudiante DECIMAL(12,2),
  observacion_libre TEXT,
  estado VARCHAR(12) NOT NULL DEFAULT 'registrada',
  revisado_por CHAR(36),
  fecha_revision DATETIME(3),
  comentario_revision TEXT,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_salida_estudiantes CHECK (num_estudiantes > 0),
  CONSTRAINT ck_salida_estado CHECK (estado IN ('registrada','aprobada','rechazada','devuelta','cancelada')),
  CONSTRAINT ck_salida_tipo CHECK (tipo_transporte IN ('propio','externo','ninguno')),
  CONSTRAINT ck_salida_tipo_requiere CHECK (requiere_transporte_institucional = 1 OR tipo_transporte = 'ninguno'),
  CONSTRAINT ck_salida_externo_contrato CHECK (tipo_transporte <> 'externo' OR contrato_id IS NOT NULL),
  CONSTRAINT ck_salida_viaticos CHECK (num_docentes_viaticos IS NULL OR num_docentes_viaticos >= 0),
  CONSTRAINT ck_salida_inscripcion CHECK (inscripcion_por_estudiante IS NULL OR inscripcion_por_estudiante >= 0),
  CONSTRAINT fk_salida_periodo FOREIGN KEY (periodo_id) REFERENCES periodo_academico(id),
  CONSTRAINT fk_salida_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id),
  CONSTRAINT fk_salida_contrato FOREIGN KEY (contrato_id) REFERENCES contrato_transporte(id),
  CONSTRAINT fk_salida_revisor FOREIGN KEY (revisado_por) REFERENCES usuarios(id),
  KEY ix_salida_estado (estado), KEY ix_salida_periodo (periodo_id), KEY ix_salida_creador (creado_por), KEY ix_salida_creada (created_at)
) ENGINE=InnoDB;

CREATE TABLE salida_programa (
  salida_id CHAR(36) NOT NULL, programa_id CHAR(36) NOT NULL,
  PRIMARY KEY (salida_id, programa_id), KEY ix_salida_programa_programa (programa_id),
  CONSTRAINT fk_sp_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_programa FOREIGN KEY (programa_id) REFERENCES programa(id)
) ENGINE=InnoDB;

CREATE TABLE salida_asignatura (
  salida_id CHAR(36) NOT NULL, asignatura_id CHAR(36) NOT NULL,
  PRIMARY KEY (salida_id, asignatura_id),
  CONSTRAINT fk_sa_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_sa_asignatura FOREIGN KEY (asignatura_id) REFERENCES asignatura(id)
) ENGINE=InnoDB;

CREATE TABLE salida_docente (
  salida_id CHAR(36) NOT NULL, docente_id CHAR(36) NOT NULL,
  PRIMARY KEY (salida_id, docente_id), KEY ix_salida_docente_docente (docente_id),
  CONSTRAINT fk_sd_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_sd_docente FOREIGN KEY (docente_id) REFERENCES docente(id)
) ENGINE=InnoDB;

CREATE TABLE salida_ciudad (
  salida_id CHAR(36) NOT NULL, ciudad_id CHAR(36) NOT NULL,
  PRIMARY KEY (salida_id, ciudad_id),
  CONSTRAINT fk_sc_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_sc_ciudad FOREIGN KEY (ciudad_id) REFERENCES ciudad(id)
) ENGINE=InnoDB;

CREATE TABLE salida_fecha (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  salida_id CHAR(36) NOT NULL,
  fecha_hora_salida DATETIME(3) NOT NULL,
  fecha_hora_regreso DATETIME(3) NOT NULL,
  CONSTRAINT ck_salida_fecha CHECK (fecha_hora_regreso > fecha_hora_salida),
  CONSTRAINT fk_sf_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  KEY ix_salida_fecha_salida (salida_id), KEY ix_salida_fecha_rango (fecha_hora_salida, fecha_hora_regreso)
) ENGINE=InnoDB;

CREATE TABLE salida_observacion (
  salida_id CHAR(36) NOT NULL, observacion_id CHAR(36) NOT NULL, valor VARCHAR(50),
  PRIMARY KEY (salida_id, observacion_id),
  CONSTRAINT fk_so_salida FOREIGN KEY (salida_id) REFERENCES salida(id) ON DELETE CASCADE,
  CONSTRAINT fk_so_obs FOREIGN KEY (observacion_id) REFERENCES observacion_predefinida(id)
) ENGINE=InnoDB;

CREATE TRIGGER trg_salida_docente_ai AFTER INSERT ON salida_docente FOR EACH ROW
  UPDATE salida SET num_docentes = (SELECT COUNT(*) FROM salida_docente WHERE salida_id = NEW.salida_id) WHERE id = NEW.salida_id;
CREATE TRIGGER trg_salida_docente_ad AFTER DELETE ON salida_docente FOR EACH ROW
  UPDATE salida SET num_docentes = (SELECT COUNT(*) FROM salida_docente WHERE salida_id = OLD.salida_id) WHERE id = OLD.salida_id;

CREATE TABLE tutoria (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  periodo_id CHAR(36) NOT NULL,
  creado_por CHAR(36) NOT NULL,
  programa_id CHAR(36) NOT NULL,
  asignatura_id CHAR(36) NOT NULL,
  docente_id CHAR(36) NOT NULL,
  lugar VARCHAR(250) NOT NULL,
  medio_transporte VARCHAR(10) NOT NULL,
  fecha_salida DATETIME(3) NOT NULL,
  fecha_regreso DATETIME(3) NOT NULL,
  duracion_dias DECIMAL(4,1) NOT NULL,
  observacion_libre TEXT,
  estado VARCHAR(12) NOT NULL DEFAULT 'registrada',
  revisado_por CHAR(36),
  fecha_revision DATETIME(3),
  comentario_revision TEXT,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_tutoria_medio CHECK (medio_transporte IN ('aereo','terrestre')),
  CONSTRAINT ck_tutoria_estado CHECK (estado IN ('registrada','aprobada','rechazada','devuelta','cancelada')),
  CONSTRAINT ck_tutoria_fechas CHECK (fecha_regreso >= fecha_salida),
  CONSTRAINT ck_tutoria_duracion CHECK (duracion_dias > 0 AND (duracion_dias * 2) = TRUNCATE(duracion_dias * 2, 0)),
  CONSTRAINT fk_tut_periodo FOREIGN KEY (periodo_id) REFERENCES periodo_academico(id),
  CONSTRAINT fk_tut_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id),
  CONSTRAINT fk_tut_programa FOREIGN KEY (programa_id) REFERENCES programa(id),
  CONSTRAINT fk_tut_asignatura FOREIGN KEY (asignatura_id) REFERENCES asignatura(id),
  CONSTRAINT fk_tut_docente FOREIGN KEY (docente_id) REFERENCES docente(id),
  CONSTRAINT fk_tut_revisor FOREIGN KEY (revisado_por) REFERENCES usuarios(id),
  KEY ix_tutoria_estado (estado), KEY ix_tutoria_periodo (periodo_id), KEY ix_tutoria_programa (programa_id), KEY ix_tutoria_docente (docente_id)
) ENGINE=InnoDB;

CREATE TABLE tutoria_ciudad (
  tutoria_id CHAR(36) NOT NULL, ciudad_id CHAR(36) NOT NULL,
  PRIMARY KEY (tutoria_id, ciudad_id),
  CONSTRAINT fk_tc_tutoria FOREIGN KEY (tutoria_id) REFERENCES tutoria(id) ON DELETE CASCADE,
  CONSTRAINT fk_tc_ciudad FOREIGN KEY (ciudad_id) REFERENCES ciudad(id)
) ENGINE=InnoDB;

CREATE TABLE tutoria_estudiante (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  tutoria_id CHAR(36) NOT NULL,
  nombre VARCHAR(200) NOT NULL,
  identificacion VARCHAR(30),
  CONSTRAINT fk_te_tutoria FOREIGN KEY (tutoria_id) REFERENCES tutoria(id) ON DELETE CASCADE,
  KEY ix_tutoria_estudiante_tutoria (tutoria_id)
) ENGINE=InnoDB;

CREATE TABLE tutoria_observacion (
  tutoria_id CHAR(36) NOT NULL, observacion_id CHAR(36) NOT NULL, valor VARCHAR(50),
  PRIMARY KEY (tutoria_id, observacion_id),
  CONSTRAINT fk_to_tutoria FOREIGN KEY (tutoria_id) REFERENCES tutoria(id) ON DELETE CASCADE,
  CONSTRAINT fk_to_obs FOREIGN KEY (observacion_id) REFERENCES observacion_predefinida(id)
) ENGINE=InnoDB;

CREATE TABLE reserva_sg (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  creado_por CHAR(36) NOT NULL,
  motivo VARCHAR(200) NOT NULL,
  descripcion TEXT,
  ciudad_id CHAR(36),
  num_personas INT NOT NULL,
  fecha_hora_salida DATETIME(3) NOT NULL,
  fecha_hora_regreso DATETIME(3) NOT NULL,
  estado VARCHAR(12) NOT NULL DEFAULT 'aprobada',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_reserva_personas CHECK (num_personas > 0),
  CONSTRAINT ck_reserva_fechas CHECK (fecha_hora_regreso > fecha_hora_salida),
  CONSTRAINT ck_reserva_estado CHECK (estado IN ('registrada','aprobada','rechazada','cancelada')),
  CONSTRAINT fk_rsg_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id),
  CONSTRAINT fk_rsg_ciudad FOREIGN KEY (ciudad_id) REFERENCES ciudad(id),
  KEY ix_reserva_estado (estado), KEY ix_reserva_rango (fecha_hora_salida, fecha_hora_regreso)
) ENGINE=InnoDB;

CREATE TABLE asignacion_vehiculo (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  vehiculo_id CHAR(36) NOT NULL,
  salida_fecha_id CHAR(36),
  reserva_sg_id CHAR(36),
  ocupado_desde DATETIME(3) NOT NULL,
  ocupado_hasta DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_asignacion_origen CHECK ((salida_fecha_id IS NULL) <> (reserva_sg_id IS NULL)),
  CONSTRAINT ck_asignacion_rango CHECK (ocupado_hasta > ocupado_desde),
  CONSTRAINT fk_av_vehiculo FOREIGN KEY (vehiculo_id) REFERENCES vehiculo(id),
  CONSTRAINT fk_av_salida_fecha FOREIGN KEY (salida_fecha_id) REFERENCES salida_fecha(id) ON DELETE CASCADE,
  CONSTRAINT fk_av_reserva FOREIGN KEY (reserva_sg_id) REFERENCES reserva_sg(id) ON DELETE CASCADE,
  KEY ix_asignacion_vehiculo_rango (vehiculo_id, ocupado_desde, ocupado_hasta)
) ENGINE=InnoDB;

CREATE TABLE bloqueo_vehiculo (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  vehiculo_id CHAR(36) NOT NULL,
  desde DATETIME(3) NOT NULL,
  hasta DATETIME(3) NOT NULL,
  motivo VARCHAR(250) NOT NULL,
  creado_por CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT ck_bloqueo_rango CHECK (hasta > desde),
  CONSTRAINT fk_bv_vehiculo FOREIGN KEY (vehiculo_id) REFERENCES vehiculo(id),
  CONSTRAINT fk_bv_creador FOREIGN KEY (creado_por) REFERENCES usuarios(id),
  KEY ix_bloqueo_vehiculo_rango (vehiculo_id, desde, hasta)
) ENGINE=InnoDB;

CREATE TABLE notificacion (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  usuario_id CHAR(36) NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  mensaje TEXT NOT NULL,
  tipo VARCHAR(30) NOT NULL,
  referencia_tipo VARCHAR(30),
  referencia_id CHAR(36),
  leida TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_not_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  KEY ix_notificacion_usuario (usuario_id, leida, created_at)
) ENGINE=InnoDB;

CREATE TABLE auditoria (
  id CHAR(36) NOT NULL DEFAULT (UUID()) PRIMARY KEY,
  usuario_id CHAR(36),
  accion VARCHAR(10) NOT NULL,
  tabla VARCHAR(60) NOT NULL,
  registro_id CHAR(36),
  detalle JSON,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_auditoria_tabla (tabla, created_at), KEY ix_auditoria_usuario (usuario_id, created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
