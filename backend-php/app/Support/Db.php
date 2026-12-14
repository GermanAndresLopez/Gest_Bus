<?php

declare(strict_types=1);

namespace App\Support;

use PDO;

/**
 * Acceso a datos con PDO. En Laravel se enlaza a la conexión de la aplicación (AppServiceProvider);
 * en las pruebas de integración se crea un PDO directo. Así la lógica de negocio no depende del framework.
 */
final class Db
{
    private static ?PDO $pdo = null;
    private static int $nivel = 0;

    public static function usar(PDO $pdo): void
    {
        self::$pdo = $pdo;
        self::$nivel = 0;
    }

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            throw new \RuntimeException('Db no inicializada.');
        }
        return self::$pdo;
    }

    /** @return list<array<string,mixed>> */
    public static function select(string $sql, array $params = []): array
    {
        $st = self::pdo()->prepare($sql);
        $st->execute($params);
        return $st->fetchAll(PDO::FETCH_ASSOC);
    }

    /** @return array<string,mixed>|null */
    public static function uno(string $sql, array $params = []): ?array
    {
        $f = self::select($sql, $params);
        return $f[0] ?? null;
    }

    /** @return mixed */
    public static function valor(string $sql, array $params = [])
    {
        $f = self::uno($sql, $params);
        return $f === null ? null : array_values($f)[0];
    }

    public static function ejecutar(string $sql, array $params = []): int
    {
        $st = self::pdo()->prepare($sql);
        $st->execute($params);
        return $st->rowCount();
    }

    /** @param array<string,mixed> $fila */
    public static function insertar(string $tabla, array $fila): void
    {
        $cols = array_keys($fila);
        $sql = 'INSERT INTO `' . $tabla . '` (' . implode(',', array_map(fn ($c) => '`' . $c . '`', $cols)) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')';
        self::ejecutar($sql, array_values($fila));
    }

    /** @param array<string,mixed> $cambios */
    public static function actualizar(string $tabla, array $cambios, string $pk, $valor): int
    {
        $sets = implode(',', array_map(fn ($c) => '`' . $c . '` = ?', array_keys($cambios)));
        return self::ejecutar('UPDATE `' . $tabla . '` SET ' . $sets . ' WHERE `' . $pk . '` = ?', array_merge(array_values($cambios), [$valor]));
    }

    /**
     * Ejecuta en una transacción. Usa READ COMMITTED: tras bloquear las filas de `vehiculo` (SELECT ... FOR UPDATE)
     * cada consulta ve lo último confirmado; con REPEATABLE READ una lectura podría ver una instantánea vieja
     * y permitir una doble asignación. Admite anidamiento (la interna participa en la externa).
     *
     * @template T
     * @param callable():T $fn
     * @return T
     */
    public static function transaccion(callable $fn)
    {
        $pdo = self::pdo();
        if (self::$nivel > 0) {
            return $fn();
        }
        $pdo->exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        $pdo->beginTransaction();
        self::$nivel = 1;
        try {
            $r = $fn();
            $pdo->commit();
            return $r;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        } finally {
            self::$nivel = 0;
        }
    }

    public static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
        $h = bin2hex($b);
        return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-' . substr($h, 12, 4) . '-' . substr($h, 16, 4) . '-' . substr($h, 20);
    }

    /** Placeholders "?,?,?" para IN (...). */
    public static function marcas(array $valores): string
    {
        return implode(',', array_fill(0, count($valores), '?'));
    }
}
