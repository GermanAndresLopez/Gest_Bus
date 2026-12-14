<?php

namespace App\Http\Middleware;

use App\Support\NegocioException;
use Closure;
use Illuminate\Http\Request;

/** Uso: ->middleware('rol:admin,vicerrectoria'). Además rechaza usuarios inactivos. */
class RolRequerido
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $u = $request->user();
        if (!$u || !$u->activo) {
            throw new NegocioException('NO_AUTORIZADO', 'Su usuario está inactivo. Comuníquese con el administrador.');
        }
        if ($roles && !in_array($u->rol, $roles, true)) {
            throw new NegocioException('NO_AUTORIZADO', 'Su rol no tiene permiso para esta operación.');
        }
        return $next($request);
    }
}
