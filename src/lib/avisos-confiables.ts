/**
 * Que un aviso al equipo no se pierda en silencio (R-0004, 30-nov-2026).
 * Sin dependencias: lo usan el navegador y el servidor, y se prueba suelto.
 */

/**
 * Espera el aviso y DESPUÉS cambia de página. Al revés, el navegador puede
 * cancelar la petición al salir. Nunca deja atorado al miembro: si el aviso
 * falla o pasa de `limiteMs`, sale igual (su solicitud ya está guardada).
 */
export async function avisarYSalir(
  avisar: () => Promise<unknown>,
  salir: () => void,
  limiteMs = 8000,
): Promise<void> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      avisar(),
      new Promise((listo) => {
        reloj = setTimeout(listo, limiteMs);
      }),
    ]);
  } catch {
    // La solicitud ya se guardó; el recordatorio de 72 horas es la red.
  } finally {
    clearTimeout(reloj);
  }
  salir();
}

/**
 * Envía y responde si el proveedor ACEPTÓ el correo (no si llegó a la
 * bandeja). Resend no lanza cuando rechaza un envío: devuelve `{ error }`, y
 * sin leerlo la falla no deja rastro. Nunca lanza.
 *
 * Sin destinatarios = aviso apagado a propósito en /admin/sitio: no es falla.
 * No poder LEERLOS sí lo es.
 */
export async function entregarAviso(
  leerDestinatarios: () => Promise<string[]>,
  enviar: (to: string[]) => Promise<{ error: { message: string } | null }>,
  registrar: (motivo: string) => Promise<void>,
): Promise<boolean> {
  let motivo: string;
  try {
    const to = await leerDestinatarios();
    if (to.length === 0) return false;
    const { error } = await enviar(to);
    if (!error) return true;
    motivo = error.message;
  } catch (e) {
    motivo = e instanceof Error ? e.message : String(e);
  }
  try {
    await registrar(motivo);
  } catch (e) {
    console.error("no se pudo registrar la falla del aviso", e);
  }
  return false;
}
