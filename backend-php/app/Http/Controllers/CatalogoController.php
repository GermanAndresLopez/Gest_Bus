<?php

namespace App\Http\Controllers;

use App\Services\Auditoria;
use App\Support\Db;
use App\Support\NegocioException;
use App\Support\Texto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDOException;

/** Catálogos genéricos: lectura para todos los autenticados; escritura solo admin (jefes pueden crear asignaturas y docentes). */
class CatalogoController extends Controller
{
    private const TABLAS = [
        'periodos' => ['t' => 'periodo_academico', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['nombre', 'fecha_inicio', 'fecha_fin', 'activo']],
        'facultades' => ['t' => 'facultad', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['nombre', 'sigla', 'activo']],
        'programas' => ['t' => 'programa', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['facultad_id', 'nombre', 'nivel', 'activo']],
        'asignaturas' => ['t' => 'asignatura', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['programa_id', 'codigo', 'nombre', 'activo']],
        'docentes' => ['t' => 'docente', 'pk' => 'id', 'orden' => 'nombre_completo', 'cols' => ['nombre_completo', 'primer_nombre', 'segundo_nombre', 'primer_apellido', 'segundo_apellido', 'identificacion', 'correo', 'programa_id', 'activo']],
        'departamentos' => ['t' => 'departamento', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['nombre', 'region_caribe']],
        'ciudades' => ['t' => 'ciudad', 'pk' => 'id', 'orden' => 'nombre', 'cols' => ['departamento_id', 'nombre']],
        'observaciones' => ['t' => 'observacion_predefinida', 'pk' => 'id', 'orden' => 'orden', 'cols' => ['clave', 'aplica_a', 'texto', 'requiere_valor', 'tipo_valor', 'orden', 'activo']],
        'festivos' => ['t' => 'festivo', 'pk' => 'fecha', 'orden' => 'fecha', 'cols' => ['fecha', 'descripcion']],
        'horario-laboral' => ['t' => 'horario_laboral', 'pk' => 'id', 'orden' => 'dia_semana', 'cols' => ['dia_semana', 'hora_inicio', 'hora_fin']],
        'parametros' => ['t' => 'parametro', 'pk' => 'clave', 'orden' => 'clave', 'cols' => ['clave', 'valor', 'descripcion']],
    ];
    private const BOOLEANOS = ['activo', 'region_caribe', 'requiere_valor'];
    private const ENTEROS = ['orden', 'dia_semana'];

    /** @return array<string,mixed> */
    private function def(string $recurso): array
    {
        if (!isset(self::TABLAS[$recurso])) {
            throw new NegocioException('NO_ENCONTRADO', 'Catálogo desconocido.', 404);
        }
        return self::TABLAS[$recurso];
    }

    /** @param array<string,mixed> $f @return array<string,mixed> */
    private function salida(array $f): array
    {
        foreach (self::BOOLEANOS as $c) {
            if (array_key_exists($c, $f)) {
                $f[$c] = (bool) $f[$c];
            }
        }
        foreach (self::ENTEROS as $c) {
            if (array_key_exists($c, $f)) {
                $f[$c] = (int) $f[$c];
            }
        }
        return $f;
    }

    public function index(Request $r, string $recurso): JsonResponse
    {
        $d = $this->def($recurso);
        $sql = 'SELECT * FROM `' . $d['t'] . '` WHERE 1 = 1';
        $params = [];
        foreach ($r->query() as $k => $v) {
            if ($v === '' || $v === null || !in_array($k, array_merge($d['cols'], [$d['pk']]), true)) {
                continue;
            }
            $sql .= " AND `$k` = ?";
            $params[] = $v === 'true' ? 1 : ($v === 'false' ? 0 : $v);
        }
        $sql .= ' ORDER BY `' . $d['orden'] . '`';
        $filas = Db::select($sql, $params);
        if ($recurso === 'docentes') {
            $vinc = [];
            foreach (Db::select('SELECT docente_id, programa_id FROM docente_programa') as $v) {
                $vinc[$v['docente_id']][] = $v['programa_id'];
            }
            foreach ($filas as &$f) {
                $f['programa_ids'] = $vinc[$f['id']] ?? [];
            }
            unset($f);
        }
        return response()->json(array_map(fn ($f) => $this->salida($f), $filas));
    }

