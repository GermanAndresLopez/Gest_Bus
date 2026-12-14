<?php

return [
    'name' => env('APP_NAME', 'UPC Logística'),
    'env' => env('APP_ENV', 'production'),
    'debug' => (bool) env('APP_DEBUG', false),
    'url' => env('APP_URL', 'http://localhost'),
    // URL del frontend (para el enlace del correo de recuperación de contraseña).
    'frontend_url' => env('FRONTEND_URL', 'http://localhost:5173'),
    // Todo se guarda en UTC; el frontend convierte a America/Bogota.
    'timezone' => 'UTC',
    'locale' => 'es',
    'fallback_locale' => 'es',
    'faker_locale' => 'es_ES',
    'cipher' => 'AES-256-CBC',
    'key' => env('APP_KEY'),
    'previous_keys' => [],
    'maintenance' => ['driver' => 'file'],
];
