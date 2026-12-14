<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Actor;
use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_alertas_salida y fn_alertas_tutoria. No guarda nada. */
final class AlertasService
{
    private Config $cfg;
    private DisponibilidadService $disp;

    public function __construct(Config $cfg, DisponibilidadService $disp)
    {
        $this->cfg = $cfg;
        $this->disp = $disp;
    }

    /**
     * Payload: {salida_id?, programas[], ciudades[], num_estudiantes, num_docentes,
     *           requiere_transporte_institucional, fechas:[{fecha_hora_salida, fecha_hora_regreso}]}
     *
     * @return array<string,mixed>
     */
    public function alertasSalida(Actor $actor, array $p): array
    {
        if (!$actor->es('jefe_departamento', 'vicerrectoria', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Su rol no puede consultar alertas de salidas.');
        }
        $salidaId = !empty($p['salida_id']) ? (string) $p['salida_id'] : null;
        $requiere = !empty($p['requiere_transporte_institucional']);
        $est = (int) ($p['num_estudiantes'] ?? 0);
        $doc = (int) ($p['num_docentes'] ?? 0);
        $personas = $est + $doc;
        $sinCupoOk = $this->cfg->bool('permitir_registro_sin_cupo', true);
        $fechas = is_array($p['fechas'] ?? null) ? $p['fechas'] : [];

        $flota = $this->disp->flotaActiva();
        $capFlota = array_sum(array_column($flota, 'capacidad_util'));

        if (count($fechas) === 0) {
            return ['alertas' => [], 'transporte_propio_permitido' => false, 'transporte_externo_disponible' => false, 'contrato_id' => null,
                'vehiculos_necesarios' => null, 'capacidad_flota_util' => $capFlota, 'requiere_conductor_adicional' => false];
        }

        // Fechas normalizadas a UTC.
        $ventanas = [];
        foreach ($fechas as $f) {
            if (empty($f['fecha_hora_salida']) || empty($f['fecha_hora_regreso'])) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
            }
            $s = Fechas::aDb((string) $f['fecha_hora_salida']);
            $r = Fechas::aDb((string) $f['fecha_hora_regreso']);
            if ($r <= $s) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
            }
            $ventanas[] = ['salida' => $s, 'regreso' => $r];
        }

        $programas = array_values(array_unique(array_map('strval', (array) ($p['programas'] ?? []))));
        $ciudades = array_values(array_unique(array_map('strval', (array) ($p['ciudades'] ?? []))));
        $facultades = $programas
            ? array_column(Db::select('SELECT DISTINCT facultad_id FROM programa WHERE id IN (' . Db::marcas($programas) . ')', $programas), 'facultad_id')
            : [];

        $rangos = array_map(fn ($v) => ['desde' => Fechas::aIso($v['salida']), 'hasta' => Fechas::aIso($v['regreso'])], $ventanas);
        $dias1 = array_map(fn ($v) => Fechas::diaLocal($v['salida']), $ventanas);
        $dias2 = array_map(fn ($v) => Fechas::diaLocal($v['regreso']), $ventanas);
        $contrato = $this->disp->contratoPara(min($dias1), max($dias2));

        $alertas = [];
        $conductor = false;
        if ($requiere && $ciudades) {
            $conductor = (int) Db::valor(
                'SELECT COUNT(*) FROM ciudad c JOIN departamento d ON d.id = c.departamento_id WHERE c.id IN (' . Db::marcas($ciudades) . ') AND d.region_caribe = 0',
                $ciudades,
            ) > 0;
        }
        if ($conductor) {
            $alertas[] = ['nivel' => 'azul', 'codigo' => 'CONDUCTOR_ADICIONAL',
                'mensaje' => 'Algún destino está fuera de la región Caribe: la salida requiere conductor adicional.'];
        }

