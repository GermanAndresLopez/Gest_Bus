<?php

declare(strict_types=1);

namespace App\Support;

/** Usuario que ejecuta una operación (equivale a auth.uid() y fn_rol() en Supabase). */
final class Actor
{
    public string $id;
    public string $rol;

    public function __construct(string $id, string $rol)
    {
        $this->id = $id;
        $this->rol = $rol;
    }

    public function es(string ...$roles): bool
    {
        return in_array($this->rol, $roles, true);
    }

    /** @return list<string> ids de programa del usuario */
    public function programas(): array
    {
        return array_map(fn ($f) => $f['programa_id'], Db::select('SELECT programa_id FROM usuario_programa WHERE usuario_id = ?', [$this->id]));
    }
}
