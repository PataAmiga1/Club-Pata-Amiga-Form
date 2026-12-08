"use client";

import { useEffect, useRef } from "react";
import { registrarVistaDeContenido } from "@/lib/analytics";
import { useConsentimiento } from "@/components/analytics/useConsentimiento";

/**
 * ViewContent de la landing de Pata Navidad (igual que `VistaBuenFin`): una vez
 * por visita y solo con un «sí» a las cookies. El PageView lo pone el píxel
 * solo; Lead, CompleteRegistration, InitiateCheckout y Purchase siguen
 * saliendo de donde siempre.
 */
export function VistaNavidad({ estado }: { estado: string }) {
  const consentimiento = useConsentimiento();
  const medido = useRef(false);
  useEffect(() => {
    if (consentimiento !== "aceptado" || medido.current) return;
    medido.current = true;
    registrarVistaDeContenido({ nombre: "Pata Navidad 2026", categoria: estado });
  }, [consentimiento, estado]);
  return null;
}
