import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { baseFalsa, mundo } from '../ayuda/entorno.mjs';

// El camino completo: webhook → guardar → agente → borrador o envío. Sin red:
// fetch, base, LLM y CRM son dobles.

process.env.RESEND_API_KEY = 're_prueba';
process.env.EMAIL_FROM = 'Club Pata Amiga <hola@pataamiga.mx>';
process.env.EMAIL_INBOX_FROM = 'Pata Amiga <contacto@pataamiga.mx>';
delete process.env.CORREOS_PERMITIDOS;

const { procesarCorreo } = await import('../../src/lib/channels/correo-procesar.ts');
const { enviarCorreo } = await import('../../src/lib/channels/email.ts');
const { enviarBorradorDeCorreo } = await import('../../src/lib/channels/borradores.ts');
const { RESPUESTA_DE_RESPALDO } = await import('../../src/lib/llm/texto-rondas.ts');
const ruta = await import('../../src/app/api/canales/email/webhook/route.ts');

let enviados, recibidos, pedidos, respuestaDeEnvio;

function preparar({ ajustes = {}, tablas = {}, respuesta = 'Hola, Ana:\n\nClaro que sí.\n\nEquipo Pata Amiga' } = {}) {
  enviados = [];
  recibidos = {};
  pedidos = [];
  respuestaDeEnvio = null;
  Object.assign(mundo, { despues: [], eventos: [], avisos: [], errores: [], contactos: 0 });
  mundo.admin = baseFalsa(
    { site_settings: Object.entries(ajustes).map(([key, value]) => ({ key, value })), ...tablas },
    {
      unicos: {
        channel_messages: [
          (a, b) => !!b.message_id && a.message_id === b.message_id,
          (a, b) => !!b.idempotency_key && a.idempotency_key === b.idempotency_key,
          (a, b) => !!a.is_draft && !!b.is_draft && a.conversation_id === b.conversation_id,
        ],
      },
    },
  );
  mundo.provider = {
    completeWithTools: async (p) => {
      pedidos.push(p);
      return typeof respuesta === 'function' ? respuesta(p) : respuesta;
    },
  };
}

globalThis.fetch = async (url, init) => {
  const u = String(url);
  const json = (b, s = 200) => Response.json(b, { status: s });
  const m = u.match(/\/emails\/receiving\/([^?]+)/);
  if (m) return recibidos[m[1]] ? json(recibidos[m[1]]) : json({ name: 'not_found', message: 'no existe', statusCode: 404 }, 404);
  if (u.endsWith('/emails')) {
    if (respuestaDeEnvio) return json(respuestaDeEnvio, 422);
    enviados.push(JSON.parse(init.body));
    return json({ id: 'env-1' });
  }
  throw new Error(`red no permitida en pruebas: ${u}`);
};

const correo = (x = {}) => ({
  messageId: '<1@gmail.com>', inReplyTo: null, references: [], from: 'Ana López <ana@gmail.com>',
  to: ['contacto@pataamiga.mx'], subject: 'Duda', texto: 'Hola, ¿cuánto cuesta?', ...x,
});
const mensajes = () => mundo.admin.tablas.channel_messages ?? [];
const hilos = () => mundo.admin.tablas.channel_conversations ?? [];
const borradores = () => mensajes().filter((m) => m.is_draft);
const correr = async (c = correo(), enc = {}) => {
  const r = await procesarCorreo(mundo.admin, { correo: c, encabezados: enc });
  if (r.ok) await r.atender();
  return r;
};

test('por omisión: queda un borrador interno y NADA sale al cliente', async () => {
  preparar();
  await correr();
  assert.equal(enviados.length, 0);
  assert.equal(borradores().length, 1);
  const b = borradores()[0];
  assert.equal(b.internal, true);
  assert.equal(b.sender, 'ai');
  assert.equal(b.sent_at ?? null, null);
  assert.match(b.content, /Equipo Pata Amiga$/);
});

test('automatico: sale por correo desde el buzón compartido, dentro del hilo', async () => {
  preparar({ ajustes: { email_agent_mode: 'automatico' } });
  await correr();
  assert.equal(borradores().length, 0);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].from, 'Pata Amiga <contacto@pataamiga.mx>');
  assert.deepEqual(enviados[0].to, ['ana@gmail.com']);
  assert.equal(enviados[0].headers['In-Reply-To'], '<1@gmail.com>');
  assert.equal(enviados[0].subject, 'Re: Duda');
  assert.equal(enviados[0].html, undefined);
  const salida = mensajes().find((m) => m.direction === 'out');
  assert.ok(salida.message_id && salida.sent_at);
});

