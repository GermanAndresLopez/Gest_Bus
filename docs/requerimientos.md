# Requerimientos – Sistema de Salidas, Tutorías y Transporte UPC

## 1. Contexto

Los jefes de departamento envían a Vicerrectoría Académica las salidas de práctica, que se consolidan manualmente en Excel. Nadie ve lo que piden los demás, las salidas se cruzan y la universidad solo tiene 3 vehículos:

| Vehículo | Capacidad total | Capacidad útil (configurable) |
|---|---|---|
| Bus 1 | 42 | 40 |
| Bus 2 | 42 | 40 |
| Buseta | 29 | 27 |

Volumen: 126 salidas (2025-2), 121 (2026-1), ~85 (2026-2) y ~28 tutorías por periodo.

## 2. Actores y roles

| Rol | Permisos |
|---|---|
| `jefe_departamento` | Registra, edita (mientras no esté aprobada), cancela y consulta salidas y tutorías de sus programas. Ve la ocupación de la flota sin datos sensibles. Recibe notificaciones. |
| `vicerrectoria` | Ve todo; aprueba, rechaza o devuelve; asigna vehículos; activa/desactiva contratos externos; reportes y exportaciones; recibe notificación de cada solicitud nueva. |
| `servicios_generales` | Administra flota (vehículos, capacidades, mantenimientos, bloqueos); registra reservas propias; ve salidas aprobadas y asignaciones; recibe notificación de cada aprobación. |
| `admin` | Usuarios, roles, catálogos, periodos, parámetros, festivos y auditoría. |

## 3. Reglas de negocio

### 3.1 Estados y flujo
`registrada` → `aprobada` | `rechazada` | `devuelta` → (corrección) `registrada`; el autor puede pasar a `cancelada`.

- Solo Vicerrectoría aprueba. Rechazar o devolver exige comentario.
- Una salida aprobada solo la cancela Vicerrectoría y libera los vehículos.
- **Solo una salida APROBADA aparta vehículo.** Las `registrada` no bloquean.

### 3.2 Validaciones al registrar (solo si `requiere_transporte_institucional = true`)
Se muestran en tiempo real y se revalidan en el servidor.

1. **Alerta roja:** con salidas aprobadas + reservas de Servicios Generales + bloqueos, ¿existen vehículos libres cuya capacidad útil sume `estudiantes + docentes` en **cada** fecha? Si no: se bloquea transporte propio, se ofrece externo si hay contrato vigente; si no hay contrato, se permite cambiar fechas, desmarcar transporte o guardar sin transporte (parámetro `permitir_registro_sin_cupo`).
2. **Alerta amarilla:** otras solicitudes `registrada` con transporte que se cruzan en fechas ("el vehículo se asigna al aprobar; no está garantizado").
3. **Cruce intra/inter facultad:** otra salida (registrada o aprobada) de la misma facultad (intra) o de otra (inter), indicando programa. También llega a Vicerrectoría.
4. **Capacidad:** si supera la capacidad útil total de la flota (hoy 107), se indica división o transporte externo; si cabe en varios vehículos, se informa cuántos.
5. **Conductor adicional:** `requiere_conductor_adicional = true` si alguna ciudad destino pertenece a un departamento con `region_caribe = false`. Caribe por defecto: Atlántico, Bolívar, Cesar, Córdoba, La Guajira, Magdalena, Sucre y San Andrés.

### 3.3 Aprobación
- Muestra solicitud completa, alertas vigentes y competidores ordenados por fecha/hora de registro.
- Sugiere el menor número de vehículos que cubra la capacidad, prefiriendo el de capacidad más ajustada; Vicerrectoría puede cambiarla.
- Transacción atómica que re-verifica disponibilidad; si ya no hay cupo, falla con mensaje claro y se puede elegir externo (con contrato), rechazar o devolver.
- (Opcional) Sugerencia de optimización de costos por destino.

