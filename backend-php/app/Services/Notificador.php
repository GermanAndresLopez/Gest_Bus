<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;

/** Reemplaza los triggers de notificación de Supabase (fn_salida_notificar / fn_tutoria_notificar). */
final class Notificador
{
    public function aRol(string $rol, string $titulo, string $mensaje, string $tipo, string $refTipo, string $refId): void
    {
        foreach (Db::select('SELECT id FROM usuarios WHERE rol = ? AND activo = 1', [$rol]) as $u) {
            $this->insertar($u['id'], $titulo, $mensaje, $tipo, $refTipo, $refId);
        }
    }

    public function aUsuario(string $usuarioId, string $titulo, string $mensaje, string $tipo, string $refTipo, string $refId): void
    {
        if (Db::valor('SELECT id FROM usuarios WHERE id = ? AND activo = 1', [$usuarioId]) !== null) {
            $this->insertar($usuarioId, $titulo, $mensaje, $tipo, $refTipo, $refId);
        }
    }

    private function insertar(string $uid, string $titulo, string $mensaje, string $tipo, string $refTipo, string $refId): void
    {
        Db::insertar('notificacion', ['id' => Db::uuid(), 'usuario_id' => $uid, 'titulo' => $titulo, 'mensaje' => $mensaje,
            'tipo' => $tipo, 'referencia_tipo' => $refTipo, 'referencia_id' => $refId]);
    }

    /**
     * @param array<string,mixed> $s fila de salida ya actualizada
     * @param string|null $anterior estado previo (null si es nueva)
     */
    public function salida(array $s, ?string $anterior, ?Actor $actor): void
    {
        $id = $s['id'];
        $lugar = $s['lugar'];
        if ($anterior === null) {
            $this->aRol('vicerrectoria', 'Nueva salida registrada',
                sprintf('Nueva solicitud de salida a %s (%s estudiantes) en espera de aprobación.', $lugar, $s['num_estudiantes']), 'nueva_solicitud', 'salida', $id);
            return;
        }
        if ($anterior === $s['estado']) {
            return;
        }
        $coment = $s['comentario_revision'] ?? null;
        switch ($s['estado']) {
            case 'registrada':
                $this->aRol('vicerrectoria', 'Salida corregida y reenviada',
                    sprintf('La solicitud de salida a %s fue corregida y está de nuevo en espera de aprobación.', $lugar), 'nueva_solicitud', 'salida', $id);
                break;
            case 'aprobada':
                $this->aUsuario($s['creado_por'], 'Salida aprobada', sprintf('Su solicitud de salida a %s fue aprobada.', $lugar), 'aprobada', 'salida', $id);
                $v = Db::select(
                    'SELECT DISTINCT v.nombre FROM asignacion_vehiculo a JOIN vehiculo v ON v.id = a.vehiculo_id JOIN salida_fecha sf ON sf.id = a.salida_fecha_id WHERE sf.salida_id = ?',
                    [$id],
                );
                $this->aRol('servicios_generales', 'Salida aprobada', sprintf('Salida a %s aprobada. Transporte: %s%s.', $lugar, $s['tipo_transporte'],
                    $v ? ' (' . implode(', ', array_column($v, 'nombre')) . ')' : ''), 'aprobada', 'salida', $id);
                break;
            case 'rechazada':
                $this->aUsuario($s['creado_por'], 'Salida rechazada', sprintf('Su solicitud de salida a %s fue rechazada. Motivo: %s', $lugar, $coment ?? 'sin comentario'), 'rechazada', 'salida', $id);
                break;
            case 'devuelta':
                $this->aUsuario($s['creado_por'], 'Salida devuelta para corrección', sprintf('Su solicitud de salida a %s fue devuelta. Comentario: %s', $lugar, $coment ?? 'sin comentario'), 'devuelta', 'salida', $id);
                break;
            case 'cancelada':
                if ($anterior === 'aprobada') {
                    $this->aRol('servicios_generales', 'Salida aprobada cancelada', sprintf('Se canceló la salida a %s. Los vehículos asignados quedaron libres.', $lugar), 'cancelada', 'salida', $id);
                }
                if ($actor === null || $actor->id !== $s['creado_por']) {
                    $this->aUsuario($s['creado_por'], 'Salida cancelada', sprintf('Su solicitud de salida a %s fue cancelada.', $lugar), 'cancelada', 'salida', $id);
                }
                break;
        }
    }

    /** @param array<string,mixed> $t fila de tutoría ya actualizada (sin Servicios Generales: no usan flota) */
    public function tutoria(array $t, ?string $anterior, ?Actor $actor): void
    {
        $id = $t['id'];
        $lugar = $t['lugar'];
        if ($anterior === null) {
            $this->aRol('vicerrectoria', 'Nueva tutoría registrada', sprintf('Nueva tutoría/supervisión en %s en espera de aprobación.', $lugar), 'nueva_solicitud', 'tutoria', $id);
            return;
        }
        if ($anterior === $t['estado']) {
            return;
        }
        $coment = $t['comentario_revision'] ?? null;
        switch ($t['estado']) {
            case 'registrada':
                $this->aRol('vicerrectoria', 'Tutoría corregida y reenviada', sprintf('La tutoría en %s fue corregida y está de nuevo en espera de aprobación.', $lugar), 'nueva_solicitud', 'tutoria', $id);
                break;
            case 'aprobada':
                $this->aUsuario($t['creado_por'], 'Tutoría aprobada', sprintf('Su solicitud de tutoría en %s fue aprobada.', $lugar), 'aprobada', 'tutoria', $id);
                break;
            case 'rechazada':
                $this->aUsuario($t['creado_por'], 'Tutoría rechazada', sprintf('Su solicitud de tutoría en %s fue rechazada. Motivo: %s', $lugar, $coment ?? 'sin comentario'), 'rechazada', 'tutoria', $id);
                break;
            case 'devuelta':
                $this->aUsuario($t['creado_por'], 'Tutoría devuelta para corrección', sprintf('Su solicitud de tutoría en %s fue devuelta. Comentario: %s', $lugar, $coment ?? 'sin comentario'), 'devuelta', 'tutoria', $id);
                break;
            case 'cancelada':
                if ($actor === null || $actor->id !== $t['creado_por']) {
                    $this->aUsuario($t['creado_por'], 'Tutoría cancelada', sprintf('Su solicitud de tutoría en %s fue cancelada.', $lugar), 'cancelada', 'tutoria', $id);
                }
                break;
        }
    }
}
