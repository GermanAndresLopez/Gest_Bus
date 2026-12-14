<?php

declare(strict_types=1);

namespace App\Services;

use DateTimeImmutable;
use DateTimeZone;
use InvalidArgumentException;
use RuntimeException;

/**
 * Gemela de fn_sumar_horas_laborales (PostgreSQL). Suma horas LABORALES a un instante:
 * solo cuentan las franjas configuradas (hora local America/Bogota) de los días que no son festivo.
 * Ejemplo: regreso jueves 21:00 + 4 h => viernes 11:00 (con franjas L-V 07-12 y 14-18).
 *
 * @phpstan-type Franja array{dia: int, inicio: string, fin: string}   dia ISO 1=lunes..7=domingo; horas "HH:MM[:SS]"
 */
final class HorarioLaboralService
{
    private const ZONA = 'America/Bogota';

    /** @var array<int, list<array{0:int,1:int}>> segundos desde medianoche, por día ISO */
    private array $franjas = [];

    /** @var array<string, true> fechas "Y-m-d" festivas */
    private array $festivos = [];

    /**
     * @param list<array{dia:int,inicio:string,fin:string}> $franjas
     * @param list<string> $festivos fechas Y-m-d
     */
    public function __construct(array $franjas, array $festivos = [])
    {
        foreach ($franjas as $f) {
            $ini = self::segundos($f['inicio']);
            $fin = self::segundos($f['fin']);
            if ($fin <= $ini || $f['dia'] < 1 || $f['dia'] > 7) {
                throw new InvalidArgumentException('Franja de horario laboral inválida.');
            }
            $this->franjas[$f['dia']][] = [$ini, $fin];
        }
        foreach ($this->franjas as &$lista) {
            usort($lista, fn ($a, $b) => $a[0] <=> $b[0]);
        }
        unset($lista);
        $this->festivos = array_fill_keys($festivos, true);
    }

    /** Suma $horas laborales a $instante (UTC o con zona) y devuelve el resultado en UTC. */
    public function sumarHoras(DateTimeImmutable $instante, float $horas): DateTimeImmutable
    {
        if ($horas <= 0) {
            return $instante;
        }
        $zona = new DateTimeZone(self::ZONA);
        $local = $instante->setTimezone($zona);
        $restante = (int) round($horas * 3600);

        for ($dias = 1; $dias <= 3650; $dias++, $local = $local->setTime(0, 0)->modify('+1 day')) {
            $fecha = $local->format('Y-m-d');
            if (isset($this->festivos[$fecha])) {
                continue;
            }
            $segActual = ((int) $local->format('G')) * 3600 + ((int) $local->format('i')) * 60 + (int) $local->format('s');
            foreach ($this->franjas[(int) $local->format('N')] ?? [] as [$ini, $fin]) {
                $desde = max($segActual, $ini);
                if ($desde >= $fin) {
                    continue;
                }
                $disponible = $fin - $desde;
                if ($disponible >= $restante) {
                    return $local->setTime(0, 0)->modify('+' . ($desde + $restante) . ' seconds')
                        ->setTimezone(new DateTimeZone('UTC'));
                }
                $restante -= $disponible;
            }
        }
        throw new RuntimeException('HORARIO_LABORAL_INVALIDO: no se encontraron horas laborales configuradas (revise horario_laboral y festivo).');
    }

    private static function segundos(string $hora): int
    {
        $p = array_map('intval', explode(':', $hora));
        return $p[0] * 3600 + ($p[1] ?? 0) * 60 + ($p[2] ?? 0);
    }
}
