// Pata Navidad 2026: ventana de fechas, cuenta regresiva, cuentas y enlace al registro.
// Correr: node --test tests/campanas/   (pasa igual con TZ=UTC y TZ=America/Mexico_City)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAVIDAD,
  PROMOS_DE_CAMPANA_SOLO_PRIMER_PELUDO,
  CIFRAS_DE_PAUTA_NAVIDAD,
  cuadraConLaPautaNavidad,
  cuentasNavidad,
  enlaceNavidad,
  estadoNavidad,
  tiempoParaElCierreNavidad,
} from '../../src/lib/campanas/navidad.ts';
import { promoDeLaUrl } from '../../src/lib/campanas/buen-fin.ts';

test('la campaña: código, días y descuento', () => {
  assert.equal(NAVIDAD.codigo, 'PATANAVIDAD');
  assert.equal(NAVIDAD.inicio, '2026-12-09');
  assert.equal(NAVIDAD.fin, '2026-12-25');
  assert.equal(NAVIDAD.descuentoPesos, 599);
  assert.equal(NAVIDAD.ruta, '/navidad');
});

test('estado ANTES del arranque (9-dic 00:00 de México = 06:00 UTC)', () => {
  assert.equal(estadoNavidad(new Date('2026-12-08T18:00:00Z')), 'antes');
  // 8-dic 23:59 en México: en UTC ya es 9-dic, pero aquí todavía no arranca.
  assert.equal(estadoNavidad(new Date('2026-12-09T05:59:00Z')), 'antes');
  assert.equal(estadoNavidad(new Date('2026-12-09T06:00:00Z')), 'activa');
});

test('estado JUSTO EN el cierre: 25-dic 23:59:59 de México sigue activa', () => {
  assert.equal(estadoNavidad(new Date('2026-12-15T18:00:00Z')), 'activa');
  // 25-dic 23:59:59 en México = 26-dic 05:59:59 UTC: en UTC ya sería 26.
  assert.equal(estadoNavidad(new Date('2026-12-26T05:59:59Z')), 'activa');
});

test('estado DESPUÉS del cierre: 26-dic 00:00 de México ya terminó', () => {
  assert.equal(estadoNavidad(new Date('2026-12-26T06:00:00Z')), 'terminada');
  assert.equal(estadoNavidad(new Date('2027-01-05T18:00:00Z')), 'terminada');
});

test('cuenta regresiva al 25-dic 23:59:59 de México', () => {
  // 25-dic 23:00 en México = 26-dic 05:00 UTC → falta 1 hora.
  assert.deepEqual(tiempoParaElCierreNavidad(Date.parse('2026-12-26T05:00:00Z')), {
    dias: 0,
    horas: 1,
    minutos: 0,
  });
  // A un segundo del cierre se ve «1 min», nunca «0».
  assert.deepEqual(tiempoParaElCierreNavidad(Date.parse('2026-12-26T05:59:59Z')), {
    dias: 0,
    horas: 0,
    minutos: 1,
  });
  // 9-dic 00:00 en México → 16 días 23:59:59.999 redondeado hacia arriba = 17 días.
  assert.deepEqual(tiempoParaElCierreNavidad(Date.parse('2026-12-09T06:00:00Z')), {
    dias: 17,
    horas: 0,
    minutos: 0,
  });
  // En el cierre y después: ya no hay cuenta.
  assert.equal(tiempoParaElCierreNavidad(Date.parse('2026-12-26T06:00:00Z')), null);
  assert.equal(tiempoParaElCierreNavidad(Date.parse('2026-12-31T12:00:00Z')), null);
});

test('los textos de fecha dicen el día de la semana correcto (en México)', () => {
  const dia = (iso) =>
    new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long' }).format(
      new Date(`${iso}T12:00:00-06:00`),
    );
  assert.ok(NAVIDAD.inicioEnTexto.startsWith(dia(NAVIDAD.inicio)), NAVIDAD.inicioEnTexto);
  assert.ok(NAVIDAD.cierreEnTexto.startsWith(dia(NAVIDAD.fin)), NAVIDAD.cierreEnTexto);
  assert.match(NAVIDAD.cierreEnTexto, /25 de diciembre a las 23:59 h/);
});

test('las cuentas con los precios publicados ($599 y $6,612) dan la pauta del manual', () => {
  const c = cuentasNavidad({ mensualPesos: 599, anualPesos: 6612 });
  assert.equal(c.primerMes, 0);
  assert.equal(c.mensual, 599);
  assert.equal(c.anualNavidad, 6013);
  assert.equal(c.anualRegular, 6612);
  assert.equal(c.ahorroAnual, 599);
  assert.equal(cuadraConLaPautaNavidad(c), true);
  assert.equal(CIFRAS_DE_PAUTA_NAVIDAD.anualNavidadPesos, 6013);
  // Si el precio real cambia, la página lo sabe.
  assert.equal(cuadraConLaPautaNavidad(cuentasNavidad({ mensualPesos: 649, anualPesos: 7188 })), false);
});

test('el enlace abre el plan en mes a mes, con PATANAVIDAD, la pauta intacta y sin `codigo`', () => {
  assert.equal(enlaceNavidad(), '/registro?modalidad=mensual&promo=PATANAVIDAD');
  const url = enlaceNavidad({
    utm_source: 'facebook',
    utm_campaign: 'patanavidad2026',
    fbclid: 'AbC',
    codigo: 'PATAMIGA-X',
    vista: 'activa',
  });
  const [ruta, busqueda] = url.split('?');
  assert.equal(ruta, '/registro');
  const q = new URLSearchParams(busqueda);
  assert.equal(q.get('promo'), 'PATANAVIDAD');
  assert.equal(q.get('utm_source'), 'facebook');
  assert.equal(q.get('fbclid'), 'AbC');
  assert.equal(q.has('codigo'), false);
  assert.equal(q.has('vista'), false);
  assert.equal(q.get('modalidad'), 'mensual');
});

test('el registro reconoce PATANAVIDAD del enlace (lo guarda y el plan lo aplica)', () => {
  const ahora = Date.parse('2026-12-10T18:00:00Z');
  const g = promoDeLaUrl(enlaceNavidad().split('?')[1], ahora);
  assert.deepEqual(g, { promo: 'PATANAVIDAD', modalidad: 'mensual', ts: ahora });
});

test('PATANAVIDAD es solo para el primer peludo: quien ya es miembro y agrega otro no la usa', () => {
  assert.ok(PROMOS_DE_CAMPANA_SOLO_PRIMER_PELUDO.includes('PATANAVIDAD'));
  // El Buen Fin sigue en la lista: no se pierde su candado al sumar la Navidad.
  assert.ok(PROMOS_DE_CAMPANA_SOLO_PRIMER_PELUDO.includes('BUENFIN'));
});
