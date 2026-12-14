# PROMPT — Sistema de información web para gestionar salidas académicas, tutorías y transporte de la Universidad Popular del Cesar (UPC)

> Copia todo desde aquí hacia abajo y pégalo en Claude. Si puedes, adjunta también los dos Excel oficiales:
> `FORMATO_CONSOLIDADO_SALIDAS_PRACTICAS_ESTUDIANTLES_2026_-2.xlsx` y `FORMATO_CONSOLIDADO_TUTORIAS_PRACTICAS_ESTUDIANTLES_2026-2.xlsx`.

---

## 0. Tu rol y cómo debes trabajar

Eres un desarrollador full-stack senior. Vas a construir completo el proyecto de grado **"Desarrollo de un sistema de información web para gestionar salidas académicas, tutorías y transporte de la Universidad Popular del Cesar"** (Valledupar, Colombia). Todo el sistema (interfaz, textos, mensajes, comentarios de negocio y documentación) va en **español de Colombia**. Los nombres de variables y tablas van en español sin tildes, en `snake_case` para la base de datos y `camelCase` para TypeScript y PHP.

**El sistema tendrá dos backends intercambiables:**

1. **Fase de pruebas:** **Supabase** (PostgreSQL + Auth + RLS + funciones RPC + Edge Functions).
2. **Fase de producción:** **PHP + MySQL**, montado en el servidor de la universidad.

El **mismo frontend** debe funcionar con los dos backends cambiando solo una variable de entorno (`VITE_BACKEND=supabase` o `VITE_BACKEND=php`). Esto es obligatorio y condiciona toda la arquitectura (ver sección 6).

### Reglas de trabajo obligatorias

1. **Trabaja por fases** (sección 11). Al terminar cada fase, detente, resume lo hecho y espera confirmación antes de seguir. Si se te acaba el espacio en medio de una fase, deja la bitácora actualizada para continuar exactamente donde quedaste.
2. **Bitácora `BITACORA.md`** en la raíz del proyecto. Créala como **primer archivo** y actualízala **cada vez** que crees, modifiques o elimines algo. Formato exacto en la sección 12. Debe tener siempre:
   - Un registro cronológico de cambios: qué se hizo, archivos tocados y decisiones tomadas con su porqué.
   - Una sección **"Pendientes / lo que falta"**, que es un checklist vivo de todo lo que aún no está hecho, incluidas las cosas que descubras que faltan a raíz de un cambio (por ejemplo: "se agregó el campo X en Supabase → falta agregarlo en la migración MySQL y en el endpoint PHP").
   - Una sección **"Supuestos y preguntas para Vicerrectoría"**, con todo lo que asumiste por falta de información.
3. No inventes requisitos de negocio en silencio. Si algo no está definido aquí, toma la opción más razonable, regístrala como **supuesto** en la bitácora y hazla **configurable** cuando se pueda.
4. Código completo y funcional: sin `// TODO` vacíos ni funciones simuladas, salvo que queden anotadas como pendiente en la bitácora.
5. Toda regla de negocio crítica (disponibilidad, capacidad, aprobación) se valida **en el servidor**. El frontend solo hace validaciones de ayuda al usuario.
6. Cualquier cambio en el modelo de datos se refleja **en ambos backends** (migración de Supabase y migración de MySQL/PHP). Si no lo haces en el mismo paso, déjalo como pendiente en la bitácora.

---

## 1. Contexto del problema

Hoy los **jefes de departamento** de cada programa envían a **Vicerrectoría Académica** las salidas de práctica de sus asignaturas, y Vicerrectoría las consolida a mano en una plantilla Excel. Nadie ve lo que pidieron los demás, así que **las salidas se cruzan en fechas** y la universidad no da abasto, porque solo tiene **3 vehículos**:

| Vehículo | Capacidad total | Capacidad útil (para planear) |
|---|---|---|
| Bus 1 | 42 | 40 |
| Bus 2 | 42 | 40 |
| Buseta | 29 | 27 |

La capacidad útil deja cupo para docentes y tutores. Las dos capacidades deben ser **configurables** por vehículo.

Cuando no hay vehículo propio, toca contratar transporte externo, que sale mucho más caro (ejemplo real: Santa Marta cuesta ~1,8 M COP con bus propio y ~5 M COP contratado). Por eso conviene usar los vehículos propios en los viajes largos o caros.

**Volumen real:** 126 salidas en 2025-2, 121 en 2026-1 y unas 85 en 2026-2, además de unas 28 tutorías por periodo.

### Lo que el sistema debe lograr

- Los jefes de departamento registran las solicitudes directamente en el sistema.
- El sistema **alerta en el momento** sobre falta de vehículos, cruces de fechas y exceso de capacidad.
- Vicerrectoría revisa y **aprueba**.
- Servicios Generales (que también reserva la flota para deportes y eventos) tiene toda la información.
- Hay trazabilidad completa y notificaciones, para acabar con el "yo lo pedí primero".

---

## 2. Actores y roles

| Rol (clave) | Descripción y permisos |
|---|---|
| `jefe_departamento` | Registra, edita (mientras no esté aprobada), cancela y consulta las salidas y tutorías **de sus programas**. Un jefe puede tener uno o varios programas asignados. Ve el calendario de ocupación de la flota (solo ocupación, sin datos sensibles de otros) y recibe notificaciones de sus solicitudes. |
| `vicerrectoria` | Ve todas las solicitudes; **aprueba, rechaza o devuelve para corrección**; asigna los vehículos al aprobar; activa o desactiva los contratos de transporte externo; consulta reportes, exportaciones y el comparativo por periodo; recibe notificaciones de cada solicitud nueva. |
| `servicios_generales` | Administra la flota (vehículos, capacidades, mantenimientos y bloqueos); registra **reservas propias** (deportes, juegos, eventos); ve todas las salidas aprobadas y su asignación de vehículos; recibe notificación de cada aprobación. |
| `admin` | Gestiona usuarios, roles, catálogos, periodos, parámetros y festivos, y consulta la auditoría. |

