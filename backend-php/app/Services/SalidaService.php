<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_guardar_salida y de las consultas de salidas (con el alcance que en Supabase daba RLS). */
final class SalidaService
{
    private Config $cfg;
    private AlertasService $alertas;
    private Notificador $notif;

    public function __construct(Config $cfg, AlertasService $alertas, Notificador $notif)
    {
        $this->cfg = $cfg;
        $this->alertas = $alertas;
        $this->notif = $notif;
    }

    /**
     * Fragmento SQL con el alcance de lectura por rol (equivale a fn_puede_ver_salida).
     *
     * @return array{0:string,1:list<string>}
     */
    public static function alcance(Actor $a, string $alias = 's'): array
    {
        switch ($a->rol) {
            case 'admin':
            case 'vicerrectoria':
                return ['1 = 1', []];
            case 'servicios_generales':
                return ["$alias.estado = 'aprobada'", []];
            case 'jefe_departamento':
                return ["($alias.creado_por = ? OR EXISTS (SELECT 1 FROM salida_programa sp WHERE sp.salida_id = $alias.id
                    AND sp.programa_id IN (SELECT programa_id FROM usuario_programa WHERE usuario_id = ?)))", [$a->id, $a->id]];
        }
        return ['1 = 0', []];
    }

    public function puedeVer(Actor $a, string $id): bool
    {
        [$w, $p] = self::alcance($a);
        return Db::valor("SELECT s.id FROM salida s WHERE s.id = ? AND $w", array_merge([$id], $p)) !== null;
    }

    /**
     * @param array<string,mixed> $p payload (ver docs/api.md)
     * @return array<string,mixed>
     */
    public function guardar(Actor $actor, array $p): array
    {
        if (!$actor->es('jefe_departamento', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo los jefes de departamento pueden registrar salidas.');
        }
        return Db::transaccion(function () use ($actor, $p) {
            $id = !empty($p['id']) ? (string) $p['id'] : null;
            $uniq = function (string $k) use ($p): array {
                return array_values(array_unique(array_map('strval', (array) ($p[$k] ?? []))));
            };
            $programas = $uniq('programas');
            $asignaturas = $uniq('asignaturas');
            $docentes = $uniq('docentes');
            $ciudades = $uniq('ciudades');
            $est = (int) ($p['num_estudiantes'] ?? 0);
            $requiere = !empty($p['requiere_transporte_institucional']);
            $tipo = (string) (($p['tipo_transporte'] ?? '') ?: 'ninguno');
            $lugar = trim((string) ($p['lugar'] ?? ''));
            $objetivo = trim((string) ($p['objetivo'] ?? ''));

            if (!$programas) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar al menos un programa.');
            }
            if (!$asignaturas) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar al menos una asignatura.');
            }
            if (!$ciudades) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar al menos una ciudad de práctica.');
            }
            if (!$docentes) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar al menos un docente tutor.');
            }
            if ($lugar === '') {
                throw new NegocioException('VALIDACION', 'El lugar de práctica es obligatorio.');
            }
            if ($objetivo === '') {
                throw new NegocioException('VALIDACION', 'El objetivo de la práctica es obligatorio.');
            }
            if ($est <= 0) {
                throw new NegocioException('VALIDACION', 'El número de estudiantes debe ser mayor que 0.');
            }

            if ($actor->es('jefe_departamento') && array_diff($programas, $actor->programas())) {
                throw new NegocioException('PROGRAMA_NO_PERMITIDO', 'No puede registrar salidas de programas que no tiene asignados.');
            }

            $fechas = $p['fechas'] ?? null;
            if (!is_array($fechas) || count($fechas) === 0) {
                throw new NegocioException('FECHAS_INVALIDAS', 'Debe indicar al menos una fecha de salida y regreso.');
            }
            $rangos = [];
            foreach ($fechas as $f) {
                if (empty($f['fecha_hora_salida']) || empty($f['fecha_hora_regreso'])) {
                    throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
                }
                $a = Fechas::aDb((string) $f['fecha_hora_salida']);
                $b = Fechas::aDb((string) $f['fecha_hora_regreso']);
                if ($b <= $a) {
                    throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
                }
                if ($a <= Fechas::ahora()) {
                    throw new NegocioException('FECHAS_INVALIDAS', 'La fecha y hora de salida deben ser posteriores a la hora actual.');
                }
                $rangos[] = [$a, $b];
            }
            for ($i = 0; $i < count($rangos); $i++) {
                for ($j = $i + 1; $j < count($rangos); $j++) {
                    if ($rangos[$i][0] < $rangos[$j][1] && $rangos[$j][0] < $rangos[$i][1]) {
                        throw new NegocioException('FECHAS_INVALIDAS', 'Las fechas de una misma salida no pueden solaparse.');
                    }
                }
            }

            $actual = null;
            if ($id !== null) {
                $actual = Db::uno('SELECT * FROM salida WHERE id = ? FOR UPDATE', [$id]);
                if (!$actual) {
                    throw new NegocioException('NO_ENCONTRADO', 'La salida no existe.');
                }
                if (!$this->puedeVer($actor, $id)) {
                    throw new NegocioException('NO_AUTORIZADO', 'No tiene permiso sobre esta salida.');
                }
                if (!in_array($actual['estado'], ['registrada', 'devuelta'], true)) {
                    throw new NegocioException('ESTADO_INVALIDO', 'Solo se pueden editar salidas en estado registrada o devuelta (estado actual: ' . $actual['estado'] . ').');
                }
                $periodo = $actual['periodo_id'];
            } else {
                $periodo = !empty($p['periodo_id'])
                    ? Db::valor('SELECT id FROM periodo_academico WHERE id = ?', [$p['periodo_id']])
                    : Db::valor('SELECT id FROM periodo_academico WHERE activo = 1');
                if ($periodo === null) {
                    throw new NegocioException('SIN_PERIODO_ACTIVO', 'No hay un periodo académico activo.');
                }
            }

            [$obsOk, $claves, $poliza, $viaticos, $inscripcion] = $this->validarObservaciones((array) ($p['observaciones'] ?? []), 'salida');
            if (in_array('bus_institucional', $claves, true) && in_array('sin_bus', $claves, true)) {
                throw new NegocioException('OBSERVACIONES_EXCLUYENTES', 'No puede marcar a la vez "se requiere bus institucional" y "no se requiere bus institucional".');
            }
            if ((in_array('bus_institucional', $claves, true) && !$requiere) || (in_array('sin_bus', $claves, true) && $requiere)) {
                throw new NegocioException('OBSERVACION_TRANSPORTE_INCONSISTENTE', 'La observación de bus institucional no coincide con "¿Requiere transporte institucional?".');
            }

            $al = $this->alertas->alertasSalida($actor, array_merge($p, [
                'salida_id' => $id, 'num_docentes' => count($docentes), 'programas' => $programas, 'ciudades' => $ciudades,
            ]));
            $contrato = null;
            if (!$requiere) {
                $tipo = 'ninguno';
            } else {
                if (!in_array($tipo, ['propio', 'externo', 'ninguno'], true)) {
                    throw new NegocioException('VALIDACION', 'Tipo de transporte inválido.');
                }
                if ($tipo === 'propio' && !$al['transporte_propio_permitido']) {
                    $roja = null;
                    foreach ($al['alertas'] as $x) {
                        if ($x['nivel'] === 'roja') {
                            $roja = $x['mensaje'];
                            break;
                        }
                    }
                    throw new NegocioException('SIN_CUPO', $roja ?? 'No hay vehículos institucionales disponibles para esas fechas.');
                }
                if ($tipo === 'externo') {
                    $contrato = $al['contrato_id'];
                    if ($contrato === null) {
                        throw new NegocioException('SIN_CONTRATO_ACTIVO', 'No hay contrato de transporte externo activo para esas fechas.');
                    }
                }
                // Quien registra solo indica si requiere transporte; el vehículo lo asigna Vicerrectoría al aprobar.
            }
            $conductor = !empty($al['requiere_conductor_adicional']) ? 1 : 0;
            $libre = trim((string) ($p['observacion_libre'] ?? '')) ?: null;
            $d = $p['lugar_detalle'] ?? null;
            $detalle = is_array($d) ? json_encode($d, JSON_UNESCAPED_UNICODE) : null;

            $campos = [
                'objetivo' => $objetivo, 'lugar' => $lugar, 'lugar_detalle' => $detalle, 'num_estudiantes' => $est, 'num_docentes' => count($docentes),
                'requiere_transporte_institucional' => $requiere ? 1 : 0, 'tipo_transporte' => $tipo, 'contrato_id' => $contrato,
                'requiere_conductor_adicional' => $conductor, 'requiere_poliza' => $poliza ? 1 : 0, 'num_docentes_viaticos' => $viaticos,
                'inscripcion_por_estudiante' => $inscripcion, 'observacion_libre' => $libre, 'estado' => 'registrada',
            ];
            if ($id === null) {
                $id = Db::uuid();
                Db::insertar('salida', array_merge(['id' => $id, 'periodo_id' => $periodo, 'creado_por' => $actor->id], $campos));
            } else {
                Db::actualizar('salida', $campos, 'id', $id);
                foreach (['salida_programa', 'salida_asignatura', 'salida_docente', 'salida_ciudad', 'salida_fecha', 'salida_observacion'] as $t) {
                    Db::ejecutar("DELETE FROM `$t` WHERE salida_id = ?", [$id]);
                }
            }
            foreach ($programas as $x) {
                Db::insertar('salida_programa', ['salida_id' => $id, 'programa_id' => $x]);
            }
            foreach ($asignaturas as $x) {
                Db::insertar('salida_asignatura', ['salida_id' => $id, 'asignatura_id' => $x]);
            }
            foreach ($docentes as $x) {
                Db::insertar('salida_docente', ['salida_id' => $id, 'docente_id' => $x]);
            }
            foreach ($ciudades as $x) {
                Db::insertar('salida_ciudad', ['salida_id' => $id, 'ciudad_id' => $x]);
            }
            foreach ($rangos as $r) {
                Db::insertar('salida_fecha', ['id' => Db::uuid(), 'salida_id' => $id, 'fecha_hora_salida' => $r[0], 'fecha_hora_regreso' => $r[1]]);
            }
            foreach ($obsOk as $o) {
                Db::insertar('salida_observacion', ['salida_id' => $id, 'observacion_id' => $o['observacion_id'], 'valor' => $o['valor']]);
            }

            $fila = Db::uno('SELECT * FROM salida WHERE id = ?', [$id]);
            $this->notif->salida($fila, $actual ? $actual['estado'] : null, $actor);
            Auditoria::registrar($actor, $actual ? 'UPDATE' : 'INSERT', 'salida', $id, $actual, $fila);

            return ['salida_id' => $id, 'estado' => 'registrada', 'tipo_transporte' => $tipo,
                'requiere_conductor_adicional' => (bool) $conductor, 'alertas' => $al['alertas']];
        });
    }

    /**
     * Valida las observaciones predeterminadas y deriva póliza, viáticos e inscripción.
     *
     * @return array{0:list<array{observacion_id:string,valor:?string}>,1:list<string>,2:bool,3:?int,4:?float}
     */
    public function validarObservaciones(array $lista, string $aplicaA): array
    {
        $ok = [];
        $claves = [];
        $poliza = false;
        $viaticos = null;
        $inscripcion = null;
        foreach ($lista as $o) {
            $row = Db::uno('SELECT * FROM observacion_predefinida WHERE id = ? AND activo = 1 AND aplica_a = ?', [(string) ($o['observacion_id'] ?? ''), $aplicaA]);
            if (!$row) {
                throw new NegocioException('OBSERVACION_INVALIDA', 'Una de las observaciones seleccionadas no existe o no aplica a ' . ($aplicaA === 'salida' ? 'salidas' : 'tutorías') . '.');
            }
            if (in_array($row['clave'], $claves, true)) {
                continue;
            }
            $claves[] = $row['clave'];
            $valor = trim((string) ($o['valor'] ?? '')) ?: null;
            if ($row['requiere_valor']) {
                if ($valor === null) {
                    throw new NegocioException('VALIDACION', 'La observación "' . $row['texto'] . '" requiere un valor.');
                }
                if ($aplicaA === 'salida') {
                    $entero = $row['tipo_valor'] === 'entero';
                    if ($entero ? !preg_match('/^\d+$/', $valor) : !preg_match('/^\d+(\.\d+)?$/', $valor)) {
                        throw new NegocioException('VALIDACION', 'La observación "' . $row['texto'] . '" requiere un ' . ($entero ? 'número entero.' : 'valor numérico.'));
                    }
                    if ((float) $valor <= 0) {
                        throw new NegocioException('VALIDACION', 'La observación "' . $row['texto'] . '" requiere un valor mayor que 0.');
                    }
                    if ($row['clave'] === 'viaticos_docentes') {
                        $viaticos = (int) $valor;
                    }
                    if ($row['clave'] === 'inscripcion') {
                        $inscripcion = (float) $valor;
                    }
                }
            } else {
                $valor = null;
            }
            if ($row['clave'] === 'poliza') {
                $poliza = true;
            }
            $ok[] = ['observacion_id' => $row['id'], 'valor' => $valor];
        }
        return [$ok, $claves, $poliza, $viaticos, $inscripcion];
    }

    /**
     * @param array<string,mixed> $f estado, estados[], periodo_id, programa_id, facultad_id, desde, hasta (yyyy-MM-dd)
     * @return list<array<string,mixed>>
     */
    public function listar(Actor $actor, array $f = []): array
    {
        [$w, $params] = self::alcance($actor);
        $sql = "SELECT s.* FROM salida s WHERE $w";
        if (!empty($f['estado'])) {
            $sql .= ' AND s.estado = ?';
            $params[] = $f['estado'];
        }
        if (!empty($f['estados'])) {
            $e = (array) $f['estados'];
            $sql .= ' AND s.estado IN (' . Db::marcas($e) . ')';
            $params = array_merge($params, $e);
        }
        if (!empty($f['periodo_id'])) {
            $sql .= ' AND s.periodo_id = ?';
            $params[] = $f['periodo_id'];
        }
        if (!empty($f['programa_id'])) {
            $sql .= ' AND EXISTS (SELECT 1 FROM salida_programa x WHERE x.salida_id = s.id AND x.programa_id = ?)';
            $params[] = $f['programa_id'];
        }
        if (!empty($f['facultad_id'])) {
            $sql .= ' AND EXISTS (SELECT 1 FROM salida_programa x JOIN programa p ON p.id = x.programa_id WHERE x.salida_id = s.id AND p.facultad_id = ?)';
            $params[] = $f['facultad_id'];
        }
        if (!empty($f['desde'])) {
            $sql .= ' AND EXISTS (SELECT 1 FROM salida_fecha y WHERE y.salida_id = s.id AND y.fecha_hora_regreso >= ?)';
            $params[] = Fechas::limiteDia($f['desde']);
        }
        if (!empty($f['hasta'])) {
            $sql .= ' AND EXISTS (SELECT 1 FROM salida_fecha y WHERE y.salida_id = s.id AND y.fecha_hora_salida <= ?)';
            $params[] = Fechas::limiteDia($f['hasta'], true);
        }
        $sql .= ' ORDER BY s.created_at DESC';
        return $this->hidratar(Db::select($sql, $params));
    }

    /** @return array<string,mixed> */
    public function obtener(Actor $actor, string $id): array
    {
        [$w, $params] = self::alcance($actor);
        $fila = Db::select("SELECT s.* FROM salida s WHERE s.id = ? AND $w", array_merge([$id], $params));
        if (!$fila) {
            throw new NegocioException('NO_ENCONTRADO', 'La salida no existe o no está disponible para su rol.');
        }
        return $this->hidratar($fila)[0];
    }

    /**
     * Arma el objeto Salida con sus relaciones (mismos campos que el frontend espera tras aCamel).
     *
     * @param list<array<string,mixed>> $filas
     * @return list<array<string,mixed>>
     */
    public function hidratar(array $filas): array
    {
        if (!$filas) {
            return [];
        }
        $ids = array_column($filas, 'id');
        $in = Db::marcas($ids);
        $agrupar = function (array $rows): array {
            $r = [];
            foreach ($rows as $f) {
                $r[$f['salida_id']][] = $f;
            }
            return $r;
        };
        $quitar = function (array $f): array {
            return array_diff_key($f, ['salida_id' => 1]);
        };

        $progs = $agrupar(Db::select("SELECT sp.salida_id, p.id, p.nombre, p.facultad_id, fa.nombre AS facultad_nombre, fa.sigla AS facultad_sigla
            FROM salida_programa sp JOIN programa p ON p.id = sp.programa_id JOIN facultad fa ON fa.id = p.facultad_id WHERE sp.salida_id IN ($in) ORDER BY p.nombre", $ids));
        $asigs = $agrupar(Db::select("SELECT sa.salida_id, a.id, a.nombre FROM salida_asignatura sa JOIN asignatura a ON a.id = sa.asignatura_id WHERE sa.salida_id IN ($in) ORDER BY a.nombre", $ids));
        $docs = $agrupar(Db::select("SELECT sd.salida_id, d.id, d.nombre_completo FROM salida_docente sd JOIN docente d ON d.id = sd.docente_id WHERE sd.salida_id IN ($in) ORDER BY d.nombre_completo", $ids));
        $ciuds = $agrupar(Db::select("SELECT sc.salida_id, c.id, c.nombre, c.departamento_id, de.nombre AS departamento_nombre, de.region_caribe
            FROM salida_ciudad sc JOIN ciudad c ON c.id = sc.ciudad_id JOIN departamento de ON de.id = c.departamento_id WHERE sc.salida_id IN ($in) ORDER BY c.nombre", $ids));
        $fechas = $agrupar(Db::select("SELECT salida_id, id, fecha_hora_salida, fecha_hora_regreso FROM salida_fecha WHERE salida_id IN ($in) ORDER BY fecha_hora_salida", $ids));
        $obs = $agrupar(Db::select("SELECT so.salida_id, so.observacion_id, so.valor, op.texto, op.clave FROM salida_observacion so
            JOIN observacion_predefinida op ON op.id = so.observacion_id WHERE so.salida_id IN ($in) ORDER BY op.orden", $ids));
        $asig = $agrupar(Db::select("SELECT sf.salida_id, a.vehiculo_id, v.nombre AS vehiculo_nombre, sf.id AS salida_fecha_id, a.ocupado_desde, a.ocupado_hasta
            FROM asignacion_vehiculo a JOIN salida_fecha sf ON sf.id = a.salida_fecha_id JOIN vehiculo v ON v.id = a.vehiculo_id WHERE sf.salida_id IN ($in) ORDER BY a.ocupado_desde", $ids));

        $creadores = array_values(array_unique(array_column($filas, 'creado_por')));
        $nombres = [];
        foreach (Db::select('SELECT id, nombre FROM usuarios WHERE id IN (' . Db::marcas($creadores) . ')', $creadores) as $u) {
            $nombres[$u['id']] = $u['nombre'];
        }

        $salida = [];
        foreach ($filas as $s) {
            $id = $s['id'];
            $salida[] = [
                'id' => $id, 'periodo_id' => $s['periodo_id'], 'estado' => $s['estado'], 'creado_por' => $s['creado_por'],
                'creado_por_nombre' => $nombres[$s['creado_por']] ?? null, 'objetivo' => $s['objetivo'], 'lugar' => $s['lugar'],
                'lugar_detalle' => $s['lugar_detalle'] ? json_decode($s['lugar_detalle'], true) : null,
                'num_estudiantes' => (int) $s['num_estudiantes'], 'num_docentes' => (int) $s['num_docentes'],
                'requiere_transporte_institucional' => (bool) $s['requiere_transporte_institucional'], 'tipo_transporte' => $s['tipo_transporte'],
                'contrato_id' => $s['contrato_id'], 'requiere_conductor_adicional' => (bool) $s['requiere_conductor_adicional'],
                'requiere_poliza' => (bool) $s['requiere_poliza'],
                'num_docentes_viaticos' => $s['num_docentes_viaticos'] === null ? null : (int) $s['num_docentes_viaticos'],
                'inscripcion_por_estudiante' => $s['inscripcion_por_estudiante'] === null ? null : (float) $s['inscripcion_por_estudiante'],
                'observacion_libre' => $s['observacion_libre'], 'comentario_revision' => $s['comentario_revision'],
                'fecha_revision' => Fechas::aIso($s['fecha_revision']), 'created_at' => Fechas::aIso($s['created_at']),
                'programas' => array_map($quitar, $progs[$id] ?? []),
                'asignaturas' => array_map($quitar, $asigs[$id] ?? []),
                'docentes' => array_map($quitar, $docs[$id] ?? []),
                'ciudades' => array_map(function ($c) use ($quitar) {
                    return array_merge($quitar($c), ['region_caribe' => (bool) $c['region_caribe']]);
                }, $ciuds[$id] ?? []),
                'fechas' => array_map(function ($f) {
                    return ['id' => $f['id'], 'fecha_hora_salida' => Fechas::aIso($f['fecha_hora_salida']), 'fecha_hora_regreso' => Fechas::aIso($f['fecha_hora_regreso'])];
                }, $fechas[$id] ?? []),
                'observaciones' => array_map($quitar, $obs[$id] ?? []),
                'asignaciones' => array_map(function ($a) {
                    return ['vehiculo_id' => $a['vehiculo_id'], 'vehiculo_nombre' => $a['vehiculo_nombre'], 'salida_fecha_id' => $a['salida_fecha_id'],
                        'ocupado_desde' => Fechas::aIso($a['ocupado_desde']), 'ocupado_hasta' => Fechas::aIso($a['ocupado_hasta'])];
                }, $asig[$id] ?? []),
            ];
        }
        return $salida;
    }
}
