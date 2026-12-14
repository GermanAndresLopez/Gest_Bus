// Copia los datos de Supabase (PostgreSQL) a MySQL. Pendiente #52: SIN PROBAR.
// Uso (desde esta carpeta):  npm install && node migrar.mjs
// Variables de entorno: PG_URL (cadena de conexión de Supabase) y MYSQL_URL (mysql://usuario:clave@host/base).
// Antes: crear el esquema con mysql/schema.sql. Es de un solo uso: cada tabla destino debe estar vacía.
//
// Qué hace distinto de una copia literal:
//  * `perfil` -> `usuarios`. Las contraseñas de Supabase NO se pueden migrar: se crea un hash aleatorio y cada
//    usuario debe usar "Recuperar contraseña" (o el administrador asigna una nueva).
//  * timestamptz -> DATETIME(3) en UTC; jsonb -> texto JSON; booleanos -> 0/1.
//  * asignatura/docente: se calcula `nombre_normalizado` (minúsculas y sin tildes).
//  * No copia `asignacion_vehiculo` de salidas no aprobadas (no deberían existir).
import pg from 'pg';
import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';

const ORDEN = [
  'periodo_academico', 'facultad', 'programa', 'asignatura', 'docente', 'departamento', 'ciudad', 'observacion_predefinida',
  'parametro', 'horario_laboral', 'festivo', 'perfil', 'usuario_programa', 'vehiculo', 'contrato_transporte', 'salida',
  'salida_programa', 'salida_asignatura', 'salida_docente', 'salida_ciudad', 'salida_fecha', 'salida_observacion', 'tutoria',
  'tutoria_ciudad', 'tutoria_estudiante', 'tutoria_observacion', 'reserva_sg', 'asignacion_vehiculo', 'bloqueo_vehiculo',
  'notificacion', 'auditoria',
];

const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const aMysql = (v) => {
  if (v instanceof Date) return v.toISOString().replace('T', ' ').replace('Z', '');
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v !== null && typeof v === 'object') return JSON.stringify(v);
  return v;
};

const origen = new pg.Client({ connectionString: process.env.PG_URL });
const destino = await mysql.createConnection({ uri: process.env.MYSQL_URL, dateStrings: true, timezone: 'Z' });
await origen.connect();
await destino.query('SET FOREIGN_KEY_CHECKS = 0');

for (const tabla of ORDEN) {
  const { rows } = await origen.query(`select * from ${tabla}`);
  const nombreDestino = tabla === 'perfil' ? 'usuarios' : tabla;
  let n = 0;
  for (const fila of rows) {
    const f = { ...fila };
    if (tabla === 'perfil') f.password_hash = '$2y$10$' + randomBytes(24).toString('base64url').slice(0, 53);
    if (tabla === 'asignatura') f.nombre_normalizado = normalizar(f.nombre);
    if (tabla === 'docente') f.nombre_normalizado = normalizar(f.nombre_completo);
    const cols = Object.keys(f);
    await destino.query(
      `insert into \`${nombreDestino}\` (${cols.map((c) => `\`${c}\``).join(',')}) values (${cols.map(() => '?').join(',')})`,
      cols.map((c) => aMysql(f[c])),
    );
    n++;
  }
  console.log(`${tabla}: ${n} filas`);
}

await destino.query('SET FOREIGN_KEY_CHECKS = 1');
// Verificación mínima: mismos conteos origen/destino.
for (const tabla of ORDEN) {
  const a = (await origen.query(`select count(*)::int n from ${tabla}`)).rows[0].n;
  const [[b]] = await destino.query(`select count(*) n from \`${tabla === 'perfil' ? 'usuarios' : tabla}\``);
  if (a !== Number(b.n)) console.error(`DIFERENCIA en ${tabla}: origen ${a}, destino ${b.n}`);
}
await origen.end(); await destino.end();
console.log('Listo. Recuerde: los usuarios deben restablecer su contraseña.');
