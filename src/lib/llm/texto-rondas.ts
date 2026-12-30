/** Lo que se contesta cuando el modelo no escribió nada. En correo no se envía: pasa a una persona. */
export const RESPUESTA_DE_RESPALDO =
  "Perdona, tuve un problema para responder. ¿Me lo puedes contar de nuevo?";

/**
 * Une el texto que el modelo escribió en cada ronda del bucle de herramientas.
 *
 * El modelo puede contestar y pedir una herramienta en la MISMA ronda (el
 * agente de ventas clasifica "en silencio" mientras responde). Ese texto es
 * la respuesta de verdad; la ronda siguiente suele traer solo el cierre. Si
 * se devuelve únicamente la última ronda, el contacto recibe el cierre sin la
 * respuesta.
 *
 * Sin dependencias, para poder probarla suelta.
 */
export function unirTextoDeRondas(rondas: string[], respaldo: string): string {
  const partes: string[] = [];
  for (const ronda of rondas) {
    const texto = ronda.trim();
    if (!texto) continue;
    if (partes[partes.length - 1] === texto) continue;
    partes.push(texto);
  }
  return partes.join("\n\n") || respaldo;
}
