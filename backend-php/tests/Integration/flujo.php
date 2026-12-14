<?php

declare(strict_types=1);

/**
 * Prueba de integración de la lógica de negocio contra una base MySQL/MariaDB real (sin Laravel).
 * Es el equivalente PHP de supabase/tests/flujo-api.mjs.
 *
 * Uso (crea y BORRA la base upc_logistica_test; no toca otras bases):
 *   php backend-php/tests/Integration/flujo.php
 * Variables opcionales: DB_HOST, DB_PORT, DB_USER, DB_PASS, MYSQL_BIN (ruta de mysql para cargar mysql/schema.sql)
 */

spl_autoload_register(function (string $clase): void {
    if (strpos($clase, 'App\\') === 0) {
        $ruta = __DIR__ . '/../../app/' . str_replace('\\', '/', substr($clase, 4)) . '.php';
        if (is_file($ruta)) {
            require $ruta;
        }
    }
});

use App\Services\AlertasService;
use App\Services\AprobacionService;
use App\Services\Config;
use App\Services\DisponibilidadService;
use App\Services\Notificador;
use App\Services\ReservaService;
use App\Services\SalidaService;
use App\Services\TutoriaService;
use App\Support\Actor;
use App\Support\Db;
use App\Support\NegocioException;

$host = getenv('DB_HOST') ?: '127.0.0.1';
$port = getenv('DB_PORT') ?: '3306';
$user = getenv('DB_USER') ?: 'root';
$pass = getenv('DB_PASS') ?: '';
$mysql = getenv('MYSQL_BIN') ?: (is_file('C:/xampp/mysql/bin/mysql.exe') ? 'C:/xampp/mysql/bin/mysql.exe' : 'mysql');
$base = 'upc_logistica_test';