### 3.4 Ocupación y revisión en horario laboral
- Ocupado desde `fecha_hora_salida` hasta `fecha_hora_regreso + horas_revision` (por defecto 4 h **laborales**).
- Horario laboral configurable por día; por defecto L-V 07:00-12:00 y 14:00-18:00; sábados, domingos y festivos de Colombia (tabla `festivo`, 2026-2027 precargados) no laborales.
- Casos de prueba obligatorios (`fn_sumar_horas_laborales` / `HorarioLaboralService::sumarHoras()`):
  1. Regreso jueves 21:00 → disponible viernes 11:00.
  2. Regreso viernes 17:00 → disponible lunes 10:00.
  3. Regreso 11:00 día laboral → disponible 17:00 (1 h hasta 12:00 + 3 h desde 14:00).
  4. Regreso la víspera de un festivo → se salta el festivo.
- Los bloqueos de mantenimiento también indisponen el vehículo.

### 3.5 Reservas de Servicios Generales
Quedan aprobadas automáticamente (`reservas_sg_requieren_aprobacion = false`) y ocupan vehículos de inmediato. Las alertas deben indicar que el bloqueo viene de Servicios Generales.

### 3.6 Transporte externo
Contratos con proveedor, número, objeto, valor, vigencia y `activo`. La opción "externo" solo aparece con un contrato activo que cubra las fechas; entonces siempre se puede seleccionar.

### 3.7 Tutorías y supervisiones
Visitas de un docente a estudiantes en práctica. Nunca usan vehículos institucionales ni validan flota. El medio (aéreo/terrestre) es informativo. Mismo flujo de aprobación. Alerta informativa si el docente tiene otra tutoría o salida cruzada.

## 4. Catálogo oficial (seed obligatorio)

1. **Facultad de Ciencias Administrativas, Contables y Económicas (FACE):** Administración de Empresas; Administración de Empresas Turísticas y Hoteleras; Comercio Internacional; Contaduría Pública; Economía.
2. **Facultad de Ciencias de la Salud:** Enfermería; Fisioterapia; Instrumentación Quirúrgica.
3. **Facultad de Bellas Artes:** Licenciatura en Artes; Música.
4. **Facultad de Ciencias Básicas:** Microbiología.
5. **Facultad de Derecho, Ciencias Políticas y Sociales:** Derecho; Psicología; Sociología.
6. **Facultad de Ciencias de la Educación:** Lic. en Ciencias Naturales y Educación Ambiental; Lic. en Español e Inglés; Lic. en Literatura y Lengua Castellana; Lic. en Matemáticas; Lic. en Educación Física, Recreación y Deportes.
7. **Facultad de Ingenierías y Tecnologías:** Ingeniería Agroindustrial; Ingeniería Ambiental y Sanitaria; Ingeniería Electrónica; Ingeniería de Sistemas.

Notas: `programa.nivel` ∈ {pregrado, especializacion, maestria}; relación salida–programa N:M; asignaturas y docentes sin lista oficial (se crean desde el formulario con detección de duplicados sin tildes ni mayúsculas); departamentos de Colombia con `region_caribe` y ciudades iniciales tomadas de los Excel.

## 5. Datos de los formularios

### 5.1 Salida
Periodo activo; facultad (deducida); programas (múltiple, limitado a los del jefe); asignaturas (múltiple, crear); ciudades (múltiple); lugar (obligatorio); n.º estudiantes (> 0); docentes (múltiple, ≥ 1, cuentan para capacidad); objetivo (obligatorio); una o varias fechas (salida/regreso, regreso > salida); duración calculada ("8 horas" o "3 días – 2 noches"); ¿requiere transporte institucional?; tipo de transporte (`propio`/`externo`/`ninguno`); conductor adicional (calculado, solo lectura); observaciones predeterminadas (múltiple, algunas con valor); observación libre.

### 5.2 Tutoría
Periodo activo; programa (uno del jefe); asignatura (crear); docente (uno); ciudades (múltiple); lugar; estudiantes supervisados (nombre + identificación opcional, mínimo uno); fecha salida/regreso (hora opcional); duración calculada en días, ajustable en pasos de 0,5; medio (`aereo`/`terrestre`); observaciones predeterminadas + libre.

### 5.3 Observaciones predeterminadas
**Salidas:** 1) Activar póliza de estudiantes y docente(s). 2) Se requiere bus institucional. 3) No se requiere bus institucional; cada persona debe llegar al sitio. 4) El costo de la actividad lo asume cada estudiante. 5) Se requieren viáticos para N docente(s) *(entero)*. 6) Apoyo de transporte y viáticos al docente. 7) Actividad en el día y horario de clase. 8) Pago de inscripción por estudiante: $____ *(moneda COP)*.

