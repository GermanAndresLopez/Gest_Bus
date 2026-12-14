<?php

namespace App\Http\Controllers;

use App\Services\Auditoria;
use App\Services\DisponibilidadService;
use App\Services\ReservaService;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PDOException;

/** Vehículos, bloqueos, reservas de Servicios Generales, ocupación, disponibilidad y contratos (docs/api.md §9). */
class FlotaController extends Controller
{
    private ReservaService $reservas;
    private DisponibilidadService $disp;

    public function __construct(ReservaService $reservas, DisponibilidadService $disp)
    {
        $this->reservas = $reservas;
        $this->disp = $disp;
    }

    // ----------------------------------------------------------------- vehículos
    public function vehiculos(): JsonResponse
    {
        return response()->json(array_map(function ($v) {
            return ['id' => $v['id'], 'nombre' => $v['nombre'], 'placa' => $v['placa'], 'tipo' => $v['tipo'],
                'capacidad_total' => (int) $v['capacidad_total'], 'capacidad_util' => (int) $v['capacidad_util'], 'activo' => (bool) $v['activo']];
        }, Db::select('SELECT * FROM vehiculo ORDER BY nombre')));
    }

    public function vehiculoGuardar(Request $r, ?string $id = null): JsonResponse
    {
        $d = $r->all();
        $total = (int) ($d['capacidad_total'] ?? 0);
        $util = (int) ($d['capacidad_util'] ?? 0);
        if (trim((string) ($d['nombre'] ?? '')) === '' || trim((string) ($d['placa'] ?? '')) === '') {
            throw new NegocioException('VALIDACION', 'El nombre y la placa son obligatorios.');
        }
        if ($util <= 0 || $util > $total) {
            throw new NegocioException('VALIDACION', 'La capacidad útil debe ser mayor que 0 y no superar la total.');
        }
        if (!in_array($d['tipo'] ?? 'bus', ['bus', 'buseta'], true)) {
            throw new NegocioException('VALIDACION', 'Tipo de vehículo inválido.');
        }
        $fila = ['nombre' => trim((string) $d['nombre']), 'placa' => strtoupper(trim((string) $d['placa'])), 'tipo' => $d['tipo'] ?? 'bus',
            'capacidad_total' => $total, 'capacidad_util' => $util, 'activo' => ($d['activo'] ?? true) ? 1 : 0];
        try {
            $antes = $id ? Db::uno('SELECT * FROM vehiculo WHERE id = ?', [$id]) : null;
            if ($id) {
                if (!$antes) {
                    throw new NegocioException('NO_ENCONTRADO', 'El vehículo no existe.');
                }
                Db::actualizar('vehiculo', $fila, 'id', $id);
            } else {
                $id = Db::uuid();
                Db::insertar('vehiculo', array_merge(['id' => $id], $fila));
            }
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
                throw new NegocioException('DUPLICADO', 'Ya existe un vehículo con ese nombre o esa placa.');
            }
            throw $e;
        }
        Auditoria::registrar($this->actor($r), $antes ? 'UPDATE' : 'INSERT', 'vehiculo', $id, $antes, $fila);
        return response()->json(['id' => $id], $antes ? 200 : 201);
    }

    // ----------------------------------------------------------------- bloqueos
    public function bloqueos(): JsonResponse
    {
        return response()->json(array_map(function ($b) {
            return ['id' => $b['id'], 'vehiculo_id' => $b['vehiculo_id'], 'vehiculo_nombre' => $b['vehiculo_nombre'],
                'desde' => Fechas::aIso($b['desde']), 'hasta' => Fechas::aIso($b['hasta']), 'motivo' => $b['motivo']];
        }, Db::select('SELECT b.*, v.nombre AS vehiculo_nombre FROM bloqueo_vehiculo b JOIN vehiculo v ON v.id = b.vehiculo_id ORDER BY b.desde DESC')));
    }

    public function bloqueoCrear(Request $r): JsonResponse
    {
        return response()->json(['id' => $this->reservas->crearBloqueo($this->actor($r), $r->all())], 201);
    }

    public function bloqueoEliminar(Request $r, string $id): JsonResponse
    {
        $antes = Db::uno('SELECT * FROM bloqueo_vehiculo WHERE id = ?', [$id]);
        if (!$antes) {
            throw new NegocioException('NO_ENCONTRADO', 'El bloqueo no existe.');
        }
        Db::ejecutar('DELETE FROM bloqueo_vehiculo WHERE id = ?', [$id]);
        Auditoria::registrar($this->actor($r), 'DELETE', 'bloqueo_vehiculo', $id, $antes, null);
        return response()->json(null, 204);
    }

    // ----------------------------------------------------------------- reservas de Servicios Generales
    public function reservasIndex(): JsonResponse
    {
        return response()->json($this->reservas->listar());
    }

    public function reservaGuardar(Request $r, ?string $id = null): JsonResponse
    {
        return response()->json($this->reservas->guardar($this->actor($r), array_merge($r->all(), ['id' => $id])), $id ? 200 : 201);
    }

    public function reservaAprobar(Request $r, string $id): JsonResponse
    {
        $this->reservas->aprobar($this->actor($r), $id, (array) $r->input('vehiculos', []));
        return response()->json(['ok' => true]);
    }

    public function reservaCancelar(Request $r, string $id): JsonResponse
    {
        $this->reservas->cancelar($this->actor($r), $id);
        return response()->json(['ok' => true]);
    }

    // ----------------------------------------------------------------- ocupación y disponibilidad
    /** Ocupación sin datos sensibles (equivale a la vista v_ocupacion_flota): solo vehículo, rango y dependencia. */
    public function ocupacion(Request $r): JsonResponse
    {
        $desde = Fechas::aDb((string) $r->query('desde', '2000-01-01T00:00:00Z'));
        $hasta = Fechas::aDb((string) $r->query('hasta', '2100-01-01T00:00:00Z'));
        $filas = [];
        foreach (Db::select(
            "SELECT a.id, a.vehiculo_id, v.nombre AS vehiculo_nombre, s.id AS salida_id, s.num_estudiantes AS estudiantes, a.ocupado_desde AS desde, sf.fecha_hora_regreso AS fin_viaje, a.ocupado_hasta AS hasta
               FROM asignacion_vehiculo a JOIN vehiculo v ON v.id = a.vehiculo_id JOIN salida_fecha sf ON sf.id = a.salida_fecha_id JOIN salida s ON s.id = sf.salida_id
              WHERE a.ocupado_desde <= ? AND a.ocupado_hasta >= ?",
            [$hasta, $desde],
        ) as $f) {
            $filas[] = ['id' => $f['id'], 'vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'salida', 'salida_id' => $f['salida_id'], 'estudiantes' => $f['estudiantes'],
                'descripcion' => $this->disp->descripcionSalida($f['salida_id']), 'desde' => $f['desde'], 'fin_viaje' => $f['fin_viaje'], 'hasta' => $f['hasta']];
        }
        foreach (Db::select(
            "SELECT a.id, a.vehiculo_id, v.nombre AS vehiculo_nombre, rs.motivo, a.ocupado_desde AS desde, rs.fecha_hora_regreso AS fin_viaje, a.ocupado_hasta AS hasta
               FROM asignacion_vehiculo a JOIN vehiculo v ON v.id = a.vehiculo_id JOIN reserva_sg rs ON rs.id = a.reserva_sg_id
              WHERE a.ocupado_desde <= ? AND a.ocupado_hasta >= ?",
            [$hasta, $desde],
        ) as $f) {
            $filas[] = ['id' => $f['id'], 'vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'reserva_sg',
                'descripcion' => 'Servicios Generales – ' . $f['motivo'], 'desde' => $f['desde'], 'fin_viaje' => $f['fin_viaje'], 'hasta' => $f['hasta']];
        }
        foreach (Db::select(
            "SELECT b.id, b.vehiculo_id, v.nombre AS vehiculo_nombre, b.motivo, b.desde, b.hasta AS fin_viaje, b.hasta
               FROM bloqueo_vehiculo b JOIN vehiculo v ON v.id = b.vehiculo_id WHERE b.desde <= ? AND b.hasta >= ?",
            [$hasta, $desde],
        ) as $f) {
            $filas[] = ['id' => $f['id'], 'vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'bloqueo',
                'descripcion' => 'Bloqueo – ' . $f['motivo'], 'desde' => $f['desde'], 'fin_viaje' => $f['fin_viaje'], 'hasta' => $f['hasta']];
        }
        usort($filas, fn ($a, $b) => strcmp($a['desde'], $b['desde']));
        return response()->json(array_map(function ($f) {
            return array_merge($f, ['desde' => Fechas::aIso($f['desde']), 'fin_viaje' => Fechas::aIso($f['fin_viaje']), 'hasta' => Fechas::aIso($f['hasta'])]);
        }, $filas));
    }

    public function disponibilidad(Request $r): JsonResponse
    {
        return response()->json($this->disp->disponibilidad((array) $r->input('rangos', []), (int) $r->input('personas', 0), $r->input('excluir_salida')));
    }

    // ----------------------------------------------------------------- contratos
    public function contratos(): JsonResponse
    {
        return response()->json(array_map(function ($c) {
            return ['id' => $c['id'], 'proveedor' => $c['proveedor'], 'numero' => $c['numero'], 'objeto' => $c['objeto'], 'valor' => (float) $c['valor'],
                'fecha_inicio' => substr((string) $c['fecha_inicio'], 0, 10), 'fecha_fin' => substr((string) $c['fecha_fin'], 0, 10), 'activo' => (bool) $c['activo']];
        }, Db::select('SELECT * FROM contrato_transporte ORDER BY fecha_inicio DESC')));
    }

    /** ¿Hay contrato externo vigente para esas fechas? Lo consultan los jefes al elegir el tipo de transporte. */
    public function contratoVigente(Request $r): JsonResponse
    {
        $id = $this->disp->contratoPara(Fechas::diaLocal(Fechas::aDb((string) $r->query('desde'))), Fechas::diaLocal(Fechas::aDb((string) $r->query('hasta'))));
        if ($id === null) {
            return response()->json([]);
        }
        $c = Db::uno('SELECT id, proveedor, numero, fecha_fin FROM contrato_transporte WHERE id = ?', [$id]);
        return response()->json([['id' => $c['id'], 'proveedor' => $c['proveedor'], 'numero' => $c['numero'], 'fecha_fin' => substr((string) $c['fecha_fin'], 0, 10)]]);
    }

    public function contratoGuardar(Request $r, ?string $id = null): JsonResponse
    {
        $d = $r->all();
        if (trim((string) ($d['proveedor'] ?? '')) === '' || trim((string) ($d['numero'] ?? '')) === '') {
            throw new NegocioException('VALIDACION', 'El proveedor y el número de contrato son obligatorios.');
        }
        if (empty($d['fecha_inicio']) || empty($d['fecha_fin']) || $d['fecha_fin'] < $d['fecha_inicio']) {
            throw new NegocioException('FECHAS_INVALIDAS', 'La vigencia del contrato no es válida.');
        }
        if ((float) ($d['valor'] ?? 0) < 0) {
            throw new NegocioException('VALIDACION', 'El valor no puede ser negativo.');
        }
        $fila = ['proveedor' => trim((string) $d['proveedor']), 'numero' => trim((string) $d['numero']), 'objeto' => (string) ($d['objeto'] ?? ''),
            'valor' => (float) ($d['valor'] ?? 0), 'fecha_inicio' => $d['fecha_inicio'], 'fecha_fin' => $d['fecha_fin']];
        $antes = $id ? Db::uno('SELECT * FROM contrato_transporte WHERE id = ?', [$id]) : null;
        if ($id) {
            if (!$antes) {
                throw new NegocioException('NO_ENCONTRADO', 'El contrato no existe.');
            }
            Db::actualizar('contrato_transporte', $fila, 'id', $id);
        } else {
            $id = Db::uuid();
            Db::insertar('contrato_transporte', array_merge(['id' => $id, 'activo' => 0], $fila));
        }
        Auditoria::registrar($this->actor($r), $antes ? 'UPDATE' : 'INSERT', 'contrato_transporte', $id, $antes, $fila);
        return response()->json(['id' => $id], $antes ? 200 : 201);
    }

    public function contratoActivar(Request $r, string $id, bool $activo): JsonResponse
    {
        $antes = Db::uno('SELECT * FROM contrato_transporte WHERE id = ?', [$id]);
        if (!$antes) {
            throw new NegocioException('NO_ENCONTRADO', 'El contrato no existe.');
        }
        Db::actualizar('contrato_transporte', ['activo' => $activo ? 1 : 0], 'id', $id);
        Auditoria::registrar($this->actor($r), 'UPDATE', 'contrato_transporte', $id, ['activo' => (bool) $antes['activo']], ['activo' => $activo]);
        return response()->json(['ok' => true]);
    }
}
