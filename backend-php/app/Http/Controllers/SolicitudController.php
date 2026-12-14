<?php

namespace App\Http\Controllers;

use App\Services\AlertasService;
use App\Services\AprobacionService;
use App\Services\SalidaService;
use App\Services\TutoriaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Salidas, tutorías y aprobación (docs/api.md §5–§8). Las reglas viven en app/Services. */
class SolicitudController extends Controller
{
    private SalidaService $salidas;
    private TutoriaService $tutorias;
    private AlertasService $alertas;
    private AprobacionService $aprob;

    public function __construct(SalidaService $salidas, TutoriaService $tutorias, AlertasService $alertas, AprobacionService $aprob)
    {
        $this->salidas = $salidas;
        $this->tutorias = $tutorias;
        $this->alertas = $alertas;
        $this->aprob = $aprob;
    }

    /** @return array<string,mixed> filtros de listado; `estados` admite lista separada por comas */
    public static function filtros(Request $r): array
    {
        $f = $r->only(['estado', 'periodo_id', 'programa_id', 'facultad_id', 'desde', 'hasta']);
        if ($r->query('estados')) {
            $f['estados'] = array_filter(explode(',', (string) $r->query('estados')));
        }
        return $f;
    }

    // ----------------------------------------------------------------- salidas
    public function salidasIndex(Request $r): JsonResponse
    {
        return response()->json($this->salidas->listar($this->actor($r), self::filtros($r)));
    }

    public function salidasShow(Request $r, string $id): JsonResponse
    {
        return response()->json($this->salidas->obtener($this->actor($r), $id));
    }

    public function salidasStore(Request $r): JsonResponse
    {
        return response()->json($this->salidas->guardar($this->actor($r), array_merge($r->all(), ['id' => null])), 201);
    }

    public function salidasUpdate(Request $r, string $id): JsonResponse
    {
        return response()->json($this->salidas->guardar($this->actor($r), array_merge($r->all(), ['id' => $id])));
    }

    public function salidasAlertas(Request $r): JsonResponse
    {
        return response()->json($this->alertas->alertasSalida($this->actor($r), $r->all()));
    }

    // ----------------------------------------------------------------- tutorías
    public function tutoriasIndex(Request $r): JsonResponse
    {
        return response()->json($this->tutorias->listar($this->actor($r), self::filtros($r)));
    }

    public function tutoriasShow(Request $r, string $id): JsonResponse
    {
        return response()->json($this->tutorias->obtener($this->actor($r), $id));
    }

    public function tutoriasStore(Request $r): JsonResponse
    {
        return response()->json($this->tutorias->guardar($this->actor($r), array_merge($r->all(), ['id' => null])), 201);
    }

    public function tutoriasUpdate(Request $r, string $id): JsonResponse
    {
        return response()->json($this->tutorias->guardar($this->actor($r), array_merge($r->all(), ['id' => $id])));
    }

    /** Solo cruce informativo por docente. No consulta la flota. */
    public function tutoriasAlertas(Request $r): JsonResponse
    {
        return response()->json($this->alertas->alertasTutoria($this->actor($r), $r->all()));
    }

    // ----------------------------------------------------------------- aprobación (tipo = salida | tutoria)
    public function detalle(Request $r, string $tipo, string $id): JsonResponse
    {
        return response()->json($this->aprob->detalle($this->actor($r), $tipo, $id));
    }

    public function aprobarSalida(Request $r, string $id): JsonResponse
    {
        return response()->json($this->aprob->aprobarSalida(
            $this->actor($r), $id, (array) $r->input('vehiculos', []), (string) $r->input('tipo_transporte', ''), $r->input('comentario'),
        ));
    }

    public function aprobarTutoria(Request $r, string $id): JsonResponse
    {
        $this->aprob->aprobarTutoria($this->actor($r), $id, $r->input('comentario'));
        return response()->json(['ok' => true]);
    }

    public function rechazar(Request $r, string $tipo, string $id): JsonResponse
    {
        $this->aprob->cambiarEstadoRevision($this->actor($r), $tipo, $id, 'rechazada', $r->input('comentario'));
        return response()->json(['ok' => true]);
    }

    public function devolver(Request $r, string $tipo, string $id): JsonResponse
    {
        $this->aprob->cambiarEstadoRevision($this->actor($r), $tipo, $id, 'devuelta', $r->input('comentario'));
        return response()->json(['ok' => true]);
    }

    public function cancelar(Request $r, string $tipo, string $id): JsonResponse
    {
        $this->aprob->cancelar($this->actor($r), $tipo, $id, $r->input('comentario'));
        return response()->json(['ok' => true]);
    }
}
