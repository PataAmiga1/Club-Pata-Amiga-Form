"use client";

import { useEffect, useRef } from "react";
import { useMenosMovimiento } from "./movimiento";

/**
 * Lorenzo o Canela en movimiento (regla del cliente: los personajes nunca
 * quedan quietos). Clip H.264 compuesto sobre crema #EDE6D5 y en bucle de ida
 * y vuelta, porque el video con transparencia (VP9 alfa en .webm, ProRes 4444
 * en .mov) no se reproduce con alfa en Safari de iPhone: el .webm sale con
 * fondo negro y el .mov pesa 30-40 MB. Por eso solo va sobre el fondo crema
 * de la página, con los bordes desvanecidos para que no se note el recuadro.
 *
 * Decorativo (`aria-hidden`). Solo carga y corre cuando está a la vista; con
 * «menos movimiento» se queda en su primer cuadro.
 */
// Se desvanecen los lados y arriba; abajo no, porque ahí el clip se apoya
// recto sobre el borde del cierre (los pies quedan en la orilla del cuadro).
const MASCARA =
  "linear-gradient(to right, transparent, #000 6%, #000 94%, transparent), linear-gradient(to bottom, transparent, #000 8%)";

export function Mascota({
  src,
  poster,
  ancho,
  alto,
  className = "",
}: {
  src: string;
  poster: string;
  ancho: number;
  alto: number;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const menosMovimiento = useMenosMovimiento();

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (menosMovimiento) {
      v.pause();
      return;
    }
    v.muted = true;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { rootMargin: "120px" },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [menosMovimiento]);

  return (
    <video
      ref={ref}
      className={className}
      src={src}
      poster={poster}
      width={ancho}
      height={alto}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      tabIndex={-1}
      style={{
        WebkitMaskImage: MASCARA,
        maskImage: MASCARA,
        WebkitMaskComposite: "source-in",
        maskComposite: "intersect",
      }}
    />
  );
}