---

## 3. Reglas de negocio (LEER CON CUIDADO)

### 3.1 Estados y flujo de aprobación

**Estados de las salidas y tutorías:** `registrada` → `aprobada` | `rechazada` | `devuelta` → (si fue devuelta, el jefe corrige y vuelve a `registrada`); el jefe también puede pasarla a `cancelada`.

- Al guardarse, una solicitud queda en **`registrada`** (en espera de aprobación). Puede editarla o cancelarla su autor mientras no esté aprobada.
- **Solo Vicerrectoría** cambia el estado a `aprobada`, después de confirmar los datos. Al rechazar o devolver, el comentario es obligatorio.
- Una salida aprobada solo puede cancelarla Vicerrectoría, y al hacerlo se liberan los vehículos.

> ⚠️ **ACLARACIÓN CLAVE (debe quedar escrita en el README, en la bitácora y visible en la interfaz como texto de ayuda):**
> **Solo una salida APROBADA aparta (ocupa) un vehículo.** Las solicitudes en estado `registrada` **no bloquean** la flota. Por eso el registro de una solicitud no garantiza el vehículo: lo garantiza la aprobación.

### 3.2 Validaciones al REGISTRAR una salida (ayuda en tiempo real, y se validan de nuevo en el servidor)

Solo aplican si la salida tiene `requiere_transporte_institucional = true`.

1. **Alerta roja (bloqueante para transporte propio).** Usando **solo las salidas aprobadas, las reservas de Servicios Generales y los bloqueos de mantenimiento**, se calcula si existen vehículos libres cuya capacidad útil sumada cubra `num_estudiantes + num_docentes` en **cada una** de las fechas solicitadas. Si no alcanza:
   - Mensaje del tipo: *"No hay vehículos institucionales disponibles del 05/11/2026 07:00 al 08/11/2026 18:00. Ocupados por: salida aprobada de Sociología (Facultad de Derecho…) y reserva de Servicios Generales – Juegos."*
   - No se permite elegir **transporte propio**.
   - Si hay un **contrato de transporte externo activo y vigente** para esas fechas, se ofrece la opción **transporte externo**.
   - Si no hay contrato, aparece el mensaje *"No hay contrato de transporte externo activo"* y el usuario solo puede cambiar las fechas, marcar que no requiere transporte institucional o guardar la solicitud sin transporte para que Vicerrectoría la revise. Esto último es un **supuesto**: regístralo y hazlo configurable con el parámetro `permitir_registro_sin_cupo`.
2. **Alerta amarilla (informativa) de competencia.** Si hay **otras solicitudes en estado `registrada`** que requieren transporte y se cruzan en fechas, se muestra: *"Hay N solicitudes en espera de aprobación para esas fechas. El vehículo se asigna al aprobar; no está garantizado."*
3. **Alerta de cruce intra e inter facultad.** Se avisa si hay otra salida (registrada o aprobada) de la **misma facultad** (intra) o de **otra facultad** (inter) en las mismas fechas, indicando el programa. Esta alerta también le llega a Vicerrectoría en la bandeja de aprobación.
4. **Capacidad.** Si `num_estudiantes + num_docentes` supera la capacidad útil **total** de la flota (hoy 107), la alerta indica que con la flota propia no es posible y que debe dividirse o usar transporte externo. Si cabe en varios vehículos, se informa cuántos se necesitarían.
5. **Conductor adicional.** Se marca automáticamente `requiere_conductor_adicional = true` si **alguna** ciudad de destino pertenece a un departamento **fuera de la región Caribe** (por ley, en recorridos largos fuera de la región van dos conductores). La región Caribe se configura por departamento: Atlántico, Bolívar, Cesar, Córdoba, La Guajira, Magdalena, Sucre y San Andrés quedan marcados `region_caribe = true` por defecto. El indicador se muestra en el formulario, en la aprobación y en los reportes.

### 3.3 Al APROBAR (Vicerrectoría)

- La pantalla de aprobación muestra la solicitud completa, las alertas vigentes y las **otras solicitudes registradas que compiten por las mismas fechas, ordenadas por fecha y hora de registro** (como guía de quién pidió primero).
- El sistema **sugiere** los vehículos con un algoritmo simple: el menor número de vehículos que cubra la capacidad requerida, prefiriendo el de capacidad más ajustada. Vicerrectoría puede cambiar la sugerencia.
- La aprobación con transporte propio ocurre en una **transacción atómica** que vuelve a verificar la disponibilidad (por si alguien aprobó otra solicitud segundos antes) y crea las asignaciones. Si ya no hay cupo, la aprobación falla con un mensaje claro y Vicerrectoría puede elegir transporte externo (si hay contrato), rechazar o devolver.
- **(Deseable, fase opcional)** Sugerencia de optimización de costos: entre las solicitudes que compiten, recomendar los vehículos propios para los destinos más lejanos o caros y el externo para los cercanos. Requiere una tabla de distancias o costos estimados por ciudad, configurable.

### 3.4 Ocupación del vehículo y revisión posterior en HORARIO LABORAL

