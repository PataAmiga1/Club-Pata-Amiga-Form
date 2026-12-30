import { after, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reportError } from "@/lib/alerts";
import { getResend } from "@/lib/resend";
import {
  correoDeResend,
  leerCargaGenerica,
  verificarFirmaResend,
  type CorreoLeido,
} from "@/lib/channels/correo-entrada";
import { procesarCorreo } from "@/lib/channels/correo-procesar";

/**
 * Entrada de correo a la bandeja. Dos caminos, cada uno con su llave:
 *
 * 1. Resend (`email.received`): firma svix verificada con
 *    `RESEND_WEBHOOK_SECRET`. El aviso solo trae metadatos; el correo completo
 *    se pide a la API de recepción. Sin el secreto se rechaza, también en local.
 * 2. Genérico: `EMAIL_WEBHOOK_SECRET` en `x-webhook-secret` (o `?secret=`), con
 *    el correo completo en la carga. Sin la variable solo acepta llamadas
 *    locales, para probar en desarrollo sin abrir un agujero.
 *
 * CONECTAR: los pasos están en docs/portal-ventas/HANDOFF.md §3.5.
 */

// Lo que corre en after() (LLM + envío) cabe holgado en un minuto.
export const maxDuration = 60;

function autorizadoGenerico(request: Request): boolean {
  const secreto = process.env.EMAIL_WEBHOOK_SECRET;
  const url = new URL(request.url);
  if (secreto) {
    return (
      request.headers.get("x-webhook-secret") === secreto ||
      url.searchParams.get("secret") === secreto
    );
  }
  // Sin secreto configurado: solo desarrollo local.
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

export async function POST(request: Request) {
  // La firma se verifica sobre el cuerpo crudo, nunca sobre JSON re-armado.
  const rawBody = await request.text();
  let leido: CorreoLeido | null;

  if (request.headers.has("svix-signature")) {
    const evento = verificarFirmaResend(
      rawBody,
      request.headers,
      process.env.RESEND_WEBHOOK_SECRET,
    );
    if (!evento) return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    if (evento.type !== "email.received")
      return NextResponse.json({ received: true, omitido: evento.type });

    try {
      const { data, error } = await getResend().emails.receiving.get(evento.data.email_id, {
        html_format: "cid",
      });
      if (error || !data) throw new Error(error?.message ?? "Resend no devolvió el correo");
      leido = correoDeResend(data);
    } catch (err) {
      // 500: Resend reintenta y el correo no se pierde.
      await reportError("email-webhook", err, { emailId: evento.data.email_id });
      return NextResponse.json({ error: "No se pudo leer el correo" }, { status: 500 });
    }
  } else {
    if (!autorizadoGenerico(request))
      return NextResponse.json({ error: "Sin permisos" }, { status: 401 });
    try {
      leido = leerCargaGenerica(JSON.parse(rawBody));
    } catch {
      return NextResponse.json({ error: "Carga inválida" }, { status: 400 });
    }
  }

  if (!leido?.correo.from)
    return NextResponse.json({ error: "La carga no trae remitente" }, { status: 400 });

  try {
    const res = await procesarCorreo(createAdminClient(), leido);
    if (!res.ok)
      // Duplicado: el proveedor reintentó. Se responde 200 para que deje de
      // reintentar.
      return NextResponse.json({ received: true, omitido: res.motivo });

    after(res.atender);
    return NextResponse.json({
      received: true,
      conversationId: res.hilo.conversationId,
      via: res.hilo.via,
      nuevo: res.hilo.nuevo,
    });
  } catch (err) {
    await reportError("email-webhook", err, { from: leido.correo.from });
    return NextResponse.json({ error: "No se pudo procesar" }, { status: 500 });
  }
}

/** Algunos proveedores verifican el endpoint con un GET. */
export async function GET() {
  return NextResponse.json({ ok: true, canal: "email" });
}
