// GA4: lo que se empuja a `dataLayer` tiene que ser un objeto `arguments`,
// igual que el `gtag()` oficial (`function gtag(){dataLayer.push(arguments);}`).
// gtag.js IGNORA los arreglos comunes: así se perdieron todos los eventos propios
// (begin_checkout, purchase, sign_up…) del 3 al 30 de noviembre de 2026.
// Correr: node --test tests/medicion/
import test from 'node:test';
import assert from 'node:assert/strict';
import { encolarEventoGA4 } from '../../src/lib/medicion/cola-gtag.ts';

const esArguments = (x) => Object.prototype.toString.call(x) === '[object Arguments]';

test('empuja un objeto Arguments (no un arreglo) con evento y parámetros', () => {
  const ventana = {};
  const params = { value: 599, currency: 'MXN' };
  encolarEventoGA4(ventana, 'G-TEST1234', 'begin_checkout', params);

  assert.equal(ventana.dataLayer.length, 1);
  const entrada = ventana.dataLayer[0];
  assert.ok(esArguments(entrada), `se esperaba [object Arguments], llegó ${Object.prototype.toString.call(entrada)}`);
  assert.equal(Array.isArray(entrada), false);
  assert.equal(entrada.length, 3);
  assert.equal(entrada[0], 'event');
  assert.equal(entrada[1], 'begin_checkout');
  assert.deepEqual(entrada[2], { ...params, send_to: 'G-TEST1234' });
});

// Probado con gtag.js real (1-dic-2026): un evento encolado ANTES de
// gtag('config') sin `send_to` se descarta; con `send_to` sí se envía. La
// bienvenida y /buenfin disparan al montar, antes del script de init.
test('lleva send_to con el id de GA4 para no perderse si llega antes del config', () => {
  const ventana = {};
  const params = { promotion_name: 'buenfin' };
  encolarEventoGA4(ventana, 'G-TEST1234', 'view_promotion', params);
  assert.equal(ventana.dataLayer[0][2].send_to, 'G-TEST1234');
  assert.equal(ventana.dataLayer[0][2].promotion_name, 'buenfin');
  assert.equal(params.send_to, undefined, 'no muta el objeto de quien llama');
});

test('crea la cola si gtag.js todavía no cargó y respeta la que ya existe', () => {
  const previo = { previo: true };
  const ventana = { dataLayer: [previo] };
  encolarEventoGA4(ventana, 'G-TEST1234', 'purchase', { transaction_id: 'cs_1' });
  assert.equal(ventana.dataLayer.length, 2);
  assert.equal(ventana.dataLayer[0], previo);
  assert.ok(esArguments(ventana.dataLayer[1]));
  assert.equal(ventana.dataLayer[1][1], 'purchase');

  const vacia = {};
  encolarEventoGA4(vacia, 'G-TEST1234', 'sign_up', { method: 'email' });
  assert.ok(Array.isArray(vacia.dataLayer));
  assert.ok(esArguments(vacia.dataLayer[0]));
});

test('no llama a window.gtag: funciona aunque gtag no exista todavía', () => {
  let llamadas = 0;
  const ventana = { gtag: () => llamadas++ };
  encolarEventoGA4(ventana, 'G-TEST1234', 'sign_up', {});
  assert.equal(llamadas, 0);
  assert.equal(ventana.dataLayer.length, 1);
});

test('sin id de GA4 no se empuja nada (ni se crea dataLayer)', () => {
  const ventana = {};
  encolarEventoGA4(ventana, '', 'purchase', { value: 1 });
  assert.equal(ventana.dataLayer, undefined);
});
