<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_aprobar_salida, fn_aprobar_tutoria, fn_rechazar, fn_devolver, fn_cancelar y fn_detalle_aprobacion. */
final class AprobacionService
{
    private Config $cfg;
    private DisponibilidadService $disp;
    private AlertasService $alertas;
    private SalidaService $salidas;
    private Notificador $notif;

    public function __construct(Config $cfg, DisponibilidadService $disp, AlertasService $alertas, SalidaService $salidas, Notificador $notif)
    {
        $this->cfg = $cfg;
        $this->disp = $disp;
        $this->alertas = $alertas;
        $this->salidas = $salidas;
        $this->notif = $notif;
    }

    /**
     * Aprobación atómica con verificación final de disponibilidad.
     * Concurrencia: se bloquean las filas de `vehiculo` implicadas (ordenadas por id, sin interbloqueos) y se
     * vuelve a comprobar el cruce dentro de la transacción. En MySQL no hay exclusion constraint: esta es la única barrera.
     *
     * @param list<string> $vehiculos
     * @return array<string,mixed>
     */
    public function aprobarSalida(Actor $actor, string $id, array $vehiculos, string $tipoTransporte, ?string $comentario = null): array
    {
        if (!$actor->es('vicerrectoria')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Vicerrectoría puede aprobar solicitudes.');
        }
        return Db::transaccion(function () use ($actor, $id, $vehiculos, $tipoTransporte, $comentario) {
            $s = Db::uno('SELECT * FROM salida WHERE id = ? FOR UPDATE', [$id]);
            if (!$s) {
                throw new NegocioException('NO_ENCONTRADO', 'La salida no existe.');
            }
            if ($s['estado'] !== 'registrada') {
                throw new NegocioException('ESTADO_INVALIDO', 'Solo se pueden aprobar salidas en estado registrada (estado actual: ' . $s['estado'] . ').');
            }
            $tipo = $tipoTransporte !== '' ? $tipoTransporte : 'ninguno';
            if (!$s['requiere_transporte_institucional']) {
                $tipo = 'ninguno';
            }
            if (!in_array($tipo, ['propio', 'externo', 'ninguno'], true)) {
                throw new NegocioException('VALIDACION', 'Tipo de transporte inválido.');
            }

            $contrato = null;
            if ($tipo === 'propio') {
                $veh = array_values(array_unique(array_map('strval', $vehiculos)));
                if (!$veh) {
                    throw new NegocioException('VALIDACION', 'Debe seleccionar al menos un vehículo para transporte propio.');
                }
                if ((int) Db::valor('SELECT COUNT(*) FROM vehiculo WHERE activo = 1 AND id IN (' . Db::marcas($veh) . ')', $veh) !== count($veh)) {
                    throw new NegocioException('VEHICULO_INVALIDO', 'Alguno de los vehículos no existe o está inactivo.');
                }
                Db::select('SELECT id FROM vehiculo WHERE id IN (' . Db::marcas($veh) . ') ORDER BY id FOR UPDATE', $veh);

                $personas = (int) $s['num_estudiantes'] + (int) $s['num_docentes'];
                $cap = (int) Db::valor('SELECT COALESCE(SUM(capacidad_util), 0) FROM vehiculo WHERE id IN (' . Db::marcas($veh) . ')', $veh);
                if ($cap < $personas) {
                    throw new NegocioException('CAPACIDAD_INSUFICIENTE', "Los vehículos seleccionados suman $cap cupos útiles y se requieren $personas (estudiantes y docentes).");
                }
                foreach (Db::select('SELECT id, fecha_hora_salida, fecha_hora_regreso FROM salida_fecha WHERE salida_id = ? ORDER BY fecha_hora_salida', [$id]) as $f) {
                    $this->disp->asignar($veh, $f['fecha_hora_salida'], $f['fecha_hora_regreso'], $f['id'], null, $id);
                }
            } elseif ($tipo === 'externo') {
                $r = Db::uno('SELECT MIN(fecha_hora_salida) AS a, MAX(fecha_hora_regreso) AS b FROM salida_fecha WHERE salida_id = ?', [$id]);
                $contrato = $this->disp->contratoPara(Fechas::diaLocal($r['a']), Fechas::diaLocal($r['b']));
                if ($contrato === null) {
                    throw new NegocioException('SIN_CONTRATO_ACTIVO', 'No hay contrato de transporte externo activo y vigente para esas fechas.');
                }
            }

            Db::actualizar('salida', [
                'estado' => 'aprobada', 'tipo_transporte' => $tipo, 'contrato_id' => $contrato, 'revisado_por' => $actor->id,
                'fecha_revision' => Fechas::ahora(), 'comentario_revision' => trim((string) $comentario) ?: null,
            ], 'id', $id);
            $nueva = Db::uno('SELECT * FROM salida WHERE id = ?', [$id]);
            $this->notif->salida($nueva, 'registrada', $actor);
            Auditoria::registrar($actor, 'UPDATE', 'salida', $id, $s, $nueva);

            $asig = Db::select('SELECT a.vehiculo_id, a.salida_fecha_id, a.ocupado_desde, a.ocupado_hasta FROM asignacion_vehiculo a JOIN salida_fecha sf ON sf.id = a.salida_fecha_id WHERE sf.salida_id = ?', [$id]);
            return ['salida_id' => $id, 'estado' => 'aprobada', 'tipo_transporte' => $tipo, 'asignaciones' => array_map(function ($a) {
                return ['vehiculo_id' => $a['vehiculo_id'], 'salida_fecha_id' => $a['salida_fecha_id'],
                    'ocupado_desde' => Fechas::aIso($a['ocupado_desde']), 'ocupado_hasta' => Fechas::aIso($a['ocupado_hasta'])];
            }, $asig)];
        });
    }

