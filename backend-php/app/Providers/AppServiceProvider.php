<?php

namespace App\Providers;

use App\Services\Config;
use App\Support\Db;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\DB as Conexion;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Una sola lectura de parámetros y horario laboral por petición.
        $this->app->singleton(Config::class);
    }

    public function boot(): void
    {
        // La lógica de negocio (app/Services) usa PDO directo: comparte la conexión de Laravel.
        Db::usar(Conexion::connection()->getPdo());

        ResetPassword::createUrlUsing(function ($usuario, string $token) {
            return rtrim(config('app.frontend_url'), '/') . '/restablecer?token=' . $token . '&correo=' . urlencode($usuario->correo);
        });
    }
}
