"use client";

import { useRef, useState } from "react";

/**
 * El código en grande, con botón para copiarlo. Si el portapapeles no está
 * disponible (navegadores dentro de Instagram/Facebook, http, permisos), se
 * intenta el copiado clásico y, si tampoco, el código queda SELECCIONADO para
 * que la persona lo copie a mano. Tocar el código también lo selecciona.
 */
export function CodigoNavidad({ codigo }: { codigo: string }) {
  const texto = useRef<HTMLSpanElement>(null);
  const [estado, setEstado] = useState<"listo" | "copiado" | "manual">("listo");

  function seleccionar() {
    const el = texto.current;
    const sel = window.getSelection();
    if (!el || !sel) return;
    const rango = document.createRange();
    rango.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(rango);
  }

  async function copiar() {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(codigo);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      seleccionar();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    setEstado(ok ? "copiado" : "manual");
    if (ok) setTimeout(() => setEstado("listo"), 2500);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-stretch gap-2">
        <span
          ref={texto}
          onClick={seleccionar}
          className="flex min-w-0 flex-1 select-all items-center justify-center rounded-[14px] px-3 py-3 font-mono text-[22px] font-bold tracking-[.12em] text-white shadow-[0_4px_14px_rgba(198,43,51,.25)] sm:text-[26px]"
          style={{ background: "#C62B33" }}
        >
          {codigo}
        </span>
        <button
          type="button"
          onClick={copiar}
          className="flex-none rounded-[14px] border-2 px-4 text-[14px] font-semibold transition-colors hover:bg-[#F4F9F8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#015659]"
          style={{ borderColor: "#015659", color: "#015659" }}
        >
          {estado === "copiado" ? "Copiado" : "Copiar"}
        </button>
      </div>
      <p aria-live="polite" className="min-h-[1lh] text-[12.5px] leading-snug">
        {estado === "copiado"
          ? "Código copiado."
          : estado === "manual"
            ? "Ya quedó seleccionado: cópialo desde tu teclado o con el menú."
            : ""}
      </p>
    </div>
  );
}