        $propio = false;
        $necesarios = null;
        if ($requiere) {
            $disp = $this->disp->disponibilidad($rangos, $personas, $salidaId);

            if ($personas > $capFlota) {
                $alertas[] = ['nivel' => 'roja', 'codigo' => 'EXCEDE_CAPACIDAD_FLOTA', 'mensaje' => sprintf(
                    'El grupo (%s estudiantes y %s docentes = %s personas) supera la capacidad útil total de la flota institucional (%s). Con la flota propia no es posible: divida el grupo o use transporte externo.',
                    $est, $doc, $personas, $capFlota,
                )];
            } elseif (!$disp['suficiente']) {
                foreach ($disp['rangos'] as $rg) {
                    if (!$rg['suficiente']) {
                        $txt = array_values(array_unique(array_column($rg['ocupaciones'], 'descripcion')));
                        $alertas[] = ['nivel' => 'roja', 'codigo' => 'SIN_VEHICULOS', 'mensaje' =>
                            'No hay vehículos institucionales disponibles del ' . Fechas::fmt(Fechas::aDb($rg['desde'])) . ' al '
                            . Fechas::fmt(Fechas::aDb($rg['hasta'])) . '. Ocupados por: ' . ($txt ? implode('; ', $txt) : 'sin detalle') . '.',
                            'ocupaciones' => $rg['ocupaciones']];
                    }
                }
            } else {
                $propio = true;
                $necesarios = max(array_map(fn ($rg) => (int) $rg['vehiculos_necesarios'], $disp['rangos']));
                if ($necesarios > 1) {
                    $alertas[] = ['nivel' => 'azul', 'codigo' => 'CAPACIDAD_MULTIPLE',
                        'mensaje' => sprintf('Para %s personas se necesitan %s vehículos institucionales.', $personas, $necesarios)];
                }
            }

            if (!$propio) {
                if ($contrato === null) {
                    $alertas[] = ['nivel' => 'azul', 'codigo' => 'SIN_CONTRATO_ACTIVO', 'mensaje' => 'No hay contrato de transporte externo activo.'
                        . ($sinCupoOk
                            ? ' Puede cambiar las fechas, marcar que no requiere transporte institucional o guardar la solicitud sin transporte para que Vicerrectoría la revise.'
                            : ' Cambie las fechas o desmarque el transporte institucional.')];
                } else {
                    $alertas[] = ['nivel' => 'azul', 'codigo' => 'TRANSPORTE_EXTERNO_DISPONIBLE',
                        'mensaje' => 'Puede solicitar transporte externo: hay un contrato activo y vigente para esas fechas.'];
                }
            }

            $comp = $this->contarCompetidores($ventanas, $salidaId);
            if ($comp > 0) {
                $alertas[] = ['nivel' => 'amarilla', 'codigo' => 'COMPETENCIA', 'mensaje' => sprintf(
                    'Hay %s solicitud(es) en espera de aprobación para esas fechas. El vehículo se asigna al aprobar; no está garantizado.', $comp,
                )];
            }

            foreach ($this->cruces($ventanas, $salidaId, $facultades) as [$clave, $lista, $txt]) {
                if ($lista) {
                    $alertas[] = ['nivel' => 'azul', 'codigo' => $clave === 'intra' ? 'CRUCE_INTRA_FACULTAD' : 'CRUCE_INTER_FACULTAD',
                        'mensaje' => sprintf($clave === 'intra' ? 'Cruce de fechas dentro de la misma facultad (%s): %s.' : 'Cruce de fechas con otras facultades (%s): %s.', count($lista), $txt),
                        'cruces' => $lista];
                }
            }
        }

