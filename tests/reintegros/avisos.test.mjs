// Avisos de reintegro al equipo (R-0004, 30-nov-2026): el aviso se espera antes
// de cambiar de página, una falla de envío queda registrada y el $159 vencido
// vuelve a avisar.
// Correr: npm run test:reintegros
import test from 'node:test';
import assert from 'node:assert/strict';
import { avisarYSalir, entregarAviso } from '../../src/lib/avisos-confiables.ts';
import { vencidasDe72Horas } from '../../src/lib/plazos-72h.ts';

// --- El formulario espera el aviso antes de salir ---

test('no cambia de página hasta que el aviso termina', async () => {
  const pasos = [];
  await avisarYSalir(
    async () => {
      await new Promise((r) => setTimeout(r, 20));
      pasos.push('aviso');
    },
    () => pasos.push('salir'),
  );
  assert.deepEqual(pasos, ['aviso', 'salir']);
});

test('si el aviso falla, el miembro sale igual: su solicitud ya se guardó', async () => {
  let salidas = 0;
  await avisarYSalir(
    async () => {
      throw new Error('sin red');
    },
    () => salidas++,
  );
  assert.equal(salidas, 1);
});

test('si el aviso se cuelga, el miembro sale una sola vez al cumplirse el límite', async () => {
  let salidas = 0;
  await avisarYSalir(
    () => new Promise(() => {}),
    () => salidas++,
    20,
  );
  assert.equal(salidas, 1);
});

// --- Una falla de envío queda registrada ---

function registro() {
  const fallas = [];
  return { fallas, registrar: async (motivo) => void fallas.push(motivo) };
}

test('un envío aceptado no registra falla', async () => {
  const { fallas, registrar } = registro();
  const ok = await entregarAviso(async () => ['a@x.mx'], async () => ({ error: null }), registrar);
  assert.equal(ok, true);
  assert.deepEqual(fallas, []);
});

test('el error que Resend DEVUELVE (no lanza) se registra', async () => {
  const { fallas, registrar } = registro();
  const ok = await entregarAviso(
    async () => ['a@x.mx'],
    async () =>({ error: { message: 'Too many requests' } }),
    registrar,
  );
  assert.equal(ok, false);
  assert.deepEqual(fallas, ['Too many requests']);
});

test('el error que se lanza se registra y no truena', async () => {
  const { fallas, registrar } = registro();
  const ok = await entregarAviso(
    async () => ['a@x.mx'],
    async () =>{
      throw new Error('RESEND_API_KEY is not set');
    },
    registrar,
  );
  assert.equal(ok, false);
  assert.deepEqual(fallas, ['RESEND_API_KEY is not set']);
});

test('sin destinatarios el aviso está apagado a propósito: ni envía ni registra falla', async () => {
  const { fallas, registrar } = registro();
  let envios = 0;
  const ok = await entregarAviso(
    async () => [],
    async () => {
      envios++;
      return { error: null };
    },
    registrar,
  );
  assert.equal(ok, false);
  assert.equal(envios, 0);
  assert.deepEqual(fallas, []);
});

test('no poder leer los destinatarios no es «apagado»: se registra', async () => {
  const { fallas, registrar } = registro();
  const ok = await entregarAviso(
    async () => {
      throw new Error('base caída');
    },
    async () => ({ error: null }),
    registrar,
  );
  assert.equal(ok, false);
  assert.deepEqual(fallas, ['base caída']);
});

test('se envía a todos los destinatarios configurados', async () => {
  let recibidos;
  await entregarAviso(
    async () => ['a@x.mx', 'b@x.mx'],
    async (to) => {
      recibidos = to;
      return { error: null };
    },
    async () => {},
  );
  assert.deepEqual(recibidos, ['a@x.mx', 'b@x.mx']);
});

test('si tampoco se puede registrar la falla, no truena', async () => {
  const ok = await entregarAviso(
    async () => ['a@x.mx'],
    async () => ({ error: { message: 'x' } }),
    async () => {
      throw new Error('base caída');
    },
  );
  assert.equal(ok, false);
});

// --- El $159 que pasó de 72 horas ---

const R0004 = {
  folio: 'R-0004',
  status: 'pending',
  created_at: '2026-11-23T20:28:57.618Z',
  due_business_date: null,
};

test('R-0004: a las 72 horas exactas aún no vence, un segundo después sí', () => {
  assert.deepEqual(vencidasDe72Horas([R0004], new Date('2026-11-26T20:28:57.618Z')), []);
  assert.deepEqual(vencidasDe72Horas([R0004], new Date('2026-11-26T20:28:58.618Z')), [R0004]);
});

test('«en revisión» sigue sin resolución: también vence', () => {
  const fila = { ...R0004, status: 'in_review' };
  assert.deepEqual(vencidasDe72Horas([fila], new Date('2026-11-30T16:00:00Z')), [fila]);
});

test('una solicitud ya resuelta no avisa', () => {
  const filas = ['approved', 'partial', 'rejected', 'paid'].map((status) => ({ ...R0004, status }));
  assert.deepEqual(vencidasDe72Horas(filas, new Date('2026-11-30T16:00:00Z')), []);
});

test('el $599 queda fuera: se rige por sus 5 días hábiles', () => {
  const fila = { ...R0004, due_business_date: '2026-11-30' };
  assert.deepEqual(vencidasDe72Horas([fila], new Date('2026-12-10T16:00:00Z')), []);
});
