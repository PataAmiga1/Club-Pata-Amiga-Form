import { BREED_CONDITIONS } from "@/data/pet-catalogs";

/**
 * Lo que la membresía NO reintegra, para los prompts de los agentes.
 *
 * Fuente: reglamento de reintegros (src/data/legal-texts.ts), numerales 4.2.2
 * (preexistencias) y 4.2.3 (genéticas o hereditarias) y su ANEXO 1. Hasta
 * diciembre de 2026 el agente de ventas no sabía nada de esto y podía dar a
 * entender que una displasia ya diagnosticada tenía reintegro.
 *
 * Es código y no conocimiento editable del panel: es un límite legal.
 */

/** Las que más se repiten en el Anexo 1 (una prueba comprueba que estén ahí). */
export const CONDICIONES_ANEXO_1 = [
  "displasia de cadera",
  "displasia de codo",
  "luxación patelar",
  "síndrome braquicefálico",
  "enfermedad del disco intervertebral",
  "colapso traqueal",
  "atrofia progresiva de retina",
  "cataratas",
  "glaucoma",
  "epilepsia",
  "hipotiroidismo",
  "dermatitis atópica",
  "cardiomiopatía dilatada",
  "cardiomiopatía hipertrófica",
  "enfermedad poliquística renal",
];

function normalizar(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Primeras palabras que no identifican a una raza por sí solas. */
const PALABRAS_COMUNES = new Set(["antiguo", "azul", "oriental", "perro", "gran", "crestado"]);

/** Cómo puede nombrar la gente a cada raza: completa, su alias o su primera palabra. */
const NOMBRES_DE_RAZA: { raza: string; nombres: string[] }[] = (() => {
  const razas = Object.keys(BREED_CONDITIONS);
  const primera = (r: string) => normalizar(r).split(/[\s(]/)[0];
  const veces = new Map<string, number>();
  for (const r of razas) veces.set(primera(r), (veces.get(primera(r)) ?? 0) + 1);
  return razas.map((raza) => {
    const [nombre, alias] = normalizar(raza).split("(");
    const p = primera(raza);
    const unica = veces.get(p) === 1 && p.length >= 5 && !PALABRAS_COMUNES.has(p);
    return {
      raza,
      nombres: [nombre.trim(), alias?.replace(")", "").trim(), unica ? p : ""].filter(
        (n): n is string => !!n,
      ),
    };
  });
})();

/** Razas del catálogo que aparecen en un texto (hasta 5). */
export function razasMencionadas(texto: string): string[] {
  const t = ` ${normalizar(texto).replace(/[^a-z0-9]+/g, " ")} `;
  return NOMBRES_DE_RAZA.filter(({ nombres }) =>
    nombres.some((n) => t.includes(` ${n.replace(/[^a-z0-9]+/g, " ").trim()} `)),
  )
    .map(({ raza }) => raza)
    .slice(0, 5);
}

/**
 * Renglones para «DATOS DEL NEGOCIO». `conversacion` es lo que ha escrito la
 * persona: si nombra una raza se agregan sus condiciones, en lugar de mandar
 * el anexo entero (36 mil caracteres) en cada turno.
 */
export function renglonesDeExclusiones(conversacion = ""): string[] {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://pataamiga.mx";
  const razas = razasMencionadas(conversacion);
  return [
    "- QUÉ NO SE REINTEGRA (reglamento de reintegros). Si preguntan por algo de esto, dilo con claridad y amabilidad desde el principio:",
    "  · Condiciones preexistentes (numeral 4.2.2): padecimientos, lesiones o tratamientos que el peludo ya tenía antes de activar la membresía o de que se validara su registro.",
    "  · Lo que ocurra durante el tiempo de espera (numeral 4.2.2).",
    `  · Condiciones genéticas o hereditarias (numeral 4.2.3), aunque aparezcan después de entrar, con sus estudios, complicaciones y tratamientos. El Anexo 1 las enlista por raza; entre las más frecuentes: ${CONDICIONES_ANEXO_1.join(", ")}. La lista no es limitativa.`,
    "  · Ejemplo: a un lomito con displasia de cadera ya diagnosticada NO se le reintegra nada relacionado con la displasia (consultas, estudios, cirugía, medicamentos ni terapias).",
    "  · Un peludo con una de estas condiciones SÍ se puede registrar. Todo lo que no tenga relación con esa condición sigue las reglas normales de la membresía.",
    '  · Si no sabes con certeza si algo entra en estas reglas, no lo prometas ni lo descartes: di que una persona del equipo lo va a confirmar y marca "necesita_atencion".',
    `  · Reglamento completo: ${siteUrl}/legales/reglamento-de-reintegros`,
    ...(razas.length
      ? [
          "  · Razas que mencionó la persona y las condiciones hereditarias más conocidas de cada una (no son todas):",
          ...razas.map((r) => `    ${r}: ${BREED_CONDITIONS[r]}.`),
        ]
      : []),
  ];
}
