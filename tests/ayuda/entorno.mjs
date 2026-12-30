/**
 * Entorno para probar módulos de la app con `node --test`, sin red ni base:
 *  - resuelve el alias `@/` a `src/`;
 *  - cambia por dobles lo que saldría a la red (Supabase, CRM, LLM, next/server).
 *
 * Se importa PRIMERO y los módulos de la app se cargan con `await import()`.
 */
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');

/** Lo que las pruebas leen y ajustan. */
export const mundo = { admin: null, provider: null, despues: [], eventos: [], avisos: [], errores: [], contactos: 0 };
globalThis.__mundo = mundo;

const DOBLES = {
  '@/lib/supabase/admin': 'export const createAdminClient = () => globalThis.__mundo.admin;',
  '@/lib/llm': 'export const getLLMProvider = () => globalThis.__mundo.provider;',
  '@/lib/alerts': `
    export const notifyTeam = async (...a) => { globalThis.__mundo.avisos.push(a); return true; };
    export const reportError = async (...a) => { globalThis.__mundo.errores.push(a); };`,
  '@/lib/crm/contacts': `
    export const resolveContact = async () => { globalThis.__mundo.contactos++; return { contactId: 'contacto-1' }; };`,
  '@/lib/crm/events': 'export const emitEvent = async (_a, e) => { globalThis.__mundo.eventos.push(e); };',
  '@/lib/crm/opportunities': 'export const ensureOpportunity = async () => {};',
  'next/server': `
    export const NextResponse = { json: (b, i) => Response.json(b, i) };
    export const after = (fn) => { globalThis.__mundo.despues.push(fn); };`,
};

registerHooks({
  resolve(spec, ctx, next) {
    if (DOBLES[spec])
      return { url: `data:text/javascript,${encodeURIComponent(DOBLES[spec])}`, shortCircuit: true };
    const base = spec.startsWith('@/')
      ? path.join(SRC, spec.slice(2))
      : spec.startsWith('.') && ctx.parentURL?.startsWith('file:') && !path.extname(spec)
        ? path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec)
        : null;
    if (base)
      for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')])
        if (path.extname(c) && existsSync(c)) return { url: pathToFileURL(c).href, shortCircuit: true };
    return next(spec, ctx);
  },
});

/** Base en memoria con lo que usan estos módulos de la API de Supabase. */
export function baseFalsa(tablas = {}, { unicos = {} } = {}) {
  let n = 0;
  const filas = (t) => (tablas[t] ??= []);
  const desde = (tabla) => {
    const filtros = [];
    let op = 'select', datos = null, orden = null, limite = null, contar = false;
    const ejecutar = () => {
      const pasa = (f) => filtros.every((x) => x(f));
      if (op === 'insert') {
        const nuevas = [].concat(datos).map((d) => ({
          id: `${tabla}-${++n}`, created_at: new Date(Date.now() + n).toISOString(), ...d,
        }));
        for (const f of nuevas)
          for (const choca of unicos[tabla] ?? [])
            if (filas(tabla).some((v) => choca(v, f)))
              return { data: null, error: { code: '23505', message: 'duplicado' } };
        filas(tabla).push(...nuevas);
        return { data: nuevas, error: null };
      }
      if (op === 'update') {
        const tocadas = filas(tabla).filter(pasa);
        tocadas.forEach((f) => Object.assign(f, datos));
        return { data: tocadas, error: null };
      }
      if (op === 'delete') {
        tablas[tabla] = filas(tabla).filter((f) => !pasa(f));
        return { data: null, error: null };
      }
      let r = filas(tabla).filter(pasa);
      if (orden) r = [...r].sort((a, b) => (a[orden.c] < b[orden.c] ? -1 : 1) * (orden.asc ? 1 : -1));
      if (limite != null) r = r.slice(0, limite);
      return { data: contar ? null : r, count: r.length, error: null };
    };
    const q = {
      select: (_c, o) => { contar = !!o?.head; return q; },
      insert: (d) => { op = 'insert'; datos = d; return q; },
      update: (d) => { op = 'update'; datos = d; return q; },
      delete: () => { op = 'delete'; return q; },
      eq: (c, v) => { filtros.push((f) => (f[c] ?? (v === false ? false : undefined)) === v); return q; },
      neq: (c, v) => { filtros.push((f) => f[c] !== v); return q; },
      in: (c, v) => { filtros.push((f) => v.includes(f[c])); return q; },
      is: (c, v) => { filtros.push((f) => (f[c] ?? null) === v); return q; },
      not: (c, _o, v) => { filtros.push((f) => (f[c] ?? null) !== v); return q; },
      gte: (c, v) => { filtros.push((f) => f[c] >= v); return q; },
      lte: (c, v) => { filtros.push((f) => f[c] <= v); return q; },
      or: () => q,
      order: (c, o) => { orden = { c, asc: o?.ascending !== false }; return q; },
      limit: (l) => { limite = l; return q; },
      maybeSingle: async () => { const r = ejecutar(); return { ...r, data: r.data?.[0] ?? null }; },
      single: async () => { const r = ejecutar(); return { ...r, data: r.data?.[0] ?? null }; },
      then: (ok, mal) => Promise.resolve(ejecutar()).then(ok, mal),
    };
    return q;
  };
  return { from: desde, tablas };
}
