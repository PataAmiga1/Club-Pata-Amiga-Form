import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import '../ayuda/entorno.mjs';

const { correoDeResend, htmlATexto, leerCargaGenerica, verificarFirmaResend } = await import(
  '../../src/lib/channels/correo-entrada.ts'
);

const SECRETO = `whsec_${Buffer.from('secreto-de-prueba-de-32-bytes!!!').toString('base64')}`;
export const firmar = (cuerpo, { id = 'msg_1', t = Math.floor(Date.now() / 1000), secreto = SECRETO } = {}) => {
  const llave = Buffer.from(secreto.slice(6), 'base64');
  const v1 = createHmac('sha256', llave).update(`${id}.${t}.${cuerpo}`).digest('base64');
  return new Headers({ 'svix-id': id, 'svix-timestamp': String(t), 'svix-signature': `v1,${v1}` });
};

// Forma documentada: GET /emails/receiving/{id}
const RECIBIDO = {
  object: 'email',
  id: 'correo-1',
  from: 'Ana López <ana@gmail.com>',
  to: ['contacto@pataamiga.mx'],
  subject: 'Re: Mi lomito',
  text: 'Hola, escribo de <parte> de Max',
  html: '<p>Hola</p>',
  message_id: '<abc@mail.gmail.com>',
  headers: { 'in-reply-to': '<uno@pataamiga.mx>', references: '<cero@x> <uno@pataamiga.mx>', 'auto-submitted': 'no' },
  attachments: [
    { filename: 'receta.pdf', content_type: 'application/pdf', content_disposition: 'attachment' },
    { filename: 'logo.png', content_type: 'image/png', content_disposition: 'inline' },
  ],
};

test('Resend → correo de la bandeja, con hilo, encabezados y adjuntos nombrados', () => {
  const { correo, encabezados } = correoDeResend(RECIBIDO);
  assert.equal(correo.messageId, '<abc@mail.gmail.com>');
  assert.equal(correo.inReplyTo, '<uno@pataamiga.mx>');
  assert.deepEqual(correo.references, ['<cero@x>', '<uno@pataamiga.mx>']);
  assert.equal(correo.from, 'Ana López <ana@gmail.com>');
  assert.equal(correo.texto, 'Hola, escribo de <parte> de Max\n\n[Documento: receta.pdf]');
  assert.equal(encabezados['auto-submitted'], 'no');
});

test('Resend: sin texto usa el HTML legible; sin nada, un aviso y nunca vacío', () => {
  assert.equal(correoDeResend({ ...RECIBIDO, text: null, attachments: [], html: '<style>p{}</style><p>Hola</p><p>Adi&oacute;s &amp; suerte</p>' }).correo.texto, 'Hola\nAdiós & suerte');
  assert.equal(correoDeResend({ ...RECIBIDO, text: '', html: null, attachments: [] }).correo.texto, '(correo sin texto)');
});

test('Resend: encabezados en cualquier capitalización o ausentes', () => {
  const r = correoDeResend({ ...RECIBIDO, headers: { 'In-Reply-To': ' <z@z> ' } });
  assert.equal(r.correo.inReplyTo, '<z@z>');
  const sin = correoDeResend({ ...RECIBIDO, headers: null });
  assert.equal(sin.correo.inReplyTo, null);
  assert.deepEqual(sin.correo.references, []);
});

test('firma svix válida → devuelve el evento', () => {
  const cuerpo = JSON.stringify({ type: 'email.received', data: { email_id: 'correo-1' } });
  assert.equal(verificarFirmaResend(cuerpo, firmar(cuerpo), SECRETO).data.email_id, 'correo-1');
});

test('firma rechazada: cuerpo alterado, otro secreto, vieja, incompleta o sin secreto', () => {
  const cuerpo = '{"type":"email.received"}';
  assert.equal(verificarFirmaResend(cuerpo + ' ', firmar(cuerpo), SECRETO), null);
  const otro = `whsec_${Buffer.from('otro').toString('base64')}`;
  assert.equal(verificarFirmaResend(cuerpo, firmar(cuerpo, { secreto: otro }), SECRETO), null);
  assert.equal(verificarFirmaResend(cuerpo, firmar(cuerpo, { t: 1_700_000_000 }), SECRETO), null);
  assert.equal(verificarFirmaResend(cuerpo, new Headers({ 'svix-id': 'x' }), SECRETO), null);
  assert.equal(verificarFirmaResend(cuerpo, firmar(cuerpo), undefined), null);
});

test('la forma genérica sigue funcionando', () => {
  const r = leerCargaGenerica({ from: 'Ana <ana@x.com>', to: 'b@x.com', subject: 'S', text: 'Hola', headers: { 'Message-ID': '<1@x>', References: '<0@x>' } });
  assert.equal(r.correo.messageId, '<1@x>');
  assert.deepEqual(r.correo.references, ['<0@x>']);
  assert.equal(r.correo.texto, 'Hola');
  assert.equal(leerCargaGenerica({ data: { from: 'a@x.com', html: '<b>Hola</b>' } }).correo.texto, 'Hola');
  assert.equal(leerCargaGenerica({ text: 'sin remitente' }), null);
});

test('htmlATexto separa párrafos y saltos', () => {
  assert.equal(htmlATexto('<div>uno</div><div>dos<br>tres</div>'), 'uno\ndos\ntres');
});
