<?php

use App\Support\NegocioException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->alias(['rol' => \App\Http\Middleware\RolRequerido::class]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Toda respuesta es JSON con { mensaje, codigo, errores? } (ver docs/api.md §1).
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => true);

        $exceptions->render(function (NegocioException $e) {
            return response()->json(array_merge(['mensaje' => $e->getMessage(), 'codigo' => $e->codigo], $e->extra), $e->estado);
        });
        $exceptions->render(function (AuthenticationException $e) {
            return response()->json(['mensaje' => 'Su sesión expiró. Inicie sesión de nuevo.', 'codigo' => 'AUTH'], 401);
        });
        $exceptions->render(function (ValidationException $e) {
            return response()->json(['mensaje' => 'Hay datos inválidos.', 'codigo' => 'VALIDACION', 'errores' => $e->errors()], 422);
        });
        $exceptions->render(function (NotFoundHttpException $e) {
            return response()->json(['mensaje' => 'No se encontró el recurso.', 'codigo' => 'NO_ENCONTRADO'], 404);
        });
        $exceptions->render(function (HttpExceptionInterface $e) {
            return response()->json(['mensaje' => $e->getMessage() ?: 'Error de la solicitud.', 'codigo' => 'ERROR'], $e->getStatusCode());
        });
        $exceptions->render(function (\Throwable $e) {
            report($e);
            return response()->json(['mensaje' => config('app.debug') ? $e->getMessage() : 'Error interno del servidor.', 'codigo' => 'ERROR'], 500);
        });
    })->create();