- Un vehículo asignado está ocupado desde `fecha_hora_salida` hasta `fecha_hora_regreso + horas_revision` (parámetro, por defecto **4**). Esas horas se cuentan **solo en horario laboral**.
- El horario laboral es configurable por día de la semana. Por defecto: lunes a viernes de 07:00 a 12:00 y de 14:00 a 18:00. Sábado, domingo y **festivos de Colombia** (tabla `festivo` editable, con los festivos de 2026 y 2027 precargados) no son laborales. Todo esto es un **supuesto por confirmar**.
- Ejemplo que debe pasar como prueba automatizada: si el vehículo regresa el jueves 6 a las 21:00, la revisión empieza el viernes 7 a las 07:00 y el vehículo queda disponible el viernes 7 a las 11:00.
- Más casos de prueba obligatorios:
  - Regreso el viernes a las 17:00 → disponible el lunes a las 10:00 (1 h el viernes y 3 h el lunes).
  - Regreso a las 11:00 de un día laboral → 1 h hasta las 12:00 y 3 h desde las 14:00 → disponible a las 17:00.
  - Regreso la víspera de un festivo → se salta el festivo.
- Implementa esta función **igual en los dos backends**: `fn_sumar_horas_laborales(timestamp, horas)` en PostgreSQL y `HorarioLaboralService::sumarHoras()` en PHP, con las mismas pruebas.
- Los **bloqueos** (mantenimiento u otros) registrados por Servicios Generales también hacen que el vehículo no esté disponible.

### 3.5 Reservas de Servicios Generales

- Servicios Generales registra reservas (ejemplo: "Juegos – 60 deportistas a Cali") con fechas, horas, destino, número de personas y vehículos.
- **Supuesto:** como Servicios Generales administra la flota, sus reservas quedan **aprobadas automáticamente** y ocupan los vehículos de inmediato. Hazlo configurable con el parámetro `reservas_sg_requieren_aprobacion` (por defecto `false`).
- Las alertas a los jefes deben decir explícitamente cuando el bloqueo viene de Servicios Generales.

### 3.6 Transporte externo y contratos

- Tabla de contratos: proveedor, número, objeto, valor, fecha de inicio, fecha de fin y el indicador `activo` que maneja Vicerrectoría.
- La opción "transporte externo" solo aparece en los formularios si existe al menos un contrato `activo = true` cuya vigencia cubra las fechas de la salida.
- Mientras el contrato esté activo, el transporte externo **siempre** se puede seleccionar, porque el contrato es flexible en monto.

### 3.7 Tutorías y supervisiones

- Son visitas de un **docente** para hacer seguimiento a estudiantes en práctica profesional fuera de la ciudad.
- **Nunca usan vehículos de la universidad**, ni las aéreas ni las terrestres. Por eso **no pasan por la validación de flota ni de cruces de vehículos**.
- El medio de transporte (aéreo o terrestre) es solo informativo, para la gestión de tiquetes y viáticos.
- Las registra el mismo `jefe_departamento` y siguen el mismo flujo de aprobación de Vicerrectoría.
- Si el mismo docente tiene otra tutoría o salida en fechas que se cruzan, se muestra una alerta informativa (no bloqueante).

---

## 4. Catálogo oficial de facultades y programas (seed obligatorio)

Hay que precargarlo exactamente así:

1. **Facultad de Ciencias Administrativas, Contables y Económicas** (sigla FACE): Administración de Empresas; Administración de Empresas Turísticas y Hoteleras; Comercio Internacional; Contaduría Pública; Economía.
2. **Facultad de Ciencias de la Salud:** Enfermería; Fisioterapia; Instrumentación Quirúrgica.
3. **Facultad de Bellas Artes:** Licenciatura en Artes; Música.
4. **Facultad de Ciencias Básicas:** Microbiología.
5. **Facultad de Derecho, Ciencias Políticas y Sociales:** Derecho; Psicología; Sociología.
6. **Facultad de Ciencias de la Educación:** Licenciatura en Ciencias Naturales y Educación Ambiental; Licenciatura en Español e Inglés; Licenciatura en Literatura y Lengua Castellana; Licenciatura en Matemáticas; Licenciatura en Educación Física, Recreación y Deportes.
7. **Facultad de Ingenierías y Tecnologías:** Ingeniería Agroindustrial; Ingeniería Ambiental y Sanitaria; Ingeniería Electrónica; Ingeniería de Sistemas.

**Observaciones sobre el catálogo:**

- Los programas tienen el campo `nivel` (`pregrado`, `especializacion`, `maestria`). Los 23 de arriba son de pregrado. En los Excel aparecen también posgrados (por ejemplo, "Especialización en Calidad y Producción en la Industria Alimentaria", "Especialización en Energías Renovables" y "Maestría en Microbiología Agrícola e Industrial"), así que el admin debe poder agregar programas.
- Los Excel muestran salidas que se dictan a **varios programas a la vez** (por ejemplo, "Todos los programas de la Facultad de Educación") y unidades como "Departamento de Pedagogía". Por eso la relación salida–programa es **N:M**.
- Las **asignaturas** y los **docentes** no tienen lista oficial todavía. El jefe de departamento puede crearlos desde el formulario con un combobox que permite agregar elementos nuevos ("crear si no existe"), con validación de duplicados sin distinguir mayúsculas ni tildes. Regístralo como pendiente: "cargar listado oficial de asignaturas y docentes".
- **Ciudades:** tabla `departamento` (con el indicador `region_caribe`) y tabla `ciudad` (con `departamento_id`). Precarga los departamentos de Colombia y al menos estas ciudades, que salen de los Excel: Valledupar, Agustín Codazzi, Manaure, Pueblo Bello, La Paz, El Copey, La Jagua de Ibirico, Aguachica, Bosconia, La Gloria, San Diego, Curumaní, Santa Marta, Ciénaga, Barranquilla, Cartagena, San Basilio de Palenque (corregimiento de Mahates, Bolívar), Sincelejo, Riohacha, Villanueva, Urumita, San Juan del Cesar, Medellín, Manizales, Bogotá, Cajicá, Gachancipá, Simijaca, La Mesa, San Gil, Bucaramanga, Ocaña, Ibagué, Dosquebradas, Tuluá, Zarzal, Palmira, Buga y San Jacinto. Los corregimientos (Atánquez, Guatapurí, La Mina, Río Seco, Las Palmitas, Palomino, Mariangola) van en el campo de lugar o como ciudad con su departamento.

