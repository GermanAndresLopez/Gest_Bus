<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Db;
use App\Support\Fechas;
use App\Support\NegocioException;

/** Gemela de fn_ocupaciones, fn_disponibilidad, fn_sugerir_vehiculos y fn_asignar_vehiculos. */
final class DisponibilidadService
{
    private Config $cfg;
    /** @var array<string,string> */
    private array $descripciones = [];

    public function __construct(Config $cfg)
    {
        $this->cfg = $cfg;
    }

    /** 'salida aprobada de PROGRAMAS (FACULTADES)': sin objetivo, docentes ni cifras. */
    public function descripcionSalida(string $salidaId): string
    {
        if (!isset($this->descripciones[$salidaId])) {
            $f = Db::select(
                'SELECT DISTINCT p.nombre AS programa, fa.nombre AS facultad FROM salida_programa sp
                 JOIN programa p ON p.id = sp.programa_id JOIN facultad fa ON fa.id = p.facultad_id WHERE sp.salida_id = ?',
                [$salidaId],
            );
            $progs = array_values(array_unique(array_column($f, 'programa')));
            $facs = array_values(array_unique(array_column($f, 'facultad')));
            sort($progs);
            sort($facs);
            $this->descripciones[$salidaId] = 'salida aprobada de ' . ($progs ? implode(', ', $progs) : 'programa sin definir')
                . ' (' . ($facs ? implode(', ', $facs) : 'sin facultad') . ')';
        }
        return $this->descripciones[$salidaId];
    }

    /**
     * Ocupaciones (con franja de revisión) que se cruzan con [desde, hasta). Fechas 'Y-m-d H:i:s.v' UTC.
     *
     * @return list<array{vehiculo_id:string,vehiculo_nombre:string,origen:string,descripcion:string,desde:string,hasta:string}>
     */
    public function ocupaciones(string $desde, string $hasta, ?string $excluirSalida = null): array
    {
        $r = [];
        $filas = Db::select(
            "SELECT a.vehiculo_id, v.nombre AS vehiculo_nombre, s.id AS salida_id, a.ocupado_desde AS desde, a.ocupado_hasta AS hasta
               FROM asignacion_vehiculo a
               JOIN vehiculo v ON v.id = a.vehiculo_id
               JOIN salida_fecha sf ON sf.id = a.salida_fecha_id
               JOIN salida s ON s.id = sf.salida_id
              WHERE (? IS NULL OR s.id <> ?) AND a.ocupado_desde < ? AND ? < a.ocupado_hasta",
            [$excluirSalida, $excluirSalida, $hasta, $desde],
        );
        foreach ($filas as $f) {
            $r[] = ['vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'salida',
                'descripcion' => $this->descripcionSalida($f['salida_id']), 'desde' => $f['desde'], 'hasta' => $f['hasta']];
        }
        $filas = Db::select(
            "SELECT a.vehiculo_id, v.nombre AS vehiculo_nombre, rs.motivo, a.ocupado_desde AS desde, a.ocupado_hasta AS hasta
               FROM asignacion_vehiculo a
               JOIN vehiculo v ON v.id = a.vehiculo_id
               JOIN reserva_sg rs ON rs.id = a.reserva_sg_id
              WHERE a.ocupado_desde < ? AND ? < a.ocupado_hasta",
            [$hasta, $desde],
        );
        foreach ($filas as $f) {
            $r[] = ['vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'reserva_sg',
                'descripcion' => 'reserva de Servicios Generales – ' . $f['motivo'], 'desde' => $f['desde'], 'hasta' => $f['hasta']];
        }
        $filas = Db::select(
            "SELECT b.vehiculo_id, v.nombre AS vehiculo_nombre, b.motivo, b.desde, b.hasta
               FROM bloqueo_vehiculo b JOIN vehiculo v ON v.id = b.vehiculo_id
              WHERE b.desde < ? AND ? < b.hasta",
            [$hasta, $desde],
        );
        foreach ($filas as $f) {
            $r[] = ['vehiculo_id' => $f['vehiculo_id'], 'vehiculo_nombre' => $f['vehiculo_nombre'], 'origen' => 'bloqueo',
                'descripcion' => 'bloqueo de vehículo – ' . $f['motivo'], 'desde' => $f['desde'], 'hasta' => $f['hasta']];
        }
        usort($r, fn ($a, $b) => strcmp($a['desde'], $b['desde']));
        return $r;
    }

