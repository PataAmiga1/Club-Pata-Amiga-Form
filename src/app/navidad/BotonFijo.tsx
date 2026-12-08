"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * El botón fijo abajo, solo en móvil y solo mientras se vende. Se ESCONDE
 * cuando está a la vista la tarjeta del código o el cierre: ahí ya hay un
 * botón, y así nunca tapa el de «Copiar». Va en z-40, debajo del aviso de
 * cookies (z-50), y respeta el área segura del iPhone.
 */
export function BotonFijo({
  href,
  texto,
  nota,
  vigilar,
}: {
  href: string;
  texto: string;
  nota: string;
  /** ids separados por espacio de los bloques que ya traen su botón. */
  vigilar: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const els = vigilar
      .split(" ")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    const aLaVista = new Set<Element>();
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) aLaVista.add(e.target);
        else aLaVista.delete(e.target);
      }
      setVisible(aLaVista.size === 0);
    });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [vigilar]);

  return (
    <nav
      aria-label="Contratar"
      aria-hidden={!visible}
      className={`fixed inset-x-0 bottom-0 z-40 border-t bg-white px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 shadow-[0_-6px_20px_rgba(1,86,89,.10)] transition-transform duration-200 motion-reduce:transition-none md:hidden ${
        visible ? "translate-y-0" : "pointer-events-none translate-y-full"
      }`}
      style={{ borderColor: "#E4DFD3" }}
    >
      <p className="pb-1.5 text-center text-[11.5px]">{nota}</p>
      <Link
        href={href}
        tabIndex={visible ? undefined : -1}
        className="grid h-[48px] place-items-center rounded-full text-[15px] font-semibold text-white"
        style={{ background: "#015659" }}
      >
        {texto}
      </Link>
    </nav>
  );
}
