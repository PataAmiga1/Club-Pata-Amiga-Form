"use client";

import { useSyncExternalStore } from "react";

/**
 * ¿La persona pidió menos movimiento en su sistema? Con `useSyncExternalStore`
 * (mismo criterio que `useAhora`): en el servidor vale `false` y nada arranca
 * solo hasta hidratar, así que tampoco se cuela un autoplay antes de saberlo.
 */
const CONSULTA = "(prefers-reduced-motion: reduce)";

function suscribir(alCambiar: () => void) {
  const m = window.matchMedia(CONSULTA);
  m.addEventListener("change", alCambiar);
  return () => m.removeEventListener("change", alCambiar);
}

export function useMenosMovimiento(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => window.matchMedia(CONSULTA).matches,
    () => false,
  );
}