    /** Contrato externo activo cuya vigencia cubre los días locales [dia1, dia2]. */
    public function contratoPara(string $dia1, string $dia2): ?string
    {
        $id = Db::valor(
            'SELECT id FROM contrato_transporte WHERE activo = 1 AND fecha_inicio <= ? AND fecha_fin >= ? ORDER BY fecha_fin DESC, id LIMIT 1',
            [$dia1, $dia2],
        );
        return $id === null ? null : (string) $id;
    }

    /** @return list<array{id:string,nombre:string,capacidad_util:int}> vehículos activos, mayor capacidad primero */
    public function flotaActiva(): array
    {
        return array_map(
            fn ($v) => ['id' => $v['id'], 'nombre' => $v['nombre'], 'capacidad_util' => (int) $v['capacidad_util']],
            Db::select('SELECT id, nombre, capacidad_util FROM vehiculo WHERE activo = 1 ORDER BY capacidad_util DESC, nombre'),
        );
    }

    /** Menor número de vehículos (por capacidad descendente) que cubre a las personas; null si no alcanzan. */
    public static function vehiculosNecesarios(array $vehiculos, int $personas): ?int
    {
        usort($vehiculos, fn ($a, $b) => $b['capacidad_util'] <=> $a['capacidad_util'] ?: strcmp($a['id'], $b['id']));
        $acum = 0;
        foreach ($vehiculos as $i => $v) {
            $acum += $v['capacidad_util'];
            if ($acum >= max($personas, 1)) {
                return $i + 1;
            }
        }
        return null;
    }

    /**
     * @param list<array{desde:string,hasta:string}> $rangos fechas ISO (hasta = regreso; la revisión se suma aquí)
     * @return array<string,mixed>
     */
    public function disponibilidad(array $rangos, int $personas, ?string $excluirSalida = null): array
    {
        $flota = $this->flotaActiva();
        $capFlota = array_sum(array_column($flota, 'capacidad_util'));
        $res = [];
        $todo = true;

        foreach ($rangos as $r) {
            $desde = Fechas::aDb((string) ($r['desde'] ?? ''));
            $regreso = Fechas::aDb((string) ($r['hasta'] ?? ''));
            if ($regreso <= $desde) {
                throw new NegocioException('FECHAS_INVALIDAS', 'La fecha de regreso debe ser posterior a la de salida.');
            }
            $hasta = $this->cfg->hastaRevision($regreso);
            $ocup = $this->ocupaciones($desde, $hasta, $excluirSalida);
            $ocupados = array_column($ocup, 'vehiculo_id');
            $libres = array_values(array_filter($flota, fn ($v) => !in_array($v['id'], $ocupados, true)));
            $n = self::vehiculosNecesarios($libres, $personas);
            if ($n === null) {
                $todo = false;
            }
            $res[] = [
                'desde' => Fechas::aIso($desde),
                'hasta' => Fechas::aIso($regreso),
                'ocupado_hasta' => Fechas::aIso($hasta),
                'suficiente' => $n !== null,
                'capacidad_libre' => array_sum(array_column($libres, 'capacidad_util')),
                'vehiculos_necesarios' => $n,
                'vehiculos_libres' => $libres,
                'ocupaciones' => array_map(fn ($o) => array_merge($o, ['desde' => Fechas::aIso($o['desde']), 'hasta' => Fechas::aIso($o['hasta'])]), $ocup),
            ];
        }
        return [
            'capacidad_flota_util' => $capFlota,
            'vehiculos_necesarios_flota' => self::vehiculosNecesarios($flota, $personas),
            'suficiente' => $todo,
            'rangos' => $res,
        ];
    }

