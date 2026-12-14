# Modelo de datos

Convenciones (portables PostgreSQL ↔ MySQL):

- IDs UUID (`uuid` en PG, `CHAR(36)` en MySQL).
- Sin ENUM nativos: `VARCHAR` + `CHECK`.
- Fechas en UTC (`timestamptz` / `DATETIME` UTC); se muestran en America/Bogota.
- Sin arrays ni JSONB, salvo `auditoria.detalle`.
- Nombres de tablas y columnas idénticos en ambos motores (`snake_case`, sin tildes).

## 1. Diagrama ER

```mermaid
erDiagram
    periodo_academico ||--o{ salida : tiene
    periodo_academico ||--o{ tutoria : tiene
    facultad ||--o{ programa : contiene
    programa ||--o{ asignatura : tiene
    programa ||--o{ docente : "adscribe (opcional)"
    departamento ||--o{ ciudad : contiene
    perfil ||--o{ usuario_programa : gestiona
    programa ||--o{ usuario_programa : "es gestionado"
    perfil ||--o{ salida : crea
    perfil ||--o{ tutoria : crea

    salida ||--o{ salida_programa : ""
    programa ||--o{ salida_programa : ""
    salida ||--o{ salida_asignatura : ""
    asignatura ||--o{ salida_asignatura : ""
    salida ||--o{ salida_docente : ""
    docente ||--o{ salida_docente : ""
    salida ||--o{ salida_ciudad : ""
    ciudad ||--o{ salida_ciudad : ""
    salida ||--|{ salida_fecha : "1..n fechas"
    salida ||--o{ salida_observacion : ""
    observacion_predefinida ||--o{ salida_observacion : ""
    contrato_transporte ||--o{ salida : "cubre (externo)"

    tutoria }o--|| programa : ""
    tutoria }o--|| asignatura : ""
    tutoria }o--|| docente : ""
    tutoria ||--o{ tutoria_ciudad : ""
    ciudad ||--o{ tutoria_ciudad : ""
    tutoria ||--|{ tutoria_estudiante : ""
    tutoria ||--o{ tutoria_observacion : ""
    observacion_predefinida ||--o{ tutoria_observacion : ""

    vehiculo ||--o{ asignacion_vehiculo : ocupa
    vehiculo ||--o{ bloqueo_vehiculo : "se bloquea"
    salida_fecha ||--o{ asignacion_vehiculo : "origen salida"
    reserva_sg ||--o{ asignacion_vehiculo : "origen SG"
    ciudad ||--o{ reserva_sg : destino

    perfil ||--o{ notificacion : recibe
    perfil ||--o{ auditoria : genera

    periodo_academico { uuid id PK
        string nombre
        date fecha_inicio
        date fecha_fin
        bool activo }
    facultad { uuid id PK
        string nombre
        string sigla
        bool activo }
    programa { uuid id PK
        uuid facultad_id FK
        string nombre
        string nivel
        bool activo }
    salida { uuid id PK
        uuid periodo_id FK
        uuid creado_por FK
        text objetivo
        string lugar
        int num_estudiantes
        bool requiere_transporte_institucional
        string tipo_transporte
        uuid contrato_id FK
        bool requiere_conductor_adicional
        string estado }
    salida_fecha { uuid id PK
        uuid salida_id FK
        datetime fecha_hora_salida
        datetime fecha_hora_regreso }
    vehiculo { uuid id PK
        string nombre
        string placa
        string tipo
        int capacidad_total
        int capacidad_util
        bool activo }
    asignacion_vehiculo { uuid id PK
        uuid vehiculo_id FK
        uuid salida_fecha_id FK
        uuid reserva_sg_id FK
        datetime ocupado_desde
        datetime ocupado_hasta }
    bloqueo_vehiculo { uuid id PK
        uuid vehiculo_id FK
        datetime desde
        datetime hasta
        string motivo }
    contrato_transporte { uuid id PK
        string proveedor
        string numero
        decimal valor
        date fecha_inicio
        date fecha_fin
        bool activo }
```