    public function aprobarTutoria(Actor $actor, string $id, ?string $comentario = null): void
    {
        if (!$actor->es('vicerrectoria')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Vicerrectoría puede aprobar solicitudes.');
        }
        Db::transaccion(function () use ($actor, $id, $comentario) {
            $antes = Db::uno('SELECT * FROM tutoria WHERE id = ? FOR UPDATE', [$id]);
            if (!$antes || $antes['estado'] !== 'registrada') {
                throw new NegocioException('ESTADO_INVALIDO', 'La tutoría no existe o no está en estado registrada.');
            }
            Db::actualizar('tutoria', ['estado' => 'aprobada', 'revisado_por' => $actor->id, 'fecha_revision' => Fechas::ahora(),
                'comentario_revision' => trim((string) $comentario) ?: null], 'id', $id);
            $nueva = Db::uno('SELECT * FROM tutoria WHERE id = ?', [$id]);
            $this->notif->tutoria($nueva, 'registrada', $actor);
            Auditoria::registrar($actor, 'UPDATE', 'tutoria', $id, $antes, $nueva);
        });
    }

    /** Rechazar / devolver: comentario obligatorio. */
    public function cambiarEstadoRevision(Actor $actor, string $tipo, string $id, string $nuevo, ?string $comentario): void
    {
        if (!$actor->es('vicerrectoria')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Vicerrectoría puede revisar solicitudes.');
        }
        if (trim((string) $comentario) === '') {
            throw new NegocioException('COMENTARIO_OBLIGATORIO', 'Debe escribir un comentario para ' . ($nuevo === 'rechazada' ? 'rechazar' : 'devolver') . '.');
        }
        if (!in_array($tipo, ['salida', 'tutoria'], true)) {
            throw new NegocioException('TIPO_INVALIDO', 'El tipo debe ser salida o tutoria.');
        }
        Db::transaccion(function () use ($actor, $tipo, $id, $nuevo, $comentario) {
            $antes = Db::uno("SELECT * FROM `$tipo` WHERE id = ? FOR UPDATE", [$id]);
            if (!$antes || $antes['estado'] !== 'registrada') {
                throw new NegocioException('ESTADO_INVALIDO', 'La solicitud no existe o no está en estado registrada.');
            }
            Db::actualizar($tipo, ['estado' => $nuevo, 'revisado_por' => $actor->id, 'fecha_revision' => Fechas::ahora(), 'comentario_revision' => trim((string) $comentario)], 'id', $id);
            $nueva = Db::uno("SELECT * FROM `$tipo` WHERE id = ?", [$id]);
            $tipo === 'salida' ? $this->notif->salida($nueva, 'registrada', $actor) : $this->notif->tutoria($nueva, 'registrada', $actor);
            Auditoria::registrar($actor, 'UPDATE', $tipo, $id, $antes, $nueva);
        });
    }