    /**
     * Menor número de vehículos libres en TODOS los rangos que cubra a las personas; a igualdad, la capacidad más ajustada.
     *
     * @param list<array{desde:string,hasta:string}> $rangos
     * @return list<string> ids
     */
    public function sugerir(int $personas, array $rangos, ?string $excluirSalida = null): array
    {
        $ventanas = [];
        foreach ($rangos as $r) {
            $d = Fechas::aDb((string) $r['desde']);
            $h = Fechas::aDb((string) $r['hasta']);
            $ventanas[] = [$d, $this->cfg->hastaRevision($h)];
        }
        $libres = [];
        $ascendente = $this->flotaActiva();
        usort($ascendente, fn ($a, $b) => $a["capacidad_util"] <=> $b["capacidad_util"] ?: strcmp($a["nombre"], $b["nombre"]));
        foreach ($ascendente as $v) { // capacidad ascendente (como el SQL: capacidad_util, nombre)
            $libre = true;
            foreach ($ventanas as [$d, $h]) {
                foreach ($this->ocupaciones($d, $h, $excluirSalida) as $o) {
                    if ($o['vehiculo_id'] === $v['id']) {
                        $libre = false;
                        break 2;
                    }
                }
            }
            if ($libre) {
                $libres[] = $v;
            }
        }
        $n = count($libres);
        $mejorMask = 0;
        $mejorK = 0;
        $mejorS = 0;
        for ($mask = 1; $mask < (1 << $n); $mask++) {
            $k = 0;
            $suma = 0;
            for ($i = 0; $i < $n; $i++) {
                if (($mask >> $i) & 1) {
                    $k++;
                    $suma += $libres[$i]['capacidad_util'];
                }
            }
            if ($suma >= $personas && ($mejorMask === 0 || $k < $mejorK || ($k === $mejorK && $suma < $mejorS))) {
                $mejorMask = $mask;
                $mejorK = $k;
                $mejorS = $suma;
            }
        }
        $ids = [];
        for ($i = 0; $i < $n; $i++) {
            if (($mejorMask >> $i) & 1) {
                $ids[] = $libres[$i]['id'];
            }
        }
        return $ids;
    }

    /**
     * Asigna vehículos a un rango verificando cruces con asignaciones y bloqueos.
     * Debe llamarse dentro de una transacción y con las filas de `vehiculo` ya bloqueadas (FOR UPDATE).
     *
     * @param list<string> $vehiculos
     */
    public function asignar(array $vehiculos, string $desde, string $regreso, ?string $salidaFechaId, ?string $reservaId, ?string $excluirSalida = null): void
    {
        $hasta = $this->cfg->hastaRevision($regreso);
        foreach ($vehiculos as $vid) {
            $nombre = (string) Db::valor('SELECT nombre FROM vehiculo WHERE id = ?', [$vid]);
            $conf = [];
            foreach ($this->ocupaciones($desde, $hasta, $excluirSalida) as $o) {
                if ($o['vehiculo_id'] === $vid) {
                    $conf[$o['descripcion']] = true;
                }
            }
            if ($conf) {
                throw new NegocioException('SIN_CUPO', sprintf(
                    '%s ya no está disponible del %s al %s. Ocupado por: %s.',
                    $nombre, Fechas::fmt($desde), Fechas::fmt($regreso), implode('; ', array_keys($conf)),
                ));
            }
            Db::insertar('asignacion_vehiculo', [
                'id' => Db::uuid(), 'vehiculo_id' => $vid, 'salida_fecha_id' => $salidaFechaId, 'reserva_sg_id' => $reservaId,
                'ocupado_desde' => $desde, 'ocupado_hasta' => $hasta,
            ]);
        }
    }
}
