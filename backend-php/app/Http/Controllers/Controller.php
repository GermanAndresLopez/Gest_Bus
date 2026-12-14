<?php

namespace App\Http\Controllers;

use App\Support\Actor;
use Illuminate\Http\Request;

abstract class Controller
{
    /** Usuario autenticado como Actor (equivale a auth.uid() + fn_rol() de Supabase). */
    protected function actor(Request $r): Actor
    {
        $u = $r->user();
        return new Actor((string) $u->id, (string) $u->rol);
    }
}
