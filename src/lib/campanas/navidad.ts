/**
 * PATA NAVIDAD 2026 (9 al 25 de diciembre).
 *
 * Toda la configuración de la campaña vive aquí: fechas, código, cifras que
 * imprime la pauta y el enlace al registro. La página /navidad lee de este
 * archivo; nadie más escribe una fecha ni el código de la campaña.
 *
 * Mismo molde que `buen-fin.ts` (y reutiliza sus piezas): sin dependencias de
 * servidor ni alias `@/`, para probarlo suelto con `node --test tests/campanas/`
 * bajo TZ=UTC y TZ=America/Mexico_City. Toda fecha sale de `zona-horaria`.
 *
 * LO QUE COBRA EL CHECKOUT NO SALE DE AQUÍ. Los precios se leen de la versión
 * publicada del plan (`ofertaPublica599`) y el descuento es el código
 * PATANAVIDAD de Stripe ($599 en el primer cobro, cualquier plan, vence el
 * 25-dic-2026 23:59 de México; activo en producción desde el 8-dic). Las
 * `CIFRAS_DE_PAUTA_NAVIDAD` son las del manual de campaña (p. 8): la página las
 * compara contra los precios reales y avisa fuera de producción si no cuadran.
 */
import { diaEnMexico, finDelDia } from "../zona-horaria.ts";
import {
  PARAMETROS_DE_CAMPANA,
  PROMOS_SOLO_PRIMER_PELUDO,
  cuentasBuenFin,
  type EstadoCampana,
} from "./buen-fin.ts";

export const NAVIDAD = {
  /** La palabra que se teclea. Sin espacio (decisión de Pablo, 4-dic). */
  codigo: "PATANAVIDAD",
  /** Primer y último día de la promoción, en días de México (inclusive). */
  inicio: "2026-12-09",
  fin: "2026-12-25",
  /** Descuento del código en pesos, una sola vez. Debe coincidir con Stripe. */
  descuentoPesos: 599,
  ruta: "/navidad",
  nombre: "Pata Navidad 2026",
  fechasEnTexto: "Del 9 al 25 de diciembre",
  inicioEnTexto: "miércoles 9 de diciembre",
  cierreEnTexto: "viernes 25 de diciembre a las 23:59 h",
} as const;

/**
 * Todas las promociones de campaña que valen SOLO para el primer peludo de la
 * cuenta (Pablo, 9-dic: «code only works on new registrations»). Quien ya es
 * miembro y agrega otro peludo tiene su 15%; el checkout no le aplica estas.
 * Es la lista que consulta `/api/stripe/checkout`.
 */
export const PROMOS_DE_CAMPANA_SOLO_PRIMER_PELUDO: readonly string[] = [
  ...PROMOS_SOLO_PRIMER_PELUDO,
  NAVIDAD.codigo,
];

/** Manual de campaña p. 8: «Precios por una mascota. No modificar cifras». */
export const CIFRAS_DE_PAUTA_NAVIDAD = {
  mensualPesos: 599,
  primerMesPesos: 0,
  anualRegularPesos: 6612,
  anualNavidadPesos: 6013,
} as const;

/** En qué momento de la campaña estamos, según el día de México. */
export function estadoNavidad(ahora: Date = new Date()): EstadoCampana {
  const hoy = diaEnMexico(ahora);
  if (hoy < NAVIDAD.inicio) return "antes";
  if (hoy > NAVIDAD.fin) return "terminada";
  return "activa";
}

/** Lo que falta para el cierre (25-dic 23:59:59 de México), al minuto hacia arriba. `null` si ya cerró. */
export function tiempoParaElCierreNavidad(
  ahoraMs: number,
): { dias: number; horas: number; minutos: number } | null {
  const faltanMs = finDelDia(NAVIDAD.fin).getTime() - ahoraMs;
  if (faltanMs <= 0) return null;
  const minutosTotales = Math.ceil(faltanMs / 60_000);
  return {
    dias: Math.floor(minutosTotales / 1440),
    horas: Math.floor((minutosTotales % 1440) / 60),
    minutos: minutosTotales % 60,
  };
}

export type CuentasNavidad = {
  mensual: number;
  primerMes: number;
  anualRegular: number;
  anualNavidad: number;
  ahorroAnual: number;
};

/** Las cuentas de la campaña a partir de los precios REALES de la versión publicada. */
export function cuentasNavidad(precios: { mensualPesos: number; anualPesos: number }): CuentasNavidad {
  const c = cuentasBuenFin(precios, NAVIDAD.descuentoPesos);
  return {
    mensual: c.mensual,
    primerMes: c.primerMes,
    anualRegular: c.anualRegular,
    anualNavidad: c.anualBuenFin,
    ahorroAnual: c.ahorroAnual,
  };
}

/** ¿Los precios reales dan exactamente lo que prometen los anuncios? */
export function cuadraConLaPautaNavidad(c: CuentasNavidad): boolean {
  const p = CIFRAS_DE_PAUTA_NAVIDAD;
  return (
    c.mensual === p.mensualPesos &&
    c.primerMes === p.primerMesPesos &&
    c.anualRegular === p.anualRegularPesos &&
    c.anualNavidad === p.anualNavidadPesos
  );
}

/**
 * El enlace de los botones: `/registro?modalidad=mensual&promo=PATANAVIDAD`, con la pauta
 * (utm/fbclid/gclid/ttclid) de la landing intacta. Sin `modalidad`: la persona
 * elige mes a mes o anual en el plan. Nunca `codigo` (es el de embajador).
 */
export function enlaceNavidad(
  busquedaDeLaLanding: Record<string, string | string[] | undefined> = {},
): string {
  // Mes a mes por delante: el titular promete «primer mes $0» (Pablo, 8-dic-2026).
  const q = new URLSearchParams({ modalidad: "mensual", promo: NAVIDAD.codigo });
  for (const [llave, valor] of Object.entries(busquedaDeLaLanding)) {
    const v = Array.isArray(valor) ? valor[0] : valor;
    if (v && PARAMETROS_DE_CAMPANA.test(llave)) q.set(llave, v.slice(0, 200));
  }
  return `/registro?${q.toString()}`;
}
