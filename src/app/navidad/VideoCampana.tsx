"use client";

import { useEffect, useRef, useState } from "react";
import { useMenosMovimiento } from "./movimiento";

/**
 * El video de la campaña (META 5, 4:5) como portada. Arranca solo, en silencio
 * y en línea; con «menos movimiento» se queda en el póster hasta que la
 * persona le da play. Dos controles siempre visibles: play/pausa y sonido. Si
 * el navegador bloquea el autoplay (ahorro de batería), queda el póster con su
 * botón: la página no depende del video para vender.
 *
 * El autoplay se pide por JS y no con el atributo: así nada arranca antes de
 * saber si la persona pidió menos movimiento, y `muted` queda puesto como
 * propiedad (iOS lo exige para reproducir solo).
 */
export function VideoCampana({
  src,
  poster,
  etiqueta,
}: {
  src: string;
  poster: string;
  etiqueta: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const menosMovimiento = useMenosMovimiento();
  const [reproduciendo, setReproduciendo] = useState(false);
  const [conSonido, setConSonido] = useState(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (menosMovimiento) {
      v.pause();
      return;
    }
    v.muted = true;
    v.play().catch(() => {
      // Autoplay bloqueado: se queda el póster con el botón de play.
    });
  }, [menosMovimiento]);

  function alternarPlay() {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }

  function alternarSonido() {
    const v = ref.current;
    if (!v) return;
    if (v.muted) {
      // Al encender el sonido se oye la locución completa, desde el inicio.
      v.currentTime = 0;
      v.muted = false;
      setConSonido(true);
      v.play().catch(() => {});
    } else {
      v.muted = true;
      setConSonido(false);
    }
  }

  const boton =
    "grid size-11 place-items-center rounded-full bg-white/95 text-[#015659] shadow-[0_2px_10px_rgba(1,86,89,.18)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#015659]";

  return (
    <div className="relative mx-auto aspect-[4/5] w-full max-w-[min(100%,calc(56svh*0.8))] overflow-hidden rounded-[28px] bg-[#EDE6D5] shadow-[0_6px_24px_rgba(1,86,89,.12)] md:max-w-[min(100%,calc(80svh*0.8))]">
      <video
        ref={ref}
        className="absolute inset-0 size-full object-cover"
        poster={poster}
        muted
        loop
        playsInline
        preload="metadata"
        aria-label={etiqueta}
        onPlay={() => setReproduciendo(true)}
        onPause={() => setReproduciendo(false)}
      >
        <source src={src} type="video/mp4" />
      </video>

      {!reproduciendo && (
        <button
          type="button"
          onClick={alternarPlay}
          aria-label="Reproducir el video"
          className="absolute inset-0 grid place-items-center bg-transparent"
        >
          <span className="grid size-16 place-items-center rounded-full bg-[#015659] text-white shadow-[0_6px_18px_rgba(1,86,89,.35)]">
            <IconoPlay tamano={26} />
          </span>
        </button>
      )}

      {/* Arriba a la derecha: abajo los taparía el botón fijo del móvil. */}
      <div className="absolute right-3 top-3 flex gap-2">
        <button
          type="button"
          onClick={alternarPlay}
          aria-label={reproduciendo ? "Pausar el video" : "Reproducir el video"}
          className={boton}
        >
          {reproduciendo ? <IconoPausa /> : <IconoPlay tamano={18} />}
        </button>
        <button
          type="button"
          onClick={alternarSonido}
          aria-label={conSonido ? "Quitar el sonido" : "Escuchar con sonido"}
          aria-pressed={conSonido}
          className={boton}
        >
          {conSonido ? <IconoSonido /> : <IconoSilencio />}
        </button>
      </div>
    </div>
  );
}

const trazo = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

function IconoPlay({ tamano }: { tamano: number }) {
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24" aria-hidden>
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </svg>
  );
}

function IconoPausa() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

function IconoSilencio() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden {...trazo}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="m16 9.5 5 5m0-5-5 5" />
    </svg>
  );
}

function IconoSonido() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden {...trazo}>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
    </svg>
  );
}
