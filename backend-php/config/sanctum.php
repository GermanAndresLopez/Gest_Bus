<?php

return [
    // API con tokens Bearer (sin cookies de sesión): no se declaran dominios "stateful".
    'stateful' => [],
    'guard' => [],
    // Minutos de vigencia de un token (12 h).
    'expiration' => (int) env('SANCTUM_EXPIRATION', 720),
    'token_prefix' => env('SANCTUM_TOKEN_PREFIX', ''),
    'middleware' => [],
];
