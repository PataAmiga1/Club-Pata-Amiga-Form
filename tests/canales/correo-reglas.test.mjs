import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRMA_CORREO,
  limpiarRespuestaDeCorreo,
  llegoAlTopeDiario,
  MAX_RESPUESTAS_CORREO_DIA,
  modoDeCorreo,
  motivoParaNoResponder,
  remitenteDeBandeja,
  textoSinCita,
} from '../../src/lib/channels/correo-reglas.ts';

const propias = ['Pata Amiga <contacto@pataamiga.mx>', 'Club Pata Amiga <onboarding@resend.dev>'];
const motivo = (x) =>
  motivoParaNoResponder({ from: 'Ana López <ana@gmail.com>', subject: 'Duda', encabezados: {}, propias, ...x });

test('un correo normal de una persona sí se contesta', () => {
  assert.equal(motivo({}), null);
  assert.equal(motivo({ encabezados: { 'Auto-Submitted': 'no', Precedence: 'normal' } }), null);
});

test('respuestas automáticas: Auto-Submitted distinto de «no», sin importar mayúsculas', () => {
  assert.equal(motivo({ encabezados: { 'auto-submitted': 'auto-replied' } }), 'respuesta_automatica');
  assert.equal(motivo({ encabezados: { 'AUTO-SUBMITTED': 'auto-generated; x=1' } }), 'respuesta_automatica');
  assert.equal(motivo({ encabezados: { 'X-Autoreply': 'yes' } }), 'respuesta_automatica');
});

test('correo masivo: Precedence bulk/list/junk o List-Unsubscribe', () => {
  for (const p of ['bulk', 'list', 'junk', 'Bulk'])
    assert.equal(motivo({ encabezados: { Precedence: p } }), 'correo_masivo');
  assert.equal(motivo({ encabezados: { 'List-Unsubscribe': '<mailto:x@y.z>' } }), 'correo_masivo');
});

test('remitentes que no leen respuestas', () => {
  for (const d of ['no-reply@x.com', 'noreply@x.com', 'NoReply+1@x.com', 'mailer-daemon@googlemail.com',
    'postmaster@x.com', 'notifications@github.com', 'notification@x.com', 'donotreply@x.com', 'calendar-noreply@x.com'])
    assert.equal(motivo({ from: d }), 'remitente_automatico', d);
});

test('una persona cuyo correo solo se parece no se filtra', () => {
  for (const d of ['noreplyana@gmail.com', 'postmasterluis@x.com', 'reply@x.com', 'ana@noreply-fans.com'])
    assert.equal(motivo({ from: d }), null, d);
});

test('nuestras propias direcciones: buzón, EMAIL_FROM y todo @pataamiga.mx', () => {
  for (const d of ['contacto@pataamiga.mx', 'Lucero <LUCERO@PataAmiga.mx>', 'x@send.pataamiga.mx', 'onboarding@resend.dev'])
    assert.equal(motivo({ from: d }), 'direccion_propia', d);
  assert.equal(motivo({ from: 'ana@nopataamiga.mx' }), null);
});

test('la confirmación de reenvío de Gmail se distingue: una persona debe leer el código', () => {
  assert.equal(
    motivo({
      from: 'Equipo de Gmail <forwarding-noreply@google.com>',
      subject: '(#123456789) Confirmación de reenvío de Gmail: recibir correo de contacto@pataamiga.mx',
    }),
    'confirmacion_reenvio',
  );
});

test('From de la bandeja: EMAIL_INBOX_FROM y, si falta o está vacía, el de siempre', () => {
  assert.equal(remitenteDeBandeja('Pata Amiga <contacto@pataamiga.mx>', 'Club <hola@x.mx>'), 'Pata Amiga <contacto@pataamiga.mx>');
  assert.equal(remitenteDeBandeja(undefined, 'Club <hola@x.mx>'), 'Club <hola@x.mx>');
  assert.equal(remitenteDeBandeja('  ', 'Club <hola@x.mx>'), 'Club <hola@x.mx>');
});

test('modo: borrador salvo que diga exactamente automatico', () => {
  for (const v of [undefined, null, '', 'borrador', 'auto', '1']) assert.equal(modoDeCorreo(v), 'borrador');
  assert.equal(modoDeCorreo(' Automatico '), 'automatico');
});

test('tope de respuestas por hilo al día', () => {
  assert.equal(llegoAlTopeDiario(MAX_RESPUESTAS_CORREO_DIA - 1), false);
  assert.equal(llegoAlTopeDiario(MAX_RESPUESTAS_CORREO_DIA), true);
});

test('quita la cita del correo anterior (Gmail en español e inglés, Outlook)', () => {
  assert.equal(textoSinCita('Gracias, sí me interesa.\n\nEl mar, 30 dic 2026 a las 10:15, Pata Amiga (<contacto@pataamiga.mx>)\nescribió:\n\n> Un asesor te ayuda'), 'Gracias, sí me interesa.');
  assert.equal(textoSinCita('Ok\n\nOn Tue, Dec 30, 2026 at 10:15 AM Pata Amiga <c@p.mx> wrote:\n> hola'), 'Ok');
  assert.equal(textoSinCita('Va\n\nDe: Pata Amiga\nEnviado: martes\nPara: Ana\n\nhola'), 'Va');
});

test('sin cita queda igual, y un correo que es pura cita no se queda vacío', () => {
  assert.equal(textoSinCita('El perro tiene 3 años.\nMi vet escribió: displasia'), 'El perro tiene 3 años.\nMi vet escribió: displasia');
  assert.equal(textoSinCita('> hola'), '> hola');
});

test('la respuesta sale en texto plano, sin emojis y con una sola firma', () => {
  const r = limpiarRespuestaDeCorreo('Hola, Ana 🐾:\n\n## Precio\n**$599** al mes\n* uno\n[Registro](https://pataamiga.mx/registro)');
  assert.equal(r, `Hola, Ana:\n\nPrecio\n$599 al mes\n- uno\nRegistro: https://pataamiga.mx/registro\n\n${FIRMA_CORREO}`);
  assert.equal(
    limpiarRespuestaDeCorreo('Hola:\n\nTodo bien.\n\nEquipo Pata Amiga\n\n¿Alguna otra duda?'),
    'Hola:\n\nTodo bien.\n\nEquipo Pata Amiga',
  );
});
