/**
 * Reglas puras del agente en el canal de correo: a qué NO se contesta, con qué
 * remitente se responde, si la respuesta queda en borrador y cómo se limpia el
 * texto. Sin dependencias, para probarlas sueltas
 * (tests/canales/correo-reglas.test.mjs).
 */

export type MotivoSinRespuesta =
  | "confirmacion_reenvio"
  | "direccion_propia"
  | "remitente_automatico"
  | "respuesta_automatica"
  | "correo_masivo";

const DOMINIO_PROPIO = "pataamiga.mx";

/** Buzones que nadie lee, también con prefijo o sufijo: «calendar-noreply», «no-reply+x». */
const BUZON_AUTOMATICO =
  /(^|[+._-])(no[-._]?reply|no[-._]?responder|do[-._]?not[-._]?reply|mailer-daemon|postmaster|notifications?|notificaciones|bounces?)([+._-]|$)/;

function direccion(valor: string): string {
  return (valor.match(/<([^>]+)>/)?.[1] ?? valor).trim().toLowerCase();
}

/**
 * ¿Por qué NO debe contestar la IA este correo? `null` = es de una persona.
 *
 * El correo se guarda siempre; esto solo decide que no haya borrador ni
 * respuesta. Contestarle a una máquina es como empiezan los bucles.
 */
export function motivoParaNoResponder(c: {
  from: string;
  subject: string | null;
  encabezados: Record<string, string>;
  /** Nuestras direcciones (buzón compartido y EMAIL_FROM). */
  propias: string[];
}): MotivoSinRespuesta | null {
  const de = direccion(c.from);
  const [buzon = "", dominio = ""] = de.split("@");

  // Gmail la manda al dar de alta el reenvío y trae el código que una persona
  // tiene que copiar: se distingue para dejarla a la vista.
  if (de === "forwarding-noreply@google.com") return "confirmacion_reenvio";

  if (
    c.propias.some((p) => direccion(p) === de) ||
    dominio === DOMINIO_PROPIO ||
    dominio.endsWith(`.${DOMINIO_PROPIO}`)
  )
    return "direccion_propia";

  const enc = new Map(
    Object.entries(c.encabezados).map(([k, v]) => [
      k.toLowerCase(),
      String(v ?? "").trim().toLowerCase(),
    ]),
  );
  const automatico = enc.get("auto-submitted");
  if (
    (automatico && automatico.split(";")[0].trim() !== "no") ||
    enc.has("x-autoreply") ||
    enc.has("x-autorespond")
  )
    return "respuesta_automatica";
  if (
    ["bulk", "list", "junk"].includes(enc.get("precedence") ?? "") ||
    enc.has("list-unsubscribe")
  )
    return "correo_masivo";

  return BUZON_AUTOMATICO.test(buzon) ? "remitente_automatico" : null;
}

/**
 * Remitente de las respuestas de la bandeja (`EMAIL_INBOX_FROM`): el buzón
 * compartido, para que la contestación del cliente vuelva a ese buzón y de ahí
 * al hilo. Los correos transaccionales siguen saliendo de EMAIL_FROM.
 */
export function remitenteDeBandeja(
  buzon: string | undefined,
  respaldo: string,
): string {
  return buzon?.trim() || respaldo;
}

export type ModoDeCorreo = "borrador" | "automatico";

/** Ante cualquier valor raro, borrador: nada sale sin que alguien lo lea. */
export function modoDeCorreo(valor: string | null | undefined): ModoDeCorreo {
  return valor?.trim().toLowerCase() === "automatico" ? "automatico" : "borrador";
}

/** Respuestas (o borradores) de la IA por hilo y por día mexicano. */
export const MAX_RESPUESTAS_CORREO_DIA = 5;

export function llegoAlTopeDiario(respuestasHoy: number): boolean {
  return respuestasHoy >= MAX_RESPUESTAS_CORREO_DIA;
}

/** Dónde empieza el correo citado, según el programa del cliente. */
const INICIOS_DE_CITA = [
  // Gmail y Apple Mail: «El mar, 30 dic 2026 a las 10:15, X <…>\nescribió:»
  /^[ \t]*(?:On|El)\s(?=[^\n]*\d)[^\n]{0,250}(?:\n[^\n]{0,120})?(?:wrote|escribió):[ \t]*$/m,
  // Outlook
  /^-{2,}\s*(?:Original Message|Mensaje original)/im,
  /^(?:De|From):[^\n]+\n(?:Enviado|Sent|Fecha|Date):/m,
];

/**
 * Solo lo que la persona escribió esta vez. Sin esto, nuestras propias palabras
 * citadas («un asesor te ayuda») dispararían la escalación, y cada vuelta le
 * mandaría al modelo el hilo entero repetido.
 */
export function textoSinCita(texto: string): string {
  let corte = texto.length;
  for (const inicio of INICIOS_DE_CITA) {
    const i = texto.search(inicio);
    if (i >= 0) corte = Math.min(corte, i);
  }
  const propio = texto
    .slice(0, corte)
    .split("\n")
    .filter((l) => !l.startsWith(">"))
    .join("\n")
    .trim();
  return propio || texto;
}

export const FIRMA_CORREO = "Equipo Pata Amiga";

/**
 * El prompt ya pide texto plano; esto lo garantiza, porque el correo sale como
 * `text` y un «**» llegaría tal cual. Lo que venga después de la firma se
 * quita: es el cierre de chat que el modelo agrega al usar su herramienta.
 */
export function limpiarRespuestaDeCorreo(texto: string): string {
  const plano = texto
    .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, "$1: $2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^(\s*)[*•]\s+/gm, "$1- ")
    .replace(/\*\*|__|`/g, "")
    .replace(/\*(\S[^*\n]*)\*/g, "$1")
    .replace(/ ?\p{Extended_Pictographic}[\uFE0F\u200D\p{Emoji_Modifier}\p{Extended_Pictographic}]*/gu, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const lineas = plano.split("\n");
  const firma = lineas.findIndex(
    (l) => l.trim().replace(/\.$/, "").toLowerCase() === FIRMA_CORREO.toLowerCase(),
  );
  if (firma < 0) return `${plano}\n\n${FIRMA_CORREO}`;
  return [...lineas.slice(0, firma), FIRMA_CORREO].join("\n");
}