test('automatico y Resend rechaza: queda el error a la vista y pasa a una persona', async () => {
  preparar({ ajustes: { email_agent_mode: 'automatico' } });
  respuestaDeEnvio = { name: 'validation_error', message: 'dominio sin verificar', statusCode: 422 };
  await correr();
  const salida = mensajes().find((m) => m.direction === 'out');
  assert.match(salida.send_error, /dominio sin verificar/);
  assert.equal(salida.sent_at ?? null, null);
  assert.equal(hilos()[0].needs_attention, true);
});

test('automatico pero escribe alguien distinto al dueño del hilo: borrador', async () => {
  preparar({ ajustes: { email_agent_mode: 'automatico' } });
  await correr();
  enviados.length = 0;
  await correr(correo({ messageId: '<2@otro.com>', from: 'luis@otro.com', inReplyTo: '<1@gmail.com>' }));
  assert.equal(enviados.length, 0);
  assert.equal(borradores().length, 1);
});

test('automatico y la persona pidió no recibir correos: borrador', async () => {
  preparar({ ajustes: { email_agent_mode: 'automatico' }, tablas: { contacts: [{ id: 'contacto-1', dnd: { email: true } }] } });
  await correr();
  assert.equal(enviados.length, 0);
  assert.equal(borradores().length, 1);
});

test('correo automático: se guarda, pero ni borrador, ni LLM, ni prospecto en el CRM', async () => {
  preparar({ ajustes: { email_agent_mode: 'automatico' } });
  await correr(correo(), { 'auto-submitted': 'auto-replied' });
  assert.equal(mensajes().length, 1);
  assert.equal(pedidos.length, 0);
  assert.equal(enviados.length, 0);
  assert.equal(mundo.contactos, 0);
});

test('confirmación de reenvío de Gmail: guardada y marcada para que alguien lea el código', async () => {
  preparar();
  await correr(correo({ from: 'forwarding-noreply@google.com', subject: 'Confirmación', texto: 'Código: 123456789' }));
  assert.equal(pedidos.length, 0);
  assert.equal(hilos()[0].needs_attention, true);
  assert.match(hilos()[0].attention_reason, /reenvío/i);
  assert.match(mensajes()[0].content, /123456789/);
});

test('reintento del proveedor (mismo Message-ID): un mensaje y una sola corrida', async () => {
  preparar();
  await correr();
  const r = await correr();
  assert.deepEqual(r, { ok: false, motivo: 'duplicado' });
  assert.equal(pedidos.length, 1);
  assert.equal(mensajes().length, 2);
});

test('una persona tomó el hilo: la IA no redacta', async () => {
  preparar();
  await correr();
  hilos()[0].human_takeover = true;
  await correr(correo({ messageId: '<2@gmail.com>', inReplyTo: '<1@gmail.com>' }));
  assert.equal(pedidos.length, 1);
});

test('pide un humano: escala y no redacta; citado de un correo nuestro no escala', async () => {
  preparar();
  await correr(correo({ texto: 'Quiero hablar con un humano' }));
  assert.equal(hilos()[0].human_takeover, true);
  assert.equal(pedidos.length, 0);
  preparar();
  await correr(correo({ texto: 'Gracias\n\n> un asesor te ayuda' }));
  assert.equal(hilos()[0].human_takeover ?? false, false);
  assert.equal(borradores().length, 1);
});

test('tope diario por hilo: escala en vez de seguir contestando', async () => {
  preparar();
  await correr();
  mundo.admin.tablas.ai_usage = Array.from({ length: 5 }, () => ({
    conversation_id: hilos()[0].id, created_at: new Date().toISOString(), cost_cents: 0,
  }));
  await correr(correo({ messageId: '<2@gmail.com>', inReplyTo: '<1@gmail.com>' }));
  assert.equal(pedidos.length, 1);
  assert.equal(hilos()[0].needs_attention, true);
});