---

## 5. Datos que maneja cada formulario (tomados de los formatos Excel oficiales)

### 5.1 Salida de práctica

| Campo | Tipo y regla |
|---|---|
| Periodo académico | Se selecciona automáticamente el periodo activo (por ejemplo, 2026-2). |
| Facultad | Se deduce del programa. |
| Programa(s) | Selección múltiple, limitada a los programas del jefe. |
| Asignatura(s) | Selección múltiple, con opción de crear. |
| Ciudad(es) de práctica | Selección múltiple. |
| Lugar de práctica | Texto (empresa, institución o sitio específico). Obligatorio. |
| Número de estudiantes | Entero mayor que 0. |
| Docente(s) tutor(es) | Selección múltiple, con opción de crear, mínimo uno. El número de docentes cuenta para la capacidad. |
| Objetivo de la práctica | Texto largo. Obligatorio. |
| Fechas | **Una o varias** filas, cada una con fecha y hora de salida y fecha y hora estimada de regreso. Hay salidas recurrentes (ejemplo real: "1 sesión por mes: 26/09, 24/10 y 21/11"), así que se agregan con un botón "+ Agregar fecha". La hora de regreso debe ser mayor que la de salida. |
| Duración | **Calculada**, no se digita. Si es el mismo día, se muestra en horas ("8 horas"); si son varios días, en días y noches ("3 días – 2 noches"). |
| ¿Requiere transporte institucional? | Sí o no. Si es sí, se activan las validaciones de la sección 3.2. |
| Tipo de transporte | `propio` o `externo` (este último solo con contrato activo). Si no requiere transporte, se guarda como `ninguno`. |
| Requiere conductor adicional | Calculado, de solo lectura. |
| Observaciones predeterminadas | Combobox de selección múltiple (sección 5.3). Algunas piden un valor. |
| Otra observación | Texto libre opcional. |

### 5.2 Tutoría o supervisión

| Campo | Tipo y regla |
|---|---|
| Periodo | Periodo activo. |
| Facultad / Programa | Un solo programa del jefe. |
| Asignatura | Por ejemplo, "AR801 Práctica Profesional I". Combobox con opción de crear. |
| Docente tutor o supervisor | Uno. |
| Ciudad(es) de práctica | Selección múltiple (ejemplo real: "Tuluá, Zarzal, Palmira y Buga"). |
| Lugar de tutoría o supervisión | Texto (empresa o institución). |
| Estudiantes supervisados | Lista dinámica de nombre e identificación (opcional); mínimo uno. |
| Fecha de salida / fecha de regreso | Selector de fecha (la hora es opcional). |
| Duración | Calculada en días. Admite medio día (ejemplo real: 2,5 días). Se puede ajustar a mano en pasos de 0,5. |
| Medio de transporte | `aereo` o `terrestre` (informativo). |
| Observaciones predeterminadas | Combobox de selección múltiple más texto libre. |

### 5.3 Observaciones predeterminadas (tabla `observacion_predefinida`, editable por el admin)

Salieron del análisis de las observaciones que más se repiten en los Excel. Allí casi siempre son **combinaciones** de estas frases, por eso la selección es múltiple. Las que tienen "valor" piden un dato adicional.

**Para salidas (`aplica_a = 'salida'`):**

1. Activar póliza de estudiantes y docente(s).
2. Se requiere bus institucional.
3. No se requiere bus institucional; cada persona debe llegar al sitio.
4. El costo de la actividad (entrada, hotel, circuito o inscripción) lo asume cada estudiante.
5. Se requieren viáticos para N docente(s). *(Valor numérico.)*
6. Se requiere apoyo de transporte y viáticos al docente por parte de la universidad.
7. La actividad se desarrolla en el día y horario de clase.
8. Pago de inscripción por estudiante: $____. *(Valor monetario en COP.)*

**Para tutorías (`aplica_a = 'tutoria'`):**

1. Verificar y realizar seguimiento al desarrollo de las prácticas de los estudiantes en los diferentes municipios.
2. Se requieren tiquetes aéreos y viáticos para el docente.
3. Se requieren tiquetes aéreos, transporte intermunicipal y viáticos para el docente.
4. Se requiere transporte terrestre y viáticos para el docente.

**Reglas de las observaciones:**

- Las opciones 2 y 3 de salidas son **mutuamente excluyentes** y se **sincronizan** con el campo "¿Requiere transporte institucional?": marcar una actualiza el otro.
- Guarda también campos estructurados derivados en la salida: `requiere_poliza` (bool), `num_docentes_viaticos` (int) e `inscripcion_por_estudiante` (decimal). Así se pueden filtrar y sumar en los reportes (por ejemplo, el total de pólizas por activar en el mes).
- La exportación a Excel concatena en la columna "Observ." el texto de las observaciones seleccionadas (con sus valores) más la observación libre.

---

## 6. Arquitectura y stack

### 6.1 Estructura del repositorio (monorepo)

