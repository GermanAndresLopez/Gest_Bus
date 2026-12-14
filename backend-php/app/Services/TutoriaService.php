<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_guardar_tutoria y de las consultas de tutorías. Las tutorías NUNCA tocan la flota. */
final class TutoriaService
{
    private AlertasService $alertas;
    private SalidaService $salidas;
    private Notificador $notif;

    public function __construct(AlertasService $alertas, SalidaService $salidas, Notificador $notif)
    {
        $this->alertas = $alertas;
        $this->salidas = $salidas;
        $this->notif = $notif;
    }

    /** @return array{0:string,1:list<string>} */
    public static function alcance(Actor $a, string $alias = 't'): array
    {
        switch ($a->rol) {
            case 'admin':
            case 'vicerrectoria':
                return ['1 = 1', []];
            case 'jefe_departamento':
                return ["($alias.creado_por = ? OR $alias.programa_id IN (SELECT programa_id FROM usuario_programa WHERE usuario_id = ?))", [$a->id, $a->id]];
        }
        return ['1 = 0', []]; // Servicios Generales no ve tutorías: no usan flota.
    }

    public function puedeVer(Actor $a, string $id): bool
    {
        [$w, $p] = self::alcance($a);
        return Db::valor("SELECT t.id FROM tutoria t WHERE t.id = ? AND $w", array_merge([$id], $p)) !== null;
    }

