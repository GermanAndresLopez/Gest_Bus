# Guía de despliegue en el servidor de la UPC (borrador, sin probar)

> Los requisitos reales dependen de S7 (versiones de PHP/MySQL, Apache o Nginx, dominio, SMTP). Esta guía asume PHP 8.2+, MySQL 8.0.16+ y Apache o Nginx con PHP-FPM.

## 1. Requisitos
PHP **8.2+** (Laravel 11; PHP 8.0/8.1 no sirven) (extensiones `pdo_mysql`, `mbstring`, `intl`, `openssl`, `tokenizer`, `xml`, `ctype`, `json`), Composer, MySQL 8.0.16+, Node 20+ (solo para compilar el frontend; puede hacerse en otra máquina).

## 2. Base de datos
```bash
mysql -u root -p -e "CREATE DATABASE upc_logistica CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql -u root -p upc_logistica < mysql/schema.sql
```
Cree un usuario MySQL con permisos solo sobre esa base. Catálogos iniciales: `mysql -u USUARIO -p upc_logistica < mysql/seed-catalogos.sql` (sin usuarios; las placas de los vehículos son de ejemplo). Primer administrador: `php artisan usuarios:crear-admin correo@ejemplo.edu.co`. Si ya hay datos en Supabase, use en cambio la migración (sección 6).

## 3. Backend (`backend-php/`)
1. `composer install --no-dev --optimize-autoloader`
2. Copiar `.env.example` a `.env` y completar `APP_KEY` (`php artisan key:generate`), `DB_*`, `MAIL_*`, `APP_TIMEZONE=UTC`.
3. `php artisan config:cache && php artisan route:cache`
4. Programar el cron: `* * * * * cd /ruta/backend-php && php artisan schedule:run >> /dev/null 2>&1`
5. Copias de seguridad: `mysqldump --single-transaction upc_logistica | gzip > respaldo-$(date +%F).sql.gz` diario, guardando las últimas 30.

> Estado: la lógica de negocio está verificada contra MariaDB (`backend-php/tests/Integration/flujo.php`); la capa HTTP de Laravel está escrita pero **sin ejecutar** (requiere PHP 8.2+; ver BITACORA #43–#51). Tras instalar, corra `node backend-php/tests/flujo-http.mjs` para validarla.

## 4. Frontend
```bash
cd frontend
echo "VITE_BACKEND=php" > .env.production      # y VITE_API_URL=/api si se sirve en el mismo dominio
npm install && npm run build
```
Copie `frontend/dist/` a la carpeta pública del servidor.

## 5. Servidor web: un solo dominio (`/` = frontend, `/api` = Laravel)
**Apache** (`dist/.htaccess`):
```apache
RewriteEngine On
RewriteRule ^api/(.*)$ /ruta/backend-php/public/index.php [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.html [L]
```
**Nginx:**
```nginx
location /api/ { try_files $uri /index.php?$query_string; root /ruta/backend-php/public; }
location / { root /ruta/frontend/dist; try_files $uri /index.html; }
```
Use HTTPS (la sesión viaja en tokens). Con un solo dominio no hace falta CORS.

## 6. Migrar los datos de Supabase a MySQL
Ver `scripts/migrar-supabase-a-mysql/migrar.mjs` (sin probar). Las contraseñas **no** se migran: los usuarios deben usar "Recuperar contraseña".

## 7. Concurrencia sin exclusion constraint
MySQL no tiene `EXCLUDE USING gist`. `AprobacionService` debe, dentro de una transacción: `SELECT ... FOR UPDATE` de las filas de `vehiculo` implicadas (ordenadas por id), comprobar que no haya solape en `asignacion_vehiculo` ni en `bloqueo_vehiculo`, e insertar. Es la única barrera contra la doble asignación (RNF de concurrencia).
