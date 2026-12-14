// Edge Function: envía por correo cada notificación nueva.
//
// Se dispara con un Database Webhook sobre INSERT en `public.notificacion`
// (Dashboard > Database > Webhooks, método POST, cabecera `x-webhook-secret`).
// Si no hay credenciales SMTP configuradas NO falla: la notificación interna (campanita) ya existe
// y la respuesta indica `omitido: true`. Ver variables en supabase/.env.example.

import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

interface Notificacion {
  id: string;
  usuario_id: string;
  titulo: string;
  mensaje: string;
  tipo: string;
  referencia_tipo?: string | null;
  referencia_id?: string | null;
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ mensaje: "Método no permitido" }, 405);

  // Secreto compartido con el webhook (evita que terceros disparen correos).
  const secreto = Deno.env.get("WEBHOOK_SECRET");
  if (secreto && req.headers.get("x-webhook-secret") !== secreto) {
    return json({ mensaje: "No autorizado" }, 401);
  }

  let cuerpo: { type?: string; record?: Notificacion };
  try {
    cuerpo = await req.json();
  } catch {
    return json({ mensaje: "JSON inválido" }, 400);
  }
  if (cuerpo.type !== "INSERT" || !cuerpo.record) return json({ omitido: true, motivo: "evento ignorado" });
  const n = cuerpo.record;

  const host = Deno.env.get("SMTP_HOST");
  const usuario = Deno.env.get("SMTP_USER");
  const clave = Deno.env.get("SMTP_PASS");
  const remitente = Deno.env.get("SMTP_FROM");
  if (!host || !usuario || !clave || !remitente) {
    console.log("SMTP sin configurar: se omite el correo (la notificación interna sí existe).");
    return json({ omitido: true, motivo: "SMTP sin configurar" });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: perfil, error } = await supabase
    .from("perfil")
    .select("correo, nombre, activo")
    .eq("id", n.usuario_id)
    .single();
  if (error || !perfil?.correo || !perfil.activo) {
    return json({ omitido: true, motivo: "destinatario no disponible" });
  }

  const puerto = Number(Deno.env.get("SMTP_PORT") ?? "587");
  const cliente = new SMTPClient({
    connection: {
      hostname: host,
      port: puerto,
      tls: puerto === 465,
      auth: { username: usuario, password: clave },
    },
  });

  try {
    await cliente.send({
      from: remitente,
      to: perfil.correo,
      subject: `[UPC Logística] ${n.titulo}`,
      content: `${n.titulo}\n\n${n.mensaje}\n\nIngrese al sistema para ver el detalle.`,
      html: `<p>Hola ${escapar(perfil.nombre)},</p><p><strong>${escapar(n.titulo)}</strong></p>` +
        `<p>${escapar(n.mensaje)}</p><p>Ingrese al sistema para ver el detalle.</p>`,
    });
  } catch (e) {
    console.error("Error enviando correo:", e);
    return json({ mensaje: "No se pudo enviar el correo" }, 502);
  } finally {
    await cliente.close();
  }

  return json({ enviado: true });
});