$root = new PDO("mysql:host=$host;port=$port;charset=utf8mb4", $user, $pass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$root->exec("DROP DATABASE IF EXISTS $base");
$root->exec("CREATE DATABASE $base CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$cmd = escapeshellarg($mysql) . " -h $host -P $port -u $user " . ($pass !== '' ? '-p' . escapeshellarg($pass) . ' ' : '') . "$base < " . escapeshellarg(realpath(__DIR__ . '/../../../mysql/schema.sql'));
exec($cmd . ' 2>&1', $salida, $codigo);
if ($codigo !== 0) {
    fwrite(STDERR, "No se pudo cargar mysql/schema.sql:\n" . implode("\n", $salida) . "\n");
    exit(2);
}
$pdo = new PDO("mysql:host=$host;port=$port;dbname=$base;charset=utf8mb4", $user, $pass, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_STRINGIFY_FETCHES => false,
]);
Db::usar($pdo);

// ---------------------------------------------------------------- datos de prueba
$ids = [];
$nuevo = function (string $clave) use (&$ids): string {
    return $ids[$clave] = Db::uuid();
};
Db::insertar('periodo_academico', ['id' => $nuevo('periodo'), 'nombre' => '2026-2', 'fecha_inicio' => '2026-08-03', 'fecha_fin' => '2026-12-18', 'activo' => 1]);
Db::insertar('facultad', ['id' => $nuevo('fac'), 'nombre' => 'Facultad de Ingenierías', 'sigla' => 'ING']);
Db::insertar('facultad', ['id' => $nuevo('fac2'), 'nombre' => 'Facultad de Derecho', 'sigla' => 'DER']);
Db::insertar('programa', ['id' => $nuevo('prog'), 'facultad_id' => $ids['fac'], 'nombre' => 'Ingeniería de Sistemas']);
Db::insertar('programa', ['id' => $nuevo('prog2'), 'facultad_id' => $ids['fac2'], 'nombre' => 'Derecho']);
Db::insertar('asignatura', ['id' => $nuevo('asig'), 'programa_id' => $ids['prog'], 'nombre' => 'Redes', 'nombre_normalizado' => 'redes']);
Db::insertar('docente', ['id' => $nuevo('doc'), 'nombre_completo' => 'Docente Uno', 'nombre_normalizado' => 'docente uno']);
Db::insertar('departamento', ['id' => $nuevo('dep'), 'nombre' => 'Cesar', 'region_caribe' => 1]);
Db::insertar('departamento', ['id' => $nuevo('dep2'), 'nombre' => 'Antioquia', 'region_caribe' => 0]);
Db::insertar('ciudad', ['id' => $nuevo('ciu'), 'departamento_id' => $ids['dep'], 'nombre' => 'Valledupar']);
Db::insertar('ciudad', ['id' => $nuevo('ciu2'), 'departamento_id' => $ids['dep2'], 'nombre' => 'Medellín']);
Db::insertar('observacion_predefinida', ['id' => $nuevo('obsBus'), 'clave' => 'bus_institucional', 'aplica_a' => 'salida', 'texto' => 'Se requiere bus institucional', 'orden' => 1]);
Db::insertar('observacion_predefinida', ['id' => $nuevo('obsSin'), 'clave' => 'sin_bus', 'aplica_a' => 'salida', 'texto' => 'No se requiere bus institucional', 'orden' => 2]);
Db::insertar('observacion_predefinida', ['id' => $nuevo('obsPoliza'), 'clave' => 'poliza', 'aplica_a' => 'salida', 'texto' => 'Activar póliza', 'orden' => 3]);
Db::insertar('observacion_predefinida', ['id' => $nuevo('obsVia'), 'clave' => 'viaticos_docentes', 'aplica_a' => 'salida', 'texto' => 'Viáticos para {valor} docentes', 'requiere_valor' => 1, 'tipo_valor' => 'entero', 'orden' => 4]);
Db::insertar('observacion_predefinida', ['id' => $nuevo('obsTut'), 'clave' => 'tut_general', 'aplica_a' => 'tutoria', 'texto' => 'Tutoría general', 'orden' => 1]);
foreach ([['horas_revision', '4'], ['permitir_registro_sin_cupo', 'true'], ['reservas_sg_requieren_aprobacion', 'false']] as [$c, $v]) {
    Db::insertar('parametro', ['clave' => $c, 'valor' => $v]);
}
foreach ([1, 2, 3, 4, 5] as $d) {
    Db::insertar('horario_laboral', ['id' => Db::uuid(), 'dia_semana' => $d, 'hora_inicio' => '07:00:00', 'hora_fin' => '12:00:00']);
    Db::insertar('horario_laboral', ['id' => Db::uuid(), 'dia_semana' => $d, 'hora_inicio' => '14:00:00', 'hora_fin' => '18:00:00']);
}
Db::insertar('festivo', ['fecha' => '2026-12-25', 'descripcion' => 'Navidad']);
foreach ([['Bus 1', 'AAA111', 'bus', 44, 40], ['Bus 2', 'AAA222', 'bus', 44, 40], ['Buseta', 'BBB333', 'buseta', 30, 27]] as $i => [$n, $pl, $t, $ct, $cu]) {
    Db::insertar('vehiculo', ['id' => $nuevo("veh$i"), 'nombre' => $n, 'placa' => $pl, 'tipo' => $t, 'capacidad_total' => $ct, 'capacidad_util' => $cu]);
}
$mkUser = function (string $clave, string $rol, array $programas = []) use (&$ids, $nuevo): Actor {
    $id = $nuevo($clave);
    Db::insertar('usuarios', ['id' => $id, 'nombre' => $clave, 'correo' => "$clave@upc.test", 'password_hash' => 'x', 'rol' => $rol]);
    foreach ($programas as $p) {
        Db::insertar('usuario_programa', ['usuario_id' => $id, 'programa_id' => $p]);
    }
    return new Actor($id, $rol);
};
$jefe = $mkUser('jefe', 'jefe_departamento', [$ids['prog']]);
$jefe2 = $mkUser('jefe2', 'jefe_departamento', [$ids['prog2']]);
$vice = $mkUser('vice', 'vicerrectoria');
$sg = $mkUser('sg', 'servicios_generales');
$admin = $mkUser('admin', 'admin');

// ---------------------------------------------------------------- servicios
$cfg = new Config();
$disp = new DisponibilidadService($cfg);
$alertas = new AlertasService($cfg, $disp);
$notif = new Notificador();
$salidas = new SalidaService($cfg, $alertas, $notif);
$tutorias = new TutoriaService($alertas, $salidas, $notif);
$aprob = new AprobacionService($cfg, $disp, $alertas, $salidas, $notif);
$reservas = new ReservaService($cfg, $disp);

// ---------------------------------------------------------------- utilidades de prueba
$fallos = 0;
$paso = function (string $nombre, bool $ok, string $detalle = '') use (&$fallos): void {
    echo ($ok ? 'OK    ' : 'FALLA ') . $nombre . ($detalle !== '' ? ' — ' . $detalle : '') . "\n";
    if (!$ok) {
        $fallos++;
    }
};
/** Ejecuta y devuelve el NegocioException lanzado (o null). */
$error = function (callable $fn): ?NegocioException {
    try {
        $fn();
    } catch (NegocioException $e) {
        return $e;
    }
    return null;
};
$ocup = function () use ($disp): int {
    return count($disp->ocupaciones('2000-01-01 00:00:00.000', '2100-01-01 00:00:00.000'));
};
$salida = function (int $est, string $dia, array $extra = []) use ($ids): array {
    return array_merge([
        'programas' => [$ids['prog']], 'asignaturas' => [$ids['asig']], 'docentes' => [$ids['doc']], 'ciudades' => [$ids['ciu']],
        'lugar' => '[PRUEBA] Sitio', 'objetivo' => '[PRUEBA] Objetivo', 'num_estudiantes' => $est,
        'requiere_transporte_institucional' => true, 'tipo_transporte' => 'propio',
        'observaciones' => [['observacion_id' => $ids['obsBus'], 'valor' => null]], 'observacion_libre' => null,
        'fechas' => [['fecha_hora_salida' => "2026-12-{$dia}T13:00:00Z", 'fecha_hora_regreso' => "2026-12-{$dia}T22:00:00Z"]],
    ], $extra);
};
$notifs = function (Actor $a, string $tipo): int {
    return (int) Db::valor('SELECT COUNT(*) FROM notificacion WHERE usuario_id = ? AND tipo = ?', [$a->id, $tipo]);
};

echo "--- 1. Jefe registra una salida\n";
$ini = $ocup();
$r = $salidas->guardar($jefe, $salida(30, '15'));
$sid = $r['salida_id'];
$paso('Jefe registra salida con transporte propio', $r['estado'] === 'registrada');
$paso('Registrada NO aparta vehículo', $ocup() === $ini);
$obj = $salidas->obtener($jefe, $sid);
$paso('Objeto Salida hidratado (programas, ciudades, fechas, observaciones)', count($obj['programas']) === 1 && $obj['programas'][0]['facultad_sigla'] === 'ING'
    && count($obj['fechas']) === 1 && $obj['num_docentes'] === 1 && $obj['observaciones'][0]['clave'] === 'bus_institucional' && $obj['ciudades'][0]['region_caribe'] === true,
    "num_docentes={$obj['num_docentes']}");

echo "--- 2. Permisos\n";
$e = $error(function () use ($aprob, $jefe, $sid, $ids) { $aprob->aprobarSalida($jefe, $sid, [$ids['veh0']], 'propio'); });
$paso('Jefe NO puede aprobar', $e && $e->codigo === 'NO_AUTORIZADO', $e ? $e->getMessage() : '');
$e = $error(function () use ($salidas, $sg, $sid) { $salidas->obtener($sg, $sid); });
$paso('SG no ve la salida mientras no esté aprobada', $e && $e->codigo === 'NO_ENCONTRADO');
$e = $error(function () use ($salidas, $jefe2, $sid) { $salidas->obtener($jefe2, $sid); });
$paso('Jefe de otro programa no la ve', $e && $e->codigo === 'NO_ENCONTRADO');
$e = $error(function () use ($salidas, $jefe2, $salida, $ids) { $salidas->guardar($jefe2, $salida(10, '16')); });
$paso('Jefe de otro programa no puede registrar con programas ajenos', $e && $e->codigo === 'PROGRAMA_NO_PERMITIDO');
$paso('Vicerrectoría recibió "nueva solicitud"', $notifs($vice, 'nueva_solicitud') === 1);

echo "--- 3. Vicerrectoría revisa y aprueba\n";
$d = $aprob->detalle($vice, 'salida', $sid);
$paso('Detalle con sugerencia de vehículos', count($d['vehiculos_sugeridos']) >= 1, 'sugeridos=' . count($d['vehiculos_sugeridos']));
$aprob->aprobarSalida($vice, $sid, $d['vehiculos_sugeridos'], 'propio', 'Aprobada por prueba');
$oc1 = $ocup();
$paso('Aprobada SÍ aparta vehículo', $oc1 > $ini, "$ini → $oc1");
$paso('SG ya ve la salida aprobada', $salidas->obtener($sg, $sid)['estado'] === 'aprobada');
$paso('La salida aprobada trae sus asignaciones', count($salidas->obtener($vice, $sid)['asignaciones']) >= 1);
$paso('Jefe recibió "aprobada"', $notifs($jefe, 'aprobada') === 1);
$paso('SG recibió "aprobada"', $notifs($sg, 'aprobada') === 1);
$e = $error(function () use ($aprob, $vice, $sid, $ids) { $aprob->aprobarSalida($vice, $sid, [$ids['veh0']], 'propio'); });
$paso('No se puede aprobar dos veces', $e && $e->codigo === 'ESTADO_INVALIDO');

echo "--- 4. Cupo y conflicto\n";
$al = $alertas->alertasSalida($jefe, ['programas' => [$ids['prog']], 'ciudades' => [$ids['ciu']], 'num_estudiantes' => 105, 'num_docentes' => 1,
    'requiere_transporte_institucional' => true, 'fechas' => $salida(1, '15')['fechas']]);
$niveles = implode(',', array_column($al['alertas'], 'nivel'));
$paso('Mismo día con 106 personas: propio NO permitido (roja)', !$al['transporte_propio_permitido'] && strpos($niveles, 'roja') !== false, "alertas=$niveles");
$e = $error(function () use ($salidas, $jefe, $salida) { $salidas->guardar($jefe, $salida(111, '16')); });
$paso('111 estudiantes con transporte propio se rechaza (SIN_CUPO)', $e && $e->codigo === 'SIN_CUPO', $e ? substr($e->getMessage(), 0, 90) : 'no falló');
$r2 = $salidas->guardar($jefe, $salida(30, '15', ['observaciones' => [['observacion_id' => $ids['obsBus'], 'valor' => null]], 'tipo_transporte' => 'ninguno']));
$sid2 = $r2['salida_id'];
$paso('Sin cupo: se registra "sin transporte asignado" para revisión', $r2['tipo_transporte'] === 'ninguno');
$e = $error(function () use ($salidas, $jefe, $salida, $ids) {
    $salidas->guardar($jefe, $salida(30, '17', ['observaciones' => [['observacion_id' => $ids['obsBus'], 'valor' => null], ['observacion_id' => $ids['obsSin'], 'valor' => null]]]));
});
$paso('Observaciones bus / sin bus son excluyentes', $e && $e->codigo === 'OBSERVACIONES_EXCLUYENTES');
$e = $error(function () use ($salidas, $jefe, $salida, $ids) {
    $salidas->guardar($jefe, $salida(30, '17', ['observaciones' => [['observacion_id' => $ids['obsVia'], 'valor' => null]]]));
});
$paso('Observación con valor sin valor falla', $e && $e->codigo === 'VALIDACION');
$r3 = $salidas->guardar($jefe, $salida(20, '17', ['observaciones' => [['observacion_id' => $ids['obsBus'], 'valor' => null], ['observacion_id' => $ids['obsPoliza'], 'valor' => null], ['observacion_id' => $ids['obsVia'], 'valor' => '2']], 'ciudades' => [$ids['ciu2']]]));
$s3 = $salidas->obtener($jefe, $r3['salida_id']);
$paso('Se derivan póliza, viáticos y conductor adicional (destino fuera del Caribe)', $s3['requiere_poliza'] && $s3['num_docentes_viaticos'] === 2 && $s3['requiere_conductor_adicional'], json_encode([$s3['requiere_poliza'], $s3['num_docentes_viaticos'], $s3['requiere_conductor_adicional']]));
$aprob->cancelar($jefe, 'salida', $r3['salida_id']);

echo "--- 5. Devolver / rechazar / cancelar\n";
$e = $error(function () use ($aprob, $vice, $sid2) { $aprob->cambiarEstadoRevision($vice, 'salida', $sid2, 'devuelta', ''); });
$paso('Devolver sin comentario falla', $e && $e->codigo === 'COMENTARIO_OBLIGATORIO');
$aprob->cambiarEstadoRevision($vice, 'salida', $sid2, 'devuelta', 'Falta detalle (prueba)');
$x = $salidas->obtener($jefe, $sid2);
$paso('Jefe ve "devuelta" y el comentario', $x['estado'] === 'devuelta' && $x['comentario_revision'] !== null);
$paso('Jefe recibió "devuelta"', $notifs($jefe, 'devuelta') === 1);
$r = $salidas->guardar($jefe, array_merge($salida(30, '18', ['tipo_transporte' => 'ninguno']), ['id' => $sid2]));
$paso('Jefe corrige y reenvía → "registrada"', $r['estado'] === 'registrada' && $salidas->obtener($jefe, $sid2)['estado'] === 'registrada');
$paso('Vicerrectoría recibió "corregida y reenviada"', $notifs($vice, 'nueva_solicitud') >= 3);
$aprob->cambiarEstadoRevision($vice, 'salida', $sid2, 'rechazada', 'No procede (prueba)');
$paso('Rechazar con comentario', $salidas->obtener($jefe, $sid2)['estado'] === 'rechazada');
$e = $error(function () use ($salidas, $jefe, $salida, $sid2) { $salidas->guardar($jefe, array_merge($salida(30, '18'), ['id' => $sid2])); });
$paso('No se edita una rechazada', $e && $e->codigo === 'ESTADO_INVALIDO');
$e = $error(function () use ($aprob, $jefe, $sid) { $aprob->cancelar($jefe, 'salida', $sid); });
$paso('Jefe NO cancela una aprobada', $e && $e->codigo === 'ESTADO_INVALIDO');
$aprob->cancelar($vice, 'salida', $sid, 'Limpieza de prueba');
$paso('Vicerrectoría cancela la aprobada y libera los vehículos', $ocup() === $ini, 'ocupación=' . $ocup());
$paso('SG recibió "cancelada"', $notifs($sg, 'cancelada') === 1);

echo "--- 6. Tutoría\n";
$tp = ['programa_id' => $ids['prog'], 'asignatura_id' => $ids['asig'], 'docente_id' => $ids['doc'], 'ciudades' => [$ids['ciu']], 'lugar' => '[PRUEBA] Empresa',
    'estudiantes' => [['nombre' => 'Estudiante Prueba', 'identificacion' => null]], 'fecha_salida' => '2026-12-14T05:00:00Z', 'fecha_regreso' => '2026-12-16T04:59:59Z',
    'duracion_dias' => 2.5, 'medio_transporte' => 'terrestre', 'observaciones' => [['observacion_id' => $ids['obsTut'], 'valor' => null]], 'observacion_libre' => null];
$r = $tutorias->guardar($jefe, $tp);
$tid = $r['tutoria_id'];
$paso('Jefe registra tutoría de 2,5 días', $r['estado'] === 'registrada' && $r['duracion_dias'] === 2.5);
$e = $error(function () use ($tutorias, $jefe, $tp) { $tutorias->guardar($jefe, array_merge($tp, ['duracion_dias' => 2.3])); });
$paso('Duración fuera de pasos de 0,5 falla', $e && $e->codigo === 'VALIDACION');
$paso('SG no ve tutorías', $tutorias->listar($sg) === []);
$paso('Jefe de otro programa no ve la tutoría', $tutorias->listar($jefe2) === []);
$t = $tutorias->obtener($jefe, $tid);
$paso('Tutoría hidratada', $t['programa_nombre'] === 'Ingeniería de Sistemas' && $t['docente_nombre'] === 'Docente Uno' && $t['estudiantes'][0]['nombre'] === 'Estudiante Prueba' && $t['duracion_dias'] === 2.5);
$r = $tutorias->guardar($jefe, array_merge($tp, ['fecha_salida' => '2026-12-15T05:00:00Z', 'fecha_regreso' => '2026-12-15T22:00:00Z', 'duracion_dias' => 1]));
$cruce = array_column($r['alertas'], 'codigo');
$paso('Segunda tutoría del mismo docente avisa cruce (informativo)', in_array('CRUCE_DOCENTE', $cruce, true), implode(',', $cruce));
$aprob->aprobarTutoria($vice, $tid);
$paso('Vicerrectoría aprueba tutoría', $tutorias->obtener($vice, $tid)['estado'] === 'aprobada');
$paso('Tutoría no ocupó flota', $ocup() === $ini);
$paso('Jefe recibió "tutoría aprobada"', (int) Db::valor("SELECT COUNT(*) FROM notificacion WHERE usuario_id = ? AND tipo = 'aprobada' AND referencia_tipo = 'tutoria'", [$jefe->id]) === 1);

echo "--- 7. Reserva de Servicios Generales y bloqueos\n";
$res = function (string $h1, string $h2, string $n, array $v) use ($ids): array {
    return ['motivo' => "[PRUEBA] $n", 'descripcion' => null, 'ciudad_id' => $ids['ciu'], 'num_personas' => 20,
        'fecha_hora_salida' => "2026-12-12T{$h1}:00Z", 'fecha_hora_regreso' => "2026-12-12T{$h2}:00Z", 'vehiculos' => $v];
};
$r = $reservas->guardar($sg, $res('13:00', '22:00', 'Juegos', [$ids['veh2']]));
$paso('SG crea reserva (aprobada automática)', $r['estado'] === 'aprobada');
$paso('La reserva ocupa el vehículo', $ocup() > $ini);
$e = $error(function () use ($reservas, $sg, $res, $ids) { $reservas->guardar($sg, $res('14:00', '20:00', 'Choque', [$ids['veh2']])); });
$paso('Reserva solapada se rechaza (SIN_CUPO)', $e && $e->codigo === 'SIN_CUPO', $e ? substr($e->getMessage(), 0, 80) : '');
$e = $error(function () use ($reservas, $sg, $res, $ids) { $reservas->guardar($sg, array_merge($res('06:00', '07:00', 'Mucha gente', [$ids['veh0']]), ['num_personas' => 50])); });
$paso('Capacidad insuficiente se rechaza', $e && $e->codigo === 'CAPACIDAD_INSUFICIENTE');
$e = $error(function () use ($reservas, $sg, $ids) {
    $reservas->crearBloqueo($sg, ['vehiculo_id' => $ids['veh2'], 'desde' => '2026-12-12T14:00:00Z', 'hasta' => '2026-12-12T16:00:00Z', 'motivo' => 'Taller']);
});
$paso('No se bloquea un vehículo ocupado (BLOQUEO_CONFLICTO)', $e && $e->codigo === 'BLOQUEO_CONFLICTO');
$reservas->crearBloqueo($sg, ['vehiculo_id' => $ids['veh0'], 'desde' => '2026-12-20T13:00:00Z', 'hasta' => '2026-12-21T22:00:00Z', 'motivo' => 'Mantenimiento']);
$al = $alertas->alertasSalida($jefe, ['programas' => [$ids['prog']], 'ciudades' => [$ids['ciu']], 'num_estudiantes' => 70, 'num_docentes' => 1,
    'requiere_transporte_institucional' => true, 'fechas' => [['fecha_hora_salida' => '2026-12-20T14:00:00Z', 'fecha_hora_regreso' => '2026-12-20T20:00:00Z']]]);
$paso('Un bloqueo reduce la disponibilidad (71 personas: Bus 2 + Buseta = 67 plazas libres)', !$al['transporte_propio_permitido'], implode(',', array_column($al['alertas'], 'codigo')));
$reservas->cancelar($sg, $r['reserva_id']);
$paso('SG cancela la reserva y se libera el vehículo (queda solo el bloqueo)', $ocup() === $ini + 1, 'ocupación=' . $ocup());
$paso('Las reservas se listan con sus vehículos', count($reservas->listar()) >= 1);

echo "--- 8. Concurrencia (dos aprobaciones sobre el mismo vehículo y fechas)\n";
$a = $salidas->guardar($jefe, $salida(20, '22', ['tipo_transporte' => 'ninguno']));
$b = $salidas->guardar($jefe, $salida(20, '22', ['tipo_transporte' => 'ninguno']));
$aprob->aprobarSalida($vice, $a['salida_id'], [$ids['veh1']], 'propio');
$e = $error(function () use ($aprob, $vice, $b, $ids) { $aprob->aprobarSalida($vice, $b['salida_id'], [$ids['veh1']], 'propio'); });
$paso('La segunda aprobación sobre el mismo vehículo falla (SIN_CUPO)', $e && $e->codigo === 'SIN_CUPO');
$paso('La salida que falló sigue "registrada" (transacción revertida)', $salidas->obtener($vice, $b['salida_id'])['estado'] === 'registrada');
$aprob->aprobarSalida($vice, $b['salida_id'], [$ids['veh0']], 'propio');
$paso('Con otro vehículo sí se aprueba', $salidas->obtener($vice, $b['salida_id'])['estado'] === 'aprobada');

echo "--- 9. Listados y filtros\n";
$l = $salidas->listar($jefe, ['estado' => 'aprobada']);
$paso('Listar aprobadas del jefe', count($l) === 2);
$paso('Jefe de otro programa lista 0', $salidas->listar($jefe2) === []);
$paso('SG lista solo aprobadas', count($salidas->listar($sg)) === 2);
$paso('Filtro por rango de fechas', count($salidas->listar($vice, ['desde' => '2026-12-22', 'hasta' => '2026-12-22'])) === 2);
$paso('Filtro por facultad', count($salidas->listar($vice, ['facultad_id' => $ids['fac2']])) === 0);

$root->exec("DROP DATABASE IF EXISTS $base");
echo "\n" . ($fallos ? "$fallos comprobación(es) con FALLA" : 'Todo OK') . "\n";
exit($fallos ? 1 : 0);