test('correo nuevo con borrador pendiente: el borrador se reemplaza y no cuenta como dicho', async () => {
  preparar();
  await correr();
  await correr(correo({ messageId: '<2@gmail.com>', inReplyTo: '<1@gmail.com>', texto: '¿Y para dos?' }));
  assert.equal(borradores().length, 1);
  assert.ok(pedidos[1].messages.every((m) => m.role === 'user'));
});

test('el modelo no contestó: no se guarda el mensaje de respaldo, pasa a una persona', async () => {
  preparar({ respuesta: RESPUESTA_DE_RESPALDO });
  await correr();
  assert.equal(borradores().length, 0);
  assert.equal(hilos()[0].needs_attention, true);
});

test('falla el LLM: no truena; queda el error y una persona avisada', async () => {
  preparar({ respuesta: () => { throw new Error('sin saldo'); } });
  await correr();
  assert.equal(mundo.errores.length, 1);
  assert.equal(hilos()[0].needs_attention, true);
});

test('regresión: displasia de cadera diagnosticada → el agente recibe que NO se reintegra', async () => {
  preparar();
  await correr(correo({
    subject: 'Labrador con displasia',
    texto: 'Mi Labrador Retriever ya tiene displasia de cadera diagnosticada. ¿Me reintegran la cirugía?',
  }));
  const { system, messages, maxTokens } = pedidos[0];
  assert.match(system, /genéticas o hereditarias/);
  assert.match(system, /preexistentes/i);
  assert.match(system, /displasia de cadera/i);
  assert.match(system, /Labrador Retriever/);
  assert.match(system, /SÍ se puede registrar/);
  assert.match(system, /CORREO/);
  assert.match(messages[0].content, /^Asunto: Labrador con displasia\n\nMi Labrador/);
  assert.ok(maxTokens > 512);
});

test('enviar borrador tal cual: sale una vez, queda a nombre de quien lo aprobó', async () => {
  preparar();
  await correr();
  const b = borradores()[0];
  const r = await enviarBorradorDeCorreo(mundo.admin, { messageId: b.id, texto: b.content, userId: 'pablo' });
  assert.deepEqual(r, { ok: true });
  assert.equal(enviados.length, 1);
  assert.equal(b.is_draft, false);
  assert.equal(b.internal, false);
  assert.equal(b.sender, 'ai');
  assert.equal(b.author_id, 'pablo');
  assert.ok(b.message_id && b.sent_at);
  const otra = await enviarBorradorDeCorreo(mundo.admin, { messageId: b.id, texto: 'x', userId: 'pablo' });
  assert.ok(otra.error);
  assert.equal(enviados.length, 1);
});

test('editar y enviar: sale el texto editado y cuenta como mensaje de la persona', async () => {
  preparar();
  await correr();
  const b = borradores()[0];
  await enviarBorradorDeCorreo(mundo.admin, { messageId: b.id, texto: 'Otra cosa', userId: 'pablo' });
  assert.equal(enviados[0].text, 'Otra cosa');
  assert.equal(b.content, 'Otra cosa');
  assert.equal(b.sender, 'admin');
});

test('borrador que Resend rechaza: vuelve a borrador para reintentarlo', async () => {
  preparar();
  await correr();
  respuestaDeEnvio = { name: 'x', message: 'rechazado', statusCode: 422 };
  const b = borradores()[0];
  const r = await enviarBorradorDeCorreo(mundo.admin, { messageId: b.id, texto: b.content, userId: 'pablo' });
  assert.match(r.error, /rechazado/);
  assert.equal(b.is_draft, true);
  assert.equal(b.internal, true);
  assert.equal(b.sent_at, null);
});

test('un borrador no se manda a quien pidió no recibir correos', async () => {
  preparar({ tablas: { contacts: [{ id: 'contacto-1', dnd: { email: true } }] } });
  await correr();
  const r = await enviarBorradorDeCorreo(mundo.admin, { messageId: borradores()[0].id, texto: 'x', userId: 'p' });
  assert.match(r.error, /no ser contactado/);
  assert.equal(enviados.length, 0);
});