## 2. Diccionario de datos

### 2.1 Catálogos y configuración

| Tabla | Columnas | Notas |
|---|---|---|
| `periodo_academico` | id, nombre (ej. "2026-2"), fecha_inicio, fecha_fin, activo | Solo uno activo (índice único parcial en PG; validación en servicio en MySQL) |
| `facultad` | id, nombre, sigla null, activo | |
| `programa` | id, facultad_id, nombre, nivel, activo | `nivel` CHECK IN (`pregrado`,`especializacion`,`maestria`) |
| `asignatura` | id, programa_id, codigo null, nombre, activo | Único por (programa_id, nombre normalizado) |
| `docente` | id, nombre_completo, identificacion null, correo null, programa_id null, activo | Duplicados detectados sin tildes ni mayúsculas |
| `departamento` | id, nombre, region_caribe | Caribe = Atlántico, Bolívar, Cesar, Córdoba, La Guajira, Magdalena, Sucre, San Andrés |
| `ciudad` | id, departamento_id, nombre | |
| `observacion_predefinida` | id, **clave** (única), aplica_a, texto, requiere_valor, tipo_valor null, orden, activo | `aplica_a` IN (`salida`,`tutoria`); `tipo_valor` IN (`entero`,`moneda`); `clave` es estable (`poliza`, `bus_institucional`, `sin_bus`, `viaticos_docentes`, `inscripcion`, …) y el servidor deriva campos a partir de ella. El `texto` usa el marcador `{valor}` |
| `parametro` | clave PK, valor, descripcion | `horas_revision`=4, `permitir_registro_sin_cupo`=true, `reservas_sg_requieren_aprobacion`=false, `correo_notificaciones_vicerrectoria`, `correo_notificaciones_sg` |
| `horario_laboral` | id, dia_semana (1-7), hora_inicio, hora_fin | Varias franjas por día; hora local Bogotá |
| `festivo` | fecha PK, descripcion | Festivos de Colombia 2026-2027 precargados |

### 2.2 Usuarios

| Tabla | Columnas | Notas |
|---|---|---|
| `perfil` (Supabase) / `usuarios` (MySQL) | id, nombre, correo, rol, activo | En Supabase `id = auth.users.id`. `rol` IN (`jefe_departamento`,`vicerrectoria`,`servicios_generales`,`admin`) |
| `usuario_programa` | usuario_id, programa_id | PK compuesta |

> Nota de paridad: la tabla de usuarios difiere de nombre entre motores por la integración con Supabase Auth; el contrato de API la oculta. Registrado como decisión en la bitácora.

### 2.3 Salidas

| Tabla | Columnas | Notas |
|---|---|---|
| `salida` | id, periodo_id, creado_por, objetivo, lugar, num_estudiantes, num_docentes (derivado de `salida_docente`), requiere_transporte_institucional, tipo_transporte, contrato_id null, requiere_conductor_adicional, requiere_poliza, num_docentes_viaticos, inscripcion_por_estudiante, observacion_libre, estado, revisado_por null, fecha_revision null, comentario_revision null, created_at, updated_at | `tipo_transporte` IN (`propio`,`externo`,`ninguno`); `estado` IN (`registrada`,`aprobada`,`rechazada`,`devuelta`,`cancelada`); CHECK `num_estudiantes > 0` |
| `salida_programa`, `salida_asignatura`, `salida_docente`, `salida_ciudad` | tablas puente N:M | PK compuesta |
| `salida_fecha` | id, salida_id, fecha_hora_salida, fecha_hora_regreso | CHECK regreso > salida; ≥ 1 por salida |
| `salida_observacion` | salida_id, observacion_id, valor null | |

### 2.4 Tutorías

