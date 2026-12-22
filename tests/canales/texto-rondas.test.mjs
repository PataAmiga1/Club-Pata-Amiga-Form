import test from 'node:test';
import assert from 'node:assert/strict';
import { unirTextoDeRondas } from '../../src/lib/llm/texto-rondas.ts';

// El agente de ventas contesta y, EN EL MISMO TURNO, llama a su herramienta de
// clasificación. La respuesta escrita en esa ronda es la que el contacto debe
// recibir; la ronda siguiente solo trae el cierre («¿Tienes alguna otra duda?»).
// Antes solo se enviaba el cierre (Facebook, 20-dic-2026: pidieron «montos y
// registro» y recibieron «¿Tienes alguna otra duda? 🐾»).

const FALLBACK = 'Perdona, tuve un problema para responder.';

test('1. la respuesta escrita junto a la herramienta no se pierde', () => {
  const respuesta = 'El monto es $599 al mes. Te registras en pataamiga.mx.';
  const cierre = '¿Tienes alguna otra duda? 🐾';
  assert.equal(unirTextoDeRondas([respuesta, cierre], FALLBACK), `${respuesta}\n\n${cierre}`);
});

test('2. una sola ronda sin herramienta queda igual', () => {
  assert.equal(unirTextoDeRondas(['Hola, con gusto.'], FALLBACK), 'Hola, con gusto.');
});

test('3. la ronda de la herramienta sin texto no deja huecos', () => {
  assert.equal(unirTextoDeRondas(['', '  ', 'Listo, te cuento.'], FALLBACK), 'Listo, te cuento.');
});

test('4. si el modelo repite el mismo texto en dos rondas, se envía una vez', () => {
  assert.equal(unirTextoDeRondas(['Con gusto.', 'Con gusto.'], FALLBACK), 'Con gusto.');
});

test('5. sin texto en ninguna ronda sale el mensaje de respaldo', () => {
  assert.equal(unirTextoDeRondas(['', ''], FALLBACK), FALLBACK);
  assert.equal(unirTextoDeRondas([], FALLBACK), FALLBACK);
});