test('enviarCorreo: sin EMAIL_INBOX_FROM usa EMAIL_FROM', async () => {
  preparar({ tablas: { channel_conversations: [{ id: 'h', external_user_id: 'ana@gmail.com', subject: 'S' }] } });
  const antes = process.env.EMAIL_INBOX_FROM;
  delete process.env.EMAIL_INBOX_FROM;
  await enviarCorreo(mundo.admin, { conversationId: 'h', texto: 'hola' });
  process.env.EMAIL_INBOX_FROM = antes;
  assert.equal(enviados[0].from, 'Club Pata Amiga <hola@pataamiga.mx>');
});

// ------------------------------------------------------------- la ruta ----

const SECRETO = `whsec_${Buffer.from('secreto-de-prueba').toString('base64')}`;
const URL_RUTA = 'https://pataamiga.mx/api/canales/email/webhook';
function peticion(cuerpo, { firma = true, headers = {}, url = URL_RUTA } = {}) {
  const body = JSON.stringify(cuerpo);
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac('sha256', Buffer.from(SECRETO.slice(6), 'base64')).update(`m1.${t}.${body}`).digest('base64');
  return new Request(url, {
    method: 'POST', body,
    headers: { ...(firma ? { 'svix-id': 'm1', 'svix-timestamp': String(t), 'svix-signature': `v1,${firma === true ? v1 : firma}` } : {}), ...headers },
  });
}
const EVENTO = { type: 'email.received', data: { email_id: 'correo-1' } };
const COMPLETO = {
  id: 'correo-1', from: 'Ana <ana@gmail.com>', to: ['contacto@pataamiga.mx'], subject: 'Duda',
  text: '¿Cuánto cuesta?', html: null, headers: {}, message_id: '<r1@gmail.com>', attachments: [],
};

test('ruta: email.received firmado → pide el correo completo, lo guarda y deja el borrador para después', async () => {
  preparar();
  process.env.RESEND_WEBHOOK_SECRET = SECRETO;
  recibidos['correo-1'] = COMPLETO;
  const r = await ruta.POST(peticion(EVENTO));
  assert.equal(r.status, 200);
  assert.equal(mensajes()[0].content, '¿Cuánto cuesta?');
  assert.equal(borradores().length, 0);
  for (const f of mundo.despues) await f();
  assert.equal(borradores().length, 1);
});

test('ruta: firma inválida o sin secreto → 401 y no guarda nada', async () => {
  preparar();
  process.env.RESEND_WEBHOOK_SECRET = SECRETO;
  recibidos['correo-1'] = COMPLETO;
  assert.equal((await ruta.POST(peticion(EVENTO, { firma: 'AAAA' }))).status, 401);
  delete process.env.RESEND_WEBHOOK_SECRET;
  assert.equal((await ruta.POST(peticion(EVENTO))).status, 401);
  assert.equal((await ruta.POST(peticion(EVENTO, { url: 'http://localhost:3000/api/canales/email/webhook' }))).status, 401);
  assert.equal(mensajes().length, 0);
});

test('ruta: otros eventos de Resend se ignoran con 200; si no se puede leer el correo, 500 para que reintente', async () => {
  preparar();
  process.env.RESEND_WEBHOOK_SECRET = SECRETO;
  assert.equal((await ruta.POST(peticion({ type: 'email.delivered', data: {} }))).status, 200);
  assert.equal((await ruta.POST(peticion(EVENTO))).status, 500);
  assert.equal(mensajes().length, 0);
});

test('ruta: el camino genérico sigue: secreto propio, y sin secreto solo local', async () => {
  preparar();
  delete process.env.EMAIL_WEBHOOK_SECRET;
  const carga = { from: 'ana@gmail.com', text: 'Hola', headers: { 'Message-ID': '<g1@x>' } };
  assert.equal((await ruta.POST(peticion(carga, { firma: false }))).status, 401);
  assert.equal((await ruta.POST(peticion(carga, { firma: false, url: 'http://localhost:3000/x' }))).status, 200);
  process.env.EMAIL_WEBHOOK_SECRET = 'abc';
  const otra = { ...carga, headers: { 'Message-ID': '<g2@x>' } };
  assert.equal((await ruta.POST(peticion(otra, { firma: false, headers: { 'x-webhook-secret': 'mal' } }))).status, 401);
  assert.equal((await ruta.POST(peticion(otra, { firma: false, headers: { 'x-webhook-secret': 'abc' } }))).status, 200);
  delete process.env.EMAIL_WEBHOOK_SECRET;
});