| Tabla | Columnas | Notas |
|---|---|---|
| `tutoria` | id, periodo_id, creado_por, programa_id, asignatura_id, docente_id, lugar, medio_transporte, fecha_salida, fecha_regreso, duracion_dias decimal(4,1), observacion_libre, estado, revisado_por, fecha_revision, comentario_revision, created_at, updated_at | `medio_transporte` IN (`aereo`,`terrestre`); no se relaciona con la flota |
| `tutoria_ciudad` | tutoria_id, ciudad_id | |
| `tutoria_estudiante` | id, tutoria_id, nombre, identificacion null | ≥ 1 por tutoría |
| `tutoria_observacion` | tutoria_id, observacion_id, valor null | |

### 2.5 Flota y transporte

| Tabla | Columnas | Notas |
|---|---|---|
| `vehiculo` | id, nombre, placa, tipo, capacidad_total, capacidad_util, activo | `tipo` IN (`bus`,`buseta`); CHECK capacidad_util ≤ capacidad_total. Seed: Bus 1 (42/40), Bus 2 (42/40), Buseta (29/27) |
| `reserva_sg` | id, creado_por, motivo, descripcion, ciudad_id, num_personas, fecha_hora_salida, fecha_hora_regreso, estado, created_at, updated_at | |
| `asignacion_vehiculo` | id, vehiculo_id, salida_fecha_id null, reserva_sg_id null, ocupado_desde, ocupado_hasta, created_at | CHECK exactamente un origen. `ocupado_hasta` = regreso + `horas_revision` laborales. PG: EXCLUDE USING gist (vehiculo_id WITH =, tstzrange(ocupado_desde, ocupado_hasta) WITH &&). MySQL: transacción con `SELECT … FOR UPDATE` |
| `bloqueo_vehiculo` | id, vehiculo_id, desde, hasta, motivo, creado_por | Verificado dentro de la función/servicio de aprobación |
| `contrato_transporte` | id, proveedor, numero, objeto, valor, fecha_inicio, fecha_fin, activo | |

### 2.6 Soporte

| Tabla | Columnas |
|---|---|
| `notificacion` | id, usuario_id, titulo, mensaje, tipo, referencia_tipo, referencia_id, leida, created_at |
| `auditoria` | id, usuario_id, accion, tabla, registro_id, detalle (JSON), created_at |

## 3. Índices

- `asignacion_vehiculo (vehiculo_id, ocupado_desde, ocupado_hasta)`
- `bloqueo_vehiculo (vehiculo_id, desde, hasta)`
- `salida (estado)`, `salida (periodo_id)`, `salida (creado_por)`
- `salida_fecha (salida_id)`, `salida_fecha (fecha_hora_salida, fecha_hora_regreso)`
- `salida_programa (programa_id)` y `programa (facultad_id)` para filtros por facultad
- `tutoria (estado)`, `tutoria (periodo_id)`, `tutoria (docente_id)`
- `notificacion (usuario_id, leida)`

## 4. Reglas de integridad a nivel de base de datos

- `salida_fecha.fecha_hora_regreso > fecha_hora_salida`
- `salida.num_estudiantes > 0`
- `vehiculo.capacidad_util <= vehiculo.capacidad_total`
- `asignacion_vehiculo`: exactamente uno entre `salida_fecha_id` y `reserva_sg_id`
- Sin solapamiento de ocupación por vehículo (exclusion constraint en PG; transacción con bloqueo en MySQL)

## 5. Lógica derivada (no es columna calculada en la BD)

- **Ocupación:** `ocupado_desde = fecha_hora_salida`; `ocupado_hasta = sumar_horas_laborales(fecha_hora_regreso, horas_revision)`.
- **Duración:** mismo día → horas; varios días → "N días – M noches".
- **Conductor adicional:** existe `salida_ciudad` con `departamento.region_caribe = false`.
- **Vista de ocupación** (sin datos sensibles): vehículo, rango y dependencia/origen.
