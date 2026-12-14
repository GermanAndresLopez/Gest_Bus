<?php

namespace App\Console\Commands;

use App\Support\Db;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

/** Crea (o reactiva) un administrador. La contraseña se pide por consola: nunca queda en el repositorio. */
class CrearAdmin extends Command
{
    protected $signature = 'usuarios:crear-admin {correo : Correo del administrador} {nombre=Administrador : Nombre completo}';
    protected $description = 'Crea el primer usuario administrador del sistema';

    public function handle(): int
    {
        $correo = trim((string) $this->argument('correo'));
        if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
            $this->error('Correo inválido.');
            return self::FAILURE;
        }
        $password = (string) $this->secret('Contraseña (mínimo 8 caracteres)');
        if (strlen($password) < 8 || $password !== (string) $this->secret('Repita la contraseña')) {
            $this->error('La contraseña es muy corta o no coincide.');
            return self::FAILURE;
        }
        $existe = Db::valor('SELECT id FROM usuarios WHERE correo = ?', [$correo]);
        if ($existe) {
            Db::actualizar('usuarios', ['password_hash' => Hash::make($password), 'rol' => 'admin', 'activo' => 1], 'id', $existe);
            $this->info("Usuario existente actualizado: $correo ahora es administrador activo.");
        } else {
            Db::insertar('usuarios', ['id' => Db::uuid(), 'nombre' => (string) $this->argument('nombre'), 'correo' => $correo,
                'password_hash' => Hash::make($password), 'rol' => 'admin', 'activo' => 1]);
            $this->info("Administrador creado: $correo");
        }
        return self::SUCCESS;
    }
}