```
/
├── BITACORA.md                  ← bitácora viva (sección 12)
├── README.md                    ← instalación Supabase, instalación PHP/MySQL, despliegue
├── docs/
│   ├── requerimientos.md        ← RF/RNF, actores, reglas (copia ordenada de este prompt)
│   ├── modelo-datos.md          ← diagrama ER en Mermaid + diccionario de datos
│   ├── casos-de-uso.md          ← diagramas Mermaid por actor
│   └── api.md                   ← contrato de la API REST (para el backend PHP)
├── frontend/                    ← React + Vite + TypeScript
├── supabase/
│   ├── migrations/              ← SQL PostgreSQL versionado
│   ├── seed.sql                 ← catálogos, vehículos, observaciones, festivos, usuarios de prueba
│   ├── functions/               ← Edge Functions (correo)
│   └── tests/                   ← pruebas SQL (pgTAP o scripts) de disponibilidad y horario laboral
├── backend-php/                 ← Laravel 11 + MySQL 8 (API REST)
│   ├── database/migrations/     ← migraciones equivalentes
│   ├── database/seeders/
│   └── tests/                   ← PHPUnit (mismos casos que Supabase)
├── mysql/
│   └── schema.sql               ← script MySQL plano equivalente (para quien no use artisan)
└── scripts/
    └── migrar-supabase-a-mysql/ ← script para exportar los datos de prueba de Supabase e importarlos en MySQL
```

### 6.2 Frontend

- React 18 + Vite + TypeScript, React Router, TanStack Query, React Hook Form + Zod, MUI (o Tailwind + shadcn/ui; elige uno y regístralo en la bitácora), FullCalendar para el calendario de flota, ExcelJS para exportar, date-fns con zona horaria **America/Bogota**.
- **Capa de acceso a datos desacoplada (obligatoria):**
  - Define interfaces TypeScript en `frontend/src/data/contratos.ts` (`AuthRepo`, `SalidasRepo`, `TutoriasRepo`, `FlotaRepo`, `CatalogosRepo`, `ReportesRepo`, `NotificacionesRepo`, etc.).
  - Crea dos implementaciones: `data/supabase/*` (supabase-js) y `data/php/*` (fetch a la API REST con token).
  - Una fábrica `data/index.ts` elige la implementación según `VITE_BACKEND`.
  - **Ningún componente importa supabase-js directamente.**
- Los tipos del dominio y los esquemas Zod se comparten en `frontend/src/dominio/`.
- La **exportación a Excel se hace en el frontend** con ExcelJS, para que funcione igual con los dos backends.
- Interfaz responsive (los jefes registran desde el celular), en español, con los colores institucionales de la UPC (verde institucional, como variables CSS configurables) y espacio para el logo.
- Alertas visuales: roja (bloqueante), amarilla (advertencia) y azul (informativa), siempre con texto explicativo y nunca solo color.

### 6.3 Backend de pruebas: Supabase

- **Supabase Auth** con correo y contraseña. Tabla `perfil` (`id` = `auth.users.id`) con nombre y rol, y tabla `usuario_programa` (N:M).
- **RLS activado en todas las tablas**:
  - El jefe ve y modifica solo sus solicitudes y las de sus programas.
  - Todos los autenticados leen los catálogos y la **vista** de ocupación (vehículo, rango y dependencia, sin datos sensibles).
  - Vicerrectoría y el admin leen todo.
  - Servicios Generales lee las salidas aprobadas y administra la flota.
- La lógica crítica va en **funciones RPC** (`security definer` con verificación de rol adentro):
  - `fn_disponibilidad(rangos[], personas)` → vehículos libres, ocupaciones que bloquean, alertas.
  - `fn_alertas_salida(payload)` → todas las alertas de la sección 3.2.
  - `fn_aprobar_salida(salida_id, vehiculos[], tipo_transporte, comentario)` → transacción con verificación.
  - `fn_rechazar`, `fn_devolver`, `fn_cancelar`.
  - `fn_sumar_horas_laborales(ts, horas)`.
- **Protección extra contra doble asignación:** extensión `btree_gist` y **exclusion constraint** sobre `asignacion_vehiculo (vehiculo_id WITH =, tstzrange(ocupado_desde, ocupado_hasta) WITH &&)` (y equivalente frente a bloqueos, validado en la función).
- **Notificaciones:** tabla `notificacion` alimentada por triggers en los cambios de estado, Supabase Realtime para la campanita en la interfaz y una Edge Function para el correo (proveedor SMTP configurable por variables de entorno; si no hay credenciales, solo notificación interna, anotado en la bitácora).
- **Auditoría:** trigger genérico que escribe en `auditoria` (usuario, acción, tabla, id y JSON antes/después).

### 6.4 Backend de producción: PHP + MySQL

- **Laravel 11 + MySQL 8**, API REST JSON bajo `/api/v1`, autenticación con **Laravel Sanctum** (tokens), roles con middleware y Policies, validación con FormRequests y correo con Laravel Mail (SMTP institucional).
- La API debe cubrir **exactamente** las mismas operaciones que las interfaces del frontend (contrato documentado en `docs/api.md`).
- **Equivalencias obligatorias con Supabase:**
  - RLS → Policies y *scopes* por rol.
  - Funciones RPC → Services (`DisponibilidadService`, `AprobacionService`, `HorarioLaboralService`, `AlertasService`).
  - Exclusion constraint (no existe en MySQL) → `DB::transaction` con `SELECT … FOR UPDATE` sobre las filas de `vehiculo` involucradas y nueva verificación de solapamiento antes de insertar la asignación.
  - Triggers de auditoría y notificación → Observers o Events de Eloquent.
  - Realtime → *polling* cada 60 s del endpoint de notificaciones no leídas.
- Debe poder desplegarse en un servidor típico de universidad (Apache o Nginx con PHP-FPM 8.2+). Incluye `.htaccess` y en el README los pasos para servir el `dist/` del frontend y la API en el mismo dominio (por ejemplo `/` y `/api`).
- Además de las migraciones de Laravel, genera `mysql/schema.sql` equivalente y los *seeders*.

