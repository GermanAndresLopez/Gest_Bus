<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\HorarioLaboralService;
use DateTimeImmutable;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Mismos casos que supabase/tests/01_horario_laboral.test.sql. */
final class HorarioLaboralServiceTest extends TestCase
{
    private function servicio(?array $franjas = null, array $festivos = ['2026-12-08', '2026-07-20']): HorarioLaboralService
    {
        $franjas ??= array_merge(...array_map(
            fn (int $d) => [['dia' => $d, 'inicio' => '07:00', 'fin' => '12:00'], ['dia' => $d, 'inicio' => '14:00', 'fin' => '18:00']],
            [1, 2, 3, 4, 5],
        ));
        return new HorarioLaboralService($franjas, $festivos);
    }

    /** @return array<string, array{string,float,string}> */
    public static function casos(): array
    {
        return [
            'caso 1: jueves 21:00 -> viernes 11:00' => ['2026-11-05 21:00-05:00', 4, '2026-11-06 11:00-05:00'],
            'caso 2: viernes 17:00 -> lunes 10:00' => ['2026-11-06 17:00-05:00', 4, '2026-11-09 10:00-05:00'],
            'caso 3: 11:00 -> 17:00' => ['2026-11-04 11:00-05:00', 4, '2026-11-04 17:00-05:00'],
            'caso 4a: víspera de festivo' => ['2026-12-07 17:00-05:00', 4, '2026-12-09 10:00-05:00'],
            'caso 4b: festivo tras fin de semana' => ['2026-07-17 17:00-05:00', 4, '2026-07-21 10:00-05:00'],
            'caso 5: sábado -> lunes 11:00' => ['2026-11-07 10:00-05:00', 4, '2026-11-09 11:00-05:00'],
            'caso 6: 08:00 -> 12:00' => ['2026-11-04 08:00-05:00', 4, '2026-11-04 12:00-05:00'],
            'caso 7: 0 horas' => ['2026-11-05 21:00-05:00', 0, '2026-11-05 21:00-05:00'],
            'caso 8: 8 horas' => ['2026-11-04 07:00-05:00', 8, '2026-11-04 17:00-05:00'],
        ];
    }

    #[DataProvider('casos')]
    public function testSumaHorasLaborales(string $inicio, float $horas, string $esperado): void
    {
        $r = $this->servicio()->sumarHoras(new DateTimeImmutable($inicio), $horas);
        $this->assertSame((new DateTimeImmutable($esperado))->getTimestamp(), $r->getTimestamp(), $r->format('c'));
    }

    public function testHorarioConfigurable(): void
    {
        // Caso 9: jornada continua 08:00-17:00 -> jueves 21:00 + 4 h = viernes 12:00.
        $franjas = array_map(fn (int $d) => ['dia' => $d, 'inicio' => '08:00', 'fin' => '17:00'], [1, 2, 3, 4, 5]);
        $r = $this->servicio($franjas, [])->sumarHoras(new DateTimeImmutable('2026-11-05 21:00-05:00'), 4);
        $this->assertSame((new DateTimeImmutable('2026-11-06 12:00-05:00'))->getTimestamp(), $r->getTimestamp());

        // Caso 10: si el viernes 6 es festivo, pasa al lunes 12:00.
        $r = $this->servicio($franjas, ['2026-11-06'])->sumarHoras(new DateTimeImmutable('2026-11-05 21:00-05:00'), 4);
        $this->assertSame((new DateTimeImmutable('2026-11-09 12:00-05:00'))->getTimestamp(), $r->getTimestamp());
    }

    public function testSinHorarioConfiguradoLanzaError(): void
    {
        $this->expectExceptionMessageMatches('/HORARIO_LABORAL_INVALIDO/');
        (new HorarioLaboralService([], []))->sumarHoras(new DateTimeImmutable('2026-11-05 21:00-05:00'), 4);
    }
}
