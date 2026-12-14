// Prueba de extremo a extremo de la API PHP por HTTP (equivale a supabase/tests/flujo-api.mjs).
// Requisitos: backend levantado (php artisan serve) con schema.sql + seed-catalogos.sql y un administrador creado.
// Uso:  API_URL=http://localhost:8000/api/v1 ADMIN_CORREO=admin@ejemplo.edu.co ADMIN_PASSWORD=... node backend-php/tests/flujo-http.mjs
// Crea usuarios "prueba-http-*" y registros "[PRUEBA HTTP]"; al final cancela las solicitudes y desactiva los usuarios.
const API = (process.env.API_URL ?? 'http://localhost:8000/api/v1').replace(/\/$/, '');
const sufijo = Date.now().toString(36);
let fallos = 0;
const paso = (n, ok, det = '') => { console.log(`${ok ? 'OK   ' : 'FALLA'} ${n}${det ? ' — ' + det : ''}`); if (!ok) fallos++; };

async function http(metodo, ruta, token, cuerpo) {
  const r = await fetch(API + ruta, {
    method: metodo,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  let j = null; try { j = await r.json(); } catch { /* sin cuerpo */ }
  return { ok: r.ok, status: r.status, j };
}
const login = async (correo, password) => (await http('POST', '/auth/login', null, { correo, password })).j?.token;

const adminToken = await login(process.env.ADMIN_CORREO, process.env.ADMIN_PASSWORD);
if (!adminToken) { console.error('No se pudo iniciar sesión como administrador. Revise ADMIN_CORREO y ADMIN_PASSWORD.'); process.exit(2); }

const programas = (await http('GET', '/programas', adminToken)).j;
const prog = programas[0].id;
const asig = (await http('POST', '/asignaturas', adminToken, { programa_id: prog, nombre: `[PRUEBA HTTP] Asignatura ${sufijo}`, activo: true })).j;
const doc = (await http('POST', '/docentes', adminToken, { nombre_completo: `[PRUEBA HTTP] Docente ${sufijo}`, activo: true })).j;
const ciu = (await http('GET', '/ciudades?nombre=Valledupar', adminToken)).j[0].id;
const obs = (await http('GET', '/observaciones?aplica_a=salida', adminToken)).j;
const obsBus = obs.find((o) => o.clave === 'bus_institucional').id;
const vehs = (await http('GET', '/vehiculos', adminToken)).j;

const PASS = 'PruebaHttp2026*';
const crear = async (rol, extra = {}) => {
  const correo = `prueba-http-${rol}-${sufijo}@example.test`;
  const r = await http('POST', '/usuarios', adminToken, { nombre: `Prueba ${rol}`, correo, rol, password: PASS, activo: true, ...extra });
  return { correo, id: r.j?.id, token: await login(correo, PASS), r };
};
const jefe = await crear('jefe_departamento', { programas: [prog] });
const vice = await crear('vicerrectoria');
const sg = await crear('servicios_generales');
paso('Se crean usuarios y se inicia sesión con cada rol', !!(jefe.token && vice.token && sg.token), `${jefe.r.status}`);

console.log('--- Autenticación');
paso('Sin token → 401', (await http('GET', '/salidas')).status === 401);
paso('Contraseña incorrecta → 401 AUTH', (await http('POST', '/auth/login', null, { correo: jefe.correo, password: 'mala' })).j?.codigo === 'AUTH');
const me = (await http('GET', '/auth/me', jefe.token)).j;
paso('/auth/me devuelve rol y programas', me?.rol === 'jefe_departamento' && me.programas.includes(prog));
paso('Jefe no entra a /usuarios (403)', (await http('GET', '/usuarios', jefe.token)).status === 403);

console.log('--- Flujo de la salida');
const fechas = [{ fecha_hora_salida: '2027-03-09T13:00:00Z', fecha_hora_regreso: '2027-03-09T22:00:00Z' }];
const payload = { programas: [prog], asignaturas: [asig.id], docentes: [doc.id], ciudades: [ciu], lugar: '[PRUEBA HTTP] Sitio', objetivo: '[PRUEBA HTTP]', num_estudiantes: 30,
  requiere_transporte_institucional: true, tipo_transporte: 'propio', observaciones: [{ observacion_id: obsBus, valor: null }], observacion_libre: null, fechas };
let r = await http('POST', '/salidas', jefe.token, payload);
paso('Jefe registra salida', r.status === 201 && r.j.estado === 'registrada', r.j?.mensaje ?? '');
const sid = r.j?.salida_id;
r = await http('GET', `/salidas/${sid}`, jefe.token);
paso('Detalle trae programas, fechas y observaciones', r.ok && r.j.programas.length === 1 && r.j.fechas.length === 1 && r.j.observaciones.length === 1);
paso('SG no ve la salida mientras no esté aprobada (404)', (await http('GET', `/salidas/${sid}`, sg.token)).status === 404);
paso('Jefe NO puede aprobar (403)', (await http('POST', `/salidas/${sid}/aprobar`, jefe.token, { vehiculos: [vehs[0].id], tipo_transporte: 'propio' })).status === 403);
r = await http('POST', '/salidas/alertas', jefe.token, { programas: [prog], ciudades: [ciu], num_estudiantes: 30, num_docentes: 1, requiere_transporte_institucional: true, fechas });
paso('Alertas calculadas', r.ok && Array.isArray(r.j.alertas) && r.j.capacidad_flota_util > 0, r.j?.mensaje ?? '');
r = await http('GET', `/aprobaciones/salida/${sid}`, vice.token);
paso('Detalle de aprobación con sugerencia', r.ok && r.j.vehiculos_sugeridos.length >= 1);
const sug = r.j?.vehiculos_sugeridos ?? [vehs[0].id];
r = await http('POST', `/salidas/${sid}/aprobar`, vice.token, { vehiculos: sug, tipo_transporte: 'propio', comentario: 'ok' });
paso('Vicerrectoría aprueba', r.ok && r.j.estado === 'aprobada', r.j?.mensaje ?? '');
paso('SG ya ve la salida aprobada', (await http('GET', `/salidas/${sid}`, sg.token)).ok);
const oc = (await http('GET', '/flota/ocupacion?desde=2027-03-01T00:00:00Z&hasta=2027-03-31T00:00:00Z', jefe.token)).j;
paso('La ocupación muestra la salida aprobada sin datos sensibles', oc.length >= 1 && oc[0].descripcion.startsWith('salida aprobada de') && !('objetivo' in oc[0]));
paso('Jefe recibió notificación "aprobada"', (await http('GET', '/notificaciones', jefe.token)).j.some((n) => n.tipo === 'aprobada'));
r = await http('POST', '/salidas', jefe.token, { ...payload, num_estudiantes: 111, fechas: [{ fecha_hora_salida: '2027-03-10T13:00:00Z', fecha_hora_regreso: '2027-03-10T22:00:00Z' }] });
paso('111 estudiantes con transporte propio → 409 SIN_CUPO', r.status === 409 && r.j.codigo === 'SIN_CUPO');
r = await http('POST', `/salidas/${sid}/devolver`, vice.token, { comentario: '' });
paso('Devolver una ya aprobada o sin comentario falla', !r.ok);
r = await http('POST', `/salidas/${sid}/cancelar`, vice.token, { comentario: 'limpieza' });
paso('Vicerrectoría cancela y libera vehículos', r.ok && (await http('GET', '/flota/ocupacion?desde=2027-03-01T00:00:00Z&hasta=2027-03-31T00:00:00Z', jefe.token)).j.length === 0);

console.log('--- Tutorías, reservas y catálogos');
r = await http('POST', '/tutorias', jefe.token, { programa_id: prog, asignatura_id: asig.id, docente_id: doc.id, ciudades: [ciu], lugar: '[PRUEBA HTTP] Empresa',
  estudiantes: [{ nombre: 'Estudiante Prueba', identificacion: null }], fecha_salida: '2027-03-15T05:00:00Z', fecha_regreso: '2027-03-17T04:59:59Z',
  duracion_dias: 2.5, medio_transporte: 'terrestre', observaciones: [], observacion_libre: null });
paso('Jefe registra tutoría (2,5 días)', r.status === 201 && r.j.estado === 'registrada', r.j?.mensaje ?? '');
const tid = r.j?.tutoria_id;
paso('SG no accede a tutorías (403)', (await http('GET', '/tutorias', sg.token)).status === 403);
paso('Vicerrectoría aprueba la tutoría', (await http('POST', `/tutorias/${tid}/aprobar`, vice.token, {})).ok);
await http('POST', `/tutorias/${tid}/cancelar`, vice.token, { comentario: 'limpieza' });
r = await http('POST', '/reservas-sg', sg.token, { motivo: '[PRUEBA HTTP] Juegos', num_personas: 20, ciudad_id: ciu, fecha_hora_salida: '2027-03-20T13:00:00Z', fecha_hora_regreso: '2027-03-20T22:00:00Z', vehiculos: [vehs[vehs.length - 1].id] });
paso('SG crea reserva (aprobada)', r.status === 201 && r.j.estado === 'aprobada', r.j?.mensaje ?? '');
const rid = r.j?.reserva_id;
r = await http('POST', '/reservas-sg', sg.token, { motivo: '[PRUEBA HTTP] Choque', num_personas: 10, fecha_hora_salida: '2027-03-20T14:00:00Z', fecha_hora_regreso: '2027-03-20T20:00:00Z', vehiculos: [vehs[vehs.length - 1].id] });
paso('Reserva solapada → 409 SIN_CUPO', r.status === 409 && r.j.codigo === 'SIN_CUPO');
if (rid) await http('POST', `/reservas-sg/${rid}/cancelar`, sg.token, {});
r = await http('POST', '/asignaturas', jefe.token, { programa_id: prog, nombre: asig.nombre.toUpperCase(), activo: true });
paso('Asignatura duplicada (sin distinguir mayúsculas) → 409 DUPLICADO con el existente', r.status === 409 && r.j.existente?.id === asig.id);
paso('Jefe no puede editar catálogos (403)', (await http('PUT', `/facultades/${programas[0].facultad_id}`, jefe.token, { nombre: 'X' })).status === 403);
paso('Panel responde por rol', (await http('GET', '/panel', vice.token)).ok && (await http('GET', '/panel', sg.token)).ok);
paso('Auditoría registró operaciones (admin)', (await http('GET', '/auditoria?limite=5', adminToken)).j.length > 0);

// Limpieza: desactiva los usuarios de prueba.
for (const u of [jefe, vice, sg]) await http('PUT', `/usuarios/${u.id}`, adminToken, { nombre: 'Prueba', rol: 'servicios_generales', activo: false, programas: [] });
console.log(`\n${fallos ? `${fallos} paso(s) con FALLA` : 'Todo OK'}`);
process.exit(fallos ? 1 : 0);