    /** El jefe (o el administrador) agrega un docente existente a la lista de un programa. */
    public function vincularDocente(Request $r, string $id): JsonResponse
    {
        $a = $this->actor($r);
        $programa = (string) $r->input('programa_id');
        if (!$a->es('admin') && !($a->es('jefe_departamento') && in_array($programa, $a->programas(), true))) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo puede agregar docentes a sus programas.');
        }
        if (!Db::uno('SELECT id FROM docente WHERE id = ?', [$id]) || !Db::uno('SELECT id FROM programa WHERE id = ?', [$programa])) {
            throw new NegocioException('NO_ENCONTRADO', 'El docente o el programa no existe.');
        }
        Db::ejecutar('INSERT IGNORE INTO docente_programa (docente_id, programa_id) VALUES (?, ?)', [$id, $programa]);
        return response()->json(['ok' => true]);
    }

    /** Quita un docente de la lista de un programa (no lo elimina: puede estar en otros). */
    public function desvincularDocente(Request $r, string $id, string $programa): JsonResponse
    {
        $a = $this->actor($r);
        if (!$a->es('admin') && !($a->es('jefe_departamento') && in_array($programa, $a->programas(), true))) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo puede quitar docentes de sus programas.');
        }
        Db::ejecutar('DELETE FROM docente_programa WHERE docente_id = ? AND programa_id = ?', [$id, $programa]);
        Db::ejecutar('UPDATE docente SET programa_id = NULL WHERE id = ? AND programa_id = ?', [$id, $programa]);
        return response()->json(null, 204);
    }

    /** Arma el nombre completo con las cuatro partes (vacío si no vienen partes). @param array<string,mixed> $f */
    private function nombreDocente(array $f): string
    {
        $p = array_filter(array_map(fn ($k) => trim((string) ($f[$k] ?? '')), ['primer_nombre', 'segundo_nombre', 'primer_apellido', 'segundo_apellido']));
        return implode(' ', $p);
    }

    public function activo(): JsonResponse
    {
        $p = Db::uno('SELECT * FROM periodo_academico WHERE activo = 1');
        if (!$p) {
            throw new NegocioException('SIN_PERIODO_ACTIVO', 'No hay un periodo académico activo.');
        }
        return response()->json($this->salida($p));
    }

    /** @param array<string,mixed> $in @return array<string,mixed> */
    private function limpiar(array $d, array $in): array
    {
        $fila = [];
        foreach ($d['cols'] as $c) {
            if (!array_key_exists($c, $in)) {
                continue;
            }
            $v = $in[$c];
            if ($v === '') {
                $v = null;
            }
            if (in_array($c, self::BOOLEANOS, true) && $v !== null) {
                $v = $v ? 1 : 0;
            }
            $fila[$c] = $v;
        }
        return $fila;
    }

    public function store(Request $r, string $recurso): JsonResponse
    {
        $d = $this->def($recurso);
        $a = $this->actor($r);
        $jefeCrea = $a->es('jefe_departamento') && in_array($recurso, ['asignaturas', 'docentes', 'ciudades'], true);
        if (!$a->es('admin') && !$jefeCrea) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo el administrador puede modificar este catálogo.');
        }
        $fila = $this->limpiar($d, (array) $r->all());

        if ($recurso === 'asignaturas') {
            $fila['nombre_normalizado'] = Texto::normalizar($fila['nombre'] ?? '');
            if ($jefeCrea && !in_array($fila['programa_id'] ?? null, $a->programas(), true)) {
                throw new NegocioException('NO_AUTORIZADO', 'Solo puede crear asignaturas de sus programas.');
            }
            $dup = Db::uno('SELECT * FROM asignatura WHERE programa_id = ? AND nombre_normalizado = ?', [$fila['programa_id'] ?? null, $fila['nombre_normalizado']]);
        } elseif ($recurso === 'docentes') {
            $fila['nombre_completo'] = $this->nombreDocente($fila) ?: ($fila['nombre_completo'] ?? '');
            $fila['nombre_normalizado'] = Texto::normalizar($fila['nombre_completo'] ?? '');
            if ($jefeCrea && ($fila['programa_id'] ?? null) !== null && !in_array($fila['programa_id'], $a->programas(), true)) {
                throw new NegocioException('NO_AUTORIZADO', 'Solo puede crear docentes de sus programas.');
            }
            $dup = Db::uno('SELECT * FROM docente WHERE nombre_normalizado = ?', [$fila['nombre_normalizado']]);
        } elseif ($recurso === 'ciudades') {
            $dup = Db::uno('SELECT * FROM ciudad WHERE departamento_id = ? AND nombre = ?', [$fila['departamento_id'] ?? null, $fila['nombre'] ?? null]);
        } else {
            $dup = null;
        }
        if ($dup) {
            throw new NegocioException('DUPLICADO', 'Ya existe un registro con ese nombre (sin distinguir mayúsculas ni tildes).', 409, ['existente' => $this->salida($dup)]);
        }
        if ($d['pk'] === 'id') {
            $fila['id'] = Db::uuid();
        }
        $this->guardar($recurso, $d, $fila, null, $a, fn () => Db::insertar($d['t'], $fila));
        $nuevo = Db::uno('SELECT * FROM `' . $d['t'] . '` WHERE `' . $d['pk'] . '` = ?', [$fila[$d['pk']]]);
        if ($recurso === 'docentes' && !empty($nuevo['programa_id'])) {
            Db::ejecutar('INSERT IGNORE INTO docente_programa (docente_id, programa_id) VALUES (?, ?)', [$nuevo['id'], $nuevo['programa_id']]);
            $nuevo['programa_ids'] = [$nuevo['programa_id']];
        }
        Auditoria::registrar($a, 'INSERT', $d['t'], $d['pk'] === 'id' ? $fila['id'] : null, null, $nuevo);
        return response()->json($this->salida($nuevo), 201);
    }

    public function update(Request $r, string $recurso, string $clave): JsonResponse
    {
        $d = $this->def($recurso);
        $a = $this->actor($r);
        if (!$a->es('admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo el administrador puede modificar este catálogo.');
        }
        $antes = Db::uno('SELECT * FROM `' . $d['t'] . '` WHERE `' . $d['pk'] . '` = ?', [$clave]);
        if (!$antes) {
            throw new NegocioException('NO_ENCONTRADO', 'El registro no existe.');
        }
        $fila = $this->limpiar($d, (array) $r->all());
        unset($fila[$d['pk']]);
        if ($recurso === 'asignaturas' && isset($fila['nombre'])) {
            $fila['nombre_normalizado'] = Texto::normalizar($fila['nombre']);
        }
        if ($recurso === 'docentes' && ($this->nombreDocente($fila) ?: null)) {
            $fila['nombre_completo'] = $this->nombreDocente($fila);
        }
        if ($recurso === 'docentes' && isset($fila['nombre_completo'])) {
            $fila['nombre_normalizado'] = Texto::normalizar($fila['nombre_completo']);
        }
        if ($fila) {
            $this->guardar($recurso, $d, $fila, $clave, $a, fn () => Db::actualizar($d['t'], $fila, $d['pk'], $clave));
        }
        $nuevo = Db::uno('SELECT * FROM `' . $d['t'] . '` WHERE `' . $d['pk'] . '` = ?', [$clave]);
        if ($recurso === 'docentes' && !empty($nuevo['programa_id'])) {
            Db::ejecutar('INSERT IGNORE INTO docente_programa (docente_id, programa_id) VALUES (?, ?)', [$nuevo['id'], $nuevo['programa_id']]);
        }
        Auditoria::registrar($a, 'UPDATE', $d['t'], $d['pk'] === 'id' ? $clave : null, $antes, $nuevo);
        return response()->json($this->salida($nuevo));
    }

    public function destroy(Request $r, string $recurso, string $clave): JsonResponse
    {
        $d = $this->def($recurso);
        $a = $this->actor($r);
        if (!$a->es('admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Solo el administrador puede modificar este catálogo.');
        }
        $antes = Db::uno('SELECT * FROM `' . $d['t'] . '` WHERE `' . $d['pk'] . '` = ?', [$clave]);
        try {
            Db::ejecutar('DELETE FROM `' . $d['t'] . '` WHERE `' . $d['pk'] . '` = ?', [$clave]);
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) === 1451) {
                throw new NegocioException('EN_USO', 'No se puede eliminar: el registro está en uso.');
            }
            throw $e;
        }
        Auditoria::registrar($a, 'DELETE', $d['t'], $d['pk'] === 'id' ? $clave : null, $antes, null);
        return response()->json(null, 204);
    }

    /** Ejecuta la escritura traduciendo errores de MySQL (duplicado) y manteniendo un solo periodo activo. */
    private function guardar(string $recurso, array $d, array $fila, ?string $clave, $actor, callable $escribir): void
    {
        try {
            Db::transaccion(function () use ($recurso, $fila, $clave, $escribir) {
                if ($recurso === 'periodos' && !empty($fila['activo'])) {
                    Db::ejecutar('UPDATE periodo_academico SET activo = 0 WHERE activo = 1 AND id <> ?', [$clave ?? $fila['id'] ?? '']);
                }
                $escribir();
            });
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
                throw new NegocioException('DUPLICADO', 'Ya existe un registro con ese nombre o valor.');
            }
            if (in_array((int) ($e->errorInfo[1] ?? 0), [1452, 3819, 4025], true)) {
                throw new NegocioException('VALIDACION', 'Hay datos inválidos o una referencia que no existe.');
            }
            throw $e;
        }
    }
}
