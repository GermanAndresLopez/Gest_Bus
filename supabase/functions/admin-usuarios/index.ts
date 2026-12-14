// Edge Function: el administrador crea/edita usuarios (requiere privilegios de servicio).
// El rol se guarda en app_metadata (solo el servidor puede escribirlo); el trigger
// fn_nuevo_usuario crea el `perfil` a partir de ahí.
//
// Body (snake_case): { id?, nombre, correo, rol, activo, programas: uuid[], password? }

import { createClient } from "npm:@supabase/supabase-js@2";

const ROLES = ["jefe_departamento", "vicerrectoria", "servicios_generales", "admin"];

const CORS = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return responder({ error: true, mensaje: "Método no permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Verifica que quien llama sea un administrador activo.
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: quien } = await admin.auth.getUser(token);
  if (!quien?.user) return responder({ error: true, mensaje: "No autorizado" }, 401);
  const { data: perfilLlamador } = await admin.from("perfil").select("rol, activo").eq("id", quien.user.id).single();
  if (perfilLlamador?.rol !== "admin" || !perfilLlamador.activo) {
    return responder({ error: true, mensaje: "Solo un administrador puede gestionar usuarios." }, 403);
  }

  let b: any;
  try { b = await req.json(); } catch { return responder({ error: true, mensaje: "JSON inválido" }, 400); }

  const nombre = String(b.nombre ?? "").trim();
  const correo = String(b.correo ?? "").trim().toLowerCase();
  const rol = String(b.rol ?? "");
  const programas: string[] = Array.isArray(b.programas) ? b.programas : [];
  if (!nombre) return responder({ error: true, mensaje: "El nombre es obligatorio." }, 422);
  if (!/^\S+@\S+\.\S+$/.test(correo)) return responder({ error: true, mensaje: "Correo inválido." }, 422);
  if (!ROLES.includes(rol)) return responder({ error: true, mensaje: "Rol inválido." }, 422);
  if (rol === "jefe_departamento" && programas.length === 0) {
    return responder({ error: true, mensaje: "Un jefe de departamento necesita al menos un programa." }, 422);
  }
  if (b.password && String(b.password).length < 8) {
    return responder({ error: true, mensaje: "La contraseña debe tener al menos 8 caracteres." }, 422);
  }

  let id: string | undefined = b.id;

  if (!id) {
    if (!b.password) return responder({ error: true, mensaje: "La contraseña inicial es obligatoria." }, 422);
    const { data, error } = await admin.auth.admin.createUser({
      email: correo,
      password: b.password,
      email_confirm: true,
      app_metadata: { rol },
      user_metadata: { nombre },
    });
    if (error) return responder({ error: true, mensaje: error.message }, 422);
    id = data.user.id;
  } else {
    const cambios: Record<string, unknown> = { email: correo, app_metadata: { rol }, user_metadata: { nombre } };
    if (b.password) cambios.password = b.password;
    // Un usuario desactivado no puede iniciar sesión.
    cambios.ban_duration = b.activo === false ? "876000h" : "none";
    const { error } = await admin.auth.admin.updateUserById(id, cambios);
    if (error) return responder({ error: true, mensaje: error.message }, 422);
  }

  // El trigger ya creó el perfil en altas; en ediciones se actualiza.
  const { error: ePerfil } = await admin.from("perfil")
    .update({ nombre, correo, rol, activo: b.activo !== false }).eq("id", id);
  if (ePerfil) return responder({ error: true, mensaje: ePerfil.message }, 422);

  await admin.from("usuario_programa").delete().eq("usuario_id", id);
  if (rol === "jefe_departamento" && programas.length) {
    const { error: ePr } = await admin.from("usuario_programa")
      .insert(programas.map((p) => ({ usuario_id: id, programa_id: p })));
    if (ePr) return responder({ error: true, mensaje: ePr.message }, 422);
  }

  return responder({ ok: true, id });
});
