# Contrato de la API REST (`/api/v1`)

Este contrato lo implementa **Laravel (producción)** y es la referencia de las interfaces del frontend (`frontend/src/data/contratos.ts`). La implementación Supabase cubre las mismas operaciones con tablas y funciones RPC, con los mismos nombres de campo.

## 1. Convenciones

- Formato JSON, UTF-8. Fechas y horas en **ISO 8601 UTC** (`2026-11-05T12:00:00Z`); el frontend las muestra en America/Bogota.
- IDs UUID. Nombres de campo en `snake_case` (el frontend los convierte a `camelCase` en la capa de datos).
- Autenticación: `Authorization: Bearer <token>` (Laravel Sanctum).
- Paginación: `?page=1&per_page=25` → `{ "data": [...], "meta": { "page", "per_page", "total" } }`.
- Errores: `{ "mensaje": "texto en español", "codigo": "CODIGO_MAQUINA", "errores": { "campo": ["detalle"] } }`.

| HTTP | Uso |
|---|---|
| 200/201/204 | Éxito |
| 401 | Sin sesión |
| 403 | Rol o programa sin permiso |
| 404 | No existe (o no visible para el rol) |
| 409 | Conflicto de negocio (por ejemplo `SIN_CUPO`) |
| 422 | Validación |

Códigos de negocio (los mismos que lanza Supabase como `CODIGO: mensaje`): `SIN_CUPO`, `ESTADO_INVALIDO`, `COMENTARIO_OBLIGATORIO`, `SIN_CONTRATO_ACTIVO`, `PROGRAMA_NO_PERMITIDO`, `FECHAS_INVALIDAS`, `VALIDACION`, `NO_AUTORIZADO`, `NO_ENCONTRADO`, `CAPACIDAD_INSUFICIENTE`, `VEHICULO_INVALIDO`, `TRANSPORTE_REQUERIDO`, `OBSERVACIONES_EXCLUYENTES`, `OBSERVACION_TRANSPORTE_INCONSISTENTE`, `BLOQUEO_CONFLICTO`, `SIN_PERIODO_ACTIVO`, `TIPO_INVALIDO`, `DUPLICADO`.
`EXCEDE_CAPACIDAD_FLOTA` y `SIN_VEHICULOS` son **códigos de alerta** (no de error): `fn_guardar_salida` los convierte en error `SIN_CUPO` si se eligió transporte propio.

## 2. Autenticación

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | `{correo, password}` → `{token, usuario}` |
| POST | `/auth/logout` | autenticado | Revoca el token |
| GET | `/auth/me` | autenticado | Usuario, rol y programas |
| POST | `/auth/recuperar` | público | `{correo}` envía enlace |
| POST | `/auth/restablecer` | público | `{token, correo, password}` |
| POST | `/auth/cambiar-password` | autenticado | `{actual, nueva}` |

## 3. Catálogos (lectura: todos los autenticados; escritura: `admin`)

Recursos: `periodos`, `facultades`, `programas`, `asignaturas`, `docentes`, `departamentos`, `ciudades`, `observaciones`, `festivos`, `horario-laboral`, `parametros`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/{recurso}` | Lista con filtros (`?facultad_id=`, `?programa_id=`, `?aplica_a=`, `?activo=`) |
| POST | `/{recurso}` | Crea (admin; `asignaturas` y `docentes` también `jefe_departamento`) |
| PUT | `/{recurso}/{id}` | Edita (admin) |
| DELETE | `/{recurso}/{id}` | Desactiva o elimina (admin) |
| GET | `/periodos/activo` | Periodo activo |
| PUT | `/parametros/{clave}` | `{valor}` (admin) |

Para `asignaturas` y `docentes`, `POST` devuelve `409 DUPLICADO` con el registro existente si el nombre coincide sin distinguir tildes ni mayúsculas.

## 4. Usuarios (admin)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/usuarios` | Lista |
| POST | `/usuarios` | `{nombre, correo, rol, password, programas: [uuid]}` |
| PUT | `/usuarios/{id}` | Edita nombre, rol, activo, programas |

## 5. Salidas

