<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Db;
use App\Support\Fechas;
use DateTimeImmutable;

/** Parámetros del sistema y horario laboral (leídos una vez por petición). */
final class Config
{
    /** @var array<string,string>|null */
    private ?array $params = null;
    private ?HorarioLaboralService $horario = null;

    public function parametro(string $clave): ?string
    {
        if ($this->params === null) {
            $this->params = [];
            foreach (Db::select('SELECT clave, valor FROM parametro') as $f) {
                $this->params[$f['clave']] = $f['valor'];
            }
        }
        return $this->params[$clave] ?? null;
    }

    public function num(string $clave, float $defecto): float
    {
        $v = $this->parametro($clave);
        return $v === null || !is_numeric($v) ? $defecto : (float) $v;
    }

    public function bool(string $clave, bool $defecto): bool
    {
        $v = $this->parametro($clave);
        return $v === null ? $defecto : in_array(strtolower(trim($v)), ['true', 't', '1', 'si', 'sí'], true);
    }

    public function horasRevision(): float
    {
        return $this->num('horas_revision', 4);
    }

    public function horario(): HorarioLaboralService
    {
        if ($this->horario === null) {
            $franjas = array_map(
                fn ($f) => ['dia' => (int) $f['dia_semana'], 'inicio' => (string) $f['hora_inicio'], 'fin' => (string) $f['hora_fin']],
                Db::select('SELECT dia_semana, hora_inicio, hora_fin FROM horario_laboral ORDER BY dia_semana, hora_inicio'),
            );
            $festivos = array_map(fn ($f) => substr((string) $f['fecha'], 0, 10), Db::select('SELECT fecha FROM festivo'));
            $this->horario = new HorarioLaboralService($franjas, $festivos);
        }
        return $this->horario;
    }

    /** Fin de la ocupación de un vehículo: regreso + horas de revisión laborales ('Y-m-d H:i:s.v' UTC). */
    public function hastaRevision(string $regresoDb): string
    {
        return Fechas::dbDe($this->horario()->sumarHoras(Fechas::dt($regresoDb), $this->horasRevision()));
    }
}