        return [
            'alertas' => $alertas,
            'transporte_propio_permitido' => $requiere && $propio,
            'transporte_externo_disponible' => $contrato !== null,
            'contrato_id' => $contrato,
            'vehiculos_necesarios' => $necesarios,
            'capacidad_flota_util' => $capFlota,
            'requiere_conductor_adicional' => $conductor,
        ];
    }

    /** Otras salidas REGISTRADAS con transporte institucional cuya ventana (con revisión) se cruza con alguna de las pedidas. */
    private function contarCompetidores(array $ventanas, ?string $salidaId): int
    {
        $req = array_map(fn ($v) => [$v['salida'], $this->cfg->hastaRevision($v['regreso'])], $ventanas);
        $filas = Db::select(
            "SELECT s.id AS salida_id, sf.fecha_hora_salida AS d, sf.fecha_hora_regreso AS r
               FROM salida s JOIN salida_fecha sf ON sf.salida_id = s.id
              WHERE s.estado = 'registrada' AND s.requiere_transporte_institucional = 1 AND (? IS NULL OR s.id <> ?)",
            [$salidaId, $salidaId],
        );
        $ids = [];
        foreach ($filas as $f) {
            $fin = $this->cfg->hastaRevision($f['r']);
            foreach ($req as [$a, $b]) {
                if ($a < $fin && $f['d'] < $b) {
                    $ids[$f['salida_id']] = true;
                    break;
                }
            }
        }
        return count($ids);
    }

    /**
     * Cruces por día calendario (Bogotá) con otras salidas registradas o aprobadas, separados por facultad.
     *
     * @return list<array{0:string,1:list<array<string,mixed>>,2:string}>
     */
    private function cruces(array $ventanas, ?string $salidaId, array $facultades): array
    {
        $req = array_map(fn ($v) => [Fechas::diaLocal($v['salida']), Fechas::diaLocal($v['regreso'])], $ventanas);
        $minDia = min(array_column($req, 0));
        $maxDia = max(array_column($req, 1));
        $filas = Db::select(
            "SELECT s.id AS salida_id, s.estado, sf.fecha_hora_salida AS d, sf.fecha_hora_regreso AS r
               FROM salida s JOIN salida_fecha sf ON sf.salida_id = s.id
              WHERE s.estado IN ('registrada','aprobada') AND (? IS NULL OR s.id <> ?)
                AND sf.fecha_hora_salida <= ? AND sf.fecha_hora_regreso >= ?",
            [$salidaId, $salidaId, Fechas::limiteDia($maxDia, true), Fechas::limiteDia($minDia)],
        );
        $porSalida = [];
        foreach ($filas as $f) {
            $e1 = Fechas::diaLocal($f['d']);
            $e2 = Fechas::diaLocal($f['r']);
            $cruza = false;
            foreach ($req as [$d1, $d2]) {
                if ($d1 <= $e2 && $e1 <= $d2) {
                    $cruza = true;
                    break;
                }
            }
            if (!$cruza) {
                continue;
            }
            $g = &$porSalida[$f['salida_id']];
            $g = $g ?? ['estado' => $f['estado'], 'desde' => $f['d'], 'hasta' => $f['r']];
            $g['desde'] = min($g['desde'], $f['d']);
            $g['hasta'] = max($g['hasta'], $f['r']);
            unset($g);
        }
        uasort($porSalida, fn ($a, $b) => strcmp($a['desde'], $b['desde']));

        $intra = [];
        $inter = [];
        $txtIntra = [];
        $txtInter = [];
        foreach ($porSalida as $sid => $g) {
            $pr = Db::select('SELECT DISTINCT p.nombre, p.facultad_id FROM salida_programa sp JOIN programa p ON p.id = sp.programa_id WHERE sp.salida_id = ?', [$sid]);
            $nombres = array_values(array_unique(array_column($pr, 'nombre')));
            sort($nombres);
            $progs = $nombres ? implode(', ', $nombres) : null;
            $esIntra = (bool) array_intersect(array_column($pr, 'facultad_id'), $facultades);
            $item = ($progs ?? 'programa sin definir') . ' (' . $g['estado'] . ', del ' . Fechas::fmtDiaMes($g['desde']) . ' al ' . Fechas::fmtDiaMes($g['hasta']) . ')';
            $fila = ['salida_id' => $sid, 'programas' => $progs, 'estado' => $g['estado'], 'desde' => Fechas::aIso($g['desde']), 'hasta' => Fechas::aIso($g['hasta'])];
            if ($esIntra) {
                $intra[] = $fila;
                $txtIntra[] = $item;
            } else {
                $inter[] = $fila;
                $txtInter[] = $item;
            }
        }
        return [['intra', $intra, implode('; ', $txtIntra)], ['inter', $inter, implode('; ', $txtInter)]];
    }

    /**
     * Solo cruce informativo por docente. NUNCA consulta ni ocupa la flota.
     * Payload: {tutoria_id?, docente_id, fecha_salida, fecha_regreso}
     *
     * @return array{alertas:list<array<string,mixed>>}
     */
    public function alertasTutoria(Actor $actor, array $p): array
    {
        if (!$actor->es('jefe_departamento', 'vicerrectoria', 'admin')) {
            throw new NegocioException('NO_AUTORIZADO', 'Su rol no puede consultar alertas de tutorías.');
        }
        $tut = !empty($p['tutoria_id']) ? (string) $p['tutoria_id'] : null;
        $doc = !empty($p['docente_id']) ? (string) $p['docente_id'] : null;
        if ($doc === null || empty($p['fecha_salida']) || empty($p['fecha_regreso'])) {
            return ['alertas' => []];
        }
        $ini = Fechas::aDb((string) $p['fecha_salida']);
        $fin = Fechas::aDb((string) $p['fecha_regreso']);
        if ($fin < $ini) {
            throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso no puede ser anterior a la de salida.');
        }
        $d1 = Fechas::diaLocal($ini);
        $d2 = Fechas::diaLocal($fin);
        $nombre = (string) Db::valor('SELECT nombre_completo FROM docente WHERE id = ?', [$doc]);

        $items = [];
        foreach (Db::select(
            "SELECT estado, fecha_salida AS d, fecha_regreso AS r FROM tutoria WHERE docente_id = ? AND estado IN ('registrada','aprobada') AND (? IS NULL OR id <> ?)",
            [$doc, $tut, $tut],
        ) as $t) {
            if (Fechas::diaLocal($t['d']) <= $d2 && $d1 <= Fechas::diaLocal($t['r'])) {
                $items[] = ['tipo' => 'tutoría', 'estado' => $t['estado'], 'desde' => $t['d'], 'hasta' => $t['r']];
            }
        }
        $porSalida = [];
        foreach (Db::select(
            "SELECT s.id, s.estado, sf.fecha_hora_salida AS d, sf.fecha_hora_regreso AS r
               FROM salida s JOIN salida_docente sd ON sd.salida_id = s.id JOIN salida_fecha sf ON sf.salida_id = s.id
              WHERE sd.docente_id = ? AND s.estado IN ('registrada','aprobada')",
            [$doc],
        ) as $s) {
            if (Fechas::diaLocal($s['d']) <= $d2 && $d1 <= Fechas::diaLocal($s['r'])) {
                $g = $porSalida[$s['id']] ?? ['tipo' => 'salida', 'estado' => $s['estado'], 'desde' => $s['d'], 'hasta' => $s['r']];
                $g['desde'] = min($g['desde'], $s['d']);
                $g['hasta'] = max($g['hasta'], $s['r']);
                $porSalida[$s['id']] = $g;
            }
        }
        $items = array_merge($items, array_values($porSalida));
        usort($items, fn ($a, $b) => strcmp($a['desde'], $b['desde']));

        if (!$items) {
            return ['alertas' => []];
        }
        $txt = array_map(fn ($i) => $i['tipo'] . ' ' . $i['estado'] . ' del ' . Fechas::fmtDia($i['desde']) . ' al ' . Fechas::fmtDia($i['hasta']), $items);
        return ['alertas' => [['nivel' => 'azul', 'codigo' => 'CRUCE_DOCENTE', 'mensaje' => sprintf(
            'El docente %s ya tiene %s actividad(es) en fechas que se cruzan: %s. (Aviso informativo; no bloquea el registro.)',
            $nombre, count($items), implode('; ', $txt),
        )]]];
    }
}