### Objeto `Salida`
```json
{
  "id": "uuid",
  "periodo_id": "uuid",
  "estado": "registrada",
  "programas": ["uuid"],
  "asignaturas": ["uuid"],
  "docentes": ["uuid"],
  "ciudades": ["uuid"],
  "lugar": "Hotel X",
  "num_estudiantes": 35,
  "num_docentes": 2,
  "objetivo": "…",
  "fechas": [{ "id": "uuid", "fecha_hora_salida": "…Z", "fecha_hora_regreso": "…Z" }],
  "requiere_transporte_institucional": true,
  "tipo_transporte": "propio",
  "contrato_id": null,
  "requiere_conductor_adicional": false,
  "requiere_poliza": true,
  "num_docentes_viaticos": 1,
  "inscripcion_por_estudiante": null,
  "observaciones": [{ "observacion_id": "uuid", "valor": null }],
  "observacion_libre": null,
  "asignaciones": [{ "vehiculo_id": "uuid", "salida_fecha_id": "uuid", "ocupado_desde": "…Z", "ocupado_hasta": "…Z" }],
  "comentario_revision": null,
  "creado_por": "uuid",
  "created_at": "…Z"
}
```

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/salidas` | jefe (sus programas), vicerrectoría, SG (aprobadas), admin | Filtros: `estado`, `facultad_id`, `programa_id`, `periodo_id`, `desde`, `hasta` |
| GET | `/salidas/{id}` | idem | Detalle |
| POST | `/salidas` | jefe | Crea en `registrada`; **revalida en servidor**; devuelve `{salida, alertas}` |
| PUT | `/salidas/{id}` | jefe autor (no aprobada) | Edita; si estaba `devuelta` pasa a `registrada` |
| POST | `/salidas/{id}/cancelar` | autor (no aprobada) o vicerrectoría | Si estaba aprobada libera vehículos |
| POST | `/salidas/alertas` | jefe, vicerrectoría | Calcula alertas sin guardar (ver §6) |

## 6. Alertas y disponibilidad

`POST /salidas/alertas`

Request:
```json
{
  "salida_id": null,
  "programas": ["uuid"],
  "ciudades": ["uuid"],
  "num_estudiantes": 35,
  "num_docentes": 2,
  "requiere_transporte_institucional": true,
  "fechas": [{ "fecha_hora_salida": "…Z", "fecha_hora_regreso": "…Z" }]
}
```

Response:
```json
{
  "alertas": [
    {
      "nivel": "roja",
      "codigo": "SIN_VEHICULOS",
      "mensaje": "No hay vehículos institucionales disponibles del 05/11/2026 07:00 al 08/11/2026 18:00. Ocupados por: …",
      "ocupaciones": [{ "vehiculo_id": "uuid", "origen": "salida|reserva_sg|bloqueo", "descripcion": "…", "desde": "…Z", "hasta": "…Z" }]
    }
  ],
  "transporte_propio_permitido": false,
  "transporte_externo_disponible": true,
  "contrato_id": "uuid",
  "vehiculos_necesarios": 2,
  "capacidad_flota_util": 107,
  "requiere_conductor_adicional": false
}
```

> La duración ("8 horas" / "3 días – 2 noches") la calcula el frontend con date-fns (solo se muestra, no se guarda).

Niveles y códigos: `roja` (`SIN_VEHICULOS`, `EXCEDE_CAPACIDAD_FLOTA`), `amarilla` (`COMPETENCIA`), `azul` (`CRUCE_INTRA_FACULTAD`, `CRUCE_INTER_FACULTAD`, `CONDUCTOR_ADICIONAL`, `CAPACIDAD_MULTIPLE`, `SIN_CONTRATO_ACTIVO`).

`POST /flota/disponibilidad` → `{ "rangos": [{desde, hasta}], "personas": 42 }` → vehículos libres por rango, ocupaciones que bloquean y total de capacidad útil libre.

## 7. Aprobación (vicerrectoría)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/aprobaciones/{tipo}/{id}` | `tipo` = `salida`\|`tutoria`. Devuelve detalle, alertas vigentes, `competidores` ordenados por `created_at` y `vehiculos_sugeridos` |
| POST | `/salidas/{id}/aprobar` | `{tipo_transporte, vehiculos: [uuid], contrato_id?, comentario?}`; transaccional; `409 SIN_CUPO` si ya no hay vehículos |
| POST | `/salidas/{id}/rechazar` | `{comentario}` obligatorio |
| POST | `/salidas/{id}/devolver` | `{comentario}` obligatorio |

## 8. Tutorías