**Tutorías:** 1) Verificar y realizar seguimiento al desarrollo de las prácticas. 2) Tiquetes aéreos y viáticos. 3) Tiquetes aéreos, transporte intermunicipal y viáticos. 4) Transporte terrestre y viáticos.

Reglas: las opciones 2 y 3 de salidas son mutuamente excluyentes y se sincronizan con "¿Requiere transporte institucional?". Se derivan `requiere_poliza`, `num_docentes_viaticos` e `inscripcion_por_estudiante`. El Excel concatena el texto de las observaciones (con valores) + la libre.

## 6. Requerimientos funcionales

| ID | Descripción |
|---|---|
| RF01 | Inicio/cierre de sesión, recuperación y cambio de contraseña |
| RF02 | CRUD de usuarios con rol y programas (admin) |
| RF03 | CRUD de catálogos: periodos, facultades, programas, asignaturas, docentes, departamentos, ciudades, observaciones, festivos, horario laboral y parámetros |
| RF04 | Registrar, editar, cancelar y consultar salidas con alertas en tiempo real |
| RF05 | Registrar, editar, cancelar y consultar tutorías |
| RF06 | Bandeja de Vicerrectoría con filtros, detalle con alertas y competidores, aprobar/rechazar/devolver, asignación con sugerencia |
| RF07 | Gestión de flota: vehículos, capacidades y bloqueos |
| RF08 | Reservas de Servicios Generales |
| RF09 | Contratos de transporte externo (activar/desactivar) |
| RF10 | Calendario de ocupación (mes, semana, lista) con franja de revisión |
| RF11 | Notificaciones internas y por correo (nueva solicitud, aprobada/rechazada/devuelta, aprobada con vehículo/cancelada a SG) |
| RF12 | Exportar a Excel con formato oficial (salidas y tutorías) |
| RF13 | Comparativo de salidas por facultad/programa entre dos periodos |
| RF14 | Panel de inicio por rol |
| RF15 | Vista imprimible/PDF de salida aprobada |
| RF16 | Auditoría consultable (admin) |
| RF17 | *(Opcional)* Optimización de costos |
| RF18 | *(Opcional)* Importador de Excel históricos con pantalla de revisión |

## 7. Requerimientos no funcionales

| ID | Descripción |
|---|---|
| RNF01 | Despliegue en servidor UPC (PHP 8.2+, MySQL 8); Supabase solo para pruebas |
| RNF02 | Concurrencia segura: imposible asignar el mismo vehículo en rangos solapados |
| RNF03 | Responsive y accesible |
| RNF04 | Todo lo variable es configurable sin tocar código |
| RNF05 | Seguridad: hash de contraseñas, control por rol en servidor, CORS restringido, secretos en `.env` |
| RNF06 | Calidad de datos: sin fechas en texto libre; catálogos con selectores |
| RNF07 | Zona America/Bogota; dd/mm/aaaa con hora 12 h a. m./p. m. |
| RNF08 | Pruebas automatizadas de reglas críticas en ambos backends |

## 8. Criterios de aceptación

1. Con 3 vehículos ocupados por salidas **aprobadas** del 4 al 6 de nov., una solicitud del 5 al 8 muestra alerta roja con detalle de quién ocupa; si solo estuvieran **registradas**, alerta amarilla y no roja.
2. Si dos solicitudes compiten por el último bus y se aprueba la primera, la segunda con transporte propio **falla** con mensaje claro.
3. Regreso jueves 21:00 → disponible viernes 11:00.
4. Medellín → conductor adicional; Santa Marta → no.
5. 100 personas excede la flota; 76 necesita 2 vehículos.
6. Sin contrato activo no aparece "externo"; al activarlo, aparece.
7. Las tutorías nunca consultan ni ocupan la flota.
8. Un jefe no ve ni edita solicitudes de programas ajenos (verificado en servidor).
9. El Excel exportado tiene exactamente las columnas y encabezados oficiales.
10. El mismo frontend funciona con `VITE_BACKEND=supabase` y `php`, y las pruebas pasan en ambos.
