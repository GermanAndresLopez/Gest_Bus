<?php

declare(strict_types=1);

namespace App\Support;

use RuntimeException;

/** Error de negocio: mismo código y mensaje que las funciones SQL de Supabase ("CODIGO: mensaje"). */
class NegocioException extends RuntimeException
{
    public string $codigo;
    public int $estado;
    /** @var array<string,mixed> datos extra para la respuesta (p. ej. el registro duplicado) */
    public array $extra;

    public function __construct(string $codigo, string $mensaje, int $estado = 0, array $extra = [])
    {
        parent::__construct($mensaje);
        $this->codigo = $codigo;
        $this->estado = $estado ?: self::estadoPara($codigo);
        $this->extra = $extra;
    }

    public static function estadoPara(string $codigo): int
    {
        switch ($codigo) {
            case 'AUTH':
                return 401;
            case 'NO_AUTORIZADO':
                return 403;
            case 'NO_ENCONTRADO':
                return 404;
            case 'SIN_CUPO':
            case 'ESTADO_INVALIDO':
            case 'SIN_CONTRATO_ACTIVO':
            case 'CAPACIDAD_INSUFICIENTE':
            case 'VEHICULO_INVALIDO':
            case 'BLOQUEO_CONFLICTO':
            case 'DUPLICADO':
            case 'EN_USO':
                return 409;
            default:
                return 422;
        }
    }
}
