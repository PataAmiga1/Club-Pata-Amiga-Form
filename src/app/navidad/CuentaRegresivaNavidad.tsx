"use client";

import { useAhora } from "@/lib/hooks";
import { NAVIDAD, tiempoParaElCierreNavidad } from "@/lib/campanas/navidad";

/**
 * Lo que falta para que cierre Pata Navidad, al minuto (mismo molde que la
 * cuenta de /buenfin). El cierre sale de `zona-horaria` (25-dic 23:59:59 de
 * México); en el servidor no hay reloj, así que se pinta la fecha fija y al
 * hidratar cambia a la cuenta.
 */
export function CuentaRegresivaNavidad() {
  const ahora = useAhora();
  const falta = ahora ? tiempoParaElCierreNavidad(ahora) : null;
  if (!ahora || !falta) return <span>Hasta el {NAVIDAD.cierreEnTexto}</span>;
  const partes = [
    falta.dias ? `${falta.dias} ${falta.dias === 1 ? "día" : "días"}` : null,
    `${falta.horas} h`,
    `${falta.minutos} min`,
  ].filter(Boolean);
  return (
    <span>
      Termina en <strong className="tabular-nums">{partes.join(" ")}</strong>
    </span>
  );
}