Objeto `Tutoria`: `id, periodo_id, programa_id, asignatura_id, docente_id, ciudades[], lugar, estudiantes[{nombre, identificacion}], fecha_salida, fecha_regreso, duracion_dias, medio_transporte, observaciones[], observacion_libre, estado, comentario_revision`.

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/tutorias` | Lista / crea (jefe) |
| GET/PUT | `/tutorias/{id}` | Detalle / edita |
| POST | `/tutorias/{id}/cancelar` | Cancela |
| POST | `/tutorias/{id}/aprobar` \| `/rechazar` \| `/devolver` | Vicerrectoría (comentario obligatorio en rechazar/devolver) |
| POST | `/tutorias/alertas` | Alerta informativa de cruce por docente. **No consulta la flota.** |

## 9. Flota, bloqueos, reservas y contratos

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/vehiculos` | autenticados | Lista |
| POST/PUT | `/vehiculos[/{id}]` | SG, admin | Crea / edita capacidades y estado |
| GET/POST | `/bloqueos` | SG | Lista / crea bloqueos |
| DELETE | `/bloqueos/{id}` | SG | Elimina |
| GET/POST | `/reservas-sg` | SG | Lista / crea (aprobadas automáticamente según parámetro) |
| PUT | `/reservas-sg/{id}` | SG | Edita |
| POST | `/reservas-sg/{id}/cancelar` | SG | Cancela y libera |
| GET | `/flota/ocupacion?desde=&hasta=` | autenticados | Ocupación sin datos sensibles: `[{vehiculo_id, origen, descripcion, desde, hasta, fin_ocupacion_revision}]` |
| GET | `/contratos` | vicerrectoría, admin (y jefe: solo `vigentes?desde=&hasta=`) | Lista |
| POST/PUT | `/contratos[/{id}]` | vicerrectoría | Crea / edita |
| POST | `/contratos/{id}/activar` \| `/desactivar` | vicerrectoría | Cambia `activo` |

## 10. Notificaciones

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/notificaciones?leida=false` | El frontend hace *polling* cada 60 s (en Supabase usa Realtime) |
| POST | `/notificaciones/{id}/leer` | Marca como leída |
| POST | `/notificaciones/leer-todas` | Marca todas |

Eventos: solicitud nueva (→ vicerrectoría), aprobada/rechazada/devuelta (→ autor), aprobada con vehículo o cancelada (→ SG).

## 11. Reportes y panel

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/reportes/exportacion/salidas?periodo_id=&estado=aprobada` | Filas planas para armar el Excel en el frontend |
| GET | `/reportes/exportacion/tutorias?periodo_id=&estado=aprobada` | Ídem tutorías |
| GET | `/reportes/comparativo?periodo_a=&periodo_b=` | Número de salidas por facultad y programa, con diferencia y totales |
| GET | `/panel` | Datos según rol: pendientes, próximas salidas, ocupación semanal, pólizas por activar, salidas con conductor adicional |

> El Excel se genera **en el frontend** (ExcelJS) para que sea igual en ambos backends; la API solo entrega datos.

## 12. Auditoría (admin)

`GET /auditoria?usuario_id=&tabla=&desde=&hasta=` → `[{id, usuario_id, accion, tabla, registro_id, detalle, created_at}]`.

## 13. Equivalencia con Supabase

| Operación API | Supabase (implementado en la Fase 1) |
|---|---|
| `POST /salidas` · `PUT /salidas/{id}` | RPC `fn_guardar_salida(payload)` (con `id` edita) → `{salida_id, estado, tipo_transporte, requiere_conductor_adicional, alertas}` |
| `POST /salidas/alertas` | RPC `fn_alertas_salida(payload)` |
| `POST /flota/disponibilidad` | RPC `fn_disponibilidad(rangos jsonb, personas, excluir_salida?)` |
| `GET /aprobaciones/{tipo}/{id}` | RPC `fn_detalle_aprobacion(tipo, id)` → `{alertas, competidores, vehiculos_sugeridos, transporte_externo_disponible, contrato_id}` |
| `POST /salidas/{id}/aprobar` | RPC `fn_aprobar_salida(salida_id, vehiculos[], tipo_transporte, comentario)` |
| `POST /{salidas\|tutorias}/{id}/rechazar` · `devolver` · `cancelar` | RPC `fn_rechazar(tipo, id, comentario)` · `fn_devolver(...)` · `fn_cancelar(tipo, id, comentario?)` |
| `POST /tutorias` · `PUT /tutorias/{id}` | RPC `fn_guardar_tutoria(payload)` |
| `POST /tutorias/alertas` | RPC `fn_alertas_tutoria(payload)` |
| `POST /tutorias/{id}/aprobar` | RPC `fn_aprobar_tutoria(id, comentario?)` |
| `POST /reservas-sg` · `PUT /reservas-sg/{id}` | RPC `fn_guardar_reserva_sg(payload)` (con `vehiculos[]`) |
| `POST /reservas-sg/{id}/aprobar` (solo si `reservas_sg_requieren_aprobacion`) | RPC `fn_aprobar_reserva_sg(id, vehiculos[])` |
| `POST /reservas-sg/{id}/cancelar` | RPC `fn_cancelar_reserva_sg(id)` |
| `GET /contratos?vigentes&desde&hasta` (jefe) | RPC `fn_contrato_vigente(desde, hasta)` |
| `GET /flota/ocupacion` | Vista `v_ocupacion_flota` (lectura para autenticados) |
| `GET/POST/PUT /vehiculos`, `/bloqueos`, `/contratos`, catálogos | Tablas con RLS (supabase-js) |
| Autorización por rol/programa | RLS + `fn_rol()` / `fn_puede_ver_salida()` |
| Notificaciones en vivo | Realtime sobre `notificacion` (en PHP: polling cada 60 s) |
| `POST /auth/*` | Supabase Auth |

