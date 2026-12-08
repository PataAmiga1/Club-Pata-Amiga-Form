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
    // Se mide a mano (no con IntersectionObserver): al cargar, el observador
    // se quedaba con la medida de antes de que el video tomara su alto y el
    // botón no salía en la primera pantalla hasta que alguien movía la página.
    let pendiente = 0;
    const medir = () => {
      pendiente = 0;
      const alto = window.innerHeight;
      setVisible(
        !els.some((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom > 0 && r.top < alto;
        }),
      );
    };
    const pedir = () => {
      if (!pendiente) pendiente = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    window.addEventListener("load", pedir);
    const tamano = new ResizeObserver(pedir);
    tamano.observe(document.body);
    return () => {
      cancelAnimationFrame(pendiente);
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      window.removeEventListener("load", pedir);
      tamano.disconnect();
    };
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
