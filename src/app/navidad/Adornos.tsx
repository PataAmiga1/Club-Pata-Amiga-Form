import type { CSSProperties } from "react";
import s from "./adornos.module.css";

/**
 * Adornos de Navidad de las cajas de /navidad. Puro decorado: todo va con
 * `aria-hidden` y sin eventos de puntero, para no estorbar ni al lector de
 * pantalla ni a los toques. Los estilos y el movimiento están en
 * `adornos.module.css`.
 */

/** Serie de luces sobre el borde de arriba de una tarjeta (la tarjeta va `relative`). */
export function Luces() {
  return (
    <span aria-hidden className={s.luces}>
      <span className={s.cable} />
      <span className={`${s.foco} ${s.focoRojo}`} />
      <span className={`${s.foco} ${s.focoTurquesa}`} />
      <span className={`${s.foco} ${s.focoDorado}`} />
    </span>
  );
}

const ESFERAS = [
  { fondo: "#C62B33", texto: "#FFFFFF", clase: "" },
  { fondo: "#015659", texto: "#FFFFFF", clase: s.esfera2 },
  { fondo: "#E8B04A", texto: "#015659", clase: s.esfera3 },
];

/** El número de cada cifra, como esfera de árbol que se mece. */
export function Esfera({ n }: { n: number }) {
  const e = ESFERAS[(n - 1) % ESFERAS.length];
  return (
    <span
      aria-hidden
      className={`font-display ${s.esfera} ${e.clase}`}
      style={{ backgroundColor: e.fondo, color: e.texto }}
    >
      {n}
    </span>
  );
}

/*
 * Copos fijos (no al azar): el servidor y el navegador pintan lo mismo.
 * x = posición, t = tamaño, d = duración de la caída, r = retraso (negativo:
 * ya van cayendo al cargar), o = opacidad, q = altura cuando no hay movimiento.
 */
const COPOS = [
  { x: "4%", t: 4, d: 11, r: -2, o: 0.55, q: -62 },
  { x: "11%", t: 6, d: 15, r: -9, o: 0.4, q: -20 },
  { x: "19%", t: 3, d: 9, r: -5, o: 0.6, q: -78 },
  { x: "27%", t: 5, d: 13, r: -11, o: 0.35, q: -41 },
  { x: "36%", t: 3, d: 10, r: -1, o: 0.5, q: -88 },
  { x: "44%", t: 6, d: 16, r: -7, o: 0.3, q: -12 },
  { x: "52%", t: 4, d: 12, r: -4, o: 0.5, q: -55 },
  { x: "60%", t: 3, d: 9, r: -8, o: 0.6, q: -30 },
  { x: "68%", t: 5, d: 14, r: -12, o: 0.35, q: -72 },
  { x: "76%", t: 4, d: 11, r: -6, o: 0.5, q: -8 },
  { x: "84%", t: 6, d: 15, r: -3, o: 0.35, q: -47 },
  { x: "91%", t: 3, d: 10, r: -10, o: 0.55, q: -83 },
  { x: "96%", t: 4, d: 13, r: -13, o: 0.45, q: -26 },
  { x: "8%", t: 5, d: 17, r: -14, o: 0.5, q: -93 },
  { x: "23%", t: 7, d: 18, r: -3, o: 0.3, q: -5 },
  { x: "40%", t: 5, d: 12, r: -10, o: 0.55, q: -35 },
  { x: "57%", t: 7, d: 19, r: -15, o: 0.3, q: -68 },
  { x: "72%", t: 4, d: 10, r: -2, o: 0.6, q: -96 },
  { x: "88%", t: 5, d: 16, r: -8, o: 0.5, q: -16 },
];

/** Nieve que cae dentro de la caja del cierre, con un manto en su borde de arriba. */
export function Nieve() {
  return (
    <span aria-hidden className={s.nieve}>
      <svg className={s.manto} viewBox="0 0 400 16" preserveAspectRatio="none">
        <path
          fill="#FFFFFF"
          d="M0 0H400V6C386 13 372 4 356 8C340 12 328 15 310 9C292 3 280 11 262 12C244 13 236 5 218 7C200 9 190 15 172 11C154 7 146 3 128 8C110 13 98 14 82 9C66 4 54 12 38 11C22 10 12 4 0 8Z"
        />
      </svg>
      {COPOS.map((c, i) => (
        <span
          key={i}
          className={s.carril}
          style={
            {
              "--x": c.x,
              "--t": `${c.t}px`,
              "--d": `${c.d}s`,
              "--r": `${c.r}s`,
              "--o": c.o,
              "--q": `${c.q}%`,
            } as CSSProperties
          }
        >
          <span className={s.copo} />
        </span>
      ))}
    </span>
  );
}
