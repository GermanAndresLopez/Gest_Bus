<?php

namespace App\Http\Controllers;

use App\Models\Usuario;
use App\Services\Auditoria;
use App\Support\Db;
use App\Support\NegocioException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

/** Administración de usuarios (solo admin; la ruta lo exige con el middleware de rol). */
class UsuarioController extends Controller
{
    private const ROLES = ['jefe_departamento', 'vicerrectoria', 'servicios_generales', 'admin'];

    public function index(): JsonResponse
    {
        $rel = [];
        foreach (Db::select('SELECT usuario_id, programa_id FROM usuario_programa') as $x) {
            $rel[$x['usuario_id']][] = $x['programa_id'];
        }
        return response()->json(array_map(function ($u) use ($rel) {
            return ['id' => $u['id'], 'nombre' => $u['nombre'], 'correo' => $u['correo'], 'rol' => $u['rol'], 'activo' => (bool) $u['activo'],
                'programas' => $rel[$u['id']] ?? []];
        }, Db::select('SELECT id, nombre, correo, rol, activo FROM usuarios ORDER BY nombre')));
    }

    public function store(Request $r): JsonResponse
    {
        $d = $r->all();
        $this->validar($d, true);
        if (Db::valor('SELECT id FROM usuarios WHERE correo = ?', [trim((string) $d['correo'])]) !== null) {
            throw new NegocioException('DUPLICADO', 'Ya existe un usuario con ese correo.');
        }
        $id = Db::uuid();
        Db::transaccion(function () use ($d, $id) {
            Db::insertar('usuarios', ['id' => $id, 'nombre' => trim((string) $d['nombre']), 'correo' => trim((string) $d['correo']),
                'password_hash' => Hash::make((string) $d['password']), 'rol' => $d['rol'], 'activo' => ($d['activo'] ?? true) ? 1 : 0]);
            $this->programas($id, $d);
        });
        Auditoria::registrar($this->actor($r), 'INSERT', 'usuarios', $id, null, ['correo' => $d['correo'], 'rol' => $d['rol']]);
        return response()->json(['id' => $id], 201);
    }

    public function update(Request $r, string $id): JsonResponse
    {
        $d = $r->all();
        $antes = Db::uno('SELECT id, nombre, correo, rol, activo FROM usuarios WHERE id = ?', [$id]);
        if (!$antes) {
            throw new NegocioException('NO_ENCONTRADO', 'El usuario no existe.');
        }
        $this->validar($d, false);
        $cambios = ['nombre' => trim((string) $d['nombre']), 'rol' => $d['rol'], 'activo' => ($d['activo'] ?? true) ? 1 : 0];
        if (!empty($d['correo']) && trim((string) $d['correo']) !== $antes['correo']) {
            if (Db::valor('SELECT id FROM usuarios WHERE correo = ? AND id <> ?', [trim((string) $d['correo']), $id]) !== null) {
                throw new NegocioException('DUPLICADO', 'Ya existe un usuario con ese correo.');
            }
            $cambios['correo'] = trim((string) $d['correo']);
        }
        if (!empty($d['password'])) {
            $cambios['password_hash'] = Hash::make((string) $d['password']);
        }
        if ($id === $r->user()->id && (!$cambios['activo'] || $cambios['rol'] !== 'admin')) {
            throw new NegocioException('VALIDACION', 'No puede desactivarse ni quitarse el rol de administrador a sí mismo.');
        }
        Db::transaccion(function () use ($id, $cambios, $d) {
            Db::actualizar('usuarios', $cambios, 'id', $id);
            $this->programas($id, $d);
        });
        if (!$cambios['activo'] || !empty($d['password'])) {
            Usuario::find($id)?->tokens()->delete(); // cierra sus sesiones
        }
        Auditoria::registrar($this->actor($r), 'UPDATE', 'usuarios', $id, $antes, ['rol' => $cambios['rol'], 'activo' => $cambios['activo']]);
        return response()->json(['id' => $id]);
    }

    /** @param array<string,mixed> $d */
    private function validar(array $d, bool $nuevo): void
    {
        if (trim((string) ($d['nombre'] ?? '')) === '') {
            throw new NegocioException('VALIDACION', 'El nombre es obligatorio.');
        }
        if (!in_array($d['rol'] ?? null, self::ROLES, true)) {
            throw new NegocioException('VALIDACION', 'Rol inválido.');
        }
        if ($nuevo && !filter_var(trim((string) ($d['correo'] ?? '')), FILTER_VALIDATE_EMAIL)) {
            throw new NegocioException('VALIDACION', 'Correo inválido.');
        }
        if ($nuevo && strlen((string) ($d['password'] ?? '')) < 8) {
            throw new NegocioException('VALIDACION', 'La contraseña debe tener al menos 8 caracteres.');
        }
        if (!empty($d['password']) && strlen((string) $d['password']) < 8) {
            throw new NegocioException('VALIDACION', 'La contraseña debe tener al menos 8 caracteres.');
        }
        if ($d['rol'] === 'jefe_departamento' && empty($d['programas'])) {
            throw new NegocioException('VALIDACION', 'Un jefe de departamento debe tener al menos un programa asignado.');
        }
    }

    /** @param array<string,mixed> $d */
    private function programas(string $id, array $d): void
    {
        Db::ejecutar('DELETE FROM usuario_programa WHERE usuario_id = ?', [$id]);
        if ($d['rol'] === 'jefe_departamento') {
            foreach (array_unique((array) ($d['programas'] ?? [])) as $p) {
                Db::insertar('usuario_programa', ['usuario_id' => $id, 'programa_id' => $p]);
            }
        }
    }
}