### 6.5 Reglas de portabilidad entre PostgreSQL y MySQL

- IDs **UUID** en todas las tablas (en MySQL `CHAR(36)`), para que la migración de datos sea directa.
- **No uses ENUM nativos de PostgreSQL.** Usa `VARCHAR` con `CHECK` (MySQL 8.0.16+ también respeta CHECK) o tablas de catálogo.
- Fechas en **UTC** (`timestamptz` en PG y `DATETIME` en UTC en MySQL); se muestran en America/Bogota.
- Sin arrays ni JSONB en las tablas del dominio (usa tablas puente N:M). JSON solo en `auditoria.detalle`.
- Nombres de tablas y columnas idénticos en los dos motores.
- Cada regla de negocio implementada en un backend debe tener su par en el otro, con **los mismos casos de prueba**. Si falta el par, se anota como pendiente en la bitácora.

---

## 7. Modelo de datos (mínimo; puedes ampliarlo y documentarlo)

**Catálogos y configuración**

- `periodo_academico` (id, nombre "2026-2", fecha_inicio, fecha_fin, activo; solo uno activo)
- `facultad` (id, nombre, sigla, activo)
- `programa` (id, facultad_id, nombre, nivel, activo)
- `asignatura` (id, programa_id, codigo null, nombre, activo)
- `docente` (id, nombre_completo, identificacion null, correo null, programa_id null, activo)
- `departamento` (id, nombre, region_caribe bool)
- `ciudad` (id, departamento_id, nombre)
- `observacion_predefinida` (id, aplica_a, texto, requiere_valor bool, tipo_valor null [entero/moneda], orden, activo)
- `parametro` (clave PK, valor, descripcion). Claves iniciales: `horas_revision`=4, `permitir_registro_sin_cupo`=true, `reservas_sg_requieren_aprobacion`=false, `correo_notificaciones_vicerrectoria`, `correo_notificaciones_sg`.
- `horario_laboral` (dia_semana 1-7, hora_inicio, hora_fin; varias franjas por día)
- `festivo` (fecha PK, descripcion)

**Usuarios**

- `perfil` / `usuarios` (id, nombre, correo, rol, activo)
- `usuario_programa` (usuario_id, programa_id)

**Salidas**

- `salida` (id, periodo_id, creado_por, objetivo, lugar, num_estudiantes, num_docentes calculado, requiere_transporte_institucional, tipo_transporte [propio/externo/ninguno], contrato_id null, requiere_conductor_adicional, requiere_poliza, num_docentes_viaticos, inscripcion_por_estudiante, observacion_libre, estado, revisado_por null, fecha_revision null, comentario_revision null, created_at, updated_at)
- `salida_programa`, `salida_asignatura`, `salida_docente`, `salida_ciudad` (tablas puente)
- `salida_fecha` (id, salida_id, fecha_hora_salida, fecha_hora_regreso)
- `salida_observacion` (salida_id, observacion_id, valor null)

**Tutorías**

- `tutoria` (id, periodo_id, creado_por, programa_id, asignatura_id, docente_id, lugar, medio_transporte, fecha_salida, fecha_regreso, duracion_dias decimal(4,1), observacion_libre, estado, revisado_por, fecha_revision, comentario_revision, timestamps)
- `tutoria_ciudad`, `tutoria_estudiante` (id, tutoria_id, nombre, identificacion null), `tutoria_observacion`

**Flota y transporte**

- `vehiculo` (id, nombre, placa, tipo [bus/buseta], capacidad_total, capacidad_util, activo). Seed: Bus 1 (42/40), Bus 2 (42/40), Buseta (29/27). Placas de ejemplo, anotadas como pendiente de las reales.
- `reserva_sg` (id, creado_por, motivo, descripcion, ciudad_id, num_personas, fecha_hora_salida, fecha_hora_regreso, estado, timestamps)
- `asignacion_vehiculo` (id, vehiculo_id, salida_fecha_id null, reserva_sg_id null, ocupado_desde, ocupado_hasta calculado con horario laboral, created_at). CHECK: exactamente uno de los dos orígenes.
- `bloqueo_vehiculo` (id, vehiculo_id, desde, hasta, motivo, creado_por)
- `contrato_transporte` (id, proveedor, numero, objeto, valor, fecha_inicio, fecha_fin, activo)

**Soporte**

- `notificacion` (id, usuario_id, titulo, mensaje, tipo, referencia_tipo, referencia_id, leida, created_at)
- `auditoria` (id, usuario_id, accion, tabla, registro_id, detalle JSON, created_at)

**Reglas a nivel de base de datos:** `fecha_hora_regreso > fecha_hora_salida`, `num_estudiantes > 0`, capacidad_util ≤ capacidad_total, índices por (vehiculo_id, ocupado_desde, ocupado_hasta), por estado, por periodo y por facultad.

---

## 8. Requerimientos funcionales

