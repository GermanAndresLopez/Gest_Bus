// Prueba de extremo a extremo por la API (PostgREST) contra el proyecto Supabase configurado en frontend/.env.
// Uso:  node supabase/tests/flujo-api.mjs      (solo contra un proyecto de PRUEBAS: crea y cancela registros "[PRUEBA API]")
import fs from 'node:fs';
const ruta = new URL('../../frontend/.env', import.meta.url);
const env = Object.fromEntries(fs.readFileSync(ruta, 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const U = env.VITE_SUPABASE_URL, K = env.VITE_SUPABASE_ANON_KEY;
const sesion = async (u) => { const l = await fetch(`${U}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: K, 'content-type': 'application/json' }, body: JSON.stringify({ email: `${u}@upc.test`, password: 'Upc2026*' }) }).then((r) => r.json()); return { apikey: K, Authorization: `Bearer ${l.access_token}`, 'content-type': 'application/json' }; };
const get = async (H, p) => (await fetch(`${U}/rest/v1/${p}`, { headers: H })).json();
const rpc = async (H, f, b) => { const r = await fetch(`${U}/rest/v1/rpc/${f}`, { method: 'POST', headers: H, body: JSON.stringify(b) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { ok: r.ok, j }; };
let fallos = 0;
const paso = (n, cond, det = '') => { console.log(`${cond ? 'OK   ' : 'FALLA'} ${n}${det ? ' — ' + det : ''}`); if (!cond) fallos++; };
const msg = (r) => (r.ok ? '' : (r.j?.message ?? JSON.stringify(r.j)).slice(0, 150));

const jefe = await sesion('jefe.sistemas'), vice = await sesion('vicerrectoria'), sg = await sesion('serviciosgenerales');
const up = (await get(jefe, 'usuario_programa?select=programa_id'))[0].programa_id;
const asig = (await get(jefe, `asignatura?select=id&programa_id=eq.${up}&limit=1`))[0].id;
const doc = (await get(jefe, 'docente?select=id&activo=eq.true&limit=1'))[0].id;
const ciu = (await get(jefe, 'ciudad?select=id&nombre=eq.Valledupar'))[0].id;
const vehs = await get(vice, 'vehiculo?select=id,nombre,capacidad_util&order=capacidad_util.desc');
const obs = await get(jefe, 'observacion_predefinida?select=id,clave&aplica_a=eq.salida');
const obsBus = obs.find((o) => o.clave === 'bus_institucional')?.id;
const ocup = async () => (await get(vice, 'v_ocupacion_flota?select=id')).length;
const ocupIni = await ocup();

const salida = (est, dia, extra = {}) => ({ programas: [up], asignaturas: [asig], docentes: [doc], ciudades: [ciu], lugar: '[PRUEBA API] Sitio', objetivo: '[PRUEBA API] Flujo automático', num_estudiantes: est, requiere_transporte_institucional: true, tipo_transporte: 'propio', observaciones: obsBus ? [{ observacion_id: obsBus, valor: null }] : [], observacion_libre: null, fechas: [{ fecha_hora_salida: `2026-12-${dia}T13:00:00Z`, fecha_hora_regreso: `2026-12-${dia}T22:00:00Z` }], ...extra });

console.log('--- 1. Jefe registra una salida');
let r = await rpc(jefe, 'fn_guardar_salida', { p_payload: salida(30, '15') });
paso('Jefe registra salida con transporte propio', r.ok && r.j.estado === 'registrada', msg(r) || `estado=${r.j?.estado}`);
const sid = r.j?.salida_id;
if (!sid) { console.log('\nSin salida: se aborta.'); process.exit(1); }
paso('Registrada NO aparta vehículo', (await ocup()) === ocupIni);

console.log('--- 2. Permisos');
r = await rpc(jefe, 'fn_aprobar_salida', { p_salida_id: sid, p_vehiculos: [vehs[0].id], p_tipo_transporte: 'propio', p_comentario: null });
paso('Jefe NO puede aprobar', !r.ok && /NO_AUTORIZADO/.test(msg(r)), msg(r));
paso('SG aún no ve la salida (no aprobada)', (await get(sg, `salida?select=id&id=eq.${sid}`)).length === 0);
const notiV = await get(vice, 'notificacion?select=tipo&order=created_at.desc&limit=5');
paso('Vicerrectoría recibió "nueva solicitud"', notiV.some((n) => n.tipo === 'nueva_solicitud'), notiV.map((n) => n.tipo).join(','));

console.log('--- 3. Vicerrectoría revisa y aprueba');
r = await rpc(vice, 'fn_detalle_aprobacion', { p_tipo: 'salida', p_id: sid });
paso('Detalle de aprobación con sugerencia', r.ok && r.j.vehiculos_sugeridos?.length > 0, msg(r) || `sugeridos=${r.j?.vehiculos_sugeridos?.length}`);
const sug = r.j?.vehiculos_sugeridos ?? [vehs[0].id];
r = await rpc(vice, 'fn_aprobar_salida', { p_salida_id: sid, p_vehiculos: sug, p_tipo_transporte: 'propio', p_comentario: 'Aprobada por prueba' });
paso('Aprobar con vehículos sugeridos', r.ok, msg(r));
const oc1 = await ocup();
paso('Aprobada SÍ aparta vehículo', oc1 > ocupIni, `${ocupIni} → ${oc1}`);
paso('SG ya ve la salida aprobada', (await get(sg, `salida?select=id&id=eq.${sid}`)).length === 1);
const notiJ = await get(jefe, 'notificacion?select=tipo&order=created_at.desc&limit=5');
paso('Jefe recibió "aprobada"', notiJ.some((n) => n.tipo === 'aprobada'), notiJ.map((n) => n.tipo).join(','));
const notiS = await get(sg, 'notificacion?select=tipo&order=created_at.desc&limit=5');
paso('SG recibió notificación de la aprobada', notiS.length > 0, notiS.map((n) => n.tipo).join(','));

console.log('--- 4. Cupo y conflicto');
r = await rpc(jefe, 'fn_alertas_salida', { p_payload: { programas: [up], ciudades: [ciu], num_estudiantes: 105, num_docentes: 1, requiere_transporte_institucional: true, fechas: salida(1, '15').fechas } });
paso('Alertas mismo día con 106 personas', r.ok, msg(r) || `propio=${r.j?.transporte_propio_permitido}; alertas=${(r.j?.alertas || []).map((a) => a.nivel).join(',')}`);
r = await rpc(jefe, 'fn_guardar_salida', { p_payload: salida(111, '16') });
paso('111 estudiantes con transporte propio se rechaza', !r.ok, msg(r) || `guardó: ${JSON.stringify(r.j).slice(0, 100)}`);
r = await rpc(jefe, 'fn_guardar_salida', { p_payload: salida(30, '15', { observaciones: [] }) });
const sid2 = r.j?.salida_id;
paso('Segunda salida el mismo día se registra (compite)', r.ok, msg(r) || `alertas=${(r.j?.alertas || []).map((a) => a.nivel).join(',')}`);

console.log('--- 5. Devolver / rechazar / cancelar');
if (sid2) {
  r = await rpc(vice, 'fn_devolver', { p_tipo: 'salida', p_id: sid2, p_comentario: '' });
  paso('Devolver sin comentario falla', !r.ok && /COMENTARIO_OBLIGATORIO/.test(msg(r)), msg(r));
  r = await rpc(vice, 'fn_devolver', { p_tipo: 'salida', p_id: sid2, p_comentario: 'Falta detalle (prueba)' });
  paso('Devolver con comentario', r.ok, msg(r));
  const e = (await get(jefe, `salida?select=estado,comentario_revision&id=eq.${sid2}`))[0];
  paso('Jefe ve "devuelta" y el comentario', e?.estado === 'devuelta' && !!e.comentario_revision, e?.estado);
  r = await rpc(jefe, 'fn_guardar_salida', { p_payload: { ...salida(30, '17'), id: sid2 } });
  paso('Jefe corrige y reenvía → "registrada"', r.ok && r.j.estado === 'registrada', msg(r) || r.j?.estado);
  r = await rpc(vice, 'fn_rechazar', { p_tipo: 'salida', p_id: sid2, p_comentario: 'No procede (prueba)' });
  paso('Rechazar con comentario', r.ok, msg(r));
  const e2 = (await get(jefe, `salida?select=estado&id=eq.${sid2}`))[0];
  paso('Estado queda "rechazada"', e2?.estado === 'rechazada', e2?.estado);
}
r = await rpc(vice, 'fn_cancelar', { p_tipo: 'salida', p_id: sid, p_comentario: 'Limpieza de prueba' });
paso('Cancelar salida aprobada', r.ok, msg(r));
const oc2 = await ocup();
paso('Cancelar libera los vehículos', oc2 === ocupIni, `ocupación=${oc2}`);

console.log('--- 6. Tutoría');
r = await rpc(jefe, 'fn_guardar_tutoria', { p_payload: { programa_id: up, asignatura_id: asig, docente_id: doc, ciudades: [ciu], lugar: '[PRUEBA API] Empresa', estudiantes: [{ nombre: 'Estudiante Prueba', identificacion: null }], fecha_salida: '2026-12-14T05:00:00Z', fecha_regreso: '2026-12-16T04:59:59Z', duracion_dias: 2.5, medio_transporte: 'terrestre', observaciones: [], observacion_libre: null } });
paso('Jefe registra tutoría (2,5 días)', r.ok && r.j.estado === 'registrada', msg(r));
const tid = r.j?.tutoria_id;
paso('SG no ve tutorías', (await get(sg, 'tutoria?select=id')).length === 0);
if (tid) {
  r = await rpc(vice, 'fn_aprobar_tutoria', { p_id: tid, p_comentario: null });
  paso('Vicerrectoría aprueba tutoría', r.ok, msg(r));
  paso('Tutoría no ocupó flota', (await ocup()) === ocupIni);
  await rpc(vice, 'fn_cancelar', { p_tipo: 'tutoria', p_id: tid, p_comentario: 'Limpieza' });
}

console.log('--- 7. Reserva de Servicios Generales');
const resv = (d, h1, h2, n) => ({ p_payload: { motivo: `[PRUEBA API] ${n}`, descripcion: null, ciudad_id: ciu, num_personas: 20, fecha_hora_salida: `2026-12-${d}T${h1}:00Z`, fecha_hora_regreso: `2026-12-${d}T${h2}:00Z`, vehiculos: [vehs[2].id] } });
r = await rpc(sg, 'fn_guardar_reserva_sg', resv('12', '13:00', '22:00', 'Juegos'));
paso('SG crea reserva (aprobada automática)', r.ok && r.j.estado === 'aprobada', msg(r) || r.j?.estado);
const rid = r.j?.reserva_id;
paso('La reserva ocupa el vehículo', (await ocup()) > ocupIni);
r = await rpc(sg, 'fn_guardar_reserva_sg', resv('12', '14:00', '20:00', 'Choque'));
paso('Reserva solapada se rechaza', !r.ok, msg(r));
if (rid) { r = await rpc(sg, 'fn_cancelar_reserva_sg', { p_id: rid }); paso('SG cancela la reserva', r.ok, msg(r)); }
paso('Ocupación vuelve al inicio', (await ocup()) === ocupIni);

console.log(`\n${fallos ? `${fallos} paso(s) con FALLA` : 'Todo OK'}`);
process.exit(fallos ? 1 : 0);
