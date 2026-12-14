<?php

declare(strict_types=1);

namespace App\Support;

use DateTimeImmutable;
use DateTimeZone;

/**
 * Todo se guarda en UTC (DATETIME(3)) y se entrega como ISO 8601 "…Z".
 * Bogotá es UTC-5 fijo (sin horario de verano), así que los cálculos de día local usan el desplazamiento
 * y no dependen de las tablas de zonas horarias de MySQL.
 */
final class Fechas
{
    public const OFFSET_HORAS = 5;
    private const FMT_DB = 'Y-m-d H:i:s.v';

    /** ISO (con o sin zona) -> 'Y-m-d H:i:s.v' en UTC. */
    public static function aDb(string $iso): string
    {
        try {
            $d = new DateTimeImmutable($iso);
        } catch (\Exception $e) {
            throw new NegocioException('FECHAS_INVALIDAS', 'Una de las fechas no tiene un formato válido.');
        }
        return $d->setTimezone(new DateTimeZone('UTC'))->format(self::FMT_DB);
    }

    public static function aIso(?string $db): ?string
    {
        if ($db === null || $db === '') {
            return null;
        }
        return (new DateTimeImmutable($db, new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
    }

    public static function dt(string $db): DateTimeImmutable
    {
        return new DateTimeImmutable($db, new DateTimeZone('UTC'));
    }

    public static function dbDe(DateTimeImmutable $d): string
    {
        return $d->setTimezone(new DateTimeZone('UTC'))->format(self::FMT_DB);
    }

    /** Día calendario en Bogotá ('Y-m-d') de un instante UTC. */
    public static function diaLocal(string $db): string
    {
        return self::dt($db)->modify('-' . self::OFFSET_HORAS . ' hours')->format('Y-m-d');
    }

    /** 'DD/MM/YYYY HH:MM' en hora de Bogotá. */
    public static function fmt(string $db): string
    {
        return self::dt($db)->modify('-' . self::OFFSET_HORAS . ' hours')->format('d/m/Y H:i');
    }

    public static function fmtDia(string $db): string
    {
        return self::dt($db)->modify('-' . self::OFFSET_HORAS . ' hours')->format('d/m/Y');
    }

    public static function fmtDiaMes(string $db): string
    {
        return self::dt($db)->modify('-' . self::OFFSET_HORAS . ' hours')->format('d/m');
    }

    /** Inicio (00:00:00) o fin (23:59:59) del día de Bogotá 'Y-m-d' como UTC. */
    public static function limiteDia(string $dia, bool $fin = false): string
    {
        $d = new DateTimeImmutable($dia . ($fin ? ' 23:59:59.000' : ' 00:00:00.000'), new DateTimeZone('UTC'));
        return $d->modify('+' . self::OFFSET_HORAS . ' hours')->format(self::FMT_DB);
    }

    public static function ahora(): string
    {
        return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format(self::FMT_DB);
    }
}
