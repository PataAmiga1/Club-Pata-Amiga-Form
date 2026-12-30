import { Resend, type GetReceivingEmailResponseSuccess, type WebhookEventPayload } from "resend";
import { parsearReferencias, type CorreoEntrante } from "@/lib/channels/email";
import { etiquetaDocumento, ETIQUETA } from "@/lib/channels/etiquetas";

/**
 * Traduce lo que mandan los proveedores de correo a la forma de la bandeja.
 *
 * Resend avisa por webhook SOLO con metadatos (`email.received`); el cuerpo y
 * los encabezados se piden después a su API de recepción por `email_id`.
 */

export type CorreoLeido = {
  correo: CorreoEntrante;
  /** Encabezados con el nombre en minúsculas, para decidir si se contesta. */
  encabezados: Record<string, string>;
};

const ENTIDADES: Record<string, string> = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ",
  uuml: "ü", iquest: "¿", iexcl: "¡",
};

/** Versión legible de un correo que solo vino en HTML: la bandeja muestra texto. */
export function htmlATexto(html: string): string {
  return html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (todo, n) =>
      Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : todo,
    )
    .replace(/&([a-z]+);/gi, (todo, nombre) => ENTIDADES[nombre] ?? todo)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function enMinusculas(headers: unknown): Record<string, string> {
  if (typeof headers !== "object" || headers === null) return {};
  return Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [
      k.toLowerCase(),
      Array.isArray(v) ? v.join(" ") : String(v ?? ""),
    ]),
  );
}

/** Nunca vacío: el modelo rechaza un mensaje sin contenido. */
const SIN_TEXTO = "(correo sin texto)";

/** Correo completo de la API de recepción de Resend. */
export function correoDeResend(
  e: Pick<
    GetReceivingEmailResponseSuccess,
    "from" | "to" | "subject" | "text" | "html" | "headers" | "message_id" | "attachments"
  >,
): CorreoLeido {
  const encabezados = enMinusculas(e.headers);
  const cuerpo = e.text?.trim() || htmlATexto(e.html ?? "");
  // Las imágenes incrustadas son logotipos de firma; los adjuntos de verdad se
  // nombran para que se sepa que llegaron (se abren en el buzón de Gmail).
  const adjuntos = (e.attachments ?? [])
    .filter((a) => a.content_disposition !== "inline")
    .map((a) =>
      a.content_type?.startsWith("image/") ? ETIQUETA.imagen : etiquetaDocumento(a.filename),
    );
  return {
    encabezados,
    correo: {
      messageId: (e.message_id || encabezados["message-id"])?.trim() || null,
      inReplyTo: encabezados["in-reply-to"]?.trim() || null,
      references: parsearReferencias(encabezados["references"]),
      from: e.from,
      to: e.to ?? [],
      subject: e.subject || null,
      texto: [cuerpo, adjuntos.join(" ")].filter(Boolean).join("\n\n") || SIN_TEXTO,
    },
  };
}

/** Forma genérica (con `x-webhook-secret`): el correo completo viene en la carga. */
export function leerCargaGenerica(cuerpo: Record<string, unknown>): CorreoLeido | null {
  const datos = (
    typeof cuerpo.data === "object" && cuerpo.data !== null ? cuerpo.data : cuerpo
  ) as Record<string, unknown>;

  const from = String(datos.from ?? datos.sender ?? "");
  if (!from) return null;

  const encabezados = enMinusculas(datos.headers);
  // Los encabezados pueden venir sueltos («in_reply_to») o dentro de `headers`
  const enc = (nombre: string) => {
    const suelto = datos[nombre.replace(/-/g, "_")];
    if (Array.isArray(suelto)) return suelto.join(" ");
    return typeof suelto === "string" ? suelto : (encabezados[nombre] ?? null);
  };
  const plano = datos.text ?? datos.plain;
  const texto =
    typeof plano === "string" && plano.trim()
      ? plano.trim()
      : htmlATexto(String(datos.body ?? datos.html ?? ""));

  return {
    encabezados,
    correo: {
      messageId: enc("message-id")?.trim() || null,
      inReplyTo: enc("in-reply-to")?.trim() || null,
      references: parsearReferencias(enc("references")),
      from,
      to: Array.isArray(datos.to)
        ? (datos.to as string[])
        : typeof datos.to === "string"
          ? [datos.to]
          : [],
      subject: typeof datos.subject === "string" ? datos.subject : null,
      texto: texto || SIN_TEXTO,
    },
  };
}

/**
 * Verifica la firma svix con la que Resend manda sus webhooks. Devuelve el
 * evento, o `null` si la firma no es válida o falta el secreto (falla cerrado).
 */
export function verificarFirmaResend(
  rawBody: string,
  headers: Headers,
  secreto: string | undefined,
): WebhookEventPayload | null {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signature = headers.get("svix-signature");
  if (!secreto || !id || !timestamp || !signature) return null;
  try {
    // Verificar es local; la llave de API no interviene, pero el SDK la exige.
    return new Resend("solo-firma").webhooks.verify({
      payload: rawBody,
      headers: { id, timestamp, signature },
      webhookSecret: secreto,
    });
  } catch {
    return null;
  }
}