- **RF01** Inicio de sesión, cierre de sesión, recuperación de contraseña y cambio de contraseña.
- **RF02** CRUD de usuarios con asignación de rol y programas (admin).
- **RF03** CRUD de catálogos: periodos, facultades, programas, asignaturas, docentes, departamentos, ciudades, observaciones, festivos, horario laboral y parámetros (admin).
- **RF04** Registrar, editar, cancelar y consultar salidas, con todas las validaciones y alertas en tiempo real de la sección 3.2.
- **RF05** Registrar, editar, cancelar y consultar tutorías y supervisiones.
- **RF06** Bandeja de Vicerrectoría con filtros por estado, facultad, programa, periodo y rango de fechas; detalle con alertas y competidores; aprobar, rechazar o devolver con comentario; asignación de vehículos con sugerencia.
- **RF07** Gestión de la flota: vehículos, capacidades y bloqueos (Servicios Generales).
- **RF08** Reservas de Servicios Generales.
- **RF09** Contratos de transporte externo con activación y desactivación (Vicerrectoría).
- **RF10** Calendario de ocupación de la flota (mes, semana y lista) por vehículo: salidas aprobadas, reservas de Servicios Generales, bloqueos y franja de revisión pintada aparte.
- **RF11** Notificaciones internas (campanita) y por correo en estos eventos: nueva solicitud (a Vicerrectoría), aprobada, rechazada o devuelta (al jefe), aprobada con vehículo o cancelada (a Servicios Generales).
- **RF12** Exportar a Excel **con el formato oficial**:
  - **Salidas:** título en filas "UNIVERSIDAD POPULAR DEL CESAR / Vicerrectoría Académica / SALIDAS PRÁCTICAS ESTUDIANTILES / Consolidado Facultades / Periodo Académico: XXXX-X". Columnas: Facultad, No., Programa, Asignatura, Ciudad de Práctica, Lugar de Práctica, No. Estud., Docente Tutor, Objetivo Práctica, Fecha Salida, Fecha Regreso, Duración, Observ. Va agrupado por facultad, con el nombre de la facultad solo en la primera fila del grupo y numeración consecutiva.
  - **Tutorías:** "UNIVERSIDAD POPULAR DEL CESAR / Vicerrectoría Académica / TUTORÍAS Y SUPERVISIONES DOCENTES DE PRÁCTICAS ESTUDIANTILES / Periodo Académico: XXXX-X". Columnas: Facultad, No., Docente Tutor/Superv., Programa, Asignatura, Ciudad de Práctica, Lugar de Tutoría/Supervisión, Nombre Estudiantes, Fecha Salida, Fecha Regreso, Duración, Observación.
  - Filtros por estado (por defecto solo aprobadas, con opción de todas).
  - Si se adjuntaron los Excel originales, imita su estilo (encabezados, anchos, ajuste de texto y bordes).
- **RF13** Reporte comparativo de número de salidas por facultad y programa entre dos periodos, con diferencia y total (replica la hoja "COMPARATIVO SALIDAS A PRÁCTICAS ESTUDIANTILES"), exportable.
- **RF14** Panel de inicio por rol: pendientes por aprobar, próximas salidas, ocupación de la semana, pólizas por activar y salidas con conductor adicional.
- **RF15** Vista imprimible o PDF del detalle de una salida aprobada (para Servicios Generales y el conductor).
- **RF16** Auditoría consultable (admin).
- **RF17** *(Opcional, al final)* Sugerencia de optimización de costos (sección 3.3).
- **RF18** *(Opcional)* Importador de los Excel históricos para cargar periodos anteriores. Como los datos vienen sucios (fechas en formatos variados, programas mal escritos), debe mostrar una pantalla de revisión antes de guardar.

## 9. Requerimientos no funcionales

- **RNF01** Despliegue en el servidor de la universidad (PHP 8.2+ y MySQL 8). Supabase solo para pruebas.
- **RNF02** Concurrencia segura: es imposible asignar el mismo vehículo dos veces en rangos que se solapan.
- **RNF03** Responsive y accesible (contraste, etiquetas y uso con teclado).
- **RNF04** Todo lo variable es configurable sin tocar código: capacidades, horas de revisión, horario laboral, festivos, región Caribe, observaciones y parámetros.
- **RNF05** Seguridad: contraseñas con hash (Supabase Auth / bcrypt), control por rol en el servidor, CORS restringido, variables sensibles en `.env` (nunca en el repositorio) y `.env.example` documentado.
- **RNF06** Calidad de datos: nada de fechas en texto libre; catálogos con selectores.
- **RNF07** Zona horaria America/Bogota y formato de fecha dd/mm/aaaa con hora de 12 h y a. m./p. m. en la interfaz.
- **RNF08** Pruebas automatizadas de las reglas críticas en los dos backends.

---

## 10. Datos semilla y de prueba

- Catálogo oficial de la sección 4, los 3 vehículos, las observaciones de la sección 5.3, el horario laboral, los festivos de Colombia 2026-2027, los departamentos con su indicador de región Caribe y el periodo 2026-2 activo.
- Usuarios de prueba (contraseña `Upc2026*`, anotada en el README como solo para desarrollo):
  - `admin@upc.test`
  - `vicerrectoria@upc.test`
  - `serviciosgenerales@upc.test`
  - `jefe.sistemas@upc.test` (Ingeniería de Sistemas)
  - `jefe.turismo@upc.test` (Adm. de Empresas Turísticas y Hoteleras)
  - `jefe.sociologia@upc.test` (Sociología)
  - `jefe.derecho@upc.test` (Derecho)
- Unas 15 salidas y 5 tutorías de ejemplo basadas en casos reales de los Excel que **provoquen cada tipo de alerta**:
  - Tres buses aprobados del 4 al 6 de noviembre y una nueva solicitud del 5 al 8 de noviembre (debe salir la alerta roja).
  - Sociología y Derecho el mismo día (cruce intra facultad).
  - Una salida con 76 estudiantes (necesita 2 vehículos).
  - Una salida con 100 estudiantes (excede la flota).
  - Una salida a Medellín (conductor adicional).
  - Una salida local de 4 horas sin bus.
  - Una salida recurrente con 3 fechas.
  - Una reserva de Servicios Generales de Juegos a Cali.

---

## 11. Plan de trabajo por fases

1. **Fase 0 – Bitácora y documentación:**
   - Crea `BITACORA.md` (con el checklist completo de pendientes de todas las fases), `README.md` base y los documentos de `docs/`: requerimientos, modelo de datos con diagrama ER en Mermaid, casos de uso en Mermaid y contrato de la API.
