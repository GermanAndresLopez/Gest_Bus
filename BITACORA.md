# Bitácora del proyecto – Sistema de Salidas, Tutorías y Transporte UPC

## Estado actual
- Fase en curso: frontend (Fases 2–7) con la migración a shadcn/ui **terminada**: `npm run typecheck` y `npm run build` pasan (2026-12-13). Falta revisión visual por rol y probar el flujo completo (#70). El usuario ejecuta las instalaciones.
- Backend activo para pruebas: Supabase en la nube (validado por API, ver entradas del 2026-12-09)
- Librería de UI: **shadcn/ui (Tailwind + Radix)** desde 2026-12-09 (antes MUI), con criterios de diseño de Apple (HIG)
- Último cambio: 2026-12-13 – Migración terminada y pasada Apple (HIG) en todo el frontend; ver entradas del 2026-12-13
- ⚠️ El SQL no se pudo ejecutar en esta máquina (sin `psql`, Docker ni Supabase CLI). Ver pendiente #60: hay que correr migraciones, seed y pruebas y corregir lo que falle antes de dar la Fase 1 por validada.

## ⚠️ POR HACER ANTES DE CONTINUAR: instalar y correr (nada de esto se ha ejecutado)
1. **Supabase:** `supabase start && supabase db reset && supabase/tests/ejecutar.ps1` → corregir lo que falle (#60).
2. **Frontend:** `cd frontend && npm install && npm run typecheck && npm run build` → corregir errores (#69); luego `npm run dev` y probar el flujo completo (#70).
3. **PHP (en un PHP 8.2+; el de XAMPP es 8.0 y no sirve para Laravel 11):** `cd backend-php && composer install`, `cp .env.example .env`, `php artisan key:generate`, cargar `mysql/schema.sql` y `mysql/seed-catalogos.sql`, `php artisan usuarios:crear-admin correo@ejemplo.edu.co`, `php artisan serve`, y luego `node backend-php/tests/flujo-http.mjs` (#43, #49). La lógica ya se verifica sin Laravel con `php backend-php/tests/Integration/flujo.php` (necesita MariaDB/MySQL local).
4. **Migración:** `scripts/migrar-supabase-a-mysql` (#52), solo cuando 1 y 3 estén verdes.
Claude no ejecuta instalaciones: las corre el usuario y pega los errores.

## Aclaraciones de negocio vigentes
- **Solo una salida APROBADA aparta vehículo; las solicitudes `registrada` no bloquean la flota.** El registro no garantiza el vehículo: lo garantiza la aprobación.
- Las horas de revisión posteriores al regreso (por defecto 4) se cuentan **solo en horario laboral** (L-V 07:00-12:00 y 14:00-18:00, sin festivos). Supuesto por confirmar (S1).
- Las tutorías y supervisiones (aéreas o terrestres) **nunca** usan vehículo institucional ni pasan por validación de flota.
- Capacidad útil por vehículo (Bus 1 = 40, Bus 2 = 40, Buseta = 27; total 107) es configurable y deja cupo para docentes y tutores.
- Conductor adicional: se activa si alguna ciudad de destino está en un departamento con `region_caribe = false`.
- Reservas de Servicios Generales quedan aprobadas automáticamente (parámetro `reservas_sg_requieren_aprobacion = false`). Supuesto (S2).
- Si no hay cupo ni contrato, se permite registrar la solicitud sin transporte para revisión (parámetro `permitir_registro_sin_cupo = true`). Supuesto (S3).
- El transporte externo solo se ofrece si existe un contrato `activo = true` con vigencia que cubra las fechas.
- Toda regla crítica se valida en el servidor; el frontend solo ayuda al usuario.
- Todo cambio en el modelo de datos se refleja en ambos backends (Supabase y PHP/MySQL).

## Convenciones de la capa de servidor (Fase 1) — aplican también al backend PHP
- **Escrituras por RPC:** los jefes NO escriben directo en `salida`/`tutoria`; usan `fn_guardar_salida` / `fn_guardar_tutoria` (atómicas, validan en servidor). Las políticas RLS de escritura directa son solo para `admin` (y catálogos/flota). En PHP equivale a `POST/PUT /salidas` que ejecutan la misma validación.
- **Errores de negocio:** `RAISE EXCEPTION 'CODIGO: mensaje en español'`. El código es lo previo a `:` (`SIN_CUPO`, `ESTADO_INVALIDO`, `COMENTARIO_OBLIGATORIO`, `SIN_CONTRATO_ACTIVO`, `PROGRAMA_NO_PERMITIDO`, `FECHAS_INVALIDAS`, `VALIDACION`, `NO_AUTORIZADO`, `NO_ENCONTRADO`, `CAPACIDAD_INSUFICIENTE`, `VEHICULO_INVALIDO`, `TRANSPORTE_REQUERIDO`, `OBSERVACIONES_EXCLUYENTES`, `OBSERVACION_TRANSPORTE_INCONSISTENTE`, `BLOQUEO_CONFLICTO`, `SIN_PERIODO_ACTIVO`, `TIPO_INVALIDO`). Los mismos códigos viajan en la API PHP (`codigo`).
- **Ocupación:** una asignación cubre `[salida, regreso + horas_revision laborales)`; la competencia (alerta amarilla) y la disponibilidad usan esa misma ventana. Los cruces de facultad (alerta azul) comparan por **día calendario** (hora de Bogotá).
- **Funciones internas** (`fn_ocupaciones`, `fn_asignar_vehiculos`, `fn_sugerir_vehiculos`, `fn_contrato_para`, `fn_cambiar_estado_revision`, `fn_notificar_*`, `fn_parametro*`, `fn_fmt_fecha`, `fn_descripcion_salida`) NO se conceden a `authenticated`; solo la API y los helpers de RLS (ver migración 013). **Si se agrega una función en una migración posterior, volver a revocar/conceder**: Supabase otorga EXECUTE por defecto.
- **`observacion_predefinida.clave`** (columna nueva respecto al prompt): identificador estable (`poliza`, `bus_institucional`, `sin_bus`, `viaticos_docentes`, `inscripcion`, …) para derivar campos y validar exclusiones sin depender del texto. El texto usa el marcador `{valor}` (la exportación Excel debe reemplazarlo).
- Usuarios: el rol se lee de `raw_app_meta_data` (no de `user_metadata`, editable por el usuario). Sin rol en app_metadata el perfil queda **inactivo**. Registro público desactivado en `supabase/config.toml`.

## Decisiones de arquitectura (Fase 0)
- Monorepo con `frontend/`, `supabase/`, `backend-php/`, `mysql/`, `docs/`, `scripts/` (estructura de la sección 6.1 del prompt).
- Capa de datos del frontend desacoplada por interfaces (`data/contratos.ts`) con dos implementaciones, elegidas por `VITE_BACKEND`.
- Portabilidad PG ↔ MySQL: UUID en todas las tablas, sin ENUM nativos (VARCHAR + CHECK), fechas en UTC, sin arrays/JSONB salvo `auditoria.detalle`, nombres idénticos en ambos motores.
- Librería de UI: **shadcn/ui** (Tailwind + Radix). Reemplazó a MUI el 2026-12-09 por decisión del usuario.

## Registro de cambios

### [2026-12-13] Pulido «sutil premium», Configuración, orden por fecha y estadísticas — typecheck y build OK; pendiente revisión visual
- **Configuración** (menú de usuario → «Configuración», `componentes/PanelConfiguracion.tsx`, estado en `contexto/Preferencias.tsx`, guardado en `localStorage` clave `upc.preferencias`): Tema claro/oscuro/sistema (por defecto claro), Tamaño de texto (normal/grande/extra: escala `font-size` de `<html>`, todo está en rem), Reducir movimiento (independiente del SO), Daltonismo (éxito azul, aviso ámbar, info violeta, error bermellón; los estados además llevan ícono y texto). Un script en `index.html` aplica las preferencias antes de pintar. Se restauró el bloque `.dark` en `index.css` (reemplaza la decisión previa «siempre claro»: ahora claro es el valor por defecto, oscuro es opcional).
- **Orden por fecha:** `lib/orden.ts` (`useOrden`, `compararProximas`) + `componentes/CabeceraOrden.tsx` (cabeceras clicables con `aria-sort`). Por defecto «próximas primero»: de hoy en adelante, de la más cercana a la más lejana; las pasadas al final (de la más reciente a la más antigua); sin fecha, al final. Aplicado en Salidas, Tutorías, Reservas SG, Contratos (por fecha de fin), Auditoría y Bloqueos de vehículos.
  - **Excepción deliberada — Bandeja de aprobación:** conserva por defecto el orden de llegada (más antigua primero) porque es la prioridad al competir por vehículos (regla de negocio). Se puede ordenar por «Fechas» con el encabezado. `DetalleAprobacion` (competidores) no cambia.
- **Estadísticas** (`paginas/reportes/Estadisticas.tsx`, primera pestaña de «Reportes y exportación»): indicadores, salidas por mes, por estado, por programa, por facultad, destinos y tipo de transporte. Se calcula en el cliente con lo que RLS ya expone; **sin cambios de backend**. Vicerrectoría y admin ven todo; `jefe_departamento` entra a `/reportes` solo con Estadísticas (sin exportaciones) y filtradas a `usuario.programas`.
  - [ ] Pendiente validar con datos reales que RLS del jefe devuelva sus salidas/tutorías en `salidas.listar`/`tutorias.listar` y que el filtro por programas coincida con su alcance.
- **Pulido visual:** sombras en capas (`--sombra-1..3`, `shadow-s1/s2/s3`), entrada de página y escalonada (`.entra`, `.escalona`, solo transform/opacity), barras que crecen, tarjetas con elevación al pasar el cursor (solo con puntero fino), botón primario con realce, indicador de ítem activo en el menú, velo de marca en el fondo, títulos más expresivos.
- **Pasada Apple (principios + animación):** materiales translúcidos (`.material`: blur + saturación en cabecera y barra inferior; sólidos con `prefers-reduced-transparency` y `prefers-contrast: more`), menús/popovers/selects/tooltips nacen desde su disparador (`transform-origin` de Radix), interruptor y pestañas móviles con resorte leve (`--spring`, solo gestos con inercia; el resto ease-out sin rebote), filas móviles con escala al pulsar, cifras que cuentan hasta su valor (`hooks/useContador`), cambio de tema con fundido de colores (280 ms). Todo respeta «Reducir movimiento» y el ajuste del sistema.
- **Corrección (parpadeo/vibración al cargar o cambiar de pestaña):** se quitó la animación de toda la página al cambiar de ruta (remontaba el contenido), las entradas escalonadas ahora son solo desvanecido sin desplazamiento, y se eliminó el conteo animado de cifras y el crecimiento de barras (cambiaban el ancho/alto en cada montaje). **Acentos de color:** `lib/acentos.ts` + tokens `--ac-*` (azul, violeta, ámbar, cian, rosa; claros y oscuros). Cada grupo del menú tiene su color (Solicitudes azul, Flota cian, Reportes violeta, Administración rosa); el encabezado de página muestra la ficha de color de su sección; `EstadoChip` lleva punto de color + texto; indicadores con borde superior y ficha de color; secciones con punto de color; gráficas con un tono por gráfica.
- **Corrección (vibración al elegir una opción del menú):** el `Suspense` de `App.tsx` envolvía toda la aplicación, así que al cargar una página (lazy) desaparecía y reaparecía el menú entero. Se añadió otro `Suspense` dentro de `LayoutApp` (solo el contenido) con esqueleto de carga. `Cargando` ahora tiene dos formas (`lista`: filtros + tabla; `panel`: tarjetas + dos listas). Se anuló el relleno que Radix añade a `<body>` al abrir menús (chocaba con `scrollbar-gutter: stable`). **Inicio:** tarjetas de cifras neutras y tipográficas (sin color), con «Requiere atención» en texto cuando corresponde.
- **Corrección (vibración al cargar):** era el pulso de opacidad (`animate-pulse`) de los esqueletos, que animaba todos a la vez. `Skeleton` ahora es un bloque estático (`bg-foreground/[0.07]`). Confirmado por el usuario: ya no vibra.
- [ ] Revisión visual en claro/oscuro/daltonismo/texto extra grande, y probar en móvil. Borrar `frontend/.respaldo-ui-2026-12-13/` cuando se valide.

### [2026-12-13] Rediseño híbrido (shadcn oficial + gestos Apple) — escrito, typecheck y build OK; pendiente revisión visual
- **Por qué:** la migración MUI→shadcn conservó la estructura vieja (barra verde + drawer, tablas tintadas) con componentes imitados a mano; el usuario pidió rediseño. **Decisiones del usuario:** opción C (híbrido), tipografía del sistema, marca sobria (verde UPC solo como acento), móvil para todos los roles, siempre en claro.
- **Hecho (escrito; NO verificado: faltan los `npm install` del usuario):**
  - `components/ui/*`: reemplazados por el código **oficial** de shadcn (registro `new-york`, Tailwind 3), con rutas `@/registry/...` reescritas a `@/components/ui/...`. Se conservan los extras del proyecto sobre ellos: variantes `success|warning|info|muted` (Badge), `info|success|warning` + `role` según gravedad (Alert), `warning` + tamaños táctiles `fine:` + `active:scale` (Button), 16 px en campos táctiles, switch tipo iOS. Nuevos: sidebar, breadcrumb, drawer, skeleton, separator, avatar, scroll-area, collapsible, toggle(-group); hook `hooks/use-mobile.tsx`. `sonner.tsx` se mantiene propio. Respaldo de los antiguos en `frontend/.respaldo-ui-2026-12-13/` (borrar cuando se valide).
  - Tema neutro zinc en `index.css` (+ variables `--sidebar-*`, colores `sidebar` en Tailwind); verde UPC solo en `--primary`.
  - Nuevo marco: `componentes/LayoutApp.tsx` + `componentes/layout/{navegacion,BarraLateral,BarraInferior,Migas}`: sidebar oficial colapsable agrupado (Inicio, Solicitudes, Flota, Reportes, Administración), cabecera ligera con migas, **barra de pestañas inferior en móvil** (4 destinos por rol + «Más» que abre el menú completo). Se eliminó `lib/estilos.ts`.
  - `componentes/Modal.tsx`: diálogo en escritorio / **hoja inferior (Drawer) en móvil**, usado en los formularios de Usuarios, Contratos, Vehículos, Reservas y Catálogos. `Cargando` y las tablas usan **esqueletos**.
- **Dependencias nuevas en `package.json` (el usuario debe correr `npm install`):** `vaul`, `@radix-ui/react-{avatar,collapsible,scroll-area,separator,toggle,toggle-group}`.
- **Páginas rediseñadas (2026-12-13, tras el `npm install` del usuario; `typecheck` y `build` pasan):**
  - Patrones nuevos en `Comunes.tsx`: `Seccion` (tarjeta con título, descripción y acciones), `Dato`, `FilasCargando`; `OpcionCaja.tsx` (opción seleccionable en caja, ≥ 44 pt, resaltada en verde al marcar).
  - **Inicio:** tarjetas de indicadores con ícono + dos secciones. **Listas/Bandeja:** filtros dentro de una tarjeta, «Limpiar filtros». **Detalles (salida, tutoría, aprobación):** `ResumenSalida`/`ResumenTutoria` reorganizados en secciones (datos y observaciones a la izquierda; fechas, transporte y registro a la derecha).
  - **Formularios de salida y tutoría:** secciones con descripción, control segmentado Sí/No para «¿Requiere transporte?», tipo de transporte y observaciones como cajas seleccionables, barra de acciones fija (en móvil queda sobre la barra inferior).
  - **Aprobación:** vehículos como cajas, sección «Decisión» y barra de acciones fija (Rechazar a la izquierda, Aprobar primario).
  - **Vehículos:** bloqueos como sección con su acción. **Catálogos:** menú vertical en escritorio / selector en móvil (antes pestañas).
- **Pendiente:** revisión visual del usuario (escritorio y móvil); pulir lo que no guste; borrar `frontend/.respaldo-ui-2026-12-13/` cuando se valide; `ImprimirSalida` y las pantallas de acceso no se tocaron.

### [2026-12-13] Pasada Apple (HIG) sobre todo el frontend
- **Alcance:** primitivas de `components/ui`, `index.css`, `tailwind.config.js`, `index.html`, layout, campanita, auth, salidas, tutorías, aprobaciones, flota y las 7 páginas migradas ese día. `typecheck` y `build` pasan. **No verificado:** nada visto en pantalla ni en un teléfono real (ver pendientes).
- **Accesibilidad:**
  - Controles de 44 pt al tacto y 36 pt con mouse: variante Tailwind `fine:` (`@media (pointer: fine)`) en Button, Input, Select, Checkbox, Radio, ítems de menú; filas de checkbox/radio de ≥ 44 pt con la etiqueta clicable entera; botones de cerrar de diálogo/panel con área de 44 pt.
  - Campos con 16 px en táctil (iOS no hace zoom al enfocar); `inputMode`/`autoCapitalize` en correo y números.
  - Foco: anillo azul (`--ring`, 5,7:1 sobre blanco; el ámbar anterior no llegaba a 3:1); en la barra verde el anillo usa el color del texto. Borde de campos ≥ 3:1. Insignia de advertencia `33 100% 32%` (era 38 %: 3,9:1 → 5,2:1 con texto blanco; cálculo a mano).
  - `Alert`: `role="alert"` solo en errores; el resto `role="status"` (antes todo interrumpía al lector de pantalla).
  - Filas de tabla clicables ahora tienen un `<Link>` real (teclado/lector); notificaciones sin leer con punto + texto oculto «Sin leer», no solo negrita; textos ≥ 11 pt.
- **Adaptación:** **siempre en claro** por decisión del usuario (2026-12-13): `color-scheme: light`, sin modo oscuro (se quitó el bloque `prefers-color-scheme: dark`; es una desviación consciente de la guía de Apple), `prefers-contrast: more`, `prefers-reduced-transparency`, `viewport-fit=cover` + áreas seguras, `min-h-dvh`, `theme-color` por apariencia, hover solo con dispositivos que lo soportan (`hoverOnlyWhenSupported`).
- **Familiaridad / claridad:**
  - Salidas, tutorías y bandeja pasan a **lista agrupada bajo `md`** (`ListaMovil`) y tabla desde `md`.
  - Barra superior translúcida (`.material`); acciones de los formularios fijas abajo en móvil.
  - Interruptor estilo iOS (44×24); Vehículos usa switch; títulos con seguimiento negativo; sin abreviaturas («Estudiantes», «2 conductores», «Capacidad útil»); «Cancelar» ambiguo → «Cancelar solicitud» / «Cancelar tutoría».
- **Decisiones no aplicadas (a propósito):** el diálogo sigue centrado también en móvil (Apple usaría una hoja inferior; es un cambio mayor, queda como mejora); las tablas de Reservas, Contratos, Usuarios, Catálogos y Auditoría conservan scroll horizontal en móvil por ser de back-office.

### [2026-12-13] Migración a shadcn/ui terminada + criterios de diseño de Apple
- **Qué se hizo:** se reescribieron las 7 páginas que seguían en MUI: `admin/Auditoria`, `admin/Catalogos`, `admin/Usuarios`, `contratos/Contratos`, `flota/CalendarioFlota`, `Inicio`, `reportes/Reportes`. `grep "@mui|@emotion" frontend/src` queda vacío. Se quitó `"check"` de `package.json` (no se usaba).
- **Verificado:** `npm run typecheck` y `npm run build` pasan. **No verificado:** nada se ha visto en pantalla ni probado en el navegador.
- **Criterios de Apple aplicados (HIG + guía de Emil Kowalski):**
  - Nuevo `componentes/BotonIcono.tsx`: todo control de solo ícono lleva `aria-label` + tooltip y área táctil de 44 pt (36 pt con puntero fino).
  - Los estados nunca van solo en color: siempre hay texto (Badge "Vigente", "Activo"…). Colores del calendario con contraste ≥ 4,5:1 sobre texto blanco (se oscureció el naranja `#ef6c00` → `#b34700` y el cian `#00838f` → `#00696f`).
  - Cifras con `tabular-nums`; tarjetas de Inicio y filas de salidas enteras como enlace (área de toque grande); secciones agrupadas tipo lista de iOS.
  - Catálogos: las secciones se muestran todas (envuelven en varias líneas) en vez de un scroll horizontal oculto; switches para booleanos (en vez de checkboxes); la opción `''` de un select (p. ej. "No pide valor") se muestra como opción "sin selección" porque Radix no admite valores vacíos.
  - Movimiento solo donde informa: giro del chevron y desplazamiento de 2 px en enlaces, ≤150 ms con `ease-out`; `prefers-reduced-motion` ya se respeta en `index.css`.
  - Tipografía: se antepone la fuente del sistema Apple (`-apple-system`, `SF Pro Text`) en `tailwind.config.js`.
- **Pendiente:** revisión visual por rol (incluida `ImprimirSalida`), probar `Selectores` (crear/múltiple) y `SelectSimple` con "Todos", y la prueba de flujo completo (#70). Correr `npm install` para sincronizar `package-lock.json` tras quitar `check`.

### [2026-12-08] Fases 8–9 – PHP/MySQL y despliegue (parcial)
- **Qué se hizo:** `mysql/schema.sql` (equivalente al de PG), `HorarioLaboralService` + `HorarioLaboralServiceTest` (mismos casos que el SQL), `composer.json`, `phpunit.xml`, script de migración, `docs/despliegue.md`.
- **Decisión:** sin exclusion constraint en MySQL, la no-superposición de vehículos depende de `SELECT … FOR UPDATE` en `AprobacionService` (documentado). `asignatura`/`docente` llevan `nombre_normalizado` calculado por la app en vez de `unaccent`.
- **Superado el 2026-12-09:** lo que aquí se dejó pendiente (Laravel, servicios, endpoints, `data/php`, paridad) se hizo después; ver la entrada "Fase 8 – Backend PHP/MySQL" arriba.

### [2026-12-08] Fases 2–7 – Frontend (MUI) escrito, sin compilar
- **Qué se hizo:** frontend con Vite + React + TS + MUI: autenticación y ruteo por rol, administración (usuarios, catálogos, auditoría), salidas (formulario con alertas en tiempo real, lista, detalle, impresión), tutorías, bandeja y detalle de aprobación (competidores, sugerencia de vehículos, aprobar/rechazar/devolver), calendario de flota (FullCalendar con franja de revisión), vehículos y bloqueos, reservas de Servicios Generales, contratos, reportes (Excel oficial de salidas y tutorías + comparativo) y panel de inicio por rol.
- **Archivos nuevos en esta sesión:** `componentes/ResumenTutoria.tsx`, `paginas/tutorias/*`, `paginas/aprobaciones/*`, `paginas/flota/*`, `paginas/contratos/Contratos.tsx`, `paginas/reportes/Reportes.tsx`, `reportes/excel.ts`, `paginas/Inicio.tsx`.
- **Decisiones y por qué:**
  - Solo Vicerrectoría aprueba reservas de SG (lo exige `fn_aprobar_reserva_sg`); Servicios Generales y admin las crean y cancelan.
  - Tutorías: fechas por día; salida a las 00:00 y regreso a las 23:59:59 de Bogotá; la duración es automática hasta que se ajusta a mano.
  - Excel generado en el navegador con ExcelJS (carga diferida) para que sirva con ambos backends.
- **Paridad Supabase ↔ PHP/MySQL:** `data/php/index.ts` sigue sin implementar (Fase 8, #50).
- **Impacto / pendiente:** #69 y #70 (abajo). Nada del frontend se ha compilado todavía.

### [2026-12-08] Fase 1 – Base de datos en Supabase
- **Qué se hizo:** 13 migraciones (tablas, constraints, índices, exclusion constraint, funciones, triggers, RLS, vista y permisos), `seed.sql` con catálogo oficial y casos de ejemplo, 5 pruebas SQL con aserciones, Edge Function de correo, `config.toml` y `.env.example`.
- **Archivos:**
  - `supabase/migrations/20261208000001_catalogos.sql` … `…000013_rls_vistas_permisos.sql` (creados)
  - `supabase/seed.sql`, `supabase/config.toml`, `supabase/.env.example` (creados)
  - `supabase/functions/enviar-correo/index.ts` (creado)
  - `supabase/tests/_helpers.sql`, `01_horario_laboral.test.sql`, `02_alertas.test.sql`, `03_aprobacion.test.sql`, `04_guardar_salida.test.sql`, `05_seguridad_rls.test.sql`, `ejecutar.sh`, `ejecutar.ps1` (creados)
  - `docs/api.md`, `docs/modelo-datos.md` (modificados para reflejar lo implementado)
  - `.gitignore` (creado)
- **Decisiones y por qué:**
  - Escrituras de jefes solo por RPC `fn_guardar_*` (atómicas y validadas en servidor, criterio 8). RLS directa solo `admin`.
  - Se agregaron funciones no listadas en el prompt: `fn_guardar_salida`, `fn_guardar_tutoria`, `fn_alertas_tutoria`, `fn_detalle_aprobacion` (alertas + competidores + sugerencia para la pantalla de aprobación), `fn_aprobar_tutoria`, `fn_guardar_reserva_sg`, `fn_aprobar_reserva_sg`, `fn_cancelar_reserva_sg`, `fn_contrato_vigente`. `fn_rechazar/devolver/cancelar` reciben `p_tipo` (`salida`|`tutoria`).
  - `fn_disponibilidad` recibe los rangos como `jsonb` (supabase-js no pasa bien arreglos de `tstzrange`); JSON solo en parámetros de RPC, no en tablas.
  - Doble protección contra doble asignación: bloqueo ordenado `FOR UPDATE` de los vehículos + exclusion constraint `btree_gist`. Los bloqueos de mantenimiento se verifican en la función y en un trigger (`BLOQUEO_CONFLICTO`).
  - La sugerencia de vehículos prueba todas las combinaciones (máscara de bits; la flota es de 3) y elige el menor número de vehículos y, a igualdad, la capacidad más ajustada.
  - El contrato de ejemplo se siembra **inactivo** para poder demostrar el mensaje "No hay contrato de transporte externo activo".
  - Tutorías: sin ninguna relación con la flota (ni columnas ni consultas).
- **Paridad Supabase ↔ PHP/MySQL:** solo Supabase → ver pendientes #43–#51 y #63.
- **Impacto / lo que esto deja pendiente:** #60–#68 (abajo).

### [2026-12-08 22:50] Fase 0 – Bitácora y documentación base
- **Qué se hizo:** se creó la bitácora (este archivo) con el checklist completo de pendientes de todas las fases, el README base y los cuatro documentos de `docs/` (requerimientos, modelo de datos con ER en Mermaid, casos de uso en Mermaid y contrato de la API REST).
- **Archivos:** `BITACORA.md` (creado), `README.md` (creado), `docs/requerimientos.md` (creado), `docs/modelo-datos.md` (creado), `docs/casos-de-uso.md` (creado), `docs/api.md` (creado).
- **Decisiones y por qué:**
  - El contrato de la API (`docs/api.md`) se define desde ahora porque es la fuente de verdad que deben cumplir tanto `data/supabase/*` (vía RPC/tablas) como `data/php/*` (vía REST). Así se evita divergencia entre backends.
  - Se añadieron a `modelo-datos.md` los campos auxiliares `ocupado_desde/ocupado_hasta` (calculados) y se aclaró que `salida.num_docentes` se deriva de `salida_docente`.
  - La tabla de usuarios se llama `perfil` en Supabase (ligada a `auth.users`) y `usuarios` en MySQL, como indica el prompt; la API oculta la diferencia. Es la única excepción a "nombres idénticos" en ambos motores.
  - Se separó `bloqueo_vehiculo` de `asignacion_vehiculo` porque el exclusion constraint de PG no cubre bloqueos; su verificación va dentro de la función de aprobación (y en `DisponibilidadService` en PHP).
- **Paridad Supabase ↔ PHP/MySQL:** solo documentación; ambos backends parten del mismo modelo y contrato.
- **Impacto / lo que esto deja pendiente:** todas las fases siguientes (ver checklist).

## Pendientes / lo que falta

### Fase 1 – Base de datos en Supabase
> Estado: **escrito el 2026-12-08, sin ejecutar** (ver #60). Se marcan `[x]` como "escrito"; la validación real queda en #60.

- [x] #1 Migración de catálogos y configuración (`…000001`)
- [x] #2 Migración de usuarios (`perfil`, `usuario_programa`, trigger sobre `auth.users`) (`…000002`)
- [x] #3 Migración de salidas y tablas puente (`…000004`)
- [x] #4 Migración de tutorías (`…000005`)
- [x] #5 Migración de flota (`vehiculo`, `contrato_transporte` en `…000003`; `reserva_sg`, `asignacion_vehiculo`, `bloqueo_vehiculo` en `…000006`)
- [x] #6 Migración de soporte (`notificacion`, `auditoria`) (`…000007`)
- [x] #7 Constraints e índices (dentro de cada migración)
- [x] #8 Exclusion constraint `btree_gist` en `asignacion_vehiculo` (`…000006`)
- [x] #9 RLS en todas las tablas + vista `v_ocupacion_flota` + permisos de ejecución (`…000013`)
- [x] #10 `fn_sumar_horas_laborales` (`…000008`)
- [x] #11 `fn_disponibilidad`, `fn_alertas_salida`, `fn_sugerir_vehiculos`, `fn_contrato_vigente` (`…000009`)
- [x] #12 `fn_guardar_salida`, `fn_aprobar_salida`, `fn_rechazar`, `fn_devolver`, `fn_cancelar`, `fn_detalle_aprobacion` (`…000010`); tutorías y reservas SG (`…000011`)
- [x] #13 Triggers de auditoría, notificación, bloqueos y Realtime (`…000012`)
- [x] #14 `seed.sql` (15 salidas, 5 tutorías, reserva de SG, bloqueo, usuarios de prueba)
- [x] #15 Pruebas SQL 01–05 (horario laboral, alertas, aprobación, guardado, seguridad)
- [x] #16 Edge Function `enviar-correo` (SMTP por variables de entorno; sin credenciales solo notificación interna)
- [ ] #60 **Ejecutar migraciones + seed + pruebas** en Supabase real (`supabase start && supabase db reset && supabase/tests/ejecutar.ps1`) y corregir lo que falle. No se pudo en esta máquina.
- [ ] #61 Configurar el Database Webhook `notificacion` INSERT → `enviar-correo` (con cabecera `x-webhook-secret`) y definir SMTP (S7)
- [ ] #62 Edge Function de administración de usuarios (crear usuario con `app_metadata.rol` y programas) para RF02 — se hace en la Fase 2
- [~] #63 Paridad PHP de lo agregado en Fase 1: **hecha en `app/Services`** (`fn_guardar_*`, `fn_detalle_aprobacion`, sugerencia, reservas SG, `clave` de observaciones, num_docentes, bloqueos, periodo único, mismos códigos de error). Falta verificar por HTTP y con las pruebas SQL equivalentes (alertas/seguridad)
- [ ] #64 Cada migración futura que cree funciones debe repetir revoke/grant de la migración 013
- [ ] #65 La exportación Excel debe reemplazar el marcador `{valor}` de `observacion_predefinida.texto`
- [ ] #66 Notificaciones de reservas de SG (hoy no se generan; decidir si Vicerrectoría debe enterarse)
- [ ] #67 Confirmar departamento de "Río Seco" y "Las Palmitas" y agregarlos como ciudades (hoy solo van en el campo lugar)
- [ ] #68 Revisar el rendimiento de `fn_alertas_salida` con volumen real (cada llamada recalcula ventanas laborales; con ~100 salidas/periodo no debería ser problema)

- [ ] #69 Instalar dependencias, `npm run typecheck` y `npm run build` del frontend; corregir lo que falle
- [ ] #70 Probar el flujo completo (jefe → Vicerrectoría → Servicios Generales) contra Supabase real

### Fase 2 – Frontend base
- [x] #17 Proyecto Vite + React + TS, router, TanStack Query, RHF + Zod
- [x] #18 Elegir y registrar librería de UI
- [x] #19 Diseño institucional (variables CSS verde UPC, espacio para logo), alertas roja/amarilla/azul con texto
- [x] #20 Interfaces `data/contratos.ts`, fábrica `data/index.ts`, implementación `data/supabase/*`
- [x] #21 Autenticación (RF01) y ruteo por rol
- [x] #22 CRUD de catálogos y usuarios (RF02, RF03)

### Fase 3 – Salidas
- [x] #23 Formulario de salida con alertas en tiempo real (RF04)
- [x] #24 Listado, detalle, edición y cancelación
- [x] #25 Combobox "crear si no existe" para asignaturas y docentes, con detección de duplicados sin tildes ni mayúsculas
- [x] #26 Sincronización observaciones 2/3 ↔ `requiere_transporte_institucional`

### Fase 4 – Aprobaciones
- [x] #27 Bandeja de Vicerrectoría con filtros (RF06)
- [x] #28 Detalle con alertas y competidores ordenados por fecha de registro
- [x] #29 Sugerencia de vehículos y aprobación atómica
- [x] #30 Contratos de transporte externo (RF09)
- [x] #31 Notificaciones internas (Realtime) y por correo (RF11)

### Fase 5 – Flota y Servicios Generales
- [x] #32 Gestión de vehículos y bloqueos (RF07)
- [x] #33 Reservas de Servicios Generales (RF08)
- [x] #34 Calendario de ocupación con franja de revisión (RF10)

### Fase 6 – Tutorías
- [x] #35 Formulario, listado, detalle y flujo de aprobación (RF05)
- [x] #36 Alerta informativa de cruce por docente

### Fase 7 – Reportes
- [x] #37 Exportación Excel de salidas con formato oficial (RF12)
- [x] #38 Exportación Excel de tutorías con formato oficial (RF12)
- [x] #39 Comparativo por periodo (RF13)
- [x] #40 Vista imprimible / PDF de salida aprobada (RF15)
- [x] #41 Panel de inicio por rol (RF14)
- [x] #42 Auditoría consultable (RF16)

### Fase 8 – Backend PHP + MySQL
- [x] #43 Laravel 11 + Sanctum: bootstrap, config, rutas, middleware `rol`, controladores (**escritos y sin ejecutar**: Laravel exige PHP 8.2 y esta máquina tiene 8.0). Sin FormRequests/Policies: autorización y validación viven en `app/Services` (ver entrada del 2026-12-09)
- [x] #44 Esquema MySQL en `mysql/schema.sql` (probado en MariaDB 10.4: carga y pasa la prueba de integración). Sin migraciones Laravel: se instala con el .sql
- [x] #45 `mysql/seed-catalogos.sql` (catálogos reales generados desde Supabase, probado en MariaDB) + `php artisan usuarios:crear-admin`
- [x] #46 `HorarioLaboralService` + `HorarioLaboralServiceTest`: **11 casos verificados en PHP 8.0**
- [x] #47 `DisponibilidadService`, `AlertasService`, `AprobacionService`, `SalidaService`, `TutoriaService`, `ReservaService`: **verificados contra MariaDB** con `tests/Integration/flujo.php` (56 comprobaciones, incluida la segunda aprobación que se revierte)
- [x] #48 Sin triggers en MySQL: `Notificador` y `Auditoria` los llaman los servicios y controladores; polling de 60 s en el frontend
- [x] #49 Endpoints según `docs/api.md` (la forma real está en §14): escritos; **sin ejecutar por HTTP** (falta PHP 8.2 + Composer). Prueba lista: `backend-php/tests/flujo-http.mjs`
- [x] #50 `frontend/src/data/php/*`: typecheck OK; sin probar contra la API real
- [x] #51 Apache/Nginx y `.htaccess` en `docs/despliegue.md` y `backend-php/public/.htaccess`

### Fase 9 – Migración y despliegue
- [x] #52 (escrito, sin probar) Script `scripts/migrar-supabase-a-mysql/`
- [x] #53 (borrador en docs/despliegue.md) Guía de despliegue (requisitos, Apache/Nginx, `.env`, build, cron, backups)

### Fase 10 – Opcionales
- [ ] #54 Optimización de costos (RF17) – requiere S6
- [ ] #55 Importador de Excel históricos con pantalla de revisión (RF18)

### Transversales
- [ ] #56 Cargar listado oficial de asignaturas y docentes (S4)
- [ ] #57 Sustituir placas de ejemplo por las reales (S5)
- [ ] #58 Mantener `.env.example` documentado en frontend, supabase y backend-php
- [ ] #59 Verificar los 10 criterios de aceptación (sección 13 del prompt) en ambos backends

## Supuestos y preguntas para Vicerrectoría
- [ ] S1 Horario laboral exacto para la revisión de vehículos (se asumió L-V 07:00-12:00 y 14:00-18:00, sin festivos).
- [ ] S2 ¿Las reservas de Servicios Generales requieren aprobación? (se asumió que no).
- [ ] S3 ¿Se puede registrar una salida cuando no hay cupo ni contrato? (se asumió que sí, sin transporte, para revisión).
- [ ] S4 Lista oficial de asignaturas y docentes por programa.
- [ ] S5 Placas reales de los vehículos.
- [ ] S6 Costos o distancias por ciudad para la optimización.
- [ ] S7 Características del servidor de la UPC (versión de PHP y MySQL, Apache o Nginx, dominio, SMTP).
- [ ] S8 (nuevo) ¿Una salida con varias fechas ocupa el vehículo solo en cada rango o mantiene la reserva entre ellos? (se asumió: solo en cada rango, más su revisión).
- [ ] S9 (nuevo) Al sumar docentes a la capacidad, ¿se cuentan todos los docentes tutores o uno por vehículo? (se asumió: todos los docentes registrados).
- [ ] S10 (nuevo) ¿Las salidas de posgrado siguen el mismo flujo y los mismos jefes de departamento? (se asumió que sí).
- [ ] S11 **Inconsistencia en el prompt:** el criterio 5 dice que "100 personas excede la flota", pero la capacidad útil total es 40+40+27 = **107**, así que 100 personas caben (ocupando los 3 vehículos). Se implementó la regla tal como está escrita (excede si personas > capacidad útil total) y el seed/pruebas usan 111 personas para "excede" y 100 para "ocupa toda la flota". Confirmar si se pretendía otra cifra o contar solo estudiantes.
- [ ] S12 Fechas reales del periodo 2026-2 (se sembró 03/08/2026 – 18/12/2026) y de 2025-2 / 2026-1.
- [ ] S13 Una salida con transporte institucional pero sin cupo y sin contrato se guarda con `requiere_transporte_institucional = true` y `tipo_transporte = 'ninguno'` (= "sin transporte asignado, para revisión"), no con `requiere = false`. Así Vicerrectoría ve que sigue necesitando vehículo y la salida cuenta como competidora.
- [ ] S14 Servicios Generales recibe notificación de **cada** salida aprobada (sección 2 del prompt) y de cada cancelación de una aprobada; RF11 dice "aprobada con vehículo". ¿Quieren solo las de transporte propio?
- [ ] S15 Las alertas de conductor adicional y de cruces solo se calculan si la salida requiere transporte institucional (como indica la sección 3.2 del prompt). ¿Los cruces entre facultades deberían avisarse también sin transporte?
- [ ] S16 Los vehículos elegidos al aprobar se aplican a **todas** las fechas de una salida recurrente; si uno no está libre en alguna, la aprobación falla completa.
- [ ] S17 Una tutoría puede registrarse con un docente que ya tiene otra actividad en esas fechas (solo alerta informativa); el cruce por docente compara días calendario.

### [2026-12-09] Fase 8 – Backend PHP/MySQL (lógica verificada, capa HTTP sin ejecutar)
- **Qué se hizo:** la lógica de negocio de las funciones SQL de las migraciones 009–012 se portó a PHP plano (sin depender de Laravel, compatible con PHP 8.0+) en `backend-php/app/Services`, con acceso a datos por PDO (`AppSupportDb`). Encima se escribió la capa Laravel 11 (rutas, controladores, Sanctum, middleware de rol) y la capa de datos PHP del frontend (`frontend/src/data/php`).
- **Verificado:** `php backend-php/tests/Integration/flujo.php` crea una base temporal en MariaDB (`upc_logistica_test`), carga `mysql/schema.sql` y ejecuta **56 comprobaciones**: alertas, cupo, aprobar/devolver/rechazar/cancelar, permisos por rol/programa, tutorías, reservas SG, bloqueos, derivación de póliza/viáticos/conductor, notificaciones y reversión de una aprobación conflictiva. Resultado: **Todo OK**. También: `mysql/seed-catalogos.sql` carga sin errores, `php -l` pasa en todo `backend-php` y `npm run typecheck` en el frontend.
- **NO verificado:** nada que requiera arrancar Laravel (rutas, controladores, Sanctum, recuperación de contraseña por correo, `artisan`). Esta máquina tiene PHP 8.0 (XAMPP) y Laravel 11 exige 8.2; tampoco hay Composer. Hay que correr `composer install` y `backend-php/tests/flujo-http.mjs` en un PHP 8.2+.
- **Decisiones y por qué:**
  - La lógica va en servicios sin Laravel para poder probarla aquí contra una base real; los controladores solo adaptan HTTP. Por eso no hay FormRequests ni Policies: el alcance por rol/programa y la validación están en los servicios (mismos mensajes que el SQL).
  - `Db::transaccion()` usa READ COMMITTED: con REPEATABLE READ, tras bloquear las filas de `vehiculo`, una lectura podría ver una instantánea vieja y permitir doble asignación.
  - Bogotá es UTC-5 fijo: los cálculos de día local usan el desplazamiento y no dependen de las tablas de zonas horarias de MySQL.
  - Notificaciones y auditoría son llamadas explícitas (no triggers), y la auditoría cubre las escrituras de servicios y controladores, no cada UPDATE posible.
  - El `seed-catalogos.sql` se generó desde Supabase conservando los UUID; no incluye usuarios, asignaturas ni docentes de ejemplo.
- **Limitación conocida de la prueba:** la concurrencia real (dos peticiones simultáneas) no se probó; solo el rechazo y la reversión de la segunda aprobación en secuencia. El bloqueo `SELECT … FOR UPDATE` es el mecanismo; conviene una prueba de carga en el servidor real.

### [2026-12-09] Corrección: vista de ocupación (migración 014)
- Prueba real en Supabase en la nube: `v_ocupacion_flota` devolvía 403 (`permission denied for function fn_descripcion_salida`) para todos los roles, y rompía Inicio y el calendario. Causa: la 013 revocó EXECUTE a todas las funciones y esta no se concedió. Arreglo: `…000014_fix_vista_ocupacion.sql`. Aplica la regla #64 (revisar grants al agregar/usar funciones).
- Typecheck y build del frontend: OK (2026-12-09). Probado hasta ahora contra Supabase en la nube (sin Docker).

### [2026-12-09] Validación por API contra Supabase en la nube (sin Docker)
- Nueva prueba reutilizable: `node supabase/tests/flujo-api.mjs` (usa `frontend/.env`; solo en un proyecto de PRUEBAS; deja registros cancelados/rechazados con prefijo "[PRUEBA API]"). Resultado: **todo OK** (30 comprobaciones): registrar, permisos por rol, aprobar/devolver/rechazar/cancelar, cupo (111 > 107), tutorías sin flota, reservas SG y solape.
- Bugs encontrados y corregidos: migración 014 (permiso de `fn_descripcion_salida` en la vista de ocupación) y 015 (`b.i` → `b.j` en `fn_guardar_salida`; también corregido en la 010).
- #60 queda **parcialmente** validado (por API, no con las pruebas SQL `01–05`, que requieren `psql`). Faltan: horario laboral (01), alertas (02) y seguridad RLS (05) en SQL; la validación del frontend en el navegador por roles (#70) y el Database Webhook de correo (#61).

### [2026-12-09] Migración del frontend de MUI a shadcn/ui — **INCOMPLETA (pausada por falta de créditos)**
- **Estado: el frontend NO compila todavía.** Se quitó `@mui/*` y `@emotion/*` de `package.json` y quedan 7 páginas que aún importan MUI. Nada se ha instalado, compilado ni visto en pantalla.
- **Decisión del usuario:** usar shadcn/ui en lugar de MUI. Pila elegida: Tailwind 3.4 + Radix UI + `lucide-react` (íconos) + `sonner` (avisos) + `cmdk` (combobox). Los componentes de shadcn están escritos a mano en `frontend/src/components/ui/` (no con la CLI). Animaciones siguiendo la guía de Emil Kowalski: solo `ease-out` corto, `active:scale-[0.97]` en botones, popovers que nacen en su disparador, `prefers-reduced-motion` respetado.
- **Hecho (escrito, sin compilar):**
  - Config: `package.json` (dependencias nuevas), `tailwind.config.js`, `postcss.config.js`, `src/index.css` (tema verde UPC en variables HSL), alias `@/` en `tsconfig.json` y `vite.config.ts`, `src/lib/utils.ts`.
  - `src/components/ui/`: button, input, textarea, label, card, badge, alert, table, dialog, sheet, popover, dropdown-menu, select, tabs, checkbox, radio-group, switch, tooltip, command, sonner.
  - Componentes de la app: `Comunes`, `Avisos` (Sonner), `AlertasPanel`, `Campo` (nuevo), `SelectSimple` (nuevo), `Selectores` (reescrito con Popover+Command), `Campanita`, `LayoutApp`, `FiltrosSolicitudes`, `ResumenSalida`, `ResumenTutoria`, `TarjetaAcceso` (nuevo), `main.tsx`, `App.tsx`, `RutaProtegida`, `SinPermiso`. Se borró `src/tema.ts`.
  - Páginas: auth (Login, Recuperar, Restablecer, Cuenta), salidas (lista, detalle, formulario, imprimir), tutorías (lista, detalle, formulario), aprobaciones (bandeja, detalle), flota (Vehiculos, ReservasSG).
- **PENDIENTE — páginas que siguen con MUI (hay que reescribirlas con los componentes de `@/components/ui`, `Campo`, `SelectSimple`, `Comunes`):**
  - [ ] `paginas/flota/CalendarioFlota.tsx` (FullCalendar se queda; cambiar solo el marco, filtro de vehículo y leyenda; los estilos de FullCalendar ya están en `index.css`)
  - [ ] `paginas/contratos/Contratos.tsx` (tabla + diálogo + `Switch`)
  - [ ] `paginas/reportes/Reportes.tsx` (`Tabs`, selects, `Switch`, tabla del comparativo; la lógica de Excel no cambia)
  - [ ] `paginas/Inicio.tsx` (panel por rol: tarjetas con cifras y listas)
  - [ ] `paginas/admin/Usuarios.tsx`
  - [ ] `paginas/admin/Catalogos.tsx` (la más grande: formulario genérico por catálogo)
  - [ ] `paginas/admin/Auditoria.tsx`
- **PENDIENTE — después de reescribir esas 7:**
  - [ ] Correr `npm install` (el usuario lo hace) y luego `npm run typecheck` y `npm run build`; corregir errores. Riesgos conocidos: nombres de íconos de `lucide-react` (p. ej. `House`, `Armchair`, `Warehouse`, `BarChart3` según la versión instalada), props de `cmdk`, y que `Campo` inyecta `id` al hijo (el hijo debe aceptarlo).
  - [ ] `grep -r "@mui\|@emotion" frontend/src` debe quedar vacío.
  - [ ] Revisión visual de cada pantalla con cada rol (no se ha visto nada) y de la impresión de `ImprimirSalida`.
  - [ ] Probar el combobox de `Selectores` (crear asignatura/docente, selección múltiple) y el `SelectSimple` con opción "Todos".
  - [ ] Actualizar `README.md` (hoy menciona MUI) y la decisión "Librería de UI" de esta bitácora (arriba dice MUI).
  - [ ] En `package.json` hay una dependencia `"check": "^1.0.0"` que no es de este proyecto (probable instalación accidental): revisarla y quitarla si no se usa.
