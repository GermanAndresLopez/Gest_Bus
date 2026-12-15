<?php

namespace App\Http\Controllers;

use App\Models\Usuario;
use App\Services\Auditoria;
use App\Support\Db;
use App\Support\NegocioException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;

class AuthController extends Controller
{
    /** @return array<string,mixed> */
    public static function usuarioArray(Usuario $u): array
    {
        return [
            'id' => $u->id, 'nombre' => $u->nombre, 'correo' => $u->correo, 'rol' => $u->rol, 'activo' => (bool) $u->activo,
            'preferencias' => $u->preferencias,
            'programas' => array_column(Db::select('SELECT programa_id FROM usuario_programa WHERE usuario_id = ?', [$u->id]), 'programa_id'),
        ];
    }

    public function login(Request $r): JsonResponse
    {
        $correo = trim((string) $r->input('correo'));
        $u = Usuario::where('correo', $correo)->first();
        if (!$u || !Hash::check((string) $r->input('password'), $u->password_hash)) {
            throw new NegocioException('AUTH', 'Correo o contraseña incorrectos.', 401);
        }
        if (!$u->activo) {
            throw new NegocioException('INACTIVO', 'Su usuario está inactivo. Comuníquese con el administrador.', 403);
        }
        return response()->json(['token' => $u->createToken('web')->plainTextToken, 'usuario' => self::usuarioArray($u)]);
    }

    public function logout(Request $r): JsonResponse
    {
        $r->user()->currentAccessToken()->delete();
        return response()->json(['ok' => true]);
    }

    public function me(Request $r): JsonResponse
    {
        return response()->json(self::usuarioArray($r->user()));
    }

    /** Siempre responde igual, exista o no el correo (no revela qué correos están registrados). */
    public function recuperar(Request $r): JsonResponse
    {
        Password::sendResetLink(['correo' => trim((string) $r->input('correo'))]);
        return response()->json(['ok' => true]);
    }

    public function restablecer(Request $r): JsonResponse
    {
        $nueva = (string) $r->input('password');
        if (strlen($nueva) < 8) {
            throw new NegocioException('VALIDACION', 'La contraseña debe tener al menos 8 caracteres.');
        }
        $estado = Password::reset(
            ['correo' => (string) $r->input('correo'), 'password' => $nueva, 'token' => (string) $r->input('token')],
            function (Usuario $u, string $password) {
                $u->password_hash = Hash::make($password);
                $u->save();
                $u->tokens()->delete();
            },
        );
        if ($estado !== Password::PASSWORD_RESET) {
            throw new NegocioException('AUTH', 'El enlace de recuperación no es válido o ya venció. Solicite uno nuevo.', 422);
        }
        return response()->json(['ok' => true]);
    }

    public function cambiarPassword(Request $r): JsonResponse
    {
        $u = $r->user();
        $nueva = (string) $r->input('nueva');
        if (!Hash::check((string) $r->input('actual'), $u->password_hash)) {
            throw new NegocioException('AUTH', 'La contraseña actual no es correcta.', 422);
        }
        if (strlen($nueva) < 8) {
            throw new NegocioException('VALIDACION', 'La contraseña debe tener al menos 8 caracteres.');
        }
        $u->password_hash = Hash::make($nueva);
        $u->save();
        return response()->json(['ok' => true]);
    }

    /** El propio usuario corrige su nombre y su correo (por si se registraron con un error). */
    public function actualizarPerfil(Request $r): JsonResponse
    {
        $u = $r->user();
        $nombre = trim((string) $r->input('nombre'));
        $correo = trim((string) $r->input('correo'));
        if ($nombre === '' || mb_strlen($nombre) > 150) {
            throw new NegocioException('VALIDACION', 'Escriba su nombre (máximo 150 caracteres).');
        }
        if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || mb_strlen($correo) > 150) {
            throw new NegocioException('VALIDACION', 'Escriba un correo válido.');
        }
        if (Usuario::where('correo', $correo)->where('id', '!=', $u->id)->exists()) {
            throw new NegocioException('DUPLICADO', 'Ya existe un usuario con ese correo.');
        }
        $antes = ['nombre' => $u->nombre, 'correo' => $u->correo];
        $u->nombre = $nombre;
        $u->correo = $correo;
        $u->save();
        Auditoria::registrar($this->actor($r), 'UPDATE', 'usuarios', (string) $u->id, $antes, ['nombre' => $nombre, 'correo' => $correo]);
        return response()->json(self::usuarioArray($u));
    }

    /** El propio usuario guarda sus preferencias de apariencia y accesibilidad (se aplican en cualquier dispositivo). */
    public function guardarPreferencias(Request $r): JsonResponse
    {
        $u = $r->user();
        $p = json_decode((string) $r->input('preferencias'), true);
        if (!is_array($p)
            || !in_array($p['tema'] ?? null, ['claro', 'oscuro', 'sistema'], true)
            || !in_array($p['texto'] ?? null, ['normal', 'grande', 'extra'], true)
            || !is_bool($p['sinMovimiento'] ?? null) || !is_bool($p['daltonismo'] ?? null)) {
            throw new NegocioException('VALIDACION', 'Las preferencias no son válidas.');
        }
        $u->preferencias = json_encode(['tema' => $p['tema'], 'texto' => $p['texto'], 'sinMovimiento' => $p['sinMovimiento'], 'daltonismo' => $p['daltonismo']]);
        $u->save();
        return response()->json(self::usuarioArray($u));
    }
}
