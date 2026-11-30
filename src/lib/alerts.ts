import { createAdminClient } from "@/lib/supabase/admin";
import { getResend, EMAIL_FROM } from "@/lib/resend";
import { entregarAviso } from "@/lib/avisos-confiables";

/**
 * Alertas internas del equipo. Los destinatarios por evento viven en
 * site_settings (clave notify_<evento>, correos separados por coma) y se
 * editan en /admin/sitio. Nunca lanzan: una alerta fallida no debe romper
 * el flujo que la origina.
 */

/** Lanza si no se pudo leer; `entregarAviso` lo atrapa y lo registra. */
async function recipientsFor(event: string): Promise<string[]> {
  const { data, error } = await createAdminClient()
    .from("site_settings")
    .select("value")
    .eq("key", event)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value ?? "")
    .split(",")
    .map((e: string) => e.trim().toLowerCase())
    .filter((e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

/**
 * Deja constancia de un aviso que no salió (se ve en /admin). Escribe directo
 * en error_logs y NO usa `reportError`: ese avisa por correo, y si lo que falla
 * es el correo se llamaría a sí mismo sin fin. No guarda el cuerpo del aviso,
 * que trae datos del miembro.
 */
async function registrarAvisoFallido(event: string, subject: string, motivo: string) {
  console.error(`team alert "${event}" failed: ${motivo}`);
  const { error } = await createAdminClient()
    .from("error_logs")
    .insert({
      context: `aviso:${event}`,
      message: motivo.slice(0, 500),
      detail: { asunto: subject },
    });
  if (error) throw new Error(error.message);
}

/**
 * Envía un aviso al equipo según la configuración del evento. Responde si
 * Resend aceptó el correo.
 */
export async function notifyTeam(
  event: string,
  subject: string,
  html: string,
): Promise<boolean> {
  return entregarAviso(
    () => recipientsFor(event),
    async (to) =>
      getResend().emails.send({
        from: EMAIL_FROM,
        to,
        subject,
        html: `<div style="font-family:sans-serif;color:#3D524F;line-height:1.6">${html}
        <p style="color:#6B7C79;font-size:12px">Aviso automático del panel del comité · Club Pata Amiga</p></div>`,
      }),
    (motivo) => registrarAvisoFallido(event, subject, motivo),
  );
}

/**
 * Registra un error del sistema (tabla error_logs) y avisa al equipo
 * configurado en "Errores del sistema".
 */
export async function reportError(
  context: string,
  error: unknown,
  detail?: Record<string, unknown>,
) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${context}]`, error);
  try {
    const admin = createAdminClient();
    await admin.from("error_logs").insert({
      context,
      message: message.slice(0, 500),
      detail: detail ?? null,
    });
  } catch (e) {
    console.error("error_logs insert failed", e);
  }
  await notifyTeam(
    "notify_errors",
    `⚠️ Error en ${context} — Club Pata Amiga`,
    `<h2 style="color:#C22A56">Error en ${context}</h2>
     <p><strong>Mensaje:</strong> ${message.slice(0, 500)}</p>
     ${detail ? `<pre style="background:#FAF7F1;padding:12px;border-radius:8px;font-size:12px">${JSON.stringify(detail, null, 2).slice(0, 1000)}</pre>` : ""}
     <p>Revisa el panel para más contexto.</p>`,
  );
}