    /** El autor cancela mientras no esté aprobada; una aprobada solo la cancela Vicerrectoría y libera los vehículos. */
    public function cancelar(Actor $actor, string $tipo, string $id, ?string $comentario = null): void
    {
        if (!in_array($tipo, ['salida', 'tutoria'], true)) {
            throw new NegocioException('TIPO_INVALIDO', 'El tipo debe ser salida o tutoria.');
        }
        Db::transaccion(function () use ($actor, $tipo, $id, $comentario) {
            $antes = Db::uno("SELECT * FROM `$tipo` WHERE id = ? FOR UPDATE", [$id]);
            if (!$antes) {
                throw new NegocioException('NO_ENCONTRADO', $tipo === 'salida' ? 'La salida no existe.' : 'La tutoría no existe.');
            }
            $estado = $antes['estado'];
            $vice = $actor->es('vicerrectoria');
            if ($vice) {
                if (!in_array($estado, ['registrada', 'devuelta', 'aprobada'], true)) {
                    throw new NegocioException('ESTADO_INVALIDO', "No se puede cancelar una solicitud en estado $estado.");
                }
            } elseif ($actor->es('jefe_departamento', 'admin')) {
                $puede = $tipo === 'salida' ? $this->salidas->puedeVer($actor, $id) : $this->tutoriasPuedeVer($actor, $id);
                if (!$puede) {
                    throw new NegocioException('NO_AUTORIZADO', 'No tiene permiso sobre esta solicitud.');
                }
                if (!in_array($estado, ['registrada', 'devuelta'], true)) {
                    throw new NegocioException('ESTADO_INVALIDO', 'Una solicitud aprobada solo puede cancelarla Vicerrectoría.');
                }
            } else {
                throw new NegocioException('NO_AUTORIZADO', 'Su rol no puede cancelar solicitudes.');
            }

            if ($tipo === 'salida') {
                Db::ejecutar('DELETE FROM asignacion_vehiculo WHERE salida_fecha_id IN (SELECT id FROM salida_fecha WHERE salida_id = ?)', [$id]);
            }
            $cambios = ['estado' => 'cancelada'];
            if ($vice) {
                $cambios['revisado_por'] = $actor->id;
                $cambios['fecha_revision'] = Fechas::ahora();
                $cambios['comentario_revision'] = trim((string) $comentario) ?: $antes['comentario_revision'];
            }
            Db::actualizar($tipo, $cambios, 'id', $id);
            $nueva = Db::uno("SELECT * FROM `$tipo` WHERE id = ?", [$id]);
            $tipo === 'salida' ? $this->notif->salida($nueva, $estado, $actor) : $this->notif->tutoria($nueva, $estado, $actor);
            Auditoria::registrar($actor, 'UPDATE', $tipo, $id, $antes, $nueva);
        });
    }

    private function tutoriasPuedeVer(Actor $actor, string $id): bool
    {
        [$w, $p] = TutoriaService::alcance($actor);
        return Db::valor("SELECT t.id FROM tutoria t WHERE t.id = ? AND $w", array_merge([$id], $p)) !== null;
    }

