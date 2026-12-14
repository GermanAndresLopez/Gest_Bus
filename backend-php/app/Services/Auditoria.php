<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;

/** Reemplaza fn_auditar de Supabase: se llama explícitamente desde los servicios y controladores que escriben. */
final class Auditoria
{
    /**
     * @param mixed $antes
     * @param mixed $despues
     */
    public static function registrar(?Actor $actor, string $accion, string $tabla, ?string $registroId, $antes = null, $despues = null): void
    {
        Db::insertar('auditoria', [
            'id' => Db::uuid(),
            'usuario_id' => $actor ? $actor->id : null,
            'accion' => $accion,
            'tabla' => $tabla,
            'registro_id' => $registroId,
            'detalle' => json_encode(['antes' => $antes, 'despues' => $despues], JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR),
        ]);
    }
}
