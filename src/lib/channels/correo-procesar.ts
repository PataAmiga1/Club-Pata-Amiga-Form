import type { createAdminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/alerts";
import { EMAIL_FROM } from "@/lib/resend";
import { inicioDelDia } from "@/lib/zona-horaria";
import { leerAjustesIA } from "@/lib/llm/gobierno";
import {
  direccionDe,
  enviarCorreo,
  guardarCorreoEntrante,
  type ResultadoHilo,
} from "@/lib/channels/email";
import type { CorreoLeido } from "@/lib/channels/correo-entrada";
import {
  llegoAlTopeDiario,
  modoDeCorreo,
  motivoParaNoResponder,
  textoSinCita,
} from "@/lib/channels/correo-reglas";
import { marcarParaAtencion, responderComoAgenteVentas } from "@/lib/channels/agente-ventas";
import { bloqueoPorNoContactar } from "@/lib/channels/borradores";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Un correo entrante, de principio a fin.
 *
 * Guardar es lo que no se puede perder: si falla, lanza y el proveedor
 * reintenta. El turno de la IA (`atender`) va aparte para correr después de
 * contestarle al proveedor; ese nunca lanza, porque un reintento llegaría como
 * duplicado y ya no redactaría nada.
 */
export async function procesarCorreo(
  admin: Admin,
  { correo, encabezados }: CorreoLeido,
): Promise<
  | { ok: false; motivo: string }
  | { ok: true; hilo: ResultadoHilo; atender: () => Promise<void> }
> {
  const sinRespuesta = motivoParaNoResponder({
    from: correo.from,
    encabezados,
    propias: [process.env.EMAIL_INBOX_FROM ?? "", EMAIL_FROM].filter(Boolean),
  });

  const res = await guardarCorreoEntrante(admin, correo, { esPersona: !sinRespuesta });
  if (!res.ok) return res;
  const conversationId = res.hilo.conversationId;

  if (sinRespuesta === "confirmacion_reenvio")
    await admin
      .from("channel_conversations")
      .update({
        needs_attention: true,
        attention_reason: "Confirmación de reenvío de Gmail: aquí viene el código",
        attention_at: new Date().toISOString(),
      })
      .eq("id", conversationId);

  if (sinRespuesta) return { ok: true, hilo: res.hilo, atender: async () => {} };

  const atender = async () => {
    const texto = textoSinCita(correo.texto);
    const turno = {
      conversationId,
      channel: "email",
      displayName: null as string | null,
      texto,
    };
    try {
      const [{ data: hilo }, ajustes, { count: respuestasHoy }] = await Promise.all([
        admin
          .from("channel_conversations")
          .select("display_name, subject, external_user_id, contact_id, needs_attention, human_takeover")
          .eq("id", conversationId)
          .maybeSingle(),
        leerAjustesIA(admin),
        admin
          .from("ai_usage")
          .select("id", { count: "exact", head: true })
          .eq("conversation_id", conversationId)
          .gte("created_at", inicioDelDia(new Date()).toISOString()),
      ]);
      if (!hilo) return;
      turno.displayName = hilo.display_name;

      // Freno contra bucles con un contestador que no se identifica como tal.
      if (!hilo.human_takeover && llegoAlTopeDiario(respuestasHoy ?? 0)) {
        await marcarParaAtencion(admin, turno, "tope diario de respuestas de la IA en este correo");
        return;
      }

      // Aun en automático, dos casos los revisa una persona: quien escribe no es
      // el dueño del hilo (la respuesta le llegaría a otro) o pidió no recibir
      // correos nuestros.
      const comoBorrador =
        modoDeCorreo(ajustes.email_agent_mode) === "borrador" ||
        direccionDe(correo.from) !== hilo.external_user_id ||
        (await bloqueoPorNoContactar(admin, hilo.contact_id, "email")) !== null;

      await responderComoAgenteVentas(
        admin,
        {
          ...turno,
          asunto: hilo.subject,
          needsAttention: hilo.needs_attention ?? false,
          humanTakeover: hilo.human_takeover ?? false,
        },
        {
          comoBorrador,
          idempotencyKey: `correo:${res.mensajeId}`,
          enviar: async (respuesta, filaId) => {
            const envio = await enviarCorreo(admin, { conversationId, texto: respuesta });
            await admin
              .from("channel_messages")
              .update(
                envio.ok
                  ? { message_id: envio.messageId, sent_at: new Date().toISOString() }
                  : { send_error: envio.error },
              )
              .eq("id", filaId);
            if (!envio.ok)
              await marcarParaAtencion(admin, turno, "la respuesta de la IA no salió por correo");
          },
        },
      );
    } catch (err) {
      await reportError("email-agente", err, { conversationId });
      await marcarParaAtencion(admin, turno, "la IA falló al atender este correo").catch(() => {});
    }
  };

  return { ok: true, hilo: res.hilo, atender };
}
