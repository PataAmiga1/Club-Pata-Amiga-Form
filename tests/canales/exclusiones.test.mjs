import test from 'node:test';
import assert from 'node:assert/strict';
import '../ayuda/entorno.mjs';

const { buildSalesSystemPrompt } = await import('../../src/lib/llm/sales-prompt.ts');
const { CONDICIONES_ANEXO_1, razasMencionadas, renglonesDeExclusiones } = await import('../../src/lib/llm/exclusiones.ts');
const { LEGAL_TEXTS } = await import('../../src/data/legal-texts.ts');
const { petWaitingPeriodDays } = await import('../../src/lib/waiting-period.ts');
const { revisarTerminologia } = await import('../../src/lib/content/terminologia.ts');

const base = { contactName: 'Ana', registroAbierto: true };
const plano = (s) => s.replace(/\s+/g, ' ').toLowerCase();

test('todos los canales conocen las exclusiones 4.2.2 y 4.2.3', () => {
  for (const canal of [undefined, 'whatsapp', 'email']) {
    const p = buildSalesSystemPrompt({ ...base, canal });
    assert.match(p, /4\.2\.2/);
    assert.match(p, /4\.2\.3/);
    assert.match(p, /displasia de cadera/);
    assert.match(p, /SÍ se puede registrar/);
    assert.match(p, /necesita_atencion/);
  }
});

test('las condiciones que nombramos están en el Anexo 1 del reglamento', () => {
  const reglamento = LEGAL_TEXTS['reglamento-de-reintegros'];
  const anexo = plano(reglamento.slice(reglamento.indexOf('## ANEXO1')));
  for (const c of CONDICIONES_ANEXO_1) assert.ok(anexo.includes(c.toLowerCase()), c);
});

test('raza mencionada → sus condiciones; sin raza no se inventa', () => {
  assert.deepEqual(razasMencionadas('tengo un golden y una chihuahua'), ['Chihuahua', 'Golden Retriever']);
  assert.deepEqual(razasMencionadas('mi pastor aleman cojea'), ['Pastor Alemán']);
  assert.deepEqual(razasMencionadas('mi perro es mestizo, soy un antiguo miembro'), []);
  assert.match(renglonesDeExclusiones('un golden').join('\n'), /Golden Retriever/);
});

test('correo: saludo, firma, sin emojis; el chat conserva su brevedad', () => {
  const correo = buildSalesSystemPrompt({ ...base, canal: 'email' });
  assert.match(correo, /Equipo Pata Amiga/);
  assert.match(correo, /sin emojis/i);
  assert.doesNotMatch(correo, /MUY breve/);
  assert.doesNotMatch(correo, /este mismo chat/);
  assert.match(buildSalesSystemPrompt({ ...base, canal: 'whatsapp' }), /MUY breve/);
});

test('los días de espera salen de waiting-period.ts', () => {
  const p = buildSalesSystemPrompt(base);
  assert.ok(p.includes(`estándar ${petWaitingPeriodDays({ isAdopted: false, breed: null })} días`));
  assert.ok(p.includes(`código de embajador ${petWaitingPeriodDays({ isAdopted: false, breed: null, hasReferralCode: true })}`));
});

test('el texto nuevo pasa la terminología vinculante', () => {
  const t = renglonesDeExclusiones('un golden').join('\n');
  assert.deepEqual(revisarTerminologia(t), []);
  assert.doesNotMatch(t, /reembolso|cubr|ficha|mascota/i);
});
