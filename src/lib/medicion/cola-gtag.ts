/**
 * Cola de GA4 (`dataLayer`) sin depender de que gtag.js ya haya cargado.
 *
 * gtag.js SOLO procesa como comando las entradas de `dataLayer` que son un
 * objeto `arguments` — por eso el snippet oficial es
 * `function gtag(){dataLayer.push(arguments);}`. Un arreglo común
 * (`["event", nombre, {...}]`) lo trata como otra cosa y lo ignora en
 * silencio: así se perdieron TODOS los eventos propios (begin_checkout,
 * purchase, sign_up, registro_peludo, view_promotion) del 3 al 30 de
 * noviembre de 2026, mientras Meta sí contaba los mismos disparos.
 *
 * Módulo sin imports a propósito, para probarlo con `node --test`
 * (tests/medicion/cola-gtag.test.mjs).
 */
type VentanaConCola = { dataLayer?: unknown[] };

// Función normal (no flecha) para que exista `arguments`: devuelve el objeto
// `arguments` real con exactamente los argumentos del comando de gtag.
function argumentosGtag(...args: unknown[]): IArguments {
  void args;
  // eslint-disable-next-line prefer-rest-params
  return arguments;
}

/**
 * Encola `gtag("event", evento, parametros)` en `dataLayer`. No llama a
 * `window.gtag`: si gtag.js todavía no cargó (afterInteractive), el evento
 * queda en la cola y GA4 lo procesa al cargar. Sin id de GA4 no hace nada.
 *
 * Siempre lleva `send_to` con el id: un evento que entra a la cola ANTES de
 * `gtag('config', …)` y sin destino, gtag.js lo DESCARTA (probado con gtag.js
 * real el 1-dic-2026); con `send_to` lo guarda y lo envía al configurarse.
 * La bienvenida (purchase) y /buenfin (view_promotion) disparan al montar,
 * antes que el script de init de Analytics.tsx.
 */
export function encolarEventoGA4(
  ventana: VentanaConCola,
  ga4Id: string,
  evento: string,
  parametros: Record<string, unknown>,
): void {
  if (!ga4Id) return;
  ventana.dataLayer = ventana.dataLayer || [];
  ventana.dataLayer.push(argumentosGtag("event", evento, { ...parametros, send_to: ga4Id }));
}
