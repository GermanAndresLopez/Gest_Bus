-- Un docente puede pertenecer a varios programas. Solo para bases ya creadas.
CREATE TABLE docente_programa (
  docente_id CHAR(36) NOT NULL,
  programa_id CHAR(36) NOT NULL,
  PRIMARY KEY (docente_id, programa_id),
  CONSTRAINT fk_dp_docente FOREIGN KEY (docente_id) REFERENCES docente(id) ON DELETE CASCADE,
  CONSTRAINT fk_dp_programa FOREIGN KEY (programa_id) REFERENCES programa(id) ON DELETE CASCADE
) ENGINE=InnoDB;
INSERT IGNORE INTO docente_programa (docente_id, programa_id) SELECT id, programa_id FROM docente WHERE programa_id IS NOT NULL;