    /**
     * @param array<string,mixed> $p
     * @return array<string,mixed>
     */
    public function guardar(Actor $actor, array $p): array
    {
        if (!$actor->es('jefe_departamento', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo los jefes de departamento pueden registrar tutorías.');
        }
        return Db::transaccion(function () use ($actor, $p) {
            $id = !empty($p['id']) ? (string) $p['id'] : null;
            $programa = !empty($p['programa_id']) ? (string) $p['programa_id'] : null;
            $asignatura = !empty($p['asignatura_id']) ? (string) $p['asignatura_id'] : null;
            $docente = !empty($p['docente_id']) ? (string) $p['docente_id'] : null;
            $ciudades = array_values(array_unique(array_map('strval', (array) ($p['ciudades'] ?? []))));
            $lugar = trim((string) ($p['lugar'] ?? ''));
            $medio = $p['medio_transporte'] ?? null;
            $estudiantes = $p['estudiantes'] ?? [];

            if ($programa === null) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar el programa.');
            }
            if ($asignatura === null) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar la asignatura.');
            }
            if ($docente === null) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar el docente tutor o supervisor.');
            }
            if (!$ciudades) {
                throw new NegocioException('VALIDACION', 'Debe seleccionar al menos una ciudad de práctica.');
            }
            if ($lugar === '') {
                throw new NegocioException('VALIDACION', 'El lugar de tutoría o supervisión es obligatorio.');
            }
            if (!in_array($medio, ['aereo', 'terrestre'], true)) {
                throw new NegocioException('VALIDACION', 'El medio de transporte debe ser aéreo o terrestre.');
            }
            if (empty($p['fecha_salida']) || empty($p['fecha_regreso'])) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso no puede ser anterior a la de salida.');
            }
            $ini = Fechas::aDb((string) $p['fecha_salida']);
            $fin = Fechas::aDb((string) $p['fecha_regreso']);
            if ($fin < $ini) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso no puede ser anterior a la de salida.');
            }
            if (Fechas::diaLocal($ini) < Fechas::diaLocal(Fechas::ahora())) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de salida no puede ser anterior a hoy.');
            }
            if (!is_array($estudiantes) || !$estudiantes) {
                throw new NegocioException('VALIDACION', 'Debe registrar al menos un estudiante supervisado.');
            }
            foreach ($estudiantes as $e) {
                if (trim((string) ($e['nombre'] ?? '')) === '') {
                    throw new NegocioException('VALIDACION', 'Todos los estudiantes supervisados deben tener nombre.');
                }
            }
            if ($actor->es('jefe_departamento') && !in_array($programa, $actor->programas(), true)) {
                throw new NegocioException('PROGRAMA_NO_PERMITIDO', 'No puede registrar tutorías de programas que no tiene asignados.');
            }
            if (Db::valor('SELECT id FROM asignatura WHERE id = ? AND programa_id = ?', [$asignatura, $programa]) === null) {
                throw new NegocioException('VALIDACION', 'La asignatura no pertenece al programa seleccionado.');
            }

            if (isset($p['duracion_dias']) && $p['duracion_dias'] !== '') {
                $dur = (float) $p['duracion_dias'];
            } else {
                $dur = (float) ((strtotime(Fechas::diaLocal($fin)) - strtotime(Fechas::diaLocal($ini))) / 86400 + 1);
            }
            if ($dur <= 0 || fmod($dur * 2, 1.0) !== 0.0) {
                throw new NegocioException('VALIDACION', 'La duración debe ser mayor que 0 y en pasos de 0,5 días.');
            }

            $actual = null;
            if ($id !== null) {
                $actual = Db::uno('SELECT * FROM tutoria WHERE id = ? FOR UPDATE', [$id]);
                if (!$actual) {
                    throw new NegocioException('NO_ENCONTRADO', 'La tutoría no existe.');
                }
                if (!$this->puedeVer($actor, $id)) {
                    throw new NegocioException('NO_AUTORIZADO', 'No tiene permiso sobre esta tutoría.');
                }
                if (!in_array($actual['estado'], ['registrada', 'devuelta'], true)) {
                    throw new NegocioException('ESTADO_INVALIDO', 'Solo se pueden editar tutorías en estado registrada o devuelta (estado actual: ' . $actual['estado'] . ').');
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

            [$obsOk] = $this->salidas->validarObservaciones((array) ($p['observaciones'] ?? []), 'tutoria');
            $al = $this->alertas->alertasTutoria($actor, ['tutoria_id' => $id, 'docente_id' => $docente, 'fecha_salida' => $p['fecha_salida'], 'fecha_regreso' => $p['fecha_regreso']]);

            $campos = [
                'programa_id' => $programa, 'asignatura_id' => $asignatura, 'docente_id' => $docente, 'lugar' => $lugar, 'medio_transporte' => $medio,
                'fecha_salida' => $ini, 'fecha_regreso' => $fin, 'duracion_dias' => $dur,
                'observacion_libre' => trim((string) ($p['observacion_libre'] ?? '')) ?: null, 'estado' => 'registrada',
            ];
            if ($id === null) {
                $id = Db::uuid();
                Db::insertar('tutoria', array_merge(['id' => $id, 'periodo_id' => $periodo, 'creado_por' => $actor->id], $campos));
            } else {
                Db::actualizar('tutoria', $campos, 'id', $id);
                foreach (['tutoria_ciudad', 'tutoria_estudiante', 'tutoria_observacion'] as $t) {
                    Db::ejecutar("DELETE FROM `$t` WHERE tutoria_id = ?", [$id]);
                }
            }
            foreach ($ciudades as $c) {
                Db::insertar('tutoria_ciudad', ['tutoria_id' => $id, 'ciudad_id' => $c]);
            }
            foreach ($estudiantes as $e) {
                Db::insertar('tutoria_estudiante', ['id' => Db::uuid(), 'tutoria_id' => $id, 'nombre' => trim((string) $e['nombre']),
                    'identificacion' => trim((string) ($e['identificacion'] ?? '')) ?: null]);
            }
            foreach ($obsOk as $o) {
                Db::insertar('tutoria_observacion', ['tutoria_id' => $id, 'observacion_id' => $o['observacion_id'], 'valor' => $o['valor']]);
            }

            $fila = Db::uno('SELECT * FROM tutoria WHERE id = ?', [$id]);
            $this->notif->tutoria($fila, $actual ? $actual['estado'] : null, $actor);
            Auditoria::registrar($actor, $actual ? 'UPDATE' : 'INSERT', 'tutoria', $id, $actual, $fila);

            return ['tutoria_id' => $id, 'estado' => 'registrada', 'duracion_dias' => $dur, 'alertas' => $al['alertas']];
        });
    }

    /**
     * @param array<string,mixed> $f estado, estados[], periodo_id, programa_id, facultad_id, desde, hasta
     * @return list<array<string,mixed>>
     */
    public function listar(Actor $actor, array $f = []): array
    {
        [$w, $params] = self::alcance($actor);
        $sql = "SELECT t.* FROM tutoria t WHERE $w";
        if (!empty($f['estado'])) {
            $sql .= ' AND t.estado = ?';
            $params[] = $f['estado'];
        }
        if (!empty($f['estados'])) {
            $e = (array) $f['estados'];
            $sql .= ' AND t.estado IN (' . Db::marcas($e) . ')';
            $params = array_merge($params, $e);
        }
        if (!empty($f['periodo_id'])) {
            $sql .= ' AND t.periodo_id = ?';
            $params[] = $f['periodo_id'];
        }
        if (!empty($f['programa_id'])) {
            $sql .= ' AND t.programa_id = ?';
            $params[] = $f['programa_id'];
        }
        if (!empty($f['facultad_id'])) {
            $sql .= ' AND t.programa_id IN (SELECT id FROM programa WHERE facultad_id = ?)';
            $params[] = $f['facultad_id'];
        }
        if (!empty($f['desde'])) {
            $sql .= ' AND t.fecha_regreso >= ?';
            $params[] = Fechas::limiteDia($f['desde']);
        }
        if (!empty($f['hasta'])) {
            $sql .= ' AND t.fecha_salida <= ?';
            $params[] = Fechas::limiteDia($f['hasta'], true);
        }
        $sql .= ' ORDER BY t.created_at DESC';
        return $this->hidratar(Db::select($sql, $params));
    }

    /** @return array<string,mixed> */
    public function obtener(Actor $actor, string $id): array
    {
        [$w, $params] = self::alcance($actor);
        $fila = Db::select("SELECT t.* FROM tutoria t WHERE t.id = ? AND $w", array_merge([$id], $params));
        if (!$fila) {
            throw new NegocioException('NO_ENCONTRADO', 'La tutoría no existe o no está disponible para su rol.');
        }
        return $this->hidratar($fila)[0];
    }

    /**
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
                $r[$f['tutoria_id']][] = $f;
            }
            return $r;
        };
        $quitar = function (array $f): array {
            return array_diff_key($f, ['tutoria_id' => 1]);
        };
        $ciud = $agrupar(Db::select("SELECT tc.tutoria_id, c.id, c.nombre FROM tutoria_ciudad tc JOIN ciudad c ON c.id = tc.ciudad_id WHERE tc.tutoria_id IN ($in) ORDER BY c.nombre", $ids));
        $est = $agrupar(Db::select("SELECT tutoria_id, nombre, identificacion FROM tutoria_estudiante WHERE tutoria_id IN ($in) ORDER BY nombre", $ids));
        $obs = $agrupar(Db::select("SELECT t.tutoria_id, t.observacion_id, t.valor, op.texto, op.clave FROM tutoria_observacion t
            JOIN observacion_predefinida op ON op.id = t.observacion_id WHERE t.tutoria_id IN ($in) ORDER BY op.orden", $ids));
        $progIds = array_values(array_unique(array_column($filas, 'programa_id')));
        $progs = [];
        foreach (Db::select('SELECT p.id, p.nombre, p.facultad_id, fa.nombre AS facultad_nombre, fa.sigla FROM programa p JOIN facultad fa ON fa.id = p.facultad_id WHERE p.id IN (' . Db::marcas($progIds) . ')', $progIds) as $p) {
            $progs[$p['id']] = $p;
        }
        $asigIds = array_values(array_unique(array_column($filas, 'asignatura_id')));
        $asigs = [];
        foreach (Db::select('SELECT id, nombre FROM asignatura WHERE id IN (' . Db::marcas($asigIds) . ')', $asigIds) as $a) {
            $asigs[$a['id']] = $a['nombre'];
        }
        $docIds = array_values(array_unique(array_column($filas, 'docente_id')));
        $docs = [];
        foreach (Db::select('SELECT id, nombre_completo FROM docente WHERE id IN (' . Db::marcas($docIds) . ')', $docIds) as $d) {
            $docs[$d['id']] = $d['nombre_completo'];
        }
        $creIds = array_values(array_unique(array_column($filas, 'creado_por')));
        $nombres = [];
        foreach (Db::select('SELECT id, nombre FROM usuarios WHERE id IN (' . Db::marcas($creIds) . ')', $creIds) as $u) {
            $nombres[$u['id']] = $u['nombre'];
        }

        $r = [];
        foreach ($filas as $t) {
            $id = $t['id'];
            $pg = $progs[$t['programa_id']];
            $r[] = [
                'id' => $id, 'periodo_id' => $t['periodo_id'], 'estado' => $t['estado'], 'creado_por' => $t['creado_por'],
                'creado_por_nombre' => $nombres[$t['creado_por']] ?? null,
                'programa_id' => $t['programa_id'], 'programa_nombre' => $pg['nombre'], 'facultad_id' => $pg['facultad_id'],
                'facultad_nombre' => $pg['facultad_nombre'], 'facultad_sigla' => $pg['sigla'],
                'asignatura_id' => $t['asignatura_id'], 'asignatura_nombre' => $asigs[$t['asignatura_id']] ?? '',
                'docente_id' => $t['docente_id'], 'docente_nombre' => $docs[$t['docente_id']] ?? '',
                'ciudades' => array_map($quitar, $ciud[$id] ?? []), 'lugar' => $t['lugar'],
                'estudiantes' => array_map($quitar, $est[$id] ?? []),
                'fecha_salida' => Fechas::aIso($t['fecha_salida']), 'fecha_regreso' => Fechas::aIso($t['fecha_regreso']),
                'duracion_dias' => (float) $t['duracion_dias'], 'medio_transporte' => $t['medio_transporte'],
                'observaciones' => array_map($quitar, $obs[$id] ?? []), 'observacion_libre' => $t['observacion_libre'],
                'comentario_revision' => $t['comentario_revision'], 'created_at' => Fechas::aIso($t['created_at']),
            ];
        }
        return $r;
    }
}
