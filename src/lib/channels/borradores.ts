import type { createAdminClient } from "@/lib/supabase/admin";
import { emitEvent } from "@/lib/crm/events";
import { enviarCorreo } from "@/lib/channels/email";

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Borradores de la IA en la bandeja.
 *
 * Un borrador es una fila de `channel_messages` con `is_draft` y, además,
 * `internal`: así todo lo que ya sabía respetar una nota interna (el historial
 * que lee la IA, las vistas) lo trata como algo que el cliente NO ha visto. Al
 * enviarlo, la misma fila deja de ser borrador y se vuelve el mensaje.
 *
 * Hay uno por hilo como máximo (índice único): si llega otro correo antes de
 * que alguien lo mande, el nuevo borrador contesta los dos y reemplaza al viejo.
 */

export async function descartarBorradores(admin: Admin, conversationId: string) {
  await admin
    .from("channel_messages")
    .delete()
    .eq("conversation_id", conversationId)
    .eq("is_draft", true);
}

/** Devuelve el id de la fila, o `null` si otra corrida ya dejó su borrador. */
export async function guardarBorrador(
  admin: Admin,
  b: { conversationId: string; texto: string; idempotencyKey?: string },
): Promise<string | null> {
  await descartarBorradores(admin, b.conversationId);
  const { data, error } = await admin
    .from("channel_messages")
    .insert({
      conversation_id: b.conversationId,
      direction: "out",
      sender: "ai",
      content: b.texto,
      internal: true,
      is_draft: true,
      ...(b.idempotencyKey ? { idempotency_key: b.idempotencyKey } : {}),
    })
    .select("id")
    .single();
  if (error?.code === "23505") return null;
  if (error || !data) throw error ?? new Error("No se pudo guardar el borrador de la IA");
  return data.id;
}

/** Por qué no se le puede escribir a este contacto, listo para mostrarse. */
export async function bloqueoPorNoContactar(
  admin: Admin,
  contactId: string | null,
  canal: string,
): Promise<string | null> {
  if (!contactId) return null;
  const { data } = await admin
    .from("contacts")
    .select("dnd")
    .eq("id", contactId)
    .maybeSingle();
  const dnd = (data?.dnd as Record<string, boolean>) ?? {};
  return dnd.todos || dnd[canal]
    ? `Este contacto pidió no ser contactado por ${dnd.todos ? "ningún canal" : canal}.`
    : null;
}

/** Una persona manda el borrador, tal cual o editado. */
export async function enviarBorradorDeCorreo(
  admin: Admin,
  input: { messageId: string; texto: string; userId: string },
): Promise<{ ok: true } | { error: string }> {
  const texto = input.texto.trim();
  if (!texto) return { error: "Escribe el mensaje." };

  const { data: borrador } = await admin
    .from("channel_messages")
    .select("id, conversation_id, content")
    .eq("id", input.messageId)
    .eq("is_draft", true)
    .maybeSingle();
  if (!borrador) return { error: "Ese borrador ya se envió, se descartó o se reemplazó." };

  const { data: hilo } = await admin
    .from("channel_conversations")
    .select("id, channel, contact_id")
    .eq("id", borrador.conversation_id)
    .maybeSingle();
  if (!hilo || hilo.channel !== "email")
    return { error: "Solo los borradores de correo se envían desde aquí." };

  const bloqueo = await bloqueoPorNoContactar(admin, hilo.contact_id, "email");
  if (bloqueo) return { error: bloqueo };

  // Se aparta ANTES de enviar y solo si sigue siendo borrador: dos personas
  // que aprueban a la vez no le mandan dos correos al cliente.
  const ahora = new Date().toISOString();
  const editado = texto !== borrador.content.trim();
  const { data: apartado } = await admin
    .from("channel_messages")
    .update({
      is_draft: false,
      internal: false,
      content: texto,
      // Editado, ya es la respuesta de esa persona.
      sender: editado ? "admin" : "ai",
      author_id: input.userId,
      created_at: ahora,
      sent_at: ahora,
      send_error: null,
    })
    .eq("id", borrador.id)
    .eq("is_draft", true)
    .select("id")
    .maybeSingle();
  if (!apartado) return { error: "Alguien más acaba de enviar o descartar este borrador." };

  const res = await enviarCorreo(admin, { conversationId: hilo.id, texto });
  if (!res.ok) {
    // Vuelve a ser borrador, con lo editado, para reintentarlo.
    const { error } = await admin
      .from("channel_messages")
      .update({ is_draft: true, internal: true, sender: "ai", sent_at: null, send_error: res.error })
      .eq("id", borrador.id);
    // Entretanto llegó otro borrador: este se queda como intento fallido.
    if (error)
      await admin
        .from("channel_messages")
        .update({ sent_at: null, send_error: res.error })
        .eq("id", borrador.id);
    return { error: `No salió: ${res.error}` };
  }

  await admin
    .from("channel_messages")
    .update({ message_id: res.messageId })
    .eq("id", borrador.id);
  // Una persona ya contestó: la escalación queda atendida.
  await admin
    .from("channel_conversations")
    .update({ last_message_at: ahora, needs_attention: false })
    .eq("id", hilo.id);

  if (hilo.contact_id)
    await emitEvent(admin, {
      contactId: hilo.contact_id,
      kind: "mensaje_enviado",
      summary: `Respuesta por email (borrador de la IA${editado ? ", editado" : ""}): "${texto.slice(0, 120)}"`,
      payload: { conversationId: hilo.id, messageId: borrador.id },
      actorId: input.userId,
    });
  return { ok: true };
}