2. **Fase 1 – Base de datos en Supabase:**
   - Migraciones, constraints, índices, RLS, funciones (horario laboral, disponibilidad, alertas, aprobación), triggers de auditoría y notificación, y seed.
   - Pruebas SQL de los casos de la sección 3.4 y de disponibilidad.
3. **Fase 2 – Frontend base:**
   - Proyecto Vite, diseño institucional, ruteo por rol, capa de datos desacoplada con implementación Supabase, autenticación y catálogos (admin).
4. **Fase 3 – Salidas:**
   - Formulario completo con alertas en tiempo real, listado, detalle, edición y cancelación.
5. **Fase 4 – Aprobaciones:**
   - Bandeja de Vicerrectoría, asignación de vehículos, contratos externos y notificaciones.
6. **Fase 5 – Flota y Servicios Generales:**
   - Vehículos, bloqueos, reservas de Servicios Generales y calendario.
7. **Fase 6 – Tutorías.**
8. **Fase 7 – Reportes:**
   - Exportación Excel con formato oficial, comparativo por periodo, vista imprimible y panel de inicio.
9. **Fase 8 – Backend PHP + MySQL:**
   - Laravel, migraciones, `mysql/schema.sql`, seeders, Services con las mismas reglas, Policies, endpoints según `docs/api.md` y pruebas PHPUnit con los mismos casos.
   - Implementación `data/php/*` en el frontend y prueba con `VITE_BACKEND=php`.
10. **Fase 9 – Migración y despliegue:**
    - Script de migración de datos de Supabase a MySQL.
    - Guía paso a paso para desplegar en el servidor de la universidad (requisitos, Apache/Nginx, `.env`, build del frontend, cron de Laravel si hace falta, copias de seguridad).
11. **Fase 10 – Opcionales:**
    - Optimización de costos e importador de Excel históricos.

Al final de cada fase, recorre el checklist de la bitácora, marca lo hecho y **agrega lo nuevo que falte** como consecuencia de lo implementado.

---

## 12. Formato de `BITACORA.md`

```markdown
# Bitácora del proyecto – Sistema de Salidas, Tutorías y Transporte UPC

## Estado actual
- Fase en curso: …
- Backend activo para pruebas: Supabase
- Último cambio: AAAA-MM-DD HH:MM – resumen de una línea

## Aclaraciones de negocio vigentes
- Solo una salida APROBADA aparta vehículo; las registradas no bloquean.
- Las horas de revisión (4) se cuentan en horario laboral.
- Las tutorías (aéreas o terrestres) nunca usan vehículo institucional.
- …

## Registro de cambios
### [AAAA-MM-DD HH:MM] Fase X – Título corto
- **Qué se hizo:** …
- **Archivos:** `ruta/archivo` (creado/modificado/eliminado), …
- **Decisiones y por qué:** …
- **Paridad Supabase ↔ PHP/MySQL:** hecho en ambos / solo en Supabase → ver pendiente #N
- **Impacto / lo que esto deja pendiente:** …

## Pendientes / lo que falta
- [ ] #1 …
- [x] #2 … (completado AAAA-MM-DD)

## Supuestos y preguntas para Vicerrectoría
- [ ] S1 Horario laboral exacto para la revisión de vehículos (se asumió L-V 07:00-12:00 y 14:00-18:00).
- [ ] S2 ¿Las reservas de Servicios Generales requieren aprobación? (se asumió que no).
- [ ] S3 ¿Se puede registrar una salida cuando no hay cupo ni contrato? (se asumió que sí, sin transporte, para revisión).
- [ ] S4 Lista oficial de asignaturas y docentes por programa.
- [ ] S5 Placas reales de los vehículos.
- [ ] S6 Costos o distancias por ciudad para la optimización.
- [ ] S7 Características del servidor de la UPC (versión de PHP y MySQL, Apache o Nginx, dominio, SMTP).
```

Regla: **ningún cambio sin entrada en la bitácora**. Si un cambio afecta algo ya hecho (por ejemplo, un campo nuevo que también debe ir en la exportación, en la API PHP o en las pruebas), agrégalo de inmediato a "Pendientes / lo que falta".

---

## 13. Criterios de aceptación clave (deben verificarse en las pruebas)

1. Con 3 vehículos ocupados por salidas **aprobadas** del 4 al 6 de noviembre, una nueva solicitud del 5 al 8 de noviembre muestra la alerta roja con el detalle de quién ocupa. Si esas salidas solo estuvieran **registradas**, se muestra la alerta amarilla y **no** la roja.
2. Si dos solicitudes registradas compiten por el último bus y Vicerrectoría aprueba la primera, la aprobación de la segunda con transporte propio **falla** con un mensaje claro.
3. Un vehículo que regresa el jueves a las 21:00 queda disponible el viernes a las 11:00 (4 horas laborales).
4. Una salida a Medellín queda marcada con conductor adicional; una a Santa Marta no.
5. Una salida de 100 personas muestra que excede la flota; una de 76 indica que necesita 2 vehículos.
6. Sin contrato activo, la opción "transporte externo" no aparece. Al activarlo, aparece.
7. Las tutorías nunca consultan ni ocupan la flota.
8. Un jefe no puede ver ni editar las solicitudes de programas que no son suyos (verificado en el servidor, no solo en la interfaz).
9. El Excel exportado tiene exactamente las columnas y encabezados del formato oficial.
10. El mismo frontend funciona con `VITE_BACKEND=supabase` y con `VITE_BACKEND=php`, y las pruebas de reglas pasan en los dos backends.

Empieza por la **Fase 0**.
