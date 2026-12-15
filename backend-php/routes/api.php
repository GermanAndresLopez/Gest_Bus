<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogoController;
use App\Http\Controllers\FlotaController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\SolicitudController;
use App\Http\Controllers\UsuarioController;
use Illuminate\Support\Facades\Route;

/*
| API REST (prefijo /api/v1). Contrato en docs/api.md. La autorización fina (qué ve cada rol, qué programas)
| está en app/Services; el middleware `rol` solo corta lo evidente y rechaza usuarios inactivos.
*/

// ---------------------------------------------------------------- público
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
Route::post('/auth/recuperar', [AuthController::class, 'recuperar'])->middleware('throttle:5,1');
Route::post('/auth/restablecer', [AuthController::class, 'restablecer'])->middleware('throttle:10,1');

Route::middleware(['auth:sanctum', 'rol'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::post('/auth/cambiar-password', [AuthController::class, 'cambiarPassword']);
    Route::put('/auth/perfil', [AuthController::class, 'actualizarPerfil']);
    Route::put('/auth/preferencias', [AuthController::class, 'guardarPreferencias']);

    // ------------------------------------------------------------ usuarios y auditoría (admin)
    Route::middleware('rol:admin')->group(function () {
        Route::get('/usuarios', [UsuarioController::class, 'index']);
        Route::post('/usuarios', [UsuarioController::class, 'store']);
        Route::put('/usuarios/{id}', [UsuarioController::class, 'update']);
        Route::get('/auditoria', [ReporteController::class, 'auditoria']);
    });

    // ------------------------------------------------------------ salidas
    Route::get('/salidas', [SolicitudController::class, 'salidasIndex']);
    Route::post('/salidas/alertas', [SolicitudController::class, 'salidasAlertas'])->middleware('rol:jefe_departamento,vicerrectoria,admin');
    Route::post('/salidas', [SolicitudController::class, 'salidasStore'])->middleware('rol:jefe_departamento,admin');
    Route::get('/salidas/{id}', [SolicitudController::class, 'salidasShow']);
    Route::put('/salidas/{id}', [SolicitudController::class, 'salidasUpdate'])->middleware('rol:jefe_departamento,admin');
    Route::post('/salidas/{id}/cancelar', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->cancelar($r, 'salida', $id));
    Route::post('/salidas/{id}/aprobar', [SolicitudController::class, 'aprobarSalida'])->middleware('rol:vicerrectoria');
    Route::post('/salidas/{id}/rechazar', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->rechazar($r, 'salida', $id))->middleware('rol:vicerrectoria');
    Route::post('/salidas/{id}/devolver', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->devolver($r, 'salida', $id))->middleware('rol:vicerrectoria');

    // ------------------------------------------------------------ tutorías (Servicios Generales no participa)
    Route::middleware('rol:jefe_departamento,vicerrectoria,admin')->group(function () {
        Route::get('/tutorias', [SolicitudController::class, 'tutoriasIndex']);
        Route::post('/tutorias/alertas', [SolicitudController::class, 'tutoriasAlertas']);
        Route::get('/tutorias/{id}', [SolicitudController::class, 'tutoriasShow']);
        Route::post('/tutorias/{id}/cancelar', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->cancelar($r, 'tutoria', $id));
    });
    Route::middleware('rol:jefe_departamento,admin')->group(function () {
        Route::post('/tutorias', [SolicitudController::class, 'tutoriasStore']);
        Route::put('/tutorias/{id}', [SolicitudController::class, 'tutoriasUpdate']);
    });
    Route::middleware('rol:vicerrectoria')->group(function () {
        Route::post('/tutorias/{id}/aprobar', [SolicitudController::class, 'aprobarTutoria']);
        Route::post('/tutorias/{id}/rechazar', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->rechazar($r, 'tutoria', $id));
        Route::post('/tutorias/{id}/devolver', fn ($id, \Illuminate\Http\Request $r) => app(SolicitudController::class)->devolver($r, 'tutoria', $id));
    });

    // ------------------------------------------------------------ aprobación (detalle para Vicerrectoría)
    Route::get('/aprobaciones/{tipo}/{id}', [SolicitudController::class, 'detalle'])->middleware('rol:vicerrectoria,admin');

    // ------------------------------------------------------------ flota
    Route::get('/vehiculos', [FlotaController::class, 'vehiculos']);
    Route::get('/flota/ocupacion', [FlotaController::class, 'ocupacion']);
    Route::post('/flota/disponibilidad', [FlotaController::class, 'disponibilidad']);
    Route::middleware('rol:servicios_generales,admin')->group(function () {
        Route::post('/vehiculos', [FlotaController::class, 'vehiculoGuardar']);
        Route::put('/vehiculos/{id}', [FlotaController::class, 'vehiculoGuardar']);
        Route::post('/bloqueos', [FlotaController::class, 'bloqueoCrear']);
        Route::delete('/bloqueos/{id}', [FlotaController::class, 'bloqueoEliminar']);
        Route::post('/reservas-sg', [FlotaController::class, 'reservaGuardar']);
        Route::put('/reservas-sg/{id}', [FlotaController::class, 'reservaGuardar']);
    });
    Route::get('/bloqueos', [FlotaController::class, 'bloqueos'])->middleware('rol:servicios_generales,vicerrectoria,admin');
    Route::get('/reservas-sg', [FlotaController::class, 'reservasIndex'])->middleware('rol:servicios_generales,vicerrectoria,admin');
    Route::post('/reservas-sg/{id}/cancelar', [FlotaController::class, 'reservaCancelar'])->middleware('rol:servicios_generales,vicerrectoria,admin');
    Route::post('/reservas-sg/{id}/aprobar', [FlotaController::class, 'reservaAprobar'])->middleware('rol:vicerrectoria');

    // ------------------------------------------------------------ contratos de transporte externo
    Route::get('/contratos/vigente', [FlotaController::class, 'contratoVigente']);
    Route::middleware('rol:vicerrectoria,admin')->group(function () {
        Route::get('/contratos', [FlotaController::class, 'contratos']);
        Route::post('/contratos', [FlotaController::class, 'contratoGuardar']);
        Route::put('/contratos/{id}', [FlotaController::class, 'contratoGuardar']);
        Route::post('/contratos/{id}/activar', fn ($id, \Illuminate\Http\Request $r) => app(FlotaController::class)->contratoActivar($r, $id, true));
        Route::post('/contratos/{id}/desactivar', fn ($id, \Illuminate\Http\Request $r) => app(FlotaController::class)->contratoActivar($r, $id, false));
    });

    // ------------------------------------------------------------ notificaciones, reportes y panel
    Route::get('/notificaciones', [ReporteController::class, 'notificaciones']);
    Route::post('/notificaciones/leer-todas', [ReporteController::class, 'leerTodas']);
    Route::post('/notificaciones/{id}/leer', [ReporteController::class, 'leer']);
    Route::get('/panel', [ReporteController::class, 'panel']);
    Route::middleware('rol:vicerrectoria,admin')->group(function () {
        Route::get('/reportes/exportacion/salidas', [ReporteController::class, 'exportacionSalidas']);
        Route::get('/reportes/exportacion/tutorias', [ReporteController::class, 'exportacionTutorias']);
        Route::get('/reportes/comparativo', [ReporteController::class, 'comparativo']);
    });

    // ------------------------------------------------------------ catálogos (al final: {recurso} es un comodín)
    Route::get('/periodos/activo', [CatalogoController::class, 'activo']);
    Route::post('/docentes/{id}/programas', [CatalogoController::class, 'vincularDocente']);
    Route::delete('/docentes/{id}/programas/{programa}', [CatalogoController::class, 'desvincularDocente']);
    Route::get('/{recurso}', [CatalogoController::class, 'index'])->where('recurso', 'periodos|facultades|programas|asignaturas|docentes|departamentos|ciudades|observaciones|festivos|horario-laboral|parametros');
    Route::post('/{recurso}', [CatalogoController::class, 'store'])->where('recurso', 'periodos|facultades|programas|asignaturas|docentes|departamentos|ciudades|observaciones|festivos|horario-laboral|parametros');
    Route::put('/{recurso}/{clave}', [CatalogoController::class, 'update'])->where('recurso', 'periodos|facultades|programas|asignaturas|docentes|departamentos|ciudades|observaciones|festivos|horario-laboral|parametros');
    Route::delete('/{recurso}/{clave}', [CatalogoController::class, 'destroy'])->where('recurso', 'periodos|facultades|programas|asignaturas|docentes|departamentos|ciudades|observaciones|festivos|horario-laboral|parametros');
});