### Payload de `fn_guardar_salida` / `POST /salidas`
```json
{
  "id": null,
  "programas": ["uuid"], "asignaturas": ["uuid"], "docentes": ["uuid"], "ciudades": ["uuid"],
  "lugar": "…", "objetivo": "…", "num_estudiantes": 30,
  "requiere_transporte_institucional": true, "tipo_transporte": "propio",
  "observaciones": [{ "observacion_id": "uuid", "valor": null }],
  "observacion_libre": null,
  "fechas": [{ "fecha_hora_salida": "…Z", "fecha_hora_regreso": "…Z" }]
}
```
El servidor calcula `num_docentes`, `requiere_conductor_adicional`, `requiere_poliza`, `num_docentes_viaticos`, `inscripcion_por_estudiante` y `contrato_id`; ignora cualquier valor que el cliente envíe para esos campos.

## 14. Forma real de las respuestas (implementada en `backend-php/`)

La implementación PHP devuelve **los mismos objetos que la de Supabase** (el frontend solo convierte `snake_case` → `camelCase`). Eso cambia dos cosas respecto a los ejemplos de arriba:

- **Objetos enriquecidos, no listas de ids.** `Salida` trae `programas: [{id, nombre, facultad_id, facultad_nombre, facultad_sigla}]`, `asignaturas: [{id, nombre}]`, `docentes: [{id, nombre_completo}]`, `ciudades: [{id, nombre, departamento_id, departamento_nombre, region_caribe}]`, `fechas`, `observaciones: [{observacion_id, valor, texto, clave}]`, `asignaciones: [{vehiculo_id, vehiculo_nombre, salida_fecha_id, ocupado_desde, ocupado_hasta}]` y `creado_por_nombre`. `Tutoria` trae `programa_nombre`, `facultad_*`, `asignatura_nombre`, `docente_nombre`, `ciudades: [{id, nombre}]`, `estudiantes` y `observaciones`. Ver `SalidaService::hidratar()` y `TutoriaService::hidratar()`.
- **Respuestas de escritura planas** (equivalen al retorno de las funciones SQL): `POST/PUT /salidas` → `{salida_id, estado, tipo_transporte, requiere_conductor_adicional, alertas}`; `POST/PUT /tutorias` → `{tutoria_id, estado, duracion_dias, alertas}`; `POST/PUT /reservas-sg` → `{reserva_id, estado}`; `POST /salidas/{id}/aprobar` → `{salida_id, estado, tipo_transporte, asignaciones}`. Rechazar, devolver, cancelar, aprobar tutoría y aprobar reserva → `{ok: true}`.

Otros detalles:

| Tema | Comportamiento |
|---|---|
| Listados | Filtros `estado`, `estados` (lista separada por comas), `periodo_id`, `programa_id`, `facultad_id`, `desde`, `hasta` (`yyyy-MM-dd`, día de Bogotá). El alcance por rol (jefe: sus programas; SG: solo aprobadas; tutorías: SG nada) lo aplica el servidor. |
| `GET /flota/ocupacion?desde=&hasta=` | `[{id, vehiculo_id, vehiculo_nombre, origen, descripcion, desde, fin_viaje, hasta}]`: `fin_viaje` es el regreso y `hasta` el fin de la franja de revisión. |
| `GET /contratos/vigente?desde=&hasta=` | `[{id, proveedor, numero, fecha_fin}]` (vacío si no hay contrato). Accesible a todos los roles. |
| `POST /asignaturas` y `/docentes` duplicados | `409 {codigo: "DUPLICADO", existente: {…}}`. |
| Errores | `{mensaje, codigo}`; 401 `AUTH`, 403 `NO_AUTORIZADO`, 404 `NO_ENCONTRADO`, 409 (`SIN_CUPO`, `ESTADO_INVALIDO`, `DUPLICADO`, `EN_USO`, …), 422 (validación). |
| Validación | Se hace en `app/Services` (misma lógica y mismos mensajes que las funciones SQL), no con FormRequests. |
| Notificaciones y auditoría | No hay triggers en MySQL: las escriben `Notificador` y `Auditoria` desde los servicios y controladores. |
| Concurrencia | `Db::transaccion()` usa `READ COMMITTED`; la aprobación bloquea las filas de `vehiculo` (`SELECT … FOR UPDATE`, ordenadas por id) y vuelve a comprobar los cruces. Es la única barrera contra la doble asignación (MySQL no tiene exclusion constraint). |
| Recuperar contraseña | `POST /auth/recuperar` siempre responde 200. El correo lleva el enlace `FRONTEND_URL/restablecer?token=…&correo=…`; el frontend manda esos dos valores a `POST /auth/restablecer`. |
