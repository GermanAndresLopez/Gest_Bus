# Sistema de información web para gestionar salidas académicas, tutorías y transporte – UPC

Proyecto de grado – Universidad Popular del Cesar (Valledupar, Colombia).

Permite a los jefes de departamento registrar salidas de práctica y tutorías, alerta en tiempo real sobre falta de vehículos, cruces de fechas y exceso de capacidad, y permite a Vicerrectoría Académica aprobar y asignar la flota institucional (3 vehículos). Servicios Generales administra la flota y sus reservas propias.

> Estado: **Fase 0 completada** (documentación). Ver [`BITACORA.md`](BITACORA.md) para el avance y los pendientes.

## ⚠️ Aclaración clave de negocio

**Solo una salida APROBADA aparta (ocupa) un vehículo.** Las solicitudes en estado `registrada` **no bloquean** la flota. El registro de una solicitud no garantiza el vehículo: lo garantiza la aprobación de Vicerrectoría.

## Arquitectura

Dos backends intercambiables con un mismo frontend:

| Fase | Backend | Uso |
|---|---|---|
| Pruebas | Supabase (PostgreSQL + Auth + RLS + RPC + Edge Functions) | Desarrollo y validación |
| Producción | PHP 8.2+ (Laravel 11) + MySQL 8 | Servidor de la universidad |

Se elige con una variable de entorno del frontend: `VITE_BACKEND=supabase` o `VITE_BACKEND=php`.

```
/
├── BITACORA.md        Bitácora viva (cambios, pendientes, supuestos)
├── docs/              Requerimientos, modelo de datos, casos de uso, API
├── frontend/          React + Vite + TypeScript
├── supabase/          Migraciones, seed, Edge Functions, pruebas SQL
├── backend-php/       Laravel 11 + MySQL 8
├── mysql/             schema.sql plano
└── scripts/           Migración de datos Supabase → MySQL
```

## Documentación

- [Requerimientos](docs/requerimientos.md)
- [Modelo de datos](docs/modelo-datos.md)
- [Casos de uso](docs/casos-de-uso.md)
- [Contrato de la API REST](docs/api.md)

## Instalación

> Las instrucciones detalladas se completarán a medida que avancen las fases.

### Backend de pruebas: Supabase (Fase 1)

> Las migraciones, el seed y las pruebas están **escritos pero aún no se han ejecutado** (ver `BITACORA.md`, pendiente #60).

Requisitos: [Supabase CLI](https://supabase.com/docs/guides/cli), Docker y `psql`.

```bash
supabase start        # levanta Postgres, Auth y Realtime en local
supabase db reset     # aplica supabase/migrations/* y supabase/seed.sql
./supabase/tests/ejecutar.sh        # (Windows: ./supabase/tests/ejecutar.ps1)
```

- Pruebas: `supabase/tests/0*.test.sql` (horario laboral, alertas, aprobación, guardado y seguridad). Cada una corre en una transacción que se revierte.
- Correo: ver `supabase/.env.example` y la Edge Function `supabase/functions/enviar-correo` (requiere un Database Webhook sobre `notificacion`). Sin credenciales SMTP solo se crean notificaciones internas.
- Para un proyecto remoto: `supabase link --project-ref <ref>` y `supabase db push`. El seed solo es para desarrollo.

### Frontend (Fases 2–7)
> React + Vite + TypeScript con **shadcn/ui** (Tailwind + Radix) y criterios de diseño de Apple (HIG). `typecheck` y `build` pasan (2026-12-13); falta la revisión visual por rol y probar el flujo completo (ver `BITACORA.md`, #70).

```bash
cd frontend
cp .env.example .env     # completar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm install
npm run typecheck        # corregir errores de tipos si aparecen
npm run dev              # http://localhost:5173
npm run build            # verificación final
```

### Backend de producción: PHP + MySQL (Fase 8)
> **Lógica verificada contra MariaDB; capa HTTP (Laravel) escrita pero sin ejecutar** (Laravel 11 exige PHP 8.2; ver `BITACORA.md` #43–#51).

```bash
mysql -u root -p upc_logistica < mysql/schema.sql
mysql -u root -p upc_logistica < mysql/seed-catalogos.sql
cd backend-php
composer install
cp .env.example .env && php artisan key:generate   # y completar DB_* en .env
php artisan usuarios:crear-admin correo@ejemplo.edu.co
php artisan serve                                   # http://localhost:8000/api/v1

# Pruebas
php tests/Integration/flujo.php                      # lógica de negocio contra MySQL/MariaDB local (borra y crea la base upc_logistica_test)
API_URL=http://localhost:8000/api/v1 ADMIN_CORREO=... ADMIN_PASSWORD=... node tests/flujo-http.mjs   # API completa por HTTP
```

### Despliegue en el servidor de la UPC (Fase 9)
Ver [`docs/despliegue.md`](docs/despliegue.md) (borrador sin probar) y `scripts/migrar-supabase-a-mysql/`.

## Usuarios de prueba (solo desarrollo)

Contraseña para todos: `Upc2026*` (**nunca usar en producción**).

| Correo | Rol |
|---|---|
| admin@upc.test | admin |
| vicerrectoria@upc.test | vicerrectoria |
| serviciosgenerales@upc.test | servicios_generales |
| jefe.sistemas@upc.test | jefe_departamento (Ingeniería de Sistemas) |
| jefe.turismo@upc.test | jefe_departamento (Adm. de Empresas Turísticas y Hoteleras) |
| jefe.sociologia@upc.test | jefe_departamento (Sociología) |
| jefe.derecho@upc.test | jefe_departamento (Derecho) |

Se crearán con el `seed.sql` en la Fase 1.

## Seguridad

- Las credenciales y claves van en archivos `.env` que **no** se suben al repositorio; cada módulo tendrá su `.env.example`.
- Las reglas críticas (disponibilidad, capacidad, aprobación) se validan siempre en el servidor.
