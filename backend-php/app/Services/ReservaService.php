<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_guardar_reserva_sg, fn_aprobar_reserva_sg, fn_cancelar_reserva_sg y del control de bloqueos. */
final class ReservaService
{
    private Config $cfg;
    private DisponibilidadService $disp;

    public function __construct(Config $cfg, DisponibilidadService $disp)
    {
        $this->cfg = $cfg;
        $this->disp = $disp;
    }

    /**
     * Payload: {id?, motivo, descripcion?, ciudad_id?, num_personas, fecha_hora_salida, fecha_hora_regreso, vehiculos[]}
     * Si reservas_sg_requieren_aprobacion = false (por defecto) queda APROBADA y ocupa los vehículos de inmediato.
     *
     * @return array{reserva_id:string,estado:string}
     */
    public function guardar(Actor $actor, array $p): array
    {
        if (!$actor->es('servicios_generales', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Servicios Generales puede registrar reservas.');
        }
        return Db::transaccion(function () use ($actor, $p) {
            $id = !empty($p['id']) ? (string) $p['id'] : null;
            $motivo = trim((string) ($p['motivo'] ?? ''));
            $personas = (int) ($p['num_personas'] ?? 0);
            if ($motivo === '') {
                throw new NegocioException('VALIDACION', 'El motivo de la reserva es obligatorio.');
            }
            if ($personas <= 0) {
                throw new NegocioException('VALIDACION', 'El número de personas debe ser mayor que 0.');
            }
            if (empty($p['fecha_hora_salida']) || empty($p['fecha_hora_regreso'])) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
            }
            $ini = Fechas::aDb((string) $p['fecha_hora_salida']);
            $fin = Fechas::aDb((string) $p['fecha_hora_regreso']);
            if ($fin <= $ini) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
            }
            $veh = array_values(array_unique(array_map('strval', (array) ($p['vehiculos'] ?? []))));
            $requiereAprob = $this->cfg->bool('reservas_sg_requieren_aprobacion', false);

            $antes = null;
            if ($id !== null) {
                $antes = Db::uno('SELECT * FROM reserva_sg WHERE id = ? FOR UPDATE', [$id]);
                if (!$antes) {
                    throw new NegocioException('NO_ENCONTRADO', 'La reserva no existe.');
                }
                if (!in_array($antes['estado'], ['registrada', 'aprobada'], true)) {
                    throw new NegocioException('ESTADO_INVALIDO', 'No se puede editar una reserva en estado ' . $antes['estado'] . '.');
                }
                Db::ejecutar('DELETE FROM asignacion_vehiculo WHERE reserva_sg_id = ?', [$id]);
            }
            $estado = $requiereAprob ? 'registrada' : 'aprobada';
            $campos = ['motivo' => $motivo, 'descripcion' => trim((string) ($p['descripcion'] ?? '')) ?: null, 'ciudad_id' => ($p['ciudad_id'] ?? null) ?: null,
                'num_personas' => $personas, 'fecha_hora_salida' => $ini, 'fecha_hora_regreso' => $fin, 'estado' => $estado];
            if ($id === null) {
                $id = Db::uuid();
                Db::insertar('reserva_sg', array_merge(['id' => $id, 'creado_por' => $actor->id], $campos));
            } else {
                Db::actualizar('reserva_sg', $campos, 'id', $id);
            }

            if ($estado === 'aprobada') {
                $this->asignarConChequeos($veh, $personas, $ini, $fin, $id);
            }
            Auditoria::registrar($actor, $antes ? 'UPDATE' : 'INSERT', 'reserva_sg', $id, $antes, Db::uno('SELECT * FROM reserva_sg WHERE id = ?', [$id]));
            return ['reserva_id' => $id, 'estado' => $estado];
        });
    }

    /** @param list<string> $veh */
    private function asignarConChequeos(array $veh, int $personas, string $ini, string $fin, string $reservaId): void
    {
        if (!$veh) {
            throw new NegocioException('VALIDACION', 'Debe seleccionar al menos un vehículo para la reserva.');
        }
        if ((int) Db::valor('SELECT COUNT(*) FROM vehiculo WHERE activo = 1 AND id IN (' . Db::marcas($veh) . ')', $veh) !== count($veh)) {
            throw new NegocioException('VEHICULO_INVALIDO', 'Alguno de los vehículos no existe o está inactivo.');
        }
        Db::select('SELECT id FROM vehiculo WHERE id IN (' . Db::marcas($veh) . ') ORDER BY id FOR UPDATE', $veh);
        $cap = (int) Db::valor('SELECT COALESCE(SUM(capacidad_util), 0) FROM vehiculo WHERE id IN (' . Db::marcas($veh) . ')', $veh);
        if ($cap < $personas) {
            throw new NegocioException('CAPACIDAD_INSUFICIENTE', "Los vehículos seleccionados suman $cap cupos útiles y se requieren $personas.");
        }
        $this->disp->asignar($veh, $ini, $fin, null, $reservaId, null);
    }

    /** @param list<string> $vehiculos */
    public function aprobar(Actor $actor, string $id, array $vehiculos): void
    {
        if (!$actor->es('vicerrectoria')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Vicerrectoría puede aprobar reservas.');
        }
        Db::transaccion(function () use ($actor, $id, $vehiculos) {
            $r = Db::uno('SELECT * FROM reserva_sg WHERE id = ? FOR UPDATE', [$id]);
            if (!$r) {
                throw new NegocioException('NO_ENCONTRADO', 'La reserva no existe.');
            }
            if ($r['estado'] !== 'registrada') {
                throw new NegocioException('ESTADO_INVALIDO', 'Solo se pueden aprobar reservas registradas (estado actual: ' . $r['estado'] . ').');
            }
            $this->asignarConChequeos(array_values(array_unique(array_map('strval', $vehiculos))), (int) $r['num_personas'], $r['fecha_hora_salida'], $r['fecha_hora_regreso'], $id);
            Db::actualizar('reserva_sg', ['estado' => 'aprobada'], 'id', $id);
            Auditoria::registrar($actor, 'UPDATE', 'reserva_sg', $id, $r, Db::uno('SELECT * FROM reserva_sg WHERE id = ?', [$id]));
        });
    }

    public function cancelar(Actor $actor, string $id): void
    {
        if (!$actor->es('servicios_generales', 'vicerrectoria', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Su rol no puede cancelar reservas.');
        }
        Db::transaccion(function () use ($actor, $id) {
            $antes = Db::uno('SELECT * FROM reserva_sg WHERE id = ? FOR UPDATE', [$id]);
            if (!$antes || !in_array($antes['estado'], ['registrada', 'aprobada'], true)) {
                throw new NegocioException('ESTADO_INVALIDO', 'La reserva no existe o ya está cancelada o rechazada.');
            }
            Db::actualizar('reserva_sg', ['estado' => 'cancelada'], 'id', $id);
            Db::ejecutar('DELETE FROM asignacion_vehiculo WHERE reserva_sg_id = ?', [$id]);
            Auditoria::registrar($actor, 'UPDATE', 'reserva_sg', $id, $antes, Db::uno('SELECT * FROM reserva_sg WHERE id = ?', [$id]));
        });
    }

    /** @return list<array<string,mixed>> */
    public function listar(): array
    {
        $filas = Db::select('SELECT r.*, c.nombre AS ciudad_nombre FROM reserva_sg r LEFT JOIN ciudad c ON c.id = r.ciudad_id ORDER BY r.fecha_hora_salida DESC');
        $veh = [];
        foreach (Db::select('SELECT reserva_sg_id, vehiculo_id FROM asignacion_vehiculo WHERE reserva_sg_id IS NOT NULL') as $a) {
            $veh[$a['reserva_sg_id']][] = $a['vehiculo_id'];
        }
        return array_map(function ($r) use ($veh) {
            return ['id' => $r['id'], 'motivo' => $r['motivo'], 'descripcion' => $r['descripcion'], 'ciudad_id' => $r['ciudad_id'],
                'ciudad_nombre' => $r['ciudad_nombre'], 'num_personas' => (int) $r['num_personas'],
                'fecha_hora_salida' => Fechas::aIso($r['fecha_hora_salida']), 'fecha_hora_regreso' => Fechas::aIso($r['fecha_hora_regreso']),
                'estado' => $r['estado'], 'vehiculos' => $veh[$r['id']] ?? []];
        }, $filas);
    }

    /** No se puede bloquear un rango con asignaciones aprobadas (equivale al trigger fn_bloqueo_sin_conflicto). */
    public function crearBloqueo(Actor $actor, array $p): string
    {
        if (!$actor->es('servicios_generales', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Servicios Generales puede gestionar bloqueos.');
        }
        $desde = Fechas::aDb((string) ($p['desde'] ?? ''));
        $hasta = Fechas::aDb((string) ($p['hasta'] ?? ''));
        $motivo = trim((string) ($p['motivo'] ?? ''));
        $vid = (string) ($p['vehiculo_id'] ?? '');
        if ($hasta <= $desde) {
            throw new NegocioException('FECHAS_INVALIDAS', 'La fecha final debe ser posterior a la inicial.');
        }
        if ($motivo === '' || Db::valor('SELECT id FROM vehiculo WHERE id = ?', [$vid]) === null) {
            throw new NegocioException('VALIDACION', 'Indique el vehículo y el motivo del bloqueo.');
        }
        return Db::transaccion(function () use ($actor, $desde, $hasta, $motivo, $vid) {
            Db::select('SELECT id FROM vehiculo WHERE id = ? FOR UPDATE', [$vid]);
            $conf = [];
            foreach ($this->disp->ocupaciones($desde, $hasta, null) as $o) {
                if ($o['vehiculo_id'] === $vid && $o['origen'] !== 'bloqueo') {
                    $conf[$o['descripcion']] = true;
                }
            }
            if ($conf) {
                throw new NegocioException('BLOQUEO_CONFLICTO', 'El vehículo ya está ocupado en ese rango por: ' . implode('; ', array_keys($conf)) . '. Cancele esas asignaciones antes de bloquearlo.');
            }
            $id = Db::uuid();
            Db::insertar('bloqueo_vehiculo', ['id' => $id, 'vehiculo_id' => $vid, 'desde' => $desde, 'hasta' => $hasta, 'motivo' => $motivo, 'creado_por' => $actor->id]);
            Auditoria::registrar($actor, 'INSERT', 'bloqueo_vehiculo', $id, null, ['vehiculo_id' => $vid, 'desde' => $desde, 'hasta' => $hasta, 'motivo' => $motivo]);
            return $id;
        });
    }
}
