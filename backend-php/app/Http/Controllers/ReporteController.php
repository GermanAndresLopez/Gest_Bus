<?php

namespace App\Http\Controllers;

use App\Services\SalidaService;
use App\Services\TutoriaService;
use App\Support\Db;
use App\Support\Fechas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Reportes, panel de inicio, notificaciones y auditoría (docs/api.md §10–§12). El Excel se genera en el frontend. */
class ReporteController extends Controller
{
    private SalidaService $salidas;
    private TutoriaService $tutorias;

    public function __construct(SalidaService $salidas, TutoriaService $tutorias)
    {
        $this->salidas = $salidas;
        $this->tutorias = $tutorias;
    }

    // ----------------------------------------------------------------- exportación y comparativo
    public function exportacionSalidas(Request $r): JsonResponse
    {
        return response()->json($this->salidas->listar($this->actor($r), SolicitudController::filtros($r)));
    }

    public function exportacionTutorias(Request $r): JsonResponse
    {
        return response()->json($this->tutorias->listar($this->actor($r), SolicitudController::filtros($r)));
    }

    /** Número de salidas APROBADAS por programa en dos periodos (una por programa participante). */
    public function comparativo(Request $r): JsonResponse
    {
        $a = (string) $r->query('periodo_a');
        $b = (string) $r->query('periodo_b');
        $cuenta = [];
        foreach (Db::select(
            "SELECT sp.programa_id, s.periodo_id, COUNT(*) AS n FROM salida_programa sp JOIN salida s ON s.id = sp.salida_id
              WHERE s.estado = 'aprobada' AND s.periodo_id IN (?, ?) GROUP BY sp.programa_id, s.periodo_id",
            [$a, $b],
        ) as $f) {
            $cuenta[$f['programa_id']][$f['periodo_id']] = (int) $f['n'];
        }
        $filas = [];
        foreach (Db::select('SELECT p.id, p.nombre, fa.nombre AS facultad FROM programa p JOIN facultad fa ON fa.id = p.facultad_id ORDER BY fa.nombre, p.nombre') as $p) {
            $na = $cuenta[$p['id']][$a] ?? 0;
            $nb = $cuenta[$p['id']][$b] ?? 0;
            $filas[] = ['facultad' => $p['facultad'], 'programa' => $p['nombre'], 'periodo_a' => $na, 'periodo_b' => $nb, 'diferencia' => $nb - $na];
        }
        return response()->json($filas);
    }

    // ----------------------------------------------------------------- panel de inicio por rol (RF14)
    public function panel(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $ahora = Fechas::ahora();
        $salidas = $this->salidas->listar($a, ['estados' => ['registrada', 'aprobada', 'devuelta']]);
        $futuras = array_values(array_filter($salidas, function ($s) use ($ahora) {
            if ($s['estado'] !== 'aprobada') {
                return false;
            }
            foreach ($s['fechas'] as $f) {
                if (Fechas::aDb($f['fecha_hora_regreso']) >= $ahora) {
                    return true;
                }
            }
            return false;
        }));
        $pendientes = 0;
        if ($a->es('vicerrectoria')) {
            $pendientes = count(array_filter($salidas, fn ($s) => $s['estado'] === 'registrada'))
                + count($this->tutorias->listar($a, ['estado' => 'registrada']));
        } elseif ($a->es('jefe_departamento')) {
            $pendientes = count(array_filter($salidas, fn ($s) => $s['estado'] === 'devuelta'));
        }
        usort($futuras, fn ($x, $y) => strcmp($x['fechas'][0]['fecha_hora_salida'], $y['fechas'][0]['fecha_hora_salida']));

        $semana = app(FlotaController::class)->ocupacion(Request::create('/', 'GET', [
            'desde' => Fechas::aIso($ahora), 'hasta' => Fechas::aIso(Fechas::dbDe(Fechas::dt($ahora)->modify('+7 days'))),
        ]))->getData(true);

        return response()->json([
            'pendientes' => $pendientes,
            'proximas' => array_slice($futuras, 0, 8),
            'ocupacion_semana' => $semana,
            'polizas_por_activar' => count(array_filter($futuras, fn ($s) => $s['requiere_poliza'])),
            'conductor_adicional' => count(array_filter($futuras, fn ($s) => $s['requiere_conductor_adicional'])),
        ]);
    }

    // ----------------------------------------------------------------- notificaciones del usuario
    public function notificaciones(Request $r): JsonResponse
    {
        $sql = 'SELECT * FROM notificacion WHERE usuario_id = ?';
        if ($r->query('leida') === 'false') {
            $sql .= ' AND leida = 0';
        }
        $sql .= ' ORDER BY created_at DESC LIMIT 50';
        return response()->json(array_map(function ($n) {
            return ['id' => $n['id'], 'titulo' => $n['titulo'], 'mensaje' => $n['mensaje'], 'tipo' => $n['tipo'], 'referencia_tipo' => $n['referencia_tipo'],
                'referencia_id' => $n['referencia_id'], 'leida' => (bool) $n['leida'], 'created_at' => Fechas::aIso($n['created_at'])];
        }, Db::select($sql, [$r->user()->id])));
    }

    public function leer(Request $r, string $id): JsonResponse
    {
        Db::ejecutar('UPDATE notificacion SET leida = 1 WHERE id = ? AND usuario_id = ?', [$id, $r->user()->id]);
        return response()->json(['ok' => true]);
    }

    public function leerTodas(Request $r): JsonResponse
    {
        Db::ejecutar('UPDATE notificacion SET leida = 1 WHERE usuario_id = ? AND leida = 0', [$r->user()->id]);
        return response()->json(['ok' => true]);
    }

    // ----------------------------------------------------------------- auditoría (admin)
    public function auditoria(Request $r): JsonResponse
    {
        $sql = 'SELECT a.*, u.nombre AS usuario_nombre FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id WHERE 1 = 1';
        $p = [];
        foreach (['usuario_id' => 'a.usuario_id', 'tabla' => 'a.tabla'] as $k => $col) {
            if ($r->query($k)) {
                $sql .= " AND $col = ?";
                $p[] = $r->query($k);
            }
        }
        if ($r->query('desde')) {
            $sql .= ' AND a.created_at >= ?';
            $p[] = Fechas::aDb((string) $r->query('desde'));
        }
        if ($r->query('hasta')) {
            $sql .= ' AND a.created_at <= ?';
            $p[] = Fechas::aDb((string) $r->query('hasta'));
        }
        $limite = max(1, min(1000, (int) ($r->query('limite') ?: 200)));
        $sql .= ' ORDER BY a.created_at DESC LIMIT ' . $limite . ' OFFSET ' . max(0, (int) $r->query('desplazamiento'));
        return response()->json(array_map(function ($f) {
            return ['id' => $f['id'], 'usuario_id' => $f['usuario_id'], 'usuario_nombre' => $f['usuario_nombre'], 'accion' => $f['accion'], 'tabla' => $f['tabla'],
                'registro_id' => $f['registro_id'], 'detalle' => $f['detalle'] ? json_decode($f['detalle'], true) : null, 'created_at' => Fechas::aIso($f['created_at'])];
        }, Db::select($sql, $p)));
    }
}