    /**
     * Lo que ve Vicerrectoría al abrir una solicitud: alertas vigentes, competidores por fecha de registro y vehículos sugeridos.
     *
     * @return array<string,mixed>
     */
    public function detalle(Actor $actor, string $tipo, string $id): array
    {
        if (!$actor->es('vicerrectoria', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo Vicerrectoría puede ver el detalle de aprobación.');
        }
        if ($tipo === 'tutoria') {
            $t = Db::uno('SELECT * FROM tutoria WHERE id = ?', [$id]);
            if (!$t) {
                throw new NegocioException('NO_ENCONTRADO', 'La tutoría no existe.');
            }
            $al = $this->alertas->alertasTutoria($actor, ['tutoria_id' => $id, 'docente_id' => $t['docente_id'],
                'fecha_salida' => Fechas::aIso($t['fecha_salida']), 'fecha_regreso' => Fechas::aIso($t['fecha_regreso'])]);
            return ['tipo' => 'tutoria', 'registrada_el' => Fechas::aIso($t['created_at']), 'alertas' => $al['alertas'],
                'competidores' => [], 'vehiculos_sugeridos' => []];
        }
        if ($tipo !== 'salida') {
            throw new NegocioException('TIPO_INVALIDO', 'El tipo debe ser salida o tutoria.');
        }
        $s = Db::uno('SELECT * FROM salida WHERE id = ?', [$id]);
        if (!$s) {
            throw new NegocioException('NO_ENCONTRADO', 'La salida no existe.');
        }
        $fechas = Db::select('SELECT fecha_hora_salida, fecha_hora_regreso FROM salida_fecha WHERE salida_id = ? ORDER BY fecha_hora_salida', [$id]);
        $fechasIso = array_map(function ($f) {
            return ['fecha_hora_salida' => Fechas::aIso($f['fecha_hora_salida']), 'fecha_hora_regreso' => Fechas::aIso($f['fecha_hora_regreso'])];
        }, $fechas);

        $al = $this->alertas->alertasSalida($actor, [
            'salida_id' => $id,
            'programas' => array_column(Db::select('SELECT programa_id FROM salida_programa WHERE salida_id = ?', [$id]), 'programa_id'),
            'ciudades' => array_column(Db::select('SELECT ciudad_id FROM salida_ciudad WHERE salida_id = ?', [$id]), 'ciudad_id'),
            'num_estudiantes' => (int) $s['num_estudiantes'], 'num_docentes' => (int) $s['num_docentes'],
            'requiere_transporte_institucional' => (bool) $s['requiere_transporte_institucional'], 'fechas' => $fechasIso,
        ]);

        // Competidores: otras REGISTRADAS con transporte institucional cuyas ventanas (con revisión) se cruzan, por fecha de registro.
        $mias = array_map(function ($f) {
            return [$f['fecha_hora_salida'], $this->cfg->hastaRevision($f['fecha_hora_regreso'])];
        }, $fechas);
        $competidores = [];
        foreach (Db::select("SELECT * FROM salida WHERE estado = 'registrada' AND requiere_transporte_institucional = 1 AND id <> ? ORDER BY created_at", [$id]) as $o) {
            $of = Db::select('SELECT fecha_hora_salida, fecha_hora_regreso FROM salida_fecha WHERE salida_id = ? ORDER BY fecha_hora_salida', [$o['id']]);
            $cruza = false;
            foreach ($of as $x) {
                $fin = $this->cfg->hastaRevision($x['fecha_hora_regreso']);
                foreach ($mias as [$a, $b]) {
                    if ($x['fecha_hora_salida'] < $b && $a < $fin) {
                        $cruza = true;
                        break 2;
                    }
                }
            }
            if ($cruza) {
                $nombres = array_values(array_unique(array_column(Db::select('SELECT p.nombre FROM salida_programa sp JOIN programa p ON p.id = sp.programa_id WHERE sp.salida_id = ?', [$o['id']]), 'nombre')));
                sort($nombres);
                $competidores[] = ['salida_id' => $o['id'], 'registrada_el' => Fechas::aIso($o['created_at']),
                    'programas' => $nombres ? implode(', ', $nombres) : null, 'num_personas' => (int) $o['num_estudiantes'] + (int) $o['num_docentes'],
                    'fechas' => array_map(function ($f) {
                        return ['fecha_hora_salida' => Fechas::aIso($f['fecha_hora_salida']), 'fecha_hora_regreso' => Fechas::aIso($f['fecha_hora_regreso'])];
                    }, $of)];
            }
        }

        $rangos = array_map(function ($f) {
            return ['desde' => $f['fecha_hora_salida'], 'hasta' => $f['fecha_hora_regreso']];
        }, $fechasIso);
        $sug = $s['requiere_transporte_institucional'] ? $this->disp->sugerir((int) $s['num_estudiantes'] + (int) $s['num_docentes'], $rangos, $id) : [];

        return [
            'tipo' => 'salida', 'registrada_el' => Fechas::aIso($s['created_at']), 'alertas' => $al['alertas'],
            'transporte_externo_disponible' => $al['transporte_externo_disponible'], 'contrato_id' => $al['contrato_id'],
            'requiere_conductor_adicional' => (bool) $s['requiere_conductor_adicional'],
            'competidores' => $competidores, 'vehiculos_sugeridos' => $sug,
        ];
    }
}
