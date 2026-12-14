# Casos de uso

## 1. Vista general por actor

```mermaid
flowchart LR
    JD([Jefe de departamento])
    VR([Vicerrectoría])
    SG([Servicios Generales])
    AD([Administrador])

    subgraph Sistema
        CU1[Iniciar sesión / recuperar contraseña]
        CU2[Registrar salida]
        CU3[Registrar tutoría]
        CU4[Editar / cancelar solicitud propia]
        CU5[Consultar calendario de ocupación]
        CU6[Ver notificaciones]
        CU7[Revisar bandeja de solicitudes]
        CU8[Aprobar y asignar vehículos]
        CU9[Rechazar / devolver con comentario]
        CU10[Cancelar salida aprobada]
        CU11[Gestionar contratos externos]
        CU12[Exportar Excel oficial]
        CU13[Comparativo por periodo]
        CU14[Gestionar vehículos y bloqueos]
        CU15[Registrar reserva de SG]
        CU16[Imprimir detalle de salida aprobada]
        CU17[Gestionar usuarios y roles]
        CU18[Gestionar catálogos y parámetros]
        CU19[Consultar auditoría]
    end

    JD --> CU1 & CU2 & CU3 & CU4 & CU5 & CU6
    VR --> CU1 & CU5 & CU6 & CU7 & CU8 & CU9 & CU10 & CU11 & CU12 & CU13
    SG --> CU1 & CU5 & CU6 & CU14 & CU15 & CU16
    AD --> CU1 & CU17 & CU18 & CU19
```

## 2. Jefe de departamento

```mermaid
flowchart TD
    A[Inicia sesión] --> B[Nueva salida]
    B --> C[Completa datos y fechas]
    C --> D{¿Requiere transporte institucional?}
    D -- No --> G[Guardar]
    D -- Sí --> E[Sistema calcula alertas en tiempo real]
    E --> F{¿Alerta roja?}
    F -- No --> G
    F -- Sí --> H{¿Contrato externo activo?}
    H -- Sí --> I[Elegir transporte externo] --> G
    H -- No --> J[Cambiar fechas, quitar transporte\no guardar sin transporte] --> G
    G --> K[Estado: registrada]
    K --> L[Notifica a Vicerrectoría]
    L --> M{Decisión de Vicerrectoría}
    M -- Aprobada --> N[Recibe notificación]
    M -- Devuelta --> O[Corrige y reenvía] --> K
    M -- Rechazada --> P[Fin]
```

## 3. Vicerrectoría – aprobación

```mermaid
sequenceDiagram
    actor VR as Vicerrectoría
    participant UI as Frontend
    participant API as Backend (RPC / API)
    participant DB as Base de datos
    participant SG as Servicios Generales

    VR->>UI: Abre solicitud registrada
    UI->>API: Detalle + alertas + competidores
    API-->>UI: Alertas, otras solicitudes por fecha de registro, sugerencia de vehículos
    VR->>UI: Confirma vehículos (o cambia la sugerencia)
    UI->>API: aprobar(salida_id, vehiculos, tipo_transporte, comentario)
    API->>DB: BEGIN
    API->>DB: Bloquear vehículos (FOR UPDATE / exclusion constraint)
    API->>DB: Re-verificar disponibilidad + bloqueos
    alt Sigue habiendo cupo
        API->>DB: Crear asignaciones, estado = aprobada
        API->>DB: COMMIT
        API-->>UI: OK
        API-->>SG: Notificación (aprobada con vehículo)
    else Ya no hay cupo
        API->>DB: ROLLBACK
        API-->>UI: Error claro (elegir externo, rechazar o devolver)
    end
```

## 4. Servicios Generales

```mermaid
flowchart TD
    A[Servicios Generales] --> B[Administrar flota]
    A --> C[Registrar reserva propia]
    A --> D[Ver salidas aprobadas y asignaciones]
    B --> B1[Editar capacidades]
    B --> B2[Crear bloqueo de mantenimiento]
    C --> C1{¿Requiere aprobación?\nparámetro reservas_sg_requieren_aprobacion}
    C1 -- No --> C2[Aprobada: ocupa vehículos de inmediato]
    C1 -- Sí --> C3[Queda pendiente de aprobación]
    D --> D1[Imprimir detalle para conductor]
```

## 5. Administrador

```mermaid
flowchart TD
    A[Administrador] --> U[Usuarios, roles y programas]
    A --> C[Catálogos: periodos, facultades, programas,\nasignaturas, docentes, departamentos, ciudades]
    A --> O[Observaciones predeterminadas]
    A --> P[Parámetros, horario laboral y festivos]
    A --> AU[Auditoría]
```

## 6. Tutorías

```mermaid
flowchart TD
    A[Jefe registra tutoría] --> B[Datos: docente, ciudades, estudiantes, fechas, medio]
    B --> C{¿Docente con cruce de fechas?}
    C -- Sí --> D[Alerta informativa no bloqueante]
    C -- No --> E[Guardar]
    D --> E
    E --> F[registrada → Vicerrectoría aprueba, rechaza o devuelve]
    F --> G[NUNCA consulta ni ocupa la flota]
```

## 7. Estados de una solicitud

```mermaid
stateDiagram-v2
    [*] --> registrada: Jefe guarda
    registrada --> aprobada: Vicerrectoría aprueba
    registrada --> rechazada: Vicerrectoría rechaza (comentario)
    registrada --> devuelta: Vicerrectoría devuelve (comentario)
    registrada --> cancelada: Autor cancela
    devuelta --> registrada: Autor corrige
    devuelta --> cancelada: Autor cancela
    aprobada --> cancelada: Solo Vicerrectoría (libera vehículos)
    rechazada --> [*]
    cancelada --> [*]
```
